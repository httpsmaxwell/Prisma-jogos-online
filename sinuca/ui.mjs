import {ballGroup, createGame, groupName, placeCue, shoot, teamFor} from './game.mjs';
import {computerPlace, computerShot} from './computer.mjs';
import {HEIGHT, WIDTH, canPlace, freePosition, simulate} from './physics.mjs';
import {ballColor, createTable} from './table.mjs';
import {mountOnline} from './online.mjs';

const $ = id => document.getElementById(id);
const main = document.querySelector('main');
const canvas = $('felt');
const table = createTable(canvas);
const angle = $('angle'), power = $('power'), action = $('shoot');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const portraitPhone = matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 700px)');
const screens = ['menu','local','computer','create','join','lobby','game'];
const fouls = {
  scratch:'A branca caiu.', contact:'Primeiro contato inválido.',
  cushion:'Nenhuma bola tocou a tabela depois do contato.', eight:'Bola 8 encaçapada antes da hora ou com falta.',
};
let screen = 'menu', localMode = 'local', game, room, placement, confirmAction;
let animation, botTimer, scoreKey = '', pocketedKey = '';
const radians = () => Number(angle.value) * Math.PI / 180;
const force = () => Number(power.value) / 100;
const isBot = () => !room && localMode === 'computer' && game.turn !== 0;
const finished = () => game.phase === 'finished' || room?.outcome === 'abandoned';
const localTurn = () => room ? room.seat === game.turn : !isBot();
const available = () => !portraitPhone.matches && !animation && !finished() && localTurn()
  && (!room || room.connected && !room.pending && !room.leaving && room.everyoneOnline && !room.pause?.active);

function show(next) {
  if (screen === next) return;
  screen = next;
  main.dataset.screen = next;
  for (const id of screens) $(id).hidden = id !== next;
  if (next !== 'game') {
    stopMotion();
    clearTimeout(botTimer);
    botTimer = undefined;
    game = room = placement = null;
  }
  const title = $(next === 'menu' ? 'create-menu' : next + '-title');
  title?.focus({preventScroll:true});
}

function notice(value) {
  $('notice').textContent = value;
  $('notice').hidden = !value;
}

function confirm(title,callback) {
  $('confirm-title').textContent = title;
  confirmAction = callback;
  $('confirm').returnValue = '';
  $('confirm').showModal();
}

function nameOf(index) {
  if (room?.players[index]) return room.players[index].name;
  if (localMode === 'computer') return index === 0 ? 'Você' : game.count === 2 ? 'Computador' : 'Computador ' + index;
  return 'Jogador ' + (index + 1);
}

function paint(frame) {
  if (screen !== 'game' || !game) return;
  const interact = available();
  table.paint(game,{angle:radians(),power:force(),frame,
    placement:interact && game.phase === 'place' ? placement : null,
    aim:interact && game.phase === 'aim'});
}

function renderScore() {
  const rows = Array.from({length:game.count},(_,seat)=>{
    const side = teamFor(seat,game.count);
    const group = game.groups[side];
    const remaining = game.balls.filter(ball=>!ball.down && ballGroup(ball.id,game.count) === group).length;
    const label = group === null ? 'Mesa aberta' : remaining ? groupName(game.count,group) + ' · ' + remaining : 'Na bola 8';
    const pair = game.count === 4 ? 'Dupla ' + (side + 1) + ' · ' : '';
    const name = nameOf(seat) + (room?.seat === seat ? ' (você)' : '');
    return {name,label:pair + label,current:seat === game.turn && !finished()};
  });
  const key = JSON.stringify(rows);
  if (key === scoreKey) return;
  scoreKey = key;
  $('players').replaceChildren(...rows.map(({name,label,current})=>{
    const li = document.createElement('li'), text = document.createElement('strong'), group = document.createElement('span');
    text.textContent = name;
    group.textContent = label;
    if (current) li.setAttribute('aria-current','true');
    li.append(text,group);
    return li;
  }));
}

function renderPocketed() {
  const remaining = animation?.frame ?? game.balls;
  const balls = remaining.filter(ball => ball.down && ball.id !== 0);
  const key = game.count + ':' + balls.map(ball => ball.id).join(',');
  if (key === pocketedKey) return;
  pocketedKey = key;
  $('pocketed').replaceChildren(...balls.map(ball => {
    const item = document.createElement('li');
    const label = document.createElement('span');
    item.style.setProperty('--ball',ballColor(ball.id,game.count));
    label.textContent = ball.id;
    item.append(label);
    return item;
  }));
}

