import test from 'node:test';
import assert from 'node:assert/strict';
import {BASE, COLORS, FINISH, HOME, TRACK, coordinate, createGame, legalMoves, move, pass, roll, trackIndex} from './game.mjs';
import {computerMove} from './computer.mjs';

test('a pista tem 52 casas únicas e as quatro chegadas são distintas', () => {
  assert.equal(new Set(TRACK.map(cell => cell.join())).size, 52);
  assert.equal(new Set(COLORS.map((_, color) => coordinate(color, 0, FINISH).join())).size, 4);
  for (let color = 0; color < COLORS.length; color++) {
    const before = coordinate(color, 0, HOME - 1);
    const after = coordinate(color, 0, HOME);
    assert.equal(Math.abs(after[0] - before[0]) + Math.abs(after[1] - before[1]), 1);
    assert.equal(trackIndex(color, HOME), null);
  }
});

test('quem não pode mover passa a vez e quem sai com seis joga outra vez', () => {
  const initial = createGame(2);
  assert.deepEqual(initial.players.map(player => player.color), [0, 2]);
  const blocked = roll(initial, 5);
  assert.equal(blocked.phase, 'roll');
  assert.equal(blocked.turn, 1);
  assert.equal(blocked.die, 5);
  assert.equal(roll(blocked, 6).turn, 1);
  const legacy = {...initial, phase: 'pass', die: 5};
  assert.deepEqual(pass(legacy), blocked);
  const ready = roll(initial, 6);
  assert.equal(legalMoves(ready).length, 4);
  const played = move(ready, 2);
  assert.equal(played.game.turn, 0);
  assert.equal(played.game.players[0].pieces[2], 0);
  assert.equal(initial.players[0].pieces[2], BASE);
  assert.equal(played.extra, true);
});

test('captura em casa comum, protege a casa segura e impede empilhar em casa comum', () => {
  const game = createGame(4);
  game.players[0].pieces[0] = 1;
  game.players[3].pieces[0] = 16;
  assert.deepEqual(move(roll(game, 2), 0).captures, [{color: 3, piece: 0}]);
  game.players[3].pieces[0] = 21;
  assert.deepEqual(move(roll(game, 6), 1).captures, []);
  game.players[0].pieces[0] = 6;
  const safe = move(roll(game, 2), 0);
  assert.deepEqual(safe.captures, []);
  assert.equal(safe.game.players[3].pieces[0], 21);
  game.players[0].pieces[1] = 7;
  assert.equal(move(roll(game, 1), 0), null);
});

test('exige valor exato na chegada e encerra com quatro peças', () => {
  const game = createGame(2);
  game.players[0].pieces = [FINISH, FINISH, FINISH, FINISH - 2];
  const blocked = roll(game, 3);
  assert.equal(blocked.phase, 'roll');
  assert.equal(blocked.turn, 1);
  const won = move(roll(game, 2), 3);
  assert.equal(won.game.phase, 'finished');
  assert.equal(won.game.winner, 0);
  assert.equal(roll(won.game, 6), won.game);
});

test('no rápido a primeira chegada decide, inclusive com seis', () => {
  const quick = createGame(2, 'quick');
  quick.players[0].pieces[0] = FINISH - 6;
  const won = move(roll(quick, 6), 0);
  assert.equal(won.game.phase, 'finished');
  assert.equal(won.game.winner, 0);
  assert.equal(won.extra, false);
  assert.deepEqual(won.game.players[0].pieces, [FINISH, BASE, BASE, BASE]);
  const legacy = {...quick};
  delete legacy.mode;
  assert.equal(move(roll(legacy, 6), 0).game.winner, null);
});

for (const [mode, goal] of [['classic', 4], ['quick', 1]]) test('o computador joga até a vitória no modo ' + mode, () => {
  for (const count of [2, 3, 4]) {
    let seed = 48;
    let game = createGame(count, mode);
    for (let steps = 0; steps < 2000 && game.winner === null; steps++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      game = roll(game, 1 + ((seed >>> 16) % 6));
      if (game.phase === 'move') {
        game = computerMove(game).game;
      }
    }
    assert.notEqual(game.winner, null);
    assert.equal(game.players[game.winner].pieces.filter(position => position === FINISH).length, goal);
  }
});
