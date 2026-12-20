import {ballGroup, createGame, groupName, placeCue, pocketedBalls, shoot, teamFor} from './game.mjs';
import {computerPlace, computerShot} from './computer.mjs';
import {HEIGHT, MAX_SPIN, WIDTH, canPlace, freePosition, simulate} from './physics.mjs';
import {CUE_RECOIL, FULL_PULL, cueDragMode, onCue, pullPower, rotateCue} from './gesture.mjs';
import {interpolateBalls} from './replay.mjs';
import {createPoolSound} from './sound.mjs';
import {ballColor, createTable, TABLE_WIDTH} from './table.mjs';
import {mountOnline} from './online.mjs';
import {mountTablePicker} from './table-picker.mjs';
import {mountPresentation} from './presentation.mjs';

const $ = id => document.getElementById(id);
const main = document.querySelector('main');
const canvas = $('felt');
const cueVisual = $('cue-visual');
const ballReturn = $('pocketed');
const spinDialog = $('spin-dialog');
const spinTarget = $('spin-target');
const table = createTable(canvas,cueVisual,() => paint(animation?.frame));
const sound = createPoolSound($('sound-btn'));
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const screens = ['menu','local','computer','create','join','lobby','game'];
const fouls = {
  scratch:'A branca caiu.', contact:'Primeiro contato inválido.',
  cushion:'Nenhuma bola tocou a tabela depois do contato.', eight:'Bola 8 encaçapada antes da hora ou com falta.',
};
let screen = 'menu', localMode = 'local', game, room, placement, confirmAction, gesture;
let computerLevel = 'mid';
let angle = 0, power = 0;
let spin = {spinX:0,spinY:0}, spinDraft = spin;
let animation, botTimer, scoreKey = '', pocketedKey = '';
const presentation = mountPresentation(main,respectMotion);
const isBot = () => !room && localMode === 'computer' && game.turn !== 0;
const finished = () => game.phase === 'finished' || room?.outcome === 'abandoned';
const localTurn = () => room ? room.seat === game.turn : !isBot();
const available = () => screen === 'game' && game && !presentation.blocked() && !animation && !finished() && localTurn()
  && (!room || room.connected && !room.pending && !room.leaving && room.everyoneOnline && !room.pause?.active);

function paintSpin(marker,{spinX,spinY}) {
  marker.style.setProperty('--spin-x',50 + spinX * 50 + '%');
  marker.style.setProperty('--spin-y',50 - spinY * 50 + '%');
}

function selectSpin(x,y) {
  const scale = Math.max(1,Math.hypot(x,y) / MAX_SPIN);
  spinDraft = {spinX:x / scale,spinY:y / scale};
  paintSpin($('spin-point'),spinDraft);
  const direction = (value,positive,negative) => Math.abs(value) < .01 ? '' :
    (value > 0 ? positive : negative) + ' ' + Math.round(Math.abs(value) / MAX_SPIN * 100) + '%';
  $('spin-value').textContent = [
    direction(spinDraft.spinY,'Acima','Abaixo'),direction(spinDraft.spinX,'Direita','Esquerda'),
  ].filter(Boolean).join(' · ') || 'Centro';
}

function canSelectSpin() {
  return available() && game.phase === 'aim' && (!room || room.spinSupported);
}

$('spin-toggle').onclick = () => {
  if (!canSelectSpin()) return;
  cancelGesture();
  paint();
  selectSpin(spin.spinX,spin.spinY);
  spinDialog.showModal();
};
function spinFromPointer(event) {
  const rect = spinTarget.getBoundingClientRect();
  selectSpin((event.clientX - rect.left) / rect.width * 2 - 1,1 - (event.clientY - rect.top) / rect.height * 2);
}
spinTarget.addEventListener('pointerdown',event=>{
  if (event.button !== 0 || !event.isPrimary) return;
  spinTarget.setPointerCapture(event.pointerId);
  spinFromPointer(event);
});
spinTarget.addEventListener('pointermove',event=>{
  if (spinTarget.hasPointerCapture(event.pointerId)) spinFromPointer(event);
});
const spinKeys = {ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]};
spinTarget.addEventListener('keydown',event=>{
  const delta = spinKeys[event.key];
  if (!delta) return;
  event.preventDefault();
  selectSpin(spinDraft.spinX + delta[0],spinDraft.spinY + delta[1]);
});
$('spin-reset').onclick = () => selectSpin(0,0);
spinDialog.querySelector('form').addEventListener('submit',()=>{
  if (!canSelectSpin()) return;
  spin = spinDraft;
  paintSpin($('spin-preview'),spin);
});

