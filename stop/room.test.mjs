import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {connectStop, readStopSession} from './room.mjs';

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
  const room=connectStop({Peer:FakePeer,name:'Jogador',...options,storage,onState:view=>state.view=view,
    onSession:session=>state.session=session,onError:error=>state.errors.push(error),onStatus:text=>state.statuses.push(text),onLeadership:value=>state.leader=value,
    onConnection:value=>state.connections.push({value,phase:state.view?.phase,matchId:state.view?.matchId})});
  return {room,state,storage};
}
const context = view => ({round:view.round,roundId:view.roundId,matchId:view.matchId});
async function beginDrawing(host,clients,setClock) {
  await until(()=>clients.every(client=>client.state.view?.phase==='drawing'),'drawing synchronized');
  const view=host.state.view;setClock(view.draw.endsAt+1);
  assert(host.room.send({type:'begin',...context(view),drawId:view.draw.id}));
  await until(()=>clients.every(client=>client.state.view?.phase==='writing'),'writing after draw');
}
function cleanup(t,clients){t.after(()=>{for(const client of clients)client.room.close({leave:false});for(const peer of [...FakePeer.peers.values()])peer.destroy();});}

test('group lobby, leader-only manual start, private snapshots, bound commands and outing dedup',async t=>{
  let clock=100000;
  const host=participant({name:'Ana',now:()=>clock});const clients=[host];cleanup(t,clients);
  await until(()=>host.room.connected,'host ready');
  const guests=['Beto','Caio','Dani'].map(name=>participant({name,code:host.room.code,now:()=>clock}));clients.push(...guests);
  await until(()=>clients.every(client=>client.state.view?.players.length===4),'roster of four');
  assert(clients.every(client=>client.state.view.phase==='lobby'),'does not start automatically');
  assert.equal(guests[0].room.send({type:'start',actorId:host.room.identity.id}),true);
  await new Promise(resolve=>setTimeout(resolve,80));assert.equal(host.state.view.phase,'lobby');
  assert(host.room.send({type:'configure',config:{rounds:2,roundMs:120000,stopLockMs:30000,reviewMs:60000}}));
  assert.equal(Object.hasOwn(host.state.view.config,'reviewMs'),false);
  assert(host.room.send({type:'start'}));
  await beginDrawing(host,clients,value=>clock=value);
  await until(()=>clients.every(client=>client.state.view?.phase==='writing'),'writing');
  const guest=guests[0], view=guest.state.view, category=view.categories[0].id;
  const answer=view.letter+' segredo privado';
  assert(guest.room.send({type:'draft',...context(view),revision:1,answers:{[category]:answer},salt:crypto.randomUUID()}));
  await until(()=>guest.state.view.ownRevision===1,'draft ack');
  assert.equal(host.state.view.answers.length,0);
  assert(!JSON.stringify(guests[1].state.view).includes(answer));
  assert(!JSON.stringify(guests[1].state.session.recovery).includes(answer));
  const packets=[...FakePeer.peers.values()].flatMap(peer=>peer.sent).filter(entry=>entry.to===guests[1].room.peerId);
  assert(!JSON.stringify(packets).includes(answer),'other recipient wire payload does not contain draft');
  assert.equal(guest.room.send({type:'set-score',score:99999}),false);
  assert(guest.room.send({type:'stop',...context(view)}));
  await new Promise(resolve=>setTimeout(resolve,80));assert.equal(host.state.view.phase,'writing','early STOP rejected');
  clock+=31000;
  const outing={type:'outing',...context(view),eventId:crypto.randomUUID(),at:clock};
  guest.room.send(outing);guest.room.send(outing);
  await until(()=>guest.state.view.ownOutingIds.length===1,'one outing');
  assert.equal(guest.state.view.players.find(player=>player.id===guest.room.identity.id).roundPenalty,2);
  assert(guest.room.send({type:'stop',...context(view)}));
  await until(()=>clients.every(client=>client.state.view?.phase==='review'),'STOP synchronizes');
  assert(host.state.view.answers.some(row=>row.playerId===guest.room.identity.id && row.text===answer));
  const stranger=participant({name:'Intruso',code:host.room.code,now:()=>clock});clients.push(stranger);
  await until(()=>stranger.state.errors.some(error=>error.includes('já começou')),'stranger denied');
  assert.equal(host.state.view.players.length,4);
  const node=FakePeer.peers.get(guest.room.peerId);
  const commandLogs=node.sent.filter(entry=>entry.packet.type==='command');
  const stopPacket=commandLogs.at(-1).packet;
  const channel=node.channels.find(item=>item.peer===host.room.code && item.open);
  channel.send(stopPacket);
  await new Promise(resolve=>setTimeout(resolve,60));
  assert.equal(host.state.view.phase,'review','duplicate command does not change phase');
});

