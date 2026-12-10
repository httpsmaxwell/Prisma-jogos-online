import {CATEGORIES, LETTERS, ROUND_CATEGORY_COUNT} from './categories.mjs';

export const DRAW_DURATION_MS = 4000;
export const DEFAULT_CONFIG = Object.freeze({rounds:3, roundMs:120000, stopLockMs:30000, categoryMode:'random', categoryIds:[]});
export const normalizeAnswer = value => typeof value === 'string' ? value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase() : '';
const clone = value => structuredClone(value);
const idOK = id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id);
const nameOf = name => typeof name === 'string' && name.trim() ? name.trim().slice(0,24) : 'Jogador';
const uuid = () => globalThis.crypto.randomUUID();
const clean = value => typeof value === 'string' ? value.trim().slice(0,120) : '';
const sanitize = (answers, categories) => Object.fromEntries(categories.map(c => [c.id,clean(answers?.[c.id])]));

// Synchronous SHA-256 keeps authority commands atomic. Used for recovery commitments,
// not authentication; transport must bind every actor ID to its authenticated channel.
export function sha256(text) {
  const k = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const bytes = new TextEncoder().encode(text), length = Math.ceil((bytes.length+9)/64)*64;
  const data = new Uint8Array(length); data.set(bytes); data[bytes.length]=128;
  const dv = new DataView(data.buffer); dv.setUint32(length-8,Math.floor(bytes.length*8/2**32)); dv.setUint32(length-4,bytes.length*8);
  const h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const r = (x,n) => (x>>>n)|(x<<(32-n));
  for (let offset=0;offset<length;offset+=64) {
    const w = new Uint32Array(64);
    for(let i=0;i<16;i++)w[i]=dv.getUint32(offset+i*4);
    for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(r(a,7)^r(a,18)^(a>>>3))+w[i-7]+(r(b,17)^r(b,19)^(b>>>10)))>>>0;}
    let [a,b,c,d,e,f,g,z]=h;
    for(let i=0;i<64;i++){const t1=(z+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+k[i]+w[i])>>>0,t2=((r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c)^(b&c)))>>>0;z=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
    [a,b,c,d,e,f,g,z].forEach((v,i)=>{h[i]=(h[i]+v)>>>0;});
  }
  return h.map(n=>n.toString(16).padStart(8,'0')).join('');
}
export const draftDigest = (answers, categories, salt) => sha256(JSON.stringify([salt,sanitize(answers,categories)]));
const saltOK = salt => typeof salt==='string' && salt.length>=16 && salt.length<=128;

function configuration(input = {}, old = DEFAULT_CONFIG) {
  const cfg = {...old,...input};
  if (!Number.isInteger(cfg.rounds) || cfg.rounds<1 || cfg.rounds>LETTERS.length ||
      !Number.isSafeInteger(cfg.roundMs) || cfg.roundMs<1000 || cfg.roundMs>3600000 ||
      !Number.isSafeInteger(cfg.stopLockMs) || cfg.stopLockMs<0 || cfg.stopLockMs>cfg.roundMs) throw new Error('Configuração inválida.');
  const categoryMode=cfg.categoryMode ?? 'random';
  const categoryIds=cfg.categoryIds ?? [];
  const validCategoryIds=Array.isArray(categoryIds) && categoryIds.length<=ROUND_CATEGORY_COUNT &&
    categoryIds.every(id=>typeof id==='string' && CATEGORIES.some(category=>category.id===id)) &&
    new Set(categoryIds).size===categoryIds.length;
  if(!['random','custom'].includes(categoryMode) || !validCategoryIds || categoryMode==='custom' && categoryIds.length!==ROUND_CATEGORY_COUNT) throw new Error('Configuração inválida.');
  return {rounds:cfg.rounds,roundMs:cfg.roundMs,stopLockMs:cfg.stopLockMs,categoryMode,categoryIds:categoryMode==='custom'?[...categoryIds]:[]};
}

