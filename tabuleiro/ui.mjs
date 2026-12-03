import {createDamas} from './damas.mjs';
import {createXadrez} from './xadrez.mjs';
import {PEER_CONFIG} from './peer-config.mjs';
import {createChessEngine} from './stockfish.mjs';
import {connectTable} from '../blackjack/room.mjs';

const $ = id => document.getElementById(id);
const family = document.querySelector('main').dataset.game;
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
const effects = window.PrismaFX;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const names = {p:'peão',n:'cavalo',b:'bispo',r:'torre',q:'dama',k:'rei'};
const glyphs = {p:'♟',n:'♞',b:'♝',r:'♜',q:'♛',k:'♚'};
const label = side => chess ? (side === 1 ? 'Brancas' : 'Pretas') : (side === 1 ? 'Vermelhas' : 'Pretas');
const store = {
  get(key) { try { return localStorage.getItem(key) || ''; } catch { return ''; } },
  set(key,value) { try { localStorage.setItem(key,value); } catch {} },
};

let rules, mode, own, from, path, options, finished, lost, ply, timer, conn, room;
let wantMine = false, wantTheirs = false, lastMove = null;
let level = store.get(family+'_level') || 'mid', score = [0,0], sound = store.get(family+'_sound') !== '0', roundActive = false;
const allowedLevels = chess ? ['easy','mid','hard','master','rafael'] : ['easy','mid','hard'];
if (!allowedLevels.includes(level)) level = 'mid';
let onlineSession, moves = [], roundId = 0;
let onlineNames = {mine:'', theirs:''};
const buttons = [];
const square = i => 'abcdefgh'[i % 8] + (8 - (i >> 3));
function show(id) {
  const entering = $(id).classList.contains('hide');
  for (const key of ['menu','setup','lobby','game']) $(key).classList.toggle('hide', key !== id);
  if (entering) effects?.enter($(id));
}
const canPlay = () => finished === null && !lost && (mode === 'local' || rules.turn() === own);
const status = text => { $('lobby-status-join').textContent = text; };

for (let i = 0; i < 64; i++) {
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.classList.toggle('dark',((i >> 3) + i % 8) % 2 === 1);
  cell.onclick = () => select(i);
  $('board').append(cell);
  buttons.push(cell);
}

function start(nextMode, side = 1) {
  clearTimeout(timer);
  stopChessEngine();
  moves = [];
  mode = nextMode;
  own = side;
  rules = create();
  ply = 0;
  lastMove = null;
  wantMine = wantTheirs = false;
  lost = false;
  finished = null;
  if (!roundActive) score = [0,0];
  roundActive = true;
  resetSelection();
  $('mode').textContent = {local:'2 jogadores',ai:'Computador',online:'Online · '+label(own)}[mode];
  show('game');
  renderScore();
  render();
}

function resetSelection() {
  from = null;
  path = [];
  options = [];
  $('promotion').classList.add('hide');
}

function render() {
  const targets = new Set(options.map(m => m.path[path.length]));
  const board = rules.board();
  const checked = rules.check?.() ? rules.turn() : 0;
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
    cell.classList.toggle('last',lastMove?.includes(i));
    cell.classList.toggle('checked',piece?.kind === 'k' && piece.side === checked);
    cell.setAttribute('aria-pressed',String(active));
    cell.setAttribute('aria-label',square(i)+(piece ? ', '+(names[piece.kind] || piece.kind)+' · '+label(piece.side) : '')+(targets.has(i) ? ', destino válido' : ''));
    cell.replaceChildren();
    if (!piece) return;
    const token = document.createElement('span');
    token.className = (chess ? 'chess' : 'disc')+(piece.side === 1 ? ' light-piece' : '');
    token.textContent = chess ? glyphs[piece.kind] : piece.kind === 'dama' ? '◆' : '';
    token.setAttribute('aria-hidden','true');
    cell.append(token);
  });
  $('message').textContent = lost ? 'A conexão caiu. Tentem voltar pelo mesmo convite para retomar; se não funcionar, criem outra sala.'
    : finished === 0 ? 'Empate.'
    : finished !== null ? (mode === 'local' ? label(finished)+' venceram!' : finished === own ? 'Você venceu! 🎉' : 'Você perdeu.')
    : thinking ? 'Computador pensando…'
    : path.length ? 'Continue a captura.'
    : (mode !== 'local' && rules.turn() === own ? 'Sua vez' : 'Vez das '+label(rules.turn()).toLowerCase())+(rules.check?.() ? ' · Xeque!' : '.');
  renderScore();
  $('end-bar').classList.toggle('hide',finished === null && !lost);
  $('message').classList.toggle('result',finished !== null || lost);
  $('message').dataset.result = lost ? 'connection' : finished === 0 ? 'draw'
    : finished === null ? '' : mode === 'local' || finished === own ? 'win' : 'loss';
  $('again').classList.toggle('hide',finished === null || lost);
  $('again').textContent = mode === 'online' ? (wantMine ? 'Aguardando adversário...' : 'Pedir revanche') : 'Jogar novamente';
  $('again').disabled = wantMine;
}

