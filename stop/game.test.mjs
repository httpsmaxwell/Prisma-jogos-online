import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CATEGORIES,LETTERS} from './categories.mjs';
import {createStop,restoreStop,sha256,normalizeAnswer} from './game.mjs';

function fixture(config={}) {
  const game=createStop({leader:{id:'a',name:'Ana'},config,now:1000,random:()=>0});
  assert.equal(game.dispatch('b',{type:'join',name:'Beto'},1000).ok,true);
  assert.equal(game.view('a').phase,'lobby');
  assert.equal(game.dispatch('a',{type:'start'},-3000).ok,true);
  begin(game,1000);
  return game;
}
function begin(game,now){const v=game.view('a');assert.equal(game.dispatch(v.leaderId,{type:'begin',matchId:v.matchId,roundId:v.roundId,drawId:v.draw.id},now).ok,true);}
function command(game,id,type,extra={},now=1001){return game.dispatch(id,{type,round:game.view(id).round,matchId:game.view(id).matchId,roundId:game.view(id).roundId,...extra},now);}
function answer(game,id,values,now=1001,revision=1){return command(game,id,'draft',{answers:Object.fromEntries(values.map((value,index)=>[game.view(id).categories[index].id,value])),revision},now);}

test('60 categories, 26 unique letters; Unicode normalization and SHA-256 standard vectors',()=>{
  assert.equal(CATEGORIES.length,60);assert.equal(new Set(CATEGORIES.map(c=>c.id)).size,60);assert.equal(LETTERS.length,26);
  assert.equal(normalizeAnswer('  ÁGUA   de coco  '),'AGUA DE COCO');
  for(const input of ['','abc','Água 🦊','a'.repeat(1000)])assert.equal(sha256(input),createHash('sha256').update(input).digest('hex'));
});

test('leader config/start only; no auto-start, unlimited roster, reconnection-only after start',()=>{
  const g=createStop({leader:{id:'a',name:'Ana'},now:0});
  assert.equal(g.dispatch('a',{type:'start'},0).ok,false);
  for(let i=0;i<150;i++)assert.equal(g.dispatch('p'+i,{type:'join',name:'Pessoa '+i},0).ok,true);
  assert.equal(g.view('a').players.length,151);assert.equal(g.view('a').phase,'lobby');
  assert.equal(g.dispatch('p0',{type:'start',actor:'a'},0).ok,false);
  assert.equal(g.dispatch('p0',{type:'configure',config:{rounds:1}},0).ok,false);
  assert.equal(g.dispatch('a',{type:'configure',config:{rounds:27}},0).ok,false);
  assert.equal(g.dispatch('a',{type:'start'},0).ok,true);
  assert.equal(g.dispatch('new',{type:'join',name:'Nova'},1).ok,false);
  assert.equal(g.dispatch('p0',{type:'presence',online:false},1).ok,true);
  assert.equal(g.dispatch('p0',{type:'join',name:'Outro nome'},2).ok,true);
  assert.equal(g.view('p0').players.find(p=>p.id==='p0').name,'Pessoa 0');
});

test('8 categories per round, unique letters, distinct category sets even with fixed RNG; rounds and rematch',()=>{
  const g=fixture({rounds:26,roundMs:1000,stopLockMs:0,reviewMs:1000});
  const letters=new Set();let previous='';let now=1000;
  const matchId=g.view('a').matchId;
  for(let round=1;round<=26;round++){
    const v=g.view('a');assert.equal(v.round,round);assert.equal(v.categories.length,8);assert.equal(new Set(v.categories.map(c=>c.id)).size,8);
    assert.ok(!letters.has(v.letter));letters.add(v.letter);
    const ids=v.categories.map(c=>c.id).sort().join();assert.notEqual(ids,previous);previous=ids;
    command(g,'a','stop',{},now);command(g,'a','finish-review',{},now+1000);assert.equal(g.view('a').phase,round===26?'finished':'results');
    assert.equal(command(g,'b','next',{},now+1000).ok,false);
    command(g,'a','next',{},now+=1000);if(g.view('a').phase==='drawing'){now+=4000;begin(g,now);}
  }
  assert.equal(g.view('a').phase,'finished');assert.equal(letters.size,26);
  command(g,'a','rematch',{},now);assert.equal(g.view('a').phase,'lobby');assert.notEqual(g.view('a').matchId,matchId);
});