test('abrupt leader loss after deadline elects one anchor and recovers only committed drafts and salts',async t=>{
  let clock=200000;
  const host=participant({name:'Líder',now:()=>clock});const clients=[host];cleanup(t,clients);
  await until(()=>host.room.connected,'host ready');
  const next=participant({name:'Sucessor',code:host.room.code,now:()=>clock});clients.push(next);
  await until(()=>next.room.connected,'successor ready');
  const other=participant({name:'Outro',code:host.room.code,now:()=>clock});clients.push(other);
  await until(()=>clients.every(client=>client.state.view?.players.length===3),'three ready');
  host.room.send({type:'configure',config:{rounds:1,roundMs:4000,stopLockMs:1000,reviewMs:12000}});
  host.room.send({type:'start'});
  await beginDrawing(host,clients,value=>clock=value);
  await until(()=>next.state.view?.phase==='writing' && other.state.view?.phase==='writing','writing');
  const round=other.state.view, category=round.categories[0].id,salt=crypto.randomUUID();
  const answer=round.letter+' resposta confirmada';
  other.room.send({type:'draft',...context(round),revision:1,answers:{[category]:answer},salt});
  await until(()=>other.state.view.ownRevision===1 && next.state.session.recovery.commitments[other.room.identity.id]?.revision===1,'commitment broadcast');
  assert.equal(other.state.view.ownSalt,salt);
  host.room.close({leave:false});
  clock=round.deadline+100;
  await until(()=>next.room.isLeader && other.room.connected && other.state.view?.phase==='review','one successor and review',11000);
  await until(()=>other.state.view.answers.some(row=>row.playerId===other.room.identity.id && row.text===answer),'committed draft restored after cutoff');
  assert.equal(other.state.view.deadline,round.deadline);
  assert.equal(other.state.view.reviewDeadline,0);
  assert.equal(other.state.view.ownRevision,1);
  assert.equal(other.state.view.ownSalt,salt);
  assert.equal(other.state.view.players.find(player=>player.id===other.room.identity.id).roundPenalty,0,'internet loss is not an outing');
  const anchors=[...FakePeer.peers.values()].filter(peer=>peer.id===host.room.code && peer.open);
  assert.equal(anchors.length,1);
  assert.equal(next.state.view.leaderId,next.room.identity.id);
  other.room.send({type:'draft',...context(round),revision:2,answers:{[category]:round.letter+' alterada'},salt});
  await new Promise(resolve=>setTimeout(resolve,80));
  assert(other.state.view.answers.some(row=>row.playerId===other.room.identity.id && row.text===answer),'cannot change after cutoff');
  clock+=86400000;
  other.room.send({type:'finish-review',...context(other.state.view)});
  await until(()=>other.state.errors.some(error=>error.includes('líder')),'nonleader cannot finish review');
  assert.equal(next.state.view.phase,'review','review stays open past the former deadline after migration');
  assert.equal(next.room.send({type:'finish-review',...context(next.state.view),roundId:'old-round'}),false);
  assert.equal(next.room.send({type:'finish-review',...context(next.state.view)}),true);
  await until(()=>other.state.view.phase==='finished','leader manually completes migrated review');
  const ranking=structuredClone(other.state.view.ranking);
  assert.equal(next.room.send({type:'finish-review',...context(next.state.view)}),false);
  assert.deepEqual(next.state.view.ranking,ranking,'duplicate finish cannot add points again');
  const saved=readStopSession(other.room.code,other.storage),id=other.room.identity.id;
  other.room.close({leave:false});
  const returned=participant({name:'Outro',code:next.room.code,saved,storage:other.storage,now:()=>clock});clients.push(returned);
  await until(()=>returned.room.connected && returned.state.view.phase==='finished','results restored after manual review');
  assert.equal(returned.room.identity.id,id);assert.deepEqual(returned.state.view.ranking,ranking);
});

