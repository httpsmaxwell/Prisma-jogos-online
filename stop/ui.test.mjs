import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createStopVisibility} from './visibility.mjs';
import {playerPresenceLabel,connectionStatusText} from '../prisma-connection.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';

function fixture() {
  let clock=1000,nextTimer=0;const timers=new Map(),saved=new Map(),nodes=new Map(),sent=[];
  const document={hidden:false,activeElement:null};
  class Element {
    constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.events={};this.value='';this.disabled=false;this.hidden=false;this.open=false;this.attrs={};this.dataset={};this.classes=new Set();this.style={setProperty(){}};this.classList={add:(...v)=>v.forEach(x=>this.classes.add(x)),remove:(...v)=>v.forEach(x=>this.classes.delete(x)),contains:v=>this.classes.has(v),toggle:(v,on)=>{on ??= !this.classes.has(v);on?this.classes.add(v):this.classes.delete(v);return on;}};}
    set textContent(value){this._text=String(value);}
    get textContent(){return this._text||'';}
    set id(value){this._id=value;nodes.set(value,this);}
    get id(){return this._id;}
    setAttribute(k,v){this.attrs[k]=String(v);}
    getAttribute(k){return this.attrs[k];}
    addEventListener(k,fn){(this.events[k]||=[]).push(fn);}
    fire(k,event={}){for(const fn of this.events[k]||[])fn(event);}
    append(...children){for(const child of children){child.parentElement=this;this.children.push(child);}}
    replaceChildren(...children){this.children=[];this.append(...children);}
    remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this);}
    focus(){document.activeElement=this;}
    blur(){document.activeElement=null;}
    showModal(){this.open=true;}
    close(){this.open=false;}
    querySelectorAll(selector){return this.children.flatMap(c=>[...(selector==='button'&&c.tagName==='BUTTON'?[c]:[]),...c.querySelectorAll(selector)]);}
  }
  for(const [,id] of fs.readFileSync(new URL('./index.html',import.meta.url),'utf8').matchAll(/\bid="([^"]+)"/g)){const node=new Element();node.id=id;node.parentElement=new Element();}
  document.body=new Element('body');document.createElement=tag=>new Element(tag);document.getElementById=id=>nodes.get(id);
  const leaveButton=new Element('button');document.querySelectorAll=selector=>selector==='.leave-room'?[leaveButton]:[];document.querySelector=()=>document.body;
  const code=fs.readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').split("document.querySelectorAll('.theme-toggle')")[0];
  const context={connectionStatusText,trackNavigation(){},clearStopSession(){},history:{replaceState(){},state:null},location:{pathname:'/stop/',search:''},playerPresenceLabel,createLobbyPlayerColors,lobbyParticipantSummary,document,window:{},crypto:globalThis.crypto,createStopVisibility,Date:class extends Date {static now(){return clock;}},sessionStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},setTimeout:(fn,ms)=>{const id=++nextTimer;timers.set(id,{fn,at:clock+ms});return id;},clearTimeout:id=>timers.delete(id)};
  const binding=fs.readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').match(/document\.querySelectorAll\('\.leave-room'\)[\s\S]*?\n\}\);/)[0];
  const finishBindings = fs.readFileSync(new URL('./ui.mjs',import.meta.url),'utf8')
    .match(/\$\('finish-review'\)\.onclick=[\s\S]*?(?=\$\('next-round'\)\.onclick)/)[0];
  vm.runInNewContext(code+'\n'+binding+'\n'+finishBindings+`\nglobalThis.ui={seed(v,c=true){model=v;identity={id:'me'};code='stop-abc1234';connected=c;room={send:command=>{globalThis.sent.push(structuredClone(command));return true;},close(){globalThis.sent.push({type:'closed'});}};},connectionRecovered,notice,failConnection(message){connectionNotice=message;notice(message,true);},renderDraw,updateDrawControls,get drawTimer(){return drawTimer;},leaveSession,reconcileOwn,renderFields,updateClock,renderButtons,renderFinal,flush,recordOuting,returned,get draft(){return draft;},get audits(){return pendingAudits;}};`,Object.assign(context,{sent,structuredClone}));
  function tick(ms){const end=clock+ms;for(;;){const item=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!item)break;clock=item[1].at;timers.delete(item[0]);item[1].fn();}clock=end;}
  const view={phase:'writing',matchId:'match',roundId:'round',round:1,letter:'B',categories:Array.from({length:8},(_,i)=>({id:'cat'+i,label:'Categoria '+i})),config:{rounds:1},ownAnswers:{},ownSalt:'private-salt-123456',ownRevision:0,ownOutingIds:[],deadline:121000,stopUnlockAt:31000,leaderId:'me',players:[{id:'me',name:'Ana',online:true},{id:'other',name:'Beto',online:true}]};
  return {ui:context.ui,nodes,view,tick,saved,sent,document,leaveButton};
}

