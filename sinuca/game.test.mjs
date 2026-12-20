import test from 'node:test';
import assert from 'node:assert/strict';
import {ballGroup, createGame, placeCue, shoot, teamFor} from './game.mjs';
import {canPlace, simulate} from './physics.mjs';
import {computerPlace, computerShot} from './computer.mjs';
import {interpolateBalls} from './replay.mjs';
import {sinucaAdapter} from './cloud-game.mjs';
import {persistentEngine} from '../blackjack/server-common.mjs';

const rack = createGame(2);
const aimUp = -Math.PI / 2;
const vertical = (balls, objectId) => balls.map(ball => ball.id === 0 ? {...ball,x:450,y:180}
  : ball.id === objectId ? {...ball,x:450,y:60,down:false} : {...ball,down:true});

test('a abertura é determinística e o cliente reproduz a posição confirmada pelo motor',()=>{
  const first = simulate(rack.balls,0,1,true);
  const second = simulate(rack.balls,0,1);
  assert.equal(first.first,1);
  assert.deepEqual(first.frames.at(-1),second.balls);
  assert.deepEqual(first.balls,second.balls);
  assert(first.events.some(event=>event.type==='ball' && event.strength>0));
  assert(first.events.every(event=>event.frame>0 && event.frame<first.frames.length));
  assert.equal(second.events.length,0);
  const halfway=interpolateBalls(first.frames,.5);
  assert.equal(halfway[0].x,(first.frames[0][0].x+first.frames[1][0].x)/2);
  assert(first.balls.some((ball,index)=>ball.x !== rack.balls[index].x));
  assert.equal(rack.balls[0].x,225);
});

test('o jogador limpa o grupo antes de encaçapar a bola 8',()=>{
  const game = {...rack,groups:[0,1],balls:vertical(rack.balls,8)};
  const win = shoot(game,aimUp,.7);
  assert.equal(win.phase,'finished');
  assert.equal(win.winner,0);
  const replay=simulate(game.balls,aimUp,.7,true);
  const pocket=replay.events.find(event=>event.type==='pocket'&&event.id===8);
  assert.equal(pocket.x,450);
  assert.equal(pocket.y,0);
  const object = game.balls.find(ball=>ball.id===1);
  Object.assign(object,{down:false,x:180,y:90});
  const loss = shoot(game,aimUp,.7);
  assert.equal(loss.winner,1);
  assert.equal(loss.lastShot.foul,'eight');
});

test('em três jogadores cada grupo tem quatro bolas e uma 8 prematura volta à mesa',()=>{
  const game = createGame(3);
  const counts = [0,1,2].map(group=>game.balls.filter(ball=>ballGroup(ball.id,3)===group).length);
  assert.deepEqual(counts,[4,4,4]);
  const balls = vertical(game.balls,8);
  Object.assign(balls.find(ball=>ball.id===1),{down:false,x:180,y:90});
  const result = shoot({...game,balls},aimUp,.7);
  assert.equal(result.winner,null);
  assert.equal(result.turn,1);
  assert.equal(result.phase,'place');
  assert.equal(result.balls.find(ball=>ball.id===8).down,false);
});

test('duplas revezam os parceiros e uma falta entrega a branca à equipe adversária',()=>{
  const game = createGame(4);
  const scored = shoot({...game,balls:vertical(game.balls,1)},aimUp,.7);
  assert.deepEqual(scored.groups,[0,1]);
  assert.equal(scored.turn,2);
  assert.equal(teamFor(scored.turn,4),0);
  const foul = shoot(scored,0,.2);
  assert.equal(foul.turn,1);
  assert.equal(foul.phase,'place');
  const spot = computerPlace(foul);
  assert(canPlace(foul.balls,spot.x,spot.y));
  assert.equal(placeCue(foul,0,0),null);
  assert.equal(placeCue(foul,spot.x,spot.y).phase,'aim');
});

test('computadores conseguem receber a branca e executar tacadas válidas para o motor',()=>{
  let game = createGame(3);
  for (let index = 0; index < 30 && game.winner === null; index++) {
    if (game.phase === 'place') {
      const {x,y} = computerPlace(game);
      game = placeCue(game,x,y);
    }
    const {angle,power} = computerShot(game);
    game = shoot(game,angle,power);
    assert(game);
  }
  assert(game.shot > 0);
});

test('a sala autoriza apenas o jogador da vez e guarda a jogada para os quatro perfis',()=>{
  const ids = ['a','b','c','d'];
  const engine = persistentEngine(sinucaAdapter).create({leader:{id:'a',name:'Ana'},config:{capacity:4}});
  for (const id of ids.slice(1)) assert(engine.dispatch(id,{type:'join',name:id},1000).ok);
  const start = {type:'start',revision:engine.view('a',1000).revision};
  assert.equal(engine.dispatch('b',start,1000).ok,false);
  assert(engine.dispatch('a',start,1000).ok);
  const initial = engine.view('a',1000);
  const command = {type:'shoot',round:initial.matchId,revision:initial.revision,angle:0,power:1};
  assert.equal(engine.dispatch('b',command,1000).ok,false);
  assert.equal(engine.dispatch('a',{...command,power:900},1000).ok,false);
  assert(engine.dispatch('a',command,1000).ok);
  const confirmed = engine.view('a',1000).match;
  assert.equal(confirmed.shot,1);
  for (const id of ids) assert.deepEqual(engine.view(id,1000).match,confirmed);
  const saved = persistentEngine(sinucaAdapter).restore(engine.checkpoint());
  assert.deepEqual(saved.view('c',1000).match,confirmed);
});