test('STOP locked for 30s; no full sheet required, answers private and fixed at cutoff',()=>{
  const g=fixture();const letter=g.view('a').letter;
  answer(g,'a',[letter+' secreto']);answer(g,'b',[letter+' privado']);
  const v=g.view('a');assert.equal(v.answers.length,0);assert.equal(v.ownAnswers[v.categories[0].id],letter+' secreto');assert.ok(!JSON.stringify(v).includes('privado'));
  assert.equal(command(g,'b','stop',{},30999).ok,false);
  assert.equal(command(g,'b','stop',{},31000).ok,true);assert.equal(g.view('a').phase,'review');
  assert.equal(g.view('a').answers.length,16);
  assert.equal(answer(g,'a',[letter+' adulterado'],31001,2).ok,false);
  assert.equal(g.view('a').answers.find(r=>r.playerId==='a').text,letter+' secreto');
});

test('writing timeout is absolute; review waits indefinitely for the leader and scores only once',()=>{
  const g=fixture();g.tick(121000);assert.equal(g.view('a').phase,'review');assert.equal(g.view('a').endedAt,121000);assert.equal(g.view('a').reviewDeadline,0);
  g.tick(999999999);assert.equal(g.view('a').phase,'review');assert.equal(command(g,'b','finish-review',{},999999999).ok,false);
  assert.equal(command(g,'a','finish-review',{round:0},999999999).ok,false);
  assert.equal(command(g,'a','finish-review',{roundId:'old'},999999999).ok,false);
  assert.equal(command(g,'a','finish-review',{matchId:'old'},999999999).ok,false);
  assert.equal(command(g,'a','finish-review',{},999999999).ok,true);const scores=g.view('a').ranking;
  assert.equal(command(g,'a','finish-review',{},999999999).ok,false);g.tick(9999999999);assert.deepEqual(g.view('a').ranking,scores);
  const h=fixture();h.tick(200000);assert.equal(h.view('a').phase,'review');
});

test('legacy review timers are discarded on restore and the new leader finishes the open review manually',()=>{
  const g=fixture({reviewMs:-1});
  assert.equal(Object.hasOwn(g.view('a').config,'reviewMs'),false,'obsolete configuration is ignored');
  const letter=g.view('a').letter,category=g.view('a').categories[0].id;
  answer(g,'a',[letter+' resposta']);command(g,'a','stop',{},31000);
  const old=g.checkpoint();old.config.reviewMs=1000;old.reviewDeadline=32000;
  const restored=restoreStop(old);restored.tick(999999999);
  assert.equal(restored.view('a').phase,'review');assert.equal(restored.view('a').reviewDeadline,0);
  assert.equal(Object.hasOwn(restored.view('a').config,'reviewMs'),false);
  restored.dispatch('a',{type:'presence',online:false},999999999);
  assert.equal(restored.view('b').leaderId,'b');
  assert.equal(command(restored,'b','dispute',{playerId:'a',categoryId:category},999999999).ok,true);
  assert.equal(command(restored,'b','vote',{playerId:'a',categoryId:category,valid:false},999999999).ok,true);
  assert.equal(command(restored,'b','finish-review',{},999999999).ok,true);
  assert.equal(restored.view('b').phase,'results');
  const score=restored.view('b').ranking;
  assert.equal(command(restored,'b','finish-review',{},999999999).ok,false);
  assert.deepEqual(restored.view('b').ranking,score);
});

test('10 unique, 5 normalized repeated, 0 invalid; -2 each distinct outing, no disconnect penalty',()=>{
  const g=fixture();const l=g.view('a').letter;
  answer(g,'a',[l+' água',l+' único','ERRADO']);answer(g,'b',[l+' AGUA',l+' diferente','']);
  command(g,'a','outing',{eventId:'exit-1',at:2000},2000);command(g,'a','outing',{eventId:'exit-1',at:2000},2001);command(g,'a','outing',{eventId:'exit-2',at:2002},2002);
  g.dispatch('b',{type:'presence',online:false},2003);g.dispatch('b',{type:'join'},2004);
  assert.deepEqual(g.view('a').ownOutingIds,['exit-1','exit-2']);
  command(g,'a','stop',{},31000);
  assert.equal(command(g,'a','outing',{eventId:'late',at:32000},32000).ok,false);
  assert.equal(command(g,'b','outing',{eventId:'offline-report',at:25000},32000).ok,true);
  command(g,'a','finish-review',{},91000);const scores=g.view('a').roundResults;
  assert.deepEqual(scores.map(r=>[r.playerId,r.points,r.penalty,r.total]),[['a',15,4,11],['b',15,2,13]]);
});

