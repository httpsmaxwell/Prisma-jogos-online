import {BASE, COLORS, FINISH, HOME, SAFE, TRACK, coordinate, createGame, goalFor, legalMoves, move, roll} from './game.mjs';
import {computerMove} from './computer.mjs';
import {mountOnline} from './online.mjs';
import {ROLL_MS, compareMoves, moveAnimations, paintFace, readTokenCenters} from './motion.mjs';
import {createSound} from './sound.mjs';

const get = id => document.getElementById(id);
const main = document.querySelector('main');
const board = get('board');
const die = get('die');
const action = get('roll');
const players = get('players');
const turn = get('turn-title');
const message = get('message');
const rules = get('rules');
const restart = get('restart-dialog');
const sound = createSound(get('sound-btn'));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canAnimate = () => !reducedMotion.matches && !document.hidden;
let match;
let onlineState;
let paintedMatch;
let paintedRound;
let effect;
let lastFeedback = '';
let skippedRoll = '';
let legacyPassRevision;
let computerGame = false;
let computerTimer;
let screen = 'menu';
let renderKey = '';
let rosterKey = '';
let menuAction = 'create-menu';
const screens = ['menu', 'computer', 'local', 'create', 'join', 'lobby', 'game'];
const menuActions = ['create-menu', 'computer-menu', 'local-menu', 'join-menu', 'open-rules'];

function show(next) {
  if (screen === next) return;
  if (screen === 'menu' && menuActions.includes(document.activeElement?.id)) {
    menuAction = document.activeElement.id;
  }
  screen = next;
  main.dataset.screen = next;
  for (const id of screens) get(id).hidden = id !== next;
  if (next !== 'game') {
    clearTimeout(computerTimer);
    computerTimer = undefined;
    stopEffect();
    sound.silence();
    onlineState = match = null;
    paintedMatch = paintedRound = null;
    renderKey = rosterKey = '';
    legacyPassRevision = null;
    get(next === 'menu' ? menuAction : next + '-title').focus({preventScroll: true});
  } else if (canAnimate()) {
    get('game').animate?.([{opacity:.68, transform:'translateY(3px)'}, {opacity:1, transform:'none'}],
      {duration:200, easing:'ease-out'});
  }
}

for (let index = 0; index < 9; index++) {
  const pip = document.createElement('i');
  pip.className = 'pip';
  die.querySelector('.pips').append(pip);
}

function place(node, [row, col]) {
  node.style.setProperty('--row', row);
  node.style.setProperty('--col', col);
  return node;
}

function tile(className, position, color) {
  const node = place(document.createElement('span'), position);
  node.className = className;
  if (color) node.dataset.color = color;
  return node;
}

const surface = document.createElement('div');
surface.className = 'board-surface';
surface.setAttribute('aria-hidden', 'true');
board.append(surface);
const cells = new Map();
function addSquare(position, color, kind = '') {
  const node = tile('square ' + kind, position, color);
  cells.set(position.join('/'), node);
  surface.append(node);
}

for (const [index, position] of TRACK.entries()) {
  const start = COLORS.find(color => color.start === index);
  addSquare(position, start?.id, SAFE.has(index) ? 'safe' : '');
}
for (const [index, color] of COLORS.entries()) {
  const base = tile('base', color.base, color.id);
  base.textContent = color.name;
  surface.append(base);
  for (let piece = 0; piece < 4; piece++) surface.append(tile('slot', coordinate(index, piece, BASE), color.id));
  for (let pos = HOME; pos < FINISH; pos++) addSquare(coordinate(index, 0, pos), color.id, 'lane');
}
surface.append(tile('center', [6,6]));
for (const [index, color] of COLORS.entries()) {
  addSquare(coordinate(index, 0, FINISH), color.id, 'finish');
}

const tokenLayer = document.createElement('div');
tokenLayer.className = 'tokens';
board.append(tokenLayer);