export function createStop({leader, config, now = Date.now(), random = Math.random} = {}) {
  if (!idOK(leader?.id)) throw new Error('Líder inválido.');
  const state = {schema:1,matchId:uuid(),version:0,phase:'lobby',leaderId:leader.id,config:configuration(config),players:[],round:0,roundId:null,draw:null,letter:'',categories:[],usedLetters:[],startedAt:0,deadline:0,stopUnlockAt:0,endedAt:0,reviewDeadline:0,stoppedBy:null,reason:'',drafts:{},outings:{},disputes:{},votes:{},roundResults:[],commitments:{},events:[]};
  const player = {id:leader.id,name:nameOf(leader.name),online:true,score:0,penalties:0};
  state.players.push(player);
  state.events.push({id:uuid(),type:'join',playerId:player.id,name:player.name,at:now});
  return build(state, random);
}

export function restoreStop(checkpoint, {random = Math.random} = {}) {
  if (checkpoint?.schema!==1 || !Array.isArray(checkpoint.players) || !checkpoint.players.length || !checkpoint.players.every(p=>idOK(p.id)) || !checkpoint.matchId || !['lobby','drawing','writing','review','results','finished'].includes(checkpoint.phase)) throw new Error('Estado de recuperação inválido.');
  const state = clone(checkpoint); state.config=configuration(state.config);state.reviewDeadline=0;
  if (!state.players.some(p=>p.id===state.leaderId) || new Set(state.players.map(p=>p.id)).size!==state.players.length) throw new Error('Participantes inválidos.');
  return build(state,random);
}

