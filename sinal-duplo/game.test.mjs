import test from 'node:test';
import assert from 'node:assert/strict';
import {createSignal, createSignalPair, restoreSignal, SYMBOL_IDS} from './game.mjs';

const leader = {id: 'ana', name: 'Ana'};
const common = view => view.reference.filter(symbol => view.response.includes(symbol));
const submit = (engine, selection, now = 0) => {
  const {matchId, roundId, revision} = engine.view(leader.id, now);
  return engine.dispatch(leader.id, {type: 'submit', matchId, roundId, revision, selection}, now);
};

test('four and six symbols produce exactly two matches with distinct distractors', () => {
  for (const density of [4, 6]) {
    let previous = [];
    for (let index = 0; index < 50; index++) {
      const pair = createSignalPair(density, previous, () => 0.37);
      assert.equal(pair.reference.length, density);
      assert.equal(pair.response.length, density);
      assert.equal(new Set([...pair.reference, ...pair.response]).size, density * 2 - 2);
      assert.deepEqual(common(pair).sort(), [...pair.solution].sort());
      assert.ok(pair.solution.every(symbol => SYMBOL_IDS.includes(symbol)));
      assert.notDeepEqual([...pair.solution].sort(), [...previous].sort());
      previous = pair.solution;
    }
  }
});

test('solo without a clock can finish all eight rounds and rematch', () => {
  const engine = createSignal({leader, config: {density: 4, seconds: 0}});
  assert.ok(engine.dispatch(leader.id, {type: 'start'}, 0).ok);
  const match = engine.view(leader.id, 0).matchId;
  for (let round = 1; round <= 8; round++) {
    const view = engine.view(leader.id, 0);
    assert.equal(view.round, round);
    assert.equal(view.solution, null);
    assert.equal(view.deadline, null);
    assert.ok(submit(engine, common(view)).ok);
    const reveal = engine.view(leader.id, 0);
    assert.equal(reveal.phase, 'reveal');
    assert.deepEqual(reveal.scores, [round * 2]);
    assert.equal(engine.tick(60_000), false);
    assert.ok(engine.dispatch(leader.id, {type: 'next', matchId: match, roundId: view.roundId}, 0).ok);
  }
  assert.deepEqual(engine.view(leader.id, 0).winners, [leader.id]);
  assert.ok(engine.dispatch(leader.id, {type: 'rematch'}, 0).ok);
  const next = engine.view(leader.id, 0);
  assert.notEqual(next.matchId, match);
  assert.equal(next.round, 1);
  assert.deepEqual(next.scores, [0]);
});

test('timed practice rejects a selection at the deadline after restoration', () => {
  const engine = createSignal({leader});
  assert.ok(engine.dispatch(leader.id, {type: 'start', density: 4, seconds: 10}, 500).ok);
  const saved = engine.checkpoint();
  const restored = restoreSignal(saved);
  const view = restored.view(leader.id, 600);
  assert.equal(view.reference.length, 4);
  assert.equal(view.deadline, 10_500);
  assert.equal(submit(restored, common(view), 10_500).ok, false);
  assert.deepEqual(restored.view(leader.id, 10_500).roundScores, [0]);
  assert.equal(restored.tick(12_500), true);
  assert.equal(restored.view(leader.id, 12_500).round, 2);
  assert.equal(engine.view(leader.id, 600).phase, 'search');
});

test('chain carries exactly one match forward and resets the chain on rematch', () => {
  for (const density of [4, 6]) {
    let engine = createSignal({leader, config: {density, mode: 'chain'}, random: () => 0.37});
    assert.ok(engine.dispatch(leader.id, {type: 'start'}, 0).ok);
    const first = engine.view(leader.id, 0);
    assert.equal(first.carry, null);
    let previous;
    for (let round = 1; round <= 8; round++) {
      const view = engine.view(leader.id, 0);
      const found = common(view);
      assert.equal(found.length, 2);
      if (previous) assert.deepEqual(found.filter(symbol => previous.includes(symbol)), [view.carry]);
      assert.ok(submit(engine, found).ok);
      previous = engine.view(leader.id, 0).solution;
      engine = restoreSignal(engine.checkpoint(), {random: () => 0.37});
      assert.ok(engine.dispatch(leader.id, {type: 'next', matchId: view.matchId, roundId: view.roundId}, 0).ok);
    }
    assert.deepEqual(engine.view(leader.id, 0).scores, [16]);
    assert.ok(engine.dispatch(leader.id, {type: 'rematch'}, 0).ok);
    assert.equal(engine.view(leader.id, 0).carry, null);
    assert.equal(engine.view(leader.id, 0).config.mode, 'chain');
  }
});

test('three references share one solution and each pair offers a plausible distractor', () => {
  for (const density of [4, 6]) {
    const engine = createSignal({leader, config: {density, mode: 'triple'}, random: () => 0.37});
    assert.ok(engine.dispatch(leader.id, {type: 'start'}, 0).ok);
    let previous;
    for (let round = 1; round <= 8; round++) {
      const view = engine.view(leader.id, 0);
      const references = [view.reference, ...view.extraReferences];
      assert(references.every(row => row.length === density && new Set(row).size === density));
      const matches = view.response.filter(symbol => references.every(row => row.includes(symbol)));
      assert.equal(matches.length, 1);
      assert.notEqual(matches[0], previous);
      for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
        assert.equal(view.response.filter(symbol => references[a].includes(symbol) && references[b].includes(symbol)).length, 2);
      }
      const distractor = view.response.find(symbol => symbol !== matches[0]);
      assert.equal(submit(engine, [...matches, distractor]).ok, false);
      assert.ok(submit(engine, round === 1 ? [distractor] : matches).ok);
      const reveal = engine.view(leader.id, 0);
      assert.deepEqual(reveal.solution, matches);
      assert.deepEqual(reveal.scores, [round - 1]);
      previous = matches[0];
      assert.ok(engine.dispatch(leader.id, {type: 'next', matchId: view.matchId, roundId: view.roundId}, 0).ok);
    }
    assert.equal(engine.view(leader.id, 0).phase, 'finished');
  }
});
