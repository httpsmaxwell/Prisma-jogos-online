import {createDamas} from './damas.mjs';
import {createXadrez} from './xadrez.mjs';
import {PEER_CONFIG} from './peer-config.mjs';
import {createChessEngine} from './stockfish.mjs';
import {connectTable} from '../blackjack/room.mjs';
import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import {connectionStatusText} from '../prisma-connection.mjs';
import {connectCloudBoard,readBoardCloudSession} from './supabase-room.mjs';
import {normalizeTimeControl,createClock,remainingClock,settleClock,switchClock,timeoutResult} from './chess-clock.mjs';
import {materialBalance,materialLabel} from './chess-material.mjs';

const $ = id => document.getElementById(id);
const family = document.querySelector('main').dataset.game;
const cloudEnabled = SUPABASE_CONFIG[family+'Enabled'] === true;
let cloudConnection = null,cloudView = null,seenCloudSignals = new Set();
const hostRoomKey = `prisma_${family}_host_room`;
const roomReturn = window.prismaRoomReturn(family);
const readHostRoom = () => { try { return JSON.parse(sessionStorage.getItem(hostRoomKey) || 'null'); } catch { return null; } };
const saveHostRoom = value => { try { sessionStorage.setItem(hostRoomKey,JSON.stringify(value)); } catch {} };
const clearHostRoom = () => { try { sessionStorage.removeItem(hostRoomKey); } catch {} };
const chess = family === 'xadrez';
let chessEngine;
let thinking = false;
function stopChessEngine() {
  chessEngine?.close();
  chessEngine = null;
  thinking = false;
}
const create = chess ? createXadrez : createDamas;
const names = {p:'peão',n:'cavalo',b:'bispo',r:'torre',q:'dama',k:'rei'};
const glyphs = {n:'♞',b:'♝',r:'♜',q:'♛',k:'♚'};
const label = side => chess ? (side === 1 ? 'Brancas' : 'Pretas') : (side === 1 ? 'Vermelhas' : 'Pretas');
const store = {
  get(key) { try { return localStorage.getItem(key) || ''; } catch { return ''; } },
  set(key,value) { try { localStorage.setItem(key,value); } catch {} },
};

let rules, mode, own, from, path, options, finished, lost, ply, timer, conn, room;
let wantMine = false, wantTheirs = false;
let level = store.get(family+'_level') || 'mid', score = [0,0], sound = store.get(family+'_sound') !== '0', roundActive = false;
const allowedLevels = chess ? ['easy','mid','hard','master'] : ['easy','mid','hard'];
if (!allowedLevels.includes(level)) level = 'mid';
let onlineSession, moves = [], roundId = 0;
let onlineNames = {mine:'', theirs:''};
let matchClock = null, timeControl = {minutes:0,increment:0}, clockAnchor = null, clockFrozenAt = null, timeoutRequestedAt = 0, endReason = null;
const localClockEpoch = Date.now() - performance.now();
const localClockNow = () => localClockEpoch + performance.now();
function selectedTimeControl(prefix) {
  return normalizeTimeControl({minutes:Number($(prefix+'-clock-minutes')?.value || 0),increment:Number($(prefix+'-clock-increment')?.value || 0)});
}
function clockTime() {
  if (mode !== 'online') return clockFrozenAt ?? localClockNow();
  const projected = clockAnchor ? clockAnchor.serverAt + performance.now() - clockAnchor.localAt : Date.now();
  if (cloudView?.pause?.active) return cloudView.pause.since ?? clockAnchor?.serverAt ?? projected;
  if (lost || finished !== null) return clockFrozenAt ?? clockAnchor?.serverAt ?? projected;
  return projected;
}
function receiveClock(position) {
  if (!chess) return;
  matchClock = position.clock ? structuredClone(position.clock) : null;
  clockAnchor = {serverAt:position.now ?? cloudView?.now ?? Date.now(),localAt:performance.now()};
  clockFrozenAt = null;
  timeoutRequestedAt = 0;
  endReason = position.endReason ?? null;
}
function finishOnTime(now) {
  if (!matchClock || finished !== null) return false;
  const remaining = remainingClock(matchClock,now);
  if (remaining[matchClock.turn] > 0) return false;
  if (mode === 'online') {
    if (!lost && !cloudView?.pause?.active && performance.now() - timeoutRequestedAt > 1000) {
      timeoutRequestedAt = performance.now();cloudConnection?.resume();
    }
    return true;
  }
  settleClock(matchClock,now);
  clockFrozenAt = now;
  finished = timeoutResult(rules,matchClock.turn);
  endReason = 'timeout';roundActive = false;
  if (finished === 1) score[0]++;
  if (finished === -1) score[1]++;
  clearTimeout(timer);stopChessEngine();resetSelection();render();
  return true;
}
function renderChessInfo() {
  if (!chess || !rules) return;
  $('chess-material').textContent = materialLabel(materialBalance(rules.board()));
  $('chess-clocks').hidden = !matchClock;
  if (!matchClock) return;
  const remaining = remainingClock(matchClock,clockTime());
  for (const [side,key] of [[1,'white'],[-1,'black']]) {
    const total = Math.max(0,Math.ceil(remaining[side]/1000));
    const text = `${Math.floor(total/60)}:${String(total%60).padStart(2,'0')}`;
    $('clock-'+key+'-time').textContent = text;
    $('clock-'+key).classList.toggle('active',finished === null && !lost && !cloudView?.pause?.active && matchClock.turn === side);
    $('clock-'+key).setAttribute('aria-label',`${label(side)}: ${text}`);
  }
}
const buttons = [];
const square = i => 'abcdefgh'[i % 8] + (8 - (i >> 3));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const motionOff = () => document.documentElement.classList.contains('prisma-reduce-motion') || reducedMotion.matches;
const show = id => { ['menu','setup','lobby','game'].forEach(key => $(key).classList.toggle('hide',key !== id)); window.PrismaEmoji?.refresh(); };
window.PrismaEmoji?.init({
  isVisible: () => !$('game').classList.contains('hide'),
  isOnline: () => mode === 'online' && !!conn?.open,
  send: m => conn?.send(m),
  getMyName: () => onlineNames.mine || 'Você',
  getPeerName: () => onlineNames.theirs || 'Adversário',
});
const canPlay = () => finished === null && !lost && !(mode === 'online' && cloudConnection?.pause?.active) && (mode === 'local' || rules.turn() === own);
const status = text => { $('lobby-status-join').textContent = text; };

