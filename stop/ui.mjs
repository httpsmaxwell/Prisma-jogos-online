import {playerPresenceLabel} from '../prisma-connection.mjs';
function lobbyPresence(player){return player.left||!player.online?playerPresenceLabel(player):player.ready?'Pronto':'Aguardando confirmação';}
function lobbyStatus(label,state){
  const badge=$('room-status');
  badge.textContent=label;
  badge.dataset.state=state;
}

import {connectStop,readStopSession,clearStopSession,requiresPeer} from './online.mjs';
import {createStopVisibility} from './visibility.mjs';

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
let endingTimer=null,popupTimer=null,celebration=null,finalShown=false;
let lastConfig = '', lastEvent = '', reconnectNotice = '', sessionGeneration = 0;
let rosterSignature='', progressSignature='', reviewSignature='', reviewRound='';
let editingSettings=false,savingConfig=null,creationConfig=null;
let navReady=false,navApplying=false,navIndex=0,navRoute=null,navTrail=[];
let drawKey='',drawTimer=null;
let noticeTimer=null,renderPhase='',connectionNotice='';
const navToken=crypto.randomUUID();
const now = () => Date.now() + offset;
const roundKey = view => (view?.matchId || 'match')+':'+(view?.roundId || view?.round || 0);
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
  const saved = storage.write(ownKey,{draft,audits:pendingAudits,unseenOutings,expiredOutings,away:visibility.away});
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
    if (!['writing','review'].includes(model.phase)) { stale = true; expiredOutings++; return false; }
    auditCommand(audit);
    return true;
  });
  if (stale) notice('Uma saída foi registrada enquanto você estava fora, mas a revisão já havia terminado ao reconectar. Esse desconto não pôde ser recuperado com segurança.',true);
  if (writing() && draft?.key === key && draft.revision > (model.ownRevision || 0)) {
    command('draft',{answers:{...draft.answers},revision:draft.revision,salt:draft.salt});
  }
  persistOwn();
  renderDraftStatus();
}
function renderDraftStatus() {
  if (!model || model.phase !== 'writing') return;
  const pending = draft?.key === roundKey(model) && draft.revision > (model.ownRevision || 0);
  text('draft-status',!connected ? 'Sem conexão. Suas respostas ficam neste aparelho até reconectar, enquanto a rodada estiver aberta.'
    : model.ownRecoveryPending ? 'Recuperando suas respostas privadas após a troca de líder…'
    : pending ? 'Enviando suas respostas…' : 'Suas respostas estão salvas na sala. Os adversários veem apenas seu progresso.');
}
function reconcileOwn() {
  if (!model || !identity) return;
  loadOwn();
  const key = roundKey(model);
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
  lobbyStatus(connected?'Sala pronta':'Reconectando…',connected?'ready':'connecting');
  const recovery=model?.phase==='drawing'?'Reconectando com a turma… O sorteio será preservado.':model?.phase==='finished'?'Reconectando à sala… O resultado está preservado. Aguarde para preparar a revanche.':model?.phase==='review'?'Reconectando com a turma… A revisão continua aberta.':model?.phase==='writing'?'Reconectando com a turma… O cronômetro continua correndo.':'Reconectando com a turma… Mantenha esta tela aberta.';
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
  rosterSignature=progressSignature=reviewSignature=reviewRound='';
  identity = saved?.identity || null;code=roomCode || saved?.code || '';ownKey='';draft=null;pendingAudits=[];
  connecting=true;connected=false;
  const generation=++sessionGeneration;
  show('lobby');
  lobbyStatus('Conectando…','connecting');text('invite-feedback','');text('leader-name','Preparando a sala…');text('roster-title','Quem já chegou');$('roster').replaceChildren();text('room-event','');text('connection-status','Preparando a conexão…');text('room-code',code);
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
      if(savingConfig && view.phase==='lobby' && view.version>savingConfig.version && JSON.stringify(view.config)===savingConfig.signature){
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
    onStatus(message) { if(generation===sessionGeneration) {reconnectNotice=message;text('connection-status',connected && !message.startsWith('Um jogador')?'':message);} },
    onError(message) {
      if(generation!==sessionGeneration)return;
      connectionNotice=message;connecting=false;savingConfig=null;lobbyStatus(connected?'Sala pronta':'Não conectado',connected?'ready':'error');notice(message,true);$('create-button').disabled=$('join-button').disabled=false;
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
  text('roster-title','Quem já chegou · '+online+' online');
  const rosterKey=JSON.stringify(model.players.map(player=>[player.id,player.name,player.online,player.left,player.ready,player.id===model.leaderId,connected]));
  if(rosterSignature!==rosterKey){
  rosterSignature=rosterKey;
  const list=model.players.map(player=>{
    const item=node('li','lobby-player'+(player.online?'':' offline'));decoratePlayer(item,player.id);
    const initial=node('span','player-avatar',player.name.trim().slice(0,1).toLocaleUpperCase('pt-BR'));initial.setAttribute('aria-hidden','true');
    const info=node('div','player-info'),name=node('strong','player-name',player.name+(player.id===identity.id?' (você)':''));
    const state=node('span','player-presence'+(player.online&&player.ready?' is-ready':''),lobbyPresence(player));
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
  text('settings-summary',model.config.rounds+' rodadas · '+model.config.roundMs/1000+'s por rodada · STOP após '+model.config.stopLockMs/1000+'s · revisão sem tempo');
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
  text('filled',count+' de 12 preenchidas');
}
function renderProgress() {
  const signature=JSON.stringify([model.phase,model.players.map(player=>[player.id,player.name,player.online,player.filled])]);
  if(progressSignature===signature)return;
  progressSignature=signature;
  $('progress-list').replaceChildren(...model.players.map(player=>{
    const row=decoratePlayer(node('li',player.online?'':'offline'),player.id),name=node('span','player-name',player.name+(player.id===identity.id?' (você)':''));
    const info=node('span','player-progress'),progress=document.createElement('progress');progress.max=12;progress.value=player.filled || 0;
    progress.setAttribute('aria-label','Progresso de '+player.name);
    info.append(progress,node('span','',(player.filled || 0)+'/12'+(player.online?'':' · '+playerPresenceLabel(player))));row.append(name,info);return row;
  }));
  text('progress-title',model.phase==='writing'?'Progresso da turma':'Participantes');
}
function renderReview() {
  const container=$('review-categories'),key=roundKey(model);
  let review=container.stopReview;
  if(!review || review.key!==key || !container.children.length){
    review={key,index:0,signature:''};container.stopReview=review;reviewRound=key;
    const navigation=node('div','review-navigation');
    const label=node('label','review-picker-label','Categoria');
    const select=document.createElement('select');select.id='review-category-select';select.setAttribute('aria-label','Categoria para conferir');label.htmlFor=select.id;
    select.append(...model.categories.map((category,index)=>{const option=node('option','',category.label);option.value=String(index);return option;}));
    const controls=node('div','review-step-controls');
    const previous=node('button','sec','← Anterior'),next=node('button','sec','Próxima →'),counter=node('span','review-counter');
    previous.type=next.type='button';
    const heading=node('h3','review-category-title');
    const answers=node('div','review-answer-list');
    const legend=node('p','review-legend');
    for(const [state,label]of [['exclusive','10 exclusiva'],['repeated','5 repetida'],['invalid','0 inválida'],['disputed','Em votação']])legend.append(node('span','review-key review-key-'+state,label));
    const change=index=>{review.index=Math.max(0,Math.min(model.categories.length-1,index));review.signature='';renderReview();};
    select.onchange=()=>change(Number(select.value));previous.onclick=()=>change(review.index-1);next.onclick=()=>change(review.index+1);
    controls.append(previous,counter,next);navigation.append(label,select,controls);container.replaceChildren(navigation,legend,heading,answers);
    Object.assign(review,{select,previous,next,counter,heading,answers,legend});
  }
  const category=model.categories[review.index];if(!category)return;
  text('review-title',model.phase==='review'?'Vamos conferir?':'Respostas da rodada');
  text('review-help',model.phase==='review'?'Compare uma categoria por vez. Conteste uma resposta para abrir a votação. Os pontos são provisórios até o fim da revisão.':'Confira as respostas e os pontos de cada categoria. Os descontos por saída aparecem no resultado da rodada.');
  $('review-title').hidden=model.phase!=='review';
  if(review.legend)review.legend.hidden=model.phase!=='review';
  review.select.title=category.label;
  review.select.value=String(review.index);review.previous.disabled=review.index===0;review.next.disabled=review.index>=model.categories.length-1;
  review.counter.textContent=(review.index+1)+' de '+model.categories.length;review.heading.textContent=category.label;
  const signature=JSON.stringify([connected,model.phase,category.id,(model.answers || []).filter(answer=>answer.categoryId===category.id),model.players.map(player=>[player.id,player.name])]);
  if(review.signature===signature)return;
  review.signature=signature;reviewSignature=signature;
  const active=document.activeElement?.dataset.voteKey;
  review.answers.replaceChildren();renderCategoryRows(review.answers,category);
  if(active)[...review.answers.querySelectorAll('[data-vote-key]')].find(item=>item.dataset.voteKey===active)?.focus();
}
function renderCategoryRows(container,category) {
  const names=new Map(model.players.map(player=>[player.id,player.name]));
  const answers=(model.answers || []).filter(item=>item.categoryId===category.id);
  for(const answer of answers){
    const voting=model.phase==='review';
    const state=voting && answer.disputed?'disputed':!answer.basicValid || !answer.valid?'invalid':answer.repeated?'repeated':'exclusive';
    const row=node('article','review-answer answer-'+state),heading=node('div','review-answer-heading');
    decoratePlayer(row,answer.playerId);
    const player=node('strong','review-player-name',(names.get(answer.playerId) || 'Jogador')+(answer.playerId===identity.id?' · você':''));
    const points=node('span','review-points',(answer.points ?? 0)+' pts');
    heading.append(player,points);row.append(heading,node('p','review-answer-text',answer.text || 'Sem resposta'));
    const status=state==='disputed'?'Em votação':state==='invalid'?'Inválida':state==='repeated'?'Repetida':'Exclusiva';
    row.append(node('strong','review-answer-status',status+(voting?' · pontuação provisória':'')));
    const note=!answer.basicValid ? !answer.text?.trim()?'Nenhuma resposta enviada.':'Não começa com a letra '+model.letter+'.'
      : answer.disputed ? (answer.votes?.valid || 0)+' voto(s) a favor · '+(answer.votes?.invalid || 0)+' contra'+(!voting?' · votação encerrada':'')
      : answer.repeated ? 'Outra pessoa deu a mesma resposta.' : 'Ninguém repetiu esta resposta.';
    row.append(node('p','review-answer-note',note));
    if(voting && answer.basicValid){
      const actions=node('div','vote-actions');
      if(!answer.disputed && answer.playerId!==identity.id){
        const challenge=node('button','sec vote-challenge','Contestar resposta');challenge.type='button';challenge.disabled=!connected;
        challenge.dataset.voteKey=answer.playerId+':'+category.id+':dispute';challenge.onclick=()=>command('dispute',{playerId:answer.playerId,categoryId:category.id});actions.append(challenge);
      }else if(answer.disputed && answer.playerId!==identity.id){
        for(const [valid,label]of [[true,'✓ Válida'],[false,'× Inválida']]){
          const vote=node('button','sec '+(valid?'vote-valid':'vote-invalid')+(answer.myVote===valid?' active':''),label);vote.type='button';vote.disabled=!connected;
          vote.setAttribute('aria-pressed',String(answer.myVote===valid));vote.dataset.voteKey=answer.playerId+':'+category.id+':'+valid;
          vote.onclick=()=>command('vote',{playerId:answer.playerId,categoryId:category.id,valid});actions.append(vote);
        }
        if(answer.myVote!==null && answer.myVote!==undefined)actions.append(node('span','review-answer-note','Seu voto: '+(answer.myVote?'válida':'inválida')+'. Você pode alterar enquanto a revisão estiver aberta.'));
      }else actions.append(node('span','review-answer-note','A turma avalia sua resposta. Você não vota nela.'));
      row.append(actions);
    }
    container.append(row);
  }
  if(!answers.length)container.append(node('p','review-answer-note','Aguardando as respostas desta categoria…'));
}
function renderResults() {
  $('result-rows').replaceChildren(...(model.roundResults || []).map(result=>{
    const row=decoratePlayer(document.createElement('tr'),result.playerId),player=model.players.find(item=>item.id===result.playerId);
    row.append(node('td','',player?.name || 'Jogador'),node('td','',result.points),node('td',result.penalty?'negative':'',result.penalty ? '−'+Math.abs(result.penalty) : '0'),node('td',result.total<0?'negative':'',result.total),node('td','',player?.score ?? 0));
    ['Jogador','Respostas','Desconto','Nesta rodada','Total acumulado'].forEach((label,index)=>row.children[index].dataset.label=label);return row;
  }));
  $('next-round').classList.toggle('hide',model.phase==='finished');
  text('next-round',model.round>=model.config.rounds?'Ver ranking final':'Próxima rodada');
  text('next-hint',model.phase==='finished'?'Partida encerrada.':leader()?'Quando todos terminarem de conferir, avance para continuar.':'Aguardando o líder continuar a partida.');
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
function renderButtons() {
  const online=model?.players?.filter(player=>player.online).length || 0;
  const players=(model?.players||[]).filter(player=>!player.left),own=players.find(player=>player.id===identity?.id),confirmed=players.filter(player=>player.online&&player.ready).length,configuring=Boolean(creationConfig||savingConfig);
  $('ready-toggle').disabled=!connected||model?.phase!=='lobby'||!own?.online||configuring;
  $('ready-toggle').setAttribute('aria-pressed',String(Boolean(own?.ready&&own.online)));text('ready-toggle',own?.ready&&own.online?'Pronto ✓':'Estou pronto');
  text('ready-count',players.length?confirmed+' de '+players.length+' jogadores prontos':'Aguardando participantes…');
  $('start').disabled=!connected || !leader() || players.length<2 || players.some(player=>!player.online||!player.ready) || model?.phase!=='lobby' || configuring;
  text('start-hint',!model?'Preparando a sala…':!connected?'Reconectando à sala…':configuring?'Salvando as regras da partida…':players.length<2?'Aguardando pelo menos duas pessoas.':players.some(player=>!player.online)?'Aguarde os participantes voltarem à sala.':confirmed<players.length?'Cada pessoa precisa confirmar que está pronta.':leader()?'Todos prontos. Você pode iniciar a partida.':'Todos prontos. Aguardando o líder iniciar a partida.');
  $('review-finish').hidden=model?.phase!=='review';
  $('finish-review').classList.toggle('hide',!leader());
  $('finish-review').disabled=!connected || !leader() || model?.phase!=='review';
  text('finish-review-hint',!connected?'Reconectando à sala. A revisão não tem limite de tempo.':leader()?'Encerre quando todos terminarem de avaliar. Isso confirma os pontos da rodada.':'Sem limite de tempo. Aguarde o líder encerrar a revisão.');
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
  text('phase-label',active?'Preencha as categorias':review?'Revisão e votação':model.phase==='finished'?'Partida encerrada':'Rodada encerrada');
  if(active){
    const unlock=Math.max(0,Math.ceil((model.stopUnlockAt-now())/1000));
    $('stop').disabled=!connected || unlock>0 || remaining<=0;
    text('stop-hint',remaining<=0?'Tempo encerrado. Aguardando sincronização.':unlock?'Liberado em '+unlock+'s':'Qualquer pessoa pode encerrar a rodada.');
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
  pendingAudits.push(audit);persistOwn();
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
  if(expiredOutings)notice('Saída detectada enquanto você estava fora. A revisão terminou antes da sincronização e '+expiredOutings+' desconto(s) não puderam ser recuperados.',true);
  else if(unseenOutings)notice('Saídas: '+unseenOutings+' · desconto de '+(unseenOutings*2)+' pontos'+(connected?'.':' · envio pendente.'),true);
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
  ownKey='';code='';draft=null;fieldMap=new Map();fieldKey='';pendingAudits=[];visibility.restore(false);unseenOutings=expiredOutings=0;
  $('answer-fields').replaceChildren();$('review-categories').replaceChildren();
  for(const id of ['exit-dialog','result-dialog'])if($(id).open)$(id).close();
  $('reopen-result').classList.add('hide');$('retry').classList.add('hide');text('connection-status','');notice('');
  try{history.replaceState(history.state,'',location.pathname+location.search);}catch{}
}
function goMenu(){leaveSession();show('menu');}
function writeConfig(config){
  $('rounds').value=config.rounds;$('round-seconds').value=config.roundMs/1000;
  $('lock-seconds').value=config.stopLockMs/1000;
}
function readConfig(){
  return {rounds:Number($('rounds').value),roundMs:Number($('round-seconds').value)*1000,stopLockMs:Number($('lock-seconds').value)*1000};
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
  savingConfig={signature:JSON.stringify(config),version:model.version};renderButtons();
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
  if(config.stopLockMs>=config.roundMs){notice('O STOP precisa ser liberado antes do fim da rodada.',true);return;}
  if(editingSettings){saveConfiguration(config);return;}
  if(!connecting){creationConfig=config;connect($('player-name').value.trim());}
};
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
$('ready-toggle').onclick=()=>{const own=model?.players.find(player=>player.id===identity?.id);if(connected&&model?.phase==='lobby'&&own?.online)command('ready',{ready:!own.ready});};
$('start').onclick=()=>{if(leader())command('start');};
$('finish-review').onclick=()=>{if(leader() && model?.phase==='review')command('finish-review');};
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
  if(model && model.phase!=='lobby' && model.phase!=='finished')$('exit-dialog').showModal();else goMenu();
});
$('confirm-exit').onclick=goMenu;$('cancel-exit').onclick=()=>$('exit-dialog').close();
$('see-results').onclick=()=>$('result-dialog').close();$('reopen-result').onclick=()=>{if(model?.phase==='finished')$('result-dialog').showModal();};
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
