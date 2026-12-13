import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrace,restoreTrace,normalizeWord} from './game.mjs';
import {WORDS,pickChoices} from './words.mjs';
function fixture(config={rounds:1},count=3){const game=createTrace({leader:{id:'a',name:'Ana'},config,now:1000,random:()=>0});for(let i=1;i<count;i++)assert(game.dispatch(String.fromCharCode(97+i),{type:'join',name:'Pessoa '+i},1000).ok);return game;}
function cmd(g,actor,type,extra={},now=1000){const v=g.view(actor,now);return g.dispatch(actor,{type,matchId:v.matchId,roundId:v.roundId,...extra},now);}
function start(g){assert(cmd(g,'a','start').ok);const artist=g.view('a').artistId;assert(cmd(g,artist,'choose',{index:0}).ok);return artist;}
const stroke=(id='s1')=>({id,color:'#111111',width:5,points:[[0,0],[.4,.6],[1,1]]});

test('catalog offers three distinct drawable words at every level',()=>{
 assert(WORDS.length>=150);assert.equal(new Set(WORDS.map(w=>normalizeWord(w.word))).size,WORDS.length);
 for(const difficulty of ['easy','medium','hard']){const options=pickChoices(difficulty,[],()=>0);assert.equal(options.length,3);assert(options.every(w=>w.difficulty===difficulty));assert.equal(new Set(options.map(w=>w.word)).size,3);}
 assert.equal(normalizeWord('Água-viva!'),'AGUAVIVA');
});

test('lobby validates configuration, two-player minimum, eight-player maximum and leader authority',()=>{
 const g=createTrace({leader:{id:'a',name:'Ana'}});assert.equal(cmd(g,'a','start').ok,false);
 assert.equal(cmd(g,'a','configure',{config:{turnSeconds:2}}).ok,false);
 for(let i=1;i<8;i++)assert(cmd(g,'p'+i,'join',{name:'Pessoa '+i}).ok);
 assert.equal(cmd(g,'extra','join',{name:'Extra'}).ok,false);assert.equal(cmd(g,'p1','start').ok,false);assert.equal(cmd(g,'p1','configure',{config:{rounds:5}}).ok,false);
 assert(cmd(g,'a','configure',{config:{rounds:2,turnSeconds:60,difficulty:'hard'}}).ok);assert(cmd(g,'a','start').ok);assert.equal(g.view('a').totalTurns,16);
 assert.equal(cmd(g,'a','configure',{config:{rounds:1}}).ok,false);
});

test('two players complete random artist cycles, restore a drawing and keep speed scores through rematch',()=>{
 let g=createTrace({leader:{id:'a',name:'Ana'},config:{rounds:2},now:1000,random:()=>.999});
 assert.equal(cmd(g,'a','start').ok,false);
 assert(cmd(g,'b','join',{name:'Beto'}).ok);assert(cmd(g,'a','start').ok);
 const artists=[],expected={a:0,b:0};let time=1000;
 assert.equal(g.view('a').artistId,'b','the first artist is selected by the random order, not leader status');
 for(let turn=1;turn<=4;turn++){
  const v=g.view('a'),artist=v.artistId,guesser=artist==='a'?'b':'a';artists.push(artist);
  assert.equal(v.totalTurns,4);assert(cmd(g,artist,'choose',{index:0},time).ok);
  const word=g.view(artist).word;
  if(turn===1){assert(cmd(g,artist,'draw',{strokes:[stroke()]},time).ok);g=restoreTrace(g.checkpoint(),{random:()=>.999});assert.equal(g.view(artist).word,word);assert.equal(g.view(guesser).word,'');assert.equal(g.view(guesser).strokes.length,1);}
  const delay=guesser==='a'?0:45000;time+=delay;
  assert(cmd(g,guesser,'guess',{text:word},time).ok);expected[guesser]+=delay?70:100;expected[artist]+=30;
  assert.equal(g.view('a').phase,turn===4?'finished':'result','the sole guesser ends the drawing immediately on a correct answer');
  assert.equal(cmd(g,guesser,'guess',{text:word},time).ok,false);
  if(turn<4){time++;assert(cmd(g,'a','next',{},time).ok);}
 }
 assert.deepEqual([...artists.slice(0,2)].sort(),['a','b']);assert.deepEqual([...artists.slice(2)].sort(),['a','b']);
 const final=g.view('a');assert.equal(final.ranking[0].id,'a');assert.equal(final.ranking[0].score,expected.a);assert.equal(final.ranking[1].score,expected.b);assert(expected.a>expected.b);
 assert(cmd(g,'a','rematch',{},time).ok);assert.equal(g.view('a').phase,'lobby');assert(g.view('a').players.every(p=>p.score===0));assert(cmd(g,'a','start',{},time).ok);
});