const scorePlayers = [0,1].map(()=>{
  const card = document.createElement('div');
  card.className = 'board-player';
  const identity = document.createElement('div');
  const name = document.createElement('strong');
  const side = document.createElement('span');
  const wins = document.createElement('span');
  wins.className = 'board-wins';
  identity.append(name,side);
  card.append(identity,wins);
  $('score').append(card);
  return {card,name,side,wins};
});

for (let i = 0; i < 64; i++) {
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.classList.toggle('dark',((i >> 3) + i % 8) % 2 === 1);
  cell.onclick = () => select(i);
  $('board').append(cell);
  buttons.push(cell);
}

enableBoardKeys();
function enableBoardKeys() {
  const steps = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8};
  $('board').addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const index=buttons.indexOf(document.activeElement);
    if(index<0||!(event.key in steps))return;
    const step=steps[event.key],next=index+step,column=index%8+(Math.abs(step)===1?step:0);
    if(column<0||column>7||next<0||next>=buttons.length)return;
    event.preventDefault();buttons[next].focus();
  });
}

function start(nextMode, side = 1) {
  window.PrismaMatch?.reset();
  clearTimeout(timer);
  stopChessEngine();
  moves = [];
  mode = nextMode;
  own = side;
  rules = create();
  ply = 0;
  wantMine = wantTheirs = false;
  lost = false;
  finished = null;
  endReason = null;clockFrozenAt = null;clockAnchor = null;
  if (chess && nextMode !== 'online') {
    timeControl = selectedTimeControl('local');
    matchClock = createClock(timeControl,localClockNow(),rules.turn());
  } else matchClock = null;
  if (!roundActive) score = [0,0];
  roundActive = true;
  resetSelection();
  $('mode').textContent = {local:'2 jogadores',ai:'Contra o computador',online:'Online · '+label(own)}[mode];
  show('game');
  render();
}

function resetSelection() {
  from = null;
  path = [];
  options = [];
  $('promotion').classList.add('hide');
}

function resultSummary() {
  if (finished === null) return {title:'',cause:''};
  const name = finished === 0 ? '' : playerName(finished);
  const title = finished === 0 ? 'Empate' : mode !== 'local' ? (finished === own ? 'Você venceu' : 'Você perdeu')
    : name ? name + ' venceu' : label(finished) + ' venceram';
  const cause = endReason === 'timeout' ? (finished === 0 ? 'Tempo esgotado. Material insuficiente para dar mate.' : 'Tempo esgotado.')
    : finished === 0 ? '' : chess ? 'Xeque-mate.' : label(-finished) + ' ficaram sem jogadas.';
  return {title,cause};
}

function boardMessage(result) {
  if (mode === 'online' && cloudConnection?.pause?.active && finished === null) return 'Partida pausada. Aguarde a reconexão.';
  if (finished !== null) return result.title + '.' + (result.cause ? ' ' + result.cause : '');
  if (lost) return cloudConnection?.statusText || 'Reconectando… Aguarde para jogar.';
  if (thinking || mode === 'ai' && rules.turn() !== own) return 'Vez do computador. Aguarde.';
  if (path.length) return 'Continue a captura.';
  const turn = mode !== 'local' && rules.turn() === own ? 'Sua vez' : 'Vez das '+label(rules.turn()).toLowerCase();
  const capture = !chess && canPlay() && (options[0] ?? rules.moves()[0])?.victims.length;
  return turn + (rules.check?.() ? ' · Xeque!' : '.') + (capture ? ' Captura obrigatória.' : '');
}

