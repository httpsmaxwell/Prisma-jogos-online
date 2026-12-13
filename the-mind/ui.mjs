import {clearCloudSession, connectCloudTable, readCloudSession} from '../blackjack/cloud-client.mjs';
import {connectionStatusText, playerPresenceLabel} from '../prisma-connection.mjs';
import {createLobbyPlayerColors, lobbyParticipantSummary} from '../prisma-lobby-players.mjs';

const prefix = 'mind';
const screens = ['menu', 'setup', 'join', 'lobby', 'game'];
const get = id => document.getElementById(id);
const applyLobbyColor = createLobbyPlayerColors();
const modeHints = {
  classic: 'Uma pilha em ordem crescente, três vidas e uma ajuda da equipe.',
  hard: 'Uma pilha em ordem crescente. O primeiro erro encerra a partida.',
  quick: 'Uma pilha. A ordem muda a cada rodada.',
  duel: 'Duas pilhas. Ímpares em ordem crescente e pares em ordem decrescente.',
  blind: 'Uma pilha de cartas viradas, reveladas no fim da rodada.',
};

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
let dealKey = '';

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
  message('lobby-capacity', ready && view.settings ? 'Até ' + view.settings.capacity + ' jogadores' : '');
  get('mode-settings').hidden = !leader;
  get('mode').disabled = !ready || Boolean(pending);
  text('mode-hint', modeHints[get('mode').value]);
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
  dealKey = '';
  get('mode').value = 'classic';
  get('mode-settings').open = false;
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

function renderHand(cards, disabled, mode, newDeal) {
  const hand = get('hand');
  const previous = Array.from(hand.children);
  text('hand-count', cards.length === 1 ? '1 carta' : cards.length + ' cartas');
  if (newDeal || hand.dataset.mode !== mode || previous.length !== cards.length || previous.some((button, i) => Number(button.value) !== cards[i])) {
    hand.dataset.mode = mode;
    const focused = document.activeElement;
    const oldIndex = previous.indexOf(focused);
    const buttons = cards.map(card => {
      const reused = !newDeal && previous.find(item => Number(item.value) === card);
      const button = reused || document.createElement('button');
      button.type = 'button';
      button.value = String(card);
      button.dataset.rank = String(card);
      button.className = 'mind-card';
      button.textContent = String(card);
      const pile = card % 2 ? 'crescente' : 'decrescente';
      if (mode === 'duel') button.dataset.arrow = card % 2 ? '↑' : '↓';
      else delete button.dataset.arrow;
      button.setAttribute('aria-label', 'Jogar carta ' + card + (mode === 'duel' ? ' na pilha ' + pile : ''));
      button.setAttribute('aria-describedby', 'actions-status');
      button.disabled = disabled;
      return button;
    });
    hand.replaceChildren(...buttons);
    if (newDeal && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      buttons.forEach((button, index) => {
        button.animate([{transform: 'translateY(-7px) scale(.95)'}, {transform: 'none'}],
          {duration: 185, delay: index * 32, easing: 'ease-out', fill: 'backwards'});
      });
    }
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
    stack.append(...Array.from({length: count ?? 0}, () => element('span', '◆', 'card-back')));
    const status = player.left ? 'Saiu da partida' : !player.online ? 'Reconectando…'
      : count === null ? 'Mão oculta' : count === 1 ? '1 carta' : count + ' cartas';
    row.append(element('strong', player.name), stack, element('small', status));
    if (count !== null && !player.online && !player.left) row.setAttribute('aria-label', player.name + ', ' + count + ' cartas, reconectando');
    return row;
  }));
}

function renderRank(id, play) {
  const card = get(id);
  const next = play ? String(play.card) : '';
  if ((card.dataset.rank || '') === next) return;
  text(id, next || '—');
  delete card.dataset.land;
  if (play) {
    card.dataset.rank = next;
    card.dataset.land = play.correct ? 'correct' : 'error';
    if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      card.animate([{transform: 'translateY(-4px) scale(.96)'}, {transform: 'none'}],
        {duration: 170, easing: 'ease-out'});
    }
  } else {
    delete card.dataset.rank;
  }
}

function renderReveal(id, cards) {
  const list = get(id);
  list.hidden = cards.length === 0;
  const key = cards.join(',');
  if (list.dataset.cards === key) return;
  list.dataset.cards = key;
  list.replaceChildren(...cards.map(rank => {
    const card = element('li', String(rank), 'mind-card');
    card.dataset.rank = String(rank);
    return card;
  }));
}

function revealedCards(mode) {
  return mode === 'blind' && view.review && view.outcome !== 'abandoned' ? view.reveal || [] : [];
}

function renderTable(mode, direction) {
  get('single-pile').hidden = mode === 'duel' || mode === 'blind';
  get('dual-piles').hidden = mode !== 'duel';
  get('blind-pile').hidden = mode !== 'blind';
  text('direction', mode === 'duel' ? 'Duas pilhas' : direction);

  const cards = revealedCards(mode);
  renderReveal('reveal-cards', cards);
  if (mode === 'blind') {
    const count = view.blindCount || 0;
    get('blind-back').hidden = Boolean(cards.length);
    text('blind-count', cards.length ? 'Cartas reveladas' : count === 1 ? '1 carta virada' : count + ' cartas viradas');
    text('move-status', !cards.length ? '' : view.revealCorrect ? 'A equipe acertou a ordem.' : 'A ordem estava incorreta. A equipe somou um erro.');
    return;
  }

  const last = view.lastPlay;
  if (mode === 'duel') {
    renderRank('pile-asc', view.piles?.asc);
    renderRank('pile-desc', view.piles?.desc);
  } else {
    text('last-card-label', last && last.round !== view.round ? 'Última carta da rodada anterior' : 'Última carta');
    renderRank('last-card', last);
  }
  const player = last?.seat === view.seat ? 'Você' : view.players[last?.seat]?.name || 'Seu colega';
  text('move-status', last ? player + ' jogou ' + last.card + (last.correct ? ' na ordem.'
    : Number.isInteger(view.lives) ? ' fora da ordem. A equipe perdeu uma vida.' : ' fora da ordem.') : '');
}