function drawTokens(game, canPlay = true) {
  const groups = new Map();
  const options = canPlay ? legalMoves(game) : [];
  for (const cell of cells.values()) cell.classList.remove('destination');
  const current = game.players[game.turn];
  for (const {piece, to} of options) {
    cells.get(coordinate(current.color, piece, to).join('/'))?.classList.add('destination');
  }
  for (const [seat, player] of game.players.entries()) {
    for (const [index, progress] of player.pieces.entries()) {
      const [row, col] = coordinate(player.color, index, progress);
      const key = row + '/' + col;
      if (!groups.has(key)) groups.set(key, {position: [row, col], tokens: []});
      const playable = seat === game.turn && options.some(option => option.piece === index);
      const color = COLORS[player.color];
      const token = document.createElement(playable ? 'button' : 'span');
      token.className = 'token';
      token.dataset.color = color.id;
      token.dataset.token = player.color + '-' + index;
      token.dataset.piece = index;
      token.append(pawn());
      if (playable) {
        const instruction = progress === BASE ? 'Tirar da base.' : 'Avançar ' + game.die + (game.die === 1 ? ' casa.' : ' casas.');
        token.type = 'button';
        token.classList.add('available');
        token.setAttribute('aria-label', color.name + ', peça ' + (index + 1) + '. ' + instruction);
      } else {
        token.setAttribute('aria-hidden', 'true');
      }
      groups.get(key).tokens.push(token);
    }
  }
  tokenLayer.replaceChildren(...Array.from(groups.values(), ({position, tokens}) => {
    const square = tile('token-cell', position);
    if (tokens.length > 1) {
      const columns = Math.ceil(Math.sqrt(tokens.length));
      square.style.setProperty('--columns', columns);
      square.style.setProperty('--lines', Math.ceil(tokens.length / columns));
      square.dataset.shared = '';
    }
    square.append(...tokens);
    return square;
  }));
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function pawn() {
  const shape = document.createElement('span');
  shape.className = 'pawn';
  shape.setAttribute('aria-hidden', 'true');
  return shape;
}

function isComputerTurn() {
  return computerGame && !onlineState && match.turn !== 0;
}

function playerName(index) {
  const side = COLORS[match.players[index].color];
  if (onlineState) return onlineState.players[index]?.name ?? side.name;
  if (!computerGame) return side.name;
  if (index === 0) return 'Você';
  return match.players.length === 2 ? 'Computador' : 'Computador ' + index;
}

function describeMove(result) {
  if (!result) return '';
  const feedback = [];
  if (result.captures.length) feedback.push('Peça adversária voltou para a base.');
  if (result.to === FINISH) feedback.push('Peça na chegada.');
  if (result.extra) feedback.push('O 6 deu uma rolagem extra.');
  return feedback.join(' ');
}

function render() {
  const active = match.players[match.turn];
  const {color} = active;
  const side = COLORS[color];
  const room = onlineState;
  const abandoned = room?.outcome === 'abandoned';
  const finished = match.phase === 'finished' || abandoned;
  const computerTurn = isComputerTurn();
  const mine = room ? room.seat === match.turn : !computerTurn;
  const available = !effect && !finished && mine && (!room || room.connected && !room.pending && !room.leaving
    && room.everyoneOnline && !room.pause?.active);
  const name = playerName(match.turn);
  const caption = (room || computerGame) && mine ? 'Sua vez · ' + side.name : 'Vez de ' + name;
  setText(turn, abandoned ? 'Rodada encerrada' : finished ? name + ' venceu!' : caption);
  turn.parentElement.dataset.color = side.id;
  if (effect?.kind === 'roll') die.setAttribute('aria-label', 'Dado rolando');
  else {
    paintFace(die, match.die);
    die.setAttribute('aria-label', match.die === null ? 'Dado sem resultado' : 'Dado: ' + match.die);
  }
  const prompts = {
    roll: 'Role o dado.',
    move: 'Saiu ' + match.die + '. Toque ou clique em uma peça destacada.',
    pass: 'Saiu ' + match.die + '. Nenhuma peça pode avançar.',
    finished: match.mode === 'quick' ? 'Primeira peça na chegada.' : 'Quatro peças na chegada.',
  };
  const prompt = abandoned ? 'Uma pessoa saiu da sala.'
    : room?.leaving ? 'Confirmando sua saída…'
    : room && !room.connected ? 'Reconectando… Sua sala continua salva.'
    : room?.pending ? 'Confirmando a ação…'
    : !finished && room && (room.pause?.active || !room.everyoneOnline) ? 'Aguarde a reconexão dos jogadores.'
    : effect?.kind === 'roll' ? 'Rolando o dado…'
    : effect?.kind === 'move' ? 'Movendo a peça…'
    : !finished && computerTurn ? 'Computador jogando…'
    : !finished && !mine ? 'Aguarde sua vez.' : prompts[match.phase];
  setText(message, [effect || finished ? '' : skippedRoll || lastFeedback, prompt].filter(Boolean).join(' '));
  action.hidden = finished || !mine || match.phase !== 'roll';
  action.disabled = !available;
  die.toggleAttribute('data-interactive', available && match.phase === 'roll');
  get('restart').hidden = Boolean(room);
  get('online-game-actions').hidden = !room;
  if (room) renderOnlineActions(room);
  renderPlayers(room, finished);
  const key = JSON.stringify([match, available, room?.seat]);
  if (renderKey === key) return;
  renderKey = key;
  drawTokens(match, available);
}

function renderPlayers(room, finished) {
  const key = match.players.map(player => player.color).join('/');
  if (key !== rosterKey) {
    rosterKey = key;
    players.replaceChildren(...match.players.map(({color}) => {
      const side = COLORS[color];
      const item = document.createElement('li');
      item.className = 'player-seat';
      item.dataset.color = side.id;
      const mark = document.createElement('span');
      mark.className = 'player-mark';
      mark.append(pawn());
      mark.setAttribute('aria-hidden', 'true');
      const information = document.createElement('div');
      const name = document.createElement('strong');
      name.className = 'player-name';
      const score = document.createElement('span');
      score.className = 'player-score';
      information.append(name, score);
      item.append(mark, information);
      return item;
    }));
  }
  match.players.forEach((player, index) => {
    const item = players.children[index];
    const participant = room?.players[index];
    const name = playerName(index) + (participant && room.seat === index ? ' (você)' : '');
    const progress = player.pieces.filter(pos => pos === FINISH).length + '/' + goalFor(match.mode) + ' na chegada';
    setText(item.querySelector('.player-name'), name);
    setText(item.querySelector('.player-score'), participant?.left ? 'Saiu da partida'
      : participant && !participant.online ? 'Ausente' : progress);
    if (!finished && index === match.turn) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
    item.toggleAttribute('data-winner', index === match.winner);
    if (index === match.winner) item.setAttribute('aria-label', name + ' venceu. ' + progress);
    else item.removeAttribute('aria-label');
  });
}

function stopEffect() {
  if (!effect) return;
  clearTimeout(effect.timer);
  clearInterval(effect.faces);
  for (const animation of effect.animations) animation.cancel();
  effect = null;
}

function focusAfterEffect() {
  if (screen === 'game' && !isComputerTurn() && (!onlineState || onlineState.seat === match.turn)
      && document.activeElement === document.body && !document.querySelector('dialog[open]')) focusAction();
}

function playRoll(current, result) {
  const faces = [2, 5, 3, 6, 1, 4].filter(value => value !== result);
  let index = 0;
  paintFace(die, faces[index++]);
  current.faces = setInterval(() => paintFace(die, faces[index++ % faces.length]), 68);
  const motion = die.animate?.([
    {transform:'translateY(0) rotate(0)'},
    {transform:'translateY(-8px) rotate(-17deg)',offset:.25},
    {transform:'translateY(1px) rotate(12deg)',offset:.54},
    {transform:'translateY(-3px) rotate(-6deg)',offset:.74},
    {transform:'translateY(0) rotate(0)'},
  ], {duration:ROLL_MS, easing:'ease-out'});
  if (motion) current.animations.push(motion);
  return ROLL_MS;
}

function present(feedback = '') {
  lastFeedback = feedback;
  const round = onlineState?.matchId ?? null;
  const change = paintedRound === round ? compareMoves(paintedMatch, match) : null;
  const newRound = paintedRound !== round;
  if (change || newRound) skippedRoll = '';
  if (change?.skipped || change?.kind === 'turn') {
    skippedRoll = 'Saiu ' + match.die + '. A vez passou automaticamente.';
  }
  paintedMatch = match;
  paintedRound = round;
  if (change || newRound) stopEffect();
  const animated = canAnimate() && change && ['roll','move'].includes(change.kind);
  const from = animated && change.kind === 'move' ? readTokenCenters(board) : null;
  if (animated) effect = {kind:change.kind, animations:[]};
  render();
  finishLegacyPass();
  scheduleComputer();
  if (!change) return;
  if (change.kind === 'turn') {
    sound.play('turn');
    return;
  }
  const current = effect;
  let duration = 0;
  if (current?.kind === 'roll') {
    duration = playRoll(current, change.value);
  } else if (current) {
    const motion = moveAnimations(board, from, change);
    current.animations = motion.animations;
    duration = motion.duration;
  }
  if (change.kind === 'roll') sound.play('roll');
  else {
    const steps = animated ? Math.max(1, change.forward.to - change.forward.from) : 1;
    const interval = Math.min(.09, duration / (1000 * steps));
    for (let index = 0; index < steps; index++) sound.play('step', index * interval);
    const cue = change.finished ? 'win' : change.arrived ? 'arrival' : change.captures.length ? 'capture' : null;
    if (cue) sound.play(cue, Math.max(0, duration - 190) / 1000);
  }
  if (current) current.timer = setTimeout(() => {
    if (effect !== current) return;
    stopEffect();
    render();
    finishLegacyPass();
    scheduleComputer();
    if (change.skipped) sound.play('turn');
    focusAfterEffect();
  }, duration);
}

function scheduleComputer() {
  if (computerTimer !== undefined || screen !== 'game' || !isComputerTurn() || effect ||
      match.phase === 'finished' || document.hidden || document.querySelector('dialog[open]')) return;
  computerTimer = setTimeout(() => {
    computerTimer = undefined;
    if (document.hidden || document.querySelector('dialog[open]')) return;
    if (match.phase === 'roll') {
      rollLocal();
    } else {
      const result = computerMove(match);
      if (result) playLocalMove(result);
    }
    focusAfterEffect();
  }, match.phase === 'roll' ? 420 : 260);
}

function finishLegacyPass() {
  // Rooms created before automatic turns can still be waiting for a pass.
  const room = onlineState;
  if (effect || !room?.connected || room.pending || room.leaving || !room.everyoneOnline ||
      room.pause?.active || room.phase !== 'game' || match.phase !== 'pass' || room.seat !== match.turn) return;
  const key = room.matchId + '/' + room.revision;
  if (legacyPassRevision === key) return;
  legacyPassRevision = key;
  online.send('pass');
}

function renderOnlineActions(room) {
  const participants = room.players.filter(player => !player.left);
  const missing = participants.filter(player => !room.ready.includes(player.id)).length;
  const accepted = room.ready.includes(room.players[room.seat]?.id);
  const rematch = get('rematch');
  rematch.hidden = room.phase !== 'result' || participants.length < 2;
  rematch.disabled = !room.connected || room.leaving || !room.everyoneOnline || room.pending || accepted && missing > 0;
  setText(rematch, missing === 0 ? 'Começar revanche' : 'Jogar novamente');
  get('leave-game').disabled = room.leaving;
  const status = get('rematch-status');
  status.hidden = rematch.hidden || !accepted || missing === 0;
  setText(status, missing === 1 ? 'Falta 1 aceite.' : 'Faltam ' + missing + ' aceites.');
}

function focusAction() {
  if (effect) return;
  const piece = board.querySelector('button.token.available');
  const rematch = get('rematch');
  const fallback = !onlineState ? get('restart') : !rematch.hidden && !rematch.disabled ? rematch : get('leave-game');
  (piece ?? (action.hidden || action.disabled ? fallback : action)).focus();
}

get('local-menu').addEventListener('click', () => show('local'));
get('computer-menu').addEventListener('click', () => show('computer'));
main.addEventListener('click', event => {
  if (event.target.closest('#game,#setup,#computer-setup,#create-form,#join-form,#lobby')) sound.unlock();
}, true);
function updateMotionPreference() {
  if (!effect || canAnimate()) return;
  stopEffect();
  render();
  finishLegacyPass();
  scheduleComputer();
}
reducedMotion.addEventListener('change', updateMotionPreference);
document.addEventListener('visibilitychange', () => {
  updateMotionPreference();
  scheduleComputer();
});

function startLocal(event) {
  event.preventDefault();
  const settings = new FormData(event.currentTarget);
  computerGame = settings.has('opponents');
  const seats = computerGame ? Number(settings.get('opponents')) + 1 : Number(settings.get('seats'));
  match = createGame(seats, settings.get('mode'));
  onlineState = null;
  show('game');
  present();
  turn.focus();
}
get('setup').addEventListener('submit', startLocal);
get('computer-setup').addEventListener('submit', startLocal);

function rollLocal() {
  match = roll(match, Math.floor(Math.random() * 6) + 1);
  present();
}

action.addEventListener('click', () => {
  if (action.disabled || action.hidden) return;
  if (onlineState) {
    online.send('roll');
    return;
  }
  rollLocal();
  if (!isComputerTurn()) focusAction();
});
die.addEventListener('click', () => {
  if (die.hasAttribute('data-interactive')) action.click();
});

function choosePiece(index) {
  if (effect || !match || isComputerTurn()) return;
  if (onlineState) {
    online.send('move', {piece: index});
    return;
  }
  const result = move(match, index);
  if (!result) return;
  playLocalMove(result);
  if (!isComputerTurn()) focusAction();
}

function playLocalMove(result) {
  match = result.game;
  present(describeMove(result));
}

board.addEventListener('click', event => {
  const token = event.target.closest('button.token.available');
  if (token) choosePiece(Number(token.dataset.piece));
});

for (const button of document.querySelectorAll('[data-rules]')) {
  button.addEventListener('click', () => rules.showModal());
}
rules.addEventListener('close', scheduleComputer);
get('restart').addEventListener('click', () => {
  if (match.winner !== null) {
    reset();
  } else {
    restart.returnValue = '';
    restart.showModal();
  }
});
restart.addEventListener('close', () => {
  if (restart.returnValue === 'restart') reset();
  else scheduleComputer();
});

function reset() {
  show(computerGame ? 'computer' : 'local');
}

const online = mountOnline({show, focusAction, renderMatch(state) {
  computerGame = false;
  onlineState = state;
  match = state.match;
  if (!state.connected) legacyPassRevision = null;
  if (effect && state.pause?.active) stopEffect();
  present(state.outcome === 'abandoned' ? '' : describeMove(state.lastMove));
}});
for (const id of menuActions) get(id).disabled = false;