test('leader sees the updated count of disputes without votes before closing review',()=>{
  const f=fixture();
  const answer={basicValid:true,disputed:true,votes:{valid:0,invalid:0}};
  const view={...f.view,phase:'review',answers:[answer,{...answer}]};
  const dialog=f.nodes.get('review-confirm-dialog');
  const finish=f.nodes.get('finish-review');
  f.ui.seed(view);f.ui.renderButtons();
  finish.onclick();
  assert.equal(dialog.open,true);
  assert.match(f.nodes.get('review-confirm-count').textContent,/2 respostas/);
  assert.equal(f.sent.length,0);
  f.nodes.get('cancel-review-finish').onclick();
  assert.equal(dialog.open,false);
  finish.onclick();
  answer.votes={valid:0,invalid:1};
  f.ui.renderButtons();
  assert.match(f.nodes.get('review-confirm-count').textContent,/1 resposta/);
  f.nodes.get('confirm-review-finish').onclick();
  assert.equal(dialog.open,false);
  assert.equal(f.sent.at(-1).type,'finish-review');
  assert.equal(f.sent.at(-1).roundId,view.roundId);
  finish.onclick();
  f.ui.seed({...view,leaderId:'other'});f.ui.renderButtons();
  assert.equal(dialog.open,false);
});

test('typing creates 8 manual fields once, keeps caret/node and private draft through pending recovery',()=>{
  const f=fixture();f.ui.seed(f.view);f.ui.reconcileOwn();f.ui.renderFields();
  assert.equal(f.nodes.get('answer-fields').children.length,8);
  const input=f.nodes.get('answer-cat0');assert.equal(input.autocomplete,'off');assert.equal(input.spellcheck,false);assert.equal(input.getAttribute('autocorrect'),'off');
  input.value='Baleia';input.focus();input.selectionStart=3;input.fire('input');f.tick(250);
  assert(f.sent.some(command=>command.type==='draft'&&command.answers.cat0==='Baleia'&&command.salt==='private-salt-123456'));
  f.ui.seed({...f.view,ownRevision:1,ownAnswers:{},ownSalt:'',ownRecoveryPending:true});f.ui.reconcileOwn();f.ui.renderFields();
  assert.equal(f.nodes.get('answer-cat0'),input);assert.equal(input.value,'Baleia');assert.equal(input.selectionStart,3);assert.equal(f.ui.draft.salt,'private-salt-123456');
  const writes=f.sent.length;f.tick(250);assert.equal(f.sent.length,writes,'pending recovery of the same revision is not resent as a new draft');
  let prevented=false;input.fire('paste',{preventDefault(){prevented=true;}});assert(prevented);
});

test('STOP waits 30 seconds and fields freeze at the absolute deadline',()=>{
  const f=fixture();f.ui.seed(f.view);f.ui.reconcileOwn();f.ui.renderFields();f.ui.updateClock();assert(f.nodes.get('stop').disabled);
  f.tick(30000);f.ui.updateClock();assert.equal(f.nodes.get('stop').disabled,false);
  f.tick(90000);f.ui.updateClock();assert(f.nodes.get('stop').disabled);assert(f.nodes.get('answer-cat0').disabled);
  const input=f.nodes.get('answer-cat0');input.value='late';input.fire('input');assert.equal(input.value,'');
});

test('STOP explains disconnection while private answers remain editable and deadline wins',()=>{
 const f=fixture();f.tick(31000);f.ui.seed(f.view,false);f.ui.reconcileOwn();f.ui.renderFields();f.ui.updateClock();
 assert.equal(f.nodes.get('stop').disabled,true);assert.match(f.nodes.get('stop-hint').textContent,/Reconectando/);
 assert.equal(f.nodes.get('answer-cat0').disabled,false,'offline drafts are intentionally editable');
 f.ui.seed(f.view,true);f.ui.updateClock();assert.equal(f.nodes.get('stop').disabled,false);
 f.tick(120000);f.ui.seed(f.view,false);f.ui.updateClock();assert.match(f.nodes.get('stop-hint').textContent,/Tempo encerrado/);
});

test('hidden/pagehide deduplicate offline, notify return, and review never adds penalties',()=>{
  const f=fixture();f.ui.seed(f.view,false);f.ui.reconcileOwn();f.ui.recordOuting();f.ui.recordOuting();assert.equal(f.ui.audits.length,1);
  f.ui.returned();assert.match(f.nodes.get('penalty-status').textContent,/−2 pontos por saída aguardando confirmação/);assert.equal(f.nodes.get('penalty-status').hidden,false);assert.equal(f.nodes.get('notice').textContent,'','departure status does not reuse the connection notice');
  f.ui.recordOuting();assert.equal(f.ui.audits.length,2);assert.notEqual(f.ui.audits[0].eventId,f.ui.audits[1].eventId);
  f.ui.seed({...f.view,phase:'review',reviewDeadline:181000},false);f.ui.returned();f.ui.recordOuting();assert.equal(f.ui.audits.length,2);
});

