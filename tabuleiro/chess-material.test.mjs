import test from 'node:test';
import assert from 'node:assert/strict';
import {createXadrez} from './xadrez.mjs';
import {materialBalance,materialLabel} from './chess-material.mjs';

function play(engine,from,to,promotion) {
  const index = square => (8-Number(square[1]))*8+'abcdefgh'.indexOf(square[0]);
  const move = engine.moves().find(move=>move.from===index(from)&&move.path[0]===index(to)&&(!promotion||move.promotion===promotion));
  assert.ok(move,`${from}-${to} precisa ser legal`);
  engine.play(move);
}

test('posição inicial tem material equilibrado',()=>{
  assert.equal(materialBalance(createXadrez().board()),0);
  assert.equal(materialLabel(0),'Material equilibrado');
});

test('capturas e recapturas seguem o material presente',()=>{
  const engine=createXadrez();
  play(engine,'e2','e4');play(engine,'d7','d5');play(engine,'e4','d5');
  assert.equal(materialBalance(engine.board()),1);
  assert.equal(materialLabel(1),'Brancas +1');
  play(engine,'d8','d5');
  assert.equal(materialBalance(engine.board()),0);
  assert.equal(materialLabel(-5),'Pretas +5');
});

test('en passant contabiliza o peão removido da posição',()=>{
  const engine=createXadrez();
  play(engine,'e2','e4');play(engine,'a7','a6');play(engine,'e4','e5');play(engine,'d7','d5');play(engine,'e5','d6');
  assert.equal(materialBalance(engine.board()),1);
});

test('promoção usa o valor da nova peça sem conceder pontos ao rei',()=>{
  const before=[{side:1,kind:'p'},{side:1,kind:'k'},{side:-1,kind:'q'},{side:-1,kind:'k'}];
  assert.equal(materialBalance(before),-8);
  const promoted=before.map((piece,index)=>index===0?{side:1,kind:'q'}:piece);
  assert.equal(materialBalance(promoted),0);
});
