import {clearCloudSession, connectCloudTable, readCloudSession} from '../blackjack/cloud-client.mjs';
import {connectionStatusText, playerPresenceLabel} from '../prisma-connection.mjs';
import {createLobbyPlayerColors, lobbyParticipantSummary} from '../prisma-lobby-players.mjs';

const prefix = 'mind';
const screens = ['menu', 'setup', 'join', 'lobby', 'game'];
const get = id => document.getElementById(id);
const applyLobbyColor = createLobbyPlayerColors();

function element(tag, contents = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = contents;
  node.className = className;
  return node;
}
const validCode = code => /^mind-[a-z0-9]{7}$/.test(code);
const inviteUrl = code => location.origin + location.pathname + '#' + code;

let screen = 'menu';
let table, view, identity, attempt;
let connected = false;
let code = '';
let pending = null;
let generation = 0;
let shownResult = null;
let rosterKey = '';
let handsKey = '';

function show(next) {
  if (screen === next) return;
  screen = next;
  for (const id of screens) get(id).hidden = id !== next;
  document.querySelector('main').classList.toggle('playing', next === 'game');
}

function text(id, value) {
  const element = get(id);
  if (element.textContent !== value) element.textContent = value;
}

function message(id, value) {
  text(id, value);
  get(id).hidden = !value;
}

function notice(value) {
  message('notice', value);
  get('notice').dataset.state = value ? 'error' : '';
}

function setUrl(roomCode = '') {
  const url = location.pathname + location.search + (roomCode ? '#' + roomCode : '');
  if (url !== location.pathname + location.search + location.hash) history.replaceState(null, '', url);
}

function renderLobby() {
  show('lobby');
  const ready = Boolean(connected && code && view);
  text('room-status', ready ? 'Sala pronta' : view ? 'Conexão interrompida' : 'Conectando à sala…');
  get('room-status').dataset.state = ready ? 'ready' : view ? 'error' : 'pending';
  text('room-code', code || '—');
  const players = (view?.players || []).filter(player => !player.left);
  const key = JSON.stringify([code, identity?.id, view?.leaderId, players]);
  if (key !== rosterKey) {
    rosterKey = key;
    text('roster-title', players.length ? lobbyParticipantSummary(players) : 'Quem já chegou');
    get('roster').replaceChildren(...players.map((player, index) => {
      const row = element('li', '', 'lobby-player');
      applyLobbyColor(row, player.id, code);
      const avatar = element('span', String(index + 1), 'player-avatar');
      avatar.setAttribute('aria-hidden', 'true');
      const info = element('span', '', 'player-info');
      info.append(
        element('strong', player.name + (player.id === identity?.id ? ' (você)' : ''), 'player-name'),
        element('small', player.id === view.leaderId ? 'Líder · ' + playerPresenceLabel(player) : playerPresenceLabel(player), 'player-presence'),
      );
      row.append(avatar, info);
      return row;
    }));
  }
  const leader = Boolean(identity && view?.leaderId === identity.id);
  const enough = players.length >= 2;
  const everyoneOnline = players.every(player => player.online);
  get('start').hidden = Boolean(view) && !leader;
  get('start').disabled = !ready || !leader || !enough || !everyoneOnline || Boolean(pending);
  text('start-hint', !ready ? ''
    : !enough ? 'Convide pelo menos mais uma pessoa.'
    : !everyoneOnline ? 'Aguardando todos se conectarem.'
    : leader ? '' : 'Aguarde o líder iniciar.');
  for (const id of ['copy-code', 'copy-link', 'share-link']) get(id).disabled = !ready;
}

function changeScreen(next) {
  notice('');
  show(next);
}

function closeSession({leave = false} = {}) {
  generation++;
  if (leave) table?.leave();
  else table?.close();
  table = view = identity = pending = null;
  connected = false;
  code = '';
  shownResult = null;
  rosterKey = '';
  handsKey = '';
  for (const id of ['exit-dialog', 'result-dialog']) {
    if (get(id).open) get(id).close();
  }
}