test('explicit lobby leave/rejoin keeps identity and no ghost; wrong secret cannot impersonate existing member',async t=>{
  const host=participant({name:'Ana'});const clients=[host];cleanup(t,clients);
  await until(()=>host.room.connected,'host ready');
  const guest=participant({name:'Beto',code:host.room.code});clients.push(guest);
  await until(()=>guest.room.connected && host.state.view.players.length===2,'guest ready');
  const identity=guest.room.identity,code=host.room.code;
  guest.room.leave();
  await until(()=>host.state.view.players.length===1,'guest left');
  const rejoined=participant({name:'Beto',code,identity});clients.push(rejoined);
  await until(()=>rejoined.room.connected && host.state.view.players.length===2,'same identity rejoined');
  assert.equal(rejoined.room.identity.id,identity.id);
  rejoined.room.close({leave:false});
  const forged={...identity,key:'a'.repeat(64)};
  const attacker=participant({name:'Falso',code,identity:forged});clients.push(attacker);
  await new Promise(resolve=>setTimeout(resolve,180));
  assert.equal(attacker.room.connected,false);
  assert.equal(host.state.view.players.filter(player=>player.id===identity.id).length,1);
  const recovered=readStopSession(code,host.storage);
  assert.equal(recovered.code,code);
  assert(recovered.privateCheckpoint);
});

test('returning former leader and a second migration never roll back a later round',async t=>{
  let clock=700000;
  const first=participant({name:'Primeiro líder',now:()=>clock});const clients=[first];cleanup(t,clients);
  await until(()=>first.room.connected,'first ready');
  const second=participant({name:'Segundo líder',code:first.room.code,now:()=>clock});clients.push(second);
  await until(()=>second.room.connected && first.state.view.players.length===2,'second ready');
  first.room.send({type:'configure',config:{rounds:2,roundMs:10000,stopLockMs:0,reviewMs:1000}});
  first.room.send({type:'start'});
  await beginDrawing(first,clients,value=>clock=value);
  await until(()=>second.state.view?.phase==='writing','round one');
  const code=first.room.code;
  first.room.close({leave:false});
  const oldSession=readStopSession(code,first.storage);
  await until(()=>second.room.isLeader,'second takes leadership',11000);
  second.room.send({type:'stop',...context(second.state.view)});
  await until(()=>second.state.view.phase==='review','review one');
  clock+=1100;second.room.send({type:'finish-review',...context(second.state.view)});
  await until(()=>second.state.view.phase==='results','results one');
  second.room.send({type:'next'});
  await until(()=>second.state.view.round===2 && second.state.view.phase==='drawing','draw round two');
  const returning=participant({name:'Primeiro líder',roomCode:code,saved:oldSession,storage:first.storage,now:()=>clock});clients.push(returning);
  await until(()=>returning.room.connected && returning.state.view?.round===2,'first returns to current round');
  await beginDrawing(second,[second,returning],value=>clock=value);
  const roundId=returning.state.view.roundId;
  second.room.close({leave:false});
  await until(()=>returning.room.isLeader,'first reclaims latest authority',11000);
  assert.equal(returning.state.view.round,2);
  assert.equal(returning.state.view.roundId,roundId);
  assert.equal(returning.state.view.usedLetters.length,2);
});

