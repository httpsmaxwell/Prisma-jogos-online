import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseDamasMove} from './damas-bot.mjs';
import {applyDamasMove, createDamas, damasMoves} from './damas.mjs';

test('os cinco níveis de Damas devolvem jogadas legais',()=>{
  const game = createDamas();
  for (const level of ['easy','mid','hard','master','rafael']) {
    const choice = chooseDamasMove(game.board(),game.turn(),level,()=>.5);
    assert(game.moves().some(move=>JSON.stringify(move) === JSON.stringify(choice)),level);
  }
});

test('níveis com busca enxergam a captura dupla que o Fácil permite',()=>{
  const board = Array(64).fill(0);
  for (const [index,piece] of [[5,1],[17,-1],[33,1],[42,1],[44,-1],[53,-1],[56,2],[62,-2]]) board[index] = piece;
  const position = board.map(piece=>piece ? {side:Math.sign(piece),kind:Math.abs(piece) === 2 ? 'dama' : 'peça'} : null);
  function replyCaptures(level) {
    const next = board.slice();
    applyDamasMove(next,chooseDamasMove(position,1,level,()=>0),1);
    return damasMoves(next,-1)[0].victims.length;
  }
  assert.equal(replyCaptures('easy'),2);
  for (const level of ['hard','master','rafael']) assert.equal(replyCaptures(level),0,level);
});
