import {clearCloudSession, connectCloudTable, readCloudSession} from '../blackjack/cloud-client.mjs';
import {connectionStatusText, playerPresenceLabel} from '../prisma-connection.mjs';
import {createLobbyPlayerColors, lobbyParticipantSummary} from '../prisma-lobby-players.mjs';
import {createSignal} from './game.mjs';
import {drawSymbol, symbolName} from './symbols.mjs';

const prefix = 'sinal';
const player = {id: 'local', name: 'Você'};
const screens = ['menu', 'setup', 'practice', 'join', 'lobby', 'game'];
const $ = id => document.getElementById(id);
const validCode = code => /^sinal-[a-z0-9]{7}$/.test(code);
const invite = code => location.origin + location.pathname + '#' + code;
const colorPlayer = createLobbyPlayerColors();
const main = document.querySelector('main');

let room, solo, view, identity, attempt, pending, code = '';
let screen = '', connected = false, generation = 0;
let selected = [], demoSelected = [], seenRound, shownResult, syncedDeadline, shownRoster;

function text(id, value) {
  const target = $(id);
  if (target.textContent !== value) target.textContent = value;
}

function message(id, value = '') {
  text(id, value);
  $(id).hidden = !value;
}

function element(tag, value = '', className = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
}

function show(target) {
  if (target === screen) return;
  screen = target;
  for (const id of screens) $(id).hidden = id !== target;
  main.classList.toggle('playing', target === 'game');
}

function setHash(value = '') {
  history.replaceState(null, '', location.pathname + location.search + (value ? '#' + value : ''));
}

function closeSession({leave = false} = {}) {
  generation++;
  if (leave) room?.leave();
  else room?.close();
  room = solo = view = identity = pending = null;
  connected = false;
  code = '';
  selected = [];
  seenRound = shownResult = syncedDeadline = shownRoster = null;
  for (const id of ['exit-dialog', 'result-dialog']) if ($(id).open) $(id).close();
}

function goTo(target) {
  message('notice');
  show(target);
}

function leave() {
  closeSession({leave: true});
  attempt = null;
  setHash();
  message('connection-status');
  $('retry').hidden = true;
  goTo('menu');
}

function settings(scope) {
  return {mode: $(`${scope}-mode`).value, density: Number($(`${scope}-density`).value),
    seconds: Number($(`${scope}-time`).value)};
}

function namesake(p) {
  return p.id === identity?.id ? (solo ? 'Você' : p.name + ' (você)') : p.name;
}

function renderLobby() {
  show('lobby');
  const ready = connected && Boolean(view && code);
  text('room-status', ready ? 'Sala pronta' : view ? 'Reconectando…' : 'Conectando à sala…');
  $('room-status').dataset.state = ready ? 'ready' : 'pending';
  text('room-code', code || '—');
  const players = view?.players?.filter(p => !p.left) ?? [];
  const rosterKey = JSON.stringify([code, identity?.id, view?.leaderId, players]);
  if (rosterKey !== shownRoster) {
    shownRoster = rosterKey;
    text('roster-title', players.length ? lobbyParticipantSummary(players) : 'Quem já chegou');
    $('roster').replaceChildren(...players.map((p, index) => {
      const row = element('li', '', 'lobby-player');
      colorPlayer(row, p.id, code);
      const avatar = element('span', String(index + 1), 'player-avatar');
      avatar.setAttribute('aria-hidden', 'true');
      const info = element('span', '', 'player-info');
      info.append(element('strong', namesake(p), 'player-name'), element('small',
        (p.id === view.leaderId ? 'Líder · ' : '') + playerPresenceLabel(p), 'player-presence'));
      row.append(avatar, info);
      return row;
    }));
  }
  const leader = Boolean(identity && view?.leaderId === identity.id);
  const enough = players.length >= 2;
  const allOnline = players.every(p => p.online);
  $('start').hidden = Boolean(view) && !leader;
  $('start').disabled = !ready || !leader || !enough || !allOnline || Boolean(pending);
  text('start-hint', !ready ? '' : !leader ? 'Aguarde o líder iniciar.' : !enough ? 'Convide mais uma pessoa.'
    : !allOnline ? 'Aguardando todos se conectarem.' : pending ? 'Iniciando…' : '');
  const config = view?.config;
  const mode = {chain: 'Em cadeia', flow: 'Fluxo', triple: 'Três Sinais', relay: 'Revezamento'}[config?.mode] ?? 'Clássico';
  const duration = config?.mode === 'flow' ? '60 s de partida' : `${config?.seconds} s por rodada`;
  text('lobby-settings', config ? `${mode} · ${config.density} símbolos por painel · ${duration}` : '');
  for (const id of ['copy-code', 'copy-link', 'share-link']) $(id).disabled = !ready;
}

