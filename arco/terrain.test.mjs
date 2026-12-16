import test from 'node:test';
import assert from 'node:assert/strict';
import {bridgeBottom, bridgeSpans, groundAt, HEIGHT, islandDepth, islandSpans, MAPS, newArena, WIDTH} from './game.mjs';
import {terrainHit, terrainSections} from './terrain.mjs';
import {advanceAir} from './ambience.mjs';

const profile = map => newArena(['brisa', 'duna'], 0, 0, undefined, map).terrain;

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
    const terrain = profile(map);
    for (const depth of [0, 37]) {
      terrain[80] += depth;
      const [section] = terrainSections(map, terrain);
      for (let x = 0; x < WIDTH; x += .5) {
        assert.ok(Math.abs(heightAt(section.top, x) - groundAt(terrain, x, map)) < 1e-8, map);
        assert.equal(heightAt(section.bottom, x), HEIGHT, map);
      }
    }
  }
});

test('as cinco ilhas mantêm os vãos e as duas faces interpoladas após o impacto', () => {
  const terrain = profile('ilhas');
  terrain[80] += 24;
  const sections = terrainSections('ilhas', terrain);
  assert.equal(sections.length, 5);
  assert.deepEqual(sections.map(s => [s.first, s.last]), islandSpans(terrain));
  for (const {top, bottom, first, last} of sections) {
    for (let i = first; i < last; i++) {
      const floor = j => islandDepth(terrain, first, last, j);
      assert.equal(heightAt(top, i * 4 + 2), (terrain[i] + terrain[i + 1]) / 2);
      assert.equal(heightAt(bottom, i * 4 + 2), (floor(i) + floor(i + 1)) / 2);
    }
  }
});

test('a ponte deixa de ter espessura no vão aberto pela cratera', () => {
  const terrain = profile('ponte');
  for (let i = 76; i <= 84; i++) terrain[i] = bridgeBottom(i);
  const sections = terrainSections('ponte', terrain);
  assert.deepEqual(sections.map(s => [s.first, s.last]), bridgeSpans);
  const {top, bottom} = sections[1];
  assert.equal(heightAt(bottom, 275) - heightAt(top, 275), 16);
  for (let x = 304; x <= 336; x++) assert.equal(heightAt(top, x), heightAt(bottom, x));
  assert.ok(sections.every(s => heightAt(s.top, 170) === null));
});
