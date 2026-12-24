import test from 'node:test';
import assert from 'node:assert/strict';
import {createHangman,restoreHangman,normalizeWord} from './game.mjs';
import {WORDS,WORD_CATEGORIES,pickWord} from './words.mjs';
function fixture({players=3,rounds=3,mode='online',difficulty='medium'}={}){
  const game=createHangman({leader:{id:'a',name:'Ana'},config:{mode,rounds,difficulty},random:()=>0});
  for(let i=1;i<players;i++)assert(game.dispatch(String.fromCharCode(97+i),{type:'join',name:'Pessoa '+i}).ok);
  assert(game.dispatch('a',{type:'start'}).ok);return game;
}
function cmd(game,actor,type,fields={}){const v=game.view(actor);return game.dispatch(actor,{type,matchId:v.matchId,roundId:v.roundId,round:v.round,...fields});}
function choose(game,word='GATO',category='Animais'){return cmd(game,game.view('a').authorId,'set-word',{word,category});}
function guess(game,letter){return cmd(game,game.view('a').turnId,'guess',{letter});}

test('solo catalog and normalization support the A to Z keyboard',()=>{
  assert(WORDS.length>=300);assert(WORD_CATEGORIES.length>=6);
  assert.equal(normalizeWord('ação ÇÃO'),'ACAO CAO');assert.deepEqual(pickWord(()=>0),WORDS[0]);
  assert.throws(()=>pickWord(Math.random,'inexistente'));
  const g=fixture({players:1,mode:'solo',rounds:1});let v=g.view('a');
  assert.equal(v.phase,'guessing');assert.equal(v.turnId,'a');assert.equal(v.word,'');
  const secret=g.checkpoint().word,letters=[...new Set(normalizeWord(secret).replace(/[^A-Z]/g,''))];
  assert.equal(v.maskedWord.length,secret.length);for(const letter of letters)assert(guess(g,letter).ok);
  v=g.view('a');assert.equal(v.phase,'finished');assert.equal(v.word,secret);assert.equal(v.outcome,'won');assert.equal(v.players[0].score,letters.length+3);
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

test('author rotation skips departures without repeating the last author',()=>{
  const game=fixture({rounds:4});
  function completeRound(){
    assert(choose(game,'AB').ok);
    assert(guess(game,'A').ok);
    assert(guess(game,'B').ok);
  }
  assert.equal(game.view('a').authorId,'a');
  completeRound();
  assert(cmd(game,'a','next').ok);
  assert.equal(game.view('b').authorId,'b');
  completeRound();
  assert(game.dispatch('a',{type:'leave'}).ok);
  const resumed=restoreHangman(game.checkpoint());
  assert(cmd(resumed,'b','next').ok);
  assert.equal(resumed.view('b').authorId,'c');
  assert.equal(cmd(resumed,'b','set-word',{word:'ANTIGA'}).ok,false);
  assert(resumed.dispatch('a',{type:'join'}).ok);
  assert.equal(resumed.view('a').authorId,'c');
  assert(choose(resumed,'AB').ok);
  assert(guess(resumed,'A').ok);
  assert(guess(resumed,'B').ok);
  assert(cmd(resumed,'b','next').ok);
  assert.equal(resumed.view('a').authorId,'a');
});

test('departing author is replaced by the next online seat, even after the order wraps',()=>{
  const game=fixture({rounds:3});
  assert(choose(game,'AB').ok);
  assert(guess(game,'A').ok);
  assert(guess(game,'B').ok);
  assert(cmd(game,'a','next').ok);
  assert(choose(game,'AB').ok);
  assert(game.dispatch('b',{type:'leave'}).ok);
  assert.equal(game.view('c').authorId,'c');
  assert.equal(game.view('a').phase,'choosing');
  assert.equal(game.view('a').word,'');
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

function solveSolo(game){for(const letter of new Set(normalizeWord(game.checkpoint().word).replace(/[^A-Z]/g,'')))assert(guess(game,letter).ok);}
function loseSolo(game){const secret=normalizeWord(game.checkpoint().word);for(const letter of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter(letter=>!secret.includes(letter)).slice(0,6))assert(guess(game,letter).ok);}
test('solo levels validate configuration and start at distinct difficulty targets',()=>{
 for(const [difficulty,target] of Object.entries({easy:1,medium:10,hard:20})){
  const g=fixture({players:1,mode:'solo',difficulty});assert.equal(g.view('a').config.difficulty,difficulty);assert.equal(g.view('a').soloDifficulty,target);assert(g.view('a').wordDifficulty>=target);
 }
 const defaults=fixture({players:1,mode:'solo'});assert.equal(defaults.view('a').config.difficulty,'medium');
 assert.throws(()=>createHangman({leader:{id:'a'},config:{mode:'solo',difficulty:'impossible'}}));
 const online=fixture({players:2});assert.equal(online.view('a').config.difficulty,undefined);assert.equal(online.view('a').soloDifficulty,undefined);assert.equal(online.view('a').phase,'choosing');
 const local=fixture({players:2,mode:'local'});assert.equal(local.view('a').phase,'choosing');assert.equal(local.view('a').soloDifficulty,undefined);
});
test('solo advances only after wins, persists difficulty and prevents repeated words after restore',()=>{
 const g=fixture({players:1,mode:'solo',difficulty:'easy',rounds:4}),used=[g.checkpoint().word];solveSolo(g);assert.equal(g.view('a').soloDifficulty,1);assert(cmd(g,'a','next').ok);assert.equal(g.view('a').soloDifficulty,2);used.push(g.checkpoint().word);
 loseSolo(g);assert.equal(g.view('a').outcome,'lost');assert(cmd(g,'a','next').ok);assert.equal(g.view('a').soloDifficulty,2);used.push(g.checkpoint().word);assert.equal(new Set(used).size,3);
 const restored=restoreHangman(g.checkpoint(),{random:()=>0});assert.equal(restored.view('a').soloDifficulty,2);assert.equal(restored.checkpoint().word,g.checkpoint().word);assert.deepEqual(restored.checkpoint().usedWords,g.checkpoint().usedWords);
 solveSolo(restored);assert(cmd(restored,'a','next').ok);assert.equal(restored.view('a').soloDifficulty,3);assert(!used.includes(restored.checkpoint().word));solveSolo(restored);
 assert(cmd(restored,'a','rematch').ok);assert.equal(restored.view('a').soloDifficulty,1);assert.deepEqual(restored.checkpoint().usedWords,[]);assert(restored.dispatch('a',{type:'start'}).ok);assert.equal(restored.view('a').round,1);assert.equal(restored.view('a').soloDifficulty,1);
});
test('solo difficulty is capped and legacy checkpoints remain restorable',()=>{
 const g=fixture({players:1,mode:'solo',difficulty:'hard',rounds:3}),checkpoint=g.checkpoint();checkpoint.soloDifficulty=30;const capped=restoreHangman(checkpoint,{random:()=>0});solveSolo(capped);assert(cmd(capped,'a','next').ok);assert.equal(capped.view('a').soloDifficulty,30);
 const legacy=g.checkpoint();delete legacy.config.difficulty;delete legacy.soloDifficulty;delete legacy.wordDifficulty;delete legacy.usedWords;const restored=restoreHangman(legacy,{random:()=>0});assert.equal(restored.view('a').config.difficulty,'medium');assert.equal(restored.view('a').soloDifficulty,10);assert(restored.checkpoint().usedWords.includes(legacy.word));
});

test('thirty hard solo rounds never repeat or lower word difficulty at the cap',()=>{
 const game=fixture({players:1,mode:'solo',difficulty:'hard',rounds:30}),used=new Set();let previous=0;
 for(let round=1;round<=30;round++){const checkpoint=game.checkpoint(),view=game.view('a');assert(!used.has(checkpoint.word));used.add(checkpoint.word);assert(view.wordDifficulty>=previous);previous=view.wordDifficulty;solveSolo(game);if(round<30)assert(cmd(game,'a','next').ok);}
 assert.equal(game.view('a').phase,'finished');assert.equal(game.view('a').soloDifficulty,30);assert.equal(used.size,30);
});
