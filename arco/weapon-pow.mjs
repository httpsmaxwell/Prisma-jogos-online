import {
  drawThunderPowActivation, drawThunderPowImpact, drawThunderPowProjectile, drawThunderPowWake,
  thunderPowActivationDuration,
} from './thunder-pow.mjs';

export const weaponPowActivationDuration = thunderPowActivationDuration;

const ink = '#212838';
const fullCircle = 2 * Math.PI;
const spectrum = ['#ffb295', '#ffe28a', '#97f4cb', '#94dcff', '#e1baff'];
const palettes = {
  tijolo: ['#ad513c', '#ffcb86'],
  cesto: ['#b63c52', '#ffd49b'],
  ventosa: ['#75539c', '#efceff'],
  arcoiris: ['#3e7cb4', '#e0f9ff'],
  kitmedico: ['#318264', '#c1ffdb'],
  cometa: ['#aa4b69', '#ffe4a6'],
  sino: ['#a46731', '#ffe4a1'],
};

export function isWeaponPow(weapon, special) {
  return special === 'pow' && (weapon === 'trovao' || Object.hasOwn(palettes, weapon));
}

function begin(ctx, x, y, unitX, unitY) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

function trace(ctx, points, close = false) {
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  if (close) ctx.closePath();
}

function circle(ctx, x, y, radius) {
  ctx.moveTo(x + radius, y);
  ctx.arc(x, y, radius, 0, fullCircle);
}

function drawGlyph(ctx, weapon) {
  const [color, glint] = palettes[weapon];
  ctx.beginPath();
  switch (weapon) {
    case 'tijolo':
      trace(ctx, [[-17, -8], [10, -8], [16, -3], [16, 8], [-12, 8], [-17, 3]], true);
      break;
    case 'cesto':
      circle(ctx, -8, 1, 6);
      circle(ctx, 0, -5, 7);
      circle(ctx, 8, 1, 6);
      trace(ctx, [[-15, 2], [15, 2], [10, 11], [-10, 11]], true);
      break;
    case 'ventosa':
      trace(ctx, [[-15, -3], [-5, -3], [9, -11], [13, -11], [13, 11], [9, 11], [-5, 3], [-15, 3]], true);
      break;
    case 'arcoiris':
      trace(ctx, [[-16, 9], [-5, -10], [8, -11], [16, 8], [5, 12]], true);
      break;
    case 'kitmedico':
      ctx.ellipse(0, 0, 14, 10, 0, 0, fullCircle);
      break;
    case 'cometa':
      trace(ctx, [[-15, 0], [1, -12], [17, 0], [1, 10]], true);
      break;
    case 'sino':
      ctx.moveTo(-13, 6);
      ctx.quadraticCurveTo(-9, 3, -8, -5);
      ctx.quadraticCurveTo(0, -17, 8, -5);
      ctx.quadraticCurveTo(9, 3, 13, 6);
      ctx.lineTo(13, 8);
      ctx.lineTo(-13, 8);
      ctx.closePath();
      break;
  }
  ctx.fillStyle = color;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fill();
  ctx.strokeStyle = glint;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  switch (weapon) {
    case 'tijolo':
      trace(ctx, [[-13, -1], [12, -1]]);
      trace(ctx, [[-4, -7], [-4, -1]]);
      trace(ctx, [[5, -1], [5, 6]]);
      break;
    case 'cesto':
      trace(ctx, [[-5, 3], [-3, 9]]);
      trace(ctx, [[4, 3], [2, 9]]);
      trace(ctx, [[-1, -8], [4, -12]]);
      break;
    case 'ventosa':
      ctx.ellipse(12, 0, 3, 10, 0, 0, fullCircle);
      break;
    case 'arcoiris':
      trace(ctx, [[-15, 8], [3, 1], [8, -10]]);
      trace(ctx, [[3, 1], [15, 8]]);
      break;
    case 'kitmedico':
      drawCross(ctx, 0, 0, 6);
      ctx.lineWidth = 3;
      break;
    case 'cometa':
      trace(ctx, [[-14, 0], [16, 0]]);
      trace(ctx, [[1, -11], [1, 9]]);
      break;
    case 'sino':
      circle(ctx, 0, 10, 2.4);
      trace(ctx, [[-7, 4], [7, 4]]);
      break;
  }
  ctx.stroke();
}

