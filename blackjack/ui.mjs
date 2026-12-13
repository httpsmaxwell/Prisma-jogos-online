import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import {connectionStatusText} from '../prisma-connection.mjs';
import {connectCloudTable,readCloudSession} from './cloud-client.mjs';
let cloud=null,cloudPeer=true,rematchPlayers=null;
import {createMatch, handValue, SUITS} from './game.mjs';
import {connectTable, roomCode} from './room.mjs';
import {play, buzz, confetti, stopConfetti, soundOn, toggleSound} from './fx.mjs';

const $ = id => document.getElementById(id);
const suitGlyph = {S:'♠', H:'♥', D:'♦', C:'♣'};
const rankLabel = {A:'ás',J:'valete',Q:'dama',K:'rei'};
const outcomes = {win:'Ganhou do dealer',loss:'Perdeu para o dealer',tie:'Empatou com o dealer'};
const duelOutcomes = {win:'Venceu o duelo',loss:'Perdeu o duelo',tie:'Empate no duelo'};
const labels = {solo:'Contra o computador',local:'2 jogadores',online:'Online'};
const hostRoomKey = 'prisma_blackjack_host_room';
const roomReturn = window.prismaRoomReturn('blackjack');
const readHostRoom = () => { try { return JSON.parse(sessionStorage.getItem(hostRoomKey) || 'null'); } catch { return null; } };
const saveHostRoom = value => { try { sessionStorage.setItem(hostRoomKey,JSON.stringify(value)); } catch {} };
const clearHostRoom = () => { try { sessionStorage.removeItem(hostRoomKey); } catch {} };
const screens = ['menu','setup','lobby','game'];
let mode, match, state, table, seat, code, awaiting = false, connectionLost = false;
let offlineMode = 'solo', joining = false;
let savedOnline = null;
let historySeries = crypto.randomUUID();
let wins = [0,0], counted = -1;
let reveal = null, revealTimer, bannerTimer;
const DEALER_CARD_MS = 900, DEALER_RESULT_MS = 1600;
const shown = new Map(); // cartas que já estão na mesa, para animar só as novas
const privacy = window.PrismaPrivacy.create({
  onLock() {
    $('hands').replaceChildren();
    $('banner').hidden = true;
    $('hit').disabled = $('stand').disabled = true;
  },
  onReveal() { render(); },
  onExit() { goMenu(); },
});
function localPrivacy() {
  if (mode !== 'local' || !state || state.done) { privacy.release(); return true; }
  return privacy.protect({key:'hand:'+state.turn,player:state.players[state.turn].name,action:'ver minha mão',focus:'#hit'});
}

function show(screen) {
  if (screen !== 'game') privacy.release();
  screens.forEach(id => $(id).classList.toggle('hide', id !== screen));
  window.PrismaEmoji?.refresh();
}
window.PrismaEmoji?.init({
  isVisible: () => !$('game').classList.contains('hide'),
  isOnline: () => mode === 'online' && !!table?.open,
  send: m => table?.send(m),
  getMyName: () => state?.names?.[seat] || 'Você',
  getPeerName: () => state?.names?.[1 - seat] || 'Adversário',
});

