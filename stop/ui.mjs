import {playerPresenceLabel,connectionStatusText} from '../prisma-connection.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';
const colorLobbyPlayer=createLobbyPlayerColors();
const lobbyPresence=playerPresenceLabel;
function lobbyStatus(label,state){
  const badge=$('room-status');
  badge.textContent=label;
  badge.dataset.state=state;
}

import {connectStop,readStopSession,clearStopSession,requiresPeer} from './online.mjs';
import {createStopVisibility} from './visibility.mjs';
import {CATEGORIES,ROUND_CATEGORY_COUNT} from './categories.mjs';

const $ = id => document.getElementById(id);
const screens = ['menu','setup','join','lobby','game'];
const storage = {
  read(key, fallback = null) { try { return JSON.parse(sessionStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; } },
  write(key,value) { try { sessionStorage.setItem(key,JSON.stringify(value)); return true; } catch { return false; } },
  remove(key) { try { sessionStorage.removeItem(key); } catch {} },
};
let room = null, model = null, identity = null, code = '', connected = false, connecting = false;
let offset = 0, fieldKey = '', ownKey = '', draft = null, fieldMap = new Map();
let pendingAudits = [], unseenOutings = 0, expiredOutings = 0, flushTimer = null, finalKey = '';
let lastAttempt = null;
let penaltyDetails = {key:'',expired:0};
let endingTimer=null,popupTimer=null,celebration=null,finalShown=false;
let lastConfig = '', lastEvent = '', reconnectNotice = '', sessionGeneration = 0;
let rosterSignature='', progressSignature='';
let editingSettings=false,savingConfig=null,creationConfig=null;
let navReady=false,navApplying=false,navIndex=0,navRoute=null,navTrail=[];
let drawKey='',drawTimer=null;
let noticeTimer=null,renderPhase='',connectionNotice='';
const navToken=crypto.randomUUID();
const now = () => Date.now() + offset;
const roundKey = view => (view?.matchId || 'match')+':'+(view?.roundId || view?.round || 0);
const configSignature = config => JSON.stringify([
  Number(config?.rounds),Number(config?.roundMs),Number(config?.stopLockMs),
  config?.categoryMode==='custom'?'custom':'random',
  config?.categoryMode==='custom' && Array.isArray(config?.categoryIds)?[...config.categoryIds].sort():[],
]);
const me = () => model?.players?.find(player => player.id === identity?.id);
const leader = () => identity?.id === model?.leaderId;
const text = (id,value) => { if ($(id).textContent !== String(value ?? '')) $(id).textContent = value ?? ''; };
const show = id => {
  screens.forEach(screen => $(screen).classList.toggle('hide',screen !== id));
  document.querySelector('main').classList.toggle('playing',id === 'game');
  trackNavigation(id);
};
const node = (tag,className,value = '') => { const element=document.createElement(tag);element.className=className;element.textContent=value;return element; };
const writing = () => Boolean(model?.phase === 'writing' && now() < model.deadline);
const visibility = createStopVisibility({active:() => writing() && Boolean(identity?.id && code),onExit:queueOuting,onReturn:notifyReturn});
const link = () => location.origin+location.pathname+'#'+code;
function notice(message,warning = false) {
  clearTimeout(noticeTimer);noticeTimer=null;
  text('notice',message);
  $('notice').classList.toggle('hide',!message);
  $('notice').classList.toggle('warning',warning);
  if(message && !warning)noticeTimer=setTimeout(()=>notice(''),3500);
}
function persistOwn() {
  if (!ownKey) return;
  const saved = storage.write(ownKey,{draft,audits:pendingAudits,unseenOutings,expiredOutings,penaltyDetails,away:visibility.away});
  if (!saved && draft && writing()) text('draft-status','O navegador bloqueou o armazenamento local. Mantenha esta página aberta para preservar suas respostas.');
}
function loadOwn() {
  if (!identity?.id || !code) return;
  const next = 'prisma_stop_own_'+code+'_'+identity.id;
  if (ownKey === next) return;
  ownKey = next;
  const saved = storage.read(ownKey,{});
  draft = saved.draft && typeof saved.draft === 'object' ? saved.draft : null;
  pendingAudits = Array.isArray(saved.audits) ? saved.audits.filter(audit => typeof audit?.eventId === 'string') : [];
  unseenOutings = Number.isSafeInteger(saved.unseenOutings) ? saved.unseenOutings : 0;
  expiredOutings = Number.isSafeInteger(saved.expiredOutings) ? saved.expiredOutings : 0;
  penaltyDetails = typeof saved.penaltyDetails?.key==='string' && Number.isSafeInteger(saved.penaltyDetails.expired) && saved.penaltyDetails.expired>=0 ? saved.penaltyDetails : {key:draft?.key || '',expired:expiredOutings};
  visibility.restore(saved.away);
}
function command(type,extra = {}) {
  if (!room || !connected) return false;
  return room.send({type,...(model ? {round:model.round,matchId:model.matchId,roundId:model.roundId} : {}),...extra}) !== false;
}
function auditCommand(audit) {
  return command('outing',{round:audit.round,matchId:audit.matchId,roundId:audit.roundId,eventId:audit.eventId,at:audit.at});
}
function flush() {
  clearTimeout(flushTimer);
  if (!connected || !model || !identity) return;
  const key = roundKey(model);
  const acknowledgements = new Set(model.ownOutingIds || []);
  let stale = false;
  pendingAudits = pendingAudits.filter(audit => {
    if (audit.key !== key) { stale = true; expiredOutings++; return false; }
    if (acknowledgements.has(audit.eventId)) return false;
    if (!['writing','review'].includes(model.phase)) { stale = true; expiredOutings++;penaltyDetails.expired++;return false; }
    auditCommand(audit);
    return true;
  });
  if(stale)renderPenaltyStatus();
  if (writing() && draft?.key === key && draft.revision > (model.ownRevision || 0)) {
    command('draft',{answers:{...draft.answers},revision:draft.revision,salt:draft.salt});
  }
  persistOwn();
  renderDraftStatus();
}
function renderDraftStatus() {
  const visible=model?.phase==='writing';
  $('draft-status').hidden=!visible;
  renderPenaltyStatus();
  if(!visible)return;
  const pending = draft?.key === roundKey(model) && draft.revision > (model.ownRevision || 0);
  text('draft-status',!connected ? 'Sem conexão. Suas respostas ficam neste aparelho até reconectar, enquanto a rodada estiver aberta.'
    : model.ownRecoveryPending ? 'Recuperando suas respostas privadas após a troca de líder…'
    : pending ? 'Enviando suas respostas…' : 'Suas respostas estão salvas na sala. Os adversários veem apenas seu progresso.');
}
function renderPenaltyStatus() {
  const visible=Boolean(model&&identity&&['writing','review','results','finished'].includes(model.phase));
  const parts=[];
  if(visible){
    const key=roundKey(model);
    const confirmed=Math.max(0,Number(me()?.roundPenalty)||0);
    const accepted=new Set(model.ownOutingIds || []);
    const pending=new Set(pendingAudits.filter(audit=>audit.key===key&&!accepted.has(audit.eventId)).map(audit=>audit.eventId)).size;
    if(confirmed)parts.push('Desconto nesta rodada: −'+confirmed+' pontos por saída da tela.');
    if(pending)parts.push('−'+(pending*2)+' pontos por saída aguardando confirmação.');
    if(penaltyDetails.key===key&&penaltyDetails.expired)parts.push('Há desconto por saída que não foi confirmado antes do fim da revisão.');
  }
  text('penalty-status',parts.join(' '));
  $('penalty-status').hidden=!parts.length;
  $('writing-status').hidden=!visible||(!parts.length&&model.phase!=='writing');
}
function reconcileOwn() {
  if (!model || !identity) return;
  loadOwn();
  const key = roundKey(model);
  if(penaltyDetails.key!==key)penaltyDetails={key,expired:0};
  const revision = Number.isSafeInteger(model.ownRevision) ? model.ownRevision : 0;
  if (draft?.key !== key || (!model.ownRecoveryPending && revision >= (draft?.revision || 0))) {
    draft = {key,revision,answers:{...(model.ownAnswers || {})},salt:model.ownSalt || (draft?.key===key && draft.salt) || crypto.randomUUID()};
  }
  // Acknowledged audits are removed even if the transport has not sent its onConnection callback yet.
  const accepted = new Set(model.ownOutingIds || []);
  pendingAudits = pendingAudits.filter(audit => audit.key !== key || !accepted.has(audit.eventId));
  persistOwn();
}
function connectionRecovered(){
  if(connectionNotice && $('notice').textContent===connectionNotice)notice('');
  connectionNotice='';
}
function setConnection(value) {
  connected = Boolean(value);
  $('retry').classList.toggle('hide',connected || !room);
  lobbyStatus(connected?'Sala pronta':connectionNotice?'Não conectado':model?'Reconectando…':'Conectando…',connected?'ready':connectionNotice?'error':'connecting');
  const recovery=connectionNotice?'':connectionStatusText('Reconectando…',{confirmed:Boolean(model)});
  text('connection-status',!room ? '' : connected ? '' : recovery);
  $('copy-link').disabled = !code || !connected;
  $('share-link').disabled=$('copy-code').disabled=!code || !connected;
  if (connected) { connectionRecovered();connecting=false;flush();submitCreationConfig(); }
  if(model)render();else renderButtons();
}
function connect(name,roomCode = '',saved = null) {
  if (connecting) return;
  lastAttempt={name,roomCode,saved};
  if(requiresPeer&&typeof window.Peer!=='function'){
    notice('A conexão online ainda está carregando. Aguarde um momento e tente reconectar.',true);
    $('retry').classList.remove('hide');return;
  }
  room?.close({leave:false});
  room = null; model = null; fieldKey = ''; lastConfig=''; finalKey='';
  cancelDraw(true);
  cancelFinal(true);
  rosterSignature=progressSignature='';
  identity = saved?.identity || null;code=roomCode || saved?.code || '';ownKey='';draft=null;pendingAudits=[];
  connecting=true;connected=false;
  const generation=++sessionGeneration;
  show('lobby');
  lobbyStatus('Conectando…','connecting');text('invite-feedback','');text('leader-name','Preparando a sala…');text('roster-title','Quem já chegou');$('roster').replaceChildren();text('room-event','');text('connection-status','Conectando à sala…');text('room-code',code);
  $('copy-link').disabled=$('share-link').disabled=$('copy-code').disabled=true;
  const current = connectStop({
    Peer:window.Peer,roomCode,name,saved,
    onState(view) {
      if (generation !== sessionGeneration) return;
      if(view.removed || identity?.id && Array.isArray(view.players) && !view.players.some(player=>player.id===identity.id)){
        leaveSession(false);lastAttempt=null;show('menu');notice('O líder removeu sua participação nesta sala.',true);return;
      }
      if (Number.isFinite(view.now)) offset=view.now-Date.now();
      model=view;
      if(view.phase!=='lobby' || creationConfig && view.leaderId!==identity?.id)creationConfig=null;
      if(savingConfig && view.phase==='lobby' && view.version>savingConfig.version && configSignature(view.config)===savingConfig.signature){
        savingConfig=null;editingSettings=false;notice('Configuração salva. A sala continua aberta para a turma.');
      }
      reconcileOwn();render();flush();submitCreationConfig();
      if (!document.hidden && visibility.away) returned();
    },
    onRecovered(){if(generation===sessionGeneration)connectionRecovered();},
    onUnavailable(message) {
      if(generation!==sessionGeneration)return;
      leaveSession(false);lastAttempt=null;show('menu');notice(message,true);
    },
    onStatus(message) { if(generation===sessionGeneration) {reconnectNotice=message;text('connection-status',connected && !message.startsWith('Um jogador')?'':connectionStatusText(message,{confirmed:Boolean(model)}));} },
    onError(message) {
      if(generation!==sessionGeneration)return;
      connectionNotice=message;text('connection-status','');connecting=false;savingConfig=null;lobbyStatus(connected?'Sala pronta':'Não conectado',connected?'ready':'error');notice(message,true);$('create-button').disabled=$('join-button').disabled=false;
      renderButtons();
      $('retry').classList.toggle('hide',!room);
    },
    onRoom(value) {
      if(generation!==sessionGeneration)return;
      code=value;text('room-code',code);$('copy-link').disabled=$('share-link').disabled=$('copy-code').disabled=!connected;loadOwn();
      try {history.replaceState(history.state,'',location.pathname+location.search+'#'+code);}catch{}
    },
    onIdentity(value) { if(generation===sessionGeneration){identity=value;loadOwn();} },
    onSession(session) { if(generation===sessionGeneration && session?.identity){identity=session.identity;code=session.code || code;loadOwn();} },
    onLeadership() { if(generation===sessionGeneration && model)render(); },
    onConnection(value) { if(generation===sessionGeneration)setConnection(value); },
  });
  if(generation!==sessionGeneration){current?.close({leave:false});return;}
  room=current;
  if (room?.identity) identity=room.identity;
  if(room?.code){code=room.code;text('room-code',code);}
  loadOwn();
  if (room?.connected) setConnection(true);
}
function render() {
  if(!model || !identity)return;
  if(renderPhase!==model.phase){if(!$('notice').classList.contains('warning'))notice('');renderPhase=model.phase;}
  $('game').classList.toggle('is-writing',model.phase==='writing');
  const inLobby=model.phase==='lobby';
  const drawing=model.phase==='drawing';
  if(editingSettings && (!inLobby || !leader())){editingSettings=false;savingConfig=null;notice('A sala mudou de etapa ou de líder. A configuração foi fechada.');}
  show(inLobby?(editingSettings?'setup':'lobby'):'game');
  if(inLobby){cancelDraw(true);cancelFinal(true);$('reopen-result').classList.add('hide');renderLobby();if($('result-dialog').open)$('result-dialog').close();}
  else {
    text('round-meta','Rodada '+model.round+' de '+model.config.rounds);
    text('letter',model.letter || '—');
    $('drawing').classList.toggle('hide',!drawing);
    $('round-banner').classList.toggle('hide',drawing);
    $('round-message').classList.toggle('hide',drawing || ['results','finished'].includes(model.phase));
    $('players-progress').classList.toggle('hide',drawing);
    if(drawing)renderDraw();else cancelDraw();
    $('writing').classList.toggle('hide',model.phase!=='writing');
    const reviewVisible=['review','results','finished'].includes(model.phase),panel=$('review-panel');
    panel.classList.toggle('hide',!reviewVisible);
    if(panel.dataset.phase!==model.phase){panel.open=model.phase==='review';panel.dataset.phase=model.phase;}
    $('review-toggle').classList.toggle('hide',model.phase==='review');
    $('review').classList.toggle('hide',!reviewVisible);
    $('round-results').classList.toggle('hide',!['results','finished'].includes(model.phase));
    if(model.phase==='writing')renderFields();
    else {for(const field of fieldMap.values())field.disabled=true;if(!drawing)renderReview();}
    renderProgress();
    if(['results','finished'].includes(model.phase))renderResults();
    if(model.phase==='finished')renderFinal();
    else {cancelFinal(true);if($('result-dialog').open)$('result-dialog').close();$('reopen-result').classList.add('hide');}
  }
  renderButtons();updateClock();renderDraftStatus();
}
function decoratePlayer(element,id) {
  let hash=0;for(const char of String(id))hash=(Math.imul(hash,31)+char.charCodeAt(0))|0;
  element.dataset.playerTone=String((hash>>>0)%6);return element;
}
function renderLobby() {
  const chief=model.players.find(player=>player.id===model.leaderId);
  text('leader-name',chief ? chief.name+(leader()?' · você é o líder':' · líder da sala') : 'Escolhendo novo líder…');
  const online=model.players.filter(player=>player.online).length;
  text('roster-title',lobbyParticipantSummary(model.players));
  const rosterKey=JSON.stringify(model.players.map(player=>[player.id,player.name,player.online,player.left,player.id===model.leaderId,connected]));
  if(rosterSignature!==rosterKey){
  rosterSignature=rosterKey;
  const list=model.players.map((player,index)=>{
    const item=colorLobbyPlayer(node('li','lobby-player'+(player.online?'':' offline')),player.id,code);
    const initial=node('span','player-avatar',String(index+1));initial.setAttribute('aria-hidden','true');
    const info=node('div','player-info'),name=node('strong','player-name',player.name+(player.id===identity.id?' (você)':''));
    const state=node('span','player-presence',lobbyPresence(player));
    info.append(name,state);
    if(player.id===model.leaderId)info.append(node('small','player-leader','Líder da sala'));
    if(leader()&&!player.online&&player.id!==identity.id){const remove=node('button','sec lobby-remove','Remover');remove.type='button';remove.disabled=!connected;remove.onclick=()=>{if(connected&&model?.phase==='lobby'&&leader()&&confirm('Remover '+player.name+' da sala?'))command('remove',{playerId:player.id});};info.append(remove);}
    item.append(initial,info);return item;
  });
  $('roster').replaceChildren(...list);
  }
  const signature=JSON.stringify(model.config);
  if(signature!==lastConfig){
    lastConfig=signature;if(!editingSettings && !creationConfig && !savingConfig)writeConfig(model.config);
  }
  $('edit-settings').classList.toggle('hide',!leader());$('edit-settings').disabled=!connected || Boolean(savingConfig);
  const categorySummary=model.config.categoryMode==='custom'?'8 escolhidas pelo líder':'8 aleatórias por rodada';
  text('settings-summary',model.config.rounds+' rodadas · '+categorySummary+' · '+model.config.roundMs/1000+'s por rodada · STOP após '+model.config.stopLockMs/1000+'s · revisão sem tempo');
  const event=(model.events || []).at(-1);
  if(event && event.id!==lastEvent){
    lastEvent=event.id;
    const messages={join:' entrou na sala.',leave:' saiu da sala.',disconnect:' perdeu a conexão.',reconnect:' voltou para a sala.',leader:' assumiu a liderança.'};
    if(messages[event.type])text('room-event',(event.name || 'Uma pessoa')+messages[event.type]);
  }
}
function cancelDraw(reset=false){
  clearTimeout(drawTimer);drawTimer=null;
  if(reset){drawKey='';$('draw-strip').replaceChildren();}
}
function renderDraw(){
  const draw=model?.draw;
  if(model?.phase!=='drawing' || !draw)return;
  if(drawKey!==draw.id){
    cancelDraw();drawKey=draw.id;
    const letters=draw.letters || [],items=[];
    for(let cycle=0;cycle<5;cycle++)for(const letter of letters)items.push(node('span','draw-letter',letter));
    $('draw-strip').replaceChildren(...items);
  }
  if(drawTimer===null)animateDraw();
  updateDrawControls();
}
function animateDraw(){
  drawTimer=null;
  if(model?.phase!=='drawing' || !model.draw)return;
  const draw=model.draw,letters=draw.letters || [];
  const duration=Math.max(1,draw.endsAt-draw.startedAt);
  const progress=Math.max(0,Math.min(1,(now()-draw.startedAt)/duration));
  const reduced=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
  const target=letters.length*3+Math.max(0,letters.indexOf(draw.letter));
  const eased=reduced?1:1-Math.pow(1-progress,4);
  $('draw-strip').style.setProperty('--draw-offset',(target*72*eased)+'px');
  $('drawing').classList.toggle('draw-ready',progress>=1);
  updateDrawControls();
  if(progress<1 && !document.hidden)drawTimer=setTimeout(animateDraw,32);
}
function updateDrawControls(){
  if(model?.phase!=='drawing' || !model.draw)return;
  const ready=now()>=model.draw.endsAt,canAct=ready && connected && leader();
  const online=model.players.filter(player=>player.online).length;
  $('spin-again').disabled=!canAct;$('begin-round').disabled=!canAct || online<2;
  $('draw-actions').classList.toggle('hide',!leader());
  text('draw-result',ready?'Letra '+model.draw.letter:'Sorteando a letra…');
  text('draw-hint',!connected?'Reconectando com a turma… O sorteio será preservado.':!ready?'Aguarde a roleta parar.':online<2?'Aguardando pelo menos duas pessoas conectadas para começar. A letra escolhida será preservada.':leader()?'Use esta letra ou gire novamente. O tempo só começa quando você confirmar.':'Aguardando o líder confirmar a letra ou girar novamente.');
}
function renderFields() {
  const key=roundKey(model);
  if(fieldKey!==key){
    fieldKey=key;fieldMap=new Map();
    $('answer-fields').replaceChildren(...model.categories.map(category=>{
      const wrap=node('div','answer-field'),label=node('label','',category.label),input=document.createElement('input');
      const id='answer-'+category.id;
      label.htmlFor=id;input.id=id;input.type='text';input.name=category.id;input.maxLength=100;
      input.autocomplete='off';input.setAttribute('autocorrect','off');input.autocapitalize='words';input.spellcheck=false;
      input.setAttribute('aria-label',category.label+', com a letra '+model.letter);
      input.enterKeyHint='next';input.value=draft?.answers[category.id] || '';
      input.addEventListener('paste',event=>{event.preventDefault();notice('Digite a resposta manualmente, sem colar texto.');});
      input.addEventListener('drop',event=>event.preventDefault());
      input.addEventListener('beforeinput',event=>{
        if(!writing() || event.inputType==='insertFromPaste' || event.inputType==='insertFromDrop')event.preventDefault();
      });
      input.addEventListener('input',()=>{
        if(!writing()){input.value=draft?.answers[category.id] || '';return;}
        draft.answers[category.id]=input.value;draft.revision=Math.max(draft.revision,model.ownRevision || 0)+1;
        wrap.classList.toggle('answered',Boolean(input.value.trim()));persistOwn();updateFilled();renderDraftStatus();
        clearTimeout(flushTimer);flushTimer=setTimeout(flush,250);
      });
      input.addEventListener('compositionend',flush);
      input.addEventListener('blur',flush);
      input.addEventListener('keydown',event=>{
        if(event.key==='Enter' && !event.isComposing){
          event.preventDefault();const fields=[...fieldMap.values()],next=fields[fields.indexOf(input)+1];
          if(next)next.focus();else input.blur();flush();
        }
      });
      wrap.classList.toggle('answered',Boolean(input.value.trim()));wrap.append(label,input);fieldMap.set(category.id,input);return wrap;
    }));
  }
  const focused=document.activeElement;
  for(const [category,input]of fieldMap){
    // Preserve the focused input/caret/IME; never rebuild fields on progress snapshots.
    if(input!==focused && input.value!==(draft?.answers[category] || ''))input.value=draft?.answers[category] || '';
    input.disabled=!writing();
  }
  updateFilled();
}
function updateFilled() {
  const count=Object.values(draft?.answers || {}).filter(value=>String(value).trim()).length;
  const total=model?.categories?.length || ROUND_CATEGORY_COUNT;
  text('filled',count+' de '+total+' preenchidas');
}
function renderProgress() {
  const signature=JSON.stringify([model.phase,model.players.map(player=>[player.id,player.name,player.online,player.filled])]);
  if(progressSignature===signature)return;
  progressSignature=signature;
  $('progress-list').replaceChildren(...model.players.map(player=>{
    const row=decoratePlayer(node('li',player.online?'':'offline'),player.id),name=node('span','player-name',player.name+(player.id===identity.id?' (você)':''));
    const total=model?.categories?.length || ROUND_CATEGORY_COUNT;
    const info=node('span','player-progress'),progress=document.createElement('progress');progress.max=total;progress.value=player.filled || 0;
    progress.setAttribute('aria-label','Progresso de '+player.name);
    info.append(progress,node('span','',(player.filled || 0)+'/'+total+(player.online?'':' · '+playerPresenceLabel(player))));row.append(name,info);return row;
  }));
  text('progress-title',model.phase==='writing'?'Progresso da turma':'Participantes');
}
function renderReview() {
  const container=$('review-categories'),key=roundKey(model);
  let review=container.stopReview;
  if(!review || review.key!==key || !container.children.length){
    review={key,categories:new Map(),open:new Set()};
    container.stopReview=review;
    const overview=node('div','review-overview');
    const pending=node('p','review-pending');pending.setAttribute('role','status');
    const options=[document.createElement('option')];options[0].value='';options[0].textContent='Escolha uma categoria';
    for(const category of model.categories){
      const section=node('section','review-category'),heading=node('h3','review-category-title',category.label);
      section.id='review-category-'+category.id;
      const option=document.createElement('option');option.value=section.id;option.textContent=category.label;options.push(option);
      const answers=node('div','review-category-answers');
      section.append(heading,answers);overview.append(section);
      review.categories.set(category.id,{answers,rows:new Map()});
    }
    $('review-category-jump').replaceChildren(...options);
    container.replaceChildren(pending,overview);review.pending=pending;
  }
  const voting=model.phase==='review';
  text('review-title',voting?'Vamos conferir?':'Respostas da rodada');
  $('review-title').hidden=!voting;
  text('review-help',voting?'Veja todas as respostas. Se achar que alguma não vale, toque nela. Os pontos são confirmados no final.':'Confira os pontos confirmados. Os descontos por saída aparecem no placar.');
  $('review-category-jump').onchange=event=>{
    const target=event.currentTarget.value;
    const reduced=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(target)document.getElementById(target)?.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
  };
  const disputed=(model.answers || []).filter(answer=>answer.basicValid&&answer.disputed).length;
  const pendingText=voting?(disputed?disputed+' resposta'+(disputed===1?'':'s')+' em votação':'10 pontos por resposta diferente · 5 por repetida · 0 por inválida'):'';
  if(review.pending.textContent!==pendingText)review.pending.textContent=pendingText;
  review.pending.classList.toggle('has-disputes',voting&&disputed>0);
  review.pending.hidden=!voting;
  const active=document.activeElement?.dataset.voteKey;
  for(const category of model.categories)renderCategoryRows(review,category);
  if(active){
    const controls=[...container.querySelectorAll('[data-vote-key]')];
    const rowKey=active.slice(0,active.lastIndexOf(':'));
    const focused=controls.find(item=>item.dataset.voteKey===active)
      || controls.find(item=>item.dataset.voteKey.startsWith(rowKey+':')&&!item.disabled);
    if(focused&&focused!==document.activeElement)focused.focus({preventScroll:true});
  }
}
function renderCategoryRows(review,category) {
  const group=review.categories.get(category.id);if(!group)return;
  const names=new Map(model.players.map(player=>[player.id,player.name]));
  const answers=(model.answers || []).filter(answer=>answer.categoryId===category.id);
  const currentIds=new Set(answers.map(answer=>answer.playerId));
  for(const [id,entry]of group.rows){if(!currentIds.has(id)){entry.element.remove();group.rows.delete(id);}}
  for(const answer of answers){
    const name=names.get(answer.playerId)||'Jogador';
    const signature=JSON.stringify([model.phase,connected,identity.id,name,answer]);
    const previous=group.rows.get(answer.playerId);
    if(previous?.signature===signature)continue;
    const row=reviewAnswerRow(review,category,answer,name);
    if(previous)previous.element.replaceWith(row);else group.answers.append(row);
    group.rows.set(answer.playerId,{signature,element:row});
  }
}
function reviewAnswerRow(review,category,answer,name) {
  const voting=model.phase==='review',own=answer.playerId===identity.id;
  const state=voting&&answer.disputed?'disputed':!answer.basicValid||!answer.valid?'invalid':answer.repeated?'repeated':'exclusive';
  const canChallenge=voting&&answer.basicValid&&!answer.disputed&&!own;
  const rowKey=answer.playerId+':'+category.id;
  const row=decoratePlayer(node('article','review-answer-row answer-'+state),answer.playerId);
  const summary=node(canChallenge?'button':'div','review-answer-summary');
  const player=node('strong','review-player-name',name+(own?' · você':''));
  const response=node('span','review-answer-text',answer.text||'Sem resposta');
  const points=node('span','review-points',(answer.points??0)+' pts');
  const label=!answer.basicValid?answer.text?.trim()?'Letra diferente de '+model.letter:'Sem resposta':state==='disputed'?'Em votação':state==='repeated'?'Repetida':state==='invalid'?'Não vale':'Resposta diferente';
  const status=node('small','review-answer-status',label);
  summary.append(player,response,points,status);row.append(summary);
  if(!voting || !answer.basicValid)return row;
  if(own&&!answer.disputed)return row;
  const panel=node('div','review-answer-actions');
  if(canChallenge){
    summary.type='button';summary.disabled=!connected;summary.dataset.voteKey=rowKey+':open';
    summary.setAttribute('aria-label','Conferir resposta de '+name+' em '+category.label+': '+(answer.text||'Sem resposta'));
    const update=()=>{const open=review.open.has(rowKey);panel.hidden=!open;summary.setAttribute('aria-expanded',String(open));};
    summary.onclick=()=>{if(review.open.has(rowKey))review.open.delete(rowKey);else review.open.add(rowKey);update();};
    const actions=node('div','vote-actions');
    const challenge=node('button','sec vote-challenge','Acho que não vale');challenge.type='button';challenge.disabled=!connected;
    challenge.dataset.voteKey=rowKey+':dispute';challenge.onclick=()=>command('dispute',{playerId:answer.playerId,categoryId:category.id});
    const cancel=node('button','sec vote-cancel','Cancelar');cancel.type='button';
    cancel.onclick=()=>{review.open.delete(rowKey);update();summary.focus({preventScroll:true});};
    actions.append(challenge,cancel);panel.append(actions);update();
  }else if(answer.disputed){
    const tally=(answer.votes?.valid||0)+' vale · '+(answer.votes?.invalid||0)+' não vale';
    panel.append(node('p','review-answer-note',own?'A turma está avaliando sua resposta.':tally));
    if(!own){
      const actions=node('div','vote-actions');
      for(const [valid,label]of [[true,'Vale'],[false,'Não vale']]){
        const vote=node('button','sec '+(valid?'vote-valid':'vote-invalid')+(answer.myVote===valid?' active':''),label);
        vote.type='button';vote.disabled=!connected;vote.setAttribute('aria-pressed',String(answer.myVote===valid));
        vote.dataset.voteKey=rowKey+':'+valid;vote.onclick=()=>command('vote',{playerId:answer.playerId,categoryId:category.id,valid});actions.append(vote);
      }
      panel.append(actions);
    }
  }
  row.append(panel);return row;
}
function renderResults() {
  $('result-rows').replaceChildren(...(model.roundResults || []).map(result=>{
    const row=decoratePlayer(document.createElement('tr'),result.playerId),player=model.players.find(item=>item.id===result.playerId);
    row.append(node('td','',player?.name || 'Jogador'),node('td','',result.points),node('td',result.penalty?'negative':'',result.penalty ? '−'+Math.abs(result.penalty) : '0'),node('td',result.total<0?'negative':'',result.total),node('td','',player?.score ?? 0));
    ['Jogador','Respostas','Desconto','Nesta rodada','Total acumulado'].forEach((label,index)=>row.children[index].dataset.label=label);return row;
  }));
  $('next-round').classList.toggle('hide',model.phase==='finished');
  text('next-round',model.round>=model.config.rounds?'Ver ranking final':'Próxima rodada');
  text('next-hint',model.phase==='finished'?'Partida encerrada.':!connected?'Reconectando… Aguarde para continuar.':leader()?'Quando todos terminarem de conferir, avance para continuar.':'Aguardando o líder continuar a partida.');
}
function renderFinal() {
  const ranking=model.ranking || [];
  const winners=ranking.filter(player=>player.rank===1);
  text('winner',winners.length>1?'Empate entre '+winners.map(player=>player.name).join(', '):winners[0] ? winners[0].name+' venceu!':'Partida encerrada');
  $('final-ranking').replaceChildren(...ranking.map(player=>{
    const row=decoratePlayer(node('li',''),player.id);row.append(node('span','rank',player.rank+'º'),node('span','rank-name',player.name),node('span','rank-score',player.score+' pts'));return row;
  }));
  const online=model.players.filter(player=>player.online).length,missing=model.players.filter(player=>!player.online).map(player=>player.name);
  const waiting=missing.length?' Reconectando: '+missing.join(', ')+'.':'';
  text('rematch-hint',!connected?'Reconectando à sala para continuar com a turma.':online<2?'Aguardando pelo menos duas pessoas conectadas para a revanche.'+waiting:(leader()?'Você é o líder. Prepare uma revanche com a turma que continua na sala.':'Aguardando o líder preparar uma revanche.')+waiting);
  $('reopen-result').classList.toggle('hide',!finalShown);
  const key=model.matchId || model.roundId || 'final';
  if(finalKey!==key && !document.hidden){
    cancelFinal();finalKey=key;finalShown=false;
    const stillFinal=()=>model?.phase==='finished' && (model.matchId || model.roundId || 'final')===key;
    endingTimer=setTimeout(()=>{
      if(!stillFinal() || document.hidden){finalKey='';return;}
      const myRank=ranking.find(player=>player.id===identity?.id)?.rank;
      const outcome=myRank===1?(winners.length>1?'draw':'win'):'loss';
      celebration=node('div','pm-celebration pm-'+outcome);celebration.setAttribute('role','status');
      celebration.append(node('span','pm-emblem',outcome==='win'?'★':outcome==='draw'?'🤝':'◇'),node('strong','',outcome==='win'?'Você venceu!':outcome==='draw'?'Empate no primeiro lugar!':'A partida terminou. Boa disputa!'));
      document.body.append(celebration);
      popupTimer=setTimeout(()=>{
        celebration?.remove();celebration=null;
        if(stillFinal() && !document.hidden){finalShown=true;$('reopen-result').classList.remove('hide');if(!$('result-dialog').open)$('result-dialog').showModal();}
        else finalKey='';
      },window.PrismaFeedback?.celebrationMs ?? 2000);
    },window.PrismaFeedback?.lastMoveMs ?? 1400);
  }
}
function cancelFinal(reset=false){
  clearTimeout(endingTimer);clearTimeout(popupTimer);endingTimer=popupTimer=null;celebration?.remove();celebration=null;
  if(reset){finalKey='';finalShown=false;}
}
function unvotedReviewCount(answers = []) {
  return answers.filter(({basicValid,disputed,votes})=>basicValid && disputed && !votes?.valid && !votes?.invalid).length;
}

function reviewFinishWarning(count) {
  return count === 1 ? '1 resposta contestada ainda está sem votos.'
    : count > 1 ? count+' respostas contestadas ainda estão sem votos.'
    : 'Todas as respostas contestadas já receberam votos.';
}

function renderButtons() {
  const online=model?.players?.filter(player=>player.online).length || 0;
  const configuring=Boolean(creationConfig||savingConfig);
  $('start').disabled=!connected||!leader()||online<2||model?.phase!=='lobby'||configuring;
  text('start-hint',!model?'Preparando a sala…':!connected?'Reconectando à sala…':configuring?'Salvando as regras da partida…':online<2?'Falta pelo menos 1 jogador para iniciar.':leader()?'Todos chegaram. Toque em Iniciar partida.':'Aguardando o líder iniciar.');
  $('review-finish').hidden=model?.phase!=='review';
  $('finish-review').classList.toggle('hide',!leader());
  const canFinish = connected && leader() && model?.phase === 'review';
  $('finish-review').disabled = !canFinish;
  const unvoted = unvotedReviewCount(model?.answers);
  text('finish-review-hint',!connected?'Reconectando à sala. A revisão não tem limite de tempo.':leader()
    ? unvoted ? reviewFinishWarning(unvoted) : 'Confirme quando a turma terminar de conferir.'
    : 'Aguarde o líder confirmar os pontos. Sem limite de tempo.');
  const confirmation = $('review-confirm-dialog');
  if (confirmation.open) {
    if (!canFinish) confirmation.close();
    else {
      text('review-confirm-count',reviewFinishWarning(unvoted));
      $('review-confirm-rule').hidden = unvoted === 0;
    }
  }
  $('next-round').disabled=!connected || !leader() || model?.phase!=='results';
  $('rematch').disabled=!connected || !leader() || online<2 || model?.phase!=='finished';
  updateDrawControls();
  if(editingSettings){
    $('settings-fields').disabled=!leader() || !connected || Boolean(savingConfig);
    $('create-button').disabled=!leader() || !connected || Boolean(savingConfig);
    text('create-button',savingConfig?'Salvando…':'Salvar e voltar à sala');
  }
  if(model?.phase==='writing')updateClock();
}
function updateClock() {
  if(!model || model.phase==='lobby')return;
  if(model.phase==='drawing'){updateDrawControls();return;}
  const active=model.phase==='writing',review=model.phase==='review';
  const remaining=active?Math.max(0,Math.ceil((model.deadline-now())/1000)):0;
  $('clock').classList.toggle('hide',!active);
  text('clock',active?Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0'):'—');
  $('clock').parentElement.classList.toggle('warn',active&&remaining<=10);
  text('phase-label',active?'Preencha as categorias':review?'Confira as respostas':model.phase==='finished'?'Partida encerrada':'Rodada encerrada');
  if(active){
    const unlock=Math.max(0,Math.ceil((model.stopUnlockAt-now())/1000));
    $('stop').disabled=!connected || unlock>0 || remaining<=0;
    text('stop-hint',remaining<=0?'Tempo encerrado. Aguardando sincronização.':!connected?'Reconectando… Aguarde para apertar STOP.':unlock?'Liberado em '+unlock+'s':'Encerrar rodada');
    if(remaining<=0)for(const input of fieldMap.values())input.disabled=true;
    text('round-message',remaining<=0?'Tempo encerrado. Suas respostas estão bloqueadas.':'Use a letra '+model.letter+' no início de cada resposta.');
  }else{
    const stopper=model.players.find(player=>player.id===model.stoppedBy);
    text('round-message',model.reason==='stop' && stopper ? stopper.name+' apertou STOP. Respostas bloqueadas.':model.reason==='timeout'?'O tempo acabou. Respostas bloqueadas.':'Confira as respostas e os pontos da turma.');
  }
  if(review)text('filled','Sem limite de tempo');
  else if(['results','finished'].includes(model.phase))text('filled','Pontos confirmados');
}
function recordOuting() { visibility.hide(); }
function queueOuting() {
  unseenOutings++;
  const audit={eventId:crypto.randomUUID(),key:roundKey(model),round:model.round,matchId:model.matchId,roundId:model.roundId,at:now()};
  pendingAudits.push(audit);persistOwn();renderPenaltyStatus();
  // Send directly on pagehide too; retries keep the same eventId, so the authority only charges once.
  if(connected)auditCommand(audit);
  flush();
}
function returned() {
  if(document.hidden)return;
  visibility.show();
  room?.resume?.();
  if(model?.phase==='finished')renderFinal();
  if(model?.phase==='drawing')renderDraw();
  updateClock();
}
function notifyReturn() {
  renderPenaltyStatus();
  unseenOutings=expiredOutings=0;persistOwn();flush();
}
function leaveSession(leave=true) {
  const preserve=Boolean(leave && model && model.phase!=='lobby');
  if(leave)recordOuting(); // Explicitly leaving or navigating back during writing is also one departure.
  cancelFinal(true);
  cancelDraw(true);
  ++sessionGeneration;clearTimeout(flushTimer);connecting=false;
  room?.close({leave});room=null;connected=false;model=null;identity=null;
  editingSettings=false;savingConfig=creationConfig=null;
  if(!leave)pendingAudits=[];
  if(code && !preserve)clearStopSession(code);
  if(ownKey && !preserve && !pendingAudits.length)storage.remove(ownKey);
  $('game').classList.remove('is-writing');
  penaltyDetails={key:'',expired:0};text('penalty-status','');$('penalty-status').hidden=true;$('draft-status').hidden=true;$('writing-status').hidden=true;
  ownKey='';code='';draft=null;fieldMap=new Map();fieldKey='';pendingAudits=[];visibility.restore(false);unseenOutings=expiredOutings=0;
  $('answer-fields').replaceChildren();$('review-categories').replaceChildren();
  for(const id of ['exit-dialog','result-dialog','review-confirm-dialog'])if($(id).open)$(id).close();
  $('reopen-result').classList.add('hide');$('retry').classList.add('hide');text('connection-status','');notice('');
  try{history.replaceState(history.state,'',location.pathname+location.search);}catch{}
}
function goMenu(){leaveSession();show('menu');}
function chooseAnotherGame(event){
  if(event.defaultPrevented||event.button>0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();if(model?.phase!=='finished')return;
  const target=event.currentTarget.href;leaveSession();location.href=target;
}
function writeConfig(config){
  $('rounds').value=config.rounds;$('round-seconds').value=config.roundMs/1000;
  $('lock-seconds').value=config.stopLockMs/1000;
  const mode=config.categoryMode==='custom'?'custom':'random';
  document.querySelectorAll('input[name="category-mode"]').forEach(input=>input.checked=input.value===mode);
  const selected=new Set(mode==='custom'?(config.categoryIds || []):CATEGORIES.slice(0,ROUND_CATEGORY_COUNT).map(category=>category.id));
  document.querySelectorAll('#category-groups input[type="checkbox"]').forEach(input=>input.checked=selected.has(input.value));
  updateCategoryPicker();
}
function readConfig(){
  const categoryMode=document.querySelector('input[name="category-mode"]:checked')?.value || 'random';
  const categoryIds=categoryMode==='custom'?[...document.querySelectorAll('#category-groups input[type="checkbox"]:checked')].map(input=>input.value):[];
  return {rounds:Number($('rounds').value),roundMs:Number($('round-seconds').value)*1000,stopLockMs:Number($('lock-seconds').value)*1000,categoryMode,categoryIds};
}
function updateCategoryPicker(message=''){
  const custom=document.querySelector('input[name="category-mode"]:checked')?.value==='custom';
  const count=document.querySelectorAll('#category-groups input[type="checkbox"]:checked').length;
  $('category-picker').hidden=!custom;
  text('category-count',count+' de '+ROUND_CATEGORY_COUNT+' selecionadas');
  $('category-error').hidden=!message;
  text('category-error',message);
}
function populateCategoryPicker(){
  const groups=new Map();
  for(const category of CATEGORIES){if(!groups.has(category.group))groups.set(category.group,[]);groups.get(category.group).push(category);}
  const selectedDefaults=new Set(CATEGORIES.slice(0,ROUND_CATEGORY_COUNT).map(category=>category.id));
  $('category-groups').replaceChildren(...[...groups].map(([group,categories],index)=>{
    const section=document.createElement('details');section.className='category-group';section.open=index===0;
    const heading=document.createElement('summary');heading.textContent=group;section.append(heading);
    const options=document.createElement('div');options.className='category-options';
    for(const category of categories){
      const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span');
      input.type='checkbox';input.value=category.id;input.checked=selectedDefaults.has(category.id);name.textContent=category.label;
      input.addEventListener('change',()=>{
        if(input.checked && document.querySelectorAll('#category-groups input[type="checkbox"]:checked').length>ROUND_CATEGORY_COUNT){input.checked=false;updateCategoryPicker('Você pode escolher no máximo 8 categorias.');return;}
        updateCategoryPicker();
      });
      label.append(input,name);options.append(label);
    }
    section.append(options);return section;
  }));
  document.querySelectorAll('input[name="category-mode"]').forEach(input=>input.addEventListener('change',()=>updateCategoryPicker()));
  updateCategoryPicker();
}
function openSetup(edit=false){
  editingSettings=Boolean(edit && model?.phase==='lobby' && leader());savingConfig=null;
  $('setup-name-fields').hidden=editingSettings;$('player-name').required=!editingSettings;$('player-name').disabled=editingSettings;
  $('settings-fields').disabled=editingSettings && !connected;$('create-button').disabled=false;
  text('setup-title',editingSettings?'Configurar partida':'Partida online');
  text('create-button',editingSettings?'Salvar e voltar à sala':'Criar sala');
  text('setup-help',editingSettings?'A turma continua na sala enquanto você ajusta as regras. As mudanças só entram depois de salvar.':'Você será o líder. A turma entra por convite e a partida só começa quando você confirmar, com pelo menos duas pessoas.');
  if(editingSettings)writeConfig(model.config);
  show('setup');
}
function saveConfiguration(config){
  if(!connected || !leader() || model?.phase!=='lobby')return false;
  savingConfig={signature:configSignature(config),version:model.version};renderButtons();
  if(!command('configure',{config})){savingConfig=null;notice('Não consegui salvar a configuração. Confira a conexão e tente novamente.',true);renderButtons();return false;}
  return true;
}
function submitCreationConfig(){
  if(!creationConfig || !room || !connected || !leader() || model?.phase!=='lobby')return;
  const config=creationConfig;creationConfig=null;
  saveConfiguration(config);
}
function openJoin(invite=''){
  $('join-code').value=invite;$('code-field').classList.toggle('hide',Boolean(invite));$('join-code').required=!invite;
  text('join-badge','Convite: '+invite);$('join-badge').classList.toggle('hide',!invite);show('join');
}
async function copy(value, success='Link copiado!'){
  if(window.PrismaCopy)return window.PrismaCopy(value,{success});
  try{
    await navigator.clipboard.writeText(value);
    $('invite-feedback').textContent=success;
  }catch{
    $('invite-feedback').textContent='Cópia automática indisponível.';
    window.prompt('Copie e compartilhe:',value);
  }
}
function applyTheme(){
  const dark=(document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark';
  $('meta-theme').content=dark?'#181817':'#faf8f3';
}
document.querySelectorAll('.theme-toggle').forEach(button=>button.onclick=()=>{
  const dark=(document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark';
  document.documentElement.dataset.theme=dark?'light':'dark';try{localStorage.setItem('prisma_theme',dark?'light':'dark');}catch{}applyTheme();
});
applyTheme();matchMedia('(prefers-color-scheme:dark)').addEventListener('change',applyTheme);
let remembered='';try{remembered=localStorage.getItem('prisma_player_name') || '';}catch{}
for(const id of ['player-name','join-name']){
  $(id).value=remembered.slice(0,20);
  $(id).addEventListener('input',()=>{try{localStorage.setItem('prisma_player_name',$(id).value.trim());}catch{}});
}
$('create-menu').onclick=()=>openSetup();$('join-menu').onclick=()=>openJoin();
document.querySelectorAll('.back-menu').forEach(button=>button.onclick=()=>{if(navReady && navIndex>0)history.back();else show('menu');notice('');});
$('create-form').onsubmit=event=>{
  event.preventDefault();const config=readConfig();
  if(config.categoryMode==='custom' && config.categoryIds.length!==ROUND_CATEGORY_COUNT){const options=$('category-picker').closest('details.prisma-settings-details');if(options)options.open=true;updateCategoryPicker('Escolha exatamente 8 categorias para continuar.');const reduced=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;$('category-picker').scrollIntoView({behavior:reduced?'auto':'smooth',block:'center'});return;}
  updateCategoryPicker();
  if(config.stopLockMs>=config.roundMs){notice('O STOP precisa ser liberado antes do fim da rodada.',true);return;}
  if(editingSettings){saveConfiguration(config);return;}
  if(!connecting){creationConfig=config;connect($('player-name').value.trim());}
};
populateCategoryPicker();
$('edit-settings').onclick=()=>{if(leader() && connected && model?.phase==='lobby')openSetup(true);};
$('setup-back').onclick=()=>{
  if(editingSettings){editingSettings=false;savingConfig=null;if(navIndex>0 && navTrail[navIndex-1]?.id==='lobby')history.back();else render();}
  else if(navIndex>0 && navTrail[navIndex-1]?.id==='menu')history.back();else show('menu');
};
$('join-form').onsubmit=event=>{
  event.preventDefault();const roomCode=$('join-code').value.trim().toLowerCase();
  if(!/^stop-[a-z0-9]{7}$/.test(roomCode)){notice('Confira o código: stop- seguido de sete letras ou números.',true);return;}
  if(!connecting)connect($('join-name').value.trim(),roomCode);
};

$('start').onclick=()=>{if(leader())command('start');};
$('finish-review').onclick=()=>{
  if ($('finish-review').disabled) return;
  const unvoted = unvotedReviewCount(model.answers);
  if (!unvoted) { command('finish-review'); return; }
  text('review-confirm-count',reviewFinishWarning(unvoted));
  $('review-confirm-rule').hidden = false;
  $('review-confirm-dialog').showModal();
};
$('cancel-review-finish').onclick=()=>$('review-confirm-dialog').close();
$('confirm-review-finish').onclick=()=>{
  $('review-confirm-dialog').close();
  if (!$('finish-review').disabled) command('finish-review');
};
$('next-round').onclick=()=>{if(leader())command('next');};
$('spin-again').onclick=()=>{if(leader() && connected && model?.phase==='drawing' && now()>=model.draw?.endsAt)command('spin',{drawId:model.draw.id});};
$('begin-round').onclick=()=>{if(leader() && connected && model?.phase==='drawing' && now()>=model.draw?.endsAt)command('begin',{drawId:model.draw.id});};
$('rematch').onclick=()=>{if(leader())command('rematch');};
$('answers-form').onsubmit=event=>event.preventDefault();
$('stop').onclick=()=>{if(writing() && now()>=model.stopUnlockAt && connected){flush();command('stop');}};
$('copy-code').onclick=()=>{if(code && connected)copy(code,'Código copiado!');};$('copy-link').onclick=()=>{if(code && connected)copy(link());};
$('share-link').onclick=async()=>{
  if(!connected||!code)return;
  const invitation={title:'Stop · Prisma',text:'Vamos jogar Stop?',url:link(),copy};
  if(window.PrismaInvite?.share)await window.PrismaInvite.share(invitation);
  else await copy(invitation.url);
};
$('retry').onclick=()=>{if(room)room.reconnect();else if(lastAttempt)connect(lastAttempt.name,lastAttempt.roomCode,lastAttempt.saved);};
document.querySelectorAll('.leave-room').forEach(button=>button.onclick=()=>{
  if(model && ((model.phase!=='lobby' && model.phase!=='finished') || model.players.some(player=>player.id!==identity?.id&&!player.left)))$('exit-dialog').showModal();else goMenu();
});
$('confirm-exit').onclick=goMenu;$('cancel-exit').onclick=()=>$('exit-dialog').close();
$('see-results').onclick=()=>$('result-dialog').close();$('reopen-result').onclick=()=>{if(model?.phase==='finished')$('result-dialog').showModal();};
$('result-home').onclick=chooseAnotherGame;
document.addEventListener('visibilitychange',()=>{if(document.hidden)recordOuting();else returned();});
addEventListener('pagehide',recordOuting);addEventListener('pageshow',returned);
addEventListener('online',()=>room?.reconnect());
setInterval(updateClock,250);
setInterval(()=>{if(connected && (pendingAudits.length || writing()))flush();},2000);
const invited=location.hash.slice(1).toLowerCase();
const saved=/^stop-[a-z0-9]{7}$/.test(invited)?readStopSession(invited):null;
if(saved?.code===invited)connect(saved.name || remembered,saved.code,saved);
else if(/^stop-[a-z0-9]{7}$/.test(invited))openJoin(invited);
document.documentElement.classList.remove('stop-invite');
initNavigation();
function trackNavigation(id){
  if(!navReady || navApplying)return;
  const route={id,editing:id==='setup' && editingSettings,invite:id==='join'?$('join-code').value:'',url:location.pathname+location.search+location.hash};
  if(navRoute?.id==='setup' && navRoute.editing && id==='lobby' && navIndex>0 && navTrail[navIndex-1]?.id==='lobby'){
    navApplying=true;
    try{history.back();return;}catch{navApplying=false;}
  }
  const same=navRoute?.id===id && Boolean(navRoute?.editing)===route.editing;
  if(same && navRoute.url===route.url && (navRoute.invite || '')===route.invite)return;
  const replace=same || (navRoute?.id==='lobby' && id==='game');
  if(!replace){navIndex++;navTrail=navTrail.slice(0,navIndex);}
  navRoute=route;navTrail[navIndex]=route;
  try{history[replace?'replaceState':'pushState']({...history.state,stopScreen:{token:navToken,index:navIndex,route}},'',route.url);}
  catch{navReady=false;navIndex=0;navTrail=[];}
}
function initNavigation(){
  const initial=screens.find(id=>!$(id).classList.contains('hide')) || 'menu';
  const initialUrl=location.pathname+location.search+location.hash;
  navReady=true;navIndex=0;navRoute={id:'menu',editing:false,url:location.pathname+location.search};navTrail=[navRoute];
  try{history.replaceState({...history.state,stopScreen:{token:navToken,index:0,route:navRoute}},'',navRoute.url);}
  catch{navReady=false;return;}
  if(initial!=='menu'){
    navIndex=1;navRoute={id:initial,editing:initial==='setup' && editingSettings,invite:initial==='join'?$('join-code').value:'',url:initialUrl};navTrail.push(navRoute);
    try{history.pushState({...history.state,stopScreen:{token:navToken,index:navIndex,route:navRoute}},'',initialUrl);}
    catch{navReady=false;navIndex=0;navTrail=[];return;}
  }
  addEventListener('popstate',event=>{
    const entry=event.state?.stopScreen;if(!navReady || entry?.token!==navToken)return;
    navApplying=true;navIndex=entry.index;
    try{
      document.activeElement?.blur();const target=entry.route;
      const keepRoom=model?.phase==='lobby' && (target.id==='lobby' || target.id==='setup' && target.editing && leader());
      if(room && !keepRoom)leaveSession();
      if(keepRoom){if(target.id==='setup')openSetup(true);else{editingSettings=false;savingConfig=null;render();}}
      else if(target.id==='setup' && !target.editing)openSetup();
      else if(target.id==='join')openJoin(target.invite || '');
      else show('menu');
      const id=screens.find(value=>!$(value).classList.contains('hide')) || 'menu';
      navRoute={id,editing:id==='setup' && editingSettings,url:location.pathname+location.search+location.hash};navTrail[navIndex]=navRoute;
      try{history.replaceState({...history.state,stopScreen:{token:navToken,index:navIndex,route:navRoute}},'',navRoute.url);}
      catch{navReady=false;navIndex=0;navTrail=[];}
    }finally{navApplying=false;}
  });
}
