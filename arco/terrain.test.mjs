import test from 'node:test';
import assert from 'node:assert/strict';
import {aim, arenaGroundAt, bridgeBottom, bridgeSpans, buildTerrain, groundAt, HEIGHT, islandDepth, islandSpans, MAPS, newArena, solidSpans, WIDTH} from './game.mjs';
import {terrainHit, terrainSections} from './terrain.mjs';
import {advanceAir} from './ambience.mjs';

test('os nove materiais usam o ponto anterior à cratera e o vento da vez do impacto', () => {
  const surfaces = {colinas: 'grass', dunas: 'sand', ilhas: 'granite', conves: 'wood',
    praia: 'shell', caverna: 'crystal', canyon: 'sandstone', lagoa: 'slate', ponte: 'roots'};
  for (const map of Object.keys(MAPS)) {
    const previous = newArena(['brisa', 'casca'], 0, -2, undefined, map);
    const column = 20, y = previous.terrain[column];
    const after = {...previous, terrain: previous.terrain.slice(), wind: 4, last: {impact: [80, y - 14]}};
    assert.equal(terrainHit(previous, after), null);
    after.terrain[column] += 8;
    assert.deepEqual(terrainHit(previous, after), {point: [80, y], material: surfaces[map], wind: previous.wind});
    after.last.impact = null;
    assert.equal(terrainHit(previous, after), null);
  }
});

test('na ponte um impacto de baixo solta madeira sob o piso e um vão aberto não solta detritos', () => {
  const previous = newArena(['brisa', 'casca'], 0, 2, undefined, 'ponte');
  const y = bridgeBottom(80);
  const after = {...previous, terrain: previous.terrain.slice(), last: {impact: [320, y]}};
  after.terrain[80] = y;
  assert.deepEqual(terrainHit(previous, after), {material: 'wood', point: [320, y], wind: 2});
  assert.equal(terrainHit(after, {...after, last: {impact: null}}), null);
});

test('dados de replay sem terreno comparável não indicam escavação', () => {
  const terrain = [240, 242, 243];
  const impact = {last: {impact: [4, 242]}};
  assert.equal(terrainHit({}, {...impact, terrain}), null);
  assert.equal(terrainHit({terrain}, impact), null);
  assert.equal(terrainHit({terrain}, {...impact, terrain: [240, 242]}), null);
  assert.equal(terrainHit({terrain: [240, null, 243]}, {...impact, terrain}), null);
});

test('o ambiente respeita a direção do vento, a calmaria e o retorno depois de uma pausa', () => {
  const air = {last: 0, time: 0, drift: 0};
  advanceAir(air, 100, -2);
  assert.ok(air.drift < 0);
  advanceAir(air, 200, 2);
  assert.equal(air.drift, 0);
  advanceAir(air, 30200, 0);
  assert.equal(air.drift, 0);
  assert.ok(air.time > .2 && air.time <= .36);
});

function heightAt(points, x) {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x0 <= x && x < x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return null;
}

test('o recorte e a colisão dos terrenos contínuos seguem a mesma rampa, inclusive após escavar', () => {
  for (const map of Object.keys(MAPS).filter(id => !['ilhas', 'ponte'].includes(id))) {
    for (const revision of [1, 2]) {
      const terrain = buildTerrain(map, revision);
      for (const depth of [0, 37]) {
        terrain[80] += depth;
        const [section] = terrainSections(map, terrain, revision);
        for (let x = 0; x < WIDTH; x += .5) {
          assert.ok(Math.abs(heightAt(section.top, x) - groundAt(terrain, x, map, revision)) < 1e-8, `${map}, revisão ${revision}, x=${x}`);
          assert.equal(heightAt(section.bottom, x), HEIGHT);
        }
      }
    }
  }
});

test('as ilhas mantêm os vãos e as duas faces nas revisões legada e atual', () => {
  for (const revision of [1, 2]) {
    const terrain = buildTerrain('ilhas', revision);
    const intact = terrainSections('ilhas', terrain, revision);
    assert.equal(intact.length, 5);

    terrain[80] += 24;
    if (revision === 2) terrain[79] = HEIGHT;
    const sections = terrainSections('ilhas', terrain, revision);
    assert.equal(sections.length, revision === 2 ? 6 : 5);
    assert.deepEqual(sections.map(s => [s.first, s.last]), islandSpans(terrain));
    for (const {top, bottom, first, last} of sections) {
      for (let i = first; i < last; i++) {
        const x = i * 4 + 2;
        const floor = j => islandDepth(terrain, first, last, j, revision);
        assert.equal(heightAt(top, x), (terrain[i] + terrain[i + 1]) / 2);
        assert.equal(heightAt(bottom, x), (floor(i) + floor(i + 1)) / 2);
        if (revision === 2) assert.equal(heightAt(top, x), groundAt(terrain, x, 'ilhas', revision));
      }
    }
    if (revision === 2) {
      const cut = 79 * 4;
      assert.equal(groundAt(terrain, cut, 'ilhas', revision), HEIGHT);
      assert.ok(sections.every(s => heightAt(s.top, cut) === null));
      const right = sections.find(s => s.first === 80);
      assert.equal(heightAt(right.bottom, 322), heightAt(intact[2].bottom, 322));
    }
  }
});

test('a ponte deixa de ter espessura no vão aberto pela cratera', () => {
  const shot = {angle: 51, power: 52};
  for (const revision of [1, 2]) {
    const intact = {...newArena(['brisa', 'duna'], 0, 0, undefined, 'ponte'),
      terrain: buildTerrain('ponte', revision), terrainRevision: revision};
    const terrain = intact.terrain.map((height, column) => column >= 76 && column <= 84 ? bridgeBottom(column) : height);
    const broken = {...intact, terrain};
    const sections = terrainSections('ponte', terrain, revision);
    const spans = revision === 2 ? solidSpans('ponte', terrain) : bridgeSpans;
    assert.deepEqual(sections.map(s => [s.first, s.last]), spans);
    const {top, bottom} = sections[1];
    const supportX = revision === 1 ? 276 : 275;
    assert.equal(heightAt(top, supportX), arenaGroundAt(broken, 275));
    assert.equal(heightAt(bottom, 275) - heightAt(top, 275), 16);
    for (let x = 304; x <= 336; x++) {
      if (revision === 1) assert.equal(heightAt(top, x), heightAt(bottom, x));
      else {
        assert.equal(arenaGroundAt(broken, x), HEIGHT);
        assert.ok(sections.every(s => heightAt(s.top, x) === null));
      }
    }
    assert.ok(sections.every(s => heightAt(s.top, 170) === null));
    const [hitX] = aim(intact, shot).impact;
    assert.ok(hitX >= 304 && hitX <= 336);
    assert.equal(aim(broken, shot).impact, null);
  }
});
