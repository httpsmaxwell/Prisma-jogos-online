import {pickChoices} from './words.mjs';

export const DEFAULT_CONFIG=Object.freeze({rounds:3,turnSeconds:90,difficulty:'medium'});
export const MIN_PLAYERS=2,MAX_PLAYERS=8;
const phases=['lobby','choosing','drawing','result','finished'];
const clone=value=>structuredClone(value),uuid=()=>crypto.randomUUID();
const validId=value=>typeof value==='string'&&/^[\w-]{1,128}$/.test(value);
const nameOf=value=>typeof value==='string'&&value.trim()?value.trim().slice(0,24):'Jogador';
export const normalizeWord=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function configure(input={},old=DEFAULT_CONFIG){
 const value={...old,...input};
 if(!Number.isInteger(value.rounds)||value.rounds<1||value.rounds>5||!Number.isInteger(value.turnSeconds)||value.turnSeconds<45||value.turnSeconds>180||!['easy','medium','hard'].includes(value.difficulty))throw Error('Configuração inválida.');
 return {rounds:value.rounds,turnSeconds:value.turnSeconds,difficulty:value.difficulty};
}
export function createTrace({leader,config,now=Date.now(),random=Math.random}={}){
 if(!validId(leader?.id))throw Error('Líder inválido.');
 return build({schema:1,game:'traco',version:0,matchId:uuid(),roundId:null,phase:'lobby',leaderId:leader.id,config:configure(config),players:[{id:leader.id,name:nameOf(leader.name),online:true,left:false,score:0}],order:[],round:0,turn:0,totalTurns:0,artistId:null,deadline:0,startedAt:0,choices:[],word:'',category:'',strokes:[],drawingRevision:0,chat:[],guessedIds:[],usedWords:[],outcome:null},random);
}
export function restoreTrace(checkpoint,{random=Math.random}={}){
 if(checkpoint?.schema!==1||checkpoint.game!=='traco'||!phases.includes(checkpoint.phase)||!Array.isArray(checkpoint.players)||!checkpoint.players.length||checkpoint.players.length>MAX_PLAYERS||!checkpoint.players.every(p=>validId(p.id)&&Number.isFinite(p.score))||new Set(checkpoint.players.map(p=>p.id)).size!==checkpoint.players.length||!checkpoint.players.some(p=>p.id===checkpoint.leaderId)||!checkpoint.matchId)throw Error('Estado de recuperação inválido.');
 const state=clone(checkpoint);state.config=configure(state.config);state.drawingRevision=Number.isSafeInteger(state.drawingRevision)&&state.drawingRevision>=0?state.drawingRevision:0;
 if(!Array.isArray(state.strokes)||!Array.isArray(state.choices)||!Array.isArray(state.order)||!Array.isArray(state.guessedIds)||typeof state.word!=='string')throw Error('Estado de recuperação inválido.');
 if(state.phase==='finished'&&state.turn>state.totalTurns)state.turn=state.totalTurns;
 return build(state,random);
}
function build(state,random){
 const player=id=>state.players.find(p=>p.id===id);
 const available=()=>state.players.filter(p=>p.online&&!p.left);
 const guessers=()=>available().filter(p=>p.id!==state.artistId);
 const change=()=>{state.version++;};
 function chat(kind,actor,text){state.chat.push({id:uuid(),playerId:actor?.id??null,name:actor?.name??'',kind,text});state.chat=state.chat.slice(-60);}
 function elect(preferred){const next=player(preferred)?.online&&!player(preferred)?.left?player(preferred):available()[0];if(next)state.leaderId=next.id;}
 function finish(reason){state.outcome=reason;state.deadline=0;state.phase=state.turn>=state.totalTurns?'finished':'result';chat('system',null,reason==='all-guessed'?'Todos acertaram!':reason==='artist-left'?'Quem desenhava saiu. O líder pode avançar.':'Tempo de desenho encerrado.');}
 function shuffleOrder(){
  // Sorteia uma permutação por rodada completa; a ordem fica no checkpoint.
  // Cada pessoa aparece uma única vez, inclusive após reconectar/recarregar.
  for(let i=0;i<state.order.length-1;i++){
   const value=Number(random()),unit=Number.isFinite(value)?Math.max(0,Math.min(1-Number.EPSILON,value)):0;
   const index=i+Math.floor(unit*(state.order.length-i));
   [state.order[i],state.order[index]]=[state.order[index],state.order[i]];
  }
 }
 function nextTurn(now){
  let artist;
  do{
   if(state.turn>=state.totalTurns){
    state.phase='finished';
    state.deadline=0;
    return;
   }
   state.turn++;
   const position=(state.turn-1)%state.order.length;if(position===0)shuffleOrder();
   artist=player(state.order[position]);
  }while(!artist?.online||artist.left);
  state.round=Math.floor((state.turn-1)/state.order.length)+1;state.roundId=uuid();state.artistId=artist.id;state.phase='choosing';state.deadline=now+20000;state.startedAt=0;state.choices=pickChoices(state.config.difficulty,state.usedWords,random);state.word='';state.category='';state.strokes=[];state.drawingRevision=0;state.chat=[];state.guessedIds=[];state.outcome=null;
 }
 function choose(index,now){const choice=state.choices[index];state.word=choice.word;state.category=choice.category;state.usedWords.push(choice.word);state.choices=[];state.phase='drawing';state.startedAt=now;state.deadline=now+state.config.turnSeconds*1000;}
 function tick(now=Date.now()){
  if(!Number.isFinite(now)||!state.deadline||now<state.deadline)return false;
  if(state.phase==='choosing'){choose(0,state.deadline);if(now>=state.deadline)finish('timeout');}
  else if(state.phase==='drawing')finish('timeout');
  else return false;
  change();return true;
 }
 const roundValid=cmd=>cmd.matchId===state.matchId&&cmd.roundId===state.roundId;
 function dispatch(actorId,cmd,now=Date.now()){
  const bad=error=>({ok:false,error,changed:false});
  if(!validId(actorId)||!cmd||typeof cmd!=='object')return bad('Ação inválida.');
  tick(now);let actor=player(actorId);
  if(cmd.type==='join'){
   if(actor){if(actor.left&&state.phase!=='lobby')return bad('Sua participação foi encerrada.');actor.online=true;actor.left=false;change();return {ok:true,changed:true};}
   if(state.phase!=='lobby')return bad('A partida já começou. Entre na próxima.');
   if(state.players.filter(p=>!p.left).length>=MAX_PLAYERS)return bad('A sala está cheia. São até oito pessoas.');
   state.players=state.players.filter(p=>!p.left);state.players.push({id:actorId,name:nameOf(cmd.name),online:true,left:false,score:0});change();return {ok:true,changed:true};
  }
  if(!actor||actor.left)return bad('Você não participa desta partida.');
  if(cmd.type==='leave'||cmd.type==='presence'){
   actor.online=cmd.type==='presence'&&cmd.online===true;if(cmd.type==='leave')actor.left=true;
   if(actorId===state.leaderId&&!actor.online)elect();
   if(cmd.type==='leave'&&actorId===state.artistId&&['choosing','drawing'].includes(state.phase))finish('artist-left');
   else if(state.phase==='drawing'&&guessers().length&&guessers().every(p=>state.guessedIds.includes(p.id)))finish('all-guessed');
   change();return {ok:true,changed:true};
  }
  if(!actor.online)return bad('Reconecte para continuar.');
  if(['configure','start','next','rematch'].includes(cmd.type)){
   if(actorId!==state.leaderId)return bad('Somente o líder pode fazer isso.');
   if(cmd.type==='configure'){
    if(state.phase!=='lobby')return bad('Configure antes de iniciar.');
    try{state.config=configure(cmd.config,state.config);}catch{return bad('Configuração inválida.');}
   }else if(cmd.type==='start'){
    if(state.phase!=='lobby')return bad('A partida já começou.');if(available().length<MIN_PLAYERS)return bad('Aguarde pelo menos duas pessoas conectadas.');
    state.order=available().map(p=>p.id);state.totalTurns=state.order.length*state.config.rounds;state.turn=0;nextTurn(now);
   }else if(cmd.type==='next'){
    if(!roundValid(cmd))return bad('A rodada mudou. Aguarde a atualização.');if(state.phase!=='result')return bad('Aguarde o fim do desenho.');nextTurn(now);
   }else{
    if(state.phase!=='finished')return bad('A partida ainda não terminou.');
    state.matchId=uuid();state.roundId=null;state.phase='lobby';state.turn=state.round=state.totalTurns=0;state.deadline=0;state.artistId=null;state.word=state.category='';state.choices=[];state.strokes=[];state.drawingRevision=0;state.chat=[];state.order=[];state.usedWords=[];state.guessedIds=[];state.players=state.players.filter(p=>!p.left);for(const p of state.players)p.score=0;
   }
   change();return {ok:true,changed:true};
  }
  if(!roundValid(cmd))return bad('A rodada mudou. Aguarde a atualização.');
  if(cmd.type==='choose'){
   if(state.phase!=='choosing'||actorId!==state.artistId)return bad('Aguarde sua vez de desenhar.');
   if(!Number.isInteger(cmd.index)||!state.choices[cmd.index])return bad('Escolha uma das três palavras.');choose(cmd.index,now);
  }else if(['draw','clear','undo'].includes(cmd.type)){
   if(state.phase!=='drawing'||actorId!==state.artistId)return bad('Só quem desenha pode alterar o quadro.');
   if(cmd.type==='clear'){state.strokes=[];state.drawingRevision++;}
   else if(cmd.type==='undo'){const id=state.strokes.at(-1)?.id;if(id)state.strokes=state.strokes.filter(stroke=>stroke.id!==id);state.drawingRevision++;}
   else{
    if(!Array.isArray(cmd.strokes)||!cmd.strokes.length||cmd.strokes.length>20)return bad('Traço inválido.');
    let points=0;const validated=[];
    for(const stroke of cmd.strokes){
     if(!stroke||!validId(stroke.id)||!/^#[a-f0-9]{6}$/i.test(stroke.color)||![2,5,10,18].includes(stroke.width)||!Array.isArray(stroke.points)||!stroke.points.length||stroke.points.length>100)return bad('Traço inválido.');
     for(const point of stroke.points)if(!Array.isArray(point)||point.length!==2||!point.every(v=>Number.isFinite(v)&&v>=0&&v<=1))return bad('Traço fora do quadro.');
     points+=stroke.points.length;validated.push({id:stroke.id,color:stroke.color.toLowerCase(),width:stroke.width,points:stroke.points.map(p=>p.map(v=>Math.round(v*10000)/10000))});
    }
    if(points>600||state.strokes.length+validated.length>2000||state.strokes.reduce((n,s)=>n+s.points.length,0)+points>20000)return bad('O quadro atingiu o limite de traços. Limpe ou desfaça para continuar.');
    state.strokes.push(...validated);
   }
  }else if(cmd.type==='guess'){
   if(state.phase!=='drawing'||actorId===state.artistId)return bad('Agora você desenha. Aguarde o próximo desenho para adivinhar.');
   if(state.guessedIds.includes(actorId))return bad('Você já acertou esta palavra.');
   if(typeof cmd.text!=='string'||!cmd.text.trim()||cmd.text.trim().length>120)return bad('Escreva um palpite de até 120 caracteres.');
   const text=cmd.text.normalize('NFC').trim().replace(/\s+/g,' ');
   if(normalizeWord(text)===normalizeWord(state.word)){
    const remaining=Math.max(0,Math.min(1,(state.deadline-now)/(state.config.turnSeconds*1000)));actor.score+=40+Math.round(60*remaining);const artist=player(state.artistId);if(artist)artist.score+=30;state.guessedIds.push(actorId);chat('correct',actor,'Acertou a palavra!');
    if(guessers().length&&guessers().every(p=>state.guessedIds.includes(p.id)))finish('all-guessed');
   }else{
    // Um acerto acompanhado de frase não pode entregar a palavra no chat público.
    if(normalizeWord(text).includes(normalizeWord(state.word)))return bad('Escreva apenas seu palpite, sem frases.');
    chat('guess',actor,text);
   }
  }else return bad('Ação desconhecida.');
  change();return {ok:true,changed:true};
 }
 function ranking(){let rank=0,last;return [...state.players].sort((a,b)=>b.score-a.score).map((p,i)=>{if(p.score!==last)rank=i+1;last=p.score;return {id:p.id,name:p.name,score:p.score,rank};});}
 function view(viewerId,now=Date.now()){
  const reveal=['result','finished'].includes(state.phase),artist=viewerId===state.artistId;
  return clone({schema:state.schema,version:state.version,matchId:state.matchId,roundId:state.roundId,phase:state.phase,config:state.config,players:state.players,leaderId:state.leaderId,artistId:state.artistId,round:state.round,turn:state.turn,totalTurns:state.totalTurns,deadline:state.deadline,category:state.category,maskedWord:[...state.word].map(letter=>/[A-Z]/.test(normalizeWord(letter))&&!reveal?null:letter),word:artist||reveal?state.word:'',choices:artist&&state.phase==='choosing'?state.choices:[],strokes:state.strokes,drawingRevision:state.drawingRevision,chat:state.chat,guessedIds:state.guessedIds,ranking:ranking(),outcome:state.outcome,now});
 }
 return {dispatch,tick,view,checkpoint:()=>clone(state),migrateLeader(id){if(!player(id)?.online||player(id)?.left)return false;state.leaderId=id;change();return true;}};
}