function render() {
  const targets = new Set(options.map(m => m.path[path.length]));
  const paused = mode === 'online' && cloudConnection?.pause?.active;
  const board = rules.board();
  if (path.length) {
    board[path.at(-1)] = board[from];
    board[from] = null;
    if (!chess) for (const victim of options[0].victims.slice(0,path.length)) board[victim] = null;
  }
  board.forEach((piece,i) => {
    const cell = buttons[i];
    const active = i === (path.at(-1) ?? from);
    cell.classList.toggle('selected',active);
    cell.classList.toggle('target',targets.has(i));
    cell.setAttribute('aria-pressed',String(active));
    cell.setAttribute('aria-disabled',String(!canPlay()));
    cell.setAttribute('aria-describedby','message');
    cell.setAttribute('aria-label',square(i)+(piece ? ', '+(names[piece.kind] || piece.kind)+' · '+label(piece.side) : '')+(targets.has(i) ? ', destino válido' : ''));
    cell.replaceChildren();
    if (!piece) return;
    const token = document.createElement('span');
    token.className = (chess ? 'chess' : 'disc')+(piece.side === 1 ? ' light-piece' : '');
    if (chess && piece.kind === 'p') {
      // Alguns navegadores exibem o símbolo de peão como emoji e ignoram a cor.
      token.classList.add('chess-pawn');
    } else {
      token.textContent = chess ? glyphs[piece.kind] : piece.kind === 'dama' ? '◆' : '';
    }
    token.setAttribute('aria-hidden','true');
    cell.append(token);
  });
  const result = resultSummary();
  const message = boardMessage(result);
  if ($('message').textContent !== message) $('message').textContent = message;
  renderChessInfo();
  renderScore(finished === null && !lost && !paused ? rules.turn() : null);
  $('end-bar').classList.toggle('hide',finished === null && !lost);
  $('message').classList.toggle('result',finished !== null || lost);
  $('again').classList.toggle('hide',finished === null || lost);
  $('again').textContent = mode === 'online' ? (wantMine ? 'Aguardando adversário...' : wantTheirs ? 'Aceitar revanche' : 'Pedir revanche') : 'Jogar novamente';
  $('again').disabled = wantMine;
  window.PrismaMatch?.update({mode,outcome:finished === 0 ? 'draw' : mode === 'local' ? 'local' : finished === own ? 'win' : 'loss',historyId:mode === 'online' ? room+':'+roundId : undefined,party:mode === 'online' ? {host:onlineSession.host,connected:Boolean(conn?.open) && !lost,round:room+':'+roundId,name:onlineNames.mine,send:packet=>conn?.send(packet) ?? false} : null,
    rematchPlayers:mode==='online'?[{name:onlineNames.mine||'Você',self:true,accepted:wantMine,online:!lost},{name:onlineNames.theirs||'Seu amigo',accepted:wantTheirs,online:!lost,left:Boolean(cloudView?.players.some(player=>player.id!==cloudView.selfId&&player.left))}]:null,
    message:'message',end:'end-bar',over:finished !== null,immediateResult:motionOff(),
    lost,turnLabel:finished !== null || lost || mode === 'online' && cloudConnection?.pause?.active ? '' : '▶ '+label(rules.turn()),
    result:result.title,score:[result.cause,`Série: ${label(1)} ${score[0]} × ${score[1]} ${label(-1)}`].filter(Boolean).join(' · ')});
}

function select(i) {
  if (!canPlay() || !$('promotion').classList.contains('hide')) return;
  const matches = options.filter(m => m.path[path.length] === i);
  if (matches.length) {
    const origin = path.at(-1) ?? from;
    path.push(i);
    const complete = matches.filter(m => m.path.length === path.length);
    if (!complete.length) {
      options = matches;
      render();
      animateBoardMove({from:origin,path:[i]});
      return;
    }
    if (complete.length === 1) { submit(complete[0]); return; }
    $('promotion').replaceChildren(...complete.map(move => {
      const button = document.createElement('button');
      button.className = 'sec';
      button.textContent = names[move.promotion];
      button.onclick = () => submit(move);
      return button;
    }));
    $('promotion').classList.remove('hide');
    $('promotion').firstElementChild.focus();
    return;
  }
  if (path.length) return;
  const choices = rules.moves().filter(m => m.from === i);
  from = choices.length ? i : null;
  options = choices;
  render();
}

function visibleMove(move) {
  if (chess || path.length < 2 || path.length !== move.path.length || from !== move.from ||
      !path.every((step,index)=>step === move.path[index])) return move;
  return {from:path.at(-2),path:[path.at(-1)]};
}

