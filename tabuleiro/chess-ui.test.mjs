import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createXadrez} from './xadrez.mjs';
import {createDamas} from './damas.mjs';
import * as clocks from './chess-clock.mjs';
import * as material from './chess-material.mjs';

const source=readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
function page(family='xadrez') {
  let elapsed=0, resolveAI;
  const elements=new Map(), intervals=[];
  function element(id='') {
    const classes=new Set(['menu','setup','lobby','game'].includes(id)&&id!=='menu'?['hide']:[]);
    const attributes=new Map();
    const e={id,value:'',dataset:{},textContent:'',children:[],hidden:false,disabled:false,
      firstChild:{textContent:''},className:'',
      classList:{add(...v){v.forEach(x=>classes.add(x));},remove(...v){v.forEach(x=>classes.delete(x));},contains:x=>classes.has(x),toggle(x,on){if(on??!classes.has(x))classes.add(x);else classes.delete(x);}},
      setAttribute(name,value){attributes.set(name,String(value));},getAttribute(name){return attributes.get(name)??null;},
      removeAttribute(name){attributes.delete(name);},addEventListener(){},append(...items){this.children.push(...items);},
      replaceChildren(...items){this.children=items;},focus(){}};
    return e;
  }
  const get=id=>{if(!elements.has(id))elements.set(id,element(id));return elements.get(id);};
  const document={hidden:false,getElementById:get,createElement:()=>element(),addEventListener(){},
    documentElement:{dataset:{},classList:{contains:()=>false,remove(){}}},
    querySelector:s=>s==='main'?{dataset:{game:family}}:element(),querySelectorAll:()=>[]};
  const context=vm.createContext({document,createXadrez,createDamas,...clocks,...material,
    createChessEngine:()=>({find:()=>new Promise(resolve=>{resolveAI=resolve;}),close(){}}),
    performance:{now:()=>elapsed},Date,structuredClone,Set,Map,Math,JSON,Number,String,Boolean,
    localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:()=>null,removeItem(){}},
    SUPABASE_CONFIG:{},PEER_CONFIG:{},history:{replaceState(){}},location:{pathname:'/'+family+'/',search:'',hash:''},
    matchMedia:()=>({matches:true}),setTimeout:()=>1,clearTimeout(){},setInterval:fn=>intervals.push(fn),
    window:{prismaRoomReturn:()=>({clear(){}}),PrismaParty:{bootstrap:()=>true},addEventListener(){}},
  });
  vm.runInContext(source+`\nthis.ui={start,submit,ai,cleanup,restorePosition,receiveClock,renderChessInfo,configure,
    get state(){return {finished,score,matchClock,rules,mode,endReason};},
    online(view){cloudView=view;cloudConnection={pause:view.pause,resume(){}};onlineSession={host:true};restorePosition(view.position,true);}};`,context);
  return {ui:context.ui,get,replyAI:move=>resolveAI(move),advance(ms){elapsed+=ms;intervals.forEach(fn=>fn());}};
}
function move(page,from,to) {
  const index=s=>(8-Number(s[1]))*8+'abcdefgh'.indexOf(s[0]);
  const move=page.ui.state.rules.moves().find(m=>m.from===index(from)&&m.path[0]===index(to));
  assert.ok(move);page.ui.submit(move);
}
test('local: relógio troca de lado, aplica incremento e material acompanha captura',()=>{
  const p=page();p.get('local-clock-minutes').value='5';p.get('local-clock-increment').value='2';p.ui.start('local');
  p.advance(3000);assert.equal(p.get('clock-white-time').textContent,'4:57');
  move(p,'e2','e4');assert.equal(p.get('clock-white-time').textContent,'4:59');
  p.advance(1000);assert.equal(p.get('clock-black-time').textContent,'4:59');
  move(p,'d7','d5');move(p,'e4','d5');assert.equal(p.get('chess-material').textContent,'Brancas +1');
});
test('local: tempo termina uma vez, trava movimento e revanche reinicia relógio e material',()=>{
  const p=page();p.get('local-clock-minutes').value='5';p.ui.start('local');
  p.advance(300001);assert.equal(p.ui.state.finished,-1);assert.equal(p.ui.state.score[1],1);
  p.advance(5000);assert.equal(p.ui.state.score[1],1);assert.equal(p.get('clock-black-time').textContent,'5:00');
  move(p,'e2','e4');assert.equal(p.ui.state.rules.turn(),1);
  p.get('again').onclick();assert.equal(p.ui.state.finished,null);assert.equal(p.get('clock-white-time').textContent,'5:00');
  assert.equal(p.get('chess-material').textContent,'Material equilibrado');
});
test('online: resultado de tempo sem novo lance é restaurado e relógios pausados não correm',()=>{
  const p=page();
  const position={moves:[],roundId:0,hostSide:1,score:[0,0],hostName:'A',guestName:'B',now:10000,
    clock:clocks.createClock({minutes:5},1000),result:null};
  const view={position,selfId:'a',players:[{id:'a',online:true},{id:'b',online:true}],pause:{active:true,since:10000}};
  p.ui.online(view);p.advance(10000);assert.equal(p.get('clock-white-time').textContent,'4:51');
  assert(p.get('score').children.every(card=>card.getAttribute('aria-current')===null));
  assert.match(p.get('message').textContent,/Partida pausada/);
  view.pause.active=false;position.result=-1;position.endReason='timeout';position.score=[0,1];position.clock.remaining['1']=0;position.clock.startedAt=null;
  p.ui.online(view);assert.equal(p.ui.state.finished,-1);assert.match(p.get('message').textContent,/Tempo esgotado/);
});
test('Damas continua sem controles de relógio ou material',()=>{
  const p=page('damas');p.ui.start('local');p.advance(400000);assert.equal(p.ui.state.finished,null);assert.equal(p.ui.state.matchClock,null);
});
test('computador: resposta atrasada do motor não joga depois do tempo esgotado',async()=>{
  const p=page();p.get('local-clock-minutes').value='5';p.ui.start('ai');move(p,'e2','e4');
  const pending=p.ui.ai();p.advance(300001);assert.equal(p.ui.state.finished,1);
  p.replyAI('e7e5');await pending;
  assert.equal(p.ui.state.rules.turn(),-1);assert.equal(p.ui.state.finished,1);assert.equal(p.ui.state.score[0],1);
});
