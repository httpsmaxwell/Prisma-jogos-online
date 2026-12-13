import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import {connectionStatusText} from '../prisma-connection.mjs';
import {connectCloudDuel,readCloudSession} from '../entre-pontos/cloud-room.mjs';
import {computerMove, other, replay, starterOf} from './game.mjs';
import {connectTable} from '../blackjack/room.mjs';
import {PEER_CONFIG} from '../tabuleiro/peer-config.mjs';
import {confetti, stopConfetti} from '../blackjack/fx.mjs';

const $ = id => document.getElementById(id);
const storage = window.prismaHostRoom('velha');
const waitingStorage = window.prismaRoomReturn('velha');
const validCode = value => /^velha-[a-z0-9]{7}$/.test(value);
const nameOf = (value, fallback) => typeof value === 'string' && value.trim() ? value.trim().slice(0,20) : fallback;
const isSymbol = value => value === 'X' || value === 'O';
const status = value => { $('lobby-status-join').textContent = value; };
const selected = group => document.querySelector(`[name="${group}"]:checked`).value;
const inviteLink = () => new URL(`#${session.code}`, location.href).href;
const screens = ['menu','setup','lobby','game'];
const labels = {local:'2 jogadores', solo:'Contra o computador', online:'Online'};

let mode, perspective, level, series, position, timer;
let session, connection, joining, connected = false, lost = false, pending = false;
let ready = [false,false];

function show(id) {
  for (const screen of screens) $(screen).classList.toggle('hide', screen !== id);
  window.PrismaEmoji?.refresh();
}
window.PrismaEmoji?.init({
  isVisible: () => !$('game').classList.contains('hide'),
  isOnline: () => mode === 'online' && !!connection?.open,
  send: m => connection?.send(m),
  getMyName: () => session?.name || 'Você',
  getPeerName: () => series?.names?.[other(perspective)] || 'Adversário',
});

let sound = true, audio;
try { sound = localStorage.getItem('velha_sound') !== '0'; } catch {}
function playSound(symbol, win) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!sound || document.hidden || !Audio || navigator.userActivation?.hasBeenActive === false) return;
  try {
    audio ||= new Audio();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const notes = win ? [392,523,659] : [symbol === 'X' ? 270 : 350];
    notes.forEach((frequency, index) => {
      const start = audio.currentTime + index * .065;
      const tone = audio.createOscillator(), volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(.0001,start);
      const policy = window.PrismaFeedback?.audio;
      const peak = Math.max(.0001,Math.min(policy?.maxPeak ?? .10,win ? policy?.resultPeak ?? .08 : policy?.actionPeak ?? .05));
      volume.gain.exponentialRampToValueAtTime(peak,start + .008);
      volume.gain.exponentialRampToValueAtTime(.0001,start + .11);
      tone.connect(volume).connect(audio.destination);
      tone.start(start);
      tone.stop(start + .11);
    });
  } catch {}
}

const cells = Array.from({length:9}, (_,index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.onclick = () => move(index);
  $('board').append(button);
  return button;
});

enableBoardKeys();
function enableBoardKeys() {
  const steps = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-3, ArrowDown:3};
  $('board').addEventListener('keydown', event => {
    const index = cells.indexOf(document.activeElement);
    if (index < 0 || !(event.key in steps)) return;
    const column = index % 3 + (Math.abs(steps[event.key]) === 1 ? steps[event.key] : 0);
    const next = index + steps[event.key];
    if (column < 0 || column > 2 || next < 0 || next > 8) return;
    event.preventDefault();
    cells[next].focus();
  });
}

const namesFor = (first, second, symbol) => symbol === 'X' ? {X:first,O:second} : {X:second,O:first};
const newSeries = names => ({historySeries:crypto.randomUUID(),names, wins:{X:0,O:0}, draws:0, moves:[], round:1});
const replaySeries = value => replay(value.moves, starterOf(value.round));
const canMove = () => Boolean(position && !position.outcome &&
  (mode === 'local' || (position.turn === perspective && (mode !== 'online' || connected && !pending && !connection?.pause?.active))));

