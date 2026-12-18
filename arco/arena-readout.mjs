import {arenaGroundAt, shotFeedback} from './game.mjs';
import {surfaceContact} from './debris.mjs';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function arenaWithEffectiveDamage(arena, previous) {
  const shot = arena?.last;
  // Apenas o tiro simples em duelo legado podia registrar dano acima dos PV do alvo.
  if (!(shot?.damage > 0) || shot.rawDamage !== undefined || shot.targets ||
      shot.projectiles || arena.mission || arena.fighters?.length !== 2 ||
      ['duplo', 'triplo', 'leque'].includes(shot.special)) return arena;
  const rival = 1 - shot.seat;
  if (arena.fighters[rival]?.hp > 0) return arena;
  let damage;
  if (previous?.shot === arena.shot - 1 && previous.turn === shot.seat &&
      Number.isFinite(previous.fighters?.[rival]?.hp)) {
    // O dano legado já desconta o escudo. A queda ocorre depois do impacto.
    damage = Math.min(shot.damage, previous.fighters[rival].hp);
  } else if (previous?.shot === arena.shot && previous.last?.seat === shot.seat) {
    // Atualizações de presença no mesmo turno não substituem o valor já reconciliado.
    damage = previous.last.damage;
  }
  return {...arena, last: {...shot, damage, feedback: 'damage'}};
}

export function impactConsequence(arena, material) {
  const shot = arena.last;
  if (!shot?.impact || shot.reason || shot.support || shot.teleport || arena.precision) return null;
  const [x, y] = shot.impact;
  const events = shot.mapEvents ?? [];
  const atImpact = kind => events.some(event => event.kind === kind && event.x === x && event.y === y);
  if (arena.map === 'conves' && y <= arenaGroundAt(arena, x) &&
      surfaceContact(arena, shot.impact)?.faceAngle === Math.PI / 2) {
    return {label: 'Mastro intacto', detail: 'atingiu o mastro, que permaneceu intacto'};
  }
  if (arena.map === 'dunas' && atImpact('sand')) {
    return material?.radius > 0 && material.material === 'sand'
      ? {label: 'Cratera na areia', detail: 'abriu uma cratera na areia'}
      : {label: 'Impacto na areia', detail: 'atingiu a areia'};
  }
  if (arena.map === 'ponte' && atImpact('plank')) {
    return material?.radius > 0 && material.material === 'wood'
      ? {label: 'Tablado danificado', detail: 'danificou o tablado de madeira'}
      : {label: 'Impacto no tablado', detail: 'atingiu o tablado de madeira'};
  }
  return null;
}

export function displayedShotFeedback(arena, actorLabel = '', material) {
  const shot = arena.last;
  if (shot?.damage === undefined && shot?.feedback === 'damage') {
    return (actorLabel || 'O disparo') + ' causou dano.';
  }
  const consequence = impactConsequence(arena, material);
  if (consequence && !(shot.damage > 0) && !(shot.absorbedDamage > 0)) {
    const direction = shot.feedback === 'short' ? ' O tiro caiu curto.'
      : shot.feedback === 'long' ? ' O tiro passou do alvo.' : '';
    return `${actorLabel || 'O disparo'} ${consequence.detail}.${direction}`;
  }
  return shotFeedback(arena, shot, actorLabel);
}