function drawCross(ctx, x, y, size) {
  trace(ctx, [[x - size, y], [x + size, y]]);
  trace(ctx, [[x, y - size], [x, y + size]]);
}

export function drawWeaponPowActivation(ctx, options) {
  const {weapon, x, y, elapsed, unitX = 1, unitY = 1, compact = false, reducedMotion = false} = options;
  if (weapon === 'trovao') return drawThunderPowActivation(ctx, options);
  const palette = palettes[weapon];
  if (!palette || elapsed < 0 || elapsed >= weaponPowActivationDuration) return;
  const progress = reducedMotion ? .5 : elapsed / weaponPowActivationDuration;
  const radius = 31 - 9 * progress;
  begin(ctx, x, y, unitX, unitY);
  ctx.globalAlpha = .88;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, fullCircle);
  ctx.fillStyle = ink + 'b3';
  ctx.fill();
  ctx.strokeStyle = palette[1];
  ctx.lineWidth = 1.7;
  ctx.stroke();
  if (!reducedMotion) drawMotif(ctx, weapon, palette[1], radius, progress, compact);
  drawGlyph(ctx, weapon);
  ctx.restore();
}

export function drawWeaponPowProjectile(ctx, weapon, point, tail, unitX, unitY, elapsed, compact) {
  if (weapon === 'trovao') return drawThunderPowProjectile(ctx, point, tail, unitX, unitY, compact);
  begin(ctx, ...point, unitX, unitY);
  const direction = Math.atan2((point[1] - tail[1]) / unitY, (point[0] - tail[0]) / unitX);
  ctx.rotate(weapon === 'tijolo' ? elapsed / 85 : direction);
  ctx.scale(compact ? 1.06 : 1.24, compact ? 1.06 : 1.24);
  drawGlyph(ctx, weapon);
  ctx.restore();
}

export function drawWeaponPowWake(ctx, weapon, path, end, point, unitX, unitY, compact) {
  if (weapon === 'trovao') return drawThunderPowWake(ctx, path, end, point, unitX, unitY, compact);
  const start = Math.max(0, end - (compact ? 5 : 8));
  const [color, glint] = palettes[weapon];
  begin(ctx, 0, 0, unitX, unitY);
  ctx.beginPath();
  ctx.moveTo(path[start][0] / unitX, path[start][1] / unitY);
  for (let i = start + 1; i <= end; i++) ctx.lineTo(path[i][0] / unitX, path[i][1] / unitY);
  ctx.lineTo(point[0] / unitX, point[1] / unitY);
  ctx.strokeStyle = ink;
  ctx.globalAlpha = .66;
  ctx.lineWidth = compact ? 7 : 10;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = compact ? 4 : 6;
  ctx.globalAlpha = .9;
  ctx.stroke();
  ctx.strokeStyle = glint;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = start + 1; i < end; i += compact ? 2 : 1) {
    const [x, y] = path[i];
    const [nx, ny] = path[i + 1];
    const heading = Math.atan2((ny - y) / unitY, (nx - x) / unitX);
    drawTrailMark(ctx, weapon, x / unitX, y / unitY, heading, i % 2 ? 1 : -1);
  }
  ctx.restore();
}

function drawTrailMark(ctx, weapon, x, y, heading, side) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  switch (weapon) {
    case 'tijolo':
      trace(ctx, [[-8, side * 4], [-5, side * 10], [-2, side * 7]]);
      break;
    case 'cesto':
      circle(ctx, -3, side * 7, 2.4);
      break;
    case 'ventosa':
      ctx.ellipse(0, 0, 2.5, 7, 0, -.65, 2.6);
      break;
    case 'arcoiris':
      for (const [i, hue] of spectrum.entries()) {
        ctx.strokeStyle = hue;
        ctx.beginPath();
        trace(ctx, [[-5, (i - 2) * 3.2], [5, (i - 2) * 2.2]]);
        ctx.stroke();
      }
      break;
    case 'kitmedico':
      drawCross(ctx, -2, side * 7, 3);
      break;
    case 'cometa':
      trace(ctx, [[-10, side * 7], [-3, side * 9], [4, side * 4]]);
      break;
    case 'sino':
      ctx.moveTo(-2, -8);
      ctx.quadraticCurveTo(7, 0, -2, 8);
      break;
  }
  if (weapon !== 'arcoiris') ctx.stroke();
  ctx.restore();
}

