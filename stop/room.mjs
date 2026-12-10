import {PEER_CONFIG} from '../blackjack/peer-config.mjs';
import {createStop, restoreStop} from './game.mjs';

const PROTOCOL = 'prisma-stop-1';
const SESSION = 'prisma_stop_session_';
const VALID_ROOM = /^stop-[a-z0-9]{7}$/;
const UUID = /^[a-f0-9-]{36}$/;
const COMMANDS = new Set(['ready','remove','configure','start','spin','begin','draft','stop','outing','dispute','vote','finish-review','next','rematch']);
const copy = value => structuredClone(value);
const nameOf = value => String(value || '').trim().slice(0,20) || 'Jogador';
const noop = () => {};
const encode = value => new TextEncoder().encode(JSON.stringify(value));
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('');
const bytes = value => Uint8Array.from(value.match(/../g) || [], part => Number.parseInt(part,16));
const pubFingerprint = key => key && [key.kty,key.crv,key.x,key.y].join(':');

async function digest(value) { return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))); }
async function newIdentity() {
  const keys = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  return {id:crypto.randomUUID(),key:hex(crypto.getRandomValues(new Uint8Array(32))),
    privateKey:await crypto.subtle.exportKey('jwk',keys.privateKey),publicKey:await crypto.subtle.exportKey('jwk',keys.publicKey)};
}
async function signer(identity) {
  const key = await crypto.subtle.importKey('jwk',identity.privateKey,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  return async payload => ({payload,signature:hex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encode(payload)))});
}
async function verify(envelope,key) {
  if (!envelope?.payload || typeof envelope.signature !== 'string' || !/^[a-f0-9]{128}$/.test(envelope.signature)) return false;
  try {
    const imported = await crypto.subtle.importKey('jwk',key,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    return await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},imported,bytes(envelope.signature),encode(envelope.payload));
  } catch { return false; }
}
function storageOrNull() { try { return globalThis.sessionStorage || null; } catch { return null; } }
export function readStopSession(code = '',storage = storageOrNull()) {
  if (!storage) return null;
  try {
    const selected = code || storage.getItem(SESSION+'last');
    if (!VALID_ROOM.test(selected || '')) return null;
    const saved = JSON.parse(storage.getItem(SESSION+selected) || 'null');
    return saved?.code === selected && UUID.test(saved.identity?.id || '') && typeof saved.identity?.key === 'string' ? saved : null;
  } catch { return null; }
}
export function clearStopSession(code,storage = storageOrNull()) {
  if (!storage || !VALID_ROOM.test(code || '')) return;
  try { storage.removeItem(SESSION+code); if (storage.getItem(SESSION+'last') === code) storage.removeItem(SESSION+'last'); } catch {}
}

/**
 * Star topology, one signalling anchor per room, no application participant cap.
 * Existing members authenticate with a secret and ECDSA proof; the leader alone
 * applies engine commands. A recovered authority claims the SAME PeerJS anchor.
 * The engine's public recovery checkpoint never contains opponents' writing drafts.
 */