function render(animatedCell = null) {
  const {board, turn, outcome} = position;
  const readyToMove = canMove();
  cells.forEach((button,index) => {
    const symbol = board[index] || '';
    button.dataset.mark = symbol;
    button.setAttribute('aria-disabled', String(!readyToMove || Boolean(symbol)));
    button.setAttribute('aria-describedby','message');
    button.setAttribute('aria-label', `Linha ${Math.floor(index / 3) + 1}, coluna ${index % 3 + 1}: ${symbol || 'vazia'}`);
    button.classList.toggle('win', Boolean(outcome?.line.includes(index)));
    if (button.textContent !== symbol) {
      const mark = document.createElement('span');
      mark.className = index === animatedCell ? 'mark mark-arrives' : 'mark';
      mark.textContent = symbol;
      button.replaceChildren(mark);
    }
  });
  for (const symbol of ['X','O']) {
    const key = symbol.toLowerCase();
    $(`name-${key}`).textContent = `${series.names[symbol]} · ${symbol}`;
    $(`wins-${key}`).textContent = series.wins[symbol];
    $(`score-${key}`).classList.toggle('active', !outcome && !lost && turn === symbol);
  }
  $('series-info').textContent = `Rodada ${series.round} · Empates ${series.draws ?? 0} · ${series.names[starterOf(series.round)]} começa`;
  const winner = outcome?.winner;
  const message = mode === 'online' && connection?.pause?.active && !outcome ? 'Partida pausada. Aguarde a reconexão.'
    : lost ? (connection?.statusText || 'Reconectando… Aguarde para jogar.')
    : outcome ? !winner ? 'Empate!'
      : mode === 'local' ? `${series.names[winner]} venceu!`
      : winner === perspective ? 'Você ganhou!' : 'Você perdeu!'
    : pending ? 'Enviando jogada…'
    : mode === 'local' ? `Vez de ${series.names[turn]}`
    : turn === perspective ? 'Sua vez. Escolha uma casa vazia.'
    : mode === 'solo' ? 'Vez do computador. Aguarde.' : `Vez de ${series.names[turn]}`;
  if ($('message').textContent !== message) $('message').textContent = message;
  $('message').classList.toggle('result', Boolean(outcome || lost));
  $('mode').textContent = mode === 'local' ? labels.local : `${labels[mode]} · Você é ${perspective}`;
  $('end-bar').classList.toggle('hide', !outcome && !lost);
  $('retry').classList.toggle('hide', !lost);
  $('again').classList.toggle('hide', !outcome || lost);
  const waiting = mode === 'online' && ready[session.guest ? 1 : 0];
  $('again').disabled = waiting;
  $('again').textContent = waiting ? 'Aguardando adversário...' : mode === 'online' && ready[session.guest ? 0 : 1] ? 'Aceitar revanche' : mode === 'online' ? 'Pedir revanche' : 'Jogar novamente';
  window.PrismaMatch?.update({mode:mode === 'solo' ? 'ai' : mode,outcome:!winner ? 'draw' : mode === 'local' ? 'local' : winner === perspective ? 'win' : 'loss',historyId:(mode === 'online' ? session?.code : series.historySeries)+':'+series.round,party:mode === 'online' ? {host:!session.guest,connected:Boolean(connection?.open) && !lost,round:session.code+':'+series.round,name:series.names[perspective],send:packet=>connection?.send(packet) ?? false} : null,
    rematchPlayers:mode==='online'?[{name:series.names[perspective],self:true,accepted:ready[session.guest?1:0],online:!lost},{name:series.names[other(perspective)],accepted:ready[session.guest?0:1],online:!lost}]:null,
    message:'message',end:'end-bar',over:Boolean(outcome),lost,
    turnLabel:outcome || lost || mode === 'online' && connection?.pause?.active ? '' : turn+' · '+series.names[turn],result:outcome ? winner ? series.names[winner]+' venceu' : 'Empate' : '',
    score:'Rodada '+series.round+' · Série: '+series.wins.X+' × '+series.wins.O+' · Empates: '+(series.draws ?? 0)});
}

