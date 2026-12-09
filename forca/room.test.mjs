import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {connectHangman, readHangmanSession} from './room.mjs';

class MemoryStorage {
  values=new Map();
  getItem(key){return this.values.get(key) ?? null;}
  setItem(key,value){this.values.set(key,String(value));}
  removeItem(key){this.values.delete(key);}
}
class Channel extends EventEmitter {
  open=false;closed=false;
  constructor(owner,peer,metadata){super();this.owner=owner;this.peer=peer;this.metadata=metadata;}
  send(packet){if(!this.open)return;this.owner.sent.push({to:this.peer,packet:structuredClone(packet)});if(this.silent)return;queueMicrotask(()=>{if(this.other?.open)this.other.emit('data',structuredClone(packet));if(packet.type==='hello' && Channel.closeHelloOnce){Channel.closeHelloOnce=false;queueMicrotask(()=>this.close());}});}
  close(){if(this.closed)return;this.closed=true;this.open=false;this.emit('close');this.other?.close();}
}
class FakePeer extends EventEmitter {
  static peers=new Map();
  open=false;destroyed=false;channels=[];sent=[];
  constructor(id){super();this.id=id;setTimeout(()=>{if(this.destroyed)return;if(FakePeer.peers.has(id)){this.emit('error',{type:'unavailable-id'});return;}FakePeer.peers.set(id,this);this.open=true;this.emit('open',id);},0);}
  connect(id,{metadata}={}){
    const channel=new Channel(this,id,metadata);this.channels.push(channel);
    setTimeout(()=>{const remote=FakePeer.peers.get(id);if(this.destroyed || !remote?.open){this.emit('error',{type:'peer-unavailable'});channel.close();return;}
      const incoming=new Channel(remote,this.id,metadata);remote.channels.push(incoming);channel.other=incoming;incoming.other=channel;
      if(FakePeer.earlyOpen)incoming.open=true;
      remote.emit('connection',incoming);channel.open=incoming.open=true;channel.emit('open');incoming.emit('open');
    },0);return channel;
  }
  reconnect(){if(!this.destroyed)this.emit('open',this.id);}
  destroy(){if(this.destroyed)return;this.destroyed=true;this.open=false;if(FakePeer.peers.get(this.id)===this)FakePeer.peers.delete(this.id);for(const channel of this.channels)channel.close();this.emit('close');}
}
async function until(predicate,message,timeout=9000){const start=Date.now();while(!predicate()){if(Date.now()-start>timeout)throw Error('Timed out: '+message);await new Promise(resolve=>setTimeout(resolve,12));}}
function participant(options={}){
  const state={view:null,session:null,errors:[],statuses:[],leader:false,connections:[]};
  const storage=options.storage || new MemoryStorage();
  const room=connectHangman({Peer:FakePeer,name:'Jogador',...options,storage,onState:view=>state.view=view,
    onSession:session=>state.session=session,onError:error=>state.errors.push(error),onStatus:text=>state.statuses.push(text),onLeadership:value=>state.leader=value,
    onConnection:value=>state.connections.push({value,phase:state.view?.phase,matchId:state.view?.matchId})});
  return {room,state,storage};
}
const context = view => ({round:view.round,roundId:view.roundId,matchId:view.matchId});

function cleanup(t,clients){t.after(()=>{for(const client of clients)client.room.close({leave:false});for(const peer of [...FakePeer.peers.values()])peer.destroy();});}

