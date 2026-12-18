import assert from 'node:assert/strict';
import test from 'node:test';
import {aim, newArena} from './game.mjs';
import {FREE_PRACTICE_BREEZE, captureFreePracticeShot, fireFreePracticeShot} from './free-practice.mjs';
import {newPrecisionArena, shootPrecision} from './practice-challenges.mjs';

for (const [map, winds] of Object.entries({
  canyon: [3, 3, 3, 3, 3, 3, 3],
  colinas: [2, 2, 4, 2, 2, 4, 2],
})) {
  test(`o vento do Treino livre em ${map} aplica a escala do mapa uma vez por tiro novo`, () => {
    let arena = newArena(['brisa', 'casca'], 0, FREE_PRACTICE_BREEZE, undefined, map);
    const command = {angle: 45, power: 15, move: 0, skill: false};
    for (const [index, wind] of winds.slice(0, -1).entries()) {
      assert.equal(arena.wind, wind);
      const preview = aim(arena, command);
      const snapshot = captureFreePracticeShot(arena, command);
      arena = fireFreePracticeShot(snapshot);
      assert.equal(arena.last.turnWind, wind);
      assert.equal(arena.last.wind, wind);
      assert.deepEqual(arena.last.points, preview.points);
      assert.equal(arena.wind, winds[index + 1]);
      assert.deepEqual(fireFreePracticeShot(snapshot), arena);
    }
  });
}

test('repete o tiro da auditoria com deslocamento, Calmaria e terreno original', () => {
  const arena = newArena(['brisa', 'casca'], 0, 3, undefined, 'colinas', ['tijolo', 'tijolo'], 'padrao', 88);
  const command = {angle: 35, power: 74, move: 18, skill: true};
  const captured = captureFreePracticeShot(arena, command);
  const first = fireFreePracticeShot(captured);
  assert.deepEqual(first.last.points[0], [108, 252]);
  assert.deepEqual(first.last.impact, [547, 244]);
  assert.equal(first.last.wind, 0);
  assert.equal(first.fighters[0].used, true);
  assert.equal(first.shot, arena.shot + 1);
  assert.equal(first.turn, 0);

  command.move = 0;
  command.skill = false;
  arena.terrain.fill(200);
  arena.wind = 4;
  assert.deepEqual(fireFreePracticeShot(captured), first);
});

test('tiros repetidos usam o mesmo estado anterior e não acumulam crateras, itens ou estatísticas', () => {
  const arena = newArena(['brisa', 'casca'], 0, 0, undefined, 'colinas', ['arcoiris', 'tijolo'], 'padrao', 4);
  const snapshot = captureFreePracticeShot(arena, {angle: 30, power: 40, move: -6, skill: false, item: 'tiroForte'});
  const first = fireFreePracticeShot(snapshot);
  assert.ok(first.last.impact);
  assert.notDeepEqual(first.terrain, arena.terrain);
  assert.equal(first.fighters[0].items.tiroForte, true);
  assert.equal(first.fighters[0].stats.shots, 1);
  for (let i = 0; i < 3; i++) assert.deepEqual(fireFreePracticeShot(snapshot), first);
  assert.deepEqual(snapshot.arena, arena);
});

test('os nove desafios de precisão mantêm o acerto e a trajetória do tiro repetido', () => {
  const auditedShots = {
    colinas: [19, 99], dunas: [19, 99], ilhas: [30, 81], conves: [50, 72],
    praia: [18, 97], caverna: [22, 99], canyon: [14, 99], lagoa: [17, 97], ponte: [11, 98],
  };
  for (const [map, [angle, power]] of Object.entries(auditedShots)) {
    const original = shootPrecision(newPrecisionArena(map), {angle, power});
    const retry = shootPrecision(original, {angle, power});
    assert.equal(retry.precision.attempt.hit, true, map);
    assert.equal(retry.precision.attempts, 2, map);
    assert.deepEqual(retry.last.points, original.last.points, map);
    assert.deepEqual(retry.precision.attempt, original.precision.attempt, map);
  }
});
