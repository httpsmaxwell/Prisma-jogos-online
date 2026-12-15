import test from 'node:test';
import assert from 'node:assert/strict';
import {KITS, WEAPONS} from './game.mjs';
import {characterPose} from './motion.mjs';

const kits = Object.keys(KITS);

test('o passo de cada personagem volta ao repouso e tem altura própria', () => {
  const heights = new Set();
  for (const kit of kits) {
    const pose = stride => characterPose(kit, 'tijolo', {now: 650, stride});
    assert.deepEqual(pose(0), pose(null));
    assert.deepEqual(pose(1), pose(null));
    heights.add(pose(.5).lift - pose(null).lift);
  }
  assert.equal(heights.size, kits.length);
});

test('a mira acompanha o ângulo, a carga inclina e cada arma recua de forma distinta', () => {
  for (const kit of kits) {
    const pose = options => characterPose(kit, 'sino', {active: true, ...options});
    assert.ok(pose({angle: 15}).lean > pose({angle: 75}).lean);
    assert.ok(pose({charge: 1}).lean > pose().lean);
    assert.ok(pose({reaction: 1}).lean < pose().lean);
    assert.ok(pose({reaction: 1}).blink);
  }
  const kicks = Object.keys(WEAPONS).map(weapon => characterPose('duna', weapon, {recoil: 1}).kick);
  assert.equal(new Set(kicks).size, kicks.length);
  assert.ok(kicks.every(kick => kick > 0 && kick <= 6));
});

test('vitória, derrota e reação têm gestos próprios e permanecem dentro da silhueta', () => {
  for (const state of [{result: -1}, {result: 1}, {reaction: 1}]) {
    const poses = new Set();
    for (const kit of kits) {
      const values = [];
      for (let now = 0; now < 5000; now += 100) {
        const pose = characterPose(kit, 'trovao', {now, ...state});
        assert.ok(pose.lift >= 0 && pose.lift <= 6);
        assert.ok(Math.abs(pose.lean) < .35 && Math.abs(pose.squash) < .3);
        assert.ok(Math.abs(pose.accent) <= 1);
        values.push(pose.lean, pose.lift, pose.squash);
      }
      poses.add(values.join(','));
    }
    assert.equal(poses.size, kits.length);
  }
});

test('movimento reduzido mantém o personagem imóvel em todos os estados', () => {
  for (const kit of kits) {
    for (const result of [-1, 0, 1]) {
      const pose = characterPose(kit, 'trovao', {now: 890, seat: 1, active: true, angle: 35,
        stride: .5, recoil: 1, charge: .9, reaction: .8, result, reduced: true});
      assert.deepEqual(pose, {lean: 0, lift: 0, squash: 0, kick: 0, blink: false, accent: 0});
    }
  }
});