test('review: dispute, one vote per actor, no own vote, majority and manual finish; wrong letter never rescued',()=>{
  const g=fixture();const l=g.view('a').letter,cat=g.view('a').categories[0].id;
  answer(g,'a',[l+' resposta']);answer(g,'b',['ZZZ']);command(g,'a','stop',{},31000);
  assert.equal(command(g,'b','dispute',{playerId:'a',categoryId:cat},31001).ok,true);
  assert.equal(command(g,'a','vote',{playerId:'a',categoryId:cat,valid:true},31002).ok,false);
  command(g,'b','vote',{playerId:'a',categoryId:cat,valid:false},31003);command(g,'b','vote',{playerId:'a',categoryId:cat,valid:false},31004);
  const row=g.view('a').answers.find(r=>r.playerId==='a'&&r.categoryId===cat);assert.deepEqual(row.votes,{valid:0,invalid:1});assert.equal(row.points,0);
  command(g,'a','dispute',{playerId:'b',categoryId:cat},31005);command(g,'a','vote',{playerId:'b',categoryId:cat,valid:true},31006);
  command(g,'a','finish-review',{},91000);assert.equal(command(g,'b','vote',{playerId:'a',categoryId:cat,valid:true},91000).ok,false);assert.ok(g.view('a').roundResults.every(r=>r.points===0));
});

test('leader transfer, private restore and recovery commitments preserve identity, penalties and scores',()=>{
  const g=fixture();const l=g.view('a').letter;
  answer(g,'a',[l+' segredo']);answer(g,'b',[l+' salvo']);command(g,'b','outing',{eventId:'one',at:2000},2000);
  const saltA=g.view('a').ownSalt,saltB=g.view('b').ownSalt;
  const privateSaved=g.checkpoint();assert.ok(JSON.stringify(privateSaved).includes('segredo'));
  const publicSaved=g.recoveryCheckpoint();assert.ok(!JSON.stringify(publicSaved).includes('segredo'));assert.ok(!JSON.stringify(publicSaved).includes('salvo'));
  assert.ok(!JSON.stringify(publicSaved).includes(saltA));assert.ok(!JSON.stringify(publicSaved).includes(saltB));
  const h=restoreStop(publicSaved);h.dispatch('a',{type:'presence',online:false},22000);assert.equal(h.view('b').leaderId,'b');assert.equal(h.migrateLeader('b',22001),false);
  assert.equal(g.view('b').ownRecoveryPending,false);
  assert.equal(h.view('b').ownRecoveryPending,true);assert.equal(h.view('b').ownRevision,1);
  assert.deepEqual(h.view('b').ownAnswers,{});assert.equal(h.view('b').ownSalt,'');
  const cats=h.view('b').categories,answers={[cats[0].id]:l+' salvo'};
  assert.equal(h.recoverDraft('b',{round:1,revision:1,salt:saltB,answers:{[cats[0].id]:l+' forjado'}},122000).ok,false);
  assert.equal(h.recoverDraft('b',{round:1,revision:1,salt:saltA,answers},122000).ok,false);
  assert.equal(h.recoverDraft('b',{round:1,revision:1,salt:saltB,answers},122000).ok,true);assert.equal(h.view('b').phase,'review');
  assert.equal(h.view('b').ownRecoveryPending,false);assert.equal(h.view('b').ownRevision,1);assert.equal(h.view('b').ownSalt,saltB);
  assert.equal(h.view('b').ownAnswers[cats[0].id],l+' salvo');assert.deepEqual(h.view('b').ownOutingIds,['one']);
  const restored=restoreStop(privateSaved);assert.equal(restored.view('a').ownAnswers[cats[0].id],l+' segredo');
  h.tick(999999999);assert.equal(h.view('b').phase,'review');
  assert.equal(h.recoverDraft('a',{round:1,revision:1,salt:saltA,answers:{[cats[0].id]:l+' segredo'}},999999999).ok,true);
  assert.equal(command(h,'b','finish-review',{},999999999).ok,true);
  assert.equal(h.recoverDraft('a',{round:1,revision:1,salt:saltA,answers:{[cats[0].id]:l+' segredo'}},999999999).ok,false);
  assert.deepEqual(h.view('b').roundResults.find(r=>r.playerId==='b'),{playerId:'b',points:10,penalty:2,total:8});
});

test('payload identity cannot write another participant and stale revisions/rounds reject',()=>{
  const g=fixture();const l=g.view('a').letter;
  answer(g,'a',[l+' primeiro']);assert.equal(answer(g,'a',[l+' antigo'],1002,1).ok,false);
  command(g,'b','draft',{playerId:'a',actorId:'a',revision:2,answers:{[g.view('a').categories[0].id]:l+' outro'}},1003);
  assert.equal(Object.values(g.view('a').ownAnswers)[0],l+' primeiro');
  assert.equal(command(g,'a','draft',{round:0,revision:3,answers:{}},1004).ok,false);
  assert.equal(command(g,'a','draft',{matchId:'previous',revision:3,answers:{}},1004).ok,false);
});

