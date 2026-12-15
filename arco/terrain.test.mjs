import test from 'node:test';
import assert from 'node:assert/strict';
import {bridgeBottom, bridgeSpans, HEIGHT, islandDepth, islandSpans, MAPS, newArena, WIDTH} from './game.mjs';
import {terrainSections} from './terrain.mjs';

const profile = map => newArena(['brisa', 'duna'], 0, 0, undefined, map).terrain;

function heightAt(points, x) {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x0 <= x && x < x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return null;
}

test('o corte dos terrenos contínuos muda na metade entre colunas, inclusive após escavar', () => {
  for (const map of Object.keys(MAPS).filter(id => !['ilhas', 'ponte'].includes(id))) {
    const terrain = profile(map);
    for (const depth of [0, 37]) {
      terrain[80] += depth;
      const [section] = terrainSections(map, terrain);
      for (let x = 0; x < WIDTH; x += .5) {
        assert.equal(heightAt(section.top, x), terrain[Math.round(x / 4)], map);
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