export function drawLastAimMark(ctx, {point, missed}, {view, box, unitX, unitY, hudBottom, safeBottom}) {
  const screenX = (point[0] - view.x) / unitX;
  const screenY = (point[1] - view.y) / unitY;
  const x = clamp(screenX, 17, box.width - 17);
  const y = clamp(screenY, Math.min(hudBottom + 15, safeBottom / 2), safeBottom - 15);
  const outside = x !== screenX || y !== screenY;
  ctx.save();
  ctx.translate(view.x + x * unitX, view.y + y * unitY);
  ctx.scale(unitX, unitY);
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#142520ef';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#142520';
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = missed ? '#d5e6df' : '#ffe09a';
  if (missed) ctx.setLineDash([3, 2]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  if (outside) {
    ctx.rotate(Math.atan2(screenY - y, screenX - x));
    ctx.moveTo(-4, 0);
    ctx.lineTo(4, 0);
    ctx.lineTo(0, -3.5);
    ctx.moveTo(4, 0);
    ctx.lineTo(0, 3.5);
    ctx.stroke();
  } else {
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
  }
  ctx.restore();
}

const labels = {
  damage: {color: '#ffcb96', mark: '−'},
  shield: {color: '#a9dfff', mark: '◇'},
  heal: {color: '#b5f5c9', mark: '+'},
  fall: {color: '#ffe39f', mark: '↓'},
  raid: {color: '#ffc1a5', mark: 'Ofensiva'},
};

export function combatLabels(shot, targets, positions, healed, elapsed) {
  const events = [];
  const add = (seat, kind, amount, detail = {}) => {
    const position = positions[seat];
    if (position) events.push({seat, point: [position.x, position.y], kind, amount, elapsed, ...detail});
  };
  for (const hit of shot.missionStrike?.hits ?? []) {
    const absorbed = hit.absorbedDamage ?? hit.absorbed ?? 0;
    if (hit.damage > 0 || absorbed > 0) add(hit.seat, 'raid', hit.damage, {absorbed});
  }
  for (const target of targets) {
    if (target.damage > 0) add(target.seat, 'damage', target.damage);
    if (target.absorbedDamage > 0) add(target.seat, 'shield', target.absorbedDamage);
  }
  if (shot.selfHit?.damage > 0) add(shot.selfHit.seat, 'damage', shot.selfHit.damage);
  for (const hit of shot.missionHits ?? []) {
    if (hit.damage > 0) events.push({point: [hit.x, hit.y], kind: 'damage', amount: hit.damage, elapsed});
  }
  if (healed > 0) add(shot.seat, 'heal', healed);
  if (shot.support?.healed > 0) add(shot.support.seat, 'heal', shot.support.healed);
  if (shot.support?.shield > 0) add(shot.support.seat, 'shield', shot.support.shield);
  for (const fall of shot.falls ?? []) add(fall.seat, 'fall', fall.damage || undefined);
  return events;
}

export function drawCombatLabels(ctx, events, badges, {view, box, unitX, unitY, hudBottom, safeBottom, reduced}) {
  if (!events.length) return;
  const occupied = badges.filter(Boolean).map(({left, top, width}) => ({
    x: left - view.x / unitX, y: top - view.y / unitY, width, height: 25,
  }));
  const safeTop = Math.min(hudBottom + 5, box.height / 2);
  ctx.save();
  ctx.translate(view.x, view.y);
  ctx.scale(unitX, unitY);
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  for (const {seat, point, kind, amount, absorbed, elapsed} of events) {
    if (elapsed >= 720) continue;
    const badge = badges[seat];
    const x = (point[0] - view.x) / unitX;
    const y = badge ? badge.top - view.y / unitY : (point[1] - view.y) / unitY;
    const style = labels[kind];
    const color = kind === 'damage' && amount >= 30 ? '#ffa980' : style.color;
    const {mark} = style;
    const text = kind === 'raid' ? mark + (amount > 0 ? ` −${amount}` : '') : `${mark}${amount ?? ''}`;
    const shield = kind === 'raid' && absorbed > 0 ? ` ◇${absorbed}` : '';
    const textWidth = ctx.measureText(text + shield).width;
    const width = Math.max(32, Math.ceil(textWidth) + 16);
    const height = 23;
    const side = x < box.width / 2 ? 1 : -1;
    const sideX = badge ? (side === 1 ? badge.left + badge.width + 5 : badge.left - width - 5) - view.x / unitX
      : x + side * 27 - width / 2;
    const candidates = [[x - width / 2, y - height - 5], [sideX, y],
      [x - width / 2, y + (badge ? 30 : 8)], [sideX, y + 28], [x - width / 2, y - 2 * height - 10]];
    const rect = candidates.map(([left, top]) => ({x: clamp(left, 4, box.width - width - 4),
      y: clamp(top, safeTop, safeBottom - height - 5), width, height})).find(entry =>
      occupied.every(other => entry.x + width + 3 <= other.x || other.x + other.width + 3 <= entry.x ||
        entry.y + height + 3 <= other.y || other.y + other.height + 3 <= entry.y));
    if (!rect) continue;
    occupied.push(rect);
    ctx.globalAlpha = reduced ? 1 : Math.min(1, (720 - elapsed) / 175);
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, width, height, kind === 'fall' ? 3 : kind === 'shield' || kind === 'raid' ? 5 : 11);
    ctx.fillStyle = '#182924f5';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    if (shield) {
      const left = rect.x + (width - textWidth) / 2;
      ctx.textAlign = 'left';
      ctx.fillText(text, left, rect.y + height / 2);
      ctx.fillStyle = labels.shield.color;
      ctx.fillText(shield, left + ctx.measureText(text).width, rect.y + height / 2);
      ctx.textAlign = 'center';
    } else {
      ctx.fillText(text, rect.x + width / 2, rect.y + height / 2);
    }
  }
  ctx.restore();
}