test('only leader can start with two people, and final ranking waits for the result animation',()=>{
  const f=fixture();f.ui.seed({...f.view,phase:'lobby',players:[f.view.players[0]]});f.ui.renderButtons();assert(f.nodes.get('start').disabled);
  f.ui.seed({...f.view,phase:'lobby'});f.ui.renderButtons();assert.equal(f.nodes.get('start').disabled,false);
  f.ui.seed({...f.view,phase:'lobby',leaderId:'other'});f.ui.renderButtons();assert(f.nodes.get('start').disabled);
  f.ui.seed({...f.view,phase:'finished',ranking:[{id:'me',name:'Ana',rank:1,score:120},{id:'other',name:'Beto',rank:2,score:10}]});f.ui.renderFinal();
  assert.equal(f.nodes.get('result-dialog').open,false);f.tick(1400);assert(f.document.body.children.some(c=>c.className==='pm-celebration pm-win'));
  assert.equal(f.nodes.get('result-dialog').open,false);f.tick(2000);assert(f.nodes.get('result-dialog').open);
});


test('leaving the writing screen keeps the private draft and one pending departure locally',()=>{
  const f=fixture();f.ui.seed(f.view);f.ui.reconcileOwn();f.ui.renderFields();
  const input=f.nodes.get('answer-cat0');input.value='Baleia';input.fire('input');f.ui.leaveSession();
  const own=JSON.parse(f.saved.get('prisma_stop_own_stop-abc1234_me'));
  assert.equal(own.draft.answers.cat0,'Baleia');assert.equal(own.draft.salt,'private-salt-123456');assert.equal(own.audits.length,1);
  assert(f.sent.some(command=>command.type==='outing'));assert.equal(f.sent.at(-1).type,'closed');
});


test('letter roulette keeps its strip through snapshots and gates leader controls until the synchronized finish',()=>{
  const f=fixture(),draw={id:'spin-1',startedAt:1000,endsAt:5000,letter:'C',letters:['A','B','C'],attempt:1};
  const view={...f.view,phase:'drawing',draw};f.ui.seed(view);f.ui.renderDraw();
  const first=f.nodes.get('draw-strip').children[0];assert(f.nodes.get('begin-round').disabled);
  for(let i=0;i<100;i++)f.ui.renderDraw();
  assert.equal(f.nodes.get('draw-strip').children[0],first);
  f.tick(4000);assert.equal(f.nodes.get('begin-round').disabled,false);assert.equal(f.nodes.get('draw-result').textContent,'Letra C');assert.equal(f.ui.drawTimer,null);
  f.ui.seed(view,false);f.ui.updateDrawControls();assert(f.nodes.get('spin-again').disabled);
  f.ui.seed({...view,players:[view.players[0],{...view.players[1],online:false}]});f.ui.updateDrawControls();assert(f.nodes.get('begin-round').disabled);assert.equal(f.nodes.get('spin-again').disabled,false);assert.match(f.nodes.get('draw-hint').textContent,/duas pessoas/);
  f.ui.seed({...view,leaderId:'other'});f.ui.renderDraw();assert(f.nodes.get('draw-actions').classList.contains('hide'));assert(f.nodes.get('begin-round').disabled);
  f.ui.seed({...view,draw:{...draw,id:'completed-return'}});f.ui.renderDraw();assert.equal(f.ui.drawTimer,null,'return after the finish shows the result without replay');
});


test('manual review hides the clock and only its connected leader can finish it',()=>{
  const f=fixture(),view={...f.view,phase:'review',reviewDeadline:0};
  f.ui.seed(view);f.ui.updateClock();f.ui.renderButtons();
  assert(f.nodes.get('clock').classList.contains('hide'));
  assert.equal(f.nodes.get('filled').textContent,'Sem limite de tempo');
  assert.equal(f.nodes.get('finish-review').disabled,false);
  f.ui.seed({...view,leaderId:'other'});f.ui.renderButtons();
  assert(f.nodes.get('finish-review').disabled);assert(f.nodes.get('finish-review').classList.contains('hide'));
  f.ui.seed(view,false);f.ui.renderButtons();assert(f.nodes.get('finish-review').disabled);
});


test('connection recovery clears only its own error and preserves penalty notices',()=>{const f=fixture();f.ui.failConnection('Falha de conexão');f.ui.connectionRecovered();assert.equal(f.nodes.get('notice').textContent,'');f.ui.failConnection('Falha de conexão');f.ui.notice('Desconto de 2 pontos',true);f.ui.connectionRecovered();assert.equal(f.nodes.get('notice').textContent,'Desconto de 2 pontos');});

test('lobby com convidados pede confirmação; sair sozinho continua imediato',()=>{
  const f=fixture();f.ui.seed({...f.view,phase:'lobby'});f.leaveButton.onclick();
  assert.equal(f.nodes.get('exit-dialog').open,true);
  assert.equal(f.sent.some(command=>command.type==='closed'),false);
  const alone=fixture();alone.ui.seed({...alone.view,phase:'lobby',players:[alone.view.players[0]]});alone.leaveButton.onclick();
  assert.equal(alone.nodes.get('exit-dialog').open,false);
  assert.equal(alone.sent.some(command=>command.type==='closed'),true);
});