test('choices and word stay private and only the artist can choose or draw',()=>{
 const g=fixture();assert(cmd(g,'a','start').ok);const choices=g.view('a').choices;assert.equal(choices.length,3);assert.deepEqual(g.view('b').choices,[]);assert.equal(g.view('b').word,'');
 assert.equal(cmd(g,'b','choose',{index:0}).ok,false);assert.equal(cmd(g,'a','choose',{index:99}).ok,false);assert(cmd(g,'a','choose',{index:0}).ok);
 assert.equal(g.view('b').word,'');assert(g.view('b').maskedWord.every(x=>x===null||!/[A-Z]/.test(normalizeWord(x))));assert.equal(g.view('a').word,choices[0].word);
 assert.equal(cmd(g,'b','draw',{strokes:[stroke()]}).ok,false);assert.equal(cmd(g,'a','guess',{text:choices[0].word}).ok,false);
});

test('strokes, undo, clear and bounds are authoritative and stale rounds are rejected',()=>{
 const g=fixture();start(g);assert(cmd(g,'a','draw',{strokes:[stroke(),stroke()]}).ok);assert.equal(g.view('b').strokes.length,2);
 assert(cmd(g,'a','undo').ok);assert.equal(g.view('b').strokes.length,0);
 assert.equal(cmd(g,'a','draw',{strokes:[{...stroke(),points:[[1.1,0]]}]}).ok,false);assert.equal(cmd(g,'a','draw',{strokes:[{...stroke(),width:999}]}).ok,false);assert.equal(cmd(g,'a','draw',{strokes:[{...stroke(),color:'red'}]}).ok,false);
 assert.equal(cmd(g,'a','draw',{strokes:[{...stroke(),points:Array(101).fill([0,0])}]}).ok,false);
 assert.equal(g.dispatch('a',{type:'draw',matchId:'old',roundId:'old',strokes:[stroke()]},1000).ok,false);
 assert(cmd(g,'a','draw',{strokes:[stroke()]}).ok);assert(cmd(g,'a','clear').ok);assert.equal(g.view('b').strokes.length,0);
});

test('early guesses score more, each player scores once and correct chat never reveals the secret',()=>{
 const g=fixture();start(g);const word=g.view('a').word;
 assert(cmd(g,'b','guess',{text:word.toLowerCase()+'!'},1000).ok);let v=g.view('c');assert.equal(v.word,'');assert.equal(v.chat[0].kind,'correct');assert(!JSON.stringify(v.chat).includes(word));assert.equal(v.players.find(p=>p.id==='b').score,100);assert.equal(v.players.find(p=>p.id==='a').score,30);
 assert.equal(cmd(g,'b','guess',{text:word},2000).ok,false);
 assert(cmd(g,'c','guess',{text:word},46000).ok);v=g.view('c');assert.equal(v.phase,'result');assert.equal(v.word,word);assert.equal(v.players.find(p=>p.id==='c').score,70);assert.equal(v.players.find(p=>p.id==='a').score,60);
 assert.equal(cmd(g,'b','next').ok,false);
});