function drawGrid(target, ids, interactive) {
  const key = ids.join(',');
  if (target.dataset.symbols === key) return;
  const previous = Array.from(target.children);
  const focused = previous.indexOf(document.activeElement);
  target.dataset.symbols = key;
  target.dataset.density = String(ids.length);
  target.replaceChildren(...ids.map(id => {
    const node = element(interactive ? 'button' : 'li', '', 'signal-symbol');
    if (interactive) node.type = 'button';
    node.dataset.symbol = String(id);
    node.setAttribute('aria-label', symbolName(id));
    if (!interactive) {
      node.setAttribute('role', 'img');
    }
    drawSymbol(id, node);
    return node;
  }));
  if (focused >= 0) target.children[Math.min(focused, ids.length - 1)]?.focus({preventScroll: true});
}

function markGrid(target, {selection = [], solution = [], carry = null, locked = false, interactive}) {
  for (const node of target.children) {
    const id = Number(node.dataset.symbol);
    const chosen = selection.includes(id);
    const correct = solution.includes(id);
    const missed = solution.length > 0 && chosen && !correct;
    const state = correct ? 'correct' : missed ? 'miss' : chosen ? 'chosen' : id === carry ? 'carry' : '';
    if (state) node.dataset.state = state;
    else delete node.dataset.state;
    node.setAttribute('aria-label', symbolName(id) + (correct ? ', coincidência' : missed ? ', sem coincidência'
      : id === carry ? ', símbolo que voltou da rodada anterior' : ''));
    if (interactive) {
      node.setAttribute('aria-pressed', String(chosen));
      node.setAttribute('aria-disabled', String(locked));
    }
  }
}

function remaining() {
  return view?.deadline == null ? null : Math.max(0, view.deadline - gameNow());
}

const gameNow = () => room?.serverNow ?? Date.now();
const isFlow = () => view?.config.mode === 'flow';
const isTriple = () => view?.config.mode === 'triple';
const isRelay = () => view?.config.mode === 'relay';
const hasEnoughSelected = () => selected.length >= (isFlow() || isRelay() ? 2 : 1);

function canChoose() {
  return connected && view?.phase === 'search' && view.canSubmit && !pending && remaining() !== 0
    && (view.unlockAt ?? 0) <= gameNow();
}

function renderRelayTarget(holding, choose) {
  $('relay-target').hidden = !holding;
  if (!holding) return;
  const select = $('relay-player');
  const previous = select.value;
  const eligible = view.players.filter(p => p.id !== identity?.id && p.online && !p.left);
  const key = JSON.stringify(eligible.map(p => [p.id, p.name]));
  if (key !== select.dataset.eligible) {
    select.dataset.eligible = key;
    select.replaceChildren(...eligible.map(p => {
      const option = element('option', p.name);
      option.value = p.id;
      return option;
    }));
    if (eligible.some(p => p.id === previous)) select.value = previous;
  }
  select.disabled = !choose;
}