test('leaving an active round preserves the existing identity and confirmed answers for return',async t=>{
  let clock=1200000;
  const host=participant({name:'Ana',now:()=>clock});const clients=[host];cleanup(t,clients);
  await until(()=>host.room.connected,'host ready');
  const guest=participant({name:'Beto',code:host.room.code,now:()=>clock});clients.push(guest);
  await until(()=>guest.room.connected && host.state.view.players.length===2,'guest ready');
  host.room.send({type:'start'});await beginDrawing(host,clients,value=>clock=value);
  const view=guest.state.view,cat=view.categories[0].id,answer=view.letter+' animal';
  guest.room.send({type:'draft',...context(view),revision:1,salt:crypto.randomUUID(),answers:{[cat]:answer}});
  await until(()=>guest.state.view.ownRevision===1,'answer confirmed');
  const id=guest.room.identity.id,code=guest.room.code;guest.room.leave();
  await until(()=>!host.state.view.players.find(p=>p.id===id).online,'guest left current round');
  const saved=readStopSession(code,guest.storage);assert(saved);assert.equal(saved.identity.id,id);
  const returned=participant({name:'Beto',roomCode:code,saved,storage:guest.storage,now:()=>clock});clients.push(returned);
  await until(()=>returned.room.connected && returned.state.view?.ownAnswers[cat]===answer,'answers and identity restored');
  assert.equal(returned.room.identity.id,id);assert.equal(returned.state.view.roundId,view.roundId);
});

test('rematch immediately followed by leader leave publishes the new lobby before releasing the anchor',async t=>{
  let clock=2000000;
  const host=participant({name:'Ana',now:()=>clock}),clients=[host];cleanup(t,clients);
  await until(()=>host.room.connected,'host ready');
  const guest=participant({name:'Beto',code:host.room.code,now:()=>clock});clients.push(guest);
  await until(()=>guest.room.connected && host.state.view.players.length===2,'guest ready');
  host.room.send({type:'configure',config:{rounds:1,roundMs:1000,stopLockMs:0,reviewMs:1000}});
  host.room.send({type:'start'});await beginDrawing(host,clients,value=>clock=value);
  host.room.send({type:'stop',...context(host.state.view)});
  await until(()=>guest.state.view.phase==='review','review');clock+=1100;
  host.room.send({type:'finish-review',...context(host.state.view)});await until(()=>host.state.view.phase==='finished','final result');
  await until(()=>guest.state.view.phase==='finished','final ranking');
  const oldMatch=guest.state.view.matchId,code=host.room.code;
  const oldSession=readStopSession(code,host.storage);
  assert(host.room.send({type:'rematch'}));
  const newMatch=host.state.view.matchId;
  assert.notEqual(newMatch,oldMatch);
  host.room.leave();
  try{await until(()=>guest.room.isLeader && guest.state.view.phase==='lobby','successor in new rematch lobby',11000);}
  catch(error){throw Error(error.message+' '+JSON.stringify({connected:guest.room.connected,leader:guest.room.isLeader,phase:guest.state.view?.phase,statuses:guest.state.statuses,errors:guest.state.errors,peers:[...FakePeer.peers.keys()]}));}
  assert.equal(guest.state.view.matchId,newMatch,'must not restore the previous finished match');
  assert.equal(guest.state.view.round,0);
  const returned=participant({name:'Ana',code,saved:oldSession,storage:host.storage,now:()=>clock});clients.push(returned);
  await until(()=>returned.room.connected && returned.state.view.matchId===newMatch,'returning stale leader joins the rematch');
  assert.equal(returned.state.view.phase,'lobby');
  assert(returned.state.view.players.every(player=>player.score===0));
  assert.equal(returned.state.session.acceptedDraft,null);
  assert(returned.state.connections.filter(event=>event.value).every(event=>event.phase && event.matchId===newMatch),'connected callback follows fresh authoritative view');
});

