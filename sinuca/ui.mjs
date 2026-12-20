import {ballGroup, createGame, groupName, placeCue, shoot, teamFor} from './game.mjs';
import {computerPlace, computerShot} from './computer.mjs';
import {HEIGHT, WIDTH, canPlace, freePosition, simulate} from './physics.mjs';
import {FULL_PULL, onCue, pullPower} from './gesture.mjs';
import {ballColor, createTable, TABLE_WIDTH} from './table.mjs';
import {mountOnline} from './online.mjs';

const $ = id => document.getElementById(id);
const main = document.querySelector('main');
const canvas = $('felt');
const table = createTable(canvas);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const portraitPhone = matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 700px)');
const screens = ['menu','local','computer','create','join','lobby','game'];
const fouls = {
  scratch:'A branca caiu.', contact:'Primeiro contato inválido.',
  cushion:'Nenhuma bola tocou a tabela depois do contato.', eight:'Bola 8 encaçapada antes da hora ou com falta.',
};
let screen = 'menu', localMode = 'local', game, room, placement, confirmAction, gesture;
let angle = 0, power = 0;
let animation, botTimer, scoreKey = '', pocketedKey = '';
const isBot = () => !room && localMode === 'computer' && game.turn !== 0;
const finished = () => game.phase === 'finished' || room?.outcome === 'abandoned';
const localTurn = () => room ? room.seat === game.turn : !isBot();
const available = () => screen === 'game' && game && !portraitPhone.matches && !animation && !finished() && localTurn()
  && (!room || room.connected && !room.pending && !room.leaving && room.everyoneOnline && !room.pause?.active);