function display(next, animate = false) {
  const previous = series;
  if (!series || series.round !== next.round) window.PrismaMatch?.reset(next.moves.length === 0 && (Boolean(series) || mode !== 'online'));
  series = next;
  position = replaySeries(series);
  const liveMove = animate && previous && previous.round === next.round && next.moves.length === previous.moves.length + 1;
  show('game');
  render(liveMove ? next.moves.at(-1) : null);
  if (liveMove) {
    const win = Boolean(position.outcome?.winner &&
      (mode === 'local' || position.outcome.winner === perspective));
    playSound(other(position.turn), win);
    if (win) confetti(24);
  }
}

function apply(index, symbol) {
  if (!Number.isInteger(index) || position.outcome || position.turn !== symbol || position.board[index] !== null) return false;
  const moves = [...series.moves,index], wins = {...series.wins};
  const outcome = replaySeries({...series,moves}).outcome;
  let draws = series.draws ?? 0;
  if (outcome?.winner) wins[outcome.winner]++;
  else if (outcome) draws++;
  display({...series,moves,wins,draws}, true);
  if (mode === 'online') publish();
  else scheduleComputer();
  return true;
}

function move(index) {
  if (!canMove() || position.board[index] !== null) return;
  if (mode === 'online' && connection?.cloud) {
    pending=connection.send({type:'move',index});render();return;
  }
  if (mode === 'online' && session.guest) {
    pending = true;
    connection.send({type:'move', index, round:series.round, ply:series.moves.length});
    render();
  } else apply(index,position.turn);
}

function scheduleComputer() {
  clearTimeout(timer);
  if (mode !== 'solo' || position.outcome || position.turn === perspective) return;
  timer = setTimeout(() => {
    const symbol = position.turn;
    apply(computerMove(position.board,symbol,level),symbol);
  },280);
}

function nextRound() {
  window.PrismaMatch?.reset();
  stopConfetti();
  ready = [false,false];
  display({...series,moves:[],round:series.round + 1});
  if (mode === 'online') publish();
  else scheduleComputer();
}

function configure(next) {
  mode = next;
  const local = next === 'local';
  document.querySelector('label[for="first-name"]').textContent = local ? 'Jogador 1' : 'Seu nome';
  $('setup-title').textContent = labels[next];
  for (const id of ['difficulty-field','solo-symbol']) $(id).hidden = local;
  for (const id of ['second-player','local-symbols']) $(id).hidden = !local;
  show('setup');
}

$('setup-form').onsubmit = event => {
  event.preventDefault();
  perspective = mode === 'local' ? 'X' : selected('solo-symbol');
  level = selected('level');
  const first = nameOf($('first-name').value,'Jogador 1');
  const second = mode === 'local' ? nameOf($('second-name').value,'Jogador 2') : 'Computador';
  display(newSeries(namesFor(first,second,perspective)));
  cells[0].focus();
  scheduleComputer();
};

function roomForm(join, code = '') {
  joining = join;
  $('join-code').value = code;
  $('code-field').hidden = !join || Boolean(code);
  $('join-badge').hidden = !code;
  $('join-badge').textContent = code;
  $('host-symbol').hidden = join;
  $('guest-symbol').hidden = !join;
  $('room-action').textContent = join ? 'Entrar na sala' : 'Criar sala';
  $('room-action').disabled = false;
  waiting(false);
  status('');
  show('lobby');
}

function setInviteActions(ready, text = ready ? 'Sala pronta' : 'Reconectando…', state = ready ? 'ready' : '') {
  for (const id of ['copy-code','share-link','copy-link']) $(id).disabled = !ready;
  $('room-badge').textContent = text;
  $('room-badge').dataset.state = state;
}
function waiting(value) {
  $('lobby').classList.toggle('prisma-lobby',value);
  $('lobby').classList.toggle('waiting',value);
  $('waiting-room').hidden = $('room-badge').hidden = !value;
  $('online-form').hidden = value;
  $('lobby-title').textContent = value ? 'Aguardando amigo' : joining ? 'Entrar na sala' : 'Partida online';
  $('lobby-back').textContent = value ? '← Sair da sala' : '← Voltar';
}