function relayStatus(holding, earned) {
  const {holderId, event} = view.relay;
  const name = id => view.players.find(p => p.id === id)?.name ?? 'Outro jogador';
  if (view.phase === 'reveal') return earned < 0 ? 'Você ficou com o desafio. −1 ponto.' : `${name(holderId)} ficou com o desafio.`;
  if (pending) return 'Conferindo sua resposta…';
  if (!holding) return event?.fromId === identity?.id ? `Você passou para ${name(holderId)}. +1 ponto.` : `${name(holderId)} está com o desafio.`;
  if (!view.players.some(p => p.id !== identity?.id && p.online && !p.left)) return 'Aguardando alguém para receber o desafio.';
  if (selected.length) return `${selected.length} de 2 selecionados`;
  if (event?.type === 'miss') return 'Não foi dessa vez. Tente o novo par.';
  return event?.type === 'pass' ? `Você recebeu de ${name(event.fromId)}. Encontre os dois símbolos.` : 'Você está com o desafio. Encontre os dois símbolos.';
}

function renderGame() {
  show('game');
  const {phase, round, totalRounds, scores, roundScores, solution} = view;
  const choose = canChoose();
  const answer = view.selection ?? selected;
  const ranked = view.players.flatMap((p, index) => p.left ? [] : [{player: p, score: scores[index], earned: roundScores?.[index]}]);
  const triple = isTriple();
  const relay = Boolean(view.relay);
  const holding = relay && phase === 'search' && view.relay.holderId === identity?.id;
  $('game').classList.toggle('signal-board--triple', triple);
  $('game').classList.toggle('signal-board--relay', relay);
  text('round-number', isFlow() ? `Fluxo · Desafio ${round}` : `${relay ? 'Revezamento · ' : triple ? 'Três Sinais · ' : solo ? 'Treino · ' : ''}Rodada ${round} de ${totalRounds}`);
  $('reference-cards').classList.toggle('reference-cards--triple', triple);
  $('reference-a').hidden = $('card-b').hidden = $('card-c').hidden = !triple;
  text('reference-title', triple ? 'Referências' : 'Referência');
  drawGrid($('reference'), view.reference, false);
  if (triple) {
    for (const [index, id] of ['reference-b', 'reference-c'].entries()) {
      drawGrid($(id), view.extraReferences[index], false);
      markGrid($(id), {solution: solution ?? []});
    }
  }
  drawGrid($('response'), view.response, true);
  markGrid($('reference'), {solution: solution ?? [], carry: view.carry});
  markGrid($('response'), {selection: answer, solution: solution ?? [], locked: !choose, interactive: true});
  const scoresKey = JSON.stringify([ranked, identity?.id]);
  if ($('scores').dataset.entries !== scoresKey) {
    $('scores').dataset.entries = scoresKey;
    $('scores').replaceChildren(...ranked.map(entry => {
      const item = element('li');
      item.append(element('span', namesake(entry.player)), element('strong', String(entry.score)));
      if (!entry.player.online) item.append(element('small', 'Ausente'));
      return item;
    }));
  }
  renderRelayTarget(holding, choose);
  text('submit', relay ? 'Confirmar e passar' : 'Confirmar');
  $('submit').hidden = relay ? !holding : !['search', 'reveal'].includes(phase) || (phase === 'reveal' && !view.config.seconds);
  $('submit').disabled = !choose || !hasEnoughSelected();
  $('next').hidden = phase !== 'reveal' || Boolean(view.config.seconds);
  $('show-result').hidden = phase !== 'finished';
  text('next', round === totalRounds ? 'Ver resultado' : 'Próxima rodada');
  const earned = roundScores?.[view.seat] ?? 0;
  const pointMessage = `Você fez ${earned} ${earned === 1 ? 'ponto' : 'pontos'}.`;
  const status = !connected ? 'Reconectando à partida.' : phase === 'finished' ? 'Partida encerrada.'
    : relay ? relayStatus(holding, earned)
    : phase === 'reveal' ? pointMessage : pending ? 'Confirmando sua resposta…'
    : view.selection ? 'Resposta enviada. Aguarde a revelação.'
    : isFlow() && !selected.length && view.earned != null ? `Última resposta: +${view.earned}. Procure o próximo par.`
    : !choose ? 'Aguardando a próxima etapa.'
    : triple ? selected.length ? `${symbolName(selected[0])} selecionado.` : 'Qual símbolo aparece nas três referências?'
    : selected.length ? `${selected.length} de 2 selecionados`
    : view.carry != null ? `${symbolName(view.carry)} voltou. Encontre esse símbolo e o novo.` : 'Marque os dois símbolos em comum.';
  text('round-status', status);
  paintClock();
  if (phase === 'finished') renderResult(ranked);
  else if ($('result-dialog').open) $('result-dialog').close();
}

