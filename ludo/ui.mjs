import {BASE, COLORS, FINISH, HOME, SAFE, TRACK, coordinate, createGame, legalMoves, move, pass, roll} from './game.mjs';
import {mountOnline} from './online.mjs';

const get = id => document.getElementById(id);
const main = document.querySelector('main');
const board = get('board');
const setup = get('setup');
const die = get('die');
const action = get('roll');
const pieces = get('pieces');
const players = get('players');
const turn = get('turn-title');
const message = get('message');
const rules = get('rules');
const restart = get('restart-dialog');
let match;
let onlineState;
let screen = 'menu';
let renderKey = '';
let menuAction = 'create-menu';
const screens = ['menu', 'local', 'create', 'join', 'lobby', 'game'];
const menuActions = ['create-menu', 'local-menu', 'join-menu', 'open-rules'];

function show(next) {
  if (screen === next) return;
  if (screen === 'menu' && menuActions.includes(document.activeElement?.id)) {
    menuAction = document.activeElement.id;
  }
  screen = next;
  main.dataset.screen = next;
  for (const id of screens) get(id).hidden = id !== next;
  if (next !== 'game') {
    onlineState = match = null;
    renderKey = '';
    get(next === 'menu' ? menuAction : next + '-title').focus({preventScroll: true});
  }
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

const cells = new Map();
function addSquare(position, color, kind = '') {
  const node = tile('square ' + kind, position, color);
  cells.set(position.join('/'), node);
  board.append(node);
}

for (const [index, position] of TRACK.entries()) {
  const start = COLORS.find(color => color.start === index);
  addSquare(position, start?.id, SAFE.has(index) ? 'safe' : '');
}
for (const [index, color] of COLORS.entries()) {
  const base = tile('base', color.base, color.id);
  base.textContent = color.name;
  board.append(base);
  for (let piece = 0; piece < 4; piece++) board.append(tile('slot', coordinate(index, piece, BASE), color.id));
  for (let pos = HOME; pos < FINISH; pos++) addSquare(coordinate(index, 0, pos), color.id, 'lane');
}
board.append(tile('center', [6,6]));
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
      const token = document.createElement('span');
      token.className = 'token';
      token.dataset.color = COLORS[player.color].id;
      token.textContent = progress === BASE ? index + 1 : COLORS[player.color].mark + (index + 1);
      token.classList.toggle('available', seat === game.turn && options.some(option => option.piece === index));
      groups.get(key).tokens.push(token);
    }
  }
  tokenLayer.replaceChildren(...Array.from(groups.values(), ({position, tokens}) => {
    const square = tile('stack', position);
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

function piecePosition(progress) {
  if (progress === BASE) return 'Na base';
  if (progress === FINISH) return 'Na chegada';
  if (progress >= HOME) return 'Faixa final, faltam ' + (FINISH - progress);
  return 'Percurso, casa ' + (progress + 1);
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function describeMove(result) {
  if (!result) return '';
  const feedback = [];
  if (result.captures.length) feedback.push('Peça adversária voltou para a base.');
  if (result.to === FINISH) feedback.push('Peça na chegada.');
  if (result.extra) feedback.push('O 6 deu uma rolagem extra.');
  return feedback.join(' ');
}

function render(feedback) {
  const active = match.players[match.turn];
  const {color} = active;
  const side = COLORS[color];
  const room = onlineState;
  const abandoned = room?.outcome === 'abandoned';
  const finished = match.phase === 'finished' || abandoned;
  const mine = !room || room.seat === match.turn;
  const available = !finished && mine && (!room || room.connected && !room.pending && !room.leaving
    && room.everyoneOnline && !room.pause?.active);
  const name = room?.players[match.turn]?.name ?? side.name;
  const caption = room && mine && !finished ? 'Sua vez · ' + side.name : 'Vez de ' + name;
  setText(turn, abandoned ? 'Rodada encerrada' : finished ? name + ' venceu!' : caption);
  turn.dataset.color = side.id;
  setText(die, String(match.die ?? '–'));
  die.setAttribute('aria-label', match.die === null ? 'Dado sem resultado' : 'Dado: ' + match.die);
  const prompts = {
    roll: 'Role o dado.',
    move: 'Saiu ' + match.die + '. Escolha uma peça destacada.',
    pass: 'Saiu ' + match.die + '. Nenhuma peça pode avançar.',
    finished: name + ' levou as quatro peças à chegada.',
  };
  const prompt = abandoned ? 'Uma pessoa saiu da sala.'
    : room?.leaving ? 'Confirmando sua saída…'
    : room && !room.connected ? 'Reconectando… Sua sala continua salva.'
    : room?.pending ? 'Confirmando a ação…'
    : !finished && room && (room.pause?.active || !room.everyoneOnline) ? 'Aguarde a reconexão dos jogadores.'
    : !finished && !mine ? 'Aguarde sua vez.' : prompts[match.phase];
  setText(message, [feedback, prompt].filter(Boolean).join(' '));
  action.hidden = finished || !mine || !['roll', 'pass'].includes(match.phase);
  action.disabled = !available;
  setText(action, match.phase === 'pass' ? 'Passar a vez' : 'Rolar dado');
  pieces.hidden = finished || !mine;
  get('restart').hidden = Boolean(room);
  get('online-game-actions').hidden = !room;
  if (room) renderOnlineActions(room);
  const key = JSON.stringify([match, available, room?.seat, room?.players.map(player => player.name)]);
  if (renderKey === key) return;
  renderKey = key;
  drawTokens(match, available);
  const positions = active.pieces;
  const valid = new Set(available ? legalMoves(match).map(option => option.piece) : []);
  pieces.replaceChildren(...positions.map((progress, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.piece = index;
    button.dataset.color = side.id;
    button.disabled = !valid.has(index);
    button.setAttribute('aria-describedby', 'message');
    const title = document.createElement('strong');
    title.textContent = 'Peça ' + (index + 1);
    const detail = document.createElement('span');
    detail.textContent = piecePosition(progress);
    button.append(title, detail);
    return button;
  }));
  players.replaceChildren(...match.players.map((player, index) => {
    const item = document.createElement('li');
    item.dataset.color = COLORS[player.color].id;
    const playerName = room ? room.players[index].name + ' · ' : '';
    item.textContent = playerName + COLORS[player.color].name + ' ' + player.pieces.filter(pos => pos === FINISH).length + '/4';
    if (player.color === color) item.setAttribute('aria-current', 'true');
    return item;
  }));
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
  const piece = pieces.hidden ? null : pieces.querySelector('button:enabled');
  const rematch = get('rematch');
  const fallback = !onlineState ? get('restart') : !rematch.hidden && !rematch.disabled ? rematch : get('leave-game');
  (piece ?? (action.hidden || action.disabled ? fallback : action)).focus();
}

get('local-menu').addEventListener('click', () => show('local'));
setup.addEventListener('submit', event => {
  event.preventDefault();
  match = createGame(Number(new FormData(setup).get('seats')));
  onlineState = null;
  show('game');
  render();
  turn.focus();
});

action.addEventListener('click', () => {
  if (onlineState) {
    online.send(match.phase === 'pass' ? 'pass' : 'roll');
    return;
  }
  match = match.phase === 'pass' ? pass(match) : roll(match, Math.floor(Math.random() * 6) + 1);
  render();
  focusAction();
});

pieces.addEventListener('click', event => {
  const button = event.target.closest('button[data-piece]');
  if (!button) return;
  const index = Number(button.dataset.piece);
  if (onlineState) {
    online.send('move', {piece: index});
    return;
  }
  const result = move(match, index);
  if (!result) return;
  match = result.game;
  render(describeMove(result));
  focusAction();
});

for (const button of document.querySelectorAll('[data-rules]')) {
  button.addEventListener('click', () => rules.showModal());
}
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
});

function reset() {
  show('local');
}

const online = mountOnline({show, focusAction, renderMatch(state) {
  onlineState = state;
  match = state.match;
  render(state.outcome === 'abandoned' ? '' : describeMove(state.lastMove));
}});
for (const id of menuActions) get(id).disabled = false;
