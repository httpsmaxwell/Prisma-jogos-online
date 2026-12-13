import {connectionStatusText} from '../prisma-connection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createUno,sortHand} from './game.mjs';
import {chooseBotMove} from './bot.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';

function fixture(){
  const nodes=new Map(),connections=[],timers=[];
  class Element{
    children=[];dataset={};style={setProperty(){}};attrs={};events={};value='';textContent='';disabled=false;hidden=false;open=false;
    constructor(id=''){this.id=id;this.classes=new Set(['retry','setup','join','lobby','game','join-badge'].includes(id)?['hide']:[]);this.classList={add:(...v)=>v.forEach(x=>this.classes.add(x)),remove:(...v)=>v.forEach(x=>this.classes.delete(x)),contains:x=>this.classes.has(x),toggle:(x,on)=>{if(on??!this.classes.has(x))this.classes.add(x);else this.classes.delete(x);}};}
    append(...items){this.children.push(...items);}replaceChildren(...items){this.children=items;}setAttribute(k,v){this.attrs[k]=String(v);}addEventListener(k,v){this.events[k]=v;}showModal(){this.open=true;}close(){this.open=false;}remove(){}querySelectorAll(){return [];}getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}
  }
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],new Element(m[1]));
  const document={title:'Uno',body:new Element(),documentElement:new Element(),hidden:false,getElementById:id=>nodes.get(id),createElement:()=>new Element(),createDocumentFragment:()=>new Element(),querySelectorAll:()=>[],addEventListener(){}};
  const context={connectionStatusText,document,createUno,sortHand,chooseBotMove,createLobbyPlayerColors,lobbyParticipantSummary,playerPresenceLabel:p=>p.online?'Conectado':'Ausente',
    requiresPeer:false,connectUno:options=>{const api={close(){api.closed=true;},reconnect(){api.retried=true;}};connections.push({options,api});return api;},readUnoSession:()=>null,clearUnoSession(){},
    window:{addEventListener(){}},history:{pushState(){},replaceState(){}},location:{pathname:'/uno/index.html',search:'',hash:'',origin:'http://local'},localStorage:{getItem:()=>'',setItem(){}},navigator:{},setInterval(){},setTimeout(fn){timers.push(fn);return timers.length;},clearTimeout(){},matchMedia:()=>({matches:true}),console};
  const source=readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
  vm.runInNewContext(source+'\nglobalThis.ui={openRoom,setGame(view,{online=true,choice=null}={}){mode="online";code="uno-abc1234";connected=online;identity={id:"a"};model=view;selected=choice;render();},get screen(){return screen;},setLobby(count){mode="online";code="uno-abc1234";connected=true;identity={id:"a"};model={phase:"lobby",players:Array.from({length:count},(_,i)=>({id:i?"b":"a",online:true})),leaderId:"a"};show("lobby");}};',context);
  return {ui:context.ui,nodes,connections,document,runTimer(){timers.shift()?.();},pasteCode(value){const max=html.match(/id="code"[^>]*maxlength="(\d+)"/);nodes.get('code').value=max?value.slice(0,Number(max[1])):value;}};
}

test('long pasted code is retained and rejected instead of silently joining a truncated room',()=>{
  const f=fixture();f.nodes.get('join-menu').onclick();const value='uno-abc1234EXTRA';f.pasteCode(value);f.nodes.get('enter').onclick();
  assert.equal(f.nodes.get('code').value,value);assert.equal(f.connections.length,0);assert.match(f.nodes.get('notice').textContent,/7|11/);
});
test('missing room returns to editable preserved join form, stops loading and hides retry',()=>{
  const f=fixture();f.nodes.get('guest-name').value='Ana';f.ui.openRoom('Ana','uno-abc1234');
  assert.equal(f.nodes.get('retry').classList.contains('hide'),true,'pending connection does not offer retry before a failure');
  f.connections[0].options.onStatus('Recuperando a sala…');f.connections[0].options.onError('Sala não encontrada. Confira o código ou peça um novo convite.',{fatal:true,status:404});
  assert.equal(f.ui.screen,'join');assert.equal(f.nodes.get('guest-name').value,'Ana');assert.equal(f.nodes.get('code').value,'uno-abc1234');
  assert.equal(f.nodes.get('code-field').classList.contains('hide'),false);assert.equal(f.nodes.get('connection-status').textContent,'');assert.equal(f.nodes.get('retry').classList.contains('hide'),true);assert.equal(f.connections[0].api.closed,true);
});
test('temporary error stops pending text but retains reconnect action and draft',()=>{
  const f=fixture();f.nodes.get('guest-name').value='Ana';f.ui.openRoom('Ana','uno-abc1234');f.connections[0].options.onStatus('Recuperando a sala…');f.connections[0].options.onError('Serviço temporariamente indisponível.',{transient:true,status:503});
  assert.equal(f.ui.screen,'lobby');assert.equal(f.nodes.get('connection-status').textContent,'');assert.equal(f.nodes.get('retry').classList.contains('hide'),false);f.nodes.get('retry').onclick();assert.equal(f.connections[0].api.retried,true);
});
test('lobby exit asks confirmation with another participant and exits directly alone',()=>{
  const f=fixture();f.ui.setLobby(2);f.nodes.get('leave-lobby').onclick();assert.equal(f.nodes.get('exit-dialog').open,true);assert.equal(f.ui.screen,'lobby');
  const alone=fixture();alone.ui.setLobby(1);alone.nodes.get('leave-lobby').onclick();assert.equal(alone.nodes.get('exit-dialog').open,false);assert.equal(alone.ui.screen,'menu');
});