function renderResult(entries) {
  const winners = entries.filter(entry => view.winners.includes(entry.player.id));
  text('result-title', solo ? 'Treino concluído' : winners.length > 1 ? 'Empate' : 'Fim da partida');
  text('result-text', solo ? isFlow() ? `Pontuação em 60 segundos: ${entries[0]?.score ?? 0}.`
    : `Você fez ${entries[0]?.score ?? 0} de ${view.totalRounds * (isTriple() ? 1 : 2)} pontos.`
    : winners.length === 1 ? `${winners[0].player.name} venceu a partida.` : winners.map(entry => entry.player.name).join(' e '));
  $('ranking').hidden = Boolean(solo);
  const ranked = [...entries].sort((a, b) => b.score - a.score);
  const rankKey = JSON.stringify([ranked, identity?.id]);
  if ($('ranking').dataset.entries !== rankKey) {
    $('ranking').dataset.entries = rankKey;
    $('ranking').replaceChildren(...ranked.map(entry => element('li', `${namesake(entry.player)} · ${entry.score} pontos`)));
  }
  const ready = view.ready ?? [];
  const allReady = entries.every(entry => ready.includes(entry.player.id));
  const leader = view.leaderId === identity?.id;
  const accepted = ready.includes(identity?.id);
  const available = solo || (connected && entries.length >= 2 && entries.every(entry => entry.player.online));
  text('rematch', !solo && allReady ? 'Começar revanche' : 'Jogar novamente');
  $('rematch').disabled = !available || Boolean(pending) || (!solo && accepted && !(allReady && leader));
  message('rematch-status', solo ? '' : entries.length < 2 ? 'São necessárias duas pessoas para a revanche.'
    : !available ? 'Aguarde todos voltarem.' : allReady && !leader ? 'Aguarde o líder começar a revanche.'
    : accepted && !allReady ? 'Aguardando os outros jogadores.' : '');
  if (shownResult !== view.matchId && !$('help-dialog').open && !$('exit-dialog').open) {
    shownResult = view.matchId;
    if (!$('result-dialog').open) $('result-dialog').showModal();
  }
}

function paintClock() {
  const ms = remaining();
  const active = ms !== null && view.phase === 'search';
  if ($('clock').hidden === active) $('clock').hidden = !active;
  if (active) text('clock', `${Math.ceil(ms / 1000)} s`);
}

function render() {
  if (view && view.phase !== 'lobby') renderGame();
  else renderLobby();
}

function apply(value) {
  if (value.removed || value.phase === 'closed') {
    if (code) clearCloudSession(prefix, code);
    closeSession();
    attempt = null;
    setHash();
    message('connection-status');
    $('retry').hidden = true;
    show('menu');
    message('notice', 'A sala foi encerrada.');
    return;
  }
  if (seenRound !== value.roundId || value.solution) selected = [];
  seenRound = value.roundId;
  if (pending && (pending.matchId !== value.matchId || pending.roundId !== value.roundId
      || pending.phase !== value.phase || (pending.type === 'submit' && value.selection)
      || (pending.type === 'message' && value.ready?.includes(identity?.id)))) pending = null;
  view = value;
  render();
}

function send(type, extra = {}) {
  if (!connected || !view || pending) return;
  const {phase, revision, matchId, roundId} = view;
  const command = {type, revision, matchId, roundId, ...extra};
  if (solo) {
    const result = solo.dispatch(player.id, command, Date.now());
    message('notice', result.ok ? '' : result.error);
    apply(solo.view(player.id));
  } else if (room.send(command)) {
    pending = {type, phase, matchId, roundId};
    message('notice');
    render();
  }
}

