import {createMatch, handValue, SUITS} from './game.mjs';
import {connectTable, roomCode} from './room.mjs';

const $ = id => document.getElementById(id);
const suitGlyph = {S:'♠', H:'♥', D:'♦', C:'♣'};
const rankLabel = {A:'ás',J:'valete',Q:'dama',K:'rei'};
const outcomes = {win:'Ganhou do dealer',loss:'Perdeu para o dealer',tie:'Empatou com o dealer'};
const labels = {solo:'Computador',local:'1v1 local',online:'Online'};
const screens = ['menu','lobby','game'];
let mode, match, state, table, seat, code, awaiting = false, connectionLost = false;

function show(screen) {
  screens.forEach(id => $(id).classList.toggle('hide', id !== screen));
}

function el(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function cardView(card) {
  const item = el('li','playing-card');
  if (card === null) {
    item.classList.add('back-face');
    item.setAttribute('aria-label','Carta virada');
    item.append(el('span','suit','◆'));
    return item;
  }
  const suit = card.at(-1);
  const rank = card.slice(0,-1);
  item.classList.toggle('red',suit === 'D' || suit === 'H');
  item.setAttribute('aria-label',`${rankLabel[rank] || rank} de ${SUITS[suit]}`);
  item.append(el('span','rank',rank),el('span','suit',suitGlyph[suit]));
  return item;
}

function handView(name, cards, active, result) {
  const hand = el('section',active ? 'hand active' : 'hand');
  const heading = el('div','hand-heading');
  const visible = cards.filter(card => card !== null);
  const total = handValue(visible);
  const points = cards.includes(null) ? `${total} à vista` : total > 21 ? `${total} · Estourou` : String(total);
  heading.append(el('h3','',name),el('span','total',points));
  const list = el('ul','playing-cards');
  list.append(...cards.map(cardView));
  hand.append(heading,list);
  if (result) hand.append(el('p','hand-result',outcomes[result]));
  return hand;
}

function render() {
  $('mode-label').textContent = labels[mode];
  const hands = state.players.map(({name,cards,result},i) =>
    handView(i === seat && mode === 'online' ? `${name} (você)` : name,cards,state.turn === i,result));
  $('hands').replaceChildren(handView('Dealer',state.dealer,false,null),...hands);
  let message;
  if (connectionLost) message = 'A conexão com o outro jogador foi encerrada.';
  else if (state.done && mode === 'solo') {
    message = {win:'Você ganhou!',loss:'O dealer ganhou.',tie:'Empate.'}[state.players[0].result];
  } else if (state.done) {
    message = state.duelWinner === null ? 'O duelo terminou empatado.' : `${state.players[state.duelWinner].name} venceu o duelo!`;
  } else if (awaiting) message = 'Atualizando a mesa…';
  else if (mode === 'solo' || (mode === 'online' && state.turn === seat)) message = 'Sua vez. Peça uma carta ou pare.';
  else message = `Vez de ${state.players[state.turn].name}.`;
  $('table-status').textContent = message;
  $('play-actions').hidden = state.done || connectionLost;
  const canPlay = !awaiting && (mode !== 'online' || state.turn === seat);
  $('hit').disabled = $('stand').disabled = !canPlay;
  $('again').hidden = !state.done || connectionLost;
  $('again').disabled = awaiting;
}

function showState(snapshot) {
  if (mode === 'online' && seat === 1 && state && snapshot.version < state.version) return;
  const entering = !state;
  state = snapshot;
  awaiting = false;
  show('game');
  render();
  if (entering) $('table-title').focus();
}

function pushState() {
  const snapshot = match.state();
  showState(snapshot);
  if (mode === 'online') table?.send({type:'state',snapshot});
}

function action(actionName) {
  if (awaiting || connectionLost) return;
  const move = {action:actionName,version:state.version};
  if (mode === 'online' && seat === 1) {
    awaiting = true;
    table?.send({type:'move',move});
    render();
  } else if (match.act(mode === 'local' ? state.turn : 0,move)) {
    pushState();
  }
}

function closeTable() {
  table?.close();
  table = match = state = null;
  awaiting = connectionLost = false;
}

function offline(selected, names) {
  closeTable();
  mode = selected;
  seat = 0;
  match = createMatch(names);
  pushState();
}

function resetLobby(fromInvite = '') {
  closeTable();
  $('online-form').hidden = false;
  $('waiting-room').hidden = $('copy-fallback').hidden = true;
  $('network-status').textContent = '';
  $('lobby-title').textContent = fromInvite ? 'Entrar na sala' : 'Partida online';
  $('create-room').hidden = $('code-field').hidden = Boolean(fromInvite);
  $('join-code').value = fromInvite;
  $('create-room').disabled = $('join-room').disabled = false;
  show('lobby');
  $('player-name').focus();
}

function connect(asHost) {
  const target = asHost ? '' : roomCode($('join-code').value.trim().toLowerCase());
  const status = text => { $('network-status').textContent = text; };
  if (!asHost && !target) {
    status('Confira o código da sala.');
    $('join-code').focus();
    return;
  }
  if (!window.Peer) {
    status('Não consegui carregar a conexão online. Tente novamente em instantes ou recarregue a página.');
    return;
  }
  closeTable();
  mode = 'online';
  seat = asHost ? 0 : 1;
  const name = $('player-name').value.trim() || (asHost ? 'Anfitrião' : 'Convidado');
  $('create-room').disabled = $('join-room').disabled = true;
  function failure(text) {
    $('online-form').hidden = false;
    $('waiting-room').hidden = true;
    $('create-room').disabled = $('join-room').disabled = false;
    status(text);
  }
  table = connectTable({
    Peer:window.Peer, code:target, onStatus:status,
    onRoom(id) {
      code = id;
      $('room-code').textContent = id;
      $('waiting-room').hidden = false;
      $('online-form').hidden = true;
      $('copy-code').focus();
    },
    onOpen() {
      status('Conectado. Preparando a mesa…');
      if (!asHost) table.send({type:'hello',name});
      else if (match) pushState();
    },
    onMessage(message) {
      if (asHost && message.type === 'hello' && !match) {
        const guestName = typeof message.name === 'string' ? message.name.trim().slice(0,20) : '';
        match = createMatch([name,guestName || 'Convidado']);
        pushState();
      } else if (asHost && message.type === 'move' && match && message.move && !connectionLost) {
        match.act(1,message.move);
        pushState();
      } else if (!asHost && message.type === 'state' && validSnapshot(message.snapshot)) {
        const starting = !state;
        showState(message.snapshot);
        if (starting) $('table-title').focus();
      }
    },
    onFailure:failure,
    onDisconnect() {
      if (!state) {
        failure('A conexão foi encerrada antes de começar. Tente novamente.');
        return;
      }
      connectionLost = true;
      awaiting = false;
      render();
    },
  });
}

function validSnapshot(snapshot) {
  const validCard = card => /^(A|[2-9]|10|[JQK])[SHDC]$/.test(card) && typeof card === 'string';
  return Number.isSafeInteger(snapshot?.version) && snapshot.version >= 0 &&
    typeof snapshot.done === 'boolean' &&
    (snapshot.done ? snapshot.turn === -1 : [0,1].includes(snapshot.turn)) &&
    [null,0,1].includes(snapshot.duelWinner) &&
    Array.isArray(snapshot.players) && snapshot.players.length === 2 &&
    snapshot.players.every(player => typeof player?.name === 'string' && player.name.length <= 20 &&
      Array.isArray(player.cards) && player.cards.length >= 2 && player.cards.length <= 22 &&
      player.cards.every(validCard) && [null,'win','loss','tie'].includes(player.result)) &&
    Array.isArray(snapshot.dealer) && snapshot.dealer.length >= 2 && snapshot.dealer.length <= 22 &&
    (snapshot.done ? snapshot.dealer.every(validCard)
      : snapshot.dealer.length === 2 && validCard(snapshot.dealer[0]) && snapshot.dealer[1] === null);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    $('network-status').textContent = 'Copiado!';
  } catch {
    const field = $('copy-fallback');
    field.value = text;
    field.hidden = false;
    field.focus();
    field.select();
    $('network-status').textContent = 'Copie o texto selecionado.';
  }
}

