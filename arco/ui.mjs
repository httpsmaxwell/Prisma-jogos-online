import {connectCloudTable, clearCloudSession, readCloudSession} from '../blackjack/cloud-client.mjs';
import {connectionStatusText, playerPresenceLabel} from '../prisma-connection.mjs';
import {KITS, POWERS, WIDTH, HEIGHT, chooseComputerShot, fire, moveLimit, newArena} from './game.mjs';

const $ = id => document.getElementById(id);
const text = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
const canvas = $('arena'), ctx = canvas.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const validCode = code => /^arco-[a-z0-9]{7}$/.test(code);
const screens = ['menu', 'setup', 'lobby', 'game'];
const sliders = ['angle', 'power', 'move'];
const accents = {brisa: '#648ae3', duna: '#d6a23b', casca: '#5cad87', salto: '#dc7883'};
let table, state, identity, code, attempt, pending, practice, connected, generation = 0;
let local, cpuTimer;
let activeScreen = 'menu', flight = 0, lastShot = '', resultId = '';

function show(screen) {
  activeScreen = screen;
  for (const id of screens) $(id).hidden = id !== screen;
  document.querySelector('main').classList.toggle('playing', screen === 'game');
}

function note(id, value = '') {
  text(id, value);
  $(id).hidden = !value;
}

function inviteUrl() {
  return location.origin + location.pathname + '#' + code;
}

function setRoomHash(value = '') {
  history.replaceState(null, '', location.pathname + location.search + (value ? '#' + value : ''));
}

for (const scope of ['setup', 'opponent', 'lobby', 'practice']) {
  const kit = $(scope + '-kit'), power = $(scope + '-power');
  kit.replaceChildren(...Object.entries(KITS).map(([id, item]) => new Option(item.name, id)));
  power.replaceChildren(...Object.entries(POWERS).map(([id, item]) => new Option(item.name, id)));
}
for (const id of ['lobby-kit', 'lobby-power']) {
  $(id).prepend(new Option('Escolha', ''));
  $(id).options[0].disabled = true;
}
$('opponent-kit').value = $('opponent-power').value = 'casca';

function powerDetail(scope) {
  text(scope + '-power-detail', POWERS[$(scope + '-power').value]?.detail || '');
}
for (const scope of ['setup', 'opponent']) {
  $(scope + '-power').onchange = () => powerDetail(scope);
  powerDetail(scope);
}

function renderLobby() {
  show('lobby');
  const ready = Boolean(state && code && connected);
  text('room-code', code || '—');
  text('room-status', ready ? 'Sala pronta' : state ? 'Reconectando…' : 'Conectando à sala…');
  $('room-status').dataset.state = ready ? 'ready' : 'pending';
  for (const id of ['copy-code', 'share-link', 'copy-link']) $(id).disabled = !ready;
  const players = state?.players.filter(p => !p.left) || [];
  const rows = players.map((player, i) => {
    const row = document.createElement('li');
    row.className = 'lobby-player';
    const info = document.createElement('div');
    info.className = 'player-info';
    const name = document.createElement('strong');
    name.textContent = player.name + (player.id === identity?.id ? ' (você)' : '');
    const detail = document.createElement('small');
    const seat = state.players.indexOf(player);
    const kit = KITS[state.kits[seat]];
    const power = POWERS[state.powers?.[seat] || state.kits[seat]];
    detail.textContent = [playerPresenceLabel(player), kit?.name || 'Escolhendo personagem', power?.name].filter(Boolean).join(' · ');
    row.style.setProperty('--player-color', i ? '#dc7883' : '#648ae3');
    info.append(name, detail);
    row.append(info);
    return row;
  });
  $('roster').replaceChildren(...rows);
  const lead = state?.leaderId === identity?.id;
  $('start').hidden = !lead;
  $('start').disabled = !ready || Boolean(pending) || players.length !== 2
    || players.some(p => !p.online) || !state?.kits.every(Boolean);
  $('lobby-kit').value = state?.kits[state.seat] || '';
  $('lobby-kit').disabled = !ready || Boolean(pending);
  $('lobby-power').value = state?.powers?.[state.seat] || state?.kits[state.seat] || '';
  $('lobby-power').disabled = $('lobby-kit').disabled || !$('lobby-kit').value;
  powerDetail('lobby');
  text('start-hint', !ready ? '' : players.length < 2 ? 'Convide um amigo para começar.'
    : players.some(p => !p.online) ? 'Aguarde a reconexão.'
    : !state.kits.every(Boolean) ? 'Escolham um personagem.' : lead ? '' : 'Aguarde o líder iniciar.');
}