function remember() {
  try { history.replaceState(history.state,'',inviteLink()); } catch {}
  storage.save(session);
}

function publish() {
  session.position = series;
  remember();
  connection.send({type:'position', series, hostSymbol:session.symbol});
}

function validSeries(value) {
  return Boolean(value && Number.isSafeInteger(value.round) && value.round > 0 && replaySeries(value) &&
    (value.draws === undefined || Number.isSafeInteger(value.draws) && value.draws >= 0) &&
    ['X','O'].every(symbol => typeof value.names?.[symbol] === 'string' && value.names[symbol].length <= 20 &&
      Number.isSafeInteger(value.wins?.[symbol]) && value.wins[symbol] >= 0));
}

function connect(restore = null) {
  if(SUPABASE_CONFIG.velhaEnabled)return connectPersistent(restore);
  const guest = restore?.guest ?? joining;
  const code = guest ? (restore?.code || $('join-code').value.trim().toLowerCase()) : restore?.code || '';
  if (guest && !validCode(code)) { status('Confira o código da sala.'); $('join-code').focus(); return; }
  if (!window.Peer) { status('Não consegui carregar a conexão online. Recarregue a página e tente novamente.'); return; }
  connection?.close();
  mode = 'online';
  session = restore || {guest, code, name:nameOf($('player-name').value,guest ? 'Jogador 2' : 'Jogador 1'),
    key:guest ? crypto.randomUUID() : null, symbol:guest ? null : selected('host-symbol')};
  ready = [false,false];
  connected = lost = pending = false;
  if (guest) remember();
  if (guest || restore) $('room-action').disabled = true;
  let incomingKey;
  const disconnected = () => {
    connected = pending = false;
    ready = [false,false];
    lost = true;
    if (position) render();
    else status('A conexão caiu. Tentando retomar a sala…');
  };
  connection = connectTable({
    Peer:window.Peer, code:guest ? code : '', roomId:guest ? '' : code,
    prefix:'velha', protocol:'prisma-velha-1', config:PEER_CONFIG,
    guestKey:session.key,
    acceptGuest(key) {
      if (typeof key !== 'string' || !/^[a-f0-9-]{36}$/.test(key) || session.key && session.key !== key) return false;
      incomingKey = key;
      return true;
    },
    onStatus:status,
    onRoom(id) {
      session.code = id;
      remember();
      waiting(true);
      $('room-code').textContent = id;
      $('lobby-info').textContent = `${session.name} · Você é ${session.symbol}`;
      setInviteActions(true);
    },
    onOpen() {
      if (guest) connection.send({type:'hello',name:session.name});
    },
    onMessage(message) {
      if (window.PrismaEmoji?.handleMessage(message)) return;
      if (window.PrismaParty?.receive(message)) return;
      if (!guest && message.type === 'hello') {
        session.key = incomingKey;
        waitingStorage.clear();
        perspective = session.symbol;
        connected = true;
        lost = false;
        const next = validSeries(session.position) ? session.position
          : newSeries(namesFor(session.name,nameOf(message.name,'Jogador 2'),perspective));
        display(next);
        publish();
      } else if (!guest && connected && message.type === 'move') {
        if (message.round !== series.round || message.ply !== series.moves.length || !apply(message.index,other(perspective))) publish();
      } else if (guest && message.type === 'position' && validSeries(message.series) && isSymbol(message.hostSymbol)) {
        receivePosition(message);
      } else if (connected && message.type === 'again' && message.round === series.round && position.outcome) {
        ready[session.guest ? 0 : 1] = true;
        if (!guest && ready.every(Boolean)) nextRound();
        else render();
      }
    },
    onDisconnect:disconnected,
    onFailure(message) {
      disconnected();
      status(message);
      $('room-action').disabled = false;
      if (!position && !guest && session.code) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'sec';
        retry.textContent = 'Reabrir a mesma sala';
        retry.onclick = () => connect(session);
        $('lobby-status-join').append(' ',retry);
      }
    },
  });
  $('room-action').disabled = true;
}

