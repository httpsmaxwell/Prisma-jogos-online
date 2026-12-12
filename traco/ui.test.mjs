import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createTrace} from './game.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';

function fixture(){
 const nodes=new Map();let clock=10000;const sent=[];
 class Element{
  children=[];dataset={};style={setProperty(){}};attrs={};value='';textContent='';disabled=false;hidden=false;open=false;scrollTop=0;scrollHeight=0;clientHeight=200;
  classList={toggle(){},add(){},remove(){}};
  append(...items){this.children.push(...items);}replaceChildren(...items){this.children=items;}setAttribute(k,v){this.attrs[k]=String(v);}addEventListener(){}getBoundingClientRect(){return {left:0,top:0,width:800,height:600};}getContext(){return new Proxy({}, {get:(t,k)=>t[k]||(()=>{})});}showModal(){this.open=true;}close(){this.open=false;}setPointerCapture(){}releasePointerCapture(){}remove(){}
 }
 const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');for(const match of html.matchAll(/id="([^"]+)"/g))nodes.set(match[1],new Element());nodes.get('brush-width').value='5';
 const root=new Element(),document={getElementById:id=>nodes.get(id),createElement:()=>new Element(),querySelector:()=>root,querySelectorAll:()=>[],documentElement:new Element(),hidden:false,addEventListener(){}};
 const context={document,createLobbyPlayerColors,lobbyParticipantSummary,playerPresenceLabel:p=>p.online?'Conectado':'Ausente',connectTrace(){},readTraceSession(){return null},clearTraceSession(){},crypto,window:{devicePixelRatio:1},location:{hash:'',pathname:'/traco/',origin:'http://localhost',search:''},history:{replaceState(){}},localStorage:{getItem(){return ''},setItem(){}},navigator:{},addEventListener(){},setInterval(){},Date:class extends Date{static now(){return clock;}},matchMedia:()=>({matches:false})};
 const source=fs.readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
 const sandbox={...context,sent};
 vm.runInNewContext(source+`\nglobalThis.ui={set(view,self='a'){model=view;identity={id:self};connected=true;room={send:packet=>{sent.push(packet);return true}};serverOffset=0;reconcileDrawing();render();},add(stroke){pending.push({stroke,sent:false});},flush,reconcileDrawing,renderChoices,get drawingAllowed(){return canDraw();},get pending(){return pending;},get view(){return model;},disconnect(){connected=false;renderChoices();},connect(){connected=true;renderChoices();}};`,sandbox);
 return {ui:sandbox.ui,context:sandbox,nodes,sent,setTime(value){clock=value;}};
}

function game(){const g=createTrace({leader:{id:'a',name:'Ana'},now:10000,random:()=>0});g.dispatch('b',{type:'join',name:'Beto'},10000);g.dispatch('c',{type:'join',name:'Caio'},10000);g.dispatch('a',{type:'start'},10000);return g;}
function choose(g){const view=g.view('a',10000);g.dispatch('a',{type:'choose',index:0,matchId:view.matchId,roundId:view.roundId},10000);return g.view('a',10000);}
const stroke=(id,points=100)=>({id,color:'#232321',width:5,points:Array.from({length:points},(_,i)=>[i/100,.5])});
test('word choices remain usable after reconnection and are hidden from guessers',()=>{
 const f=fixture(),g=game();f.ui.set(g.view('a',10000));assert.equal(f.nodes.get('choices').children.length,3);f.ui.disconnect();assert(f.nodes.get('choices').children.every(button=>button.disabled));f.ui.connect();assert(f.nodes.get('choices').children.every(button=>!button.disabled));
 f.ui.set(g.view('b',10000),'b');assert.equal(f.nodes.get('choices').children.length,0);
 const artist=choose(g);f.ui.set(artist);assert.equal(f.ui.drawingAllowed,true);f.ui.set(g.view('b',10000),'b');assert.equal(f.ui.drawingAllowed,false);assert(!f.nodes.get('word-hint').textContent.includes(artist.word));
});
test('drawing batches are bounded, rate limited, and retain preview until acknowledgement',()=>{
 const f=fixture(),g=game();f.ui.set(choose(g));for(let i=0;i<20;i++)f.ui.add(stroke('s'+i));f.ui.flush();assert.equal(f.sent.length,1);assert.equal(f.sent[0].strokes.length,6);assert.equal(f.sent[0].strokes.flatMap(s=>s.points).length,600);assert.equal(f.ui.pending.length,20);
 f.ui.flush();assert.equal(f.sent.length,1);f.setTime(11200);f.ui.flush();assert.equal(f.sent.length,2);
 const view=g.view('a',11200);view.strokes=f.sent[0].strokes;f.ui.set(view);assert.equal(f.ui.pending.length,14);
 f.setTime(200000);f.ui.flush();assert.equal(f.sent.length,2,'no late drawing command is sent after deadline');
});
test('results open immediately once and next uses the current round context',()=>{
 const f=fixture(),g=game();choose(g);g.tick(200000);f.ui.set(g.view('a',200000));assert(f.nodes.get('result-dialog').open);f.nodes.get('result-dialog').close();f.ui.set(g.view('a',200000));assert.equal(f.nodes.get('result-dialog').open,false);
 f.nodes.get('next').onclick();assert.equal(f.sent.at(-1).type,'next');assert.equal(f.sent.at(-1).roundId,g.view('a').roundId);
});
