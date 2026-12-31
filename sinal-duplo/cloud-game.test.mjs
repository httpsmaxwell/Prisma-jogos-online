import test from 'node:test';
import assert from 'node:assert/strict';
import {persistentEngine} from '../blackjack/server-common.mjs';
import {signalAdapter} from './cloud-game.mjs';

const {create, restore} = persistentEngine(signalAdapter);
const action = (engine, id, type, fields = {}, now = 0) =>
  engine.dispatch(id, {type, revision: engine.checkpoint().revision, ...fields}, now);
const setup = ({size = 2, config = {}} = {}) => {
  const engine = create({leader: {id: 'ana', name: 'Ana'}, now: 0, config});
  for (const id of ['beto', 'caio', 'duda'].slice(0, size - 1)) assert.ok(action(engine, id, 'join', {name: id}).ok);
  assert.ok(action(engine, 'ana', 'start').ok);
  return engine;
};
const match = view => view.reference.filter(symbol => view.response.includes(symbol));
const answer = (view, selection = match(view)) => ({
  matchId: view.matchId, roundId: view.roundId, revision: view.revision, selection,
});

test('Revezamento validates the holder and recipient, and a pass keeps the original timer', () => {
  const engine = setup({size: 4, config: {mode: 'relay'}});
  const first = engine.view('ana', 0);
  const pass = {...answer(first), targetId: 'caio'};
  assert.equal(first.relay.holderId, 'ana');
  assert.equal(action(engine, 'beto', 'submit', pass, 50).ok, false);
  assert.equal(action(engine, 'ana', 'submit', {...pass, targetId: 'ana'}, 50).ok, false);
  assert.equal(action(engine, 'ana', 'submit', {...pass, targetId: 'missing'}, 50).ok, false);
  const wrong = first.response.find(symbol => !match(first).includes(symbol));
  assert.ok(action(engine, 'ana', 'submit', {...pass, selection: [wrong, match(first)[0]]}, 100).ok);
  const retry = engine.view('ana', 100);
  assert.equal(retry.relay.holderId, 'ana');
  assert.equal(retry.relay.event.type, 'miss');
  assert.deepEqual(retry.scores, [0, 0, 0, 0]);
  assert.equal(action(engine, 'ana', 'submit', {...answer(retry), targetId: 'caio'}, 699).ok, false);
  assert.ok(action(engine, 'ana', 'submit', {...answer(retry), targetId: 'caio'}, 700).ok);
  const received = engine.view('caio', 700);
  assert.equal(received.relay.holderId, 'caio');
  assert.equal(received.relay.event.fromId, 'ana');
  assert.equal(received.deadline, first.deadline);
  assert.notEqual(received.roundId, retry.roundId);
  assert.deepEqual(received.scores, [1, 0, 0, 0]);
  assert.equal(action(engine, 'caio', 'submit', {...answer(received), targetId: 'duda'}, 20000).ok, false);
  assert.deepEqual(engine.view('beto', 20000).scores, [1, 0, -1, 0]);
  engine.tick(22000);
  assert.equal(engine.view('beto', 22000).relay.holderId, 'beto');
});

test('Revezamento recovers the holder after an absence and finishes when only one remains', () => {
  const engine = setup({size: 3, config: {mode: 'relay', density: 4}});
  assert.ok(action(engine, 'ana', 'presence', {online: false}, 50).ok);
  const saved = restore(engine.checkpoint());
  saved.tick(100);
  assert.equal(saved.view('beto', 100).relay.holderId, 'beto');
  assert.equal(saved.view('beto', 100).reference.length, 4);
  assert.ok(action(saved, 'beto', 'leave', {}, 150).ok);
  assert.equal(saved.view('caio', 150).relay.holderId, 'caio');
  assert.ok(action(saved, 'ana', 'leave', {}, 200).ok);
  const result = saved.view('caio', 200);
  assert.equal(result.phase, 'finished');
  assert.deepEqual(result.winners, ['caio']);
});

test('flow gives players one ordered sequence and independent progress with a shared deadline', () => {
  let engine = setup({size: 4, config: {mode: 'flow', density: 6}});
  const first = engine.view('ana', 0);
  assert.equal(first.deadline, 60000);
  assert.equal(first.config.seconds, 60);
  assert.equal(first.solution, null);
  assert.equal(action(engine, 'ana', 'submit', answer(first, match(first).slice(0, 1)), 500).ok, false);
  assert.ok(action(engine, 'ana', 'submit', answer(first), 800).ok);
  const second = engine.view('ana', 800);
  assert.equal(second.round, 2);
  assert.equal(second.earned, 2);
  assert.notEqual(second.roundId, first.roundId);
  assert.equal(action(engine, 'ana', 'submit', answer(first), 900).ok, false);
  assert.equal(action(engine, 'ana', 'submit', answer(second), 1149).ok, false);
  assert.equal(action(engine, 'beto', 'submit', answer(second), 1100).ok, false);
  assert.deepEqual(engine.view('beto', 1100).response, first.response);
  assert.ok(action(engine, 'beto', 'submit', answer(first), 1300).ok);
  const beto = engine.view('beto', 1300);
  assert.equal(beto.roundId, second.roundId);
  assert.deepEqual(beto.reference, second.reference);
  assert.deepEqual(beto.response, second.response);
  const wrong = second.response.filter(symbol => !match(second).includes(symbol));
  assert.ok(action(engine, 'ana', 'submit', answer(second, [wrong[0], match(second)[0]]), 1450).ok);
  engine = restore(engine.checkpoint());
  assert.deepEqual(engine.view('ana', 1600).scores, [3, 2, 0, 0]);
  assert.equal(engine.view('ana', 1600).round, 3);
  assert.equal(engine.view('beto', 1600).round, 2);
  assert.equal(action(engine, 'beto', 'submit', answer(beto), 60000).ok, false);
  assert.deepEqual(engine.view('beto', 60000).winners, ['ana']);
});