function el(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function cardView(card, motion) {
  const item = el('li','playing-card');
  if (motion) {
    item.classList.add(motion.type);
    item.style.animationDelay = `${motion.delay}ms`;
  }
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

function handView(name, cards, active, result, color = '', motions = [], resultLabels = outcomes) {
  const hand = el('section',['hand',color,active ? 'active' : ''].join(' ').trim());
  const heading = el('div','hand-heading');
  const visible = cards.filter(card => card !== null);
  const total = handValue(visible);
  const points = !visible.length ? 'Total oculto' : cards.includes(null) ? `${total} à vista`
    : total > 21 ? `${total} · Estourou` : String(total);
  heading.append(el('h3','',name),el('span','total',points));
  const list = el('ul','playing-cards');
  list.append(...cards.map((card,i) => cardView(card,motions[i])));
  if (total > 21) hand.classList.add('bust');
  if (result) hand.classList.add(result);
  hand.append(heading,list);
  if (result) hand.append(el('p','hand-result',resultLabels[result]));
  return hand;
}

// Decide quais cartas entram voando ou virando e toca o som de cada uma.
function motionsFor(key, cards, queue) {
  return cards.map((card,i) => {
    const id = `${key}-${i}`;
    const before = shown.get(id);
    if (shown.has(id) && before === card) return null;
    const type = before === null ? 'flip' : 'deal';
    const delay = queue.count++ * 140;
    shown.set(id,card);
    play(type === 'flip' ? 'flip' : 'deal',delay / 1000);
    return {type,delay};
  });
}

function stopEffects() {
  clearTimeout(revealTimer);
  clearTimeout(bannerTimer);
  reveal = null;
  $('banner').hidden = true;
  stopConfetti();
}

function banner(text, tone) {
  const node = $('banner');
  node.hidden = true;
  node.className = tone;
  node.textContent = text;
  void node.offsetWidth; // reinicia a animação
  node.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { node.hidden = true; },1500);
}

// Fim da rodada: placar, faixa, som e confete.
function celebrate() {
  const {players,duelWinner} = state;
  const winner = mode === 'solo' ? (players[0].result === 'win' ? 0 : null) : duelWinner;
  const tone = mode === 'solo' ? players[0].result
    : duelWinner === null ? 'tie' : mode === 'local' || duelWinner === seat ? 'win' : 'loss';
  const text = tone === 'tie' ? 'Empate'
    : mode === 'local' ? `${players[duelWinner].name} venceu!`
    : tone === 'win' ? 'Você venceu!' : 'Você perdeu';
  banner(text,tone);
  play(tone);
  if (tone === 'win') {
    confetti(90);
    buzz([25,40,25]);
  } else if (tone === 'loss') buzz(120);
  if (winner !== null) $(`v${winner+1}`).classList.add('bump');
  else if (mode === 'solo' && tone === 'loss') $('v2').classList.add('bump');
}

function settle() {
  clearTimeout(revealTimer);
  reveal = null;
  countRound(state);
  render();
}

// O dealer vira e compra uma carta por vez. É só a exibição: o resultado já está decidido.
function revealNext(delay) {
  revealTimer = setTimeout(() => {
    if (reveal < state.dealer.length) {
      reveal++;
      render();
      revealNext(reveal < state.dealer.length ? DEALER_CARD_MS : DEALER_RESULT_MS);
    } else {
      settle();
      celebrate();
    }
  },delay);
}

// Placar da série: solo pontua contra o dealer; modos de dois jogadores pontuam o duelo.
function countRound(snapshot) {
  if (!snapshot.done || snapshot.version === counted) return;
  counted = snapshot.version;
  const result = snapshot.players[0].result;
  const winner = mode === 'solo' ? {win:0,loss:1,tie:null}[result] : snapshot.duelWinner;
  if (winner !== null) wins[winner]++;
}

function renderScore() {
  const names = state.players.map(player => player.name);
  if (mode === 'solo') names.push('Dealer');
  const playing = !state.done && !connectionLost && !awaiting && !cloud?.pause?.active;
  for (const id of ['v1','v2']) $(id).classList.remove('bump');
  names.forEach((name,i) => {
    $(`l${i+1}`).textContent = ['● ','◆ '][i]+(mode === 'online' && i === seat ? `${name} (você)` : name);
    $(`v${i+1}`).textContent = wins[i];
    $(`s${i+1}`).classList.toggle('on',playing && state.turn === i);
  });
}

function render() {
  if (!localPrivacy()) return;
  $('mode-label').textContent = labels[mode];
  const paused = mode === 'online' && cloud?.pause?.active;
  const revealing = reveal !== null && !connectionLost;
  const queue = {count:0};
  const dealer = !revealing ? state.dealer
    : state.dealer.slice(0,reveal);
  const hands = state.players.map(({name,cards:dealt,result},i) =>
{
    // Even after confirmation, the other local player's cards and total stay absent from the DOM.
    const cards = mode === 'local' && !state.done && i !== state.turn ? dealt.map(() => null) : dealt;
    const motions = motionsFor(`p${i}`,cards,queue);
    const view = handView(i === seat && mode === 'online' ? `${name} (você)` : name,cards,!connectionLost && !paused && !awaiting && !state.done && state.turn === i,
      revealing ? null : result,`p${i+1}`,motions,mode === 'online' ? duelOutcomes : outcomes);
    if (cards.every(Boolean) && handValue(cards) > 21 && motions.at(-1)) {
      view.classList.add('shake');
      play('bust',.18);
      buzz([60,40,60]);
    }
    return view;
  });
  renderScore();
  const dealerView = state.againstDealer
    ? handView('Dealer',dealer,revealing,null,'',motionsFor('d',dealer,queue)) : null;
  $('hands').replaceChildren(...(dealerView ? [dealerView,...hands] : hands));
  let message;
  if (paused) message = 'Partida pausada. Aguarde todos voltarem para jogar.';
  else if (connectionLost) message = connectionStatusText('Reconectando…',{confirmed:true});
  else if (revealing) message = reveal < state.dealer.length ? 'Vez do computador: acompanhando as cartas…' : `Computador: ${handValue(dealer)} pontos. Conferindo o resultado…`;
  else if (state.done && mode === 'solo') {
    message = {win:'Você ganhou!',loss:'O dealer ganhou.',tie:'Empate.'}[state.players[0].result];
  } else if (state.done) {
    message = state.duelWinner === null ? 'O duelo terminou empatado.' : `${state.players[state.duelWinner].name} venceu o duelo!`;
  } else if (awaiting) message = 'Atualizando a mesa…';
  else if (mode === 'solo' || (mode === 'online' && state.turn === seat)) message = 'Sua vez. Peça uma carta ou pare.';
  else message = `Vez de ${state.players[state.turn].name}.`;
  $('table-status').textContent = message;
  for (const id of ['hit','stand']) $(id).setAttribute('aria-describedby','table-status');
  if (state.done || connectionLost) resetExit();
  $('play-actions').hidden = state.done || connectionLost;
  const canPlay = !state.done && !revealing && !connectionLost && !paused && !awaiting && (mode !== 'online' || state.turn === seat);
  $('hit').disabled = $('stand').disabled = !canPlay;
  $('end-bar').hidden = (!state.done || revealing) && !connectionLost;
  $('again').hidden = !state.done || connectionLost;
  $('again').disabled = awaiting;
  window.PrismaMatch?.update({mode:mode === 'solo' ? 'ai' : mode,outcome:mode === 'solo' ? ({win:'win',loss:'loss',tie:'draw'}[state.players[0].result]) : state.duelWinner === null ? 'draw' : mode === 'local' ? 'local' : state.duelWinner === seat ? 'win' : 'loss',historyId:(mode === 'online' ? savedOnline?.code : historySeries)+':'+state.version,party:mode === 'online' ? {host:seat === 0,connected:Boolean(table?.open) && !connectionLost,round:code+':'+state.version,name:state.players[seat].name,send:packet=>table?.send(packet) ?? false} : null,
    rematchPlayers:mode==='online'?rematchPlayers:null,immediateResult:true,message:'table-status',end:'end-bar',again:'again',key:String(state.version),over:state.done && !revealing,
    lost:connectionLost,turnLabel:state.done || connectionLost || paused || awaiting ? '' : '▶ '+(state.players[state.turn]?.name || 'Dealer'),
    result:message,score:'Série: '+wins[0]+' × '+wins[1],online:mode === 'online' && !connectionLost,host:seat === 0,
    send:packet=>{if(connectionLost || !table)return false;table.send(packet);return true;},restart:()=>action('again')});
}

function showState(snapshot) {
  if (mode === 'online' && seat === 1 && state && snapshot.version < state.version) return;
  const entering = !state;
  const changed = entering || snapshot.version !== state.version;
  const newRound = changed && (entering || state.done);
  const ended = changed && snapshot.done && (newRound || !state.done);
  const myTurnNow = changed && !snapshot.done && mode !== 'solo' && state?.turn !== snapshot.turn &&
    (mode === 'local' || snapshot.turn === seat);
  if (changed && reveal !== null) settle(); // chegou uma jogada nova durante a revelação
  if (newRound) {
    window.PrismaMatch?.reset(!entering || mode !== 'online');
    shown.clear();
    stopEffects();
  }
  state = snapshot;
  awaiting = false;
  localPrivacy(); // apply the opaque handoff before exposing or rendering the next player's hand
  if (ended) {
    if (!snapshot.againstDealer) countRound(state);
    else reveal = Math.min(1,snapshot.dealer.length);
  }
  show('game');
  render();
  if (ended) {
    if (!state.againstDealer) celebrate();
    else revealNext(reveal < state.dealer.length ? DEALER_CARD_MS : DEALER_RESULT_MS);
  } else if (myTurnNow) play('turn',newRound ? .6 : .2);
  if (entering) $('table-title').focus();
}

function viewFor(snapshot, playerSeat) {
  if (snapshot.done) return snapshot;
  return {...snapshot,players:snapshot.players.map((player,index) => index === playerSeat
    ? player : {...player,cards:player.cards.map(() => null)})};
}

function pushState() {
  const snapshot = match.state();
  if (mode === 'online') {
    showState(viewFor(snapshot,0));
    savedOnline.checkpoint = match.checkpoint();
    savedOnline.wins = wins.slice();
    savedOnline.counted = counted;
    saveHostRoom(savedOnline);
    table?.send({type:'state',snapshot:viewFor(snapshot,1),wins});
  } else showState(snapshot);
}

function action(actionName) {
  if (privacy.locked) return;
  if (awaiting || connectionLost) return;
  if (reveal !== null) return;
  if (actionName === 'stand') play('stand');
  const move = {action:actionName,version:state.version};
  if(mode==='online'&&cloud){awaiting=cloud.send(actionName==='again'?{type:'rematch'}:{type:'move',move});render();return;}
  if (mode === 'online' && seat === 1) {
    awaiting = true;
    table?.send({type:'move',move});
    render();
  } else if (match.act(mode === 'local' ? state.turn : 0,move)) {
    pushState();
  }
}

function closeTable() {
  cloud?.close();cloud=null;
  privacy.release();
  table?.close();
  table = match = state = null;
  awaiting = connectionLost = false;
  wins = [0,0];
  counted = -1;
  shown.clear();
  stopEffects();
  resetExit();
}

function showConnectionLost() {
  connectionLost = true;
  awaiting = false;
  stopEffects();
  countRound(state);
  render();
}

function resetExit() {
  $('exit-game').textContent = '← Sair';
  $('exit-game').classList.remove('confirming');
}

function offline(selected, names) {
  closeTable();
  mode = selected;
  seat = 0;
  historySeries=crypto.randomUUID();
  match = createMatch(names);
  pushState();
}

function configureOffline(selected) {
  offlineMode = selected;
  $('setup-title').textContent = selected === 'local' ? '2 jogadores' : 'Contra o computador';
  $('second-player').hidden = selected !== 'local';
  $('offline-help').textContent = selected === 'local' ? 'As duas mãos enfrentam o dealer e são comparadas entre si.' : 'Sua mão contra a do dealer.';
  $('first-label').textContent = selected === 'local' ? 'Jogador 1' : 'Seu nome';
  show('setup');
}

function setRoomStatus(message, state = 'pending') {
  const badge = $('room-badge');
  if (badge.textContent !== message) badge.textContent = message;
  badge.dataset.state = state;
  for (const id of ['copy-code', 'share-link', 'copy-link']) $(id).disabled = state !== 'ready';
}

function setWaiting(waiting) {
  $('lobby').classList.toggle('waiting',waiting);
  $('lobby').classList.toggle('prisma-lobby',waiting);
  $('lobby-title').classList.toggle('prisma-lobby-title',waiting);
  $('waiting-room').hidden = $('room-badge').hidden = !waiting;
  $('online-form').hidden = waiting;
  $('lobby-title').textContent = waiting ? 'Aguardando amigo' : joining ? 'Entrar na sala' : 'Partida online';
  $('lobby-back').textContent = waiting ? '← Sair da sala' : '← Voltar';
}

function resetLobby(join = false, fromInvite = '') {
  closeTable();
  joining = join;
  setWaiting(false);
  setRoomStatus('Criando sala…');
  $('copy-fallback').hidden = true;
  $('network-status').textContent = '';
  $('code-field').hidden = !join || Boolean(fromInvite);
  $('join-badge').hidden = !fromInvite;
  $('join-badge').textContent = fromInvite;
  $('join-code').value = fromInvite;
  $('room-action').textContent = join ? 'Entrar na sala' : 'Criar sala';
  $('room-action').disabled = false;
  show('lobby');
}

function connect(asHost, restore = null) {
  if(SUPABASE_CONFIG.blackjackEnabled)return connectPersistent(asHost,restore);
  const target = asHost ? '' : roomCode(restore?.code || $('join-code').value.trim().toLowerCase());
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
  const guestKey = asHost ? null : restore?.guestKey || crypto.randomUUID();
  savedOnline = restore || {code:target,name,guestKey,guest:!asHost};
  if (asHost && restore) code = restore.code;
  let connectingKey;
  if (!asHost) saveHostRoom(savedOnline);
  if (asHost && restore?.checkpoint) {
    const players = restore.checkpoint.round.players.map(player => player.name);
    match = createMatch(players,undefined,{againstDealer:false,saved:restore.checkpoint});
    wins = restore.wins.slice();
    counted = restore.counted;
  }
  $('room-action').disabled = true;
  function failure(text) {
    if (asHost && restore?.code && !state) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Reabrir a mesma sala';
      retry.onclick = () => connect(true,restore);
      setWaiting(true);
      setRoomStatus('Sala indisponível', 'error');
      $('room-code').textContent = restore.code;
      $('lobby-info').textContent = name;
      status(text);
      $('network-status').append(' ',retry);
      return;
    }
    setWaiting(false);
    $('room-action').disabled = false;
    status(text);
  }
  table = connectTable({
    Peer:window.Peer, code:target, roomId:asHost ? restore?.code : '', guestKey, onStatus:status,
    acceptGuest(key) {
      if (typeof key !== 'string' || !/^[a-f0-9-]{36}$/.test(key)) return false;
      if (savedOnline.guestKey && savedOnline.guestKey !== key) return false;
      connectingKey = key;
      return true;
    },
    onRoom(id) {
      code = id;
      $('room-code').textContent = id;
      $('lobby-info').textContent = name;
      savedOnline.code = id;
      saveHostRoom(savedOnline);
      setWaiting(true);
      setRoomStatus('Sala pronta', 'ready');
    },
    onOpen() {
      status('Conectado. Preparando a mesa…');
      if (!asHost) table.send({type:'hello',name});
      else if (match) {
        connectionLost = false;
        pushState();
      }
    },
    onMessage(message) {
      if (window.PrismaEmoji?.handleMessage(message)) return;
      if (window.PrismaParty?.receive(message)) return;
      if (window.PrismaMatch?.receive(message)) return;
      if (asHost && message.type === 'hello' && !match) {
        savedOnline.guestKey = connectingKey;
        roomReturn.clear();
        const guestName = typeof message.name === 'string' ? message.name.trim().slice(0,20) : '';
        match = createMatch([name,guestName || 'Convidado'],undefined,{againstDealer:false});
        pushState();
      } else if (asHost && message.type === 'move' && match && message.move && !connectionLost) {
        match.act(1,message.move);
        pushState();
      } else if (!asHost && message.type === 'state' && validSnapshot(message.snapshot)) {
        connectionLost = false;
        showState(message.snapshot);
        if (Array.isArray(message.wins) && message.wins.length === 2 &&
            message.wins.every(value => Number.isSafeInteger(value) && value >= 0)) {
          wins = message.wins.slice();
          renderScore();
        }
      }
    },
    onFailure:failure,
    onDisconnect() {
      if (!state) {
        failure('A conexão foi encerrada antes de começar. Tente novamente.');
        return;
      }
      showConnectionLost();
    },
  });
}

