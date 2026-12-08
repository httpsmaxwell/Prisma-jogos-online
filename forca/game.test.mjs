import test from 'node:test';
import assert from 'node:assert/strict';
import {createHangman,restoreHangman,normalizeWord} from './game.mjs';
import {WORDS,WORD_CATEGORIES,pickWord} from './words.mjs';
function fixture({players=3,rounds=3,mode='online'}={}){
  const game=createHangman({leader:{id:'a',name:'Ana'},config:{mode,rounds},random:()=>0});
  for(let i=1;i<players;i++)assert(game.dispatch(String.fromCharCode(97+i),{type:'join',name:'Pessoa '+i}).ok);
  assert(game.dispatch('a',{type:'start'}).ok);return game;
}
function cmd(game,actor,type,fields={}){const v=game.view(actor);return game.dispatch(actor,{type,matchId:v.matchId,roundId:v.roundId,round:v.round,...fields});}
function choose(game,word='GATO',category='Animais'){return cmd(game,game.view('a').authorId,'set-word',{word,category});}
function guess(game,letter){return cmd(game,game.view('a').turnId,'guess',{letter});}

test('solo catalog and normalization support the A to Z keyboard',()=>{
  assert(WORDS.length>=60);assert.equal(WORD_CATEGORIES.length,6);
  assert.equal(normalizeWord('ação ÇÃO'),'ACAO CAO');assert.deepEqual(pickWord(()=>0),WORDS[0]);
  assert.throws(()=>pickWord(Math.random,'inexistente'));
  const g=fixture({players:1,mode:'solo',rounds:1});let v=g.view('a');
  assert.equal(v.phase,'guessing');assert.equal(v.turnId,'a');assert.equal(v.word,'');assert.equal(v.maskedWord.length,4);
  for(const letter of ['G','A','T','O'])assert(guess(g,letter).ok);
  v=g.view('a');assert.equal(v.phase,'finished');assert.equal(v.word,'GATO');assert.equal(v.outcome,'won');assert.equal(v.players[0].score,7);
});

test('lobby requires two online participants, only leader configures and starts; roster has no artificial cap',()=>{
  const g=createHangman({leader:{id:'a',name:'Ana'}});
  assert.equal(g.dispatch('a',{type:'start'}).ok,false);
  for(let i=0;i<80;i++)assert(g.dispatch('p'+i,{type:'join',name:'Pessoa'}).ok);
  assert.equal(g.view('a').players.length,81);
  assert.equal(g.dispatch('p0',{type:'start'}).ok,false);
  assert.equal(g.dispatch('p0',{type:'configure',config:{rounds:1}}).ok,false);
  assert.equal(g.dispatch('a',{type:'configure',config:{rounds:0}}).ok,false);
  assert(g.dispatch('a',{type:'start'}).ok);assert.equal(g.view('a').phase,'choosing');
  assert.equal(g.dispatch('stranger',{type:'join',name:'Fora'}).ok,false);
});

test('author alone sets a validated word; accents reveal on matching key and separators are automatic',()=>{
  const g=fixture({players:2});
  assert.equal(cmd(g,'b','set-word',{word:'AÇÃO',category:'Palavra'}).ok,false);
  for(const word of ['A','123','--','AB--CD','A1B','A'.repeat(25),'🦊'])assert.equal(choose(g,word).ok,false,word);
  assert.equal(choose(g,'AÇÃO','x'.repeat(33)).ok,false);
  assert(choose(g,' PÃO-DE-LÓ ','Comida').ok);
  let v=g.view('b');assert.equal(v.word,'');assert.equal(g.view('a').word,'PÃO-DE-LÓ');
  assert.deepEqual(v.maskedWord,[null,null,null,'-',null,null,'-',null,null]);
  assert.equal(cmd(g,'a','guess',{letter:'P'}).ok,false);
  assert(guess(g,'A').ok);v=g.view('b');assert.equal(v.maskedWord[1],'Ã');
  assert.equal(cmd(g,'b','guess',{letter:'Á'}).ok,false);
  assert.equal(cmd(g,'b','guess',{letter:'A'}).ok,false);
  assert.equal(cmd(g,'b','guess',{letter:'ab'}).ok,false);
});