test('timeouts choose a word automatically and preserve absolute drawing deadline after a long absence',()=>{
 const g=fixture();assert(cmd(g,'a','start').ok);assert.equal(g.tick(20999),false);assert(g.tick(21000));assert.equal(g.view('b').phase,'drawing');assert.equal(g.view('b').deadline,111000);assert(g.tick(111000));assert.equal(g.view('b').phase,'result');
 const h=fixture();assert(cmd(h,'a','start').ok);assert(h.tick(200000));assert.equal(h.view('b').phase,'result');
});

test('complete cycles rotate every artist, end cleanly and rematch resets scores and selections',()=>{
 const g=fixture({rounds:2});assert(cmd(g,'a','start').ok);const artists=[];
 for(let turn=1;turn<=6;turn++){
  let v=g.view('a');artists.push(v.artistId);assert.equal(v.turn,turn);assert.equal(v.round,Math.ceil(turn/3));assert(cmd(g,v.artistId,'choose',{index:0},turn*1000).ok);
  const word=g.view(v.artistId).word;for(const p of v.players.filter(p=>p.id!==v.artistId))assert(cmd(g,p.id,'guess',{text:word},turn*1000).ok);
  assert.equal(g.view('a').phase,turn===6?'finished':'result');if(turn<6)assert(cmd(g,'a','next',{},turn*1000+1).ok);
 }
 assert.deepEqual(artists,['a','b','c','a','b','c']);const old=g.view('a').matchId;assert(cmd(g,'a','rematch').ok);const v=g.view('a');assert.notEqual(v.matchId,old);assert.equal(v.phase,'lobby');assert(v.players.every(p=>p.score===0));assert.deepEqual(v.strokes,[]);assert.equal(v.word,'');
});

test('restoration preserves private word, drawings, scores, timers and views',()=>{
 let g=fixture();start(g);const word=g.view('a').word;assert(cmd(g,'a','draw',{strokes:[stroke()]}).ok);assert(cmd(g,'b','guess',{text:word}).ok);
 g=restoreTrace(g.checkpoint());assert.equal(g.view('a').word,word);assert.equal(g.view('c').word,'');assert.equal(g.view('c').strokes.length,1);assert.deepEqual(g.view('c').guessedIds,['b']);assert.equal(g.view('c').deadline,91000);assert.equal(g.view('c').players.find(p=>p.id==='b').score,100);
 assert.throws(()=>restoreTrace({...g.checkpoint(),game:'forca'}));
});

test('explicit artist leave ends only that turn and the new leader can continue',()=>{
 const g=fixture();start(g);assert(cmd(g,'a','leave').ok);let v=g.view('b');assert.equal(v.phase,'result');assert.equal(v.leaderId,'b');assert(cmd(g,'b','next').ok);v=g.view('b');assert.equal(v.artistId,'b');assert.equal(v.phase,'choosing');
 assert.equal(cmd(g,'a','join').ok,false);
});

test('chat is bounded, guesses are validated and transient presence does not erase drawings',()=>{
 const g=fixture();start(g);assert(cmd(g,'a','draw',{strokes:[stroke()]}).ok);assert(cmd(g,'a','presence',{online:false}).ok);assert.equal(g.view('b').phase,'drawing');assert.equal(g.view('b').strokes.length,1);assert(cmd(g,'a','presence',{online:true}).ok);
 assert.equal(cmd(g,'b','guess',{text:'x'.repeat(121)}).ok,false);for(let i=0;i<80;i++)assert(cmd(g,'b','guess',{text:'palpite '+i}).ok);assert.equal(g.view('b').chat.length,60);
});