function animateBoardMove(move) {
  if (!move || motionOff()) return;
  const to = move.path.at(-1);
  function slide(from, destination, knight = false) {
    const piece = buttons[destination].firstElementChild;
    if (!piece?.animate) return;
    const origin = buttons[from].getBoundingClientRect();
    const finish = buttons[destination].getBoundingClientRect();
    const dx = origin.left - finish.left, dy = origin.top - finish.top;
    const frames = [{transform:`translate(${dx}px, ${dy}px)`,offset:0}];
    if (knight) {
      const bend = Math.abs(dx) > Math.abs(dy) ? [0,dy] : [dx,0];
      frames.push({transform:`translate(${bend[0]}px, ${bend[1]}px)`,offset:0.58});
    } else if (!chess && move.path.length > 1) {
      move.path.slice(0,-1).forEach((step,index)=>{
        const point=buttons[step].getBoundingClientRect();
        frames.push({transform:`translate(${point.left-finish.left}px, ${point.top-finish.top}px)`,offset:(index+1)/move.path.length});
      });
    }
    frames.push({transform:'translate(0, 0)',offset:1});
    piece.classList.add('in-motion');
    const duration=chess?(knight?340:290):Math.min(560,260+70*(move.path.length-1));
    const animation = piece.animate(frames,{duration,easing:'cubic-bezier(.2,.75,.25,1)'});
    animation.finished.then(
      () => piece.classList.remove('in-motion'),
      () => piece.classList.remove('in-motion')
    );
  }
  const kind = rules.board()[to]?.kind;
  slide(move.from,to,kind === 'n' && !move.promotion);
  if (kind === 'k' && Math.abs(to - move.from) === 2) {
    const right = to > move.from;
    slide(right ? move.from + 3 : move.from - 4,right ? to - 1 : to + 1);
  }
}

function apply(move) {
  if (finished !== null) return;
  const now = localClockNow();
  if (chess && mode !== 'online' && finishOnTime(now)) return;
  rules.play(move);
  const animated = visibleMove(move);
  moves.push({from:move.from,path:move.path,promotion:move.promotion ?? null});
  ply++;
  resetSelection();
  finished = rules.result();
  if (chess && mode !== 'online' && matchClock) {
    switchClock(matchClock,rules.turn(),now);
  }
  if (finished !== null) {
    if (chess && mode !== 'online') clockFrozenAt = now;
    if (finished === 1) score[0]++;
    if (finished === -1) score[1]++;
    roundActive = false;
  }
  render();
  animateBoardMove(animated);
}

function playerName(side) {
  if (mode === 'online') return side === own ? onlineNames.mine : onlineNames.theirs;
  if (mode === 'ai' && side !== own) return 'Computador';
  return $(side === 1 ? 'local-name' : 'second-name').value.trim();
}

function renderScore(activeSide) {
  const firstSide = mode === 'online' ? own : 1;
  [firstSide,-firstSide].forEach((side,index)=>{
    const entry = scorePlayers[index];
    const name = playerName(side);
    const wins = score[side === 1 ? 0 : 1];
    entry.name.textContent = name || label(side);
    entry.side.textContent = [name ? label(side) : '',side === activeSide ? 'Vez' : ''].filter(Boolean).join(' · ');
    entry.side.hidden = !entry.side.textContent;
    entry.wins.textContent = wins;
    entry.wins.setAttribute('aria-label',wins + (wins === 1 ? ' vitória' : ' vitórias'));
    if (side === activeSide) entry.card.setAttribute('aria-current','true');
    else entry.card.removeAttribute('aria-current');
  });
}

function toggleTheme() {
  const current = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  store.set('prisma_theme',next);
  const meta = document.getElementById('meta-theme');
  if (meta) meta.content = next === 'dark' ? '#181817' : '#faf8f3';
}

function submit(move) {
  if (finished !== null) return;
  if (chess && finishOnTime(clockTime())) return;
  if (mode === 'online') {
    if (lost || !conn) return;
    if (cloudEnabled) {
      conn.send({type:'move',roundId,ply,from:move.from,path:move.path,promotion:move.promotion ?? null});
      return;
    }
    if (!onlineSession.host) {
      conn.send({type:'move',roundId,ply,from:move.from,path:move.path,promotion:move.promotion ?? null});
      return;
    }
    apply(move);
    publishPosition();
  } else {
    apply(move);
  }
  moveFeedback(move);
  if (mode === 'ai' && finished === null) timer = setTimeout(ai,300);
}

function moveFeedback(move) {
  if (!sound || document.hidden) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    const audio = new Audio(), tone = audio.createOscillator(), volume = audio.createGain();
    const peak = Math.max(.0001,Math.min(window.PrismaFeedback?.audio?.maxPeak ?? .10,window.PrismaFeedback?.audio?.actionPeak ?? .05));
    tone.frequency.value = move.captured || move.victims?.length ? 260 : 420;
    volume.gain.setValueAtTime(.0001,audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(peak,audio.currentTime + .008);
    volume.gain.exponentialRampToValueAtTime(.0001,audio.currentTime + .07);
    tone.connect(volume).connect(audio.destination);
    tone.start();tone.stop(audio.currentTime + .07);
    tone.onended = () => { tone.disconnect();volume.disconnect();audio.close(); };
    if (navigator.vibrate) navigator.vibrate(move.captured || move.victims?.length ? [25,40,25] : 12);
  } catch {}
}

