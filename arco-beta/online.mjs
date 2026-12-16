import { connectCloudTable, readCloudSession } from '../blackjack/cloud-client.mjs';
import { MAPS, KITS, WEAPONS, SUPPORT_ITEMS } from '../arco/game.mjs';

const validCode = /^arco-[a-z0-9]{7}$/;
const skills = new Set(['calmaria', 'escavacao', 'casulo', 'impulso', 'pulso', 'contravento']);
const alias = { salto: 'saltoVento', dano20: 'tiroForte' };
let table, state, connection = false, pending = '', held = null, chargeId = '', match = '', shot = -1;
let timeOffset = 0;
let joining = false;
let loadoutRequest = null;
let retriedLoadout = false;
let presentedResult = '';
let openedFromMenu = false;

const panel = document.createElement('section');
panel.id = 'arco-online';
panel.hidden = true;
panel.innerHTML = `
<div class="arco-online-card">
<header><strong>Arco online</strong><button id="ao-hide" type="button" aria-label="Voltar ao jogo">×</button></header>
<p id="ao-status" role="status"></p>
<form id="ao-entry">
<label>Seu nome <input id="ao-name" maxlength="20" autocomplete="nickname" required></label>
<label>Mapa da nova sala <select id="ao-map"></select></label>
<label>Regra da nova sala <select id="ao-rule"><option value="padrao">Duelo</option><option value="demolicao">Demolição</option></select></label>
<button id="ao-create" type="submit">Criar sala</button>
<div class="ao-row"><label>Código da sala <input id="ao-code" autocapitalize="none" spellcheck="false" placeholder="arco-…"></label><button id="ao-join" type="button">Entrar</button></div>
</form>
<div id="ao-room" hidden>
<p id="ao-players"></p>
<div class="ao-row"><button id="ao-share">Compartilhar convite</button><button id="ao-copy">Copiar link</button></div>
<p>Código <strong id="ao-room-code"></strong></p>
<section id="ao-result" aria-labelledby="ao-result-title" aria-describedby="ao-result-reason ao-score" hidden>
<h2 id="ao-result-title" tabindex="-1"></h2>
<p id="ao-result-reason" hidden></p>
<p id="ao-score"></p>
<p id="ao-rematch-status" role="status"></p>
<button id="ao-rematch" type="button">Aceitar revanche</button>
</section>
<div id="ao-loadout">
<div class="ao-grid"><label>Personagem <select id="ao-kit"></select></label><label>Habilidade <select id="ao-power"></select></label><label>Arma <select id="ao-weapon"></select></label></div>
<p>Escolha três itens de apoio.</p>
<div id="ao-items" class="ao-grid"></div>
<button id="ao-ready">Confirmar escolhas</button>
</div>
<div class="ao-row"><button id="ao-start" hidden>Iniciar partida</button><button id="ao-retry">Reconectar</button><button id="ao-leave">Sair da sala</button></div>
</div>
</div>`;
document.body.append(panel);
const $ = id => document.getElementById('ao-' + id);
const status = text => { $('status').textContent = text; };
const canvas = () => document.getElementById('canvas');
const togglePanel = show => {
  panel.hidden = !show;
  emit({type:'overlay', open:show});
  const preparing = document.body.classList.contains('arco-preparing');
  canvas()?.toggleAttribute('inert', show || preparing);
  if (!show && !preparing) canvas()?.focus();
};
const inviteFromUrl = () => location.hash.slice(1).toLowerCase();
const roomUrl = () => location.origin + location.pathname + '#' + table.code;
const makeOptions = (id, values) => Object.entries(values).forEach(([value, entry]) =>
  $(id).add(new Option(entry.name, value)));