function openTable(options) {
  closeSession();
  attempt = options;
  code = options.roomCode || '';
  const run = generation;
  message('notice');
  $('retry').hidden = true;
  renderLobby();
  room = connectCloudTable({...options, prefix, endpoint: 'sinal-duplo',
    onRoom(value) {
      if (run !== generation) return;
      code = value;
      setHash(value);
      renderLobby();
    },
    onIdentity(value) { if (run === generation) identity = value; },
    onState(value) { if (run === generation) apply(value); },
    onConnection(value) {
      if (run !== generation) return;
      connected = value;
      if (!value) pending = null;
      render();
    },
    onStatus(value) {
      if (run === generation) message('connection-status', value ? connectionStatusText(value, {confirmed: Boolean(view)}) : '');
    },
    onError(value) {
      if (run !== generation) return;
      pending = null;
      if (/sala.*(?:expirou|não encontrada|encerrada)|participa desta partida|identificação anterior/i.test(value) && options.roomCode) {
        clearCloudSession(prefix, options.roomCode);
        closeSession();
        attempt = null;
        setHash();
        $('join-code').value = options.roomCode;
        $('guest-name').value = options.name;
        $('retry').hidden = true;
        message('connection-status');
        show('join');
      } else {
        $('retry').hidden = false;
        render();
      }
      message('notice', value);
    },
    onRecovered() {
      if (run !== generation) return;
      message('notice');
      $('retry').hidden = true;
    },
  });
}

function startPractice(config) {
  closeSession();
  attempt = null;
  setHash();
  solo = createSignal({leader: player, config});
  identity = player;
  connected = true;
  view = solo.view(player.id);
  send('start');
}

function enter(event, create) {
  event.preventDefault();
  const field = $(create ? 'name' : 'guest-name');
  const name = field.value.trim();
  const roomCode = create ? '' : $('join-code').value.trim().toLowerCase();
  if (!name || !create && !validCode(roomCode)) {
    message('notice', !name ? 'Digite seu nome.' : 'Confira o código da sala. Ele começa com sinal-.');
    (name ? $('join-code') : field).focus();
    return;
  }
  try { localStorage.setItem('prisma_player_name', name); } catch {}
  openTable({name, roomCode, create, config: create ? settings('online') : undefined,
    saved: create ? null : readCloudSession(prefix, roomCode)});
}

function changeSelection(list, id) {
  if (list.includes(id)) return list.filter(symbol => symbol !== id);
  if (list.length < 2) return [...list, id];
  return list;
}

function renderDemo() {
  drawGrid($('demo-reference'), [0, 1, 5, 6], false);
  drawGrid($('demo-response'), [2, 6, 0, 9], true);
  const solution = [0, 6];
  const solved = demoSelected.length === 2 && demoSelected.every(id => solution.includes(id));
  markGrid($('demo-reference'), {solution: solved ? solution : []});
  markGrid($('demo-response'), {selection: demoSelected, solution: solved ? solution : [], interactive: true});
  text('demo-status', solved ? 'Isso! Pipa e concha aparecem nos dois painéis.' : demoSelected.length === 2
    ? 'Algum símbolo ficou de fora. Toque de novo para desmarcar.' : '');
}

