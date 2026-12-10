import {playerPresenceLabel} from '../prisma-connection.mjs';
function lobbyPresence(player){return player.left||!player.online?playerPresenceLabel(player):player.ready?'Pronto':'Aguardando confirmação';}
function lobbyStatus(label,state){
  const badge=$('room-status');
  badge.textContent=label;
  badge.dataset.state=state;
}

import {createHangman} from './game.mjs';
import {connectHangman,readHangmanSession,clearHangmanSession,requiresPeer} from './online.mjs';

const $=id=>document.getElementById(id);
const screens=['menu','setup','join','lobby','game'];
const LETTERS='ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
let screen='menu',mode='online',engine=null,room=null,model=null,identity=null,connected=false,connecting=false,roomCode='';
let lastAttempt=null;
let pendingConfig=null,configSent=false,sessionGeneration=0,unlocked='',connectionError='',noticeTimer=null;
let endingKey='',endingTimer=null,popupTimer=null,celebration=null,resultReady=false;
let navReady=false,navApplying=false,navIndex=0;const navToken=crypto.randomUUID();
const text=(id,value)=>{const el=$(id);if(el.textContent!==String(value??''))el.textContent=value??'';};
const el=(tag,cls,value='')=>{const item=document.createElement(tag);item.className=cls;item.textContent=value;return item;};
const leader=()=>identity?.id===model?.leaderId;
const nameOf=id=>model?.players?.find(player=>player.id===id)?.name || 'Jogador';
const link=()=>location.origin+location.pathname+'#'+roomCode;
const roundContext=()=>({matchId:model?.matchId,roundId:model?.roundId,round:model?.round});
const plain=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
function notice(message,warning=false){clearTimeout(noticeTimer);text('notice',message);$('notice').classList.toggle('hide',!message);$('notice').classList.toggle('warning',warning);if(message&&!warning)noticeTimer=setTimeout(()=>notice(''),3500);}
function recovered(){if(connectionError && $('notice').textContent===connectionError)notice('');connectionError='';if(connected)$('retry').classList.add('hide');}
function show(id){
  const inviteCode=roomCode || (id==='join' && /^forca-[a-z0-9]{7}$/.test($('join-code').value)?$('join-code').value:'');
  screen=id;screens.forEach(value=>$(value).classList.toggle('hide',value!==id));document.querySelector('main').classList.toggle('playing',id==='game');
  if(navReady&&!navApplying){const old=history.state?.forcaScreen;if(old?.token===navToken&&old.id===id)return;const replace=old?.id==='lobby'&&id==='game';if(!replace)navIndex++;try{history[replace?'replaceState':'pushState']({forcaScreen:{token:navToken,index:navIndex,id}},'',location.pathname+location.search+(inviteCode?'#'+inviteCode:''));}catch{navReady=false;}}
}
function setup(value){mode=value;$('second-player').classList.toggle('hide',value!=='local');$('name-two').required=value==='local';text('setup-title',value==='online'?'Partida online':value==='solo'?'Solo':'2 jogadores');text('create-button',value==='online'?'Criar sala':'Jogar');text('setup-help',value==='solo'?'Palavras sorteadas por categoria. Seis erros por palavra.':value==='local'?'Quem escolhe a palavra muda a cada rodada. Passe o aparelho quando o jogo pedir.':'Quem escolhe a palavra muda a cada rodada. Os demais jogam uma letra por turno.');show('setup');}
function send(type,extra={}){
  if(!model)return false;
  if(room)return connected && room.send({type,...roundContext(),...extra})!==false;
  if(!engine)return false;
  const actor=['next','rematch','start','configure'].includes(type)?model.leaderId:type==='set-word'?model.authorId:model.turnId;
  const result=engine.dispatch(actor,{type,...roundContext(),...extra});
  if(!result.ok){notice(result.error || 'Essa ação não está disponível agora.',true);return false;}
  renderLocal();return true;
}
function renderLocal(){
  const base=engine.view('p1');
  identity={id:mode==='local'?(base.phase==='choosing'?base.authorId:base.phase==='guessing'?base.turnId:base.leaderId):'p1'};
  model=engine.view(identity.id);connected=true;render();
}
function startLocal(name,second,rounds){
  closeSession();mode=second?'local':'solo';engine=createHangman({leader:{id:'p1',name},config:{mode,rounds}});
  if(second)engine.dispatch('p2',{type:'join',name:second});
  const result=engine.dispatch('p1',{type:'start'});if(!result.ok){notice(result.error,true);return;}
  renderLocal();
}
function applyPending(){
  if(!pendingConfig||configSent||!room||!connected||!leader()||model?.phase!=='lobby')return;
  configSent=true;
  if(room.send({type:'configure',config:pendingConfig})===false){configSent=false;notice('Não consegui salvar as regras. Tente reconectar.',true);}
}
function openRoom(name,code='',saved=null,config=null){
  if(connecting)return;
  closeSession(false);lastAttempt={name,code,saved,config};mode='online';connecting=true;connected=false;roomCode=code||saved?.code||'';identity=saved?.identity||null;pendingConfig=config;configSent=false;
  const generation=++sessionGeneration;show('lobby');text('room-code',roomCode);lobbyStatus('Conectando…','connecting');text('invite-feedback','');text('leader-name','Preparando a sala…');text('roster-title','Quem já chegou');$('roster').replaceChildren();text('connection-status','Preparando a conexão…');renderButtons();
  if(requiresPeer&&typeof window.Peer!=='function'){connecting=false;notice('A conexão está carregando. Aguarde um momento e tente novamente.',true);$('retry').classList.remove('hide');return;}
  const next=connectHangman({Peer:window.Peer,name,roomCode:code,saved,
    onIdentity:value=>{if(generation===sessionGeneration)identity=value;},
    onRoom:value=>{if(generation!==sessionGeneration)return;roomCode=value;text('room-code',value);try{history.replaceState(history.state,'',location.pathname+location.search+'#'+value);}catch{}renderButtons();},
    onState:value=>{if(generation!==sessionGeneration)return;if(value.removed || identity?.id && Array.isArray(value.players) && !value.players.some(player=>player.id===identity.id)){const removedCode=roomCode;closeSession(false);if(removedCode)clearHangmanSession(removedCode);lastAttempt=null;connectionError='';try{history.replaceState(history.state,'',location.pathname+location.search);}catch{}show('menu');notice('O líder removeu sua participação nesta sala.',true);return;}if(model?.roundId && (value.roundId!==model.roundId || value.phase!=='choosing')){$('secret-word').value='';$('category').value='';}model=value;if(configSent&&pendingConfig&&value.config.rounds===pendingConfig.rounds){pendingConfig=null;configSent=false;}render();applyPending();},
    onConnection:value=>{if(generation!==sessionGeneration)return;connected=Boolean(value);if(value){connecting=false;recovered();}lobbyStatus(value?'Sala pronta':'Reconectando…',value?'ready':'connecting');text('connection-status',value?'':'Reconectando à sala…');$('retry').classList.toggle('hide',value);render();applyPending();},
    onStatus:value=>{if(generation===sessionGeneration)text('connection-status',connected&&!String(value).startsWith('Um jogador')?'':value);},
    onError:value=>{if(generation!==sessionGeneration)return;connecting=false;connectionError=value;notice(value,true);lobbyStatus(connected?'Sala pronta':'Não conectado',connected?'ready':'error');$('retry').classList.remove('hide');renderButtons();},
    onRecovered:()=>{if(generation===sessionGeneration)recovered();},
    onSession:value=>{if(generation!==sessionGeneration)return;identity=value.identity||identity;roomCode=value.code||roomCode;},
  });
  if(generation!==sessionGeneration){next?.close({leave:false});return;}
  room=next;identity=room.identity||identity;roomCode=room.code||roomCode;renderButtons();applyPending();
}
function render(){
  if(!model||!identity){renderButtons();return;}
  if(model.phase==='lobby'){
    cancelEnding(true);$('result-dialog').close();$('reopen-result').classList.add('hide');show('lobby');
    text('leader-name',nameOf(model.leaderId)+(leader()?' · você é o líder':' · líder da sala'));
    text('roster-title','Quem já chegou · '+model.players.filter(p=>p.online).length+' online');
    $('roster').replaceChildren(...model.players.map(player=>{
      const row=el('li','lobby-player'+(player.online?'':' offline'));
      const info=el('div','player-info');
      const avatar=el('span','player-avatar',player.name.trim().slice(0,1).toLocaleUpperCase('pt-BR'));
      avatar.setAttribute('aria-hidden','true');
      info.append(el('strong','player-name',player.name+(player.id===identity.id?' (você)':'')),
        el('span','player-presence'+(player.online&&player.ready?' is-ready':''),lobbyPresence(player)));
      if(player.id===model.leaderId)info.append(el('small','player-leader','Líder da sala'));
      if(leader()&&!player.online&&player.id!==identity.id){
        const remove=el('button','sec lobby-remove','Remover');
        remove.type='button';remove.disabled=!connected;
        remove.onclick=()=>{if(connected&&model?.phase==='lobby'&&leader()&&confirm('Remover '+player.name+' da sala?'))send('remove',{playerId:player.id});};
        info.append(remove);
      }
      row.append(avatar,info);return row;
    }));
    text('rules-summary',model.config.rounds+' rodadas · letras de A a Z · 6 erros por palavra');
  }else{
    show('game');text('round-meta','Rodada '+model.round+' de '+model.config.rounds);
    const choosing=model.phase==='choosing',ended=['result','finished'].includes(model.phase),author=model.authorId===identity.id;
    const key=model.roundId+':'+model.phase+':'+identity.id;
    const locked=mode==='local'&&!ended&&unlocked!==key;
    $('handoff').classList.toggle('hide',!locked);
    $('word-setup').classList.toggle('hide',locked||!choosing||!author);
    $('board-area').classList.toggle('hide',locked||(choosing&&author));
    if(locked){text('handoff-title','Passe para '+nameOf(identity.id));text('handoff-text',choosing?'A outra pessoa não deve ver a palavra escolhida.':'Agora é sua vez de descobrir. A palavra já está escondida.');$('secret-word').value='';$('category').value='';clearSecret();}
    else if(choosing&&author){clearSecret();}
    else{
      text('turn-message',choosing?nameOf(model.authorId)+' está escolhendo a palavra…':ended?model.outcome==='won'?'A palavra foi descoberta!':'As tentativas acabaram.':author?'Acompanhe os palpites da turma.':model.turnId===identity.id?'Sua vez! Escolha uma letra.':'Vez de '+nameOf(model.turnId)+'.');
      text('category-label',model.category||'Aguardando palavra');
      const errors=model.wrongLetters?.length||0;const max=model.maxErrors||6;
      text('errors-label',errors+' de '+max+' erros');$('hangman').setAttribute('aria-label',errors+' de '+max+' erros');
      document.querySelectorAll('[data-part]').forEach(part=>part.classList.toggle('hide',Number(part.dataset.part)>errors));
      const masked=model.maskedWord||[];
      $('word-display').replaceChildren(...masked.map(letter=>{const span=el('span','word-letter'+(letter!==null&&!/[A-ZÀ-Ü]/i.test(letter)?' separator':''),letter===null?'':letter);span.setAttribute('aria-label',letter===null?'Letra escondida':letter===' '?'Espaço':letter);return span;}));
      const guessed=new Set(model.guessedLetters||[]),wrong=new Set(model.wrongLetters||[]);
      for(const [letter,button]of keys){const used=guessed.has(letter);button.disabled=!connected||model.phase!=='guessing'||model.turnId!==identity.id||used;button.classList.toggle('hit',used&&!wrong.has(letter));button.classList.toggle('miss',wrong.has(letter));button.setAttribute('aria-label',letter+(used?(wrong.has(letter)?', não está na palavra':', acertou'):', escolher letra'));}
      $('letter-keyboard').classList.toggle('hide',choosing||author);
      text('keyboard-help',choosing?'Aguarde a escolha da palavra.':ended?'A última palavra permanece aqui para conferir.':author?'Você não participa dos palpites nesta rodada.':'Use os botões de A a Z. Acentos e Ç são reconhecidos pela letra base.');
      $('author-secret').classList.toggle('hide',!author||ended||mode==='local');text('author-word',author&&!ended&&mode!=='local'?model.word||'':'');
    }
    $('score-list').replaceChildren(...model.players.map(player=>{const row=el('li','');row.append(el('span','',player.name),el('strong','',(player.score||0)+' pts'));return row;}));
    if(ended)renderEnding();else{cancelEnding(true);$('result-dialog').close();$('reopen-result').classList.add('hide');}
  }
  renderButtons();
}
function clearSecret(){text('author-word','');$('author-secret').classList.add('hide');$('word-display').replaceChildren();$('letter-keyboard').classList.add('hide');}
function renderButtons(){
  const online=model?.players?.filter(p=>p.online).length||0;
  const ready=connected&&Boolean(roomCode);for(const id of ['copy-code','copy-link','share-link'])$(id).disabled=!ready;
  const players=(model?.players||[]).filter(player=>!player.left),own=players.find(player=>player.id===identity?.id),confirmed=players.filter(player=>player.online&&player.ready).length,onlineMode=mode==='online';
  $('ready-toggle').closest('.lobby-ready').classList.toggle('hide',!onlineMode);
  $('ready-toggle').disabled=!onlineMode||!connected||model?.phase!=='lobby'||!own?.online||Boolean(pendingConfig);
  $('ready-toggle').setAttribute('aria-pressed',String(Boolean(own?.ready&&own.online)));text('ready-toggle',own?.ready&&own.online?'Pronto ✓':'Estou pronto');
  text('ready-count',players.length?confirmed+' de '+players.length+' jogadores prontos':'Aguardando participantes…');
  $('start').disabled=!connected||!leader()||online<2||Boolean(pendingConfig)||model?.phase!=='lobby'||onlineMode&&players.some(player=>!player.online||!player.ready);
  text('start-hint',!connected?'Reconectando à sala…':pendingConfig?'Salvando as regras da partida…':players.length<2?'Aguardando pelo menos duas pessoas.':players.some(player=>!player.online)?'Aguarde os participantes voltarem à sala.':onlineMode&&confirmed<players.length?'Cada pessoa precisa confirmar que está pronta.':leader()?'Todos prontos. Você pode iniciar a partida.':'Todos prontos. Aguardando o líder iniciar a partida.');
  $('create-button').disabled=$('join-button').disabled=connecting;
  $('submit-word').disabled=!connected||model?.phase!=='choosing'||model.authorId!==identity?.id;
  $('next').disabled=!connected||(room?!leader():false);
}
function cancelEnding(reset=false){clearTimeout(endingTimer);clearTimeout(popupTimer);endingTimer=popupTimer=null;celebration?.remove();celebration=null;if(reset){endingKey='';resultReady=false;}}
function renderEnding(){
  const finished=model.phase==='finished',key=model.matchId+':'+model.roundId+':'+model.phase;
  text('result-title',finished?'Ranking final':model.outcome==='won'?'Palavra descoberta!':'Fim das tentativas');text('result-word',model.word||'');
  text('result-description',finished?'Confira o placar da partida.':model.outcome==='won'?'A turma descobriu a palavra antes dos seis erros.':mode==='solo'?'As seis tentativas acabaram. Você pode continuar na próxima palavra.':'Quem escolheu a palavra ganhou 3 pontos.');
  const ranking=model.ranking||[...model.players].sort((a,b)=>b.score-a.score).map((p,i)=>({...p,rank:i+1}));
  $('ranking').replaceChildren(...ranking.map((player,index)=>{const row=el('li','');row.append(el('span','rank',(player.rank||index+1)+'º'),el('span','rank-name',player.name),el('strong','',(player.score||0)+' pts'));return row;}));
  text('next',finished?'Jogar novamente':'Próxima palavra');text('next-hint',room&&!leader()?'Aguardando o líder continuar.':finished?'Comece outra partida com a mesma turma.':'Quem escolhe a palavra muda na próxima rodada.');
  $('reopen-result').classList.toggle('hide',!resultReady);
  if(endingKey===key)return;
  cancelEnding();endingKey=key;resultReady=false;
  endingTimer=setTimeout(()=>{
    if(!model||!['result','finished'].includes(model.phase)||document.hidden){endingKey='';return;}
    celebration=el('div','pm-celebration '+(model.outcome==='won'?'pm-win':'pm-loss'));celebration.setAttribute('role','status');celebration.append(el('span','pm-emblem',model.outcome==='won'?'★':'◇'),el('strong','',model.outcome==='won'?'Palavra descoberta!':'A palavra era '+(model.word||'')));document.body.append(celebration);
    popupTimer=setTimeout(()=>{celebration?.remove();celebration=null;if(!model||!['result','finished'].includes(model.phase))return;resultReady=true;$('reopen-result').classList.remove('hide');if(!document.hidden&&!$('result-dialog').open)$('result-dialog').showModal();},window.PrismaFeedback?.celebrationMs ?? 2000);
  },window.PrismaFeedback?.lastMoveMs ?? 1400);
}
function closeSession(leave=true){
  ++sessionGeneration;cancelEnding(true);unlocked='';
  room?.close({leave});room=null;engine=null;model=null;identity=null;roomCode='';connected=false;connecting=false;pendingConfig=null;configSent=false;
  $('secret-word').value='';$('category').value='';clearSecret();$('result-dialog').close();$('exit-dialog').close();$('reopen-result').classList.add('hide');$('retry').classList.add('hide');text('connection-status','');notice('');
}
function exit(){closeSession();show('menu');}
async function copy(value, success='Link copiado!'){
  try{
    await navigator.clipboard.writeText(value);
    $('invite-feedback').textContent=success;
  }catch{
    $('invite-feedback').textContent='Cópia automática indisponível.';
    window.prompt('Copie e compartilhe:',value);
  }
}
function submitWord(){
  const word=$('secret-word').value.normalize('NFC').trim().replace(/\s+/g,' '),category=$('category').value.trim(),normal=plain(word);
  if(word.length>24 || !/^[A-Z]+(?:[ -][A-Z]+)*$/.test(normal) || normal.replace(/[^A-Z]/g,'').length<2){notice('Use uma palavra de 2 a 24 letras, com espaços ou hífens entre palavras.',true);return false;}
  if(category.length>32){notice('A categoria deve ter até 32 caracteres.',true);return false;}
  const accepted=send('set-word',{word,category});
  if(accepted&&!room){$('secret-word').value='';$('category').value='';}
  return accepted;
}
function openJoin(value=''){
  $('join-code').value=value;
  $('code-field').classList.toggle('hide',Boolean(value));
  $('join-code').required=!value;
  text('join-badge','Convite: '+value);
  $('join-badge').classList.toggle('hide',!value);
  show('join');
}
const keys=new Map();
for(const letter of LETTERS){const button=el('button','',letter);button.type='button';button.disabled=true;button.onclick=()=>send('guess',{letter});keys.set(letter,button);$('letter-keyboard').append(button);}
$('online-menu').onclick=()=>setup('online');$('solo-menu').onclick=()=>setup('solo');$('local-menu').onclick=()=>setup('local');$('join-menu').onclick=()=>openJoin();
$('setup-form').onsubmit=event=>{event.preventDefault();const name=$('name').value.trim(),rounds=Number($('rounds').value);if(!name){notice('Informe seu nome.',true);return;}try{localStorage.setItem('prisma_player_name',name);}catch{}if(mode==='online')openRoom(name,'',null,{rounds,mode:'online'});else startLocal(name,mode==='local'?$('name-two').value.trim()||'Jogador 2':'',rounds);};
$('join-form').onsubmit=event=>{event.preventDefault();const code=$('join-code').value.trim().toLowerCase();if(!/^forca-[a-z0-9]{7}$/.test(code)){notice('Confira o código: forca- seguido de sete letras ou números.',true);return;}openRoom($('join-name').value.trim(),code,readHangmanSession(code));};
$('word-form').onsubmit=event=>{event.preventDefault();submitWord();};
$('handoff-ready').onclick=()=>{if(!model)return;unlocked=model.roundId+':'+model.phase+':'+identity.id;render();};
$('ready-toggle').onclick=()=>{const own=model?.players.find(player=>player.id===identity?.id);if(mode==='online'&&connected&&model?.phase==='lobby'&&own?.online)send('ready',{ready:!own.ready});};
$('start').onclick=()=>send('start');$('next').onclick=()=>{const finished=model?.phase==='finished';if(send(finished?'rematch':'next')&&finished&&!room)send('start');};
$('copy-code').onclick=()=>{if(connected&&roomCode)copy(roomCode,'Código copiado!');};$('copy-link').onclick=()=>{if(connected&&roomCode)copy(link());};
$('share-link').onclick=async()=>{
  if(!connected||!roomCode)return;
  const invitation={title:'Forca · Prisma',text:'Vamos jogar Forca?',url:link(),copy};
  if(window.PrismaInvite?.share)await window.PrismaInvite.share(invitation);
  else await copy(invitation.url);
};
$('retry').onclick=()=>{if(room)room.reconnect();else if(lastAttempt)openRoom(lastAttempt.name,lastAttempt.code,lastAttempt.saved,lastAttempt.config);};
$('see-word').onclick=()=>$('result-dialog').close();$('reopen-result').onclick=()=>{if(model&&['result','finished'].includes(model.phase))$('result-dialog').showModal();};
document.querySelectorAll('.leave').forEach(button=>button.onclick=()=>{if(model&&!['lobby','finished'].includes(model.phase))$('exit-dialog').showModal();else exit();});$('confirm-exit').onclick=exit;$('cancel-exit').onclick=()=>$('exit-dialog').close();
document.querySelectorAll('.back-menu').forEach(button=>button.onclick=()=>{if(navReady&&navIndex>0)history.back();else show('menu');});
function theme(){const dark=(document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark';$('meta-theme').content=dark?'#181817':'#faf8f3';}
document.querySelectorAll('.theme-toggle').forEach(button=>button.onclick=()=>{const dark=(document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark';document.documentElement.dataset.theme=dark?'light':'dark';try{localStorage.setItem('prisma_theme',dark?'light':'dark');}catch{}theme();});theme();
try{const name=localStorage.getItem('prisma_player_name')||'';$('name').value=$('join-name').value=name.slice(0,20);}catch{}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(mode==='local'&&model){unlocked='';$('secret-word').value='';$('category').value='';render();}}else{room?.resume?.();if(model&&['result','finished'].includes(model.phase))renderEnding();}});addEventListener('pageshow',()=>room?.resume?.());addEventListener('online',()=>room?.resume?.());
const invite=location.hash.slice(1).toLowerCase();const saved=/^forca-[a-z0-9]{7}$/.test(invite)?readHangmanSession(invite):readHangmanSession();
if(saved?.code&&(!invite||saved.code===invite))openRoom(saved.name||$('name').value,saved.code,saved);else if(/^forca-[a-z0-9]{7}$/.test(invite))openJoin(invite);
document.documentElement.classList.remove('invited');
try{const initial=screen;history.replaceState({forcaScreen:{token:navToken,index:0,id:'menu'}},'',location.pathname+location.search);navReady=true;if(initial!=='menu'){screen='menu';show(initial);}else show('menu');}catch{}
addEventListener('popstate',event=>{const state=event.state?.forcaScreen;if(!state||state.token!==navToken)return;navApplying=true;navIndex=state.index;try{if(room||engine)closeSession();show(['setup','join'].includes(state.id)?state.id:'menu');}finally{navApplying=false;}});
