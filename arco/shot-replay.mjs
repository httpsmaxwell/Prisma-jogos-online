import {HEIGHT, WIDTH, MAPS, POWERS, fire, fighterGround, mapFeature, moveLimit,
  movementTarget} from './game.mjs';
import {arenaWithEffectiveDamage, displayedShotFeedback} from './arena-readout.mjs';
import {missionTargets} from './missions.mjs';
import {terrainHit, terrainSections} from './terrain.mjs';

function originalShot({before, after}) {
  const last = after.last;
  const actor = before.fighters[last.seat];
  const skill = Object.hasOwn(POWERS, last.special);
  const pow = last.special === 'pow';
  const startX = (last.projectiles?.[0] ?? last).points[0][0];
  const limit = moveLimit(actor.power || actor.kit, skill, actor.kit);
  let move = Math.max(-limit, Math.min(limit, Math.round(startX - actor.x)));
  if (movementTarget(before, move) !== startX) {
    for (let attempt = -limit; attempt <= limit; attempt++) {
      if (movementTarget(before, attempt) === startX) { move = attempt; break; }
    }
  }
  return {angle: last.angle, power: last.power, move, direction: last.facing, skill, pow,
    ...(last.items ? {items: last.items} : {item: skill || pow ? null : last.special ?? null})};
}

export function replayShotFeedback(arena, before) {
  const display = arenaWithEffectiveDamage(arena, before);
  const {last} = display;
  const {support} = last;
  if (support) return support.seat == null ? 'O apoio não alcançou um aliado.'
    : support.healed ? `${support.healed} PV recuperados.`
      : support.shield ? 'Escudo aplicado.' : 'O aliado já estava no limite do efeito.';
  const absorbed = last.absorbedDamage ?? 0;
  return [
    displayedShotFeedback(display, '', before ? terrainHit(before, display, {withRadius: true}) : null),
    absorbed > 0 && `O escudo absorveu ${absorbed} de dano.`,
    last.selfHit?.damage > 0 && `O atirador perdeu ${last.selfHit.damage} PV no próprio disparo.`,
    last.healed > 0 && `O atirador recuperou ${last.healed} PV.`,
  ].filter(Boolean).join(' ');
}

