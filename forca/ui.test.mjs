import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHangman} from './game.mjs';
import {playerPresenceLabel,connectionStatusText} from '../prisma-connection.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';
function fixture(){
 let clock=0,id=0;const timers=new Map(),nodes=new Map();
 class Node{
  constructor(){this.style={setProperty(){}};this.classes=new Set();this.dataset={};this.children=[];this.value='';this.textContent='';this.disabled=false;this.open=false;this.attrs={};this.listeners=new Map();this.focused=false;this.classList={toggle:(key,on)=>{on??=!this.classes.has(key);on?this.classes.add(key):this.classes.delete(key);},add:key=>this.classes.add(key),remove:key=>this.classes.delete(key),contains:key=>this.classes.has(key)};}
  append(...children){this.children.push(...children);}replaceChildren(...children){this.children=[...children];}setAttribute(key,value){this.attrs[key]=value;}addEventListener(name,fn){this.listeners.set(name,fn);}focus(){this.focused=true;}close(){this.open=false;this.listeners.get('close')?.();}showModal(){this.open=true;}remove(){}get text(){return this.textContent+this.children.map(c=>c.text).join('');}
 }
 for(const [,key]of fs.readFileSync(new URL('./index.html',import.meta.url),'utf8').matchAll(/id="([^"]+)"/g))nodes.set(key,new Node());
 const main=new Node(),body=new Node(),document={hidden:false,body,getElementById:key=>nodes.get(key),createElement:()=>new Node(),querySelector:()=>main,querySelectorAll:()=>[]};
 const keys=new Map('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter=>[letter,new Node()]));
 const ctx={connectionStatusText,createHangman,playerPresenceLabel,createLobbyPlayerColors,lobbyParticipantSummary,requiresPeer:false,document,keys,window:{Peer:class{}},crypto,location:{origin:'http://localhost',pathname:'/forca/',search:''},history:{},setTimeout:(fn,ms)=>{const key=++id;timers.set(key,{fn,at:clock+ms});return key;},clearTimeout:key=>timers.delete(key)};
 const allSource=fs.readFileSync(new URL('./ui.mjs',import.meta.url),'utf8');
 const resultEvents=allSource.slice(allSource.indexOf("$('see-word').onclick="),allSource.indexOf("document.querySelectorAll('.leave')"));
 const source=allSource.replace(/^import .*;\r?\n/gm,'').split('const keys=new Map();')[0];
 vm.runInNewContext(source+resultEvents+`\nglobalThis.ui={openJoin,enableNavigation(){navReady=true;},startLocal,send,submitWord,openRoom,render,renderButtons,ready(){unlocked=model.roundId+':'+model.phase+':'+identity.id;render();},get view(){return model;},get checkpoint(){return engine?.checkpoint();}}`,ctx);
 function tick(ms){clock+=ms;for(;;){const next=[...timers].find(([,t])=>t.at<=clock);if(!next)break;timers.delete(next[0]);next[1].fn();}}
 return {ui:ctx.ui,nodes,keys,body,ctx,tick};
}
test('local privacy hides the secret before passing the device and result actions appear immediately',()=>{
 const f=fixture();f.ui.startLocal('Ana','Beto',1);assert.equal(f.ui.view.phase,'choosing');assert(!f.nodes.get('handoff').classes.has('hide'));
 f.ui.ready();f.nodes.get('secret-word').value='GATO';assert(f.ui.send('set-word',{word:'GATO',category:'Animal'}));
 assert.equal(f.nodes.get('secret-word').value,'');assert(!f.nodes.get('handoff').classes.has('hide'));assert.equal(f.nodes.get('author-word').textContent,'');
 f.ui.ready();assert(!f.nodes.get('word-display').text.includes('GATO'));
 for(const letter of 'GATO')assert(f.ui.send('guess',{letter}));
 assert.equal(f.ui.view.phase,'finished');assert.equal(f.nodes.get('result-dialog').open,true);assert.equal(f.nodes.get('word-display').text,'GATO');
 assert.equal(f.nodes.get('next').disabled,false);assert.equal(f.nodes.get('next').textContent,'Jogar novamente');
 f.nodes.get('result-dialog').close();f.ui.render();assert.equal(f.nodes.get('result-dialog').open,false,'same snapshot does not reopen a dismissed result');
});
test('solo uses only A-Z buttons for guesses and marks used letters without exposing the word',()=>{
 const f=fixture();f.ui.startLocal('Ana','',1);assert.equal(f.ui.view.phase,'guessing');assert.equal(f.keys.size,26);assert.equal(f.nodes.get('author-word').textContent,'');
 const letter=f.ui.checkpoint.word.normalize('NFD').replace(/[\u0300-\u036f]/g,'')[0];assert(f.ui.send('guess',{letter}));assert(f.keys.get(letter).disabled);assert(f.keys.get(letter).classes.has('hit'));
});

test('final ranking names the winner or tied leaders, while solo reports points',()=>{
 const f=fixture();let callbacks;
 f.ctx.connectHangman=value=>{callbacks=value;return {identity:{id:'p1'},code:'forca-abc1234',close(){}};};
 f.ui.openRoom('Ana');const g=createHangman({leader:{id:'p1',name:'Ana'}});g.dispatch('p2',{type:'join',name:'Beto'});
 const view={...g.view('p1'),phase:'finished',ranking:[{id:'p1',name:'Ana',score:8,rank:1},{id:'p2',name:'Beto',score:3,rank:2}]};
 callbacks.onConnection(true);callbacks.onState(view);assert.match(f.nodes.get('result-description').textContent,/Ana venceu/);
 view.ranking[1]={...view.ranking[1],score:8,rank:1};callbacks.onState(view);assert.match(f.nodes.get('result-description').textContent,/Empate.*Ana.*Beto/);
 const solo=fixture();solo.ui.startLocal('Ana','',1);const word=solo.ui.checkpoint.word.normalize('NFD').replace(/[\u0300-\u036f]/g,'');for(const letter of new Set(word.replace(/[^A-Z]/g,'')))solo.ui.send('guess',{letter});
 assert.match(solo.nodes.get('result-description').textContent,/Você fez \d+ pontos/);assert.doesNotMatch(solo.nodes.get('result-description').textContent,/venceu/);
});

test('online turn and keyboard explain disconnection instead of inviting a disabled move',()=>{
 const f=fixture();let callbacks;
 const game=createHangman({leader:{id:'p1',name:'Ana'}});game.dispatch('p2',{type:'join',name:'Beto'});game.dispatch('p1',{type:'start'});const view=game.view('p1');assert(game.dispatch('p1',{type:'set-word',word:'GATO',category:'Animal',matchId:view.matchId,roundId:view.roundId,round:view.round}).ok);
 f.ctx.connectHangman=value=>{callbacks=value;return {identity:{id:'p2'},code:'forca-abc1234',close(){}};};
 f.ui.openRoom('Beto');callbacks.onState(game.view('p2'));callbacks.onConnection(true);
 assert.match(f.nodes.get('turn-message').textContent,/Sua vez/);assert.equal(f.keys.get('A').disabled,false);
 callbacks.onConnection(false);
 assert.match(f.nodes.get('turn-message').textContent,/Reconectando/);assert.match(f.nodes.get('keyboard-help').textContent,/Reconectando/);assert.equal(f.keys.get('A').disabled,true);
 callbacks.onConnection(true);assert.match(f.nodes.get('turn-message').textContent,/Sua vez/);
 callbacks.onState({...game.view('p2'),phase:'result'});callbacks.onConnection(false);
 assert.equal(f.nodes.get('next').disabled,true);assert.match(f.nodes.get('next-hint').textContent,/Reconectando/);assert.doesNotMatch(f.nodes.get('turn-message').textContent,/Sua vez/);
});


test('online lobby waits for configuration acknowledgement and uses the current game identifiers',()=>{
 const f=fixture();let options;const game=createHangman({leader:{id:'p1',name:'Ana'}});game.dispatch('p2',{type:'join',name:'Beto'});
 const api={identity:{id:'p1'},code:'forca-abc1234',send(command){const result=game.dispatch('p1',command);if(result.ok)options.onState(game.view('p1'));return result.ok;},close(){}};
 f.ctx.connectHangman=value=>{options=value;return api;};
 f.ui.openRoom('Ana','',null,{mode:'online',rounds:6});assert(f.nodes.get('start').disabled);
 options.onState(game.view('p1'));options.onConnection(true);
 assert.equal(f.ui.view.config.rounds,6);assert.equal(f.nodes.get('start').disabled,false);
 assert(f.ui.send('start'));assert.equal(f.ui.view.phase,'choosing');assert(f.ui.send('set-word',{word:'GATO',category:'Animal'}));assert.equal(f.ui.view.phase,'guessing');assert.equal(f.keys.get('A').disabled,true,'word author cannot guess');
});


test('word preparation validates locally and retains online input until the authoritative acknowledgement',()=>{
 const f=fixture();let options;const game=createHangman({leader:{id:'p1',name:'Ana'}});game.dispatch('p2',{type:'join',name:'Beto'});game.dispatch('p1',{type:'start'});
 let queued;
 const api={identity:{id:'p1'},code:'forca-abc1234',send(command){queued=command;return true;},close(){}};
 f.ctx.connectHangman=value=>{options=value;return api;};f.ui.openRoom('Ana','forca-abc1234');options.onState(game.view('p1'));options.onConnection(true);
 f.nodes.get('secret-word').value='123';assert.equal(f.ui.submitWord(),false);assert.equal(f.nodes.get('secret-word').value,'123');assert.equal(queued,undefined);
 f.nodes.get('secret-word').value='GATO';f.nodes.get('category').value='Animal';assert.equal(f.ui.submitWord(),true);assert.equal(f.nodes.get('secret-word').value,'GATO');
 assert(game.dispatch('p1',queued).ok);options.onState(game.view('p1'));assert.equal(f.nodes.get('secret-word').value,'');assert.equal(f.nodes.get('category').value,'');
});


test('opening an invitation preserves its code in browser navigation',()=>{const f=fixture();let url='';f.ctx.history.pushState=(state,unused,value)=>{f.ctx.history.state=state;url=value;};f.ui.enableNavigation();f.ui.openJoin('forca-abc1234');assert.equal(url,'/forca/#forca-abc1234');assert.equal(f.nodes.get('join-code').value,'forca-abc1234');});


test('solo and local complete three rounds with win, loss, rotation and rematch',()=>{
 for(const local of [false,true]){
  const f=fixture();f.ui.startLocal('Ana',local?'Beto':'',3);const authors=[];
  for(let round=1;round<=3;round++){
   if(local){authors.push(f.ui.view.authorId);f.ui.ready();assert(f.ui.send('set-word',{word:'ÁGUA',category:'Natureza'}));f.ui.ready();}
   const secret=f.ui.checkpoint.word.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
   const letters=round===2?[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter(l=>!secret.includes(l)).slice(0,6):[...new Set([...secret].filter(l=>/[A-Z]/.test(l)))];
   for(const letter of letters)assert(f.ui.send('guess',{letter}));
   assert.equal(f.ui.view.outcome,round===2?'lost':'won');assert.equal(f.ui.view.phase,round===3?'finished':'result');
   assert(f.nodes.get('result-dialog').open,'result opens without advancing timers');assert.equal(f.nodes.get('next').disabled,false);assert.equal(f.nodes.get('next').textContent,round===3?'Jogar novamente':'Próxima palavra');
   if(round<3)assert(f.ui.send('next'));
  }
  if(local)assert.deepEqual(authors,['p1','p2','p1']);
  const old=f.ui.view.matchId;assert(f.ui.send('rematch'));assert(f.ui.send('start'));assert.notEqual(f.ui.view.matchId,old);assert(f.ui.view.players.every(p=>p.score===0));
 }
});

test('solo respects the selected starting difficulty and keeps it out of local config',()=>{
 const f=fixture();f.ui.startLocal('Ana','',3,'hard');assert.equal(f.ui.view.config.difficulty,'hard');assert.equal(f.ui.view.soloDifficulty,20);assert.match(f.nodes.get('round-meta').textContent,/Desafio 20/);
 f.ui.startLocal('Ana','Beto',3,'hard');assert.equal(f.ui.view.config.mode,'local');assert.equal(f.ui.view.config.difficulty,undefined);
});

 test('resultado não duplica a ação flutuante; fechar permite reabrir sem repetir o popup',()=>{
 const f=fixture();f.ui.startLocal('Ana','Beto',1);f.ui.ready();f.ui.send('set-word',{word:'GATO',category:'Animal'});f.ui.ready();for(const letter of 'GATO')f.ui.send('guess',{letter});
 const dialog=f.nodes.get('result-dialog'),reopen=f.nodes.get('reopen-result');
 assert(dialog.open);assert(reopen.classes.has('hide'),'reabrir deve ficar oculto atrás do modal');
 dialog.close();assert.equal(reopen.classes.has('hide'),false);assert.equal(reopen.focused,true,'fechar por Escape ou botão devolve foco à ação disponível');f.ui.render();assert.equal(dialog.open,false);
 reopen.onclick();assert.equal(dialog.open,true);assert.equal(reopen.classes.has('hide'),true);f.nodes.get('see-word').onclick();assert.equal(dialog.open,false);assert.equal(reopen.classes.has('hide'),false);
 });