function show(next) {
  if (screen === next) return;
  screen = next;
  main.dataset.screen = next;
  for (const id of screens) $(id).hidden = id !== next;
  if (next !== 'game') {
    if (spinDialog.open) spinDialog.close();
    cancelGesture();
    stopMotion();
    sound.silence();
    cueVisual.hidden = true;
    clearTimeout(botTimer);
    botTimer = undefined;
    game = room = placement = null;
  }
  presentation.setActive(next === 'game');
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
  const aim = interact && game.phase === 'aim';
  const ball = game.balls[0];
  const readyCue = !animation && !finished() && !presentation.blocked() && game.phase === 'aim' && !ball.down;
  const cue = animation?.stroke ?? (readyCue ? {
    angle:localTurn() ? angle : Math.atan2(HEIGHT / 2 - ball.y,WIDTH / 2 - ball.x),
    gap:18 + power * CUE_RECOIL,seat:game.turn,grip:aim && !gesture,
  } : null);
  table.paint(game,{angle,power,frame,cue,effects:animation?.effects,
    placement:interact && game.phase === 'place' ? placement : null,
    aim});
}

function ballChip(id,count) {
  const chip = document.createElement('span');
  chip.className = 'ball-chip';
  chip.setAttribute('aria-hidden','true');
  chip.toggleAttribute('data-striped',count !== 3 && id > 8);
  chip.style.setProperty('--ball',ballColor(id,count));
  const label = document.createElement('b');
  label.textContent = id;
  chip.append(label);
  return chip;
}

function renderScore() {
  const rows = Array.from({length:game.count},(_,seat)=>{
    const side = teamFor(seat,game.count);
    const group = (animation?.groups ?? game.groups)[side];
    const balls = animation?.frame ?? game.balls;
    const remaining = group === null ? [] : balls.filter(ball=>!ball.down && ballGroup(ball.id,game.count) === group)
      .map(ball=>ball.id).sort((a,b)=>a-b);
    const label = group === null ? 'Mesa aberta' : remaining.length ? groupName(game.count,group) : 'Na bola 8';
    if (group !== null && !remaining.length && !game.balls.find(ball=>ball.id === 8).down) remaining.push(8);
    const name = nameOf(seat) + (room?.seat === seat ? ' (você)' : '');
    const activeSeat = animation ? game.lastShot.seat : game.turn;
    return {seat,name,label,side,remaining,current:seat === activeSeat && (Boolean(animation) || !finished())};
  });
  const key = JSON.stringify(rows);
  if (key === scoreKey) return;
  scoreKey = key;
  $('players').replaceChildren(...rows.map(({seat,name,label,side,remaining,current})=>{
    const li = document.createElement('li'), heading = document.createElement('div');
    const text = document.createElement('strong'), group = document.createElement('div');
    li.dataset.seat = seat;
    heading.className = 'score-name';
    text.textContent = name;
    text.title = name;
    heading.append(text);
    if (game.count === 4) {
      const pair = document.createElement('small');
      pair.textContent = 'D' + (side + 1);
      pair.title = 'Dupla ' + (side + 1);
      pair.setAttribute('aria-label',pair.title);
      heading.append(pair);
    }
    group.className = 'score-balls';
    const description = [label,
      remaining.length ? 'Bolas restantes: ' + remaining.join(', ') : ''].filter(Boolean).join('. ');
    if (remaining.length) {
      group.setAttribute('role','img');
      group.setAttribute('aria-label',description);
      group.title = description;
      group.append(...remaining.map(id=>ballChip(id,game.count)));
    } else {
      group.textContent = label;
    }
    if (current) li.setAttribute('aria-current','true');
    li.append(heading,group);
    return li;
  }));
}

