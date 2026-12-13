import {connectionStatusText} from '../prisma-connection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createTrace} from './game.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';

function fixture(){
 const nodes=new Map();let clock=10000,callbacks;const sent=[],previews=[];
 class Element{
  children=[];dataset={};style={setProperty(){}};attrs={};events={};value='';textContent='';disabled=false;hidden=false;open=false;scrollTop=0;scrollHeight=0;clientHeight=200;
  classList={toggle(){},add(){},remove(){}};
  append(...items){this.children.push(...items);}replaceChildren(...items){this.children=items;}setAttribute(k,v){this.attrs[k]=String(v);}addEventListener(name,callback){this.events[name]=callback;}getBoundingClientRect(){return {left:0,top:0,width:800,height:600};}getContext(){return new Proxy({}, {get:(t,k)=>t[k]||(()=>{})});}showModal(){this.open=true;}close(){this.open=false;}setPointerCapture(){}releasePointerCapture(){}remove(){}
 }
 const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');for(const match of html.matchAll(/id="([^"]+)"/g))nodes.set(match[1],new Element());nodes.get('brush-width').value='5';
 const root=new Element(),document={getElementById:id=>nodes.get(id),createElement:()=>new Element(),querySelector:()=>root,querySelectorAll:()=>[],documentElement:new Element(),hidden:false,addEventListener(){}};
 const context={connectionStatusText,document,createLobbyPlayerColors,lobbyParticipantSummary,playerPresenceLabel:p=>p.online?'Conectado':'Ausente',connectTrace(options){callbacks=options;return {close(){}};},readTraceSession(){return null},clearTraceSession(){},crypto,window:{devicePixelRatio:1},location:{hash:'',pathname:'/traco/',origin:'http://localhost',search:''},history:{replaceState(){}},localStorage:{getItem(){return ''},setItem(){}},navigator:{},addEventListener(){},setInterval(){},Date:class extends Date{static now(){return clock;}},matchMedia:()=>({matches:false})};
 const source=fs.readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
 const sandbox={...context,sent,previews};
 vm.runInNewContext(source+`\nglobalThis.ui={openRoom,set(view,self='a'){model=view;identity={id:self};connected=true;code='traco-abc1234';room={send:packet=>{if(packet.type!=='guess'||!sent.some(previous=>JSON.stringify(previous)===JSON.stringify(packet)))sent.push(packet);return true},previewDrawing:frame=>{previews.push(frame);return true}};serverOffset=0;reconcileDrawing();render();},add(stroke){pending.push({stroke,sent:false});},flush,flushPreview,receiveDrawing,reconcileDrawing,renderChoices,paintClock,get drawingAllowed(){return canDraw();},get pending(){return pending;},get remote(){return [...remoteDrawing.values()];},get view(){return model;},disconnect(){connected=false;clearLiveDrawing();renderChoices();},connect(){connected=true;renderChoices();}};`,sandbox);
 return {ui:sandbox.ui,context:sandbox,nodes,sent,previews,get callbacks(){return callbacks;},setTime(value){clock=value;}};
}

function game(){const g=createTrace({leader:{id:'a',name:'Ana'},now:10000,random:()=>0});g.dispatch('b',{type:'join',name:'Beto'},10000);g.dispatch('c',{type:'join',name:'Caio'},10000);g.dispatch('a',{type:'start'},10000);return g;}
function choose(g){const view=g.view('a',10000);g.dispatch('a',{type:'choose',index:0,matchId:view.matchId,roundId:view.roundId},10000);return g.view('a',10000);}

test('turn and guess feedback explain choosing, connection loss and elapsed drawing time',()=>{
 const f=fixture(),g=game();f.ui.openRoom('Beto');f.ui.set(g.view('b',10000),'b');
 assert.match(f.nodes.get('guess-hint').textContent,/Aguarde.*palavra/);assert.equal(f.nodes.get('guess-button').disabled,true);
 choose(g);f.ui.set(g.view('a',10000));assert.match(f.nodes.get('turn-title').textContent,/Sua vez/);
 f.callbacks.onConnection(false);assert.match(f.nodes.get('turn-title').textContent,/Reconectando/);
 f.callbacks.onConnection(true);assert.match(f.nodes.get('turn-title').textContent,/Sua vez/);
 const view=g.view('b',10000);f.ui.set(view,'b');f.setTime(view.deadline+1);f.ui.set(view,'b');
 assert.match(f.nodes.get('guess-hint').textContent,/Tempo encerrado/);assert.equal(f.nodes.get('guess-button').disabled,true);
 assert(f.nodes.get('colors').children.every(button=>button.disabled));
 f.ui.set({...view,phase:'result'},'b');assert.doesNotMatch(f.nodes.get('guess-hint').textContent,/Quanto antes|Sua vez/);
 f.callbacks.onConnection(false);assert.equal(f.nodes.get('next').disabled,true);assert.match(f.nodes.get('next-hint').textContent,/Reconectando/);
});