function connectPersistent(asHost,restore=null){
  let roomConfirmed=false;
  const target=asHost?'':roomCode(restore?.code||$('join-code').value.trim().toLowerCase()),status=text=>{$('network-status').textContent=text;};
  if(!asHost&&!target){status('Confira o código da sala.');return;}
  closeTable();cloudPeer=true;mode='online';seat=asHost?0:1;
  const name=$('player-name').value.trim()||restore?.name||(asHost?'Anfitrião':'Convidado');
  const saved=(restore?.code||target)?readCloudSession('blackjack',restore?.code||target):null;
  savedOnline={code:restore?.code||target,name,guest:!asHost};
  $('room-action').disabled=true;
  if (asHost) {
    setRoomStatus(connectionStatusText(restore ? 'Recuperando sala…' : 'Criando sala…',{confirmed:roomConfirmed}));
    $('room-code').textContent = restore?.code || '…';
    $('lobby-info').textContent = name;
    setWaiting(true);
    status('');
  } else status('Conectando à sala…');
  cloud=connectCloudTable({prefix:'blackjack',endpoint:'blackjack',name,saved,create:asHost&&!saved,roomCode:asHost?(restore?.code||''):target,
    onRoom(id){code=id;savedOnline.code=id;$('room-code').textContent=id;$('lobby-info').textContent=name;history.replaceState(history.state,'','#'+id);},
    onStatus(message){status(connectionStatusText(message,{confirmed:roomConfirmed}));},onRecovered(){status('');},
    onError(text){if(asHost && !state)setRoomStatus('Sala indisponível', 'error');status(text);awaiting=false;$('room-action').disabled=false;if(state)render();},
    onConnection(ok){if(asHost&&!state)setRoomStatus(ok?'Sala pronta':connectionStatusText('Reconectando…',{confirmed:roomConfirmed}),ok?'ready':'pending');connectionLost=!ok||!cloudPeer;window.PrismaParty?.connection(ok?'connected':'reconnecting');if(state)render();},
    onState(v){rematchPlayers=(v.players||[]).map((player,index)=>({...player,self:index===v.seat,accepted:(v.ready||[]).includes(player.id)}));if(v.removed){goMenu();return;}roomConfirmed=true;seat=v.seat;savedOnline.guest=seat!==0;cloudPeer=!v.players[1-seat]||(!v.players[1-seat].left&&v.players[1-seat].online);connectionLost=!cloudPeer;
      if(!v.snapshot)return;showState(v.snapshot);wins=v.wins.slice();renderScore();$('room-action').disabled=false;},
    onMessage(packet){if(window.PrismaEmoji?.handleMessage(packet))return;if(window.PrismaParty?.receive(packet))return;window.PrismaMatch?.receive(packet);}
  });
  table={get open(){return Boolean(cloud?.connected)&&cloudPeer;},send:packet=>cloud?.send({type:'message',message:packet}),close:()=>cloud?.close()};
}