export function connectStop(options = {}) {
  const {Peer = globalThis.Peer, onState = noop, onStatus = noop, onError = noop,
    onRoom = noop, onIdentity = noop, onSession = noop, onLeadership = noop,
    onConnection = noop, onRecovered = noop, storage = storageOrNull()} = options;
  const localClock = options.now || Date.now;
  const activityClock = options.activityNow || Date.now;
  let clockOffset = Number.isFinite((options.saved || options.session)?.clockOffset) ? (options.saved || options.session).clockOffset : 0;
  const now = () => localClock()+clockOffset;
  const saved = options.saved || options.session || null;
  let room = options.roomCode || options.code || saved?.code || '';
  const creating = options.create === true || !room;
  if (creating && !room) room = 'stop-'+crypto.randomUUID().replaceAll('-','').slice(0,7);
  let identity = options.identity || saved?.identity || null;
  let localName = nameOf(options.name || saved?.name);
  let nodePeer, anchor, anchorOpen = false, server, engine, sign;
  let closed = false, leaving = false, connected = false, authority = false, booted = false;
  let leaderId = saved?.leaderId || null, term = saved?.term || 0, serverSeq = saved?.serverSeq || 0;
  let sequence = saved?.sequence || 0, lastView = saved?.view || null;
  let recovery = saved?.recovery || null, ownDraft = saved?.ownDraft || null, acceptedDraft = saved?.acceptedDraft || null;
  let privateRecovery = saved?.privateCheckpoint || null;
  let joinTimer=null,joinFailed=false;
  const handshakes=new WeakSet();
  let signalRetry=null,signalTimeout=null,signalAttempts=0;
  let recoveryPending=false;
  let lastError = '', pendingSnapshot = false, urgentQueued = false, generation = 0;
  let roster = new Map((saved?.roster || []).filter(entry => UUID.test(entry.id || '')).map(entry => [entry.id,entry]));
  const channels = new Map(), lastSent = new Map(), timers = new Set();
  const publishWaiters = new Set();
  const appliedAcks = new Map(), ackWaiters = new Set();
  let tickTimer, heartbeatTimer, retryTimer, electionTimer, publishTimer, watchdogTimer;
  let lastServerActivity = activityClock();
  const delay = (fn,ms) => { const id = setTimeout(() => {timers.delete(id);fn();},ms); timers.add(id); return id; };
  const cancel = timer => { if (timer) {clearTimeout(timer);timers.delete(timer);} };
  const status = text => { if (!closed) onStatus(text); };
  const error = text => { if (!closed && lastError !== text) {lastError=text;recoveryPending=true;onError(text);} };
  const setConnected = value => { if (connected !== value) {connected=value;onConnection(value);} };
  const recovered=()=>{if(lastError || recoveryPending){lastError='';recoveryPending=false;onRecovered();}};
  const rosterList = () => [...roster.values()].sort((a,b) => a.order-b.order || a.id.localeCompare(b.id));
  const phase = () => authority && engine ? engine.view(identity.id,now()).phase : lastView?.phase || recovery?.phase || 'lobby';
  function persist() {
    if (!identity || !VALID_ROOM.test(room)) return;
    const record = {code:room,name:localName,identity,leaderId,term,serverSeq,sequence,
      roster:rosterList(),view:lastView,recovery,ownDraft,acceptedDraft,clockOffset};
    if (authority && engine) privateRecovery=engine.checkpoint();
    if (privateRecovery) record.privateCheckpoint=privateRecovery;
    try {
      storage?.setItem(SESSION+room,JSON.stringify(record)); storage?.setItem(SESSION+'last',room);
    } catch { error('O navegador não conseguiu salvar a retomada desta sala. Mantenha a página aberta.'); }
    onSession(copy(record));
  }
  function publicNetwork() {
    return rosterList().map(({id,name,peerId,publicKey,authHash,order,lastSeq,online}) =>
      ({id,name,peerId,publicKey,authHash,order,lastSeq,online}));
  }
  function waitForAppliedState(seq) {
    const complete=()=>[...channels.entries()].every(([id,channel])=>!channel.open || (appliedAcks.get(id) || 0)>=seq);
    if(complete())return Promise.resolve();
    return new Promise(resolve=>{
      const done=()=>{cancel(timer);ackWaiters.delete(check);resolve();};
      const check=()=>{if(complete())done();};
      const timer=delay(done,1200);ackWaiters.add(check);check();
    });
  }
  function ownFromView(view) {
    const belongs = draft => draft?.matchId===view.matchId && draft?.roundId===view.roundId;
    if (ownDraft && !belongs(ownDraft)) ownDraft=null;
    if (acceptedDraft && !belongs(acceptedDraft)) acceptedDraft=null;
    // The personalized view is authoritative. Preserve an unacknowledged local
    // draft separately; it may be recovered only when its hash matches checkpoint.
    if (view?.phase === 'writing' && !view.ownRecoveryPending && (view.ownRevision===0 || view.ownSalt) && view.ownAnswers && Number.isSafeInteger(view.ownRevision)) {
      acceptedDraft = {round:view.round,matchId:view.matchId,roundId:view.roundId,revision:view.ownRevision,answers:copy(view.ownAnswers),salt:view.ownSalt};
    }
  }
  function useView(view) { lastView=copy(view);ownFromView(view);if(!leaving)onState(copy(view)); }
  async function signedSend(connection,payload) {
    if (closed || !connection?.open || !sign) return false;
    const envelope = await sign({...payload,room,authority:identity.id,term});
    if (closed || !connection.open) return false;
    connection.send({type:'signed',...envelope}); return true;
  }
  function schedulePublish(immediate = false) {
    if (closed || !authority || !engine) return;
    if (immediate) {cancel(publishTimer);publishTimer=null;void publish();}
    else if (!publishTimer) publishTimer=delay(() => {publishTimer=null;void publish();},160);
  }
  async function publish() {
    if (closed || !authority || !engine) return;
    if (pendingSnapshot) {urgentQueued=true;return;}
    pendingSnapshot=true;
    const activeGeneration=generation;
    try {
      engine.tick(now());
      const seq=++serverSeq;
      recovery=engine.recoveryCheckpoint();
      const views=new Map([...channels.keys()].map(id=>[id,engine.view(id,now())]));
      const ownView=engine.view(identity.id,now());
      useView(ownView);
      persist();
      const network=publicNetwork(), checkpoint=copy(recovery);
      await Promise.all([...channels.entries()].map(async ([id,channel]) => {
        if (activeGeneration !== generation || !channel.open) return;
        const view=views.get(id), before=lastSent.get(id);
        let delivered=false;
        const networkVersion=JSON.stringify(network.map(member=>[member.id,member.online]));
        const sameRound=before && view.phase==='writing' && before.phase===view.phase && before.roundId===view.roundId;
        if (sameRound) {
          const viewPatch={version:view.version,players:view.players,events:view.events,now:view.now};
          if (before.ownRevision!==view.ownRevision || before.ownRecoveryPending!==view.ownRecoveryPending || before.ownSalt!==view.ownSalt) Object.assign(viewPatch,{ownAnswers:view.ownAnswers,ownRevision:view.ownRevision,ownSalt:view.ownSalt});
          viewPatch.ownRecoveryPending=view.ownRecoveryPending;
          viewPatch.ownOutingIds=view.ownOutingIds;
          const recoveryPatch={version:checkpoint.version,players:checkpoint.players,commitments:checkpoint.commitments,
            drafts:checkpoint.drafts,outings:checkpoint.outings,events:checkpoint.events};
          delivered=await signedSend(channel,{kind:'patch',seq,leaderId:identity.id,viewPatch,recoveryPatch,
            ...(before.networkVersion!==networkVersion ? {roster:network} : {}),sequences:Object.fromEntries(network.map(member=>[member.id,member.lastSeq])),ack:roster.get(id)?.lastSeq || 0});
        } else delivered=await signedSend(channel,{kind:'state',seq,leaderId:identity.id,roster:network,
          recovery:checkpoint,view,ack:roster.get(id)?.lastSeq || 0});
        if(delivered && activeGeneration===generation && channels.get(id)===channel && channel.open)lastSent.set(id,{phase:view.phase,roundId:view.roundId,ownRevision:view.ownRevision,ownRecoveryPending:view.ownRecoveryPending,ownSalt:view.ownSalt,networkVersion});
      }));
      if(anchor?.open && !anchor.disconnected && nodePeer?.open && !nodePeer.disconnected)recovered();
    } catch { error('Não consegui sincronizar a sala. A conexão será tentada novamente.'); }
    finally {
      pendingSnapshot=false;
      if(urgentQueued){urgentQueued=false;schedulePublish(true);}
      for(const resolve of publishWaiters)resolve();publishWaiters.clear();
    }
  }
  function apply(actor,command) {
    if (!engine || !authority) return false;
    if (!roundCommandValid(command)) return false;
    const result=engine.dispatch(actor,command,now());
    if (!result?.ok) return false;
    schedulePublish(command.type !== 'draft');
    return true;
  }
  function roundCommandValid(command) {
    if (!['spin','begin','draft','stop','outing','dispute','vote','finish-review'].includes(command?.type)) return true;
    const current=engine.view(identity.id,now());
    if (['spin','begin'].includes(command.type)) return command.matchId===current.matchId && command.roundId===current.roundId && command.drawId===current.draw?.id;
    return command.matchId===current.matchId && command.roundId===current.roundId && command.round===current.round;
  }
  function normalizeCommand(command) {
    if (!command || !COMMANDS.has(command.type)) return null;
    // No score, leader, actor, roster or checkpoint supplied by a client reaches engine.
    const fields={ready:['ready'],remove:['playerId'],configure:['config'],start:[],spin:['drawId'],begin:['drawId'],draft:['round','revision','answers','salt'],stop:['round'],
      outing:['round','eventId','at'],dispute:['round','playerId','categoryId'],vote:['round','playerId','categoryId','valid'],'finish-review':['round'],next:[],rematch:[]};
    const out={type:command.type};
    for(const key of ['matchId','roundId']) if (typeof command[key]==='string')out[key]=command[key];
    for (const key of fields[command.type]) if (Object.hasOwn(command,key)) out[key]=copy(command[key]);
    if (command.type==='draft' && (!out.answers || typeof out.answers!=='object' || Array.isArray(out.answers) ||
        Object.keys(out.answers).length>60 || Object.values(out.answers).some(answer => typeof answer!=='string' || answer.length>300))) return null;
    return out;
  }
  async function challenge(connection) {
    const nonce=crypto.randomUUID();
    let bound=null, alive=true, inbox=Promise.resolve();
    const authTimer=delay(() => {if (!bound) connection.close();},12000);
    const remove=() => {
      alive=false;cancel(authTimer);if(!bound)status('');
      if (!bound || channels.get(bound)!==connection) return;
      channels.delete(bound);
      for(const check of ackWaiters)check();
      const entry=roster.get(bound); if (entry) entry.online=false;
      apply(bound,{type:'presence',online:false});
      schedulePublish(true);
    };
    connection.on('close',remove);connection.on('error',remove);
    connection.on('data',packet => {
      inbox=inbox.then(async () => {
        if (!alive || closed || !authority || !packet || typeof packet!=='object') return;
        if (!bound) {
          if (packet.type!=='hello' || packet.room!==room || packet.nonce!==nonce || !UUID.test(packet.id || '') ||
              packet.peerId!==connection.peer || typeof packet.key!=='string' || !/^[a-f0-9]{64}$/.test(packet.key) ||
              !packet.publicKey || !await verify(packet.proof,packet.publicKey)) {connection.close();return;}
          if(!alive || closed || !authority || !connection.open)return;
          const proof=packet.proof.payload;
          if (proof.kind!=='hello' || proof.room!==room || proof.id!==packet.id || proof.nonce!==nonce || proof.peerId!==packet.peerId) {connection.close();return;}
          const authHash=await digest(packet.key), existing=roster.get(packet.id);
          if(!alive || closed || !authority || !connection.open)return;
          if (existing && (existing.authHash!==authHash || pubFingerprint(existing.publicKey)!==pubFingerprint(packet.publicKey))) {connection.close();return;}
          if (phase()!=='lobby' && (!existing || !engine.view(identity.id,now()).players.some(player=>player.id===packet.id))) {
            await signedSend(connection,{kind:'rejected',message:'A partida já começou. Só quem já estava na sala pode retornar.'});delay(()=>connection.close(),120);return;
          }
          const joined=engine.dispatch(packet.id,{type:'join',name:existing?.name || nameOf(packet.name)},now());
          if (!joined?.ok) {connection.close();return;}
          if (!existing) {
            roster.set(packet.id,{id:packet.id,name:nameOf(packet.name),peerId:packet.peerId,publicKey:packet.publicKey,
              authHash,order:Math.max(-1,...rosterList().map(member=>member.order))+1,lastSeq:0,online:true});
          }
          bound=packet.id;cancel(authTimer);
          const previous=channels.get(bound);channels.set(bound,connection);lastSent.delete(bound);appliedAcks.delete(bound);previous?.close();
          const member=roster.get(bound);member.online=true;member.peerId=packet.peerId;
          engine.dispatch(bound,{type:'presence',online:true},now());status('');
          schedulePublish(true);return;
        }
        if (packet.type==='bye') {
          const member=roster.get(bound);if(member)member.online=false;
          apply(bound,{type:'leave'});connection.close();return;
        }
        if(packet.type==='state-ack' && packet.term===term && Number.isSafeInteger(packet.seq) && packet.seq<=serverSeq){
          appliedAcks.set(bound,Math.max(appliedAcks.get(bound) || 0,packet.seq));
          for(const check of ackWaiters)check();return;
        }
        if (packet.type==='recover-draft') {
          const current=engine.view(identity.id,now());
          if(packet.draft?.matchId!==current.matchId || packet.draft?.roundId!==current.roundId)return;
          const recovered=engine.recoverDraft(bound,packet.draft,now());
          if (recovered?.ok || recovered===true) schedulePublish(true);
          return;
        }
        if (packet.type!=='command' || !Number.isSafeInteger(packet.seq) || packet.seq<1) return;
        const member=roster.get(bound);
        if (!member || packet.seq<=member.lastSeq) return;
        member.lastSeq=packet.seq;
        const command=normalizeCommand(packet.command);
        if(command?.type==='draft' && roundCommandValid(command) && command.revision<=engine.view(bound,now()).ownRevision){schedulePublish();return;}
        const result=command && roundCommandValid(command) && engine.dispatch(bound,command,now());
        if (!result?.ok) await signedSend(connection,{kind:'rejected',message:result?.error || 'Essa ação não está disponível agora.',ack:packet.seq});
        schedulePublish(command?.type!=='draft');
      }).catch(() => { if (!bound) connection.close(); });
    });
    await signedSend(connection,{kind:'challenge',nonce,publicKey:identity.publicKey,leaderId:identity.id});
  }
  function accept(connection) {
    if (!authority || !anchorOpen || connection.metadata?.game!==PROTOCOL || connection.metadata?.room!==room) {connection.close();return;}
    const start=()=>{if(handshakes.has(connection) || closed || !authority)return;handshakes.add(connection);status('Um jogador está tentando entrar na sala…');void challenge(connection);};
    connection.on('open',start);
    if (connection.open)start();
  }
  function armLeader() {
    clearInterval(tickTimer);clearInterval(heartbeatTimer);
    tickTimer=setInterval(() => {if (!closed && authority && engine.tick(now())) schedulePublish(true);},250);
    heartbeatTimer=setInterval(() => schedulePublish(true),4500);
  }
  async function becomeLeader() {
    authority=true;leaderId=identity.id;term++;
    appliedAcks.clear();
    cancel(electionTimer);cancel(retryTimer);server=null;
    if (privateRecovery && (!recovery || (privateRecovery.matchId===recovery.matchId && privateRecovery.version>=recovery.version))) engine=restoreStop(privateRecovery,{now:now()});
    else if (recovery) engine=restoreStop(recovery,{now:now(),leaderId:identity.id});
    else engine=createStop({leader:{id:identity.id,name:localName},now:now()});
    for(const member of roster.values()) {
      engine.dispatch(member.id,{type:'presence',online:member.id===identity.id},now());
      member.online=member.id===identity.id;
    }
    engine.migrateLeader(identity.id,now());
    const self=roster.get(identity.id);if (self)self.online=true;
    if (ownDraft) engine.recoverDraft(identity.id,ownDraft,now());
    if (acceptedDraft) engine.recoverDraft(identity.id,acceptedDraft,now());
    engine.tick(now());armLeader();
    useView(engine.view(identity.id,now()));persist();
    cancel(joinTimer);joinTimer=null;joinFailed=false;
    setConnected(true);onLeadership(true);lastError='';status('Você é o líder da sala.');onRoom(room);
    schedulePublish(true);
  }
  function claimAnchor() {
    if (closed || anchor || authority) return;
    const peer=anchor=new Peer(room,PEER_CONFIG);
    peer.on('open',() => {if (closed || anchor!==peer)return;anchorOpen=true;if(authority && engine){schedulePublish(true);return;}void becomeLeader().catch(() => error('Não consegui restaurar a liderança desta sala.'));});
    peer.on('connection',accept);
    peer.on('disconnected',() => {if(anchor===peer && !closed)try{peer.reconnect();}catch{}});
    peer.on('error',event => {
      if (closed || anchor!==peer) return;
      if (event?.type==='unavailable-id') {
        anchor=null;anchorOpen=false;peer.destroy();
        if (creating && !recovery) {error('Esse código já está em uso. Crie uma nova sala.');return;}
        connectToLeader();scheduleElection();
      } else {
        error('Não consegui registrar a sala. Confira a conexão e tente reconectar.');
        if(authority && engine){
          recovery=engine.recoveryCheckpoint();persist();
          authority=false;setConnected(false);onLeadership(false);
          clearInterval(tickTimer);clearInterval(heartbeatTimer);
        }
        anchor=null;anchorOpen=false;peer.destroy();
        connectToLeader();retryJoin();scheduleElection();
      }
    });
  }
  function scheduleElection() {
    if (closed || joinFailed || authority || !recovery || !roster.has(identity?.id) || electionTimer) return;
    const members=rosterList().filter(member=>member.id!==leaderId && (member.online!==false || member.id===identity.id));
    let rank=members.findIndex(member=>member.id===identity.id);if(rank<0)rank=members.length;
    // The fixed signalling anchor is the authority lock. Deterministic backoff
    // orders claims; unreachable members do not permanently prevent succession.
    electionTimer=delay(() => {electionTimer=null;if (!connected) claimAnchor();},1400+Math.min(rank,12)*650);
  }
  function retryJoin() {
    if (closed || joinFailed || authority || retryTimer) return;
    retryTimer=delay(() => {retryTimer=null;connectToLeader();},1600);
  }
  async function clientEnvelope(connection,packet,session) {
    if (closed || leaving || server!==connection || packet?.type!=='signed') return;
    const body=packet.payload;
    if (!body || body.room!==room || !UUID.test(body.authority || '') || !Number.isSafeInteger(body.term) || body.term<term) return;
    if (body.kind==='challenge') {
      const known=roster.get(body.authority);
      if (known && pubFingerprint(known.publicKey)!==pubFingerprint(body.publicKey)) return;
      if (roster.size && !known) return;
      if (!await verify(packet,body.publicKey) || body.leaderId!==body.authority || !UUID.test(body.nonce || '')) return;
      if(closed || leaving || server!==connection || body.term<term)return;
      session.publicKey=body.publicKey;session.leader=body.authority;session.term=body.term;
      const proof=await sign({kind:'hello',room,id:identity.id,nonce:body.nonce,peerId:nodePeer.id});
      if (server!==connection || !connection.open) return;
      connection.send({type:'hello',room,id:identity.id,key:identity.key,publicKey:identity.publicKey,
        peerId:nodePeer.id,name:localName,nonce:body.nonce,proof});return;
    }
    if (!session.publicKey || body.authority!==session.leader || body.term!==session.term || !await verify(packet,session.publicKey)) return;
    if(closed || leaving || server!==connection || body.term<term)return;
    lastServerActivity=activityClock();
    if (body.kind==='rejected') {error(String(body.message || 'Ação recusada.'));return;}
    if (!['state','patch'].includes(body.kind) || body.leaderId!==body.authority ||
        !Number.isSafeInteger(body.seq) || body.term===term && body.seq<=serverSeq) return;
    if (body.kind==='patch') {
      if (!lastView || !recovery || !body.viewPatch || !body.recoveryPatch) return;
      body.view={...lastView,...body.viewPatch};body.recovery={...recovery,...body.recoveryPatch};
      body.roster ||= rosterList();
    }
    if (!Array.isArray(body.roster) || !body.view || !body.recovery) return;
    const nextRoster=new Map();
    for (const member of body.roster) {
      if (!UUID.test(member.id || '') || typeof member.peerId!=='string' || !/^[a-f0-9]{64}$/.test(member.authHash || '') ||
          !Number.isSafeInteger(member.order) || !member.publicKey || nextRoster.has(member.id)) return;
      const previous=roster.get(member.id);
      if (previous && (previous.authHash!==member.authHash || pubFingerprint(previous.publicKey)!==pubFingerprint(member.publicKey))) return;
      if (body.sequences && Number.isSafeInteger(body.sequences[member.id])) member.lastSeq=body.sequences[member.id];
      nextRoster.set(member.id,member);
    }
    if (!nextRoster.has(identity.id) || !nextRoster.has(body.authority)) return;
    if (nextRoster.get(identity.id).authHash!==await digest(identity.key)) return;
    if(closed || leaving || server!==connection || body.term<term || body.term===term && body.seq<=serverSeq)return;
    const reconnecting=!connected;
    const recoveryCandidates=[acceptedDraft,ownDraft].filter(Boolean).map(copy);
    roster=nextRoster;leaderId=body.authority;term=body.term;serverSeq=body.seq;
    if (!Number.isFinite(body.view.now)) return;
    clockOffset=body.view.now-localClock();
    recovery=copy(body.recovery);sequence=Math.max(sequence,body.ack || 0);
    cancel(electionTimer);electionTimer=null;cancel(retryTimer);retryTimer=null;
    if (reconnecting) {
      const sent=new Set();
      for(const draft of recoveryCandidates){const hash=JSON.stringify(draft);if(!sent.has(hash)){sent.add(hash);connection.send({type:'recover-draft',draft});}}
    }
    authority=false;onLeadership(false);
    useView(body.view);persist();
    connection.send({type:'state-ack',term:body.term,seq:body.seq});
    cancel(joinTimer);joinTimer=null;joinFailed=false;
    setConnected(true);recovered();status('Conectado à sala.');
  }
  function connectToLeader() {
    if (closed || joinFailed || authority || !nodePeer?.open || server?.open) return;
    const connection=nodePeer.connect(room,{reliable:true,serialization:'json',metadata:{game:PROTOCOL,room}});
    if (!connection) {retryJoin();scheduleElection();return;}
    const old=server;server=connection;old?.close();
    lastServerActivity=activityClock();
    const session={}, active=() => !closed && server===connection;
    let inbox=Promise.resolve();
    const timer=delay(() => {if (active() && !connected) connection.close();},10000);
    connection.on('data',packet => {inbox=inbox.then(() => clientEnvelope(connection,packet,session)).catch(()=>{});});
    const ended=() => {
      if (!active()) return;cancel(timer);server=null;setConnected(false);connection.close();
      if(!joinTimer && !joinFailed)armJoinTimeout();
      status('Reconectando à sala. Seu progresso será retomado.');retryJoin();scheduleElection();
    };
    connection.on('close',ended);connection.on('error',ended);
    status('Conectando à sala…');
  }
  function close({leave = true, forget = leave && phase()==='lobby'} = {}) {
    if (closed || leaving) return;
    if(!forget)persist();
    if (leave && identity) {
      leaving=true;
      if (authority && engine) {
        engine.dispatch(identity.id,{type:'leave'},now());
        const own=roster.get(identity.id);if(own)own.online=false;
        // A publication already signing packets must drain before the final
        // checkpoint. Returning early here used to lose a just-created rematch.
        const forced=delay(()=>destroy(forget),2600);
        void (async()=>{
          while(pendingSnapshot && !closed)await new Promise(resolve=>publishWaiters.add(resolve));
          if(!closed)await publish();
          if(!closed)await waitForAppliedState(serverSeq);
        })().finally(()=>{cancel(forced);destroy(forget);});
        return;
      }
      if (server?.open) {server.send({type:'bye'});delay(()=>destroy(forget),120);return;}
    }
    if (!leave) persist();
    destroy(forget);
  }
  function destroy(clear = true) {
    if (closed) return;closed=true;generation++;
    for (const timer of timers)clearTimeout(timer);timers.clear();
    clearInterval(tickTimer);clearInterval(heartbeatTimer);clearInterval(watchdogTimer);
    for(const resolve of publishWaiters)resolve();publishWaiters.clear();
    for (const channel of channels.values())channel.close();channels.clear();
    server?.close();anchor?.destroy();nodePeer?.destroy();setConnected(false);
    if (clear) clearStopSession(room,storage);
    onStatus('Você saiu da sala.');
  }
  function armJoinTimeout(){
    cancel(joinTimer);joinTimer=null;joinFailed=false;
    if((creating && !recovery) || connected)return;
    joinTimer=delay(()=>{
      joinTimer=null;
      if(closed || connected)return;
      joinFailed=true;cancel(electionTimer);electionTimer=null;cancel(retryTimer);retryTimer=null;cancel(signalRetry);signalRetry=null;cancel(signalTimeout);
      const old=server;server=null;old?.close();setConnected(false);
      status('Não foi possível entrar na sala.');
      error('Não foi possível entrar na sala. Verifique o código, confirme se o anfitrião está com a sala aberta e tente de novo.');
    },options.joinTimeoutMs || 25000);
  }
  async function boot() {
    if (!VALID_ROOM.test(room) || !Peer || !crypto?.subtle) {error('Não consegui abrir a conexão segura. Recarregue o jogo em um navegador atualizado.');return;}
    if (!identity) identity=await newIdentity();
    if (!UUID.test(identity.id || '') || !/^[a-f0-9]{64}$/.test(identity.key || '')) throw new Error('Identidade inválida.');
    sign=await signer(identity);onIdentity(copy(identity));
    watchdogTimer=setInterval(()=>{
      if(!closed && !leaving && !authority && connected && server?.open && activityClock()-lastServerActivity>15000){
        status('A conexão parou de responder. Tentando retomar a sala…');server.close();
      }
    },1000);
    armJoinTimeout();await openPlayer();
  }
  function retrySignal(){
    if(closed || leaving || joinFailed || signalRetry)return;
    cancel(signalTimeout);
    if(signalAttempts>=4){error('Não consegui acessar o servidor de salas. Confira a internet e toque em Tentar reconectar.');return;}
    const wait=[900,1800,3600,6000][signalAttempts++];
    status('Tentando acessar o servidor de salas novamente…');
    signalRetry=delay(()=>{signalRetry=null;void openPlayer().catch(()=>retrySignal());},wait);
  }
  async function openPlayer(){
    cancel(signalTimeout);cancel(signalRetry);signalRetry=null;
    const old=nodePeer;nodePeer=null;old?.destroy();
    const playerPeerId='stop-player-'+identity.id+'-'+crypto.randomUUID().slice(0,8);
    if (!roster.has(identity.id) && creating) roster.set(identity.id,{id:identity.id,name:localName,
      peerId:playerPeerId,publicKey:identity.publicKey,authHash:await digest(identity.key),order:0,lastSeq:0,online:true});
    const ownMember=roster.get(identity.id);if(ownMember)ownMember.peerId=playerPeerId;
    persist();onRoom(room);
    if(closed || leaving)return;
    const peer=nodePeer=new Peer(playerPeerId,PEER_CONFIG);
    signalTimeout=delay(()=>{if(nodePeer===peer && !peer.open)retrySignal();},10000);
    peer.on('open',() => {
      if (closed || nodePeer!==peer) return;
      booted=true;signalAttempts=0;cancel(signalTimeout);cancel(signalRetry);signalRetry=null;
      if (creating && !recovery) claimAnchor();
      else {connectToLeader();scheduleElection();}
    });
    peer.on('connection',connection => {
      if(closed || nodePeer!==peer){connection.close();return;}
      if (authority && anchorOpen) accept(connection);
      else {connection.on('open',() => {connection.send({type:'redirect',room});connection.close();});}
    });
    peer.on('disconnected',() => {if (!closed && nodePeer===peer) {status('Reconectando ao servidor de salas…');if(!booted){retrySignal();return;}try{peer.reconnect();}catch{}delay(()=>{if(!closed && nodePeer===peer && (!peer.open || peer.disconnected))error('Não consegui restabelecer a conexão. Confira a internet e tente reconectar.');},4000);}});
    peer.on('error',event => {
      if (closed || nodePeer!==peer) return;
      if(!booted){retrySignal();return;}
      if (event?.type==='peer-unavailable') {retryJoin();scheduleElection();}
      else {
        status('Restabelecendo a conexão com o servidor de salas…');
        if(peer.disconnected)try{peer.reconnect();}catch{}
        delay(()=>{if(!closed && nodePeer===peer && (!peer.open || peer.disconnected))error('Não consegui restabelecer a conexão. Confira a internet e tente reconectar.');},4000);
      }
    });
  }
  const api={
    get identity(){return identity && copy(identity);},get peerId(){return nodePeer?.id || '';},get code(){return room;},get isLeader(){return authority;},get connected(){return connected;},
    send(input) {
      const command=normalizeCommand(input);if (closed || leaving || !connected || !command) return false;
      if (command.type==='draft') {ownDraft={round:command.round,matchId:command.matchId,roundId:command.roundId,revision:command.revision,answers:copy(command.answers),salt:command.salt};persist();}
      if (authority) return apply(identity.id,command);
      if (!server?.open) return false;
      server.send({type:'command',seq:++sequence,command});persist();return true;
    },
    leave(){close({leave:true});},close,
    resume(){
      if(closed || leaving || !sign)return;
      if(authority){
        if(anchor?.disconnected)try{anchor.reconnect();}catch{}
        if(nodePeer?.disconnected)try{nodePeer.reconnect();}catch{}
        if(!anchor || anchor.destroyed){api.reconnect();return;}
        schedulePublish(true);return;
      }
      if(connected && server?.open && activityClock()-lastServerActivity<15000)return;
      api.reconnect();
    },
    reconnect(){
      if(closed || leaving || !sign)return;
      lastError='';
      if(!booted || nodePeer?.destroyed){armJoinTimeout();signalAttempts=0;void openPlayer().catch(()=>retrySignal());return;}
      if(authority){
        if(anchor && !anchor.destroyed){if(anchor.disconnected)try{anchor.reconnect();}catch{}schedulePublish(true);return;}
        if(engine){recovery=engine.recoveryCheckpoint();persist();}
        authority=false;anchor=null;anchorOpen=false;setConnected(false);onLeadership(false);
        clearInterval(tickTimer);clearInterval(heartbeatTimer);
      }
      if(nodePeer?.disconnected)try{nodePeer.reconnect();}catch{}
      server?.close();server=null;setConnected(false);armJoinTimeout();connectToLeader();scheduleElection();
    }
  };
  void boot().catch(() => error('Não consegui recuperar sua identidade. Volte ao menu e crie uma nova sala.'));
  return api;
}
