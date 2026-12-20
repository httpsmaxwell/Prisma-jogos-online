import {clearCloudSession, connectCloudTable, readCloudSession} from '../blackjack/cloud-client.mjs';
import {connectionStatusText, playerPresenceLabel} from '../prisma-connection.mjs';
import {createLobbyPlayerColors, lobbyParticipantSummary} from '../prisma-lobby-players.mjs';
import {mountRoomResume} from '../prisma-resume.mjs';

const PREFIX = 'sinuca';
const valid = code => /^sinuca-[a-z0-9]{7}$/.test(code);
const $ = id => document.getElementById(id);
const color = createLobbyPlayerColors();

export function mountOnline({show, onMatch, confirm, notice}) {
  let table, view, pending, attempt, code, identity;
  let generation = 0, connected = false, leaving = false;
  let rosterKey = '';
  const players = () => view?.players.filter(player => !player.left) ?? [];
  const invitation = () => location.origin + location.pathname + '#' + code;

  function render() {
    if (view?.match) {
      onMatch({...view,connected,leaving,pending:Boolean(pending),everyoneOnline:players().every(player=>player.online)});
      return;
    }
    const list = players();
    const decisive = connected && Boolean(view) && !leaving;
    const leader = view?.leaderId === identity?.id;
    $('room-status').dataset.state = decisive ? 'ready' : 'pending';
    $('room-status').textContent = decisive ? 'Conectado' : view ? 'Reconectando…' : 'Conectando à sala…';
    $('room-code').textContent = code || '—';
    $('roster-title').textContent = list.length ? lobbyParticipantSummary(list) + ' · até ' + view.capacity : 'Participantes';
    const key = JSON.stringify([list,view?.leaderId,code]);
    if (key !== rosterKey) {
      rosterKey = key;
      $('roster').replaceChildren(...list.map((player,index) => {
        const row = document.createElement('li'), avatar = document.createElement('span');
        const info = document.createElement('div'), name = document.createElement('strong'), presence = document.createElement('small');
        row.className = 'lobby-player';
        color(row,player.id,code);
        avatar.className = 'player-avatar';
        avatar.textContent = index + 1;
        avatar.setAttribute('aria-hidden','true');
        info.className = 'player-info';
        name.className = 'player-name';
        name.textContent = player.name + (identity?.id === player.id ? ' (você)' : '');
        presence.className = 'player-presence';
        presence.textContent = (view.leaderId === player.id ? 'Líder · ' : '') + playerPresenceLabel(player);
        info.append(name,presence);
        row.append(avatar,info);
        return row;
      }));
    }
    const everyone = list.every(player=>player.online);
    $('start').hidden = Boolean(view && !leader);
    $('start').disabled = !decisive || !leader || list.length < 2 || !everyone || Boolean(pending);
    $('lobby-table-settings').hidden = !leader || !view;
    $('lobby-table-theme').disabled = !decisive || !leader || Boolean(pending);
    $('start-hint').textContent = !decisive ? '' : pending ? 'Preparando a mesa…'
      : !leader ? 'Aguarde o líder iniciar.' : list.length < 2 ? 'Convide mais uma pessoa.'
      : !everyone ? 'Aguarde todos se conectarem.' : '';
    for (const id of ['share-link','copy-link','copy-code']) $(id).disabled = !decisive;
    $('leave-lobby').disabled = leaving;
  }

  function dispose() {
    generation++;
    table?.close();
    table = view = pending = identity = code = undefined;
    connected = leaving = false;
    $('retry').hidden = true;
  }

  function home() {
    dispose();
    attempt = null;
    history.replaceState(null,'',location.pathname + location.search);
    notice('');
    show('menu');
  }

  function openJoin(invited = '') {
    $('join-code').value = invited;
    notice('');
    show('join');
  }

  function open(options) {
    dispose();
    attempt = options;
    code = options.roomCode;
    show('lobby');
    render();
    const active = generation;
    table = connectCloudTable({
      ...options, prefix:PREFIX, endpoint:PREFIX, pauseGroup:true,
      onIdentity(value) { if (active === generation) identity = value; },
      onRoom(value) {
        if (active !== generation) return;
        code = value;
        history.replaceState(null,'',location.pathname + location.search + '#' + code);
        render();
      },
      onState(value) {
        if (active !== generation) return;
        if (value.removed || value.phase === 'closed') {
          clearCloudSession(PREFIX,code);
          home();
          notice('A sala foi encerrada.');
          return;
        }
        if (pending && (value.revision !== pending.revision ||
            pending.type === 'message' && value.ready.includes(identity?.id))) pending = null;
        view = value;
        render();
      },
      onConnection(value) {
        if (active !== generation) return;
        connected = value;
        if (!value) pending = null;
        else notice('');
        render();
      },
      onStatus(value) {
        if (active === generation && !connected) notice(connectionStatusText(value,{confirmed:Boolean(view)}));
      },
      onError(value) {
        if (active !== generation) return;
        pending = null;
        if (/expirou|sala não encontrada|não participa|participação nesta sala não foi encontrada/i.test(value)) {
          const previous = code || options.roomCode;
          if (previous) clearCloudSession(PREFIX,previous);
          home();
          openJoin(previous);
        } else {
          $('retry').hidden = connected;
          render();
        }
        notice(value);
      },
      onRecovered() {
        if (active !== generation) return;
        $('retry').hidden = true;
        notice('');
      },
      onLeaveStatus(state,message) {
        if (active !== generation) return;
        if (state === 'confirmed') { home(); return; }
        leaving = true;
        notice(message);
        $('retry').hidden = state !== 'waiting' && state !== 'identity';
        render();
      },
    });
  }

  function submit(event,create) {
    event.preventDefault();
    const input = $(create ? 'create-name' : 'join-name');
    const name = input.value.trim();
    const roomCode = create ? '' : $('join-code').value.trim().toLowerCase();
    if (!name) { notice('Digite seu nome para entrar.'); input.focus(); return; }
    if (!create && !valid(roomCode)) { notice('Confira o código da sala. Ele começa com sinuca-.'); $('join-code').focus(); return; }
    try {localStorage.setItem('prisma_player_name',name);} catch {}
    open({name, roomCode, create, saved:create ? null : readCloudSession(PREFIX,roomCode),
      config:create ? {capacity:Number($('capacity').value)} : undefined});
  }

  function send(type, fields = {}) {
    if (!view || !connected || pending || leaving) return;
    if (!table?.send({type,round:view.matchId,...fields})) return;
    pending = {type,revision:view.revision};
    notice('');
    render();
  }

  function leave() {
    if (!view) { home(); return; }
    confirm(view.match ? 'Sair da partida?' : 'Sair da sala?',()=>table?.leave());
  }

  function resume(invited) {
    if (invited === code || !valid(invited)) return;
    const saved = readCloudSession(PREFIX,invited);
    if (saved) open({name:saved.name,roomCode:invited,create:false,saved});
    else openJoin(invited);
  }

  $('create-menu').onclick = () => { notice(''); show('create'); };
  $('join-menu').onclick = () => openJoin();
  $('create-form').onsubmit = event => submit(event,true);
  $('join-form').onsubmit = event => submit(event,false);
  $('start').onclick = () => send('start',{tableTheme:$('lobby-table-theme').value});
  $('leave-lobby').onclick = leave;
  $('copy-link').onclick = () => void window.PrismaCopy(invitation());
  $('copy-code').onclick = () => void window.PrismaCopy(code,{success:'Código copiado!'});
  $('share-link').onclick = () => void window.PrismaInvite.share({
    url:invitation(),title:'Sinuca · Prisma',text:'Vamos jogar sinuca?',copy:()=>window.PrismaCopy(invitation()),
  });
  $('retry').onclick = () => { if (table) table.reconnect(); else if (attempt) open(attempt); };
  $('rematch').onclick = () => {
    if (players().every(player=>view.ready.includes(player.id))) send('rematch');
    else send('message',{message:{type:'prisma-rematch-ready',round:view.matchId}});
  };
  for (const button of document.querySelectorAll('.back-menu')) button.onclick = home;
  try { $('create-name').value = $('join-name').value = localStorage.getItem('prisma_player_name') || ''; } catch {}
  const fromHash = () => resume(location.hash.slice(1).toLowerCase());
  addEventListener('hashchange',fromHash);
  if (location.hash) fromHash();
  else {
    const saved = readCloudSession(PREFIX);
    if (saved?.leaveIntent) resume(saved.code);
  }
  mountRoomResume($('resume-room'),{game:PREFIX,navigate:url=>resume(new URL(url,location.origin).hash.slice(1))});
  return {send,leave};
}
