import {pickWord,SOLO_DIFFICULTIES} from './words.mjs';

export const DEFAULT_CONFIG=Object.freeze({rounds:3,mode:'online'});
export const MAX_ERRORS=6;
export const SOLO_LEVELS=SOLO_DIFFICULTIES;
const clone=value=>structuredClone(value);
const uuid=()=>globalThis.crypto.randomUUID();
const idOK=id=>typeof id==='string' && /^[\w-]{1,128}$/.test(id);
const nameOf=value=>typeof value==='string' && value.trim()?value.trim().slice(0,24):'Jogador';
export const normalizeWord=value=>typeof value==='string'?value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase():'';
function wordOf(value){
  if(typeof value!=='string')return null;
  const word=value.normalize('NFC').trim().replace(/\s+/g,' ').toUpperCase(),normal=normalizeWord(word);
  if(word.length>24 || !/^[A-Z]+(?:[ -][A-Z]+)*$/.test(normal) || normal.replace(/[^A-Z]/g,'').length<2)return null;
  return word;
}
function configuration(input={},old=DEFAULT_CONFIG){
  const value={...old,...input};
  if(!Number.isInteger(value.rounds) || value.rounds<1 || value.rounds>30 || !['online','solo','local'].includes(value.mode))throw new Error('Configuração inválida.');
  if(value.mode==='solo'){const difficulty=value.difficulty ?? 'medium';if(!Object.hasOwn(SOLO_LEVELS,difficulty))throw new Error('Dificuldade inválida.');return {rounds:value.rounds,mode:value.mode,difficulty};}
  return {rounds:value.rounds,mode:value.mode};
}
export function createHangman({leader,config,now=Date.now(),random=Math.random}={}){
  if(!idOK(leader?.id))throw new Error('Líder inválido.');
  const state={schema:1,game:'forca',version:0,matchId:uuid(),phase:'lobby',leaderId:leader.id,config:configuration(config),players:[{id:leader.id,name:nameOf(leader.name),online:true,score:0}],round:0,roundId:null,authorId:null,turnId:null,word:'',category:'',guessedLetters:[],wrongLetters:[],outcome:null,roundBaseScores:{},events:[]};
  state.events.push({id:uuid(),type:'join',playerId:leader.id,name:nameOf(leader.name),at:now});
  return build(state,random);
}
export function restoreHangman(checkpoint,{random=Math.random}={}){
  if(checkpoint?.schema!==1 || checkpoint.game!=='forca' || !['lobby','choosing','guessing','result','finished'].includes(checkpoint.phase) || !Array.isArray(checkpoint.players) || !checkpoint.players.length || !checkpoint.players.every(p=>idOK(p.id) && Number.isFinite(p.score)) || new Set(checkpoint.players.map(p=>p.id)).size!==checkpoint.players.length || !checkpoint.players.some(p=>p.id===checkpoint.leaderId) || !checkpoint.matchId)throw new Error('Estado de recuperação inválido.');
  const state=clone(checkpoint);state.word ??= '';state.config=configuration(state.config);
  if(state.phase==='guessing' && !state.needsWordRecovery && !wordOf(state.word))throw new Error('Palavra de recuperação inválida.');
  const game=build(state,random);
  if(state.needsWordRecovery)game.resetPrivateRound();
  delete state.needsWordRecovery;
  return game;
}
function build(state,random){
  if(state.config.mode==='solo'){
    state.soloDifficulty=Number.isInteger(state.soloDifficulty)?Math.max(1,Math.min(30,state.soloDifficulty)):SOLO_LEVELS[state.config.difficulty];
    state.usedWords=Array.isArray(state.usedWords)?state.usedWords.filter(word=>typeof word==='string'):[];
    if(state.word && !state.usedWords.includes(state.word))state.usedWords.push(state.word);
  }
  for(const p of state.players)delete p.ready;
  const player=id=>state.players.find(p=>p.id===id);
  const online=()=>state.players.filter(p=>p.online);
  const guessers=()=>online().filter(p=>p.id!==state.authorId);
  const change=()=>{state.version++;};
  const event=(type,p,now)=>{state.events.push({id:uuid(),type,playerId:p?.id || null,name:p?.name || '',at:now});state.events=state.events.slice(-80);};
  function elect(preferred,now){
    const next=player(preferred)?.online?player(preferred):online()[0] || state.players[0];
    if(next && next.id!==state.leaderId){state.leaderId=next.id;event('leader',next,now);return true;}return false;
  }
  function nextTurn(after){
    const eligible=guessers();if(!eligible.length)return null;
    const start=state.players.findIndex(p=>p.id===after);
    for(let offset=1;offset<=state.players.length;offset++){
      const next=state.players[(start+offset+state.players.length)%state.players.length];
      if(next.online && next.id!==state.authorId)return next.id;
    }
    return eligible[0].id;
  }
  function resetPrivateRound(){
    for(const p of state.players)if(Number.isFinite(state.roundBaseScores?.[p.id]))p.score=state.roundBaseScores[p.id];
    state.roundId=uuid();state.phase='choosing';state.word='';state.category='';state.turnId=null;state.guessedLetters=[];state.wrongLetters=[];state.outcome=null;
    delete state.needsWordRecovery;change();
    if(state.config.mode==='solo')chooseSolo();
  }
  function chooseSolo(){
    const choice=pickWord(random,{difficulty:state.soloDifficulty,exclude:state.usedWords});state.usedWords.push(choice.word);state.wordDifficulty=choice.difficulty;state.authorId=null;state.word=choice.word;state.category=choice.category;state.turnId=online()[0]?.id || null;state.phase='guessing';
  }
  function prepareRound(){
    if(state.config.mode==='solo' && state.outcome==='won')state.soloDifficulty=Math.min(30,state.soloDifficulty+1);
    state.round++;state.roundId=uuid();state.phase='choosing';state.word='';state.category='';state.guessedLetters=[];state.wrongLetters=[];state.outcome=null;state.turnId=null;
    state.roundBaseScores=Object.fromEntries(state.players.map(p=>[p.id,p.score]));
    const active=online();state.authorId=active.length?active[(state.round-1)%active.length].id:null;
    if(state.config.mode==='solo')chooseSolo();
  }
  function repairPresence(now){
    if(!player(state.leaderId)?.online)elect(null,now);
    if(!['choosing','guessing'].includes(state.phase))return;
    if(state.config.mode==='solo'){state.turnId=online()[0]?.id || null;return;}
    if(state.authorId && !player(state.authorId)?.online){
      const next=online()[0];
      if(next){state.authorId=next.id;resetPrivateRound();event('word-reset',next,now);}
    }
    if(state.phase==='guessing' && !guessers().some(p=>p.id===state.turnId))state.turnId=nextTurn(state.turnId);
  }
  const roundValid=cmd=>cmd.matchId===state.matchId && cmd.roundId===state.roundId && cmd.round===state.round;
  function dispatch(actorId,cmd,now=Date.now()){
    const bad=error=>({ok:false,error,changed:false});
    if(!idOK(actorId) || !cmd || typeof cmd!=='object')return bad('Comando inválido.');
    let actor=player(actorId);
    if(cmd.type==='join'){
      if(actor){actor.online=true;event('reconnect',actor,now);repairPresence(now);change();return {ok:true,changed:true};}
      if(state.phase!=='lobby')return bad('A partida já começou. Só participantes existentes podem voltar.');
      if(state.config.mode==='solo')return bad('Esta partida é individual.');
      actor={id:actorId,name:nameOf(cmd.name),online:true,score:0};state.players.push(actor);event('join',actor,now);change();return {ok:true,changed:true};
    }
    if(!actor)return bad('Participante não encontrado.');
    if(cmd.type==='leave' || cmd.type==='presence'){
      const available=cmd.type==='presence' && cmd.online===true;
      if(actor.online!==available)event(available?'reconnect':'leave',actor,now);
      actor.online=available;
      if(cmd.type==='leave' && state.phase==='lobby' && state.players.length>1)state.players=state.players.filter(p=>p.id!==actorId);
      repairPresence(now);change();return {ok:true,changed:true};
    }
    if(!actor.online)return bad('Reconecte para continuar.');
    if(cmd.type==='remove'){if(state.phase!=='lobby'||actorId!==state.leaderId||cmd.playerId===actorId)return bad('Só o líder pode remover um ausente da sala.');const target=state.players.find(p=>p.id===cmd.playerId);if(!target||target.online)return bad('O jogador não está ausente.');state.players=state.players.filter(p=>p.id!==cmd.playerId);change();return {ok:true,changed:true};}
    if(cmd.type==='ready')return {ok:true,changed:false};
    if(['configure','start','next','rematch'].includes(cmd.type)){
      if(actorId!==state.leaderId)return bad('Somente o líder pode fazer isso.');
      if(cmd.type==='configure'){
        if(state.phase!=='lobby')return bad('Configure antes de iniciar.');
        try{const config=configuration(cmd.config,state.config);if(config.mode==='solo' && state.players.length>1)return bad('O modo solo aceita uma pessoa.');state.config=config;}catch{return bad('Configuração inválida.');}
      }else if(cmd.type==='start'){
        if(state.phase!=='lobby' || online().length<(state.config.mode==='solo'?1:2))return bad('Aguarde pelo menos duas pessoas conectadas.');
        if(state.config.mode==='solo'){state.soloDifficulty=SOLO_LEVELS[state.config.difficulty];state.usedWords=[];}
        prepareRound();
      }else if(cmd.type==='next'){
        if(!roundValid(cmd))return bad('Rodada desatualizada.');
        if(state.phase!=='result')return bad('Aguarde o fim da rodada.');
        prepareRound();
      }else{
        if(state.phase!=='finished')return bad('A partida ainda não terminou.');
        state.matchId=uuid();state.phase='lobby';state.round=0;state.roundId=null;state.authorId=state.turnId=null;state.word=state.category='';state.guessedLetters=[];state.wrongLetters=[];state.outcome=null;state.roundBaseScores={};if(state.config.mode==='solo'){state.soloDifficulty=SOLO_LEVELS[state.config.difficulty];state.usedWords=[];state.wordDifficulty=null;}for(const p of state.players){p.score=0;}
      }
      change();return {ok:true,changed:true};
    }
    if(!roundValid(cmd))return bad('Rodada desatualizada.');
    if(cmd.type==='set-word'){
      if(state.phase!=='choosing' || actorId!==state.authorId)return bad('Só quem escolhe a palavra pode fazer isso agora.');
      const word=wordOf(cmd.word);
      if(!word)return bad('Use uma palavra de 2 a 24 letras, com espaços ou hífens entre palavras.');
      if(cmd.category!==undefined && (typeof cmd.category!=='string' || cmd.category.trim().length>32))return bad('A categoria deve ter até 32 caracteres.');
      state.word=word;state.category=cmd.category?.trim() || 'Sem categoria';state.phase='guessing';state.turnId=nextTurn(state.authorId);
    }else if(cmd.type==='guess'){
      if(state.phase!=='guessing' || actorId===state.authorId || actorId!==state.turnId)return bad('Aguarde a sua vez de escolher uma letra.');
      if(typeof cmd.letter!=='string' || !/^[A-Z]$/.test(cmd.letter))return bad('Escolha uma letra de A a Z.');
      if(state.guessedLetters.includes(cmd.letter))return bad('Essa letra já foi escolhida.');
      state.guessedLetters.push(cmd.letter);
      const normal=normalizeWord(state.word),correct=normal.includes(cmd.letter);
      if(correct)actor.score++;
      else state.wrongLetters.push(cmd.letter);
      if([...normal].every(letter=>!/[A-Z]/.test(letter) || state.guessedLetters.includes(letter))){actor.score+=3;state.outcome='won';}
      else if(state.wrongLetters.length>=MAX_ERRORS){const author=player(state.authorId);if(author)author.score+=3;state.outcome='lost';}
      if(state.outcome){state.phase=state.round>=state.config.rounds?'finished':'result';state.turnId=null;}
      else state.turnId=nextTurn(actorId);
      event(correct?'hit':'miss',actor,now);
    }else return bad('Comando desconhecido.');
    change();return {ok:true,changed:true};
  }
  function ranking(){
    const ordered=state.players.map(p=>({id:p.id,name:p.name,score:p.score})).sort((a,b)=>b.score-a.score);let rank=0,last;
    return ordered.map((p,index)=>{if(p.score!==last)rank=index+1;last=p.score;return {...p,rank};});
  }
  function view(viewerId,now=Date.now()){
    const reveal=['result','finished'].includes(state.phase),allowed=reveal || viewerId===state.authorId;
    return clone({schema:state.schema,version:state.version,matchId:state.matchId,phase:state.phase,leaderId:state.leaderId,config:state.config,round:state.round,roundId:state.roundId,authorId:state.authorId,turnId:state.turnId,category:state.category,...(state.config.mode==='solo'?{soloDifficulty:state.soloDifficulty,wordDifficulty:state.wordDifficulty}:{}),
      maskedWord:[...state.word].map(letter=>!/[A-Z]/.test(normalizeWord(letter)) || state.guessedLetters.includes(normalizeWord(letter)) || reveal?letter:null),
      guessedLetters:state.guessedLetters,wrongLetters:state.wrongLetters,maxErrors:MAX_ERRORS,outcome:state.outcome,word:allowed?state.word:'',players:state.players,ranking:ranking(),events:state.events,now});
  }
  function recoveryCheckpoint(){
    const saved=clone(state);
    if(['choosing','guessing'].includes(saved.phase)){
      if(saved.phase==='guessing')saved.needsWordRecovery=true;
      delete saved.word;
    }
    return saved;
  }
  return {dispatch,tick:()=>false,view,checkpoint:()=>clone(state),recoveryCheckpoint,resetPrivateRound,migrateLeader(id,now=Date.now()){
    if(!player(id)?.online)return false;const changed=elect(id,now);repairPresence(now);if(changed)change();return changed;
  }};
}