async function ai() {
  if (chess) {
    const position = rules;
    thinking = true;
    render();
    let reply;
    try {
      chessEngine ||= createChessEngine();
      reply = await chessEngine.find(moves.map(move => square(move.from) + square(move.path[0]) + (move.promotion || '')),level);
    } catch {}
    if (rules !== position || mode !== 'ai' || !thinking || finished !== null) return;
    thinking = false;
    const move = rules.moves().find(m => square(m.from) + square(m.path[0]) + (m.promotion || '') === reply);
    if (move) {
      apply(move);
      return;
    }
    stopChessEngine();
    $('message').replaceChildren('O motor de xadrez não respondeu. ');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Tentar novamente';
    retry.onclick = ai;
    $('message').append(retry);
    return;
  }
  const value = {p:1,n:3,b:3,r:5,q:9};
  const ranked = rules.moves().map(move => ({
    move,
    score: (value[move.captured] || move.victims.length) * 2 + (move.promotion ? value[move.promotion] : 0) + Math.random() * (level === 'easy' ? 20 : level === 'mid' ? 5 : 1),
  }));
  ranked.sort((a,b) => b.score-a.score);
  apply(ranked[0].move);
}

function disconnected() {
  if ($('game').classList.contains('hide')) {
    status('A conexão caiu antes da partida. Confira a internet e tente entrar novamente pelo mesmo convite.');
    $('join-button').disabled = false;
    $('create').disabled = false;
  } else {
    lost = true;
    resetSelection();
    render();
  }
}

function cleanup(leave = false) {
  clearTimeout(timer);
  stopChessEngine();
  matchClock = null;clockAnchor = null;clockFrozenAt = null;endReason = null;
  if (leave) cloudConnection?.leave();
  cloudConnection = null;cloudView = null;seenCloudSignals.clear();
  conn?.close();
  conn = null;
}

function findMove(engine, message) {
  if (!Array.isArray(message?.path)) return;
  return engine.moves().find(move => move.from === message.from &&
    (move.promotion ?? null) === (message.promotion ?? null) &&
    move.path.length === message.path.length && move.path.every((step,i) => step === message.path[i]));
}

function publishPosition() {
  const position = {moves,roundId,hostSide:own,score,hostName:onlineNames.mine,guestName:onlineNames.theirs};
  onlineSession.position = position;
  saveHostRoom(onlineSession);
  conn?.send({type:'position',position});
}

function restorePosition(position, host) {
  if (!position || !Array.isArray(position.moves) || ![1,-1].includes(position.hostSide) ||
      !Number.isSafeInteger(position.roundId) || !Array.isArray(position.score) ||
      position.score.length !== 2 || !position.score.every(n => Number.isSafeInteger(n) && n >= 0) ||
      typeof position.hostName !== 'string' || typeof position.guestName !== 'string') return false;
  const animateLast = (!host || cloudEnabled) && mode === 'online' && !lost &&
    position.roundId === roundId && position.moves.length === ply + 1;
  const engine = create();
  let lastApplied;
  for (const entry of position.moves) {
    const move = findMove(engine,entry);
    if (!move) return false;
    engine.play(move);
    lastApplied=move;
  }
  mode = 'online';
  own = position.hostSide * (host ? 1 : -1);
  onlineNames = {mine:host ? position.hostName : position.guestName,theirs:host ? position.guestName : position.hostName};
  rules = engine;
  moves = position.moves.slice();
  ply = moves.length;
  roundId = position.roundId;
  score = position.score.slice();
  finished = chess && [0,1,-1].includes(position.result) ? position.result : rules.result();
  receiveClock(position);
  roundActive = finished === null;
  const last = moves.at(-1);
  const animated = animateLast && visibleMove(last);
  lost = cloudEnabled && cloudView ? cloudView.players.some(player=>player.id!==cloudView.selfId&&(!player.online||player.left)) : false;
  wantMine = cloudEnabled && cloudView ? cloudView.wantMine : false;
  wantTheirs = cloudEnabled && cloudView ? cloudView.wantTheirs : false;
  resetSelection();
  $('mode').textContent = 'Online · ' + label(own);
  show('game');
  render();
  if (animated) {animateBoardMove(animated);if(cloudEnabled&&lastApplied)moveFeedback(lastApplied);}
  return true;
}
function setInviteActions(ready, text = ready ? 'Sala pronta' : 'Reconectando…', state = ready ? 'ready' : '') {
  for (const id of ['share-link','copy-code','copy-link']) $(id).disabled = !ready;
  $('lobby-status').textContent = text;
  $('room-badge').dataset.state = state;
}
function waitingRoom(waiting) {
  $('lobby').classList.toggle('prisma-lobby',waiting);
  $('lobby').classList.toggle('waiting',waiting);
  $('room-badge').classList.toggle('hide',!waiting);
  $('invite').classList.toggle('hide',!waiting);
  $('lobby-title').textContent = waiting ? 'Aguardando amigo' : $('join').classList.contains('hide') ? 'Partida online' : 'Entrar na sala';
  $('lobby-back').textContent = waiting ? '← Sair da sala' : '← Voltar';
}

function lobby(join, fromInvite = false) {
  show('lobby');
  $('online-setup').classList.toggle('hide',join);
  $('create').disabled = false;
  $('join').classList.toggle('hide',!join);
  $('join-button').disabled = false;
  $('join-code-wrap').classList.toggle('hide',!join || fromInvite);
  $('join-badge').classList.toggle('hide',!join || !fromInvite);
  $('join-badge').textContent = fromInvite ? $('code').value : '';
  waitingRoom(false);
  status(''); setInviteActions(false,'Criando sala…');
}

