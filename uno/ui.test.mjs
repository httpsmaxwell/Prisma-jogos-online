import {connectionStatusText} from '../prisma-connection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createUno,sortHand} from './game.mjs';
import {chooseBotMove} from './bot.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';

function fixture(){
  const nodes=new Map(),connections=[];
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
    window:{addEventListener(){}},history:{pushState(){},replaceState(){}},location:{pathname:'/uno/index.html',search:'',hash:'',origin:'http://local'},localStorage:{getItem:()=>'',setItem(){}},navigator:{},setInterval(){},setTimeout(){return 1;},clearTimeout(){},matchMedia:()=>({matches:true}),console};
  const source=readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
  vm.runInNewContext(source+'\nglobalThis.ui={openRoom,get screen(){return screen;},setLobby(count){mode="online";code="uno-abc1234";connected=true;identity={id:"a"};model={phase:"lobby",players:Array.from({length:count},(_,i)=>({id:i?"b":"a",online:true})),leaderId:"a"};show("lobby");}};',context);
  return {ui:context.ui,nodes,connections,pasteCode(value){const max=html.match(/id="code"[^>]*maxlength="(\d+)"/);nodes.get('code').value=max?value.slice(0,Number(max[1])):value;}};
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