function shotOptions() {
  return {angle: Number($('angle').value), power: Number($('power').value),
    move: Number($('move').value), skill: $('skill').checked && !$('skill').disabled};
}

function drawArena(arena, dot = null, impact = null) {
  const dark = document.documentElement.dataset.theme === 'dark'
    || !document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches;
  ctx.fillStyle = dark ? '#1a2331' : '#f7eed9';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = dark ? '#35495a' : '#dce1cc';
  ctx.beginPath();
  ctx.moveTo(0, 240);
  ctx.quadraticCurveTo(165, 40, 325, 250);
  ctx.quadraticCurveTo(480, 70, WIDTH, 218);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.fill();
  ctx.fillStyle = dark ? '#52605a' : '#7c8b63';
  ctx.beginPath();
  ctx.moveTo(0, arena.terrain[0]);
  arena.terrain.forEach((height, i) => ctx.lineTo(i * 4, height));
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();
  arena.fighters.forEach((fighter, i) => {
    const x = fighter.x, y = arena.terrain[Math.round(x / 4)];
    const direction = i ? -1 : 1;
    const color = accents[fighter.kit];
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#222c37';
    ctx.fillStyle = '#293846';
    ctx.beginPath();
    ctx.roundRect(x - 16, y - 10, 32, 10, 5);
    ctx.fill();
    for (const offset of [-10, 0, 10]) {
      ctx.beginPath();
      ctx.arc(x + offset, y - 5, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#aeb9c0';
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    const hull = fighter.kit === 'duna' ? [15, 9, 2] : fighter.kit === 'casca' ? [14, 12, 6]
      : fighter.kit === 'salto' ? [11, 8, 4] : [13, 10, 3];
    const [halfWidth, height, radius] = hull;
    ctx.roundRect(x - halfWidth, y - 8 - height, halfWidth * 2, height, radius);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y - 20);
    ctx.lineTo(x + direction * 17, y - 29);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 8, y - 26, 16, 10, 4);
    ctx.fill();
    ctx.stroke();
    if (fighter.shield) {
      ctx.strokeStyle = '#f3cd6c';
      ctx.beginPath();
      ctx.arc(x, y - 12, 23, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
  });
  for (const [point, radius, color] of [[impact, 7, '#fbe095'], [dot, 4, '#fff3cc']]) {
    if (!point) continue;
    ctx.beginPath();
    ctx.arc(...point, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function renderGame(arena, previous) {
  show('game');
  const seat = practice ? 0 : local ? (local.computer ? 0 : arena.turn) : state.seat;
  const own = arena.fighters[seat];
  const canFire = arena.outcome === null && (practice || (local
    ? arena.turn === seat && !$('exit-dialog').open
    : connected && !state.pause?.active && !pending &&
      state.players.every(p => p.online && !p.left) && arena.turn === seat));
  $('practice-kit-wrap').hidden = !practice;
  $('reset').hidden = !practice;
  $('show-result').hidden = Boolean(practice || arena.outcome === null);
  arena.fighters.forEach((fighter, i) => {
    const name = practice ? i ? 'Alvo' : 'Você' : local ? local.names[i] : state.players[i].name;
    text(i ? 'right-fighter' : 'left-fighter', name + ' · ' + KITS[fighter.kit].name + ' · ' + fighter.hp + ' de vida');
  });
  text('turn', arena.outcome !== null ? 'Duelo encerrado' : practice ? 'Treino livre' : local ?
    (local.computer ? arena.turn === 0 ? 'Sua vez' : 'Vez do computador' : 'Vez de ' + local.names[arena.turn]) :
    !connected ? 'Reconectando…' : state.pause?.active || state.players.some(p => !p.online) ?
      'Aguardando reconexão' : arena.turn === seat ? 'Sua vez' : 'Vez de ' + state.players[arena.turn].name);
  text('wind', arena.wind ? 'Vento ' + (arena.wind > 0 ? '→ ' : '← ') + Math.abs(arena.wind) : 'Sem vento');
  canvas.setAttribute('aria-label', 'Arena. ' + $('left-fighter').textContent + '. ' + $('right-fighter').textContent);
  const power = POWERS[own.power || own.kit];
  text('skill-name', power.name);
  text('skill-detail', own.used ? 'Poder usado neste duelo.' : power.detail);
  $('skill').disabled = !canFire || own.used;
  if (own.used) $('skill').checked = false;
  for (const id of [...sliders, 'fire']) $(id).disabled = !canFire;
  showAim();
  text('shot-status', arena.last ? (arena.last.damage ? 'Impacto de ' + arena.last.damage + ' de dano.'
    : arena.last.impact ? 'Impacto no terreno ou protegido.' : 'O projétil saiu da arena.') : 'Ajuste sua mira e dispare.');

  const shotKey = (practice ? 'practice' : local ? local.id : state.matchId) + ':' + arena.shot;
  if (arena.last && shotKey !== lastShot && !reduced.matches) {
    cancelAnimationFrame(flight);
    const path = arena.last.points, start = performance.now();
    const animate = now => {
      const progress = Math.min(1, (now - start) / 430);
      if (progress >= 1) {
        flight = 0;
        drawArena(arena, null, arena.last.impact);
        return;
      }
      drawArena(previous || arena, path[Math.floor(progress * (path.length - 1))]);
      flight = requestAnimationFrame(animate);
    };
    flight = requestAnimationFrame(animate);
  } else if (!flight) drawArena(arena, null, arena.last?.impact);
  lastShot = shotKey;
  if (!practice) renderResult(arena, seat);
}

function renderResult(arena, seat) {
  const dialog = $('result-dialog');
  if (arena.outcome === null) {
    if (dialog.open) dialog.close();
    return;
  }
  const names = local?.names || state.players.map(player => player.name);
  if (local) {
    text('result-title', arena.outcome === 'draw' ? 'Empate' : local.computer && arena.outcome === 0 ? 'Você venceu!' : names[arena.outcome] + ' venceu!');
    text('result-hint', '');
    text('rematch', 'Jogar novamente');
    $('rematch').hidden = $('rematch').disabled = false;
    if (resultId !== local.id && !$('exit-dialog').open) {
      resultId = local.id;
      if (!dialog.open) dialog.showModal();
    }
    return;
  }
  text('result-title', arena.outcome === 'draw' ? 'Empate' : arena.outcome === 'abandoned' ? 'Duelo encerrado'
    : arena.outcome === seat ? 'Você venceu!' : state.players[1 - seat].name + ' venceu!');
  const accepted = state.ready?.includes(identity?.id);
  const both = state.ready?.length === 2;
  text('rematch', both ? 'Começar revanche' : 'Jogar novamente');
  $('rematch').hidden = arena.outcome === 'abandoned';
  $('rematch').disabled = !connected || Boolean(pending) || state.players.some(p => !p.online || p.left) || Boolean(accepted && !both);
  text('result-hint', arena.outcome === 'abandoned' ? 'O outro jogador saiu.' : accepted && !both ? 'Aguardando o outro jogador.' : '');
  if (state.matchId !== resultId && !$('exit-dialog').open && !$('help-dialog').open) {
    resultId = state.matchId;
    if (!dialog.open) dialog.showModal();
  }
}

function showAim() {
  const arena = practice || local?.arena || state?.arena;
  if (!arena) return;
  const fighter = arena.fighters[practice ? 0 : local ? (local.computer ? 0 : arena.turn) : state.seat];
  const range = moveLimit(fighter.power || fighter.kit, $('skill').checked && !$('skill').disabled);
  $('move').min = -range;
  $('move').max = range;
  const options = shotOptions();
  text('angle-value', options.angle + '°');
  text('power-value', options.power + '%');
  text('move-value', options.move ? (options.move < 0 ? '← ' : '→ ') + Math.abs(options.move) : '0');
}

function render(previous) {
  const arena = practice || local?.arena || state?.arena;
  if (arena) renderGame(arena, previous);
  else if (table || attempt) renderLobby();
}

function send(type, fields = {}) {
  if (pending || !table?.send({type, ...fields})) return;
  pending = {type, revision: state.revision, ...fields};
  note('notice');
  render();
}

function closeSession(leave = false) {
  generation++;
  clearTimeout(cpuTimer);
  local = null;
  cancelAnimationFrame(flight);
  flight = 0;
  if (leave) table?.leave(); else table?.close();
  table = state = identity = pending = practice = null;
  attempt = code = null;
  connected = false;
  lastShot = resultId = '';
  for (const id of ['result-dialog', 'exit-dialog']) if ($(id).open) $(id).close();
  note('connection-status');
  note('notice');
  $('retry').hidden = true;
}

function openTable(options) {
  closeSession();
  attempt = options;
  const run = generation;
  renderLobby();
  table = connectCloudTable({
    prefix: 'arco', endpoint: 'arco', ...options,
    onIdentity(value) { if (generation === run) identity = value; },
    onRoom(value) { if (generation === run) { code = value; setRoomHash(code); render(); } },
    onState(value) {
      if (generation !== run) return;
      if (value.removed || value.phase === 'closed') {
        clearCloudSession('arco', code);
        closeSession();
        setRoomHash();
        show('menu');
        note('notice', 'A sala foi encerrada.');
        return;
      }
      const previous = state?.arena;
      if (pending) {
        const confirmedKit = value.kits[value.seat] === pending.kit && value.powers?.[value.seat] === pending.power;
        if (pending.type === 'kit' ? confirmedKit : value.revision !== pending.revision ||
          pending.type === 'message' && value.ready?.includes(identity?.id)) pending = null;
      }
      if (!previous || value.arena?.shot !== previous.shot) $('skill').checked = false;
      state = value;
      render(previous);
    },
    onConnection(value) { if (generation === run) { connected = value; if (!value) pending = null; render(); } },
    onStatus(value) { if (generation === run) note('connection-status', connectionStatusText(value, {confirmed: Boolean(state)})); },
    onError(value) {
      if (generation !== run) return;
      pending = null;
      if (/sala.*(?:expirou|não encontrada|encerrada)|participação.*(?:não foi encontrada|foi encerrada)/i.test(value)) {
        const invite = code;
        clearCloudSession('arco', invite);
        closeSession();
        setRoomHash();
        openSetup(false, invite);
      } else {
        $('retry').hidden = false;
        render();
      }
      note('notice', value);
    },
    onRecovered() { if (generation === run) { note('notice'); $('retry').hidden = true; } },
  });
}

function openSetup(create, invite = '') {
  note('notice');
  $('name-wrap').hidden = false;
  $('name').required = true;
  $('setup-opponent-wrap').hidden = true;
  $('setup-balance').hidden = !create;
  text('setup-kit-title', 'Sua escolha');
  $('code-field').hidden = create || Boolean(invite);
  $('join-code').required = !create;
  $('join-code').value = invite;
  $('setup-kit-wrap').hidden = !create;
  text('setup-title', create ? 'Partida online' : 'Entrar na sala');
  text('room-submit', create ? 'Criar sala' : 'Entrar na sala');
  $('room-form').onsubmit = event => {
    event.preventDefault();
    const roomCode = $('join-code').value.trim().toLowerCase();
    if (!create && !validCode(roomCode)) {
      note('notice', 'Confira o código. Ele começa com arco-.');
      return;
    }
    const name = $('name').value.trim();
    if (!name) { $('name').focus(); return; }
    try { localStorage.setItem('prisma_player_name', name); } catch {}
    openTable({create, roomCode, name, config: {kit: $('setup-kit').value, power: $('setup-power').value}, saved: create ? null : readCloudSession('arco', roomCode)});
  };
  show('setup');
}

function exit() {
  closeSession(true);
  setRoomHash();
  show('menu');
}

function resetPractice() {
  cancelAnimationFrame(flight);
  flight = 0;
  lastShot = '';
  practice = newArena([$('practice-kit').value, 'casca'], 0, 2, [$('practice-power').value, 'casca']);
  $('skill').checked = false;
  render();
}

function openLocalSetup(computer) {
  note('notice');
  $('name-wrap').hidden = $('code-field').hidden = true;
  $('name').required = $('join-code').required = false;
  $('setup-kit-wrap').hidden = $('setup-opponent-wrap').hidden = $('setup-balance').hidden = false;
  text('setup-title', computer ? 'Contra o computador' : '2 jogadores');
  text('setup-kit-title', computer ? 'Sua escolha' : 'Jogador 1');
  text('setup-opponent-title', computer ? 'Computador' : 'Jogador 2');
  text('room-submit', 'Jogar');
  $('room-form').onsubmit = event => {
    event.preventDefault();
    closeSession();
    setRoomHash();
    local = {
      computer, first: 0,
      names: computer ? ['Você', 'Computador'] : ['Jogador 1', 'Jogador 2'],
      kits: [$('setup-kit').value, $('opponent-kit').value],
      powers: [$('setup-power').value, $('opponent-power').value],
    };
    startLocal();
  };
  show('setup');
}

function startLocal(replay = false) {
  cancelAnimationFrame(flight);
  clearTimeout(cpuTimer);
  flight = 0;
  if (replay) local.first = 1 - local.first;
  local.id = crypto.randomUUID();
  local.arena = newArena(local.kits, local.first, undefined, local.powers);
  resetAim();
  render();
  scheduleComputer();
}

function resetAim() {
  $('skill').checked = false;
  $('move').value = 0;
  $('angle').value = 45;
  $('power').value = 78;
}

function scheduleComputer() {
  clearTimeout(cpuTimer);
  if (!local?.computer || local.arena.turn !== 1 || local.arena.outcome !== null || $('exit-dialog').open) return;
  const match = local.id;
  cpuTimer = setTimeout(() => {
    if (local?.id !== match || $('exit-dialog').open) return;
    const previous = local.arena;
    local.arena = fire(previous, chooseComputerShot(previous));
    resetAim();
    render(previous);
  }, reduced.matches ? 250 : 950);
}

function updateLobbyChoice() {
  const kit = $('lobby-kit').value;
  if (!kit) return;
  send('kit', {kit, power: $('lobby-power').value || kit});
}

$('computer-menu').onclick = () => openLocalSetup(true);
$('local-menu').onclick = () => openLocalSetup(false);
$('create-menu').onclick = () => openSetup(true);
$('join-menu').onclick = () => openSetup(false);
$('practice').onclick = () => { closeSession(); setRoomHash(); resetPractice(); };
$('practice-kit').onchange = $('practice-power').onchange = $('reset').onclick = resetPractice;
$('lobby-kit').onchange = updateLobbyChoice;
$('lobby-power').onchange = () => { powerDetail('lobby'); updateLobbyChoice(); };
$('start').onclick = () => send('start');
$('leave-lobby').onclick = $('result-back').onclick = $('exit-confirm').onclick = exit;
$('leave-game').onclick = () => {
  if (practice) { exit(); return; }
  clearTimeout(cpuTimer);
  text('exit-description', local ? 'O duelo neste aparelho será encerrado.' : 'A partida será encerrada para os dois jogadores.');
  $('exit-dialog').showModal();
};
$('exit-dialog').addEventListener('close', () => { if (local) { render(); scheduleComputer(); } });
$('exit-cancel').onclick = () => $('exit-dialog').close();
$('show-result').onclick = () => $('result-dialog').showModal();
$('rematch').onclick = () => {
  if (local) { startLocal(true); return; }
  if (state.ready.length === 2) send('rematch');
  else send('message', {message: {type: 'prisma-rematch-ready', round: state.matchId}});
};
$('copy-code').onclick = () => window.PrismaCopy(code, {success: 'Código copiado!'});
$('copy-link').onclick = () => window.PrismaCopy(inviteUrl());
$('share-link').onclick = () => window.PrismaInvite.share({url: inviteUrl(), title: 'Arco · Prisma',
  text: 'Vamos jogar Arco?', copy: () => window.PrismaCopy(inviteUrl())});
$('retry').onclick = () => { if (state) table?.reconnect(); else if (attempt) openTable(attempt); };
for (const button of document.querySelectorAll('.back-menu')) button.onclick = exit;
for (const button of document.querySelectorAll('.how-to')) button.onclick = () => $('help-dialog').showModal();
$('close-help').onclick = () => $('help-dialog').close();
for (const id of [...sliders, 'skill']) $(id).oninput = showAim;
$('shot-form').onsubmit = event => {
  event.preventDefault();
  if ($('fire').disabled) return;
  const shot = shotOptions();
  if (local) {
    const previous = local.arena;
    local.arena = fire(previous, shot);
    resetAim();
    render(previous);
    scheduleComputer();
    return;
  }
  if (!practice) { send('fire', {...shot, round: state.matchId}); return; }
  const previous = practice;
  practice = fire(practice, shot, practice.wind);
  if (practice.outcome === null) practice.turn = 0;
  renderGame(practice, previous);
};
new MutationObserver(() => { if (activeScreen === 'game' && !flight) render(); })
  .observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
try { $('name').value = localStorage.getItem('prisma_player_name') || ''; } catch {}

function openLocationInvite() {
  const invite = location.hash.slice(1).toLowerCase();
  if (table || !validCode(invite)) return;
  const saved = readCloudSession('arco', invite);
  if (saved) openTable({name: saved.name, roomCode: invite, create: false, saved});
  else openSetup(false, invite);
}
openLocationInvite();
addEventListener('hashchange', openLocationInvite);