test('scores accumulate, validation changes duplicate points, ties share rank; negative scores remain',()=>{
  const g=fixture({rounds:2,roundMs:1000,stopLockMs:0,reviewMs:1000});
  let letter=g.view('a').letter,cat=g.view('a').categories[0].id;
  answer(g,'a',[letter+' igual']);answer(g,'b',[letter+' IGUAL']);
  command(g,'a','stop',{},1002);command(g,'a','dispute',{playerId:'b',categoryId:cat},1003);command(g,'a','vote',{playerId:'b',categoryId:cat,valid:false},1004);
  command(g,'a','finish-review',{},2002);assert.equal(g.view('a').roundResults.find(r=>r.playerId==='a').points,10);
  command(g,'a','next',{},2002);begin(g,6002);letter=g.view('a').letter;answer(g,'b',[letter+' válida'],6003);command(g,'a','stop',{},6004);command(g,'a','finish-review',{},7004);command(g,'a','next',{},7004);
  assert.equal(g.view('a').phase,'finished');assert.deepEqual(g.view('a').ranking.map(r=>[r.score,r.rank]),[[10,1],[10,1]]);
  const h=fixture();command(h,'a','outing',{eventId:'one'},2000);command(h,'a','stop',{},31000);command(h,'a','finish-review',{},91000);assert.equal(h.view('a').ranking.find(r=>r.id==='a').score,-2);
});


test('shared drawing survives restore, only leader rerolls/confirms, stale spins reject and clocks start on confirmation',()=>{
  const g=createStop({leader:{id:'a',name:'Ana'},now:0,random:()=>0});
  g.dispatch('b',{type:'join',name:'Beto'},0);g.dispatch('a',{type:'start'},1000);
  let v=g.view('a');const original=v.draw;
  assert.equal(v.phase,'drawing');assert.equal(v.deadline,0);assert.equal(v.usedLetters.length,0);
  assert.deepEqual(g.view('b').draw,original);
  const drawCommand=type=>({type,matchId:v.matchId,roundId:v.roundId,drawId:v.draw.id});
  assert.equal(g.dispatch('b',drawCommand('spin'),5000).ok,false);
  assert.equal(g.dispatch('a',drawCommand('begin'),4999).ok,false);
  assert.equal(g.dispatch('a',drawCommand('spin'),5000).ok,true);
  assert.equal(g.dispatch('a',drawCommand('spin'),9000).ok,false,'old request cannot reroll latest result');
  v=g.view('a');assert.equal(v.draw.attempt,2);assert.notEqual(v.letter,original.letter);assert.equal(v.usedLetters.length,0);
  const h=restoreStop(g.recoveryCheckpoint());assert.deepEqual(h.view('b').draw,v.draw);
  h.dispatch('a',{type:'presence',online:false},9000);assert.equal(h.view('b').leaderId,'b');
  v=h.view('b');assert.equal(h.dispatch('b',drawCommand('begin'),12000).ok,false,'one connected player cannot start writing');
  h.dispatch('a',{type:'join'},12000);
  assert.equal(h.dispatch('b',drawCommand('begin'),12000).ok,true);
  v=h.view('a');assert.equal(v.phase,'writing');assert.equal(v.startedAt,12000);assert.equal(v.deadline,132000);
  assert.deepEqual(v.usedLetters,[v.letter]);assert.equal(v.categories.length,8);
});


test('players cannot dispute their own response',()=>{const g=fixture();const v=g.view('a');command(g,'a','stop',{},31000);assert.equal(command(g,'a','dispute',{playerId:'a',categoryId:v.categories[0].id},31001).ok,false);});


test('leader selects exactly eight fixed categories; invalid selections reject and survive restore',()=>{
 const ids=CATEGORIES.slice(0,8).map(category=>category.id);
 const g=createStop({leader:{id:'a',name:'Ana'},now:0,random:()=>0});
 g.dispatch('b',{type:'join',name:'Beto'},0);
 const config={rounds:2,categoryMode:'custom',categoryIds:ids};
 assert.equal(g.dispatch('b',{type:'configure',config},0).ok,false);
 for(const categoryIds of [ids.slice(0,7),[...ids,ids[0]],[...ids.slice(0,7),ids[0]],[...ids.slice(0,7),'missing']]){
  assert.equal(g.dispatch('a',{type:'configure',config:{...config,categoryIds}},0).ok,false);
 }
 assert.equal(g.dispatch('a',{type:'configure',config},0).ok,true);
 const restored=restoreStop(g.checkpoint());assert.deepEqual(restored.view('a').config.categoryIds,ids);
 assert(restored.dispatch('a',{type:'start'},0).ok);begin(restored,4000);
 assert.deepEqual(restored.view('a').categories.map(c=>c.id).sort(),[...ids].sort());
 assert(command(restored,'a','stop',{},34000).ok);assert(command(restored,'a','finish-review',{},34001).ok);
 assert(command(restored,'a','next',{},34002).ok);begin(restored,38002);
 assert.deepEqual(restored.view('a').categories.map(c=>c.id).sort(),[...ids].sort());
});