function renderPocketed() {
  const replay = animation?.frame;
  const balls = pocketedBalls(game).filter(id => !replay || replay.some(ball=>ball.id === id && ball.down) &&
    !animation.effects.some(effect=>effect.type === 'pocket' && effect.id === id));
  const key = game.count + ':' + balls.join(',');
  if (key === pocketedKey) return;
  const previous = [...ballReturn.children];
  const append = pocketedKey.startsWith(game.count + ':') && previous.every((item,index)=>Number(item.dataset.ball) === balls[index]);
  if (!append) ballReturn.replaceChildren();
  pocketedKey = key;
  for (const [index,id] of balls.slice(append ? previous.length : 0).entries()) {
    const item = document.createElement('li');
    item.dataset.ball = id;
    item.setAttribute('aria-label','Bola ' + id);
    const chip = ballChip(id,game.count);
    item.append(chip);
    ballReturn.append(item);
    if (!append || !animation || motion.matches || document.hidden) continue;
    const distance = chip.getBoundingClientRect().top - ballReturn.getBoundingClientRect().top;
    chip.animate([
      {transform:`translateY(${-distance}px) rotate(0turn)`},
      {transform:`translateY(0) rotate(${Math.max(1,Math.round(distance / 42))}turn)`},
    ],{duration:Math.min(850,400 + distance),delay:index * 85,easing:'cubic-bezier(.34,.05,.68,1)',fill:'backwards'});
  }
  renderScore();
}

