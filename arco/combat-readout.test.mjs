import assert from 'node:assert/strict';
import test from 'node:test';
import {arenaWithEffectiveDamage, combatLabels, displayedShotFeedback} from './arena-readout.mjs';
import {replayShotFeedback} from './shot-replay.mjs';

test('indicadores e replay usam PV retirados e mostram escudo, autodano e cura separadamente', () => {
  const target = {seat: 1, rawDamage: 40, absorbedDamage: 15, damage: 2};
  const shot = {
    ...target, seat: 0, targets: [target], impact: [120, 240], healed: 5,
    selfHit: {seat: 0, rawDamage: 16, damage: 16},
  };
  const positions = [{x: 90, y: 220}, {x: 120, y: 240}];
  const labels = combatLabels(shot, shot.targets, positions, shot.healed, 0);
  assert.deepEqual(labels.map(({seat, kind, amount}) => [seat, kind, amount]), [
    [1, 'damage', 2], [1, 'shield', 15], [0, 'damage', 16], [0, 'heal', 5],
  ]);
  assert.equal(replayShotFeedback({last: shot}),
    'O disparo causou 2 de dano. O escudo absorveu 15 de dano. O atirador perdeu 16 PV no próprio disparo. O atirador recuperou 5 PV.');
});

test('replay e indicadores reconciliam o nocaute legado com os PV da fotografia anterior', () => {
  const before = {shot: 16, turn: 0, fighters: [{hp: 11}, {hp: 2}]};
  const legacy = {shot: 17, fighters: [{hp: 11}, {hp: 0}],
    last: {seat: 0, damage: 14, feedback: 'damage', impact: [547, 244]}};
  const display = arenaWithEffectiveDamage(legacy, before);
  assert.equal(legacy.last.damage, 14);
  assert.equal(display.last.damage, 2);
  assert.equal(arenaWithEffectiveDamage(legacy, display).last.damage, 2);
  assert.equal(displayedShotFeedback(display), 'O disparo causou 2 de dano.');
  assert.equal(replayShotFeedback(legacy, before), 'O disparo causou 2 de dano.');
  const updated = {...legacy, last: {...legacy.last, rawDamage: 14, damage: 2}};
  assert.equal(arenaWithEffectiveDamage(updated, before), updated);
  assert.equal(replayShotFeedback(updated), replayShotFeedback(legacy, before));
});

test('um resultado legado sem a fotografia anterior mantém feedback genérico no HUD e replay', () => {
  const saved = {shot: 22, fighters: [{hp: 80}, {hp: 0}],
    last: {seat: 0, damage: 27, absorbedDamage: 5, feedback: 'damage', impact: [550, 244]}};
  const display = arenaWithEffectiveDamage(saved, {shot: 18, turn: 0, fighters: [{hp: 80}, {hp: 30}]});
  assert.equal(display.last.damage, undefined);
  assert.equal(arenaWithEffectiveDamage(saved, display).last.damage, undefined);
  assert.equal(displayedShotFeedback(display), 'O disparo causou dano.');
  assert.equal(replayShotFeedback(saved), 'O disparo causou dano. O escudo absorveu 5 de dano.');
});

test('o ajuste legado preserva rajadas, alvos agrupados e impactos sem nocaute', () => {
  const arena = {shot: 11, fighters: [{hp: 100}, {hp: 0}], last: {seat: 0, damage: 5, feedback: 'damage'}};
  const burst = {...arena, last: {...arena.last, special: 'duplo'}};
  const group = {...arena, last: {...arena.last, targets: [{seat: 1, damage: 5}]}};
  const surviving = {...arena, fighters: [{hp: 100}, {hp: 18}]};
  for (const original of [burst, group, surviving]) assert.equal(arenaWithEffectiveDamage(original), original);
});