function show(next) {
  if (screen === next) return;
  screen = next;
  main.dataset.screen = next;
  for (const id of screens) $(id).hidden = id !== next;
  if (next !== 'game') {
    cancelGesture();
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
  table.paint(game,{angle,power,frame,
    placement:interact && game.phase === 'place' ? placement : null,
    aim:interact && game.phase === 'aim'});
}

function renderScore() {
  const rows = Array.from({length:game.count},(_,seat)=>{
    const side = teamFor(seat,game.count);
    const group = game.groups[side];
    const remaining = game.balls.filter(ball=>!ball.down && ballGroup(ball.id,game.count) === group).length;
    const label = group === null ? '' : remaining ? groupName(game.count,group) + ' · ' + remaining : 'Na bola 8';
    const pair = game.count === 4 ? 'Dupla ' + (side + 1) : '';
    const name = nameOf(seat) + (room?.seat === seat ? ' (você)' : '');
    const activeSeat = animation ? game.lastShot.seat : game.turn;
    return {name,label:[pair,label].filter(Boolean).join(' · '),current:seat === activeSeat && (Boolean(animation) || !finished())};
  });
  const key = JSON.stringify(rows);
  if (key === scoreKey) return;
  scoreKey = key;
  $('players').replaceChildren(...rows.map(({name,label,current})=>{
    const li = document.createElement('li'), text = document.createElement('strong'), group = document.createElement('span');
    text.textContent = name;
    group.textContent = label;
    if (current) li.setAttribute('aria-current','true');
    li.append(text);
    if (label) li.append(group);
    return li;
  }));
}

function renderPocketed() {
  const remaining = animation?.frame ?? game.balls;
  const balls = remaining.filter(ball => ball.down && ball.id !== 0);
  const key = game.count + ':' + balls.map(ball => ball.id).join(',');
  if (key === pocketedKey) return;
  pocketedKey = key;
  $('pocketed').hidden = balls.length === 0;
  $('pocketed').replaceChildren(...balls.map(ball => {
    const item = document.createElement('li');
    const label = document.createElement('span');
    item.style.setProperty('--ball',ballColor(ball.id,game.count));
    label.textContent = ball.id;
    item.append(label);
    return item;
  }));
}

function render() {
  if (!game || screen !== 'game') return;
  if (!available()) cancelGesture();
  renderScore();
  renderPocketed();
  const result = finished() && !animation;
  const winner = game.count === 4 ? 'A dupla ' + (game.winner + 1)
    : game.winner === null ? '' : nameOf(game.winner);
  const title = room?.outcome === 'abandoned' ? 'Partida encerrada' : winner + ' venceu!';
  const feedback = room?.leaving ? 'Confirmando sua saída…'
    : room && !room.connected ? 'Reconectando… Sua sala continua salva.'
    : room?.pending ? 'Confirmando a ação…'
    : result || animation ? ''
    : room && (room.pause?.active || !room.everyoneOnline) ? 'Aguardando reconexão.'
    : localTurn() && game.phase === 'place' ? 'Coloque a branca em um espaço livre.' : '';
  const announcement = result ? title : animation ? '' : [
    'Vez de ' + nameOf(game.turn) + '.',
    game.phase === 'place' && game.lastShot?.foul ? fouls[game.lastShot.foul] : '',
    feedback,
  ].filter(Boolean).join(' ');
  if ($('feedback').textContent !== announcement) $('feedback').textContent = announcement;
  setTableNote(room?.pending && !room.leaving ? '' : feedback);
  $('result').hidden = !result;
  if (result) $('result-title').textContent = title;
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

function setTableNote(text) {
  const note = $('table-note');
  if (note.textContent !== text) note.textContent = text;
  note.hidden = !text;
}

function preparePlacement() {
  placement = game.phase === 'place' ? freePosition(game.balls,WIDTH / 4,HEIGHT / 2) : null;
}

function stopMotion() {
  if (animation) cancelAnimationFrame(animation.request);
  animation = undefined;
}

function present(next, animate) {
  cancelGesture();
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
  angle = 0;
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

function play(type, fields) {
  if (!available()) return;
  if (room) {
    online.send(type,fields);
    return;
  }
  const next = type === 'place' ? placeCue(game,fields.x,fields.y) : shoot(game,fields.angle,fields.power);
  if (next) present(next,type === 'shoot');
}

function cancelGesture() {
  const previous = gesture;
  gesture = null;
  power = 0;
  delete canvas.dataset.pulling;
  if (previous?.request !== undefined) cancelAnimationFrame(previous.request);
  if (previous?.id !== undefined && canvas.hasPointerCapture(previous.id)) canvas.releasePointerCapture(previous.id);
}

function updatePlacement(point) {
  const valid = canPlace(game.balls,point.x,point.y);
  if (valid) placement = point;
  setTableNote(valid ? 'Solte para colocar a branca.' : 'Escolha um espaço livre.');
  return valid;
}

function aimAt(point) {
  const cue = game.balls[0];
  if (Math.hypot(point.x - cue.x,point.y - cue.y) > 4) angle = Math.atan2(point.y - cue.y,point.x - cue.x);
}

function pullRange(event,scale) {
  const dx = -Math.cos(angle), dy = -Math.sin(angle);
  const travelX = ((dx > 0 ? innerWidth : 0) - event.clientX) / dx;
  const travelY = ((dy > 0 ? innerHeight : 0) - event.clientY) / dy;
  return Math.max(30,Math.min(FULL_PULL,Math.min(dx === 0 ? Infinity : travelX,dy === 0 ? Infinity : travelY) * scale - 5));
}

canvas.addEventListener('pointerdown',event=>{
  if (event.button !== 0 || gesture || !available()) return;
  canvas.focus({preventScroll:true});
  canvas.setPointerCapture(event.pointerId);
  const point = table.position(event);
  if (game.phase === 'place') {
    gesture = {kind:'place',id:event.pointerId};
    updatePlacement(point);
  } else {
    const scale = TABLE_WIDTH / canvas.getBoundingClientRect().width;
    const tolerance = (event.pointerType === 'touch' ? 18 : 10) * scale;
    if (onCue(game.balls[0],point,angle,tolerance)) {
      gesture = {kind:'pull',id:event.pointerId,origin:point,range:pullRange(event,scale)};
      canvas.dataset.pulling = 'true';
    } else {
      gesture = {kind:'aim',id:event.pointerId};
      aimAt(point);
    }
  }
  paint();
});

canvas.addEventListener('pointermove',event=>{
  if (gesture?.id !== event.pointerId || !available()) return;
  const point = table.position(event);
  if (gesture.kind === 'pull') power = pullPower(gesture.origin,point,angle,gesture.range);
  else if (gesture.kind === 'place') updatePlacement(point);
  else aimAt(point);
  paint();
});

canvas.addEventListener('pointerup',event=>{
  if (gesture?.id !== event.pointerId) return;
  if (!available()) { cancelGesture(); paint(); return; }
  const point = table.position(event);
  const {kind,origin,range} = gesture;
  const strength = kind === 'pull' ? pullPower(origin,point,angle,range) : 0;
  cancelGesture();
  if (kind === 'place' && updatePlacement(point)) play('place',point);
  else if (strength) play('shoot',{angle,power:strength});
  else if (kind === 'aim') aimAt(point);
  paint();
});

function cancelPointer(event) {
  if (gesture?.id !== event.pointerId) return;
  cancelGesture();
  if (game?.phase === 'place') setTableNote('Coloque a branca em um espaço livre.');
  paint();
}
canvas.addEventListener('pointercancel',cancelPointer);
canvas.addEventListener('lostpointercapture',cancelPointer);

function keyboardPower(start) {
  const elapsed = performance.now() - start;
  return elapsed < 85 ? 0 : .08 + .92 * Math.min(1,(elapsed - 85) / 840);
}

canvas.addEventListener('keydown',event=>{
  if (event.key === 'Escape' && gesture) {
    event.preventDefault();
    cancelGesture();
    paint();
    return;
  }
  if (!available()) return;
  if (event.code === 'Space') {
    event.preventDefault();
    if (gesture || game.phase !== 'aim') return;
    const current = gesture = {kind:'keyboard',start:performance.now()};
    canvas.dataset.pulling = 'true';
    function drawCharge() {
      if (gesture !== current) return;
      power = keyboardPower(current.start);
      paint();
      if (power < 1) current.request = requestAnimationFrame(drawCharge);
    }
    current.request = requestAnimationFrame(drawCharge);
    return;
  }
  if (gesture) return;
  if (event.key === 'Enter' && game.phase === 'place') {
    event.preventDefault();
    play('place',placement);
    return;
  }
  if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  if (game.phase === 'place') {
    const dx = event.key === 'ArrowRight' ? 12 : event.key === 'ArrowLeft' ? -12 : 0;
    const dy = event.key === 'ArrowDown' ? 12 : event.key === 'ArrowUp' ? -12 : 0;
    updatePlacement({x:placement.x + dx,y:placement.y + dy});
  } else {
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const next = angle + direction * (event.shiftKey ? .012 : .04);
    angle = Math.atan2(Math.sin(next),Math.cos(next));
  }
  paint();
});

canvas.addEventListener('keyup',event=>{
  if (event.code !== 'Space' || gesture?.kind !== 'keyboard') return;
  event.preventDefault();
  const strength = keyboardPower(gesture.start);
  cancelGesture();
  if (strength) play('shoot',{angle,power:strength});
  paint();
});
canvas.addEventListener('blur',()=>{cancelGesture();paint();});

for (const id of ['local','computer']) {
  $(id + '-menu').onclick = () => show(id);
  $(id + '-form').onsubmit = event => {event.preventDefault();start(Number($(id + '-seats').value),id);};
}
for (const button of document.querySelectorAll('[data-rules]')) button.onclick = () => $('rules').showModal();
for (const dialog of [$('rules'),$('confirm')]) dialog.addEventListener('close',()=>{
  if (dialog.id === 'confirm' && dialog.returnValue === 'confirm') confirmAction?.();
  if (screen === 'game') scheduleBot();
});
$('leave-game').onclick = () => {
  if (room) online.leave();
  else if (finished()) show('menu');
  else confirm('Sair da partida?',()=>show('menu'));
};

function respectMotion() {
  if (screen !== 'game') return;
  if (portraitPhone.matches || document.hidden) cancelGesture();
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
    present(state.match,same && state.match.shot === previous?.shot + 1
      && state.outcome !== 'abandoned' && !state.pause?.active);
  }
}});
for (const id of ['create-menu','computer-menu','local-menu','join-menu','menu-rules']) $(id).disabled = false;