test('anchor error and silent open channel recover the finished table without a fake outing',async t=>{
  let clock=3000000,activity=0;
  const host=participant({name:'Ana',now:()=>clock,activityNow:()=>activity}),clients=[host];cleanup(t,clients);
  await until(()=>host.room.connected,'host ready');
  const guest=participant({name:'Beto',code:host.room.code,now:()=>clock,activityNow:()=>activity});clients.push(guest);
  await until(()=>guest.room.connected && host.state.view.players.length===2,'guest ready');
  host.room.send({type:'configure',config:{rounds:1,roundMs:1000,stopLockMs:0,reviewMs:1000}});
  host.room.send({type:'start'});await beginDrawing(host,clients,value=>clock=value);
  host.room.send({type:'stop',...context(host.state.view)});await until(()=>guest.state.view.phase==='review','review');
  clock+=1100;host.room.send({type:'finish-review',...context(host.state.view)});await until(()=>host.state.view.phase==='finished','final result');
  await until(()=>guest.state.view.phase==='finished','finished');
  const matchId=host.state.view.matchId,code=host.room.code;
  FakePeer.peers.get(code).emit('error',{type:'network'});
  await until(()=>clients.every(client=>client.room.connected) && clients.filter(client=>client.room.isLeader).length===1,'anchor reclaims or transfers',11000);
  assert(clients.every(client=>client.state.view.phase==='finished' && client.state.view.matchId===matchId));
  const client=clients.find(item=>!item.room.isLeader),id=client.room.identity.id;
  const channel=FakePeer.peers.get(code).channels.find(item=>item.open && item.peer===client.room.peerId);
  assert(channel);channel.silent=true;activity+=16000;
  await until(()=>client.state.statuses.some(status=>status.includes('parou de responder')),'watchdog detects missing heartbeat',3000);
  await until(()=>client.room.connected && client.state.view.phase==='finished','reconnect after stale channel',8000);
  assert.equal(client.room.identity.id,id);
  assert.equal(client.state.view.matchId,matchId);
  assert(client.state.view.players.every(player=>player.penalties===0),'network events do not count as departures');
});


test('invited player retries signalling before first open and keeps the same room and identity',async t=>{
  const host=participant(),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'host');
  let attempts=0;
  class InitiallyFailingPeer extends FakePeer{constructor(id){super(id);if(++attempts===1){this.destroyed=true;queueMicrotask(()=>this.emit('error',{type:'network'}));}}}
  const guest=participant({Peer:InitiallyFailingPeer,code:host.room.code});clients.push(guest);
  await until(()=>guest.room.connected,'automatic initial retry');
  assert.equal(guest.room.code,host.room.code);assert.equal(guest.room.isLeader,false);assert.equal(host.state.view.players.length,2);
});

test('manual reconnect can recover a destroyed player peer before its first open',async t=>{
  const host=participant(),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'host');
  let attempts=0;
  class InitiallyStuckPeer extends FakePeer{constructor(id){super(id);if(++attempts===1)this.destroyed=true;}}
  const guest=participant({Peer:InitiallyStuckPeer,code:host.room.code});clients.push(guest);
  await until(()=>guest.room.peerId,'first peer created');const id=guest.room.identity.id;
  guest.room.reconnect();await until(()=>guest.room.connected,'manual initial retry');
  assert.equal(guest.room.identity.id,id);assert.equal(guest.room.code,host.room.code);assert.equal(guest.room.isLeader,false);
});