makeOptions('map', MAPS);
makeOptions('kit', KITS);
makeOptions('power', Object.fromEntries(Object.entries(KITS).map(([key, value]) => [key, {name:value.skill}])));
makeOptions('weapon', WEAPONS);
for (let i = 0; i < 3; i++) {
  const label = document.createElement('label');
  const select = document.createElement('select');
  label.append('Item ' + (i + 1), select);
  for (const item of SUPPORT_ITEMS) select.add(new Option(item.name, item.id));
  select.value = ['duplo', 'reparo', 'saltoVento'][i];
  $('items').append(label);
}
const emit = payload => window.arcoGodotReceive?.(JSON.stringify(payload));
const seconds = () => Math.max(0, ((state?.unlockAt || 0) + 20000 - (Date.now() + timeOffset)) / 1000);
function mayPlay() {
  return ownsTurn() &&
    (Date.now() + timeOffset >= (state.unlockAt || 0)) &&
    (Date.now() + timeOffset < (state.deadline || 0));
}
function ownsTurn() {
  return connection && state?.phase === 'game' && state.arena?.outcome === null &&
    state.arena.turn === state.seat && !state.pause?.active;
}
function mayFinishCharge() {
  return Boolean(held && chargeId && ownsTurn());
}
function publish() {
  if (!state?.arena) return;
  const text = state.arena.outcome !== null ? 'Partida encerrada' :
    state.pause?.active ? 'Aguardando reconexão' : !connection ? 'Reconectando' :
    ['fire', 'pass'].includes(pending) ? 'Aguardando o servidor' : state.arena.turn === state.seat ? 'Sua vez online' : 'Vez do adversário';
  emit({type: 'state', state, ready: mayPlay(), chargeReady: mayFinishCharge(), pending: ['fire', 'pass'].includes(pending), remaining: seconds(), text});
}
document.addEventListener('arco-engine-ready', publish);
function drawLobby() {
  $('entry').hidden = Boolean(table && state);
  $('room').hidden = !state;
  if (!state) return;
  $('room-code').textContent = table.code;
  $('players').textContent = (state.players || []).map((p, i) =>
    p.name + (state.loadoutReady?.[i] ? ' · pronto' : '')).join(' × ') || 'Aguardando amigo';
  $('loadout').hidden = state.phase !== 'lobby';
  $('start').hidden = state.phase !== 'lobby' || !table.isLeader;
  $('start').disabled = Boolean(pending) || !state.loadoutReady?.every(Boolean) || state.players.length !== 2;
  $('ready').disabled = Boolean(pending);
  drawResult();
}
function drawResult() {
  const arena = state?.arena;
  const visible = arena?.outcome != null && presentedResult === state.matchId;
  $('result').hidden = !visible;
  if (!visible) return;
  const accepted = new Set(state.ready || []);
  const self = state.players[state.seat];
  const both = state.players.length === 2 && state.players.every(player => accepted.has(player.id));
  const rematchable = arena.outcome !== 'abandoned' && state.players.length === 2 &&
    state.players.every(player => player.online && !player.left);
  $('result-title').textContent = arena.outcome === 'draw' ? 'Empate' :
    arena.outcome === 'abandoned' ? 'Partida encerrada' : arena.outcome === state.seat ? 'Você venceu' : 'Você perdeu';
  $('result-reason').textContent = arena.outcomeReason || '';
  $('result-reason').hidden = !$('result-reason').textContent;
  $('score').textContent = state.players.map((player, i) => player.name + ' ' + arena.fighters[i].hp).join(' × ');
  $('rematch').hidden = !rematchable;
  $('rematch').textContent = both ? 'Começar revanche' : 'Aceitar revanche';
  $('rematch').disabled = !connection || Boolean(pending) || (accepted.has(self.id) && !both);
  $('rematch-status').textContent = !rematchable ? 'Revanche indisponível nesta sala.' :
    both ? 'Os dois aceitaram. A revanche mantém o mapa e as escolhas.' :
    accepted.has(self.id) ? 'Aguardando o outro jogador aceitar.' : 'A revanche mantém o mapa e as escolhas.';
}
function resetPending() { pending = ''; drawLobby(); }
function command(value) {
  pending = value.type;
  drawLobby();
  if (table?.send(value)) {
    if (value.type !== 'charge') publish();
    return true;
  }
  resetPending();
  failure('A conexão ainda não está pronta. Tente reconectar.');
  return false;
}
function confirmLoadout(value) {
  if (!table?.connected || pending) return;
  loadoutRequest = value;
  retriedLoadout = false;
  command(value);
}
function failure(text) {
  const retry = pending === 'kit' && loadoutRequest && !retriedLoadout;
  joining = false;
  resetPending();
  chargeId = '';
  held = null;
  status(text);
  emit({type:'error', text});
  publish();
  if (retry) {
    retriedLoadout = true;
    table?.reconnect();
    const current = table;
    setTimeout(() => {
      if (table === current && loadoutRequest && state?.phase === 'lobby' && !state.loadoutReady?.[state.seat] && !pending)
        command(loadoutRequest);
    }, 1800);
  }
}
function onState(value) {
  if (value.removed || value.phase === 'closed') {
    leave();
    status('A sala foi encerrada.');
    return;
  }
  const previous = state;
  state = value;
  joining = false;
  timeOffset = Number(value.now || Date.now()) - Date.now();
  if (value.loadoutReady?.[value.seat]) loadoutRequest = null;
  if (pending === 'kit' && value.loadoutReady?.[value.seat] ||
      pending === 'start' && value.arena ||
      pending === 'message' && value.ready?.includes(value.players[value.seat]?.id) ||
      pending === 'rematch' && value.matchId !== match ||
      ['fire', 'pass'].includes(pending) && (value.matchId !== match || value.arena?.shot !== shot)) resetPending();
  if (pending === 'charge' && value.chargeId === chargeId) {
    resetPending();
    if (held?.fire) sendFire(held.fire);
  }
  if (match !== value.matchId || shot !== (value.arena?.shot ?? -1)) {
    shot = value.arena?.shot ?? -1;
    match = value.matchId;
    chargeId = '';
    held = null;
  }
  if (previous?.matchId !== value.matchId) presentedResult = '';
  drawLobby();
  if (value.phase === 'lobby') status(value.players.length < 2 ? 'Aguardando amigo' : 'Confirme a sua combinação.');
  if (value.arena?.outcome != null && !pending) status('Partida encerrada.');
  if (state.arena && (!previous?.arena || previous.matchId !== value.matchId)) {
    openedFromMenu = false;
    window.arcoGodotLocal?.(JSON.stringify({type:'onlineStart'}));
    togglePanel(false);
  }
  publish();
}
function open(create, code = '') {
  if (joining) return;
  const name = $('name').value.trim();
  if (!name) { $('name').focus(); status('Informe seu nome para entrar.'); return; }
  if (!create && !validCode.test(code)) { status('Confira o código. Ele começa com arco-.'); $('code').focus(); return; }
  if (!globalThis.isSecureContext) { status('O multiplayer exige HTTPS.'); return; }
  table?.close();
  joining = true;
  state = null;
  togglePanel(true);
  drawLobby();
  table = connectCloudTable({
    prefix:'arco', endpoint:'arco', create, name, roomCode:code || undefined,
    config:{map:$('map').value, rule:$('rule').value, loadout:true},
    saved: !create ? readCloudSession('arco', code) : null,
    onStatus(text) { if (text) status(text); },
    onState, onError:failure,
    onConnection(value) { connection = value; if (!value) status('Reconectando…'); publish(); },
    onRoom(room) { history.replaceState(null, '', '#' + room); },
  });
}
function leave() {
  table?.leave();
  table = null;
  state = null;
  joining = false;
  connection = false;
  pending = '';
  loadoutRequest = null;
  match = '';
  presentedResult = '';
  shot = -1;
  held = null;
  chargeId = '';
  history.replaceState(null, '', location.pathname + location.search);
  emit({type:'leave'});
  togglePanel(true);
  drawLobby();
}
function sendFire(value) {
  if (!mayPlay() && !mayFinishCharge()) { failure('Aguarde sua vez.'); return; }
  if (pending === 'charge' && held) { held.fire = value; return; }
  if (pending) return;
  const special = value.special;
  command({type:'fire', round:state.matchId, angle:value.angle, power:value.power,
    move:value.move, skill:skills.has(special), item: special && special !== 'pow' && !skills.has(special) ? alias[special] || special : null,
    pow:special === 'pow', ...(chargeId ? {chargeId} : {})});
}
function reserveCharge() {
  if (!held || chargeId || pending || !mayPlay() || seconds() >= 4.15 || seconds() <= 0) return;
  chargeId = crypto.randomUUID();
  command({type:'charge', chargeId, round:state.matchId});
}
window.arcoGodotSend = payload => {
  const value = JSON.parse(payload);
  switch (value.type) {
    case 'open':
      openedFromMenu = Boolean(value.fromMenu);
      togglePanel(true);
      if (table) drawLobby();
      else $(value.entry === 'join' ? 'code' : 'name').focus();
      break;
    case 'result':
      if (state?.arena?.outcome != null && value.match === state.matchId && presentedResult !== value.match) {
        presentedResult = value.match;
        drawLobby();
        togglePanel(true);
        $('result-title').focus({preventScroll:true});
        $('result').scrollIntoView({block:'nearest'});
      }
      break;
    case 'beginCharge': if (mayPlay()) { held = {}; reserveCharge(); } break;
    case 'cancelCharge':
      held = null;
      if (chargeId && table) {
        const id = chargeId;
        chargeId = '';
        table.send({type:'cancelCharge', chargeId:id, round:state.matchId});
        resetPending();
      }
      break;
    case 'pass': if (mayPlay() && !pending) command({type:'pass', round:state.matchId}); break;
    case 'fire': sendFire(value); if (pending !== 'charge') held = null; break;
  }
};
let lastCanPlay = false;
setInterval(() => {
  if (!state?.arena) return;
  reserveCharge();
  const active = mayPlay();
  if (active !== lastCanPlay) { lastCanPlay = active; publish(); }
}, 120);
$('entry').addEventListener('submit', event => { event.preventDefault(); open(true); });
$('join').onclick = () => open(false, $('code').value.trim().toLowerCase());
$('ready').onclick = () => {
  const supportItems = [...$('items').querySelectorAll('select')].map(select => select.value);
  if (new Set(supportItems).size !== 3) { status('Escolha três itens diferentes.'); return; }
  confirmLoadout({type:'kit', kit:$('kit').value, power:$('power').value, weapon:$('weapon').value, supportItems, confirmed:true});
};
$('start').onclick = () => command({type:'start'});
$('rematch').onclick = () => {
  if (!state?.arena || state.arena.outcome == null || pending || !connection) return;
  if (state.players.every(player => state.ready?.includes(player.id))) command({type:'rematch'});
  else command({type:'message', message:{type:'prisma-rematch-ready', round:state.matchId}});
};
$('hide').onclick = () => {
  togglePanel(false);
  if (openedFromMenu || !state?.arena) window.arcoGodotLocal?.(JSON.stringify({type:'menu'}));
};
$('leave').onclick = leave;
$('retry').onclick = () => table?.reconnect();
$('share').onclick = async () => {
  try { if (navigator.share) await navigator.share({title:'Convite para o Arco', url:roomUrl()});
    else { await navigator.clipboard.writeText(roomUrl()); status('Convite copiado.'); }
  } catch (error) { if (error.name !== 'AbortError') status('Use o código da sala para convidar.'); }
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(roomUrl()); status('Convite copiado.'); }
  catch { status('Copie o código da sala.'); }
};
const initialInvite = inviteFromUrl();
if (validCode.test(initialInvite)) {
  $('code').value = initialInvite;
  status('Você recebeu um convite. Informe seu nome e entre na sala.');
  const saved = readCloudSession('arco', initialInvite);
  if (saved?.name) $('name').value = saved.name;
  togglePanel(true);
}