function roundFeedback() {
  const shot = game.lastShot;
  if (!shot) return 'Mire e ajuste a força.';
  if (shot.foul) return 'Falta. ' + fouls[shot.foul];
  if (shot.sunk.length) return 'Bolas encaçapadas: ' + shot.sunk.join(', ') + '.';
  return 'A mesa está parada.';
}

function render() {
  if (!game || screen !== 'game') return;
  renderScore();
  renderPocketed();
  const result = finished();
  const winner = game.count === 4 ? 'A dupla ' + (game.winner + 1)
    : game.winner === null ? '' : nameOf(game.winner) === 'Você' ? 'Você' : nameOf(game.winner);
  const title = room?.outcome === 'abandoned' ? 'Partida encerrada'
    : result ? winner + ' venceu!' : animation ? 'Tacada de ' + nameOf(game.lastShot.seat)
    : localTurn() && (room || localMode === 'computer') ? 'Sua vez' : 'Vez de ' + nameOf(game.turn);
  const feedback = room?.leaving ? 'Confirmando sua saída…'
    : room && !room.connected ? 'Reconectando… Sua sala continua salva.'
    : room?.pending ? 'Confirmando a ação…'
    : room?.outcome === 'abandoned' ? 'Uma pessoa saiu da partida.'
    : animation ? 'As bolas estão em movimento…'
    : result ? roundFeedback()
    : room && (room.pause?.active || !room.everyoneOnline) ? 'Aguarde a reconexão dos jogadores.'
    : isBot() ? 'Computador preparando a jogada…'
    : localTurn() && game.phase === 'place' ? roundFeedback() + ' Posicione e confirme a branca.'
    : localTurn() ? roundFeedback() : 'Aguarde sua vez.';
  $('turn-title').textContent = title;
  $('feedback').textContent = feedback;
  const aiming = available() && game.phase === 'aim';
  angle.disabled = power.disabled = !aiming;
  action.disabled = !available();
  action.textContent = game.phase === 'place' ? 'Confirmar posição' : 'Tacada';
  $('restart').hidden = Boolean(room);
  $('leave-game').hidden = !room;
  $('leave-game').disabled = Boolean(room?.leaving);
  const participants = room?.players.filter(player=>!player.left) ?? [];
  const missing = participants.filter(player=>!room.ready.includes(player.id));
  const accepted = room?.ready.includes(room.players[room.seat]?.id);
  $('rematch').hidden = !room || room.phase !== 'result' || participants.length < 2 || Boolean(animation);
  $('rematch').disabled = Boolean(room && (!room.connected || room.pending || room.leaving || !room.everyoneOnline || accepted && missing.length));
  $('rematch').textContent = !missing.length ? 'Começar revanche' : accepted ? 'Aguardando os demais' : 'Jogar novamente';
  paint(animation?.frame);
  scheduleBot();
}

function preparePlacement() {
  placement = game.phase === 'place' ? freePosition(game.balls,WIDTH / 4,HEIGHT / 2) : null;
}

function stopMotion() {
  if (animation) cancelAnimationFrame(animation.request);
  animation = undefined;
}

function present(next, animate) {
  game = next;
  preparePlacement();
  if (animate && next.lastShot && !motion.matches && !portraitPhone.matches && !document.hidden) {
    stopMotion();
    const {from,angle:direction,power:strength} = next.lastShot;
    const {frames} = simulate(from,direction,strength,true);
    const duration = Math.min(2900,Math.max(380,frames.length * 16));
    const effect = animation = {frame:frames[0]};
    const start = performance.now();
    function frame(now) {
      if (animation !== effect) return;
      const progress = (now - start) / duration;
      if (progress >= 1) {
        stopMotion();
        render();
        return;
      }
      effect.frame = frames[Math.floor(progress * (frames.length - 1))];
      paint(effect.frame);
      renderPocketed();
      effect.request = requestAnimationFrame(frame);
    }
    effect.request = requestAnimationFrame(frame);
  }
  render();
}

function start(count,mode) {
  room = null;
  localMode = mode;
  angle.value = '0';
  power.value = '80';
  $('power-value').value = '80%';
  show('game');
  present(createGame(count),false);
}

