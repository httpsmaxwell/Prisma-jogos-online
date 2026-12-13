import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {handValue,SUITS} from './game.mjs';
import {connectionStatusText} from '../prisma-connection.mjs';
const source=readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').split('function closeTable()')[0];
function fixture({reduced=false,online=false}={}){
 let now=0,id=0;const timers=new Map(),nodes=new Map(),updates=[],sounds=[];
 class Node{
  constructor(){this.children=[];this.textContent='';this.className='';this.style={};this.hidden=false;this.classes=new Set();this.classList={add:n=>this.classes.add(n),remove:n=>this.classes.delete(n),contains:n=>this.classes.has(n),toggle:(n,on)=>{on??=!this.classes.has(n);on?this.classes.add(n):this.classes.delete(n);}};}
  append(...items){this.children.push(...items);}replaceChildren(...items){this.children=items;}setAttribute(){}focus(){this.focused=true;}
 }
 const node=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);};
 const privacy={release(){},protect:()=>true,locked:false};
 const ctx={connectionStatusText,SUPABASE_CONFIG:{},document:{hidden:false,getElementById:node,createElement:()=>new Node()},crypto:{randomUUID:()=> 'test'},sessionStorage:{getItem:()=>null},handValue,SUITS,
  play:(...args)=>sounds.push(args),buzz(){},confetti(){},stopConfetti(){},soundOn:()=>true,toggleSound(){},calm:()=>reduced,resetExit(){},
  setTimeout:(fn,ms)=>{timers.set(++id,{fn,at:now+ms});return id;},clearTimeout:key=>timers.delete(key)};
 ctx.window={prismaRoomReturn:()=>({}),PrismaPrivacy:{create:()=>privacy},PrismaMatch:{update:c=>updates.push(c),reset(){}},PrismaEmoji:{init(){},refresh(){}}};
 vm.runInNewContext(source+`
globalThis.ui={showState,stopEffects,setMode(value){mode=value;seat=0;},setStatus({lost=false,pending=false,paused=false}={}){connectionLost=lost;awaiting=pending;cloud={pause:{active:paused}};render();},get reveal(){return reveal;}};`,ctx);
 ctx.ui.setMode(online?'online':'solo');
 const snapshot=(done=false)=>({version:done?1:0,turn:done?-1:0,done,duelWinner:online?0:null,againstDealer:!online,dealer:online?[]:done?['5S','6H','8D']:['5S'],players:[{name:'Ana',cards:['10S','8H'],result:done?'loss':null},...(online?[{name:'Beto',cards:done?['10H','5D']:[null],result:done?'loss':null}]:[])]});
 ctx.ui.showState(snapshot());
 function tick(ms){const target=now+ms;for(;;){let next=[...timers].filter(([,t])=>t.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);now=next[1].at;next[1].fn();}now=target;}
 const dealer=()=>node('hands').children[0];
 return {ui:ctx.ui,nodes,updates,sounds,timers,tick,snapshot,end:()=>ctx.ui.showState(snapshot(true)),dealerCards:()=>dealer().children[1].children.length,dealerTotal:()=>dealer().children[0].children[1].textContent};
}

test('dealer mostra cada carta e total antes de liberar resultado',()=>{
 const f=fixture();f.end();assert.equal(f.dealerCards(),1);assert.equal(f.dealerTotal(),'5');assert.equal(f.updates.at(-1).over,false);
 f.tick(899);assert.equal(f.dealerCards(),1);
 f.tick(1);assert.equal(f.dealerCards(),2);assert.equal(f.dealerTotal(),'11');assert.equal(f.updates.at(-1).over,false);
 f.tick(900);assert.equal(f.dealerCards(),3);assert.equal(f.dealerTotal(),'19');assert.equal(f.updates.at(-1).over,false);
 f.tick(1499);assert.equal(f.updates.at(-1).over,false);
 f.tick(101);assert.equal(f.updates.at(-1).over,true);assert.equal(f.ui.reveal,null);
});
test('movimento reduzido preserva tempo para ler cartas e total',()=>{
 const f=fixture({reduced:true});f.end();assert.equal(f.dealerCards(),1);assert.equal(f.updates.at(-1).over,false);f.tick(900);assert.equal(f.dealerCards(),2);f.tick(2500);assert.equal(f.updates.at(-1).over,true);
});
test('sair cancela a revelação pendente sem emitir resultado depois',()=>{
 const f=fixture();f.end();f.tick(900);const before=f.updates.length;f.ui.stopEffects();assert.equal(f.timers.size,0);f.tick(10000);assert.equal(f.updates.length,before);assert.equal(f.ui.reveal,null);
});
test('duelo online sem dealer mantém resultado imediato',()=>{
 const f=fixture({online:true});f.end();assert.equal(f.ui.reveal,null);assert.equal(f.updates.at(-1).over,true);
});

test('turn status explains pending, pause and connection while disabling table actions',()=>{
 const f=fixture({online:true});assert.match(f.nodes.get('table-status').textContent,/Sua vez/);assert.equal(f.nodes.get('hit').disabled,false);
 f.ui.setStatus({pending:true});assert.match(f.nodes.get('table-status').textContent,/Atualizando/);assert.equal(f.nodes.get('hit').disabled,true);
 f.ui.setStatus({paused:true});assert.match(f.nodes.get('table-status').textContent,/Partida pausada/);assert.equal(f.nodes.get('hit').disabled,true);
 f.ui.setStatus({lost:true});assert.match(f.nodes.get('table-status').textContent,/Reconectando/);assert.equal(f.nodes.get('stand').disabled,true);
});

test('opponent, local turn and ended hands do not advertise an available personal turn',()=>{
 const f=fixture({online:true}),view=f.snapshot();view.version=1;view.turn=1;f.ui.showState(view);
 assert.match(f.nodes.get('table-status').textContent,/Vez de Beto/);assert.equal(f.nodes.get('hit').disabled,true);
 f.ui.setMode('local');view.version=2;f.ui.showState(view);assert.match(f.nodes.get('table-status').textContent,/Vez de Beto/);assert.equal(f.nodes.get('hit').disabled,false);
 f.ui.showState({...view,done:true,turn:-1,version:3});assert.doesNotMatch(f.nodes.get('table-status').textContent,/Sua vez/);assert.equal(f.nodes.get('hit').disabled,true);
});