function connectPersistent(restore=null){
  let roomConfirmed=false;
  const guest=restore?.guest??joining,code=restore?.code||(guest?$('join-code').value.trim().toLowerCase():'');
  if(guest&&!validCode(code)){status('Confira o código da sala.');return;}
  connection?.close();mode='online';connected=lost=pending=false;
  session=restore||{guest,code,name:nameOf($('player-name').value,guest?'Jogador 2':'Jogador 1'),symbol:guest?null:selected('host-symbol')};
  $('room-action').disabled=true;ready=[false,false];
  if (!guest) {
    waiting(true);setInviteActions(false,'Criando sala…');status('');
    $('room-code').textContent=code || '…';$('lobby-info').textContent=session.name;
  }
  connection=connectCloudDuel({game:'jogo-da-velha',create:!guest&&!restore?.provider,roomCode:code,saved:restore?.provider==='supabase'?restore:null,name:session.name,config:{hostSymbol:session.symbol},
    onRoom(id){session.code=id;remember();if(!guest)$('room-code').textContent=id;},
    onStatus(message){if(guest || $('waiting-room').hidden)status(connectionStatusText(message,{confirmed:roomConfirmed}));},
    onError(message){
      pending=false;status(message);$('room-action').disabled=false;
      if (position) render();
      else if (!guest && !connection?.connected && !$('waiting-room').hidden) {
        setInviteActions(false,'Conexão indisponível','error');
        const retry=document.createElement('button');
        retry.type='button';retry.className='sec';retry.textContent='Tentar reconectar';
        retry.onclick=()=>{retry.disabled=true;setInviteActions(false,connectionStatusText('Reconectando…',{confirmed:roomConfirmed}));connection?.resume();};
        $('lobby-status-join').append(' ',retry);
      }
    },
    onConnection(value){connected=value;lost=!value&&Boolean(position);if(!guest)setInviteActions(value,value?'Sala pronta':connectionStatusText('Reconectando…',{confirmed:roomConfirmed}));if(position)render();},
    onRecovered(){status('');},onSession(record){session={...session,...record};storage.save(session);},
    onSignal(message){if(window.PrismaEmoji?.handleMessage(message))return;window.PrismaParty?.receive(message);},
    onState(v){
      if(v.removed||v.phase==='closed'){setInviteActions(false,'Sala encerrada','error');storage.clear();waitingStorage.clear();connection?.close();connected=pending=false;lost=true;status('Seu amigo saiu da sala. Crie uma nova partida.');if(position)render();return;}
      roomConfirmed=true;session.guest=v.slot===1;session.symbol=v.config.hostSymbol;perspective=v.slot===0?v.config.hostSymbol:other(v.config.hostSymbol);
      ready=v.players.map(p=>v.ready.includes(p.id));connected=true;lost=pending=false;
      if(v.phase==='lobby'){waiting(true);$('room-code').textContent=session.code;$('lobby-info').textContent=session.name+' · Você é '+perspective;return;}
      const animate=Boolean(series)&&series.round===v.round;display(v.series,animate);
    }
  });
}

function receivePosition(message) {
  const next = message.series;
  if (series && (next.round < series.round || next.round === series.round && next.moves.length < series.moves.length)) return;
  if (series?.round !== next.round) ready = [false,false];
  const animate = connected && !lost;
  perspective = other(message.hostSymbol);
  connected = true;
  lost = pending = false;
  display(next,animate);
}

async function copy(text, confirmation) {
  if(window.PrismaCopy)return window.PrismaCopy(text,{success:confirmation});
  try { await navigator.clipboard.writeText(text); status(confirmation); }
  catch {
    const input = $('copy-fallback');
    input.value = text;
    input.hidden = false;
    input.focus();
    input.select();
    status('Copie o texto selecionado.');
  }
}

function leave() {
  window.PrismaParty?.leave();
  clearTimeout(timer);
  stopConfetti();
  if(connection?.cloud)connection.leave();else connection?.close();
  connection = session = series = position = null;
  storage.clear();
  waitingStorage.clear();
  try { history.replaceState(history.state,'',location.pathname + location.search); } catch {}
  show('menu');
  $('online').focus();
}