$('create-menu').onclick = () => goTo('setup');
$('practice-menu').onclick = () => goTo('practice');
$('join-menu').onclick = () => goTo('join');
$('create-form').onsubmit = event => enter(event, true);
$('join-form').onsubmit = event => enter(event, false);
$('practice-form').onsubmit = event => { event.preventDefault(); startPractice(settings('practice')); };
for (const scope of ['online', 'practice']) {
  const mode = $(`${scope}-mode`);
  const toggleClockSettings = () => { $(`${scope}-clock-settings`).hidden = ['flow', 'relay'].includes(mode.value); };
  mode.addEventListener('change', toggleClockSettings);
  toggleClockSettings();
}
for (const button of document.querySelectorAll('.back-menu')) button.onclick = () => { setHash(); goTo('menu'); };
$('copy-link').onclick = () => { if (code) void window.PrismaCopy(invite(code)); };
$('copy-code').onclick = () => { if (code) void window.PrismaCopy(code, {success: 'Código copiado!'}); };
$('share-link').onclick = () => {
  if (!code) return;
  const url = invite(code);
  void window.PrismaInvite.share({url, title: 'Sinal Duplo · Prisma', text: 'Encontre as coincidências comigo!', copy: () => window.PrismaCopy(url)});
};
for (const button of document.querySelectorAll('.how-to')) button.onclick = () => {
  demoSelected = [];
  renderDemo();
  $('help-dialog').showModal();
};
$('demo-response').onclick = event => {
  const symbol = event.target.closest('[data-symbol]');
  if (!symbol) return;
  demoSelected = changeSelection(demoSelected, Number(symbol.dataset.symbol));
  renderDemo();
};
$('close-help').onclick = () => $('help-dialog').close();
$('help-dialog').addEventListener('close', () => { if (view?.phase === 'finished') render(); });
$('start').onclick = () => send('start');
$('response').onclick = event => {
  const symbol = event.target.closest('[data-symbol]');
  if (!symbol || !canChoose()) return;
  const id = Number(symbol.dataset.symbol);
  selected = isTriple() ? (selected.includes(id) ? [] : [id]) : changeSelection(selected, id);
  renderGame();
};
$('submit').onclick = event => {
  if (!canChoose() || !hasEnoughSelected()) return;
  if (isFlow() && event.detail === 0) $('response').firstElementChild?.focus({preventScroll: true});
  send('submit', {selection: selected, ...(isRelay() && {targetId: $('relay-player').value})});
};
$('next').onclick = () => send('next');
$('show-result').onclick = () => $('result-dialog').showModal();
$('rematch').onclick = () => {
  if (solo || view.players.filter(p => !p.left).every(p => view.ready?.includes(p.id))) send('rematch');
  else send('message', {message: {type: 'prisma-rematch-ready', round: view.matchId}});
};
$('retry').onclick = () => { if (view && room) room.reconnect(); else if (attempt) openTable(attempt); };
for (const id of ['leave-lobby', 'leave-game']) $(id).onclick = () => {
  if (view) $('exit-dialog').showModal();
  else leave();
};
$('exit-cancel').onclick = () => $('exit-dialog').close();
$('exit-dialog').addEventListener('close', () => { if (view?.phase === 'finished') render(); });
$('exit-confirm').onclick = leave;
$('leave-result').onclick = leave;
$('result-home').onclick = event => { if (!event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey) leave(); };

setInterval(() => {
  if (!view || screen !== 'game') return;
  if (solo?.tick(Date.now())) { apply(solo.view(player.id)); return; }
  if ((isFlow() || isRelay()) && view.phase === 'search' && $('response').firstElementChild?.getAttribute('aria-disabled') !== String(!canChoose())) renderGame();
  if (room && remaining() === 0 && connected && !document.hidden) {
    const deadline = `${view.roundId}:${view.phase}:${view.deadline}`;
    if (syncedDeadline !== deadline) {
      syncedDeadline = deadline;
      room.resume();
      renderGame();
    }
  }
  paintClock();
}, 120);

try {
  const name = localStorage.getItem('prisma_player_name') || '';
  $('name').value = $('guest-name').value = name;
  const theme = localStorage.getItem('prisma_theme');
  if (theme) document.documentElement.dataset.theme = theme;
} catch {}

const requested = location.hash.slice(1).toLowerCase();
if (validCode(requested)) {
  const saved = readCloudSession(prefix, requested);
  if (saved) openTable({name: saved.name, roomCode: requested, create: false, saved});
  else { $('join-code').value = requested; goTo('join'); }
} else show('menu');