test('choosing expires before the next snapshot and no longer invites a disabled choice',()=>{
 const f=fixture(),g=game(),view=g.view('a',10000);f.ui.set(view);
 assert.equal(f.nodes.get('choices').children[0].disabled,false);
 f.setTime(view.deadline+1);f.ui.paintClock();
 assert(f.nodes.get('choices').children.every(button=>button.disabled));
 assert.equal(f.nodes.get('turn-title').textContent,'Tempo encerrado');assert.match(f.nodes.get('guess-hint').textContent,/Aguardando a palavra/);
});
test('lobby presence updates preserve an open exit confirmation',()=>{
 const f=fixture(),g=createTrace({leader:{id:'a',name:'Ana'},now:10000});
 g.dispatch('b',{type:'join',name:'Beto'},10000);f.ui.set(g.view('a',10000));
 f.nodes.get('exit-dialog').showModal();f.ui.set(g.view('a',11000));
 assert.equal(f.nodes.get('exit-dialog').open,true);
});
const stroke=(id,points=100)=>({id,color:'#232321',width:5,points:Array.from({length:points},(_,i)=>[i/100,.5])});

test('lobby requires one opponent and lets only the leader start with two connected people',()=>{
 const f=fixture(),g=createTrace({leader:{id:'a',name:'Ana'},now:10000});
 f.ui.set(g.view('a',10000));assert.equal(f.nodes.get('start').disabled,true);assert.match(f.nodes.get('start-hint').textContent,/mais uma pessoa/);
 assert(g.dispatch('b',{type:'join',name:'Beto'},10000).ok);f.ui.set(g.view('a',10000));assert.equal(f.nodes.get('start').disabled,false);
 f.nodes.get('start').onclick();assert.equal(f.sent.at(-1).type,'start');
 f.ui.set(g.view('b',10000),'b');assert.equal(f.nodes.get('start').disabled,true);assert.match(f.nodes.get('start-hint').textContent,/líder/);
 assert(g.dispatch('b',{type:'presence',online:false},10000).ok);f.ui.set(g.view('a',10000));assert.equal(f.nodes.get('start').disabled,true);
});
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
test('active pencil previews stream before pointerup, coalesce at 80ms and retry a completed segment',()=>{
 const f=fixture(),g=game();f.ui.set(choose(g));const canvas=f.nodes.get('drawing');
 const event=(x,y)=>({pointerId:1,button:0,clientX:x,clientY:y,preventDefault(){}});
 canvas.events.pointerdown(event(10,10));assert.equal(f.previews.length,1);assert.equal(f.sent.length,0,'preview does not write a persistent command');
 f.setTime(10020);canvas.events.pointermove(event(30,30));assert.equal(f.previews.length,1);
 f.setTime(10080);f.ui.flushPreview();assert.equal(f.previews.length,2);assert.equal(f.previews.at(-1).stroke.points.length,2,'active stroke is visible before lifting pencil');
 f.setTime(10100);canvas.events.pointerup(event(30,30));assert.equal(f.previews.length,2);
 f.setTime(10160);f.ui.flushPreview();assert.equal(f.previews.at(-1).final,true,'throttled final segment is retried');
 assert.equal(f.ui.pending.length,1,'durable drawing is still retained for its normal acknowledgement');
});
test('viewer merges partial preview with its saved prefix and rejects stale turns, sequence and erase revisions',()=>{
 const f=fixture(),g=game(),artist=choose(g),view=g.view('b',10000);f.ui.set(view,'b');
 const base={matchId:view.matchId,roundId:view.roundId,artistId:view.artistId,streamId:'stream-a',seq:1,segment:0,drawingRevision:0,stroke:stroke('live',2)};
 f.ui.receiveDrawing({...base,roundId:'old'});assert.equal(f.ui.remote.length,0);
 f.ui.receiveDrawing(base);assert.equal(f.ui.remote.length,1);
 f.ui.receiveDrawing({...base,seq:0,stroke:stroke('live',3)});assert.equal(f.ui.remote[0].stroke.points.length,2);
 f.ui.receiveDrawing({...base,seq:2,stroke:stroke('live',3)});assert.equal(f.ui.remote.length,1);assert.equal(f.ui.remote[0].stroke.points.length,3);
 const acknowledged=structuredClone(view);acknowledged.strokes=[stroke('live',4)];f.ui.set(acknowledged,'b');assert.equal(f.ui.remote.length,0,'saved continuation replaces its partial preview without doubling');
 f.ui.receiveDrawing({...base,streamId:'stream-b',seq:1,stroke:stroke('next',2)});assert.equal(f.ui.remote.length,1,'artist reload can restart its stream sequence');
 f.ui.receiveDrawing({...base,seq:10,stroke:stroke('stale-stream',2)});assert.equal(f.ui.remote.length,1,'retired stream cannot resurrect old strokes');
 const cleared=structuredClone(view);cleared.drawingRevision=1;f.ui.set(cleared,'b');assert.equal(f.ui.remote.length,0);
 f.ui.receiveDrawing({...base,seq:20});assert.equal(f.ui.remote.length,0,'old erase revision is ignored');
 f.ui.receiveDrawing({...base,seq:21,drawingRevision:1,stroke:stroke('fresh',2)});assert.equal(f.ui.remote.length,1);
 f.ui.disconnect();assert.equal(f.ui.remote.length,0,'disconnect clears transient previews');
});
test('final result states the highest-scoring winner and handles a tied lead',()=>{
 const f=fixture(),g=game();const view=choose(g);view.phase='finished';view.deadline=0;view.ranking=[{id:'b',name:'Beto',rank:1,score:200},{id:'a',name:'Ana',rank:2,score:100}];
 f.ui.set(view);assert.equal(f.nodes.get('result-title').textContent,'Beto venceu!');
 view.ranking[1].rank=1;view.ranking[1].score=200;f.ui.set(view);assert.equal(f.nodes.get('result-title').textContent,'Empate no primeiro lugar');
});