$('online').onclick = () => roomForm(false);
$('show-join').onclick = () => roomForm(true);
$('computer').onclick = () => configure('solo');
$('local').onclick = () => configure('local');
$('online-form').onsubmit = event => { event.preventDefault(); connect(); };
const copyInviteLink = url => copy(url, 'Link copiado.');
$('copy-code').onclick = () => {if (!$('copy-code').disabled && session) copy(session.code, 'Código copiado.');};
$('copy-link').onclick = () => {
  if ($('copy-link').disabled || !session) return;
  waitingStorage.save(session);
  return copyInviteLink(inviteLink());
};
$('share-link').onclick = () => {
  if ($('share-link').disabled || !session) return;
  waitingStorage.save(session);
  const url = inviteLink();
  return window.PrismaInvite?.share
    ? window.PrismaInvite.share({url,title:'Jogo da Velha',text:'Vamos jogar Jogo da Velha no Prisma?',copy:copyInviteLink})
    : copyInviteLink(url);
};
$('again').onclick = () => {
  if(mode==='online'&&connection?.cloud){connection.send({type:'rematch'});return;}
  if (mode !== 'online') { nextRound(); return; }
  if (!connected || !position.outcome) return;
  ready[session.guest ? 1 : 0] = true;
  connection.send({type:'again',round:series.round});
  if (!session.guest && ready.every(Boolean)) nextRound();
  else render();
};
$('retry').onclick = () => location.reload();
for (const button of document.querySelectorAll('.back-menu')) button.onclick = leave;

const root = document.documentElement;
const preferredTheme = matchMedia('(prefers-color-scheme: dark)');
const dark = () => (root.dataset.theme || (preferredTheme.matches ? 'dark' : 'light')) === 'dark';
function syncTheme() { $('meta-theme').content = dark() ? '#181817' : '#faf8f3'; }
for (const button of document.querySelectorAll('.theme-toggle')) button.onclick = () => {
  root.dataset.theme = dark() ? 'light' : 'dark';
  try { localStorage.setItem('prisma_theme',root.dataset.theme); } catch {}
  syncTheme();
};
preferredTheme.addEventListener('change',syncTheme);
syncTheme();
const soundButton = document.querySelector('.sound');
function syncSound() {
  soundButton.textContent = sound ? '🔊' : '🔇';
  soundButton.setAttribute('aria-pressed',String(sound));
}
soundButton.onclick = () => {
  sound = !sound;
  try { localStorage.setItem('velha_sound',sound ? '1' : '0'); } catch {}
  syncSound();
};
syncSound();

const partyOpening=window.PrismaParty?.bootstrap("jogo-da-velha",t=>{document.documentElement.classList.remove('invite-link');roomForm(!t.host,t.host?'':t.code);$('player-name').value=t.name;connect({code:t.code,name:t.name,guest:!t.host,key:t.host?null:crypto.randomUUID(),symbol:t.host?'X':null});});
if(!partyOpening){
const code = location.hash.slice(1).toLowerCase();
const saved = (SUPABASE_CONFIG.velhaEnabled&&readCloudSession('jogo-da-velha',code)) || storage.read(code) || waitingStorage.read(code);
root.classList.remove('invite-link');
if (saved && validCode(saved.code) && (saved.guest || isSymbol(saved.symbol))) {
  roomForm(Boolean(saved.guest),saved.guest ? saved.code : '');
  $('player-name').value = saved.name;
  connect(saved);
} else if (validCode(code)) roomForm(true,code);

}

window.PrismaNavigation?.register({screens:['menu','setup','lobby','game'],menu:'menu',fallback:'setup',snapshot:id=>id==='lobby'?({join:joining,code:$('join-code').value,waiting:!$('waiting-room').hidden}):{},dispose:()=>{window.PrismaMatch?.reset();window.PrismaParty?.leave();leave();},restore:route=>{if(route.id==='lobby')roomForm(Boolean(route.join),route.code||'');else show(route.id);}});
