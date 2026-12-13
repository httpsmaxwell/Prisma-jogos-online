import {clearCloudSession, connectCloudTable, readCloudSession} from '../blackjack/cloud-client.mjs';
import {connectionStatusText} from '../prisma-connection.mjs';

const prefix = 'mind';
const screens = ['menu', 'setup', 'join', 'lobby', 'game'];
const get = id => document.getElementById(id);
const validCode = code => /^mind-[a-z0-9]{7}$/.test(code);
const inviteUrl = code => location.origin + location.pathname + '#' + code;

let screen = 'menu';
let table, view, identity, attempt;
let connected = false;
let code = '';
let pending = null;
let generation = 0;
let shownResult = null;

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
  text('lobby-info', ready ? 'Envie o convite para começar quando seu amigo entrar.' : '');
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

function renderResult(partner) {
  const match = view.matchId;
  const accepts = view.ready || [];
  const accepted = accepts.includes(identity.id);
  const partnerAccepted = accepts.includes(partner?.id);
  const unavailable = !connected || Boolean(table?.pause?.active) || !partner?.online || partner.left;
  const confirmed = accepted && partnerAccepted;
  const status = unavailable
    ? partner?.left ? 'Seu amigo saiu da partida.' : 'Aguarde os dois jogadores reconectarem.'
    : pending ? 'Enviando…'
    : accepted && !partnerAccepted ? 'Aguardando seu amigo aceitar.'
    : partnerAccepted && !accepted ? 'Seu amigo aceitou jogar novamente.'
    : '';
  text('result-title', view.outcome === 'win' ? 'Vocês venceram!' : 'Fim da partida');
  text('result-text', view.outcome === 'win'
    ? 'A dupla completou as seis rodadas.'
    : 'A dupla atingiu o limite de erros na rodada ' + view.round + '.');
  text('rematch-status', status);
  text('rematch', confirmed ? 'Começar revanche' : 'Jogar novamente');
  get('rematch').disabled = unavailable || Boolean(pending) || (accepted && !partnerAccepted);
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
  const partner = view.players.find(player => player.id !== identity?.id);
  const paused = Boolean(table?.pause?.active || view.pause?.active);
  const partnerAway = !partner || !partner.online || partner.left;
  const finished = Boolean(view.outcome);
  const unavailable = !connected || paused || partnerAway || finished || Boolean(pending);
  const direction = view.direction === 'desc' ? 'Decrescente' : 'Crescente';
  const last = view.lastPlay;
  text('round-number', 'Rodada ' + view.round + ' de ' + view.totalRounds);
  text('direction', direction);
  text('errors', 'Erros ' + view.mistakes + ' de ' + view.maxMistakes);
  text('partner-count', partner?.left ? 'Seu amigo saiu' : 'Cartas do seu amigo: ' + view.partnerCount);
  text('last-card-label', last && last.round !== view.round ? 'Última carta da rodada anterior' : 'Última carta');
  text('last-card', last ? String(last.card) : '—');
  const player = last?.seat === view.seat ? 'Você' : partner?.name || 'Seu amigo';
  text('move-status', last ? player + ' jogou ' + last.card + (last.correct ? ' na ordem.' : ' fora da ordem.') : '');
  renderHand(view.hand || [], unavailable);
  text('actions-status', finished ? 'Partida encerrada.'
    : !connected ? 'Reconectando… Sua sala continua salva.'
    : partner?.left ? 'Seu amigo saiu da partida.'
    : paused || partnerAway ? 'Aguarde seu amigo voltar.'
    : pending ? 'Enviando a jogada…'
    : (view.hand || []).length === 0 ? 'Sua mão está vazia. Aguarde seu amigo.'
    : view.direction === 'desc' ? 'Jogue quando achar que tem a maior carta da dupla.' : 'Jogue quando achar que tem a menor carta da dupla.');
  get('show-result').hidden = !finished;
  if (finished) renderResult(partner);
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
  void window.PrismaInvite.share({url, title: 'The Mind · Prisma', text: 'Vamos jogar em dupla?', copy: () => window.PrismaCopy(url)});
};
get('copy-link').onclick = () => { if (code) void window.PrismaCopy(inviteUrl(code)); };
get('copy-code').onclick = () => { if (code) void window.PrismaCopy(code, {success: 'Código copiado!'}); };
get('retry').onclick = () => {
  if (view) table?.reconnect();
  else if (attempt) openTable(attempt);
};

get('hand').onclick = event => {
  const card = event.target.closest('button');
  if (card && !card.disabled) command('play', {card: Number(card.value), round: view.round});
};
get('show-result').onclick = () => get('result-dialog').showModal();
get('rematch').onclick = () => {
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