test('drawing result distinguishes an explicit artist departure and keeps leader-only continuation',()=>{
 const f=fixture(),g=game(),view=choose(g);view.phase='result';view.outcome='artist-left';
 f.ui.set(view,'b');assert.match(f.nodes.get('result-word').textContent,/Quem desenhava saiu/);assert.equal(f.nodes.get('next').disabled,true);assert.match(f.nodes.get('next-hint').textContent,/líder/);assert.equal(f.nodes.get('result-home').hidden,true);
 view.phase='finished';f.ui.set(view,'a');assert.equal(f.nodes.get('next').disabled,false);assert.equal(f.nodes.get('next').textContent,'Jogar novamente');assert.equal(f.nodes.get('result-home').hidden,false);
});

test('guess feedback deduplicates pending texts while preserving distinct guesses',()=>{
 const f=fixture(),g=game();choose(g);const view=g.view('b',10000);f.ui.set(view,'b');
 const submit=text=>{f.nodes.get('guess').value=text;f.nodes.get('guess-form').onsubmit({preventDefault(){}});};
 submit('primeiro palpite');submit('primeiro palpite');submit('segundo palpite');
 assert.equal(f.sent.length,2);assert.equal(f.nodes.get('guess').disabled,false);assert.equal(f.nodes.get('guess-button').disabled,false);
 assert.equal(f.nodes.get('guess').value,'');assert.equal(f.nodes.get('guess-hint').textContent,'Enviando palpite…');
 view.chat.push({id:'other',playerId:'c',kind:'guess',text:'primeiro palpite'});f.ui.set(view,'b');
 assert.equal(f.nodes.get('guess-hint').textContent,'Enviando palpite…','another player is not an acknowledgement');
 view.chat.push({id:'own-1',playerId:'b',kind:'guess',text:'primeiro palpite'});f.ui.set(view,'b');f.ui.set(view,'b');
 assert.equal(f.nodes.get('guess-hint').textContent,'Enviando palpite…','the distinct guess still needs its own echo');
 view.chat.push({id:'own-2',playerId:'b',kind:'guess',text:'segundo palpite'});f.ui.set(view,'b');
 assert.match(f.nodes.get('guess-hint').textContent,/Quanto antes acertar/);
});

test('guess feedback clears on success, a new round, rejection and send failure',()=>{
 const f=fixture(),g=game();choose(g);const view=g.view('b',10000);f.ui.openRoom('Beto');f.ui.set(view,'b');
 const submit=()=>{f.nodes.get('guess').value='palpite';f.nodes.get('guess-form').onsubmit({preventDefault(){}});};
 submit();view.guessedIds.push('b');f.ui.set(view,'b');assert.match(f.nodes.get('guess-hint').textContent,/Você acertou/);
 view.guessedIds=[];submit();view.roundId='next-round';f.ui.set(view,'b');assert.match(f.nodes.get('guess-hint').textContent,/Quanto antes acertar/);
 submit();f.callbacks.onError('Escreva apenas seu palpite, sem frases.');assert.match(f.nodes.get('guess-hint').textContent,/Quanto antes acertar/);assert.match(f.nodes.get('notice').textContent,/sem frases/);
 submit();f.ui.disconnect();submit();f.ui.set(view,'b');assert.equal(f.nodes.get('guess-hint').textContent,'Enviando palpite…','a rejected duplicate does not remove the earlier pending send');
 view.chat.push({id:'ack',playerId:'b',kind:'guess',text:'palpite'});f.ui.set(view,'b');assert.match(f.nodes.get('guess-hint').textContent,/Quanto antes acertar/);
 f.ui.disconnect();submit();assert.equal(f.nodes.get('guess').value,'palpite','failed send preserves the typed guess');f.ui.set(view,'b');assert.match(f.nodes.get('guess-hint').textContent,/Quanto antes acertar/);
});