function leave() {
  closeSession({leave: true});
  attempt = null;
  setUrl();
  notice('');
  message('connection-status', '');
  get('retry').hidden = true;
  show('menu');
}

function command(type, data = {}) {
  if (pending || !connected || table?.pause?.active) return;
  if (!table?.send({type, ...data})) {
    notice('Não foi possível enviar. Aguarde a conexão e tente novamente.');
    return;
  }
  notice('');
  pending = {type, card: data.card, round: view.round, matchId: view.matchId};
  render();
}

function renderHand(cards, disabled) {
  const hand = get('hand');
  const previous = Array.from(hand.children);
  if (previous.length !== cards.length || previous.some((button, i) => Number(button.value) !== cards[i])) {
    const focused = document.activeElement;
    const oldIndex = previous.indexOf(focused);
    const buttons = cards.map(card => {
      const button = previous.find(item => Number(item.value) === card) || document.createElement('button');
      button.type = 'button';
      button.value = String(card);
      button.dataset.rank = String(card);
      button.className = 'mind-card';
      button.textContent = String(card);
      button.setAttribute('aria-label', 'Jogar carta ' + card);
      button.setAttribute('aria-describedby', 'actions-status');
      button.disabled = disabled;
      return button;
    });
    hand.replaceChildren(...buttons);
    if (oldIndex >= 0) {
      const next = buttons.includes(focused) ? focused : buttons[Math.min(oldIndex, buttons.length - 1)];
      next?.focus({preventScroll: true});
    }
  } else {
    for (const button of previous) button.disabled = disabled;
  }
}

function renderPartners(players) {
  const key = JSON.stringify(players.map(({player, count}) => [player.id, player.name, player.online, player.left, count]));
  if (key === handsKey) return;
  handsKey = key;
  get('partner-hands').replaceChildren(...players.map(({player, count}) => {
    const row = element('li');
    const stack = element('div', '', 'card-backs');
    stack.setAttribute('aria-hidden', 'true');
    stack.append(...Array.from({length: count}, () => element('span', '◆', 'card-back')));
    const status = player.left ? 'Saiu da partida' : !player.online ? 'Reconectando…'
      : count === 1 ? '1 carta' : count + ' cartas';
    row.append(element('strong', player.name), stack, element('small', status));
    if (!player.online && !player.left) row.setAttribute('aria-label', player.name + ', ' + count + ' cartas, reconectando');
    return row;
  }));
}

function renderResult() {
  const match = view.matchId;
  const accepts = view.ready || [];
  const accepted = accepts.includes(identity.id);
  const confirmed = view.players.every(player => accepts.includes(player.id));
  const left = view.outcome === 'abandoned' || view.players.some(player => player.left);
  const unavailable = left || !connected || Boolean(table?.pause?.active) || view.players.some(player => !player.online);
  const missing = view.players.filter(player => !accepts.includes(player.id)).length;
  const status = left ? 'Um jogador saiu da partida.'
    : unavailable ? 'Aguarde todos se reconectarem.'
    : pending ? 'Enviando…'
    : accepted && !confirmed ? missing === 1 ? 'Falta 1 aceite.' : 'Faltam ' + missing + ' aceites.'
    : '';
  text('result-title', view.outcome === 'win' ? 'Vocês venceram!' : 'Fim da partida');
  text('result-text', view.outcome === 'win'
    ? 'A equipe completou as seis rodadas.'
    : left ? 'A partida terminou após a saída de um jogador.'
    : 'A equipe atingiu o limite de erros na rodada ' + view.round + '.');
  text('rematch-status', status);
  text('rematch', confirmed ? 'Começar revanche' : 'Jogar novamente');
  get('rematch').disabled = unavailable || Boolean(pending) || (accepted && !confirmed);
  if (shownResult !== match && !get('exit-dialog').open && !get('help-dialog').open) {
    shownResult = match;
    if (!get('result-dialog').open) get('result-dialog').showModal();
  }
}

