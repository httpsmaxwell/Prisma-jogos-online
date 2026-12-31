import {connectionStatusText} from '../prisma-connection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';
import {mountTablePicker} from '../sinuca/table-picker.mjs';

const games=[{id:'xadrez',name:'Xadrez',path:'xadrez/index.html',min:2,max:2},{id:'uno',name:'Uno',path:'uno/index.html',min:2,max:6},{id:'traco',name:'Traço',path:'traco/index.html',min:2,max:8},{id:'ludo',name:'Ludo',path:'ludo/index.html',min:2,max:4},{id:'sinal-duplo',name:'Sinal Duplo',path:'sinal-duplo/index.html',min:2,max:4}];
const view=(extra={})=>({phase:'lobby',leaderId:'a',players:[{id:'a',name:'Ana',online:true},{id:'b',name:'Beto',online:true}],current:null,...extra});
function fixture(){
  const nodes=new Map(),sent=[],mounts=[],callbacks=[];let loads=0,disposed=0;
  class Element{
    children=[];dataset={};style={setProperty(){}};attrs={};value='';textContent='';disabled=false;required=false;open=false;events={};classes=new Set();
    classList={toggle:(name,force)=>{if(force??!this.classes.has(name))this.classes.add(name);else this.classes.delete(name);},add:name=>this.classes.add(name),remove:name=>this.classes.delete(name)};
    set src(value){this.attrs.src=value;loads++;}get src(){return this.attrs.src;}
    append(...items){this.children.push(...items);}replaceChildren(...items){this.children=items;}setAttribute(name,value){this.attrs[name]=value;}removeAttribute(name){delete this.attrs[name];}addEventListener(name,callback){this.events[name]=callback;}showModal(){this.open=true;}close(){this.open=false;}
  }
  const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');for(const match of html.matchAll(/id="([^"]+)"/g))nodes.set(match[1],new Element());
  const leaveButton=new Element(),main=new Element(),document={getElementById:id=>nodes.get(id),createElement:()=>new Element(),querySelector:()=>main,querySelectorAll:selector=>selector==='.leave'?[leaveButton]:[],documentElement:new Element(),addEventListener(){},hidden:false};
  const context={connectionStatusText,document,PARTY_GAMES:games,getPartyGame:id=>games.find(game=>game.id===id),createLobbyPlayerColors,lobbyParticipantSummary,playerPresenceLabel:p=>p.online?'Conectado':'Ausente',preparePartyGame(model,identity){if(!model.current.participants.includes(identity.id))return null;return {src:'../'+games.find(game=>game.id===model.current.game).path+'#'+model.current.code};},bindPartyFrame(frame,options){mounts.push(options);return ()=>disposed++;},connectParty(options){callbacks.push(options);return {send:command=>{sent.push(command);return true;},close(){},resume(){},reconnect(){}};},readPartySession(){return null;},clearPartySession(){},location:{hash:'',origin:'http://localhost',pathname:'/turma/index.html',search:''},history:{replaceState(){}},localStorage:{getItem(){return '';},setItem(){}},navigator:{},window:{},matchMedia:()=>({matches:false}),addEventListener(){}};
  const source=fs.readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
  const sandbox={...context,sent,mountTablePicker};
  for(const node of nodes.values())node.ownerDocument=document;
  vm.runInNewContext(source+`\nglobalThis.ui={set(value,self='a'){model=value;launching=returning=false;identity={id:self};code='turma-abc1234';connected=true;room={send:command=>{sent.push(command);return true},close(){}};render();},openRoom,render};`,sandbox);
  return {ui:sandbox.ui,nodes,sent,mounts,callbacks,leaveButton,get loads(){return loads;},get disposed(){return disposed;}};
}
test('only the leader launches a compatible game and guests wait without changing the room',()=>{
  const f=fixture();f.ui.set(view());assert.equal(f.nodes.get('launch').disabled,false);f.nodes.get('launch').onclick();assert.equal(f.sent.at(-1).type,'launch');
  f.ui.set(view({players:[...view().players,{id:'c',name:'Caio',online:true}]}));const chess=f.nodes.get('game-choice').children.find(node=>node.value==='xadrez');assert.equal(chess.disabled,true);assert.equal(f.nodes.get('game-choice').value,'uno');
  f.ui.set(view(),'b');assert(f.nodes.get('game-picker').classes.has('hide'));assert.equal(f.nodes.get('launch').disabled,true);assert.match(f.nodes.get('lobby-hint').textContent,/Aguardando o líder/);
  f.ui.set(view({players:[view().players[0]]}));assert.equal(f.nodes.get('launch').disabled,true);assert.match(f.nodes.get('lobby-hint').textContent,/mais uma pessoa/);
  f.ui.set(view({players:[view().players[0],{...view().players[1],online:false}]}));assert.equal(f.nodes.get('launch').disabled,true);assert.match(f.nodes.get('lobby-hint').textContent,/ausente/);
  const remove=f.nodes.get('roster').children[1].children.at(-1);assert.equal(remove.textContent,'Remover');remove.onclick();assert.equal(f.sent.at(-1).type,'remove');assert.equal(f.sent.at(-1).playerId,'b');
});
test('game frames survive presence updates, follow the next game and preserve the party invitation',()=>{
  const f=fixture(),current={game:'uno',code:'uno-abc1234',participants:['a','b'],leaderId:'a',revision:'one'};
  f.ui.set(view({current}));assert.equal(f.loads,1);assert.equal(f.mounts[0].code,'turma-abc1234');assert(!f.nodes.get('table').classes.has('hide'));
  f.ui.set(view({current,version:2}));assert.equal(f.loads,1,'a heartbeat must not reload the game');
  f.ui.set(view({current:{...current,game:'traco',code:'traco-abc1234',revision:'two'}}));assert.equal(f.loads,2);assert.match(f.nodes.get('game-frame').src,/traco\/index.html#traco-/);
  f.nodes.get('table-menu').open=true;f.nodes.get('return').onclick();assert.equal(f.nodes.get('table-menu').open,false);assert(f.nodes.get('return-dialog').open);f.nodes.get('confirm-return').onclick();assert.equal(f.sent.at(-1).type,'return');
  f.ui.set(view());assert(f.nodes.get('table').classes.has('hide'));assert(!f.nodes.get('lobby').classes.has('hide'));assert.equal(f.nodes.get('game-frame').src,undefined);
});

test('the Ludo mode is available in the party picker and reaches the launch command',()=>{
  const f=fixture();
  f.ui.set(view());
  const choice=f.nodes.get('game-choice'), settings=f.nodes.get('ludo-settings');
  assert.equal(settings.hidden,true);
  choice.value='ludo';choice.onchange();
  assert.equal(settings.hidden,false);
  f.nodes.get('ludo-mode').value='quick';
  f.nodes.get('launch').onclick();
  assert.equal(f.sent.at(-1).game,'ludo');
  assert.equal(f.sent.at(-1).config.mode,'quick');
  const current={game:'ludo',mode:'quick',code:'ludo-abc1234',participants:['a','b'],leaderId:'a'};
  f.ui.set(view({current}),'b');
  assert.equal(f.nodes.get('game-name').textContent,'Ludo · Rápido');
  assert.equal(f.mounts[0].code,'turma-abc1234');
  assert.equal(f.nodes.get('ludo-mode').disabled,true);
});
test('the party picker forwards the Sinal Duplo settings and disables it above four players',()=>{
  const f=fixture(),choice=f.nodes.get('game-choice'),settings=f.nodes.get('sinal-settings');
  f.ui.set(view());assert.equal(settings.hidden,true);
  choice.value='sinal-duplo';choice.onchange();assert.equal(settings.hidden,false);
  f.nodes.get('sinal-mode').value='chain';f.nodes.get('sinal-density').value='4';f.nodes.get('sinal-seconds').value='20';
  f.nodes.get('launch').onclick();
  assert.equal(f.sent.at(-1).game,'sinal-duplo');
  assert.equal(f.sent.at(-1).config.mode,'chain');
  assert.equal(f.sent.at(-1).config.density,4);assert.equal(f.sent.at(-1).config.seconds,20);
  f.ui.set(view({players:[...view().players,...['c','d','e'].map(id=>({id,name:id,online:true}))]}));
  assert.equal(choice.children.find(node=>node.value==='sinal-duplo').disabled,true);
  assert.equal(settings.hidden,true);
});
test('the party picker gives Flow a single sixty-second clock',()=>{
  const f=fixture(),choice=f.nodes.get('game-choice'),mode=f.nodes.get('sinal-mode');
  f.ui.set(view());choice.value='sinal-duplo';choice.onchange();
  mode.value='flow';mode.onchange();
  assert.equal(f.nodes.get('sinal-clock-settings').hidden,true);
  f.nodes.get('sinal-density').value='6';f.nodes.get('sinal-seconds').value='20';
  f.nodes.get('launch').onclick();
  assert.equal(f.sent.at(-1).config.mode,'flow');assert.equal(f.sent.at(-1).config.seconds,60);
});
test('late arrivals wait for the next game and an old connection cannot replace a newer room',()=>{
  const f=fixture();f.ui.set(view({current:{game:'uno',code:'uno-abc1234',participants:['a'],revision:'one'}}),'b');assert.equal(f.loads,0);assert.match(f.nodes.get('lobby-hint').textContent,/próximo jogo/);
  f.ui.openRoom('Ana','turma-abc1234');const old=f.callbacks.at(-1);f.ui.openRoom('Beto','turma-def5678');const active=f.callbacks.at(-1);
  active.onIdentity({id:'b'});active.onRoom('turma-def5678');active.onConnection(true);active.onState(view({leaderId:'b'}));old.onState(view({current:{game:'uno',code:'uno-abc1234',participants:['a','b']}}));assert.equal(f.loads,0);assert.equal(f.nodes.get('room-code').textContent,'turma-def5678');
});

test('missing invitation keeps the join form, entered name and code, with the error beside the code',()=>{
  const f=fixture();f.nodes.get('join-menu').onclick();
  f.nodes.get('join-code').value='turma-abc1234';f.nodes.get('join-name').value='Ana';
  f.nodes.get('join-form').onsubmit({preventDefault(){}});
  f.callbacks.at(-1).onError('Sala não encontrada. Confira o código ou peça um novo convite.',{fatal:true});
  assert.equal(f.nodes.get('join').classes.has('hide'),false);
  assert.equal(f.nodes.get('menu').classes.has('hide'),true);
  assert.equal(f.nodes.get('join-code').value,'turma-abc1234');assert.equal(f.nodes.get('join-name').value,'Ana');
  assert.match(f.nodes.get('join-error').textContent,/Sala não encontrada/);
  assert.equal(f.nodes.get('retry').classes.has('hide'),true);
  assert.equal(f.nodes.get('join-button').disabled,false);
});

test('creating a room has a visible connection status while buttons are blocked',()=>{
  const f=fixture();f.nodes.get('name').value='Ana';f.nodes.get('setup-form').onsubmit({preventDefault(){}});
  assert.equal(f.nodes.get('create-button').disabled,true);
  assert.equal(f.nodes.get('lobby').classes.has('hide'),false);
  assert.match(f.nodes.get('room-status').textContent,/Conectando/);
  f.callbacks.at(-1).onStatus('Recuperando sua identificação…');
  assert.equal(f.nodes.get('connection-status').textContent,'Conectando à sala…');
});

test('one-person lobby has an explicit game picker guide instead of an empty value',()=>{
  const f=fixture();f.ui.set(view({players:[view().players[0]]}));
  const option=f.nodes.get('game-choice').children.find(option=>option.value==='');
  assert.ok(option);assert.match(option.textContent,/mais uma pessoa|2 pessoas/);
  assert.equal(f.nodes.get('game-choice').value,'');assert.equal(f.nodes.get('launch').disabled,true);
});

test('leaving a lobby with others asks once; cancel preserves it and leaving alone remains immediate',()=>{
  const f=fixture();f.ui.set(view());f.leaveButton.onclick();assert.equal(f.nodes.get('exit-dialog').open,true);
  assert.equal(f.nodes.get('lobby').classes.has('hide'),false);
  f.ui.set(view({version:2}));assert.equal(f.nodes.get('exit-dialog').open,true,'presence updates preserve the pending decision');
  f.nodes.get('cancel-exit').onclick();assert.equal(f.nodes.get('exit-dialog').open,false);
  f.leaveButton.onclick();f.nodes.get('confirm-exit').onclick();assert.equal(f.nodes.get('menu').classes.has('hide'),false);
  const solo=fixture();solo.ui.set(view({players:[view().players[0]]}));solo.leaveButton.onclick();
  assert.equal(solo.nodes.get('exit-dialog').open,false);assert.equal(solo.nodes.get('menu').classes.has('hide'),false);
  const guest=fixture();guest.ui.set(view(),'b');guest.leaveButton.onclick();assert.equal(guest.nodes.get('exit-dialog').open,true);
});

test('returning from a child keeps the party and remains pending through presence updates',()=>{
 const f=fixture(),current={game:'uno',code:'uno-abc1234',participants:['a','b'],leaderId:'a'};
 f.ui.openRoom('Ana','turma-abc1234');const callbacks=f.callbacks.at(-1);callbacks.onIdentity({id:'a'});callbacks.onRoom('turma-abc1234');callbacks.onConnection(true);callbacks.onState(view({current}));
 f.nodes.get('return').onclick();f.nodes.get('confirm-return').onclick();assert.equal(f.sent.at(-1).type,'return');
 assert.match(f.nodes.get('table-hint').textContent,/Encerrando/);assert.equal(f.nodes.get('return').disabled,true);
 callbacks.onState(view({current,version:2}));assert.equal(f.nodes.get('return').disabled,true,'presence is not a return acknowledgement');assert.match(f.nodes.get('table-hint').textContent,/Encerrando/);assert.equal(f.loads,1);
 callbacks.onState(view({version:3}));assert.equal(f.nodes.get('lobby').classes.has('hide'),false);assert.equal(f.nodes.get('game-frame').src,undefined);assert.equal(f.nodes.get('room-code').textContent,'turma-abc1234');
});

test('child exit uses the party confirmation and guests do not accidentally leave to choose a game',()=>{
 const f=fixture(),current={game:'uno',code:'uno-abc1234',participants:['a','b'],leaderId:'a'};
 f.ui.set(view({current}),'b');assert.equal(typeof f.mounts[0].onExit,'function');
 f.mounts[0].onReturn();assert.match(f.nodes.get('table-hint').textContent,/Peça ao líder/);assert.equal(f.nodes.get('return-dialog').open,false);assert.equal(f.sent.length,0);
 f.mounts[0].onExit();assert.equal(f.nodes.get('exit-dialog').open,true);assert.match(f.nodes.get('exit-description').textContent,/partida atual será encerrada/);
 f.nodes.get('cancel-exit').onclick();assert.equal(f.nodes.get('exit-dialog').open,false);assert.equal(f.nodes.get('game-frame').src.includes('uno/'),true);
 const late=fixture();late.ui.set(view({current:{...current,participants:['a']}}),'b');late.leaveButton.onclick();assert.doesNotMatch(late.nodes.get('exit-description').textContent,/partida atual será encerrada/);
});