function build(state, random) {
  for(const p of state.players)delete p.ready;
  const getPlayer = id => state.players.find(p=>p.id===id);
  const change = () => { state.version++; };
  const event = (type,p,now) => { state.events.push({id:uuid(),type,playerId:p.id,name:p.name,at:now}); state.events=state.events.slice(-100); };
  function elect(preferred, now) {
    const player = getPlayer(preferred);
    const next = player?.online ? player : state.players.find(p=>p.online) || state.players[0];
    if (next && next.id!==state.leaderId) {state.leaderId=next.id; event('leader',next,now);return true;}
    return false;
  }
  function shuffled(values) {
    const array=values.slice();
    for(let i=array.length-1;i>0;i--){const n=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));[array[i],array[n]]=[array[n],array[i]];}
    return array;
  }
  function spin(now) {
    const letters=LETTERS.filter(l=>!state.usedLetters.includes(l));
    const choices=letters.length>1?letters.filter(l=>l!==state.draw?.letter):letters;
    state.letter=shuffled(choices)[0];
    state.draw={id:uuid(),startedAt:now,endsAt:now+DRAW_DURATION_MS,letter:state.letter,letters,attempt:(state.draw?.attempt || 0)+1};
  }
  function prepareRound(now) {
    state.round++;state.roundId=uuid();state.phase='drawing';state.draw=null;
    state.startedAt=state.deadline=state.stopUnlockAt=state.endedAt=state.reviewDeadline=0;
    state.stoppedBy=null;state.reason='';state.drafts={};state.outings={};state.disputes={};state.votes={};state.roundResults=[];state.commitments={};
    spin(now);
  }
  function startRound(now) {
    state.phase='writing';
    state.usedLetters.push(state.letter);
    const previousCategories=new Set(state.categories.map(c=>c.id));
    if(state.config.categoryMode==='custom'){
      const selected=new Set(state.config.categoryIds);
      state.categories=CATEGORIES.filter(category=>selected.has(category.id));
    }else{
      state.categories=shuffled(CATEGORIES).slice(0,ROUND_CATEGORY_COUNT);
      // Independent draws can reuse categories, but never repeat the entire previous set.
      if(previousCategories.size===ROUND_CATEGORY_COUNT && state.categories.every(c=>previousCategories.has(c.id))){
        state.categories[ROUND_CATEGORY_COUNT-1]=CATEGORIES.find(c=>!previousCategories.has(c.id));
      }
    }
    state.startedAt=now;state.deadline=now+state.config.roundMs;state.stopUnlockAt=now+state.config.stopLockMs;
    state.endedAt=0;state.reviewDeadline=0;state.stoppedBy=null;state.reason='';
    state.drafts={};state.outings={};state.disputes={};state.votes={};state.roundResults=[];state.commitments={};
    for(const p of state.players){state.drafts[p.id]={revision:0,salt:uuid(),answers:sanitize({},state.categories)};state.outings[p.id]=[];}
  }
  const basic = text => Boolean(normalizeAnswer(text)) && normalizeAnswer(text).startsWith(state.letter);
  const answerKey = (playerId,categoryId) => playerId+':'+categoryId;
  function answerRows(viewerId) {
    const rows=[];
    for(const p of state.players)for(const cat of state.categories){
      const key=answerKey(p.id,cat.id),text=state.drafts[p.id]?.answers[cat.id] || '',votes=state.votes[key] || {};
      const yes=Object.values(votes).filter(v=>v===true).length,no=Object.values(votes).filter(v=>v===false).length;
      const basicValid=basic(text),disputed=Boolean(state.disputes[key]),valid=basicValid && (!disputed || no<=yes);
      rows.push({playerId:p.id,categoryId:cat.id,text,basicValid,valid,disputed,votes:{valid:yes,invalid:no},myVote:votes[viewerId] ?? null,points:0,repeated:false});
    }
    const counts=new Map();
    for(const row of rows)if(row.valid){const k=row.categoryId+':'+normalizeAnswer(row.text);counts.set(k,(counts.get(k)||0)+1);}
    for(const row of rows)if(row.valid){row.repeated=counts.get(row.categoryId+':'+normalizeAnswer(row.text))>1;row.points=row.repeated?5:10;}
    return rows;
  }
  function endWriting(at, reason, actorId=null) {
    state.phase='review';state.endedAt=at;state.reviewDeadline=0;state.reason=reason;state.stoppedBy=actorId;
  }
  function scoreRound() {
    const rows=answerRows();
    const totals=new Map();
    for(const row of rows)totals.set(row.playerId,(totals.get(row.playerId)||0)+row.points);
    state.roundResults=state.players.map(p=>{
      const points=totals.get(p.id)||0,penalty=(state.outings[p.id]||[]).length*2,total=points-penalty;
      p.score+=total;p.penalties+=penalty;
      return {playerId:p.id,points,penalty,total};
    });
    state.phase=state.round>=state.config.rounds?'finished':'results';
  }
  function tick(now=Date.now()) {
    let changed=false;
    if(state.phase==='writing' && now>=state.deadline){endWriting(state.deadline,'timeout');changed=true;}
    if(changed)change();
    return changed;
  }
  function dispatch(actorId, cmd, now=Date.now()) {
    tick(now);
    const bad = error => ({ok:false,error,changed:false});
    if (!idOK(actorId) || !cmd || typeof cmd!=='object') return bad('Comando inválido.');
    let player=getPlayer(actorId);
    if(cmd.type==='join'){
      if(player){player.online=true;event('reconnect',player,now);if(!getPlayer(state.leaderId)?.online)elect(actorId,now);change();return {ok:true,changed:true};}
      if(state.phase!=='lobby')return bad('A partida já começou. Só participantes existentes podem voltar.');
      player={id:actorId,name:nameOf(cmd.name),online:true,score:0,penalties:0};state.players.push(player);event('join',player,now);change();return {ok:true,changed:true};
    }
    if(!player)return bad('Participante não encontrado.');
    if(cmd.type==='leave' || cmd.type==='presence'){
      const online=cmd.type==='presence' && cmd.online===true;
      if(player.online!==online)event(online?'reconnect':'leave',player,now);
      player.online=online;
      if(cmd.type==='leave' && state.phase==='lobby' && state.players.length>1)state.players=state.players.filter(p=>p.id!==actorId);
      if(!getPlayer(state.leaderId)?.online)elect(online?actorId:null,now);
      change();return {ok:true,changed:true};
    }
    if(!player.online)return bad('Reconecte para continuar.');
    if(cmd.type==='remove'){if(state.phase!=='lobby'||actorId!==state.leaderId||cmd.playerId===actorId)return bad('Só o líder pode remover um ausente da sala.');const target=state.players.find(p=>p.id===cmd.playerId);if(!target||target.online)return bad('O jogador não está ausente.');state.players=state.players.filter(p=>p.id!==cmd.playerId);change();return {ok:true,changed:true};}
    if(cmd.type==='ready')return {ok:true,changed:false};
    if(['configure','start','next','rematch','spin','begin','finish-review'].includes(cmd.type)){
      if(actorId!==state.leaderId)return bad('Somente o líder pode fazer isso.');
      if(cmd.type==='finish-review'){
        if(state.phase!=='review')return bad('A revisão não está aberta.');
        if(cmd.round!==state.round || cmd.matchId!==state.matchId || cmd.roundId!==state.roundId)return bad('Rodada desatualizada.');
        scoreRound();
      }else if(['spin','begin'].includes(cmd.type)){
        if(state.phase!=='drawing' || !state.draw || now<state.draw.endsAt)return bad('Aguarde o sorteio terminar.');
        if(cmd.matchId!==state.matchId || cmd.roundId!==state.roundId || cmd.drawId!==state.draw.id)return bad('Sorteio desatualizado.');
        if(cmd.type==='spin')spin(now);else{
          if(state.players.filter(p=>p.online).length<2)return bad('Aguarde pelo menos dois jogadores conectados.');
          startRound(now);
        }
      }else if(cmd.type==='configure'){
        if(state.phase!=='lobby')return bad('Configure antes de iniciar.');
        try{const config=configuration(cmd.config,state.config);state.config=config;}catch{return bad('Configuração inválida.');}
      }else if(cmd.type==='start'){
        if(state.phase!=='lobby' || state.players.filter(p=>p.online).length<2)return bad('Aguarde pelo menos dois jogadores conectados.');
        prepareRound(now);
      }else if(cmd.type==='next'){
        if(state.phase!=='results')return bad('Aguarde o fim da revisão.');
        if(state.round>=state.config.rounds)state.phase='finished';else prepareRound(now);
      }else{
        if(state.phase!=='finished')return bad('A partida ainda não terminou.');
        state.phase='lobby';state.matchId=uuid();state.round=0;state.roundId=null;state.draw=null;state.startedAt=state.deadline=state.stopUnlockAt=state.endedAt=state.reviewDeadline=0;state.stoppedBy=null;state.reason='';state.usedLetters=[];state.letter='';state.categories=[];state.drafts={};state.outings={};state.commitments={};state.disputes={};state.votes={};state.roundResults=[];
        for(const p of state.players){p.score=0;p.penalties=0;}
      }
      change();return {ok:true,changed:true};
    }
    if(cmd.round!==state.round || cmd.matchId && cmd.matchId!==state.matchId || cmd.roundId && cmd.roundId!==state.roundId)return bad('Rodada desatualizada.');
    if(cmd.type==='draft'){
      if(state.phase!=='writing')return bad('As respostas estão bloqueadas.');
      if(!Number.isSafeInteger(cmd.revision) || cmd.revision<=state.drafts[actorId]?.revision)return bad('Revisão de resposta desatualizada.');
      if(cmd.salt!==undefined && !saltOK(cmd.salt))return bad('Identificador privado do rascunho inválido.');
      state.drafts[actorId]={revision:cmd.revision,salt:cmd.salt || state.drafts[actorId]?.salt || uuid(),answers:sanitize(cmd.answers,state.categories)};
      delete state.commitments[actorId];
    }else if(cmd.type==='stop'){
      if(state.phase!=='writing' || now<state.stopUnlockAt)return bad('STOP ainda não foi liberado.');
      endWriting(now,'stop',actorId);
    }else if(cmd.type==='outing'){
      const at=cmd.at ?? now;
      if(!['writing','review'].includes(state.phase) || !Number.isFinite(at) || at<state.startedAt || at>now || at>=(state.endedAt || state.deadline))return bad('Saída fora do preenchimento ou prazo encerrado.');
      if(typeof cmd.eventId!=='string' || !cmd.eventId || cmd.eventId.length>128)return bad('Evento de saída inválido.');
      const outings=state.outings[actorId] ||= [];
      if(outings.includes(cmd.eventId))return {ok:true,changed:false};
      outings.push(cmd.eventId);
    }else if(cmd.type==='dispute' || cmd.type==='vote'){
      if(state.phase!=='review')return bad('A revisão já foi encerrada.');
      if(!getPlayer(cmd.playerId) || !state.categories.some(cat=>cat.id===cmd.categoryId))return bad('Resposta não encontrada.');
      const key=answerKey(cmd.playerId,cmd.categoryId);
      if(cmd.type==='dispute'){if(actorId===cmd.playerId)return bad('Você não pode contestar a própria resposta.');state.disputes[key]=true;}
      else{
        if(actorId===cmd.playerId)return bad('Você não pode votar na própria resposta.');
        if(!state.disputes[key] || typeof cmd.valid!=='boolean')return bad('Conteste a resposta antes de votar.');
        (state.votes[key] ||= {})[actorId]=cmd.valid;
      }
    }else return bad('Comando desconhecido.');
    change();return {ok:true,changed:true};
  }
  function ranking() {
    const players=state.players.map(p=>({id:p.id,name:p.name,score:p.score})).sort((a,b)=>b.score-a.score);
    let rank=0,previous;
    return players.map((p,i)=>{if(p.score!==previous)rank=i+1;previous=p.score;return {...p,rank};});
  }
  function view(viewerId, now=Date.now()) {
    const publicAnswers=['review','results','finished'].includes(state.phase);
    const draft=state.drafts[viewerId];
    return clone({version:state.version,matchId:state.matchId,phase:state.phase,leaderId:state.leaderId,config:state.config,round:state.round,roundId:state.roundId,draw:state.draw || null,letter:state.letter,categories:state.categories,usedLetters:state.usedLetters,startedAt:state.startedAt,deadline:state.deadline,stopUnlockAt:state.stopUnlockAt,endedAt:state.endedAt,reviewDeadline:state.reviewDeadline,stoppedBy:state.stoppedBy,reason:state.reason,now,
      players:state.players.map(p=>({...p,roundPenalty:(state.outings[p.id]||[]).length*2,filled:state.commitments[p.id]?.filled ?? Object.values(state.drafts[p.id]?.answers || {}).filter(v=>v.trim()).length})),
      ownAnswers:draft?.answers || {},ownSalt:draft?.salt || '',ownRecoveryPending:Boolean(state.commitments[viewerId]),ownRevision:draft?.revision || 0,ownOutingIds:state.outings[viewerId] || [],answers:publicAnswers?answerRows(viewerId):[],roundResults:state.roundResults,ranking:ranking(),events:state.events});
  }
  function recoveryCheckpoint() {
    const saved=clone(state);
    if(state.phase==='writing'){
      for(const p of state.players){const d=state.drafts[p.id];saved.commitments[p.id]=state.commitments[p.id] || {revision:d.revision,hash:draftDigest(d.answers,state.categories,d.salt),filled:Object.values(d.answers).filter(Boolean).length};saved.drafts[p.id]={revision:saved.commitments[p.id].revision,answers:{}};}
    }
    for(const draft of Object.values(saved.drafts))delete draft.salt;
    return saved;
  }
  function recoverDraft(actorId, cmd, now=Date.now()) {
    const commitment=state.commitments[actorId];
    if(!getPlayer(actorId) || !commitment || !saltOK(cmd.salt) || cmd.round!==state.round || cmd.matchId && cmd.matchId!==state.matchId || cmd.roundId && cmd.roundId!==state.roundId || cmd.revision!==commitment.revision || !['writing','review'].includes(state.phase) || draftDigest(cmd.answers,state.categories,cmd.salt)!==commitment.hash)return {ok:false,error:'Rascunho não corresponde à última versão confirmada.'};
    state.drafts[actorId]={revision:cmd.revision,salt:cmd.salt,answers:sanitize(cmd.answers,state.categories)};delete state.commitments[actorId];change();tick(now);return {ok:true,changed:true};
  }
  return {dispatch,tick,view,checkpoint:()=>clone(state),recoveryCheckpoint,recoverDraft,migrateLeader(id,now=Date.now()){if(!getPlayer(id)?.online)return false;const changed=elect(id,now);if(changed)change();return changed;}};
}