function render() {
  if (!view || view.phase === 'lobby') {
    renderLobby();
    return;
  }
  show('game');
  const paused = Boolean(table?.pause?.active || view.pause?.active);
  const partnerAway = view.players.some(player => !player.online || player.left);
  const finished = Boolean(view.outcome);
  const unavailable = !connected || paused || partnerAway || finished || Boolean(pending);
  const direction = view.direction === 'desc' ? 'Decrescente' : 'Crescente';
  const last = view.lastPlay;
  text('round-number', 'Rodada ' + view.round + ' de ' + view.totalRounds);
  text('direction', direction);
  text('errors', 'Erros ' + view.mistakes + ' de ' + view.maxMistakes);
  const players = view.players.map((player, seat) => ({player, count: view.cardCounts?.[seat] ?? view.partnerCount ?? 0}));
  renderPartners(players.filter(({player}) => player.id !== identity.id));
  text('last-card-label', last && last.round !== view.round ? 'Última carta da rodada anterior' : 'Última carta');
  text('last-card', last ? String(last.card) : '—');
  if (last) get('last-card').dataset.rank = String(last.card);
  else delete get('last-card').dataset.rank;
  const player = last?.seat === view.seat ? 'Você' : view.players[last?.seat]?.name || 'Seu colega';
  text('move-status', last ? player + ' jogou ' + last.card + (last.correct ? ' na ordem.' : ' fora da ordem.') : '');
  renderHand(view.hand || [], unavailable);
  text('actions-status', finished ? 'Partida encerrada.'
    : !connected ? 'Reconectando… Sua sala continua salva.'
    : paused || partnerAway ? 'Aguarde a equipe se reconectar.'
    : pending ? 'Enviando a jogada…'
    : (view.hand || []).length === 0 ? 'Sua mão está vazia. Aguarde o restante da equipe.'
    : view.direction === 'desc' ? 'Jogue quando achar que tem a maior carta da equipe.' : 'Jogue quando achar que tem a menor carta da equipe.');
  get('show-result').hidden = !finished;
  if (finished) renderResult();
  else {
    shownResult = null;
    if (get('result-dialog').open) get('result-dialog').close();
  }
}

function openTable(options) {
  closeSession();
  attempt = options;
  const current = generation;
  notice('');
  get('retry').hidden = true;
  message('connection-status', '');
  renderLobby();
  table = connectCloudTable({
    prefix,
    endpoint: 'the-mind',
    ...options,
    onIdentity(value) {
      if (current === generation) identity = value;
    },
    onRoom(roomCode) {
      if (current !== generation) return;
      code = roomCode;
      setUrl(code);
      render();
    },
    onState(value) {
      if (current !== generation) return;
      if (value.removed || value.phase === 'closed') {
        clearCloudSession(prefix, code);
        closeSession();
        attempt = null;
        setUrl();
        message('connection-status', '');
        get('retry').hidden = true;
        show('menu');
        notice('A sala foi encerrada.');
        return;
      }
      if (pending?.type === 'start' && value.phase !== 'lobby') pending = null;
      if (pending?.type === 'message' && value.ready?.includes(identity?.id)) pending = null;
      if (pending?.type === 'play' && (value.outcome || value.round !== pending.round || !value.hand?.includes(pending.card))) pending = null;
      if (pending?.matchId && value.matchId !== pending.matchId) pending = null;
      view = value;
      render();
    },
    onConnection(value) {
      if (current !== generation) return;
      connected = value;
      if (!value) pending = null;
      render();
    },
    onStatus(value) {
      if (current === generation) message('connection-status', connectionStatusText(value, {confirmed: Boolean(view)}));
    },
    onError(value) {
      if (current !== generation) return;
      pending = null;
      const expired = /sala.*(?:expirou|expirada|não encontrada|encerrada)|participação.*(?:não foi encontrada|foi encerrada)/i.test(value);
      if (expired && (options.roomCode || code)) {
        const previousCode = options.roomCode || code;
        clearCloudSession(prefix, previousCode);
        closeSession();
        attempt = null;
        setUrl();
        get('join-code').value = previousCode;
        get('retry').hidden = true;
        get('guest-name').value = options.name;
        show('join');
        message('connection-status', '');
      } else {
        get('retry').hidden = false;
        render();
      }
      notice(value);
    },
    onRecovered() {
      if (current !== generation) return;
      notice('');
      get('retry').hidden = true;
    },
  });
}