function connect(host, saved = null) {
  if (cloudEnabled) return connectPersistent(host,saved);
  cleanup();
  if (!window.Peer) { status('PeerJS indisponível. Recarregue a página.'); return; }
  const target = host ? '' : saved?.room || $('code').value.trim().toLowerCase();
  if (!host && !validRoom(target)) { status('Confira o código da sala.'); return; }
  const name = saved?.name || $(host ? 'player-name' : 'join-name').value.trim().slice(0,14) ||
    (host ? 'Anfitrião' : 'Convidado(a)');
  onlineSession = saved || {host,room:target,name,key:host ? null : crypto.randomUUID()};
  if (host && saved) room = saved.room;
  if (!host) saveHostRoom(onlineSession);
  $('join-button').disabled = $('create').disabled = true;
  let incomingKey;
  conn = connectTable({
    Peer:window.Peer, code:target, roomId:host ? saved?.room : '', prefix:family,
    protocol:family+'-resume-1',config:PEER_CONFIG,guestKey:onlineSession.key,
    acceptGuest(key) {
      if (typeof key !== 'string' || !/^[a-f0-9-]{36}$/.test(key) ||
          (onlineSession.key && key !== onlineSession.key)) return false;
      incomingKey = key;
      return true;
    },
    onStatus:status,
    onRoom(id) {
      room = onlineSession.room = id;
      saveHostRoom(onlineSession);
      waitingRoom(true);
      $('online-setup').classList.add('hide');
      $('room-code').textContent = id;
      $('lobby-info').textContent = name;
      setInviteActions(true);
    },
    onOpen() {
      if (!host) conn.send({type:'hello',name});
      else if (onlineSession.position && restorePosition(onlineSession.position,true)) publishPosition();
    },
    onDisconnect:disconnected,
    onFailure(message) {
      if (!$('game').classList.contains('hide')) disconnected();
      else if (host && saved?.room) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = 'Reabrir a mesma sala';
        retry.onclick = () => connect(true,saved);
        waitingRoom(true);
        $('online-setup').classList.add('hide');
        $('room-code').textContent = saved.room;
        $('lobby-info').textContent = name;
        $('lobby-status').textContent = 'Sala desconectada';
        status(message);
        $('lobby-status-join').append(' ',retry);
      }
      else {
        waitingRoom(false);
        $('online-setup').classList.toggle('hide',!host);
        $('join-button').disabled = $('create').disabled = false;
        status(message);
      }
    },
    onMessage(message) {
      if (window.PrismaEmoji?.handleMessage(message)) return;
      if (window.PrismaParty?.receive(message)) return;
      if (!host && message.type === 'position') {
        restorePosition(message.position,false);
      } else if (host && message.type === 'hello' && !onlineSession.position) {
        onlineSession.key = incomingKey;
        roomReturn.clear();
        onlineNames = {mine:name,theirs:String(message.name || 'Adversário').trim().slice(0,14) || 'Adversário'};
        roundActive = false;
        roundId = 0;
        start('online',1);
        publishPosition();
      } else if (host && onlineSession.position && !lost) {
        if (message.type === 'move' && finished === null && rules.turn() !== own &&
            message.roundId === roundId && message.ply === ply) {
          const move = findMove(rules,message);
          if (move) { apply(move); publishPosition(); }
        } else if (message.type === 'rematch' && finished !== null) {
          wantTheirs = true;
          if (wantMine) rematch();
          else { render(); $('message').textContent = 'O adversário quer revanche. Toque em Aceitar revanche.'; }
        }
      } else if (!host && message.type === 'rematch' && finished !== null && !lost) {
        wantTheirs = true; render();
        $('message').textContent = 'O adversário quer revanche. Toque em Aceitar revanche.';
      }
    }
  });
}