test('complete two-round match: shared reroll, drafts, voting, penalty, reconnect, final ranking and rematch',async t=>{
  let clock=5000000;const host=participant({name:'Ana',now:()=>clock}),clients=[host];cleanup(t,clients);
  await until(()=>host.room.connected,'host ready');
  clients.push(participant({name:'Beto',code:host.room.code,now:()=>clock}),participant({name:'Caio',code:host.room.code,now:()=>clock}));
  await until(()=>clients.every(c=>c.state.view?.players.length===3),'three players');
  host.room.send({type:'configure',config:{rounds:2,roundMs:120000,stopLockMs:0}});
  host.room.send({type:'start'});
  await until(()=>clients.every(c=>c.state.view?.phase==='drawing'),'first roulette');
  let draw=host.state.view.draw;clock=draw.endsAt+1;
  assert(host.room.send({type:'spin',...context(host.state.view),drawId:draw.id}));
  await until(()=>clients.every(c=>c.state.view?.draw?.id!==draw.id),'shared reroll');
  const letters=[];
  for(let round=1;round<=2;round++){
    await beginDrawing(host,clients,value=>clock=value);const v=host.state.view;letters.push(v.letter);
    const cat=v.categories[0].id;
    for(let i=0;i<clients.length;i++){
      const answer=v.letter+(round===1?(i<2?' repetida':' contestada'):' exclusiva '+i);
      clients[i].room.send({type:'draft',...context(v),revision:1,salt:crypto.randomUUID(),answers:{[cat]:answer}});
    }
    await until(()=>clients.every(c=>c.state.view?.ownRevision===1),'draft acknowledgements');
    if(round===1){clock+=10;clients[1].room.send({type:'outing',...context(v),eventId:'test-departure',at:clock});await until(()=>host.state.view.players.find(player=>player.id===clients[1].room.identity.id)?.roundPenalty===2,'penalty');}
    clock+=10;host.room.send({type:'stop',...context(v)});
    await until(()=>clients.every(c=>c.state.view?.phase==='review'),'review');
    if(round===1){
      const target=clients[2].room.identity.id;
      host.room.send({type:'dispute',...context(v),playerId:target,categoryId:cat});
      await until(()=>host.state.view.answers.some(a=>a.playerId===target && a.categoryId===cat && a.disputed),'dispute');
      for(const c of clients.slice(0,2))c.room.send({type:'vote',...context(v),playerId:target,categoryId:cat,valid:false});
      await until(()=>host.state.view.answers.some(a=>a.playerId===target && a.categoryId===cat && a.votes.invalid===2),'votes');
    }
    clock+=86400000;await new Promise(resolve=>setTimeout(resolve,280));assert.equal(host.state.view.phase,'review','no review timeout');
    host.room.send({type:'finish-review',...context(v)});
    await until(()=>clients.every(c=>c.state.view?.phase===(round===1?'results':'finished')),'scored');
    assert.deepEqual(clients.map(client=>host.state.view.players.find(player=>player.id===client.room.identity.id)?.score),round===1?[5,3,0]:[15,13,10]);
    if(round===1){clients[1].room.reconnect();await until(()=>clients[1].room.connected && clients[1].state.view?.phase==='results','reconnect results');}
    host.room.send({type:'next'});
    await until(()=>clients.every(c=>c.state.view?.phase===(round===1?'drawing':'finished')),'advance');
  }
  assert.notEqual(letters[0],letters[1]);
  assert.deepEqual(host.state.view.ranking.map(p=>p.score),[15,13,10]);
  const match=host.state.view.matchId;host.room.send({type:'rematch'});
  await until(()=>clients.every(c=>c.state.view?.phase==='lobby' && c.state.view.matchId!==match),'same room rematch');
  assert(clients.every(c=>c.state.view.players.length===3 && c.state.view.players.every(p=>p.score===0)));
});


test('already-open incoming channel authenticates once even when open is emitted again',async t=>{
  FakePeer.earlyOpen=true;t.after(()=>{FakePeer.earlyOpen=false;});
  const host=participant(),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'host');
  const guest=participant({code:host.room.code});clients.push(guest);
  await until(()=>guest.room.connected && host.state.view.players.length===2,'authenticated guest');
  const anchor=FakePeer.peers.get(host.room.code);
  assert.equal(anchor.sent.filter(item=>item.packet.payload?.kind==='challenge').length,1);
});

test('missing room has a bounded timeout and explicit error; manual retry remains available',async t=>{
  const guest=participant({code:'stop-0000000',joinTimeoutMs:180}),clients=[guest];cleanup(t,clients);
  await until(()=>guest.state.errors.some(message=>message.includes('Verifique o código')),'visible timeout');
  assert.equal(guest.room.connected,false);assert.equal(guest.room.isLeader,false);
  guest.room.reconnect();await until(()=>guest.state.errors.filter(message=>message.includes('Verifique o código')).length===2,'second attempt timeout');
});


test('return from invitation preserves the healthy leader and connected participants',async t=>{
  const host=participant(),clients=[host];cleanup(t,clients);await until(()=>host.room.connected,'host');
  const guest=participant({code:host.room.code});clients.push(guest);await until(()=>guest.room.connected,'guest');
  const match=host.state.view.matchId,peerId=guest.room.peerId;
  FakePeer.peers.get(host.room.code).emit('open',host.room.code);
  host.room.resume();guest.room.resume();
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(host.state.view.matchId,match);assert(host.state.view.players.every(p=>p.online));
  assert.equal(guest.room.peerId,peerId);assert(guest.room.connected);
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
