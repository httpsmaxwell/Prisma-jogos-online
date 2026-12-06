import test from 'node:test';
import assert from 'node:assert/strict';
import {computerMove, legalMoves, replay, result, starterOf} from './game.mjs';

test('quem abre alterna a cada rodada', () => {
  assert.deepEqual([1,2,3,4].map(starterOf), ['X','O','X','O']);
  assert.equal(replay([], 'O').turn, 'O');
  assert.equal(replay([4], 'O').board[4], 'O');
});

test('replay rejeita jogadas inválidas e começo inválido', () => {
  assert.equal(replay([0,0]), null);
  assert.notEqual(replay([0,1,3,4]), null);
  assert.equal(replay([0,1,3,4,6,7]), null);
  assert.equal(replay([0,3,1,4,2,5]), null);
  assert.equal(replay([], 'Z'), null);
});

test('vitória e empate', () => {
  assert.equal(replay([0,3,1,4,2]).outcome.winner, 'X');
  assert.equal(replay([4,0,2,6,3,5,1,7,8]).outcome.winner, null);
  assert.equal(replay([0,1,2,4,3,5,7,6,8]).outcome.winner, null);
});

test('computador difícil nunca perde, contra todas as sequências do adversário', () => {
  const play = (board, turn, computer) => {
    const outcome = result(board);
    if (outcome) return assert.notEqual(outcome.winner, computer === 'X' ? 'O' : 'X');
    const options = turn === computer ? [computerMove(board, computer, 'hard', () => 0)] : legalMoves(board);
    for (const index of options) {
      const next = board.slice(); next[index] = turn;
      play(next, turn === 'X' ? 'O' : 'X', computer);
    }
  };
  play(Array(9).fill(null), 'X', 'X');
  play(Array(9).fill(null), 'X', 'O');
});