function renderResources(unavailable) {
  const lives = Number.isInteger(view.lives) ? view.lives : null;
  get('life-status').hidden = lives === null;
  get('errors').hidden = lives !== null;
  if (lives === null) text('errors', 'Erros ' + view.mistakes + ' de ' + view.maxMistakes);
  else {
    text('lives', 'Vidas ' + lives + ' de ' + view.maxMistakes);
    for (const [index, dot] of Array.from(get('life-dots').children).entries()) {
      dot.dataset.filled = String(index < lives);
    }
  }

  const assist = view.assist;
  get('assist-panel').hidden = !assist;
  if (!assist) return;
  const votes = assist.votes.length;
  const approved = assist.votes.includes(identity.id);
  const button = get('assist');
  const discarded = assist.discarded.at(-1);
  text('assist', assist.used ? 'Ajuda usada' : approved ? 'Você aprovou' : votes ? 'Aprovar ajuda' : 'Solicitar ajuda');
  button.disabled = unavailable || !assist.available || approved;
  text('assist-status', assist.used ? (discarded == null ? 'Ajuda usada.' : 'Ajuda usada. Carta ' + discarded + ' retirada.')
    : votes ? votes + ' de ' + view.players.length + ' aprovaram.' : 'Todos aprovam para retirar a menor carta.');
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
    : view.lives === 0 ? 'A equipe ficou sem vidas na rodada ' + view.round + '.'
    : 'A equipe atingiu o limite de erros na rodada ' + view.round + '.');
  const cards = revealedCards(view.mode);
  get('result-reveal-summary').hidden = !cards.length;
  renderReveal('result-reveal', cards);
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
  const mode = view.mode || 'quick';
  const review = mode === 'blind' && Boolean(view.review);
  const leader = view.leaderId === identity.id;
  const unavailable = !connected || paused || partnerAway || finished || Boolean(pending);
  const direction = view.direction === 'desc' ? 'Decrescente' : 'Crescente';
  text('round-number', 'Rodada ' + view.round + ' de ' + view.totalRounds);
  renderResources(unavailable);
  const players = view.players.map((player, seat) => ({
    player,
    count: mode === 'blind' && !review ? null : view.cardCounts?.[seat] ?? view.partnerCount ?? 0,
  }));
  renderPartners(players.filter(({player}) => player.id !== identity.id));
  renderTable(mode, direction);
  get('round-next').hidden = !review || !leader || finished;
  get('round-next').disabled = unavailable;
  const nextDeal = view.matchId + ':' + view.round;
  renderHand(view.hand || [], unavailable || review, mode, dealKey !== nextDeal);
  dealKey = nextDeal;
  text('actions-status', finished ? 'Partida encerrada.'
    : !connected ? 'Reconectando… Sua sala continua salva.'
    : paused || partnerAway ? 'Aguarde a equipe se reconectar.'
    : pending?.type === 'next' ? 'Preparando a próxima rodada…'
    : pending?.type === 'assist' ? 'Enviando sua aprovação…'
    : pending ? 'Enviando a jogada…'
    : review ? leader ? 'Confira a sequência antes de avançar.' : 'Aguarde o líder avançar.'
    : (view.hand || []).length === 0 ? 'Sua mão está vazia. Aguarde o restante da equipe.'
    : mode === 'duel' ? 'Jogue a menor ímpar ou a maior par da equipe.'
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
      if (!view && value.phase === 'lobby') get('mode').value = value.settings?.mode ?? 'quick';
      if (pending?.type === 'start' && value.phase !== 'lobby') pending = null;
      if (pending?.type === 'message' && value.ready?.includes(identity?.id)) pending = null;
      if (pending?.type === 'play' && (value.outcome || value.round !== pending.round || !value.hand?.includes(pending.card))) pending = null;
      if (pending?.type === 'next' && (value.outcome || !value.review || value.round !== pending.round)) pending = null;
      if (pending?.type === 'assist' && (value.outcome || value.round !== pending.round || value.assist?.used || value.assist?.votes.includes(identity?.id))) pending = null;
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
  const config = create ? {mode: get('setup-mode').value, capacity: Number(get('capacity').value)} : undefined;
  openTable({name, roomCode, create, config, saved: create ? null : readCloudSession(prefix, roomCode)});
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

const showSetupHint = () => text('setup-mode-hint', modeHints[get('setup-mode').value]);
get('setup-mode').onchange = showSetupHint;
showSetupHint();
get('mode').onchange = () => text('mode-hint', modeHints[get('mode').value]);
get('start').onclick = () => { if (!get('start').disabled) command('start', {mode: get('mode').value}); };
get('assist').onclick = () => {
  if (!get('assist').disabled) command('assist', {round: view.round, matchId: view.matchId});
};
get('round-next').onclick = () => { if (!get('round-next').disabled) command('next', {round: view.round}); };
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
