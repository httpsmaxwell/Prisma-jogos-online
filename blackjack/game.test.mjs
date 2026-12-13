import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,createRound,handValue} from './game.mjs';
import {blackjackAdapter} from './cloud-game.mjs';
const deck=(...draws)=>draws.reverse();

test('ás vale sempre1 e figuras continuam valendo10',()=>{
 assert.equal(handValue(['AS']),1);
 assert.equal(handValue(['AS','10H']),11);
 assert.equal(handValue(['AS','AH','KC']),12);
 assert.equal(handValue(['JS','QH','KD']),30);
});

test('solo, local e duelo online começam com1carta por pessoa e não pulam a primeira vez',()=>{
 for(const [names,againstDealer] of [[['Ana'],true],[['Ana','Beto'],true],[['Ana','Beto'],false]]){
  const round=createRound(names,deck('AS','10H','KC','9D','8S','7H'),againstDealer);
  const view=round.snapshot();assert(view.players.every(p=>p.cards.length===1));
  assert.equal(view.done,false);assert.equal(view.turn,0);
  assert.equal(view.dealer.length,againstDealer?1:0);
  assert.equal(round.checkpoint().dealer.length,againstDealer?1:0);
 }
});

test('ás e10 somam11, permitem pedir de novo e21 final é comparado com dealer',()=>{
 const round=createRound(['Ana'],deck('AS','9H','10D','KC','8S'));
 assert(round.play(0,'hit'));assert.equal(handValue(round.snapshot().players[0].cards),11);
 assert.equal(round.snapshot().done,false);assert(round.play(0,'hit'));
 const view=round.snapshot();assert.equal(view.done,true);assert.equal(handValue(view.dealer),17);
 assert.equal(view.players[0].result,'win');assert.equal(round.play(0,'hit'),false);
});

test('dealer com ás continua comprando até17, sem ás flexível',()=>{
 const round=createRound(['Ana'],deck('9S','AS','10D','6C'));
 assert(round.play(0,'stand'));const view=round.snapshot();
 assert.deepEqual(view.dealer,['AS','10D','6C']);assert.equal(handValue(view.dealer),17);
 assert.equal(view.players[0].result,'loss');
});

test('duelo mantém vez, pontuação, empate e revanche com1carta',()=>{
 const match=createMatch(['Ana','Beto'],()=>deck('10S','9H','AS','KC','2D'),{againstDealer:false});
 const act=(seat,action)=>match.act(seat,{action,version:match.state().version});
 assert.equal(act(1,'hit'),false);assert(act(0,'hit'));assert.equal(match.state().turn,0);
 assert(act(0,'hit'));assert.equal(match.state().turn,1);assert(act(1,'stand'));
 assert.equal(match.state().duelWinner,0);assert.equal(match.state().players[0].result,'win');
 assert.equal(match.act(0,{action:'again',version:0}),false);assert(act(0,'again'));
 assert(match.state().players.every(p=>p.cards.length===1));assert.equal(match.state().done,false);
 const tie=createRound(['Ana','Beto'],deck('10S','KH'),false);tie.play(0,'stand');tie.play(1,'stand');
 assert.equal(tie.snapshot().duelWinner,null);assert(tie.snapshot().players.every(p=>p.result==='tie'));
});

test('retomada conserva cartas, baralho e vez, inclusive checkpoint antigo com2cartas',()=>{
 const original=createMatch(['Ana','Beto'],()=>deck('AS','9H','10D','KC'),{againstDealer:false});
 original.act(0,{action:'hit',version:0});const saved=original.checkpoint();
 const restored=createMatch(['Ana','Beto'],()=>{throw Error('Não deve redistribuir');},{againstDealer:false,saved});
 assert.deepEqual(restored.checkpoint(),saved);assert.equal(restored.state().turn,0);
 const old={players:[{name:'Ana',cards:['AS','10D'],result:null}],dealer:['9H','8S'],remaining:['6C'],turn:0,done:false,duelWinner:null};
 const legacy=createRound(['Ana'],[],true,old);assert.deepEqual(legacy.checkpoint(),old);
 assert.deepEqual(legacy.snapshot().dealer,['9H',null]);assert.equal(handValue(legacy.snapshot().players[0].cards),11);
});

test('adaptador online e Sala da turma usam1carta e mantêm a mão adversária privada',()=>{
 const state={players:[{name:'Ana'},{name:'Beto'}],data:blackjackAdapter.create()};blackjackAdapter.join(state);
 assert(state.data.match.round.players.every(p=>p.cards.length===1));
 const view=blackjackAdapter.view(state,0).snapshot;assert.equal(view.players[0].cards.length,1);
 assert.deepEqual(view.players[1].cards,[null]);assert.deepEqual(view.dealer,[]);
});

test('checkpoint antigo concluído conserva resultado e a próxima rodada aplica a variante nova',()=>{
 const saved={version:7,round:{players:[{name:'Ana',cards:['AS','10D'],result:'win'}],dealer:['9H','8S'],remaining:['6C'],turn:-1,done:true,duelWinner:null}};
 const match=createMatch(['Ana'],()=>deck('AS','9H','10D','6C'),{saved});
 assert.deepEqual(match.checkpoint(),saved);assert.equal(match.state().players[0].result,'win');
 assert(match.act(0,{action:'again',version:7}));const view=match.state();
 assert.equal(view.players[0].cards.length,1);assert.equal(view.dealer.length,1);assert.equal(view.done,false);assert.equal(handValue(view.players[0].cards),1);
});