function connectPersistent(host,saved=null) {
  let roomConfirmed=false;
  cleanup();
  setInviteActions(false, 'Criando sala…');
  const target=host ? saved?.room || saved?.code || '' : saved?.room || saved?.code || $('code').value.trim().toLowerCase();
  if ((!host || target) && !validRoom(target)) { status('Confira o código da sala.');return; }
  const record=saved?.provider==='supabase' ? saved : target ? readBoardCloudSession(family,target) : null;
  const name=saved?.name || $(host?'player-name':'join-name').value.trim().slice(0,14) || (host?'Anfitrião':'Convidado(a)');
  onlineSession={host,room:target,name};
  $('join-button').disabled=$('create').disabled=true;
  status('');
  if (host) {
    show('lobby'); waitingRoom(true);
    $('online-setup').classList.add('hide');
    $('join').classList.add('hide');
    $('room-code').textContent=target || '…';
    $('lobby-info').textContent=name;
  }
  const connected=connectCloudBoard({game:family,roomCode:target,saved:record,name,create:host&&!record,timeControl:chess?selectedTimeControl('online'):undefined,
    onRoom(code) {
      room=onlineSession.room=code;
      history.replaceState(history.state,'',location.pathname+location.search+'#'+code);
      if(host) {$('online-setup').classList.add('hide');$('lobby-status').textContent='Conectando à sala…';}
    },
    onState(view) {
      if(view.removed) {setInviteActions(false,'Sala encerrada','error');connected.close();status('Você saiu desta sala. Volte ao menu para criar outra.');disconnected();return;}
      roomConfirmed=true;
      const samePosition=cloudView?.roundId===view.roundId && cloudView?.moves?.length===view.moves?.length && cloudView?.phase===view.phase && Boolean(cloudView?.pause?.active)===Boolean(view.pause?.active);
      cloudView=view;
      onlineSession.host=view.players[0]?.id===view.selfId;
      if(view.position) {
        if(!samePosition || mode!=='online' || $('game').classList.contains('hide')) restorePosition(view.position,onlineSession.host);
        else {
          receiveClock(view.position);
          const peerLost=view.players.some(player=>player.id!==view.selfId&&(!player.online||player.left));
          const changed=wantMine!==view.wantMine||wantTheirs!==view.wantTheirs||lost!==peerLost;
          wantMine=view.wantMine;wantTheirs=view.wantTheirs;lost=peerLost;
          if(changed)render();else renderChessInfo();
        }
      } else {
        show('lobby');waitingRoom(true);$('online-setup').classList.add('hide');$('join').classList.add('hide');
        $('room-code').textContent=room;
        const control=normalizeTimeControl(view.timeControl);
        $('lobby-info').textContent=name+(chess?(control.minutes?` · ${control.minutes} min${control.increment?' + '+control.increment+' s':''}`:' · Sem relógio'):'');
        setInviteActions(Boolean(connected.connected),connected.connected?'Sala pronta':connectionStatusText('Reconectando…',{confirmed:roomConfirmed}));
      }
      for(const signal of view.signals||[]) {
        if(signal?.id && !seenCloudSignals.has(signal.id)) {
          seenCloudSignals.add(signal.id);
          if(signal.actor!==view.selfId && Date.now()-signal.at<15000) {
            if(!window.PrismaEmoji?.handleMessage(signal.packet)) window.PrismaParty?.receive(signal.packet);
          }
        }
      }
      if(seenCloudSignals.size>100)seenCloudSignals=new Set((view.signals||[]).map(signal=>signal.id));
    },
    onStatus:status,
    onError(message) {
      status(message);$('join-button').disabled=$('create').disabled=false;
      if(mode==='online'&&!$('game').classList.contains('hide')) {
        if(!connected.connected) {lost=true;render();}
        const retry=document.createElement('button');retry.type='button';retry.className='sec';retry.textContent='Tentar reconectar';retry.onclick=()=>connected.resume();
        $('message').replaceChildren(message,' ',retry);
      } else if (host && !connected.connected && !$('invite').classList.contains('hide')) {
        setInviteActions(false,'Conexão indisponível','error');
        const retry=document.createElement('button');
        retry.type='button';retry.className='sec';retry.textContent='Tentar reconectar';
        retry.onclick=()=>{retry.disabled=true;setInviteActions(false,connectionStatusText('Reconectando…',{confirmed:roomConfirmed}));connected.resume();};
        $('lobby-status-join').append(' ',retry);
      }
    },
    onRecovered(){status('');},
    onConnection(value) {
      if(chess && !value && !lost) clockFrozenAt = clockTime();
      setInviteActions(Boolean(value&&cloudView&&!cloudView.removed),value&&cloudView&&!cloudView.removed?'Sala pronta':connectionStatusText('Reconectando…',{confirmed:roomConfirmed}));
      if(cloudView?.position && mode==='online') {lost=!value||cloudView.players.some(player=>player.id!==cloudView.selfId&&(!player.online||player.left));render();}
    },
  });
  cloudConnection=connected;
  conn={get open(){return connected.connected;},send(packet){
    if(packet.type==='move'||packet.type==='rematch')return connected.send({...packet,roundId});
    return connected.send({type:'signal',packet});
  },close(){connected.close();},resume(){connected.resume();}};
}

const validRoom = value => new RegExp('^'+family+'-[a-z0-9]{7}$').test(value);
async function copy(text, confirmation) {
  if(window.PrismaCopy)return window.PrismaCopy(text,{success:confirmation});
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard indisponível');
    await navigator.clipboard.writeText(text);
    status(confirmation);
  } catch { prompt('Copie o texto abaixo:',text); }
}