test('nearby phrases containing the answer stay private and do not count as a correct guess',()=>{
 const g=fixture();start(g);const word=g.view('a').word;const before=g.view('c').chat.length;
 const result=cmd(g,'b','guess',{text:'É '+word.toLowerCase()+'!'});assert.equal(result.ok,false);assert.match(result.error,/sem frases/);
 const view=g.view('c');assert.equal(view.chat.length,before);assert.equal(view.guessedIds.length,0);assert.equal(view.players.find(p=>p.id==='b').score,0);assert.equal(view.word,'');
 assert(cmd(g,'b','guess',{text:word.toLowerCase()+'!'}).ok);assert.equal(g.view('c').chat.at(-1).kind,'correct');
});

test('end messages distinguish a solved drawing, a departed artist and an expired timer',()=>{
 const solved=fixture();start(solved);const word=solved.view('a').word;assert(cmd(solved,'b','guess',{text:word}).ok);assert(cmd(solved,'c','guess',{text:word}).ok);assert.equal(solved.view('b').chat.at(-1).text,'Todos acertaram!');
 const left=fixture();start(left);assert(cmd(left,'a','leave').ok);assert.match(left.view('b').chat.at(-1).text,/Quem desenhava saiu/);
 const timed=fixture();start(timed);assert(timed.tick(91000));assert.equal(timed.view('b').chat.at(-1).text,'Tempo de desenho encerrado.');
});

test('stroke batches reject excessive points atomically and preserve prior board state',()=>{
 const g=fixture();start(g);assert(cmd(g,'a','draw',{strokes:[stroke()]}).ok);const before=g.view('b').strokes;
 assert.equal(cmd(g,'a','draw',{strokes:Array.from({length:7},(_,i)=>({...stroke('bulk'+i),points:Array(100).fill([.5,.5])}))}).ok,false);
 assert.deepEqual(g.view('b').strokes,before);assert.equal(cmd(g,'b','clear').ok,false);assert.equal(cmd(g,'b','undo').ok,false);
 assert(cmd(g,'a','draw',{strokes:[{...stroke('rounded'),points:[[.123456,.987654]]}]}).ok);assert.deepEqual(g.view('b').strokes.at(-1).points,[[.1235,.9877]]);
});

test('each complete round draws a fresh random order without repeating or omitting artists',()=>{
 let random=0;
 const g=createTrace({leader:{id:'a',name:'Ana'},config:{rounds:3},now:1000,random:()=>random});
 for(const id of ['b','c','d'])assert(cmd(g,id,'join',{name:id}).ok);
 assert(cmd(g,'a','start').ok);const rounds=[[],[],[]];
 for(let turn=1;turn<=12;turn++){
  const v=g.view('a');rounds[v.round-1].push(v.artistId);
  assert.equal(v.turn,turn);assert(cmd(g,v.artistId,'choose',{index:0},turn*1000).ok);
  const word=g.view(v.artistId).word;
  for(const p of v.players.filter(p=>p.id!==v.artistId))assert(cmd(g,p.id,'guess',{text:word},turn*1000).ok);
  if(turn<12){random=turn>=4?.999:0;assert(cmd(g,'a','next',{},turn*1000+1).ok);}
 }
 for(const artists of rounds)assert.deepEqual([...artists].sort(),['a','b','c','d']);
 assert.notDeepEqual(rounds[0],rounds[1]);assert.notDeepEqual(rounds[1],rounds[2]);
 assert.equal(g.view('a').phase,'finished');
});