function select(i) {
  if (!canPlay() || !$('promotion').classList.contains('hide')) return;
  const matches = options.filter(m => m.path[path.length] === i);
  if (matches.length) {
    path.push(i);
    const complete = matches.filter(m => m.path.length === path.length);
    if (!complete.length) {
      const origin = path.at(-2) ?? from;
      const victim = matches[0].victims[path.length - 1];
      options = matches;
      render();
      animatePiece([origin, i], {jump: true});
      moveFeedback({path:[i], victims:[victim]}, {preview:true});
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

function animatePiece(route, {knight = false, jump = false} = {}) {
  if (reducedMotion.matches) return;
  const destination = buttons[route.at(-1)];
  const piece = destination.firstElementChild;
  if (!piece?.animate) return;
  const finish = destination.getBoundingClientRect();
  const points = route.map(index => {
    const cell = buttons[index].getBoundingClientRect();
    return [cell.left - finish.left, cell.top - finish.top];
  });
  const frames = [];
  const add = ([x, y], offset, scale = 1) => {
    frames.push({transform:`translate(${x}px, ${y}px) scale(${scale})`,offset});
  };
  add(points[0], 0);
  const legs = points.length - 1;
  for (let i = 1; i <= legs; i++) {
    const [x,y] = points[i - 1];
    const [nextX,nextY] = points[i];
    if (knight) add(Math.abs(x) > Math.abs(y) ? [nextX,y] : [x,nextY], .62, 1.13);
    else add([(x + nextX) / 2, (y + nextY) / 2 - (jump ? 5 : 1)], (i - .5) / legs, jump ? 1.18 : 1.05);
    add(points[i], i / legs);
  }
  piece.classList.add('in-motion');
  const duration = knight ? 300 : Math.min(560, legs * (jump ? 200 : 190));
  const animation = piece.animate(frames, {duration, easing:'cubic-bezier(.2,.75,.2,1)'});
  const finishMotion = () => piece.classList.remove('in-motion');
  animation.finished.then(finishMotion, finishMotion);
}

function animateMove(move, completedLegs = 0) {
  const route = [move.from, ...move.path].slice(completedLegs);
  if (!chess) {
    animatePiece(route, {jump: Boolean(move.victims.length)});
    return;
  }
  const to = move.path[0];
  const kind = rules.board()[to]?.kind;
  animatePiece(route, {knight:kind === 'n' && !move.promotion});
  if (kind === 'k' && Math.abs(to - move.from) === 2) {
    const right = to > move.from;
    animatePiece(right ? [move.from + 3, to - 1] : [move.from - 4, to + 1]);
  }
}

function moveFeedback(move, {preview = false, completedLegs = 0} = {}) {
  const capture = Boolean(move.captured || move.victims.length);
  const destination = buttons[move.path.at(-1)];
  const color = chess ? '#f8c379' : '#fb9087';
  if (capture) {
    for (const victim of move.victims.slice(completedLegs)) effects?.hit(buttons[victim], {color, kind:'impact'});
  } else {
    effects?.hit(destination, {color, kind:'soft'});
  }
  const outcome = preview ? null : finished;
  if (outcome !== null) {
    const won = outcome !== 0 && (mode === 'local' || outcome === own);
    effects?.hit($('message'), {color:won ? color : '#a4b8d8', kind:won ? 'win' : 'spark'});
    if (sound) effects?.sound(outcome === 0 ? 'draw' : won ? 'win' : capture ? 'capture' : 'slide');
  } else if (sound) {
    effects?.sound(capture ? 'capture' : (!preview && rules.check?.()) ? 'turn' : 'slide');
  }
}

function apply(move) {
  const completedLegs = from === move.from && path.length > 1 ? path.length - 1 : 0;
  rules.play(move);
  moves.push({from:move.from,path:move.path,promotion:move.promotion ?? null});
  ply++;
  lastMove = [move.from, move.path.at(-1)];
  resetSelection();
  finished = rules.result();
  if (finished !== null) {
    if (finished === 1) score[0]++;
    if (finished === -1) score[1]++;
    roundActive = false;
  }
  render();
  animateMove(move, completedLegs);
  moveFeedback(move, {completedLegs});
}

function renderScore() {
  $('score').innerHTML = `<span>Você <strong>${mode === 'online' && own === -1 ? score[1] : score[0]}</strong></span><span>×</span><span>Adversário <strong>${mode === 'online' && own === -1 ? score[0] : score[1]}</strong></span>`;
  const labels = $('score').querySelectorAll('span');
  labels[0].firstChild.textContent = (mode === 'online' ? onlineNames.mine : $('local-name').value.trim() || label(1))+' ';
  const firstSide = mode === 'online' ? own : 1;
  labels[0].classList.toggle('active',finished === null && !lost && rules.turn() === firstSide);
  labels[2].classList.toggle('active',finished === null && !lost && rules.turn() !== firstSide);
  labels[0].setAttribute('aria-label',label(firstSide)+': '+labels[0].textContent+' vitórias');
  labels[2].firstChild.textContent = (mode === 'local' ? $('second-name').value.trim() || label(-1) : mode === 'ai' ? 'Computador' : onlineNames.theirs)+' ';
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
  if (mode === 'online') {
    if (lost || !conn) return;
    if (!onlineSession.host) {
      conn.send({type:'move',roundId,ply,from:move.from,path:move.path,promotion:move.promotion ?? null});
      return;
    }
    apply(move);
    publishPosition();
  } else {
    apply(move);
  }
  if (sound && !reducedMotion.matches) navigator.vibrate?.(move.captured || move.victims.length ? [25,40,25] : 12);
  if (mode === 'ai' && finished === null) timer = setTimeout(ai,300);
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
    if (rules !== position || mode !== 'ai' || !thinking) return;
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

function cleanup() {
  clearTimeout(timer);
  stopChessEngine();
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
  const animateLast = !host && mode === 'online' && !lost &&
    position.roundId === roundId && position.moves.length === ply + 1;
  const completedLegs = animateLast && from === position.moves.at(-1)?.from && path.length > 1 ? path.length - 1 : 0;
  const engine = create();
  let replayedMove;
  for (const entry of position.moves) {
    const move = findMove(engine,entry);
    if (!move) return false;
    replayedMove = move;
    engine.play(move);
  }
  mode = 'online';
  own = position.hostSide * (host ? 1 : -1);
  onlineNames = {mine:host ? position.hostName : position.guestName,theirs:host ? position.guestName : position.hostName};
  rules = engine;
  moves = position.moves.slice();
  ply = moves.length;
  roundId = position.roundId;
  score = position.score.slice();
  finished = rules.result();
  roundActive = finished === null;
  const last = moves.at(-1);
  lastMove = last ? [last.from,last.path.at(-1)] : null;
  lost = false;
  wantMine = wantTheirs = false;
  resetSelection();
  $('mode').textContent = 'Online · ' + label(own);
  show('game');
  render();
  if (animateLast && replayedMove) {
    animateMove(replayedMove, completedLegs);
    moveFeedback(replayedMove, {completedLegs});
  }
  return true;
}
function waitingRoom(waiting) {
  $('lobby').classList.toggle('waiting',waiting);
  $('room-badge').classList.toggle('hide',!waiting);
  $('invite').classList.toggle('hide',!waiting);
  $('lobby-title').textContent = waiting ? 'Aguardando amigo' : $('join').classList.contains('hide') ? 'Partida Online' : 'Entrar na sala';
  $('lobby-back').textContent = waiting ? '← Cancelar' : '← Voltar';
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
  status(''); $('lobby-status').textContent='Sala pronta';
  if (join) (fromInvite ? $('join-name') : $('code')).focus();
}

function connect(host, saved = null) {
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
          else $('message').textContent = 'O adversário quer revanche.';
        }
      } else if (!host && message.type === 'rematch' && finished !== null && !lost) {
        $('message').textContent = 'O adversário quer revanche.';
      }
    }
  });
}