let setupMode = 'ai';
function configure(next) {
  setupMode = next;
  document.querySelector('label[for="local-name"]').textContent = next === 'local' ? 'Jogador 1' : 'Seu nome';
  $('setup-heading').textContent = next === 'local' ? '2 jogadores' : 'Contra o computador';
  $('second-player').classList.toggle('hide',next !== 'local');
  $('difficulty-setup').classList.toggle('hide',next === 'local');
  show('setup');
}
$('local').onclick = () => configure('local');
$('computer').onclick = () => configure('ai');
$('start-ai').onclick = () => start(setupMode);
function rematch() { roundActive = true; score.reverse(); roundId++; start('online',-own); publishPosition(); }
$('again').onclick = () => {
  if (mode !== 'online') { roundActive = true; start(mode); return; }
  if (!conn || lost) return disconnected();
  if (cloudEnabled) {if(conn.send({type:'rematch',roundId})) {wantMine=true;render();}return;}
  wantMine = true;
  conn.send({type:'rematch'});
  if (onlineSession.host && wantTheirs) rematch(); else render();
};
$('sound').textContent = sound ? '🔊' : '🔇';
$('sound').onclick = () => { sound = !sound; store.set(family+'_sound',sound ? '1' : '0'); $('sound').textContent = sound ? '🔊' : '🔇'; };
document.querySelectorAll('.theme-toggle').forEach(button => button.onclick = toggleTheme);
const difficultyButtons = document.querySelectorAll('[data-level]');
function showDifficulty() {
  difficultyButtons.forEach(button => {
    const selected = button.dataset.level === level;
    button.classList.toggle('active',selected);
    button.setAttribute('aria-pressed',String(selected));
  });
}
difficultyButtons.forEach(button => button.onclick = () => {
  level = button.dataset.level;
  store.set(family+'_level',level);
  showDifficulty();
});
showDifficulty();
$('online').onclick = () => lobby(false);
$('show-join').onclick = () => lobby(true);
$('create').onclick = () => connect(true);
$('join').onsubmit = event => { event.preventDefault(); connect(false); };
const inviteUrl = () => location.origin+location.pathname+'#'+room;
const copyInviteLink = url => copy(url, 'Link copiado.');
$('share-link').onclick = () => {
  if ($('share-link').disabled) return;
  roomReturn.save(onlineSession && {...onlineSession,code:onlineSession.room});
  const url = inviteUrl();
  const title = family === 'damas' ? 'Damas' : 'Xadrez';
  return window.PrismaInvite?.share
    ? window.PrismaInvite.share({url,title,text:'Vamos jogar '+title+' no Prisma?',copy:copyInviteLink})
    : copyInviteLink(url);
};
$('copy-code').onclick = () => {if(!$('copy-code').disabled)copy(room, 'Código copiado.');};
$('copy-link').onclick = () => {
  if ($('copy-link').disabled) return;
  roomReturn.save(onlineSession && {...onlineSession,code:onlineSession.room});
  return copyInviteLink(inviteUrl());
};
document.querySelectorAll('.back-menu').forEach(button => {
  button.onclick = () => {
    cleanup(true);
    clearHostRoom();
    roomReturn.clear();
    roundActive = false;
    $('score').replaceChildren();
    $('setup').classList.add('hide');
    document.querySelector('.modes').classList.remove('hide');
    history.replaceState(history.state,'',location.pathname+location.search);
    show('menu');
  };
});
const partyOpening=window.PrismaParty?.bootstrap(family,t=>{document.documentElement.classList.remove('invite-link');$('code').value=t.code;lobby(!t.host,!t.host);connect(t.host,{host:t.host,room:t.code,name:t.name,key:t.host?null:crypto.randomUUID()});});
if(!partyOpening){
const invited = location.hash.slice(1);
const fromTab = readHostRoom();
const cloudSaved=cloudEnabled?readBoardCloudSession(family,invited):null;
const saved = cloudSaved ? {...cloudSaved,room:cloudSaved.code,host:true} : !cloudEnabled ? (fromTab && (!invited || invited === fromTab.room) ? fromTab : roomReturn.read(invited)) : null;
if (validRoom(saved?.room) && typeof saved?.name === 'string' && (!invited || invited === saved.room)) {
  if (saved.host === false) {
    $('code').value = saved.room;
    lobby(true,true);
  } else {
    lobby(false);
  }
  connect(saved.host !== false,saved);
} else if (validRoom(invited)) {
  $('code').value = invited;
  lobby(true,true);
}
document.documentElement.classList.remove('invite-link');

}

window.PrismaNavigation?.register({screens:['menu','setup','lobby','game'],menu:'menu',fallback:'setup',snapshot:id=>id==='lobby'?({join:!$('join').classList.contains('hide'),waiting:!$('invite').classList.contains('hide')}):{},dispose:()=>{window.PrismaMatch?.reset();window.PrismaParty?.leave();cleanup(true);clearHostRoom();roomReturn.clear();roundActive=false;},restore:route=>{if(route.id==='lobby')lobby(Boolean(route.join));else show(route.id);}});
const resumePersistent=()=>{if(!document.hidden)cloudConnection?.resume();};
window.addEventListener('online',resumePersistent);
window.addEventListener('pageshow',resumePersistent);
document.addEventListener('visibilitychange',resumePersistent);
if (chess) {
  for (const prefix of ['local','online']) {
    const minutes = $(prefix+'-clock-minutes'), increment = $(prefix+'-clock-increment');
    const update = () => {increment.disabled = Number(minutes.value) === 0;};
    minutes.addEventListener('change',update);update();
  }
  setInterval(() => {
    if (!rules || $('game').classList.contains('hide')) return;
    if (matchClock && finished === null && !lost && !cloudView?.pause?.active) finishOnTime(clockTime());
    renderChessInfo();
  },250);
}