function scheduleBot() {
  if (botTimer !== undefined || !isBot() || animation || finished() || portraitPhone.matches || document.hidden || document.querySelector('dialog[open]')) return;
  botTimer = setTimeout(()=>{
    botTimer = undefined;
    if (portraitPhone.matches || document.hidden || document.querySelector('dialog[open]')) return;
    if (game.phase === 'place') {
      const spot = computerPlace(game);
      present(placeCue(game,spot.x,spot.y),false);
    } else {
      const shot = computerShot(game);
      present(shoot(game,shot.angle,shot.power),true);
    }
  },game.phase === 'place' ? 350 : 480);
}

function selectPoint(x,y) {
  if (!game || !available()) return;
  if (game.phase === 'place') {
    if (canPlace(game.balls,x,y)) {
      placement = {x,y};
      $('feedback').textContent = 'Posição pronta. Confirme para mirar.';
    } else {
      $('feedback').textContent = 'Escolha um espaço livre no feltro.';
    }
  } else {
    const cue = game.balls[0];
    if (Math.hypot(x - cue.x,y - cue.y) > 4) angle.value = String(Math.round(Math.atan2(y - cue.y,x - cue.x) * 180 / Math.PI));
  }
  paint();
}

canvas.addEventListener('pointerdown',event=>{
  if (event.button !== 0 || !available()) return;
  canvas.setPointerCapture(event.pointerId);
  const point = table.position(event);
  selectPoint(point.x,point.y);
});
canvas.addEventListener('pointermove',event=>{
  if (!canvas.hasPointerCapture(event.pointerId)) return;
  const point = table.position(event);
  selectPoint(point.x,point.y);
});
canvas.addEventListener('keydown',event=>{
  if (!available() || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  if (game.phase === 'place') {
    const dx = event.key === 'ArrowRight' ? 12 : event.key === 'ArrowLeft' ? -12 : 0;
    const dy = event.key === 'ArrowDown' ? 12 : event.key === 'ArrowUp' ? -12 : 0;
    selectPoint(placement.x + dx,placement.y + dy);
  } else {
    const move = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    angle.value = String((Number(angle.value) + move * (event.shiftKey ? 8 : 1) + 540) % 360 - 180);
    paint();
  }
});
angle.addEventListener('input',()=>paint());
power.addEventListener('input',()=>{
  $('power-value').value = power.value + '%';
  paint();
});
action.onclick = () => {
  if (!available()) return;
  const placing = game.phase === 'place';
  if (room) {
    online.send(placing ? 'place' : 'shoot',placing ? placement : {angle:radians(),power:force()});
    return;
  }
  const next = placing ? placeCue(game,placement.x,placement.y) : shoot(game,radians(),force());
  if (next) present(next,!placing);
};

for (const id of ['local','computer']) {
  $(id + '-menu').onclick = () => show(id);
  $(id + '-form').onsubmit = event => {event.preventDefault();start(Number($(id + '-seats').value),id);};
}
for (const button of document.querySelectorAll('[data-rules]')) button.onclick = () => $('rules').showModal();
for (const dialog of [$('rules'),$('confirm')]) dialog.addEventListener('close',()=>{
  if (dialog.id === 'confirm' && dialog.returnValue === 'confirm') confirmAction?.();
  if (screen === 'game') scheduleBot();
});
$('restart').onclick = () => {
  if (finished()) show(localMode);
  else confirm('Começar outra partida?',()=>show(localMode));
};

function respectMotion() {
  if (screen !== 'game') return;
  if ((motion.matches || portraitPhone.matches || document.hidden) && animation) stopMotion();
  render();
}
motion.addEventListener('change',respectMotion);
portraitPhone.addEventListener('change',respectMotion);
document.addEventListener('visibilitychange',respectMotion);
new ResizeObserver(()=>paint(animation?.frame)).observe(canvas);

const online = mountOnline({show,confirm,notice,onMatch(state) {
  const previous = game, same = room?.matchId === state.matchId;
  room = state;
  if (!same || state.pause?.active || state.outcome === 'abandoned') stopMotion();
  show('game');
  if (same && previous?.shot === state.match.shot && previous.phase === state.match.phase) {
    game = state.match;
    render();
  } else {
    present(state.match,same && state.match.shot === previous?.shot + 1 && state.outcome !== 'abandoned');
  }
}});
for (const id of ['create-menu','computer-menu','local-menu','join-menu','menu-rules']) $(id).disabled = false;