const validRoom = value => new RegExp('^'+family+'-[a-z0-9]{7}$').test(value);
async function copy(text) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard indisponível');
    await navigator.clipboard.writeText(text);
    status('Copiado!');
  } catch { prompt('Copie o texto abaixo:',text); }
}

let setupMode = 'ai';
function configure(next) {
  setupMode = next;
  $('setup-heading').textContent = next === 'local' ? '2 Jogadores' : 'Contra o Computador';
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
$('share-link').onclick = async () => {
  roomReturn.save(onlineSession && {...onlineSession,code:onlineSession.room});
  const link = location.origin+location.pathname+'#'+room;
  if (navigator.share) {
    try { await navigator.share({title:document.title,text:'Vamos jogar '+document.title+'?',url:link}); return; }
    catch (error) { if (error?.name === 'AbortError') return; }
  }
  window.open('https://api.whatsapp.com/send?text='+encodeURIComponent('Vamos jogar '+document.title+'? '+link),'_blank','noopener');
};
$('copy-code').onclick = () => copy(room);
$('copy-link').onclick = () => {
  roomReturn.save(onlineSession && {...onlineSession,code:onlineSession.room});
  copy(location.origin+location.pathname+'#'+room);
};
document.querySelectorAll('.back-menu').forEach(button => {
  button.onclick = () => {
    cleanup();
    clearHostRoom();
    roomReturn.clear();
    roundActive = false;
    $('score').replaceChildren();
    $('setup').classList.add('hide');
    document.querySelector('.modes').classList.remove('hide');
    history.replaceState(null,'',location.pathname+location.search);
    show('menu');
  };
});
const invited = location.hash.slice(1);
const fromTab = readHostRoom();
const saved = fromTab && (!invited || invited === fromTab.room) ? fromTab : roomReturn.read(invited);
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