test('simultaneous valid submissions from the same revision all score exactly once', () => {
  const engine = setup({size: 4});
  const view = engine.view('ana', 0);
  const input = answer(view);
  const wrong = view.response.find(symbol => !match(view).includes(symbol));
  assert.equal(action(engine, 'ana', 'submit', {...input, selection: [input.selection[0], wrong, wrong]}).ok, false);
  assert.equal(action(engine, 'ana', 'submit', {...input, selection: [wrong, wrong]}).ok, false);
  assert.ok(action(engine, 'ana', 'submit', {...input, selection: [input.selection[0], wrong]}).ok);
  const received = engine.view('ana', 0);
  assert.deepEqual(received.selection, [input.selection[0], wrong]);
  assert.equal(received.canSubmit, false);
  assert.equal(action(engine, 'ana', 'submit', input).ok, false);
  const other = engine.view('beto', 0);
  assert.equal(other.selection, null);
  assert.equal(other.solution, null);
  assert.equal(other.roundScores, null);
  assert.equal(other.submissions, 1);
  for (const id of ['beto', 'caio', 'duda']) assert.ok(action(engine, id, 'submit', input).ok);
  const revealed = engine.view('duda', 0);
  assert.equal(revealed.phase, 'reveal');
  assert.deepEqual(revealed.scores, [1, 2, 2, 2]);
  assert.deepEqual(revealed.roundScores, [1, 2, 2, 2]);
  engine.tick(2000);
  assert.equal(action(engine, 'beto', 'submit', input, 2000).ok, false);
  assert.deepEqual(engine.view('beto', 2000).scores, [1, 2, 2, 2]);
});

test('a restored round advances once after everyone falls offline', () => {
  const original = setup();
  assert.ok(action(original, 'ana', 'submit', answer(original.view('ana', 0)), 1000).ok);
  for (const id of ['ana', 'beto']) assert.ok(action(original, id, 'presence', {online: false}, 1000).ok);
  const engine = restore(original.checkpoint());
  engine.tick(62_000);
  assert.equal(engine.view('ana', 62_000).phase, 'search');
  assert.ok(action(engine, 'beto', 'presence', {online: true}, 62_000).ok);
  engine.tick(62_000);
  assert.equal(engine.view('beto', 62_000).phase, 'reveal');
  assert.deepEqual(engine.view('beto', 62_000).scores, [2, 0]);
  engine.tick(64_000);
  assert.equal(engine.view('beto', 64_000).round, 2);
  assert.equal(engine.view('beto', 64_000).deadline, 74_000);
});

test('online configuration enforces a timer and waits for at least two connected players', () => {
  const engine = create({leader: {id: 'ana', name: 'Ana'}, now: 0, config: {capacity: 2, seconds: 0}});
  assert.equal(engine.view('ana', 0).config.seconds, 10);
  assert.equal(action(engine, 'ana', 'start').ok, false);
  assert.ok(action(engine, 'beto', 'join', {name: 'Beto'}).ok);
  assert.equal(action(engine, 'caio', 'join', {name: 'Caio'}).ok, false);
  assert.equal(action(engine, 'beto', 'configure', {seconds: 20}).ok, false);
  assert.equal(action(engine, 'ana', 'configure', {seconds: 0}).ok, false);
  assert.ok(action(engine, 'ana', 'start', {seconds: 20, density: 4}).ok);
  assert.equal(engine.view('beto', 0).deadline, 20_000);
  assert.equal(engine.view('beto', 0).response.length, 4);
});

test('eight competitive rounds preserve ties and require both votes before rematch', () => {
  const engine = setup();
  for (let round = 0; round < 8; round++) {
    const now = 2_000 * round;
    const view = engine.view('ana', now);
    for (const id of ['ana', 'beto']) assert.ok(action(engine, id, 'submit', answer(view), now).ok);
    engine.tick(now + 2_000);
  }
  const ended = engine.view('ana', 16_000);
  assert.equal(ended.phase, 'finished');
  assert.deepEqual(ended.scores, [16, 16]);
  assert.deepEqual(ended.winners, ['ana', 'beto']);
  assert.equal(action(engine, 'ana', 'rematch', {}, 16_000).ok, false);
  for (const id of ['ana', 'beto']) {
    assert.ok(action(engine, id, 'message', {message: {type: 'prisma-rematch-ready', round: ended.matchId}}, 16_000).ok);
  }
  assert.ok(action(engine, 'ana', 'rematch', {}, 16_000).ok);
  const next = engine.view('ana', 16_000);
  assert.deepEqual(next.ready, []);
  assert.deepEqual(next.scores, [0, 0]);
  assert.notEqual(next.matchId, ended.matchId);
});