test('one letter per alternating guesser, shared errors, scoring and author rotation',()=>{
  const g=fixture({rounds:2});assert(choose(g).ok);
  assert.equal(g.view('a').turnId,'b');assert.equal(cmd(g,'c','guess',{letter:'G'}).ok,false);
  assert(guess(g,'G').ok);assert.equal(g.view('a').turnId,'c');
  assert(guess(g,'A').ok);assert(guess(g,'T').ok);assert(guess(g,'O').ok);
  let v=g.view('a');assert.equal(v.phase,'result');assert.deepEqual(v.players.map(p=>p.score),[0,2,5]);
  assert.equal(cmd(g,'b','next').ok,false);assert(cmd(g,'a','next').ok);
  v=g.view('a');assert.equal(v.authorId,'b');assert.equal(v.round,2);assert.equal(v.phase,'choosing');
  assert(choose(g,'UVA','Fruta').ok);
  for(const letter of ['B','C','D','E','F','G'])assert(guess(g,letter).ok);
  v=g.view('a');assert.equal(v.phase,'finished');assert.equal(v.word,'UVA');assert.equal(v.outcome,'lost');assert.equal(v.players[1].score,5);
  assert.deepEqual(v.ranking.map(p=>p.rank),[1,1,3]);
  assert.equal(cmd(g,'b','rematch').ok,false);const match=v.matchId;
  assert(cmd(g,'a','rematch').ok);v=g.view('a');assert.equal(v.phase,'lobby');assert.notEqual(v.matchId,match);assert(v.players.every(p=>p.score===0));
});

test('stale rounds cannot set words or pick letters and repeated actions do not score twice',()=>{
  const g=fixture();const before=g.view('a');
  assert.equal(cmd(g,'a','set-word',{word:'GATO',roundId:'old'}).ok,false);
  assert(choose(g).ok);assert.equal(cmd(g,'b','guess',{letter:'G',matchId:'old'}).ok,false);
  assert(guess(g,'G').ok);assert.equal(cmd(g,'c','guess',{letter:'G'}).ok,false);
  assert.deepEqual(g.view('a').players.map(p=>p.score),[0,1,0]);assert.equal(g.tick(Date.now()+99999999),false);
  assert.equal(g.view('a').roundId,before.roundId);
});

test('private restore retains secret/progress; public recovery omits secret and restarts unconfirmed round without points',()=>{
  const g=fixture();assert(choose(g,'SEGREDO','Objeto').ok);assert(guess(g,'S').ok);
  const privateState=g.checkpoint(),publicState=g.recoveryCheckpoint(),v=g.view('a');
  assert(!Object.hasOwn(publicState,'word'));assert(!JSON.stringify(publicState).includes('SEGREDO'));
  const privateRestored=restoreHangman(privateState);assert.equal(privateRestored.view('a').word,'SEGREDO');assert.deepEqual(privateRestored.view('b').guessedLetters,['S']);
  const recovered=restoreHangman(publicState);let r=recovered.view('a');
  assert.equal(r.phase,'choosing');assert.equal(r.round,v.round);assert.notEqual(r.roundId,v.roundId);assert.equal(r.word,'');assert(r.players.every(p=>p.score===0));
  assert(choose(recovered,'NOVA').ok);assert.equal(cmd(recovered,'b','guess',{letter:'E',roundId:v.roundId}).ok,false);
  const choosing=fixture();assert.equal(restoreHangman(choosing.recoveryCheckpoint()).view('b').phase,'choosing');
});

test('disconnect skips guessing turn, author departure safely restarts and migration preserves active leader',()=>{
  const g=fixture();assert(choose(g).ok);const round=g.view('a').roundId;
  assert(g.dispatch('b',{type:'presence',online:false}).ok);assert.equal(g.view('a').turnId,'c');
  assert(g.dispatch('b',{type:'join'}).ok);assert(guess(g,'G').ok);
  assert(g.dispatch('a',{type:'leave'}).ok);const v=g.view('b');
  assert.equal(v.leaderId,'b');assert.equal(v.authorId,'b');assert.equal(v.phase,'choosing');assert.notEqual(v.roundId,round);assert(v.players.every(p=>p.score===0));
  assert.equal(g.migrateLeader('c'),true);assert.equal(g.view('c').leaderId,'c');
  assert.equal(g.migrateLeader('a'),false);
  assert(g.dispatch('a',{type:'join'}).ok);
  assert.equal(g.view('a').authorId,'b','returning former author does not reclaim the restarted word');
  assert.equal(cmd(g,'a','set-word',{word:'ANTIGA',category:'Teste'}).ok,false);
  assert(choose(g,'NOVA').ok);
  assert.equal(cmd(g,'c','guess',{letter:'G',roundId:round}).ok,false);
});