$('solo').onclick = () => offline('solo',['Você']);
$('local').onclick = () => offline('local',['Jogador 1','Jogador 2']);
$('online').onclick = () => resetLobby();
$('create-room').onclick = () => connect(true);
$('online-form').onsubmit = event => { event.preventDefault(); connect(false); };
$('hit').onclick = () => action('hit');
$('stand').onclick = () => action('stand');
$('again').onclick = () => action('again');
$('copy-code').onclick = () => copy(code);
$('copy-link').onclick = () => copy(`${location.origin}${location.pathname}#${code}`);
document.querySelectorAll('.back-menu').forEach(button => button.onclick = () => {
  closeTable();
  history.replaceState(null,'',location.pathname+location.search);
  show('menu');
  $('solo').focus();
});
$('theme').onclick = () => {
  const root = document.documentElement;
  const current = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  root.dataset.theme = current === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('prisma_theme',root.dataset.theme); } catch {}
  syncTheme();
};
const preferredTheme = matchMedia('(prefers-color-scheme: dark)');
function syncTheme() {
  const dark = (document.documentElement.dataset.theme || (preferredTheme.matches ? 'dark' : 'light')) === 'dark';
  $('meta-theme').content = dark ? '#181817' : '#faf8f3';
}
preferredTheme.addEventListener('change',syncTheme);
syncTheme();
window.addEventListener('pagehide', () => {
  if (mode !== 'online' || !table) return;
  table.close();
  table = null;
  if (state) {
    connectionLost = true;
    awaiting = false;
    render();
  } else {
    resetLobby(roomCode(location.hash.slice(1).toLowerCase()));
    $('network-status').textContent = 'A conexão foi encerrada. Tente novamente.';
  }
});
const invited = roomCode(location.hash.slice(1).toLowerCase());
if (invited) resetLobby(invited);
document.documentElement.classList.remove('invite-link');
