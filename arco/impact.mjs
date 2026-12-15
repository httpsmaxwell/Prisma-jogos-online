import {specialProfile} from './arsenal.mjs';

export const impactDuration = 720;

const progressAt = (elapsed, duration) => Math.max(0, Math.min(1, elapsed / duration));
const lerp = (start, end, progress) => start + (end - start) * progress;

function drawImpactRing(ctx, shape, spread) {
  ctx.beginPath();
  if (shape === 'bolt') {
    ctx.moveTo(-spread, 2);
    ctx.lineTo(-spread * .42, -8);
    ctx.lineTo(-spread * .12, 1);
    ctx.lineTo(spread * .45, -12);
    ctx.lineTo(spread, 0);
  } else {
    const rise = shape === 'cross' ? -.28 * spread : 0;
    ctx.ellipse(0, rise, spread, spread * .42, 0, 0, 2 * Math.PI);
  }
  ctx.stroke();
}

function drawBrickImpact(ctx, elapsed, profile, ground, compact) {
  const burst = progressAt(elapsed, 110);
  if (burst < 1) {
    const width = 10 + burst * 16;
    const height = 10 - burst * 5;
    ctx.globalAlpha = .95 * (1 - burst);
    ctx.fillStyle = profile.light;
    ctx.beginPath();
    ctx.moveTo(-width, 1);
    ctx.lineTo(-width * .4, -height * .45);
    ctx.lineTo(-2, -height);
    ctx.lineTo(4, -height * .45);
    ctx.lineTo(width, 1);
    ctx.closePath();
    ctx.fill();
  }
  const travel = progressAt(elapsed, 330);
  if (travel === 1) return;
  const count = compact ? 4 : 6;
  ctx.globalAlpha = .94 * (1 - travel);
  ctx.strokeStyle = '#55362b';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < count; i++) {
    const direction = i * 2 / (count - 1) - 1;
    const x = direction * (5 + 33 * travel);
    const y = 2 - (15 + (i % 2) * 8) * 4 * travel * (1 - travel);
    const edge = 3.8 - travel * 1.3;
    ctx.fillStyle = i % 2 ? profile.color : ground;
    ctx.beginPath();
    ctx.moveTo(x - edge, y + edge * .55);
    ctx.lineTo(x - edge * .5, y - edge);
    ctx.lineTo(x + edge, y - edge * .12);
    ctx.lineTo(x + edge * .38, y + edge);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawCupImpact(ctx, elapsed, profile) {
  // Press the cup against the contact point, then lift it on the release beat.
  const press = progressAt(elapsed, 100);
  const release = progressAt(elapsed - 100, 180);
  if (release < 1) {
    const width = 10 + press * 8 - release * 6;
    const height = 11 - press * 7 + release * 4;
    const rim = -19 * release;
    ctx.globalAlpha = 1 - release;
    ctx.fillStyle = profile.color;
    ctx.strokeStyle = '#43304f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-width, rim);
    ctx.quadraticCurveTo(-width * .85, rim - height, 0, rim - height);
    ctx.quadraticCurveTo(width * .85, rim - height, width, rim);
    ctx.quadraticCurveTo(0, rim + 5, -width, rim);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = profile.light;
    ctx.beginPath();
    ctx.moveTo(-width * .7, rim - .5);
    ctx.quadraticCurveTo(0, rim + 2.5, width * .7, rim - .5);
    ctx.stroke();
  }
  if (elapsed >= 100) {
    const ring = progressAt(elapsed - 100, 230);
    ctx.globalAlpha = .82 * (1 - ring);
    ctx.strokeStyle = profile.light;
    ctx.lineWidth = 2.6;
    drawImpactRing(ctx, 'cup', 10 + ring * 23);
  }
}

function drawBellImpact(ctx, elapsed, profile) {
  // Each wave gets a dark edge so it stays legible over bright terrain.
  for (const delay of [0, 82]) {
    if (elapsed < delay) continue;
    const travel = progressAt(elapsed - delay, 295);
    if (travel === 1) continue;
    const width = 9 + travel * 45;
    ctx.globalAlpha = .92 * (1 - travel);
    ctx.beginPath();
    ctx.ellipse(0, 0, width, width * .32, 0, 0, 2 * Math.PI);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#573719';
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = delay ? '#ffe6a4' : profile.color;
    ctx.stroke();
  }
}

export function impactFrame(arena, previous, elapsed) {
  const descent = progressAt(elapsed, 310);
  const drain = 1 - (1 - progressAt(elapsed, 385)) ** 2;
  return {
    fighters: arena.fighters.map((fighter, seat) => {
      const column = Math.round(fighter.x / 4);
      const ground = arena.terrain[column];
      const heightBeforeCrater = previous?.terrain[column] ?? ground;
      const lifeBeforeImpact = previous?.fighters[seat].hp ?? fighter.hp;
      return {
        y: lerp(heightBeforeCrater, ground, descent ** 2),
        hp: lerp(lifeBeforeImpact, fighter.hp, drain),
      };
    }),
  };
}

export function drawPowerEffect(ctx, {special, x, y, elapsed, unitX, unitY}) {
  const effect = specialProfile(special);
  if (!effect || elapsed >= 440) return;
  const spread = 1 + elapsed / 25;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.globalAlpha = .85 * (1 - elapsed / 440);
  ctx.strokeStyle = effect.color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (special === 'casca') {
    const radius = 17 + spread / 4;
    ctx.moveTo(-radius, -20);
    ctx.quadraticCurveTo(0, -36, radius, -20);
    ctx.quadraticCurveTo(radius, -4, 0, 5);
    ctx.quadraticCurveTo(-radius, -4, -radius, -20);
  } else if (special === 'duna') {
    for (const side of [-1, 1]) {
      ctx.moveTo(side * spread, 0); ctx.lineTo(side * (spread + 11), 8);
      ctx.lineTo(side * (spread + 17), 4);
    }
  } else if (special === 'reparo') {
    ctx.moveTo(-7, -spread); ctx.lineTo(7, -spread);
    ctx.moveTo(0, -spread - 7); ctx.lineTo(0, -spread + 7);
  } else {
    const vertical = special === 'salto' ? spread : 6;
    const rings = special === 'pow' || special === 'lumo' ? 2 : 1;
    for (let i = 0; i < rings; i++) {
      const radius = 12 + spread + i * 9;
      ctx.moveTo(radius, -vertical);
      ctx.ellipse(0, -vertical, radius, 5 + i * 3, 0, 0, Math.PI * 2);
    }
  }
  ctx.stroke();
  ctx.restore();
}

export function drawImpact(ctx, {point, elapsed, unitX = 1, unitY = 1, profile, special, damage = 0,
  ground = profile.color, compact = false}) {
  if (!point || elapsed < 0 || elapsed >= 380) return;
  const flash = progressAt(elapsed, 150);
  const dust = progressAt(elapsed, 380);
  const size = 1 + Math.min(.75, damage / 58) + (special === 'pow' ? .22 : 0);
  ctx.save();
  ctx.translate(...point);
  ctx.scale(unitX * size, unitY * size);

  if (profile.shape === 'block') drawBrickImpact(ctx, elapsed, profile, ground, compact);
  else if (profile.shape === 'cup') drawCupImpact(ctx, elapsed, profile);
  else if (profile.shape === 'bell') drawBellImpact(ctx, elapsed, profile);
  else drawStandardImpact(ctx, profile, ground, flash, dust);
  ctx.restore();
  if (special === 'duna' || special === 'pow' || special === 'lumo') {
    drawPowerEffect(ctx, {special, x: point[0], y: point[1], elapsed, unitX, unitY});
  }
}

function drawStandardImpact(ctx, profile, ground, flash, dust) {
  if (flash < 1) {
    // Just one burst fades from the impact point.
    ctx.globalAlpha = (1 - flash) * .8;
    ctx.fillStyle = profile.color;
    ctx.beginPath();
    ctx.arc(0, 0, lerp(11, 25, flash), 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = profile.light;
    ctx.beginPath();
    ctx.arc(0, 0, lerp(6, 13, flash), 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.globalAlpha = (1 - dust) * .62;
  ctx.fillStyle = profile.color;
  ctx.strokeStyle = profile.light;
  ctx.lineWidth = 2;
  drawImpactRing(ctx, profile.shape, lerp(8, 39, dust));
  for (const [i, direction] of [-1, -.58, -.2, .26, .68, 1].entries()) {
    const height = i % 2 ? 20 : 13;
    const x = direction * lerp(6, 36, dust);
    const y = -height * Math.sin(dust * Math.PI / 2);
    const radius = lerp(2.4, 4.8, dust);
    ctx.beginPath();
    if (profile.shape === 'prism') {
      ctx.fillStyle = [profile.color, '#ffce63', '#ed736f', '#80e2bd', profile.light, '#8bcafb'][i];
      ctx.moveTo(x, y - radius); ctx.lineTo(x + radius, y);
      ctx.lineTo(x, y + radius); ctx.lineTo(x - radius, y); ctx.closePath();
    } else if (profile.shape === 'bolt') {
      ctx.moveTo(x - radius, y + radius); ctx.lineTo(x, y);
      ctx.lineTo(x - radius / 2, y - radius / 2); ctx.lineTo(x + radius, y - radius * 2);
      ctx.stroke();
      continue;
    } else if (profile.shape === 'cross') {
      ctx.moveTo(x - radius, y); ctx.lineTo(x + radius, y);
      ctx.moveTo(x, y - radius); ctx.lineTo(x, y + radius);
      ctx.stroke();
      continue;
    } else if (profile.shape === 'kite') {
      ctx.moveTo(x - radius, y); ctx.lineTo(x, y - radius);
      ctx.lineTo(x + radius, y + radius / 2); ctx.closePath();
    } else {
      ctx.fillStyle = i % 2 ? '#ffad54' : profile.color;
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
    }
    ctx.fill();
  }
  ctx.globalAlpha = (1 - dust) * .49;
  ctx.fillStyle = ground;
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    const x = i * (3 + dust * 15), y = -dust * (20 - Math.abs(i) * 5);
    ctx.rect(x, y, 3, 3);
  }
  ctx.fill();
  ctx.globalAlpha = (1 - dust) * .23;
  ctx.fillStyle = '#ded9cd';
  ctx.beginPath();
  ctx.ellipse(0, -dust * 20, 8 + dust * 14, 6 + dust * 5, 0, 0, 2 * Math.PI);
  ctx.fill();
}

export function drawDamage(ctx, {x, y, amount, elapsed, unitX = 1, unitY = 1}) {
  if (!(amount > 0) || elapsed < 0 || elapsed >= impactDuration) return;
  const rise = progressAt(elapsed, impactDuration);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.globalAlpha = 1 - progressAt(elapsed - 480, impactDuration - 480);
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#42271e';
  ctx.fillStyle = '#fff0b3';
  const label = '−' + amount;
  const labelY = -rise * 15;
  ctx.strokeText(label, 0, labelY);
  ctx.fillText(label, 0, labelY);
  ctx.restore();
}

export function drawHitResponse(ctx, {x, y, elapsed, shield, healed, unitX, unitY}) {
  if (elapsed >= 520 || (!shield && !healed)) return;
  if (shield) drawPowerEffect(ctx, {special: 'casca', x, y, elapsed, unitX, unitY});
  if (!healed) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.globalAlpha = 1 - progressAt(elapsed - 320, 200);
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#123c2a';
  ctx.fillStyle = '#a4ffcc';
  const offset = -29 - elapsed / 30;
  ctx.strokeText('+' + healed, 0, offset);
  ctx.fillText('+' + healed, 0, offset);
  ctx.restore();
}