function render() {
  if (!game || screen !== 'game') return;
  if (!available()) cancelGesture();
  $('spin-toggle').disabled = !canSelectSpin();
  if (spinDialog.open && !canSelectSpin()) spinDialog.close();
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

function finishSound(result) {
  if (result.phase === 'finished') sound.play('win');
  else if (result.lastShot.foul) sound.play('foul',.68);
}

function replay(result,groups) {
  const {from,angle:direction,power:strength,speed,spinX,spinY,rollDrag} = result.lastShot;
  const {frames,events} = simulate(from,direction,strength,true,speed,spinX,spinY,rollDrag);
  const rollTime = Math.max(390,frames.length * 17);
  const duration = rollDrag === undefined ? Math.min(3100,rollTime) : rollTime;
  const strokeTime = 135;
  const effect = animation = {frame:frames[0],groups,effects:[],
    stroke:{angle:direction,gap:18 + strength * CUE_RECOIL,seat:result.lastShot.seat}};
  const start = performance.now();
  let nextEvent = 0;
  let struck = false;
  function frame(now) {
    if (animation !== effect) return;
    const elapsed = now - start;
    if (elapsed < strokeTime) {
      const progress = elapsed / strokeTime;
      effect.stroke.gap = 12 + (6 + strength * CUE_RECOIL) * (1 - progress ** 2);
    } else {
      if (!struck) {struck = true;effect.stroke = null;sound.play('cue',strength);}
      const progress = Math.min(1,(elapsed - strokeTime) / duration);
      const position = progress * (frames.length - 1);
      effect.frame = interpolateBalls(frames,position);
      while (events[nextEvent] && events[nextEvent].frame <= position) {
        const event = events[nextEvent++];
        if (event.strength < .08) continue;
        sound.play(event.type,event.strength);
        effect.effects.push({...event,at:now,progress:0});
      }
      effect.effects = effect.effects.filter(event => {
        event.progress = (now - event.at) / (event.type === 'pocket' ? 190 : 115);
        return event.progress < 1;
      });
      if (progress === 1 && !effect.effects.length) {
        renderPocketed();
        stopMotion();
        finishSound(result);
        render();
        return;
      }
    }
    paint(effect.frame);
    renderPocketed();
    effect.request = requestAnimationFrame(frame);
  }
  effect.request = requestAnimationFrame(frame);
}

function present(next, animate) {
  cancelGesture();
  spin = {spinX:0,spinY:0};
  paintSpin($('spin-preview'),spin);
  const previous = game;
  const placed = previous?.phase === 'place' && next.phase === 'aim';
  game = next;
  preparePlacement();
  if (placed) sound.play('rail',.18);
  if (animate && next.lastShot && !presentation.blocked() && !document.hidden) {
    stopMotion();
    if (motion.matches) {
      sound.play('cue',next.lastShot.power);
      if (next.lastShot.sunk.length) sound.play('pocket',.62);
      finishSound(next);
    } else {
      replay(next,previous?.groups);
    }
  }
  render();
}

function start(count,mode,tableChoice,level = 'mid') {
  room = null;
  localMode = mode;
  computerLevel = level;
  angle = 0;
  show('game');
  present(createGame(count,{tableChoice}),false);
  void presentation.enterFullscreen();
}

function scheduleBot() {
  if (botTimer !== undefined || !isBot() || animation || finished() || presentation.blocked() || document.hidden || document.querySelector('dialog[open]')) return;
  botTimer = setTimeout(()=>{
    botTimer = undefined;
    if (presentation.blocked() || document.hidden || document.querySelector('dialog[open]')) return;
    if (game.phase === 'place') {
      const spot = computerPlace(game);
      present(placeCue(game,spot.x,spot.y),false);
    } else {
      const shot = computerShot(game,computerLevel);
      present(shoot(game,shot.angle,shot.power),true);
    }
  },game.phase === 'place' ? 350 : 480);
}

function play(type, fields) {
  if (!available()) return;
  if (type === 'shoot' && (spin.spinX || spin.spinY) && canSelectSpin()) fields = {...fields,...spin};
  if (room) {
    online.send(type,fields);
    return;
  }
  const next = type === 'place' ? placeCue(game,fields.x,fields.y)
    : shoot(game,fields.angle,fields.power,fields.spinX,fields.spinY);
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

function beginGesture(event) {
  if (event.button !== 0 || gesture || !available()) return;
  event.preventDefault();
  canvas.focus({preventScroll:true});
  canvas.setPointerCapture(event.pointerId);
  const point = table.position(event);
  if (game.phase === 'place') {
    gesture = {kind:'place',id:event.pointerId};
    updatePlacement(point);
  } else {
    const scale = TABLE_WIDTH / canvas.getBoundingClientRect().width;
    const tolerance = (event.pointerType === 'touch' ? 18 : 10) * scale;
    if (event.currentTarget === cueVisual || onCue(game.balls[0],point,angle,tolerance)) {
      gesture = {kind:'cue',id:event.pointerId,origin:point,angle,range:pullRange(event,scale)};
    } else {
      gesture = {kind:'aim',id:event.pointerId};
      aimAt(point);
    }
  }
  paint();
}
canvas.addEventListener('pointerdown',beginGesture);
cueVisual.addEventListener('pointerdown',beginGesture);

canvas.addEventListener('pointermove',event=>{
  if (gesture?.id !== event.pointerId || !available()) return;
  const point = table.position(event);
  updateDrag(point);
  paint();
});

canvas.addEventListener('pointerup',event=>{
  if (gesture?.id !== event.pointerId) return;
  if (!available()) { cancelGesture(); paint(); return; }
  const point = table.position(event);
  if (gesture.kind !== 'place') updateDrag(point);
  const kind = gesture.kind;
  const strength = kind === 'pull' ? power : 0;
  cancelGesture();
  if (kind === 'place' && updatePlacement(point)) play('place',point);
  else if (strength) play('shoot',{angle,power:strength});
  paint();
});

function updateDrag(point) {
  if (gesture.kind === 'cue') {
    const mode = cueDragMode(gesture.origin,point,gesture.angle);
    if (!mode) return;
    gesture.kind = mode;
    if (mode === 'pull') canvas.dataset.pulling = 'true';
  }
  if (gesture.kind === 'pull') power = pullPower(gesture.origin,point,gesture.angle,gesture.range);
  else if (gesture.kind === 'rotate') angle = rotateCue(game.balls[0],gesture.origin,point,gesture.angle);
  else if (gesture.kind === 'place') updatePlacement(point);
  else aimAt(point);
}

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

for (const id of ['local','computer','lobby']) {
  mountTablePicker($(id + '-table-theme'),$(id + '-table-preview'));
}
for (const id of ['local','computer']) {
  $(id + '-menu').onclick = () => show(id);
  $(id + '-form').onsubmit = event => {
    event.preventDefault();
    start(Number($(id + '-seats').value),id,$(id + '-table-theme').value,
      id === 'computer' ? $('computer-level').value : undefined);
  };
}
main.addEventListener('pointerdown',sound.unlock,true);
main.addEventListener('keydown',sound.unlock,true);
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
  if (presentation.blocked() || document.hidden) cancelGesture();
  if (motion.matches || presentation.blocked() || document.hidden) {
    stopMotion();
    for (const roll of ballReturn.getAnimations({subtree:true})) roll.cancel();
  }
  render();
}
motion.addEventListener('change',respectMotion);
document.addEventListener('visibilitychange',respectMotion);
addEventListener('scroll',()=>paint(animation?.frame),{passive:true});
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