function playing(){return {phase:'playing',matchId:'test',roundId:'round',round:1,players:[{id:'a',name:'Ana',online:true,count:3},{id:'b',name:'Beto',online:true,count:3}],leaderId:'a',turnId:'a',hand:[{id:'r1',color:'red',value:'1'}],playableIds:['r1'],top:{id:'r2',color:'red',value:'2'},deckCount:10,color:'red',direction:1,pending:0,drawn:null,unoId:null,rematchVotes:[],history:[],message:''};}

test('Uno rematch distinguishes own connection, accepted votes and an absent opponent',()=>{
 const f=fixture(),view={...playing(),phase:'finished',winnerId:'a',finishReason:'cards',rematchVotes:['a']};
 f.ui.setGame(view,{online:false});assert.match(f.nodes.get('rematch-status').textContent,/Reconectando/);assert.equal(f.nodes.get('rematch').disabled,true);
 f.ui.setGame(view);assert.match(f.nodes.get('rematch-status').textContent,/1 de 2 aceitaram.*Beto/);assert.equal(f.nodes.get('rematch').disabled,true);
 view.players[1].online=false;f.ui.setGame(view);assert.match(f.nodes.get('rematch-status').textContent,/Beto.*ausente/);
 view.players=view.players.slice(0,1);f.ui.setGame(view);assert.match(f.nodes.get('rematch-status').textContent,/Não há adversários/);
});

test('Uno draws use a draw celebration and do not announce a loss',()=>{
 const f=fixture();f.ui.setGame({...playing(),phase:'finished',winnerId:null,finishReason:'empty-deck'});f.runTimer();
 assert.equal(f.nodes.get('result-title').textContent,'Empate');assert.equal(f.document.body.children.at(-1).className,'pm-celebration pm-draw');
});

test('Uno connection and pause take priority over turn hints and disable actions',()=>{
 const f=fixture(),view=playing();f.ui.setGame(view,{online:false});assert.match(f.nodes.get('turn').textContent,/Reconectando/);assert.match(f.nodes.get('hand-hint').textContent,/Reconectando/);assert.equal(f.nodes.get('draw').disabled,true);assert.equal(f.nodes.get('pass').disabled,true);assert.equal(f.nodes.get('catch').disabled,true);
 view.players[1].online=false;view.unoId='a';view.players[0].count=1;f.ui.setGame(view);assert.match(f.nodes.get('turn').textContent,/Partida pausada/);assert.doesNotMatch(f.nodes.get('hand-hint').textContent,/Sua vez/);assert.equal(f.nodes.get('uno').disabled,true);
});

test('Uno explains actionable cards, pending purchases and the drawn-card restriction',()=>{
 const f=fixture(),view=playing();f.ui.setGame(view);assert.equal(f.nodes.get('turn').textContent,'Sua vez');assert.match(f.nodes.get('hand-hint').textContent,/destacada/);assert.equal(f.nodes.get('draw').disabled,false);
 f.ui.setGame(view,{choice:'r1'});assert.match(f.nodes.get('hand-hint').textContent,/Toque de novo/);
 view.pending=4;view.playableIds=[];f.ui.setGame(view);assert.match(f.nodes.get('hand-hint').textContent,/Compre as 4/);
 view.pending=0;view.playableIds=['r1'];view.drawn='r1';f.ui.setGame(view);assert.match(f.nodes.get('hand-hint').textContent,/Jogue-a ou passe/);assert.equal(f.nodes.get('draw').disabled,true);assert.equal(f.nodes.get('pass').disabled,false);
 view.turnId='b';view.drawn=null;f.ui.setGame(view);assert.match(f.nodes.get('turn').textContent,/Vez de Beto/);assert.equal(f.nodes.get('draw').disabled,true);
 view.phase='finished';view.message='Ana venceu!';view.winnerId='a';f.ui.setGame(view);assert.doesNotMatch(f.nodes.get('turn').textContent,/Sua vez/);
});
