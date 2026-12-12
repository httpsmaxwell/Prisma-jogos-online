import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTimeControl,createClock,remainingClock,switchClock,timeoutResult} from './chess-clock.mjs';
import {createBoardRoom,restoreBoardRoom} from './cloud-game.mjs';
import {withDuelPause} from '../supabase/functions/_shared/duel-pause.mjs';

const leader={id:'a',name:'A'};
function room(control={minutes:5,increment:2},at=1000){const r=createBoardRoom({game:'xadrez',leader,timeControl:control,now:0});r.dispatch('b',{type:'join',name:'B'},at);return r;}
function move(r,actor,from,to,time){const s=r.checkpoint();return r.dispatch(actor,{type:'move',from,path:[to],roundId:s.roundId,ply:s.moves.length},time);}
test('normaliza opções e projeta relógio sem alterar estado',()=>{
  assert.deepEqual(normalizeTimeControl({minutes:7,increment:100}),{minutes:0,increment:0});
  assert.deepEqual(normalizeTimeControl({minutes:'5',increment:'2'}),{minutes:5,increment:2});
  const c=createClock({minutes:5,increment:2},1000);
  assert.equal(remainingClock(c,4000)[1],297000);assert.equal(c.remaining[1],300000);
  switchClock(c,-1,4000);assert.deepEqual(c.remaining,{'1':299000,'-1':300000});
});
test('sala começa relógio só com dois; lance válido soma incremento e troca turno',()=>{
  const r=createBoardRoom({game:'xadrez',leader,timeControl:{minutes:5,increment:2},now:0});
  assert.equal(r.checkpoint().clock,null);r.dispatch('b',{type:'join',name:'B'},1000);
  assert(move(r,'a',52,36,4000).ok);const c=r.checkpoint().clock;
  assert.equal(c.turn,-1);assert.equal(c.remaining[1],299000);
  assert.equal(c.startedAt,4000);assert.equal(r.view('a',5000).position.now,5000);
});
test('lance inválido não concede incremento; checkpoint retoma prazo original',()=>{
  const r=room();assert.equal(move(r,'a',52,4,5000).ok,false);
  assert.equal(r.checkpoint().clock.remaining[1],300000);
  const restored=restoreBoardRoom(r.checkpoint());assert.equal(remainingClock(restored.view('b',6000).position.clock,6000)[1],295000);
});
test('tempo esgotado é definitivo, rejeita jogada tardia e só pontua uma vez',()=>{
  const r=room();assert.equal(r.tick(300999),false);assert.equal(move(r,'a',52,36,301000).ok,true);
  const s=r.checkpoint();assert.equal(s.phase,'finished');assert.equal(s.result,-1);assert.equal(s.endReason,'timeout');assert.equal(s.moves.length,0);assert.deepEqual(s.score,[0,1]);
  assert.equal(r.tick(999999),false);assert.deepEqual(r.checkpoint().score,[0,1]);
  assert.equal(r.view('b',999999).position.clock.remaining[1],0);
});
test('revanche mantém controle, troca cores e restaura ambos os relógios',()=>{
  const r=room();r.tick(301000);r.dispatch('a',{type:'rematch',roundId:0},302000);r.dispatch('b',{type:'rematch',roundId:0},303000);
  const s=r.checkpoint();assert.equal(s.phase,'playing');assert.equal(s.firstSide,-1);assert.equal(s.result,null);assert.equal(s.clock.turn,1);assert.equal(s.clock.startedAt,303000);assert.deepEqual(s.clock.remaining,{'1':300000,'-1':300000});
});
test('salas antigas e Damas continuam sem relógio',()=>{
  const r=room(undefined);const s=r.checkpoint();delete s.clock;delete s.timeControl;
  const old=restoreBoardRoom(s);assert.equal(old.tick(9999999),false);assert.equal(old.view('a').position.clock,null);
  const d=createBoardRoom({game:'damas',leader,timeControl:{minutes:5},now:0});d.dispatch('b',{type:'join'},1);assert.equal(d.checkpoint().clock,undefined);
});
test('ausência explícita congela e retomada desloca prazo sem consumir o intervalo',()=>{
  const r=room(),paused=withDuelPause(r,{restore:restoreBoardRoom,seen:{a:1000,b:1000},actor:'b',action:'away',now:11000});
  paused.tick(200000);assert.equal(paused.checkpoint().phase,'playing');
  const checkpoint=paused.checkpoint();assert(paused.view('a',200000).pause.active);
  const resumed=withDuelPause(restoreBoardRoom(checkpoint),{restore:restoreBoardRoom,saved:checkpoint.duelPause,seen:{a:200000,b:11000},actor:'b',action:'sync',now:200000});
  assert.equal(resumed.view('a',200000).pause.active,false);
  assert.equal(remainingClock(resumed.checkpoint().clock,200000)[1],290000);
});
test('silêncio não converte desconexão em vitória por tempo e retorno preserva o relógio',()=>{
  const r=room({minutes:5,increment:0});
  const paused=withDuelPause(r,{restore:restoreBoardRoom,seen:{a:1000,b:1000},actor:'a',action:'sync',now:400000});
  paused.tick(400000);assert.equal(paused.checkpoint().phase,'playing');assert(paused.view('a',400000).pause.active);
});
test('timeout empata quando o adversário não pode dar mate',()=>{
  const e=board=>({board:()=>board});const k=side=>({kind:'k',side});
  assert.equal(timeoutResult(e([k(1),k(-1)]),1),0);
  assert.equal(timeoutResult(e([k(1),k(-1),{kind:'b',side:-1}]),1),0);
  assert.equal(timeoutResult(e([k(1),k(-1),{kind:'n',side:-1}]),1),0);
  assert.equal(timeoutResult(e([k(1),k(-1),{kind:'r',side:-1}]),1),-1);
  assert.equal(timeoutResult(e([k(1),k(-1),{kind:'b',side:-1},{kind:'p',side:1}]),1),-1);
  assert.equal(timeoutResult(e([k(1),k(-1),{kind:'n',side:-1},{kind:'q',side:1}]),1),0);
  assert.equal(timeoutResult(e([k(1),k(-1),{kind:'b',side:-1},{kind:'r',side:1}]),1),0);
  const same=Array(64).fill(null);same[0]=k(1);same[63]=k(-1);same[2]={kind:'b',side:1};same[4]={kind:'b',side:-1};
  assert.equal(timeoutResult(e(same),1),0);same[4]=null;same[5]={kind:'b',side:-1};assert.equal(timeoutResult(e(same),1),-1);
});
