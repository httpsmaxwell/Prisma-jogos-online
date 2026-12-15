import {specialProfile} from './arsenal.mjs';

export const impactDuration = 720;

const progressAt = (elapsed, duration) => Math.max(0, Math.min(1, elapsed / duration));
const lerp = (start, end, progress) => start + (end - start) * progress;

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
    const spread = 10 + ring * 23;
    ctx.beginPath();
    ctx.ellipse(0, 0, spread, spread * .42, 0, 0, 2 * Math.PI);
    ctx.stroke();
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

function drawFruitImpact(ctx, elapsed, profile, compact) {
  const pop = progressAt(elapsed, 135);
  if (pop < 1) {
    const width = lerp(7, 27, pop);
    ctx.globalAlpha = 1 - pop;
    ctx.fillStyle = profile.color;
    ctx.strokeStyle = '#632937';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -2, width, lerp(8, 3, pop), 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  const splash = progressAt(elapsed - 35, 290);
  if (elapsed < 35 || splash === 1) return;
  const count = compact ? 4 : 7;
  ctx.globalAlpha = .96 * (1 - splash);
  ctx.strokeStyle = '#632937';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < count; i++) {
    const direction = i * 2 / (count - 1) - 1;
    const x = direction * lerp(9, 42, splash);
    const y = -6 - (17 + (i % 3) * 6) * 4 * splash * (1 - splash);
    ctx.beginPath();
    ctx.ellipse(x, y, 3.6, 5.2, direction * .9, 0, 2 * Math.PI);
    ctx.fillStyle = i % 2 ? profile.light : profile.color;
    ctx.fill();
    ctx.stroke();
  }
}

const prismBands = ['#f48491', '#ffcf64', '#75e0d1'];

function drawPrismImpact(ctx, elapsed, compact) {
  const travel = progressAt(elapsed, 370);
  if (travel === 1) return;
  const width = lerp(12, 45, travel);
  ctx.globalAlpha = .92 * (1 - travel);
  for (const [i, color] of prismBands.entries()) {
    const radius = width - i * 4;
    ctx.beginPath();
    ctx.ellipse(0, 2, radius, radius * .63, 0, Math.PI, 2 * Math.PI);
    ctx.strokeStyle = '#292348';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  const count = compact ? 3 : 5;
  ctx.strokeStyle = '#292348';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < count; i++) {
    const direction = i * 2 / (count - 1) - 1;
    const x = direction * width * .83;
    const y = -10 - (1 - Math.abs(direction)) * (16 + 11 * travel);
    ctx.beginPath();
    ctx.moveTo(x, y - 5); ctx.lineTo(x + 4, y);
    ctx.lineTo(x, y + 5); ctx.lineTo(x - 4, y);
    ctx.closePath();
    ctx.fillStyle = prismBands[i % prismBands.length];
    ctx.fill();
    ctx.stroke();
  }
}

function drawBoltImpact(ctx, elapsed, profile, compact) {
  const fade = progressAt(elapsed, 210);
  if (fade === 1) return;
  const spread = lerp(14, 31, progressAt(elapsed, 85));
  ctx.globalAlpha = .98 * (1 - fade);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-spread, 7); ctx.lineTo(-spread * .53, -9);
  ctx.lineTo(-spread * .23, -2); ctx.lineTo(spread * .05, -20);
  ctx.lineTo(spread * .33, -12); ctx.lineTo(spread * .76, -25);
  ctx.moveTo(-spread * .53, -9); ctx.lineTo(-spread * .8, -20);
  ctx.moveTo(spread * .05, -20); ctx.lineTo(-spread * .08, -31);
  if (!compact) {
    ctx.moveTo(-spread * .23, -2); ctx.lineTo(spread * .02, 9); ctx.lineTo(spread * .29, 5);
    ctx.moveTo(spread * .33, -12); ctx.lineTo(spread * .65, -4);
  }
  ctx.strokeStyle = '#2f3e76';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = profile.light;
  ctx.lineWidth = 2.4;
  ctx.stroke();
}

function drawMedicalImpact(ctx, elapsed, profile, compact) {
  const rise = progressAt(elapsed, 350);
  if (rise === 1) return;
  ctx.globalAlpha = .9 * (1 - rise);
  const spread = lerp(8, 30, rise);
  ctx.beginPath();
  ctx.ellipse(0, -4 - rise * 23, spread, spread * .36, 0, 0, 2 * Math.PI);
  const count = compact ? 2 : 3;
  for (let i = 0; i < count; i++) {
    const x = (i * 2 / (count - 1) - 1) * spread * .75;
    const y = -8 - rise * (28 + (i % 2) * 10);
    ctx.moveTo(x - 4.5, y); ctx.lineTo(x + 4.5, y);
    ctx.moveTo(x, y - 4.5); ctx.lineTo(x, y + 4.5);
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#144434';
  ctx.lineWidth = 4.9;
  ctx.stroke();
  ctx.strokeStyle = profile.light;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawPaperImpact(ctx, elapsed, profile, compact) {
  const fold = progressAt(elapsed, 135);
  ctx.strokeStyle = '#73334e';
  ctx.lineWidth = 1.4;
  if (fold < 1) {
    const spread = lerp(5, 23, fold);
    ctx.globalAlpha = 1 - fold;
    ctx.fillStyle = profile.light;
    ctx.beginPath();
    ctx.moveTo(-spread, 2); ctx.lineTo(0, -10 + 8 * fold); ctx.lineTo(0, 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = profile.color;
    ctx.beginPath();
    ctx.moveTo(0, -10 + 8 * fold); ctx.lineTo(spread, 2); ctx.lineTo(0, 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (elapsed < 65) return;
  const flutter = progressAt(elapsed - 65, 300);
  if (flutter === 1) return;
  const count = compact ? 4 : 7;
  ctx.globalAlpha = .95 * (1 - flutter);
  for (let i = 0; i < count; i++) {
    const direction = i * 2 / (count - 1) - 1;
    const x = direction * lerp(6, 36, flutter);
    const y = lerp(-8 - (i % 3) * 7, 5, flutter);
    const slant = Math.sin(i + flutter * 7) * 3;
    ctx.fillStyle = i % 2 ? profile.light : profile.color;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - slant); ctx.lineTo(x + 3, y + slant);
    ctx.lineTo(x + 4, y + 4 + slant); ctx.lineTo(x - 3, y + 4 - slant);
    ctx.closePath(); ctx.fill(); ctx.stroke();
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
  const size = 1 + Math.min(.75, damage / 58) + (special === 'pow' ? .22 : 0);
  ctx.save();
  ctx.translate(...point);
  ctx.scale(unitX * size, unitY * size);

  if (profile.shape === 'block') drawBrickImpact(ctx, elapsed, profile, ground, compact);
  else if (profile.shape === 'cup') drawCupImpact(ctx, elapsed, profile);
  else if (profile.shape === 'bell') drawBellImpact(ctx, elapsed, profile);
  else if (profile.shape === 'fruit') drawFruitImpact(ctx, elapsed, profile, compact);
  else if (profile.shape === 'prism') drawPrismImpact(ctx, elapsed, compact);
  else if (profile.shape === 'bolt') drawBoltImpact(ctx, elapsed, profile, compact);
  else if (profile.shape === 'cross') drawMedicalImpact(ctx, elapsed, profile, compact);
  else if (profile.shape === 'kite') drawPaperImpact(ctx, elapsed, profile, compact);
  ctx.restore();
  if (special === 'duna' || special === 'pow' || special === 'lumo') {
    drawPowerEffect(ctx, {special, x: point[0], y: point[1], elapsed, unitX, unitY});
  }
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