function validSnapshot(snapshot) {
  const validCard = card => /^(A|[2-9]|10|[JQK])[SHDC]$/.test(card) && typeof card === 'string';
  return Number.isSafeInteger(snapshot?.version) && snapshot.version >= 0 &&
    snapshot.againstDealer === false &&
    typeof snapshot.done === 'boolean' &&
    (snapshot.done ? snapshot.turn === -1 : [0,1].includes(snapshot.turn)) &&
    [null,0,1].includes(snapshot.duelWinner) &&
    Array.isArray(snapshot.players) && snapshot.players.length === 2 &&
    snapshot.players.every((player,index) => typeof player?.name === 'string' && player.name.length <= 20 &&
      Array.isArray(player.cards) && player.cards.length >= 2 && player.cards.length <= 22 &&
      player.cards.every(index === 0 && !snapshot.done ? card => card === null : validCard) &&
      [null,'win','loss','tie'].includes(player.result)) &&
    Array.isArray(snapshot.dealer) && snapshot.dealer.length === 0;
}

async function copy(text, label, done, original) {
  if(window.PrismaCopy)return window.PrismaCopy(text,{success:done});
  try {
    await navigator.clipboard.writeText(text);
    label.textContent = done;
    setTimeout(() => { label.textContent = original; },2000);
  } catch {
    const field = $('copy-fallback');
    field.value = text;
    field.hidden = false;
    field.focus();
    field.select();
    $('network-status').textContent = 'Copie o texto selecionado.';
  }
}