test('three players authenticate and play a complete round without exposing the secret word',async t=>{
  const host=participant({name:'Ana'}),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'líder pronto');
  const guests=['Beto','Caio'].map(name=>participant({name,code:host.room.code}));clients.push(...guests);
  await until(()=>clients.every(c=>c.state.view?.players.length===3),'três participantes');
  assert(host.room.send({type:'configure',config:{rounds:1,mode:'solo'}}));assert(host.room.send({type:'start'}));
  await until(()=>clients.every(c=>c.state.view?.phase==='choosing'),'escolha da palavra');
  assert(clients.every(c=>c.state.view.config.mode==='online'),'transporte não aceita modo solo enviado pelo cliente');
  const author=clients.find(c=>c.room.identity.id===host.state.view.authorId);
  assert(author.room.send({type:'set-word',...context(author.state.view),word:'BANANA',category:'Fruta'}));
  await until(()=>clients.every(c=>c.state.view?.phase==='guessing'),'palpites');
  for(const guest of clients.filter(c=>c!==author)){
    assert(!guest.state.view.word,'palpiteiro não recebe a palavra secreta');
    assert(!JSON.stringify(guest.state.session.recovery).includes('BANANA'),'checkpoint público não contém a palavra');
    const packets=[...FakePeer.peers.values()].flatMap(p=>p.sent).filter(p=>p.to===guest.room.peerId);
    assert(!JSON.stringify(packets).includes('BANANA'),'canal do palpiteiro não recebe a palavra');
  }
  for(const letter of ['B','A','N']){
    const view=host.state.view,turn=clients.find(c=>c.room.identity.id===view.turnId);
    assert(turn.room.send({type:'guess',...context(turn.state.view),letter}));
    await until(()=>clients.every(c=>c.state.view?.guessedLetters.includes(letter)),'letra sincronizada');
  }
  await until(()=>clients.every(c=>c.state.view?.phase==='finished'),'fim da partida');
  assert(clients.every(c=>c.state.view.word==='BANANA'));
  const old=host.state.view.matchId;assert(host.room.send({type:'rematch'}));
  await until(()=>clients.every(c=>c.state.view?.phase==='lobby' && c.state.view.matchId!==old),'revanche');
});

test('wrong turn and stale round cannot submit a letter',async t=>{
  const host=participant(),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'líder');
  const guest=participant({code:host.room.code});clients.push(guest);await until(()=>guest.room.connected && host.state.view.players.length===2,'convidado');
  host.room.send({type:'start'});await until(()=>host.state.view.phase==='choosing','escolha');
  host.room.send({type:'set-word',...context(host.state.view),word:'CASA',category:'Objeto'});
  await until(()=>guest.state.view.phase==='guessing','palpite');
  assert.equal(host.room.send({type:'guess',...context(host.state.view),letter:'A'}),false,'autor não joga no turno do convidado');
  guest.room.send({type:'guess',...context(guest.state.view),roundId:'antiga',letter:'A'});
  await until(()=>guest.state.errors.length>0,'comando antigo recusado');
  assert.equal(host.state.view.guessedLetters.length,0);
  assert.equal(guest.room.send({type:'guess',...context(guest.state.view),letter:'Ç'}),false,'somente A a Z');
});

test('missing room fails within a bounded time and does not create another room',async t=>{
  const guest=participant({code:'forca-0000000',joinTimeoutMs:180}),clients=[guest];cleanup(t,clients);
  await until(()=>guest.state.errors.some(e=>e.includes('Verifique o código')),'prazo da entrada');
  assert.equal(guest.room.connected,false);assert.equal(guest.room.isLeader,false);assert.equal(guest.room.code,'forca-0000000');
});


test('leader departure transfers the room without leaking the active secret',async t=>{
  const host=participant({name:'Ana'}),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'líder');
  clients.push(participant({name:'Beto',code:host.room.code}),participant({name:'Caio',code:host.room.code}));
  await until(()=>clients.every(c=>c.state.view?.players.length===3),'grupo');
  host.room.send({type:'start'});await until(()=>host.state.view.phase==='choosing','escolha');
  host.room.send({type:'set-word',...context(host.state.view),word:'JANELA',category:'Objeto'});
  await until(()=>clients.every(c=>c.state.view?.phase==='guessing'),'palpites');
  const oldRound=host.state.view.roundId;host.room.leave();
  const guests=clients.slice(1);
  await until(()=>guests.filter(c=>c.room.isLeader).length===1 && guests.every(c=>c.room.connected && c.state.view?.phase==='choosing'),'sucessão segura',11000);
  assert(guests.every(c=>c.state.view.roundId!==oldRound));
  assert(guests.every(c=>!JSON.stringify(c.state.session.recovery).includes('JANELA')));
});