function openJoin(value = '') {
  get('join-code').value = value;
  changeScreen('join');
}

function enter(event, create) {
  event.preventDefault();
  const name = get(create ? 'name' : 'guest-name').value.trim();
  const roomCode = create ? '' : get('join-code').value.trim().toLowerCase();
  if (!name) {
    notice('Digite seu nome para continuar.');
    get(create ? 'name' : 'guest-name').focus();
    return;
  }
  if (!create && !validCode(roomCode)) {
    notice('Confira o código da sala. Ele começa com mind-.');
    get('join-code').focus();
    return;
  }
  try { localStorage.setItem('prisma_player_name', name); } catch {}
  openTable({name, roomCode, create, saved: create ? null : readCloudSession(prefix, roomCode)});
}

get('create-menu').onclick = () => changeScreen('setup');
get('join-menu').onclick = () => openJoin();
get('create-form').onsubmit = event => enter(event, true);
get('join-form').onsubmit = event => enter(event, false);
for (const button of document.querySelectorAll('.back-menu')) {
  button.onclick = () => {
    setUrl();
    changeScreen('menu');
  };
}
for (const button of document.querySelectorAll('.how-to')) button.onclick = () => get('help-dialog').showModal();
get('close-help').onclick = () => get('help-dialog').close();
get('help-dialog').addEventListener('close', () => { if (view?.outcome) render(); });
get('exit-dialog').addEventListener('close', () => { if (view?.outcome) render(); });

get('share-link').onclick = () => {
  if (!code) return;
  const url = inviteUrl(code);
  void window.PrismaInvite.share({url, title: 'The Mind · Prisma', text: 'Vamos jogar em equipe?', copy: () => window.PrismaCopy(url)});
};
get('copy-link').onclick = () => { if (code) void window.PrismaCopy(inviteUrl(code)); };
get('copy-code').onclick = () => { if (code) void window.PrismaCopy(code, {success: 'Código copiado!'}); };
get('retry').onclick = () => {
  if (view) table?.reconnect();
  else if (attempt) openTable(attempt);
};

get('start').onclick = () => { if (!get('start').disabled) command('start'); };
get('hand').onclick = event => {
  const card = event.target.closest('button');
  if (card && !card.disabled) command('play', {card: Number(card.value), round: view.round});
};
get('show-result').onclick = () => get('result-dialog').showModal();
get('rematch').onclick = () => {
  if (get('rematch').disabled) return;
  const ready = view.ready || [];
  if (view.players.every(player => ready.includes(player.id))) command('rematch');
  else command('message', {message: {type: 'prisma-rematch-ready', round: view.matchId}});
};
get('leave-lobby').onclick = leave;
get('leave-game').onclick = () => get('exit-dialog').showModal();
get('leave-result').onclick = leave;
get('result-dialog').querySelector('a').addEventListener('click', event => {
  if (!event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey && event.button === 0) leave();
});
get('exit-cancel').onclick = () => get('exit-dialog').close();
get('exit-confirm').onclick = leave;

try {
  const previous = localStorage.getItem('prisma_player_name') || '';
  get('name').value = previous;
  get('guest-name').value = previous;
  const theme = localStorage.getItem('prisma_theme');
  if (theme) document.documentElement.dataset.theme = theme;
} catch {}

function openInvitation() {
  const invited = location.hash.slice(1).toLowerCase();
  if (invited && invited === code) return;
  closeSession();
  attempt = null;
  message('connection-status', '');
  get('retry').hidden = true;
  if (!validCode(invited)) {
    changeScreen('menu');
    return;
  }
  const saved = readCloudSession(prefix, invited);
  if (saved) openTable({name: saved.name, roomCode: invited, saved, create: false});
  else openJoin(invited);
}

addEventListener('hashchange', openInvitation);
if (location.hash) openInvitation();
