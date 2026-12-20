import assert from 'node:assert/strict';
import test from 'node:test';
import {BASE, FINISH, createGame, move, pass, roll} from './game.mjs';
import {compareMoves} from './motion.mjs';

test('a rolagem repetida de seis anima uma vez por transição, inclusive no modo online', () => {
  const start = createGame(2);
  const rolled = roll(start, 6);
  assert.deepEqual(compareMoves(start, rolled), {kind:'roll', value:6});
  assert.equal(compareMoves(null, rolled), null);
  assert.equal(compareMoves(rolled, structuredClone(rolled)), null);
  const advanced = move(rolled, 0).game;
  assert.deepEqual(compareMoves(rolled, advanced).forward, {seat:0, color:0, piece:0, from:BASE, to:0});
  assert.deepEqual(compareMoves(advanced, roll(advanced, 6)), {kind:'roll', value:6});
});

test('distingue avanço, captura, passagem sem lance e chegada final', () => {
  const start = createGame(2);
  const blocked = roll(start, 1);
  assert.deepEqual(compareMoves(start, blocked), {kind:'roll', value:1, skipped:true});
  assert.equal(compareMoves(blocked, structuredClone(blocked)), null);
  const legacy = {...start, phase:'pass', die:1};
  assert.deepEqual(compareMoves(legacy, pass(legacy)), {kind:'turn'});

  start.players[0].pieces[0] = 25;
  start.players[1].pieces[1] = 1;
  const aiming = roll(start, 2);
  const hit = compareMoves(aiming, move(aiming, 0).game);
  assert.equal(hit.forward.to, 27);
  assert.deepEqual(hit.captures, [{seat:1, color:2, piece:1, from:1, to:BASE}]);

  start.players[0].pieces = [FINISH, FINISH, FINISH, FINISH - 2];
  const last = roll(start, 2);
  const result = move(last, 3).game;
  const won = compareMoves(last, result);
  assert.equal(won.finished, true);
  assert.equal(won.arrived, true);
  assert.equal(compareMoves(result, createGame(4)), null);
});
