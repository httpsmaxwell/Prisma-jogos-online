import {clearCloudSession, connectCloudTable, readCloudSession} from '../blackjack/cloud-client.mjs';
import {connectionStatusText, playerPresenceLabel} from '../prisma-connection.mjs';
import {createLobbyPlayerColors, lobbyParticipantSummary} from '../prisma-lobby-players.mjs';
import {mountRoomResume} from '../prisma-resume.mjs';

const PREFIX = 'ludo';
const get = id => document.getElementById(id);
const valid = value => /^ludo-[a-z0-9]{7}$/.test(value);
const labelColor = createLobbyPlayerColors();

function text(id, value) {
  const node = get(id);
  if (node.textContent !== value) node.textContent = value;
}

function status(id, value) {
  text(id, value);
  get(id).hidden = !value;
}

function setHash(code = '') {
  history.replaceState(null, '', location.pathname + location.search + (code ? '#' + code : ''));
}

export function mountOnline({show, renderMatch, focusAction}) {
  const leaveDialog = get('leave-dialog');
  let table, view, pending, attempt, code, identity;
  let connected = false;
  let leaving = false;
  let generation = 0;
  let rosterKey = '';
  const activePlayers = () => (view?.players ?? []).filter(player => !player.left);
  const inviteUrl = () => location.origin + location.pathname + '#' + code;

  function lobby() {
    show('lobby');
    const roomReady = Boolean(view && connected && !leaving);
    const players = activePlayers();
    const leader = view?.leaderId === identity?.id;
    const ready = players.length >= 2 && players.every(player => player.online);
    const modeUnavailable = attempt?.create && attempt.config.mode === 'quick' && view?.mode !== 'quick';
    text('room-status', leaving ? 'Confirmando saída…'
      : roomReady ? 'Conectado' : view ? 'Reconectando…' : 'Conectando à sala…');
    get('room-status').dataset.state = roomReady ? 'ready' : 'pending';
    text('room-code', code || '—');
    get('lobby-mode').hidden = view?.mode !== 'quick';
    const key = JSON.stringify([code, view?.leaderId, players]);
    if (key !== rosterKey) {
      rosterKey = key;
      text('roster-title', players.length ? lobbyParticipantSummary(players) + ' · até ' + view.capacity : 'Participantes');
      get('roster').replaceChildren(...players.map((player, index) => {
        const row = document.createElement('li');
        row.className = 'lobby-player';
        labelColor(row, player.id, code);
        const avatar = document.createElement('span');
        avatar.className = 'player-avatar';
        avatar.textContent = index + 1;
        avatar.setAttribute('aria-hidden', 'true');
        const info = document.createElement('span');
        info.className = 'player-info';
        const name = document.createElement('strong');
        name.className = 'player-name';
        name.textContent = player.name + (player.id === identity?.id ? ' (você)' : '');
        const presence = document.createElement('small');
        presence.className = 'player-presence';
        presence.textContent = (player.id === view.leaderId ? 'Líder · ' : '') + playerPresenceLabel(player);
        info.append(name, presence);
        row.append(avatar, info);
        return row;
      }));
    }
    get('start').hidden = Boolean(view && !leader);
    get('start').disabled = !roomReady || !leader || !ready || modeUnavailable || Boolean(pending);
    status('start-hint', !roomReady ? '' : modeUnavailable ? 'O modo rápido online ainda está indisponível.'
      : pending ? 'Começando a partida…'
      : !leader ? 'Aguarde o líder iniciar.' : players.length < 2 ? 'Convide pelo menos mais uma pessoa.'
      : !ready ? 'Aguarde todos se conectarem.' : '');
    for (const id of ['share-link','copy-link','copy-code']) get(id).disabled = !roomReady;
    get('leave-lobby').disabled = leaving;
  }

  function render() {
    if (view?.match) {
      show('game');
      renderMatch({
        ...view, connected, leaving, pending: Boolean(pending),
        everyoneOnline: activePlayers().every(player => player.online),
      });
    } else {
      lobby();
    }
  }

  function dispose() {
    generation++;
    table?.close();
    table = view = pending = code = identity = null;
    connected = leaving = false;
    status('connection-status', '');
    status('notice', '');
    get('retry').hidden = true;
    if (leaveDialog.open) leaveDialog.close();
  }

  function home() {
    dispose();
    attempt = null;
    setHash();
    show('menu');
  }

  function openJoin(invited = '') {
    show('join');
    get('join-code').value = invited;
    get('join-code').removeAttribute('aria-invalid');
  }

  function openTable(options) {
    dispose();
    attempt = options;
    const current = generation;
    lobby();
    table = connectCloudTable({
      ...options, prefix: PREFIX, endpoint: PREFIX, pauseGroup: true,
      onIdentity(value) { if (current === generation) identity = value; },
      onRoom(value) {
        if (current !== generation) return;
        code = value;
        setHash(value);
        lobby();
      },
      onState(value) {
        if (current !== generation) return;
        if (value.removed || value.phase === 'closed') {
          clearCloudSession(PREFIX, code);
          home();
          status('notice', 'A sala foi encerrada.');
          return;
        }
        const enteringGame = !view?.match && value.match;
        const settled = pending && (value.revision > pending.revision
          || pending.type === 'message' && value.ready.includes(identity?.id));
        if (settled) pending = null;
        view = value;
        render();
        if (enteringGame) get('turn-title').focus({preventScroll: true});
        else if (settled && view.match && document.activeElement === document.body && !view.pause?.active) {
          if (view.phase === 'result' || view.seat === view.match.turn) focusAction();
          else get('turn-title').focus({preventScroll:true});
        }
      },
      onConnection(value) {
        if (current !== generation) return;
        connected = value;
        if (!value) pending = null;
        render();
      },
      onStatus(value) {
        if (current === generation) status('connection-status', connectionStatusText(value, {confirmed: Boolean(view)}));
      },
      onError(value) {
        if (current !== generation) return;
        pending = null;
        if (/sala (?:expirou|não encontrada)|participação (?:nesta sala não foi encontrada|foi encerrada)|não participa desta partida/i.test(value)) {
          const previous = code || options.roomCode;
          if (previous) clearCloudSession(PREFIX, previous);
          home();
          openJoin(previous);
        } else {
          get('retry').hidden = connected;
          render();
        }
        status('notice', value);
      },
      onRecovered() {
        if (current !== generation) return;
        status('notice', '');
        get('retry').hidden = true;
      },
      onLeaveStatus(state, message) {
        if (current !== generation) return;
        if (state === 'confirmed') {
          home();
          return;
        }
        leaving = true;
        get('retry').hidden = state !== 'waiting' && state !== 'identity';
        status('connection-status', message);
        render();
      },
    });
  }

  function enter(event, create) {
    event.preventDefault();
    const nameField = get(create ? 'create-name' : 'join-name');
    const name = nameField.value.trim();
    const input = get('join-code');
    const roomCode = create ? '' : input.value.trim().toLowerCase();
    if (!name) {
      status('notice', 'Digite seu nome para continuar.');
      nameField.focus();
      return;
    }
    if (!create && !valid(roomCode)) {
      input.setAttribute('aria-invalid', 'true');
      status('notice', 'Confira o código da sala. Ele começa com ludo-.');
      input.focus();
      return;
    }
    try { localStorage.setItem('prisma_player_name', name); } catch {}
    get('create-name').value = get('join-name').value = name;
    openTable({
      name, roomCode, create,
      config: create ? {capacity: Number(get('capacity').value), mode: get('online-mode').value} : undefined,
      saved: create ? null : readCloudSession(PREFIX, roomCode),
    });
  }

  function send(type, fields = {}) {
    if (!view || !connected || pending || leaving) return;
    if (!table?.send({type, round: view.matchId, ...fields})) return;
    pending = {type, revision: view.revision};
    status('notice', '');
    render();
  }

  function leave() {
    if (!view) {
      home();
      return;
    }
    leaving = true;
    table.leave();
    if (leaving) render();
  }

  function confirmLeave() {
    if (!view || view.phase === 'lobby' && activePlayers().length <= 1) {
      leave();
      return;
    }
    text('leave-title', view.match ? 'Sair da partida?' : 'Sair da sala?');
    text('leave-reason', view.phase === 'game' ? 'Sua saída encerra esta rodada para todos.'
      : 'Sua participação nesta sala será encerrada.');
    leaveDialog.returnValue = '';
    leaveDialog.showModal();
  }

  get('create-menu').onclick = () => { status('notice', ''); show('create'); };
  get('join-menu').onclick = () => { status('notice', ''); openJoin(); };
  get('create-form').onsubmit = event => enter(event, true);
  get('join-form').onsubmit = event => enter(event, false);
  get('join-code').oninput = () => get('join-code').removeAttribute('aria-invalid');
  for (const button of document.querySelectorAll('.back-menu')) button.onclick = home;
  get('start').onclick = () => send('start');
  get('share-link').onclick = () => {
    if (code) void window.PrismaInvite.share({url: inviteUrl(), title: 'Ludo · Prisma',
      text: 'Vamos jogar Ludo?', copy: () => window.PrismaCopy(inviteUrl())});
  };
  get('copy-link').onclick = () => { if (code) void window.PrismaCopy(inviteUrl()); };
  get('copy-code').onclick = () => { if (code) void window.PrismaCopy(code, {success: 'Código copiado!'}); };
  get('retry').onclick = () => {
    if ((view || leaving) && table) table.reconnect();
    else if (attempt) openTable(attempt);
  };
  get('leave-lobby').onclick = get('leave-game').onclick = confirmLeave;
  leaveDialog.addEventListener('close', () => { if (leaveDialog.returnValue === 'leave') leave(); });
  get('rematch').onclick = () => {
    if (activePlayers().every(player => view.ready.includes(player.id))) send('rematch');
    else send('message', {message: {type: 'prisma-rematch-ready', round: view.matchId}});
  };

  try {
    const previous = localStorage.getItem('prisma_player_name') || '';
    get('create-name').value = get('join-name').value = previous;
  } catch {}

  function invitation(invited) {
    if (invited === code) return;
    if (!valid(invited)) { home(); return; }
    dispose();
    const saved = readCloudSession(PREFIX, invited);
    if (saved) openTable({name: saved.name, roomCode: invited, create: false, saved});
    else openJoin(invited);
  }
  const fromHash = () => invitation(location.hash.slice(1).toLowerCase());
  addEventListener('hashchange', fromHash);
  if (location.hash) fromHash();
  else {
    const saved = readCloudSession(PREFIX);
    if (saved?.leaveIntent) openTable({name: saved.name, roomCode: saved.code, create: false, saved});
  }
  mountRoomResume(get('resume-room'), {game: PREFIX,
    navigate: url => invitation(new URL(url, location.origin).hash.slice(1))});
  return {send};
}