function drawMotif(ctx, weapon, glint, radius, progress, compact) {
  const count = compact ? 3 : 5;
  ctx.strokeStyle = glint;
  ctx.fillStyle = glint;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const angle = Math.PI + (i + 1) * Math.PI / (count + 1) + progress * .46;
    const x = radius * Math.cos(angle), y = radius * Math.sin(angle);
    switch (weapon) {
      case 'tijolo':
        trace(ctx, [[x - 7, y + 11], [x - 2, y + 2], [x + 3, y + 2], [x + 7, y - 8]]);
        break;
      case 'cesto':
        circle(ctx, x, y, 4 - i * .4);
        break;
      case 'ventosa':
        ctx.moveTo(x + 7, y + 3);
        ctx.quadraticCurveTo(x, y - 12, x - 7, y + 3);
        break;
      case 'arcoiris':
        ctx.strokeStyle = spectrum[i];
        ctx.beginPath();
        trace(ctx, [[0, -3], [x * .64, y * .62], [x, y]]);
        ctx.stroke();
        break;
      case 'kitmedico':
        drawCross(ctx, x, y, 4);
        break;
      case 'cometa':
        trace(ctx, [[x - 7, y + 5], [x + 2, y], [x + 8, y - 8]]);
        break;
      case 'sino':
        ctx.moveTo(x + 4, y);
        ctx.arc(x, y, 4, -.5, Math.PI + .5);
        break;
    }
  }
  if (weapon === 'cesto') ctx.fill();
  else if (weapon !== 'arcoiris') ctx.stroke();
}

export function drawWeaponPowImpact(ctx, options) {
  const {weapon, point, elapsed, unitX = 1, unitY = 1, compact = false, reducedMotion = false} = options;
  if (weapon === 'trovao') {
    const scale = reducedMotion ? .78 : 1;
    return drawThunderPowImpact(ctx, {...options, unitX: unitX * scale, unitY: unitY * scale});
  }
  const palette = palettes[weapon];
  if (!palette || !point || elapsed < 0 || elapsed >= 415) return;
  begin(ctx, ...point, unitX, unitY);
  if (reducedMotion) {
    ctx.scale(.78, .78);
    ctx.globalAlpha = .86;
    drawGlyph(ctx, weapon);
    ctx.restore();
    return;
  }
  const progress = elapsed / 415;
  const spread = 1 - (1 - progress) ** 2;
  const radius = 13 + spread * (compact ? 30 : 43);
  const [color, glint] = palette;
  ctx.globalAlpha = (1 - progress) * .87;
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  switch (weapon) {
    case 'tijolo':
      trace(ctx, [[-radius, 4], [-radius * .32, -4], [0, 2], [radius * .32, -4], [radius, 4]]);
      break;
    case 'cesto':
      for (let i = -1; i <= 1; i++) circle(ctx, i * radius * .63, -4 - radius * (i ? .19 : .55), radius * .25);
      break;
    case 'arcoiris':
      trace(ctx, [[-radius, 4], [0, -radius * .6], [radius, 4], [0, radius * .27]], true);
      break;
    case 'kitmedico':
      drawCross(ctx, 0, -radius * .55, radius * .37);
      ctx.moveTo(radius, -2);
      ctx.ellipse(0, -2, radius, radius * .22, 0, 0, fullCircle);
      break;
    case 'cometa':
      trace(ctx, [[-radius, 8], [0, -13], [radius * .6, -18]]);
      break;
    case 'ventosa':
    case 'sino':
      ctx.ellipse(0, -2, radius, radius * (weapon === 'sino' ? .42 : .26), 0, 0, fullCircle);
      ctx.moveTo(radius * .72, -2);
      ctx.ellipse(0, -2, radius * .72, radius * .19, 0, 0, fullCircle);
      break;
  }
  ctx.stroke();
  ctx.strokeStyle = glint;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (elapsed < 260) {
    ctx.globalAlpha = 1 - elapsed / 260;
    drawMotif(ctx, weapon, glint, radius + (weapon === 'ventosa' ? 14 * (1 - spread) : 5), spread, compact);
  }
  ctx.restore();
}