const inviteLink = () => `${location.origin}${location.pathname}#${code}`;
$('solo').onclick = () => configureOffline('solo');
$('local').onclick = () => configureOffline('local');
$('offline-form').onsubmit = event => {
  event.preventDefault();
  const first = $('first-name').value.trim();
  offline(offlineMode,offlineMode === 'local'
    ? [first || 'Jogador 1', $('second-name').value.trim() || 'Jogador 2']
    : [first || 'Você']);
};
$('online').onclick = () => resetLobby();
$('show-join').onclick = () => resetLobby(true);
$('online-form').onsubmit = event => { event.preventDefault(); connect(!joining); };
$('hit').onclick = () => action('hit');
$('stand').onclick = () => action('stand');
$('again').onclick = () => action('again');
$('copy-code').onclick = () => {
  if (!code || $('copy-code').disabled) return;
  return copy(code, $('room-label'), 'Copiado!', 'Copiar código da sala');
};
const copyInviteLink = url => copy(url, $('copy-link'), 'Link copiado!', 'Copiar link');
$('copy-link').onclick = () => {
  if (!code || $('copy-link').disabled) return;
  roomReturn.save(savedOnline);
  return copyInviteLink(inviteLink());
};
$('share-link').onclick = () => {
  if (!code || $('share-link').disabled) return;
  roomReturn.save(savedOnline);
  const url = inviteLink();
  return window.PrismaInvite?.share({url, title: 'Blackjack (21)', text: 'Vamos jogar 21 no Prisma?', copy: copyInviteLink}) ?? copyInviteLink(url);
};
function goMenu() {
  cloud?.leave();cloud=null;
  window.PrismaParty?.leave();
  closeTable();
  clearHostRoom();
  roomReturn.clear();
  history.replaceState(history.state,'',location.pathname+location.search);
  show('menu');
  $('online').focus();
}
document.querySelectorAll('.back-menu').forEach(button => button.onclick = goMenu);
$('exit-game').onclick = () => {
  const button = $('exit-game');
  // O modal compartilhado repassa o clique já confirmado.
  if (button.dataset.confirm === '1') delete button.dataset.confirm;
  goMenu();
};
$('sound').textContent = soundOn() ? '🔊' : '🔇';
$('sound').onclick = () => {
  $('sound').textContent = toggleSound() ? '🔊' : '🔇';
  play('click');
};
function toggleTheme() {
  const root = document.documentElement;
  const current = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  root.dataset.theme = current === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('prisma_theme',root.dataset.theme); } catch {}
  syncTheme();
}
document.querySelectorAll('.theme-toggle').forEach(button => button.onclick = toggleTheme);
const preferredTheme = matchMedia('(prefers-color-scheme: dark)');
function syncTheme() {
  const dark = (document.documentElement.dataset.theme || (preferredTheme.matches ? 'dark' : 'light')) === 'dark';
  $('meta-theme').content = dark ? '#181817' : '#faf8f3';
}
preferredTheme.addEventListener('change',syncTheme);
syncTheme();
const partyOpening=window.PrismaParty?.bootstrap("blackjack",t=>{document.documentElement.classList.remove('invite-link');resetLobby(!t.host,t.host?'':t.code);$('player-name').value=t.name;connect(t.host,{code:t.code,name:t.name,guest:!t.host,guestKey:t.host?null:crypto.randomUUID()});});
if(!partyOpening){
const invited = roomCode(location.hash.slice(1).toLowerCase());
const fromTab = readHostRoom();
const saved = (SUPABASE_CONFIG.blackjackEnabled?readCloudSession('blackjack',invited):null) || (fromTab && (!invited || invited === fromTab.code) ? fromTab : roomReturn.read(invited));
if (roomCode(saved?.code) && typeof saved?.name === 'string' && (!invited || invited === saved.code)) {
  resetLobby(Boolean(saved.guest), saved.guest ? saved.code : '');
  $('player-name').value = saved.name;
  connect(!saved.guest,saved);
} else if (invited) resetLobby(true,invited);
document.documentElement.classList.remove('invite-link');

}

window.PrismaNavigation?.register({screens:['menu','setup','lobby','game'],menu:'menu',fallback:'setup',snapshot:id=>id==='lobby'?({join:joining,code:$('join-code').value,waiting:!$('waiting-room').hidden}):{},dispose:()=>{cloud?.leave();window.PrismaMatch?.reset();window.PrismaParty?.leave();closeTable();clearHostRoom();roomReturn.clear();},restore:route=>{if(route.id==='lobby')resetLobby(Boolean(route.join),route.code||'');else show(route.id);}});