test('saved random order survives reload and legacy checkpoints continue the current round',()=>{
 const g=createTrace({leader:{id:'a',name:'Ana'},config:{rounds:1},now:1000,random:()=>.999});
 for(const id of ['b','c','d'])assert(cmd(g,id,'join',{name:id}).ok);
 assert(cmd(g,'a','start').ok);const order=g.checkpoint().order;
 assert.notDeepEqual(order,['a','b','c','d']);assert.equal(g.view('a').artistId,order[0]);
 // No new checkpoint fields are necessary: order was already persisted before this change.
 let restored=restoreTrace(g.checkpoint(),{random:()=>0});
 const artists=[];
 for(let turn=1;turn<=4;turn++){
  const v=restored.view('a');artists.push(v.artistId);assert(cmd(restored,v.artistId,'choose',{index:0},turn*1000).ok);
  restored.tick(turn*1000+90000);
  if(turn<4){assert(cmd(restored,'a','next',{},turn*1000+90001).ok);restored=restoreTrace(restored.checkpoint(),{random:()=>0});}
 }
 assert.deepEqual(artists,order);
});

test('the final winner has the highest accumulated score and tied totals share first place',()=>{
 const g=fixture();assert(cmd(g,'a','start').ok);
 for(let turn=1;turn<=3;turn++){
  const time=1000+(turn-1)*45001,v=g.view('a');assert(cmd(g,v.artistId,'choose',{index:0},time).ok);
  const word=g.view(v.artistId).word;
  const guessers=v.players.filter(p=>p.id!==v.artistId).sort((a,b)=>(a.id==='b'?-1:b.id==='b'?1:a.id.localeCompare(b.id)));
  assert(cmd(g,guessers[0].id,'guess',{text:word},time).ok);
  assert(cmd(g,guessers[1].id,'guess',{text:word},time+45000).ok);
  if(turn<3)assert(cmd(g,'a','next',{},time+45001).ok);
 }
 const final=g.view('a');assert.equal(final.phase,'finished');assert.equal(final.ranking[0].id,'b');assert.equal(final.ranking[0].rank,1);assert(final.ranking[0].score>final.ranking[1].score);
 const tied=restoreTrace({...g.checkpoint(),players:g.checkpoint().players.map(p=>({...p,score:100}))});
 assert.deepEqual(tied.view('a').ranking.map(p=>p.rank),[1,1,1]);
});

test('drawing revisions invalidate old previews after undo or clear and restore legacy rooms',()=>{
 const g=fixture();start(g);assert.equal(g.view('b').drawingRevision,0);
 assert(cmd(g,'a','draw',{strokes:[stroke()]}).ok);assert.equal(g.view('b').drawingRevision,0);
 assert(cmd(g,'a','undo').ok);assert.equal(g.view('b').drawingRevision,1);
 assert(cmd(g,'a','clear').ok);assert.equal(g.view('b').drawingRevision,2);
 assert.equal(restoreTrace(g.checkpoint()).view('b').drawingRevision,2);
 const legacy=g.checkpoint();delete legacy.drawingRevision;assert.equal(restoreTrace(legacy).view('b').drawingRevision,0);
 const word=g.view('a').word;assert(cmd(g,'b','guess',{text:word}).ok);assert(cmd(g,'c','guess',{text:word}).ok);
 assert(cmd(g,'a','next').ok);assert.equal(g.view('a').drawingRevision,0);
});

test('an absent final artist cannot leave the finished turn beyond the total',()=>{
 const g=fixture({rounds:2,turnSeconds:45},2);
 assert.equal(start(g),'a');
 assert(cmd(g,'b','presence',{online:false},1001).ok);
 assert(g.tick(46000));
 assert(cmd(g,'a','next',{},46001).ok);
 assert.equal(g.view('a').round,2);
 assert(cmd(g,'a','choose',{index:0},46001).ok);
 assert(g.tick(91001));
 assert(cmd(g,'a','next',{},91002).ok);
 for(const id of ['a','b']){
  const view=g.view(id);
  assert.equal(view.phase,'finished');
  assert.equal(view.turn,view.totalTurns);
  assert.equal(view.round,view.config.rounds);
  assert.equal(view.outcome,'timeout');
 }
 const oldCheckpoint=g.checkpoint();
 oldCheckpoint.turn++;
 assert.equal(restoreTrace(oldCheckpoint).view('a').turn,oldCheckpoint.totalTurns);
});