test('three online players complete rotating words, a loss, in-round reconnect and rematch',async t=>{
 const host=participant({name:'Ana'}),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'líder');
 clients.push(participant({name:'Beto',code:host.room.code}),participant({name:'Caio',code:host.room.code}));
 await until(()=>clients.every(c=>c.state.view?.players.length===3),'grupo');
 host.room.send({type:'configure',config:{rounds:3}});host.room.send({type:'start'});
 const authors=[];
 for(let round=1;round<=3;round++){
  await until(()=>clients.every(c=>c.state.view?.phase==='choosing'&&c.state.view.round===round),'rodada');
  const author=clients.find(c=>c.room.identity.id===host.state.view.authorId);authors.push(author.room.identity.id);
  assert(author.room.send({type:'set-word',...context(author.state.view),word:'ÁGUA',category:'Natureza'}));
  await until(()=>clients.every(c=>c.state.view?.phase==='guessing'),'palpites');
  const letters=round===2?['B','C','D','E','F','H']:['A','G','U'];
  for(let i=0;i<letters.length;i++){
   const view=host.state.view,turn=clients.find(c=>c.room.identity.id===view.turnId);
   if(round===1&&i===1){
    const savedRound=view.roundId;turn.room.reconnect();await until(()=>turn.room.connected&&host.state.view.players.every(p=>p.online),'retorno');
    assert.equal(host.state.view.roundId,savedRound);assert(host.state.view.guessedLetters.includes('A'));
   }
   const current=host.state.view,active=clients.find(c=>c.room.identity.id===current.turnId);
   assert(active.room.send({type:'guess',...context(current),letter:letters[i]}));
   await until(()=>clients.every(c=>c.state.view.guessedLetters.includes(letters[i])),'letra sincronizada');
  }
  assert(clients.every(c=>c.state.view.outcome===(round===2?'lost':'won')));
  if(round<3)assert(host.room.send({type:'next',...context(host.state.view)}));
 }
 assert.equal(new Set(authors).size,3);assert(clients.every(c=>c.state.view.phase==='finished'));
 const scores=host.state.view.ranking.map(p=>p.score);assert(clients.every(c=>JSON.stringify(c.state.view.ranking.map(p=>p.score))===JSON.stringify(scores)));
 const old=host.state.view.matchId;assert(host.room.send({type:'rematch'}));await until(()=>clients.every(c=>c.state.view.phase==='lobby'&&c.state.view.matchId!==old),'revanche');
 assert(clients.every(c=>c.state.view.players.length===3&&c.state.view.players.every(p=>p.score===0)));
});


test('manual and automatic reconnection have a finite deadline and retry the same identity',async t=>{
  const clients=[];cleanup(t,clients);
  for(const manual of [true,false]){
    const host=participant(),guestOptions={joinTimeoutMs:600};clients.push(host);await until(()=>host.room.connected,'líder');
    const guest=participant({...guestOptions,code:host.room.code});clients.push(guest);await until(()=>guest.room.connected,'convidado');
    const id=guest.room.identity.id,code=guest.room.code,node=FakePeer.peers.get(guest.room.peerId),connect=node.connect;
    node.connect=()=>new Channel(node,code,{});
    if(manual)guest.room.reconnect();else node.channels.find(channel=>channel.open&&channel.peer===code).close();
    await until(()=>guest.state.errors.some(message=>message.includes('Verifique o código')),'prazo de retomada');
    assert.equal(guest.room.connected,false);assert.equal(guest.room.isLeader,false);
    node.connect=connect;guest.room.reconnect();await until(()=>guest.room.connected,'nova tentativa');
    assert.equal(guest.room.identity.id,id);assert.equal(guest.room.code,code);assert.equal(host.state.view.players.length,2);
    guest.room.close({leave:false});host.room.close({leave:false});
  }
});


test('closed authentication does not add a ghost participant and retry authenticates normally',async t=>{
  const host=participant(),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'líder');
  Channel.closeHelloOnce=true;t.after(()=>{Channel.closeHelloOnce=false;});
  const guest=participant({code:host.room.code});clients.push(guest);
  await until(()=>!Channel.closeHelloOnce,'autenticação interrompida');
  await new Promise(resolve=>setTimeout(resolve,80));assert.equal(host.state.view.players.length,1,'canal fechado não entra na lista');
  guest.room.reconnect();await until(()=>guest.room.connected,'tentativa válida');assert.equal(host.state.view.players.length,2);
});

test('leader manual recovery confirms success even when connection remains open',async t=>{
  let restored=0;const host=participant({onRecovered:()=>restored++}),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'líder');
  const guest=participant({code:host.room.code});clients.push(guest);await until(()=>guest.room.connected,'convidado');
  const anchor=FakePeer.peers.get(host.room.code),channel=anchor.channels.find(c=>c.open),send=channel.send;
  channel.send=()=>{throw Error('falha simulada');};host.room.send({type:'configure',config:{rounds:3}});
  await until(()=>host.state.errors.some(text=>text.includes('sincronizar')),'erro transitório');assert(host.room.connected);
  channel.send=send;host.room.reconnect();await until(()=>restored>0,'recuperação confirmada');assert(guest.room.connected);
});