export function mountShotReplay(opener, dialog) {
  const field = name => dialog.querySelector('#shot-replay-' + name);
  const canvas = field('arena');
  const progress = field('progress');
  const title = field('title');
  const feedback = field('feedback');
  const watch = field('watch');
  const form = field('practice');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let snapshot, played, baseline, frame = 0;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    field('play').textContent = 'Reproduzir';
  }

  function draw(ratio) {
    const {before} = snapshot;
    const last = played.last;
    const shots = last.projectiles ?? [last];
    const boundsTop = Math.min(0, ...shots.flatMap(shot => shot.points.map(point => point[1] - 12)));
    const pen = canvas.getContext('2d');
    pen.resetTransform();
    const sky = pen.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, '#183742');
    sky.addColorStop(1, '#316158');
    pen.fillStyle = sky;
    pen.fillRect(0, 0, canvas.width, canvas.height);
    const padding = 12;
    const project = ([x, y]) => [padding + x / WIDTH * (canvas.width - padding * 2),
      padding + (y - boundsTop) / (HEIGHT - boundsTop) * (canvas.height - padding * 2)];
    for (const {top, bottom} of terrainSections(before.map, before.terrain, before.terrainRevision)) {
      pen.beginPath();
      pen.moveTo(...project(top[0]));
      top.slice(1).forEach(point => pen.lineTo(...project(point)));
      for (let i = bottom.length - 1; i >= 0; i--) pen.lineTo(...project(bottom[i]));
      pen.closePath();
      pen.fillStyle = '#345749';
      pen.fill();
      pen.strokeStyle = '#a5bb90';
      pen.stroke();
    }
    const feature = mapFeature(before);
    if (feature?.kind === 'island') {
      const [x, y] = project([feature.x - feature.width / 2, feature.y]);
      const [right, bottom] = project([feature.x + feature.width / 2, feature.y + feature.depth]);
      pen.fillStyle = '#b8a1d2';
      pen.fillRect(x, y, right - x, bottom - y);
    }
    const targets = missionTargets(before);
    for (const target of targets) {
      pen.beginPath();
      pen.arc(...project([target.x, target.y]), target.boss ? 7 : 4, 0, Math.PI * 2);
      pen.fillStyle = '#ef986f';
      pen.fill();
    }
    before.fighters.forEach((fighter, seat) => {
      if (!fighter.hp) return;
      const [x, y] = project([fighter.x, fighterGround(before, fighter) - 10]);
      pen.beginPath();
      pen.arc(x, y, 6, 0, Math.PI * 2);
      pen.fillStyle = seat === last.seat ? '#ffe2a0' : '#a1d4e4';
      pen.fill();
      pen.font = 'bold 11px system-ui';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillStyle = '#172f34';
      pen.fillText(String(seat + 1), x, y);
    });
    for (const [index, shot] of shots.entries()) {
      const fraction = last.special === 'leque' ? ratio : Math.max(0, Math.min(1, ratio * shots.length - index));
      if (!fraction) continue;
      const points = shot.points;
      const length = Math.ceil((points.length - 1) * fraction);
      pen.lineWidth = 2.5;
      pen.strokeStyle = shot.support ? '#a3f4d9' : '#ffe2a0';
      pen.beginPath();
      pen.moveTo(...project(points[0]));
      for (let i = 1; i <= length; i++) pen.lineTo(...project(points[i]));
      pen.stroke();
      const [x, y] = project(points[length]);
      pen.beginPath();
      pen.arc(x, y, fraction === 1 && shot.impact ? 6 : 4, 0, Math.PI * 2);
      pen.fillStyle = pen.strokeStyle;
      pen.fill();
    }
  }

  function present(arena, label) {
    stop();
    played = arena;
    const {last} = played;
    const wind = last.wind ?? snapshot.before.wind;
    field('settings').textContent = `${MAPS[arena.map].name} · ${last.angle}° · ${last.power}% · Vento ${wind > 0 ? '+' : ''}${wind}`;
    feedback.textContent = label;
    const impact = last.impact ?? last.landing;
    canvas.setAttribute('aria-label', `Trajetória do disparo em ${last.angle} graus e ${last.power}% de força${impact ? ', final a ' + Math.round(Math.max(0, Math.min(WIDTH, impact[0])) / WIDTH * 100) + '% da esquerda' : ''}.`);
    progress.value = 100;
    draw(1);
  }

  function play() {
    if (frame) { stop(); return; }
    if (reduced.matches) { progress.value = 100; draw(1); return; }
    const duration = Math.min(2400, 900 + (played.last.projectiles?.length ?? 1) * 360);
    const initial = Number(progress.value) < 100 ? Number(progress.value) / 100 : 0;
    const start = performance.now() - duration * initial;
    field('play').textContent = 'Pausar';
    function tick(now) {
      if (!dialog.open || document.hidden || reduced.matches) {
        progress.value = 100;
        draw(1);
        stop();
        return;
      }
      const ratio = Math.min(1, (now - start) / duration);
      progress.value = Math.round(ratio * 100);
      draw(ratio);
      if (ratio < 1) frame = requestAnimationFrame(tick);
      else stop();
    }
    frame = requestAnimationFrame(tick);
  }

  function viewOriginal() {
    watch.hidden = false;
    form.hidden = true;
    title.textContent = 'Tiro decisivo';
    present(snapshot.after, 'Disparo original · ' + snapshot.name + '. ' + replayShotFeedback(snapshot.after, snapshot.before));
  }

  progress.oninput = () => { stop(); draw(Number(progress.value) / 100); };
  field('play').onclick = play;
  field('close').onclick = () => dialog.close();
  field('train').onclick = () => {
    form.hidden = false;
    watch.hidden = true;
    title.textContent = 'Treino do tiro decisivo';
    field('angle').value = baseline.angle;
    field('power').value = baseline.power;
    present(snapshot.after, 'Ajuste a mira e dispare na posição original.');
    field('angle').focus();
  };
  field('original').onclick = () => { viewOriginal(); field('train').focus(); };
  form.onsubmit = event => {
    event.preventDefault();
    const shot = {...baseline, angle: Number(field('angle').value), power: Number(field('power').value)};
    try {
      const after = fire(snapshot.before, shot);
      present(after, replayShotFeedback(after));
      play();
    } catch {
      feedback.textContent = 'Esse disparo não está disponível nesta posição.';
    }
  };
  opener.onclick = () => {
    if (!snapshot) return;
    dialog.showModal();
    viewOriginal();
  };
  dialog.addEventListener('close', () => { stop(); if (opener.getClientRects().length) opener.focus(); });

  return {
    set(value) {
      snapshot = value;
      baseline = value ? originalShot(value) : null;
      opener.hidden = !value;
      if (!value && dialog.open) dialog.close();
    },
  };
}
