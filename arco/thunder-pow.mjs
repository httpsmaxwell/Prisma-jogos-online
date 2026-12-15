export const thunderPowActivationDuration = 320;

export const isThunderPow = (weapon, special) => weapon === 'trovao' && special === 'pow';

const ink = '#20283d';
const amber = '#ffc654';
const cyan = '#80eeff';
const core = '#fffae0';
const tau = 2 * Math.PI;

function beginEffect(ctx, x, y, unitX, unitY) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

function boltSeal(ctx, size) {
  ctx.beginPath();
  ctx.moveTo(size * .15, -size);
  ctx.lineTo(-size * .55, size * .13);
  ctx.lineTo(-size * .08, size * .13);
  ctx.lineTo(-size * .24, size);
  ctx.lineTo(size * .62, -size * .32);
  ctx.lineTo(size * .13, -size * .32);
  ctx.closePath();
  ctx.fillStyle = core;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fill();
}

export function drawThunderPowActivation(ctx, {x, y, elapsed, unitX = 1, unitY = 1,
  compact = false, reducedMotion = false}) {
  const age = elapsed / thunderPowActivationDuration;
  if (age < 0 || age >= 1) return;
  const progress = reducedMotion ? .5 : age;
  beginEffect(ctx, x, y, unitX, unitY);
  const radius = 27 - 10 * progress;
  ctx.globalAlpha = .8;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, tau);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = cyan;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (!reducedMotion) {
    const rays = compact ? 3 : 5;
    ctx.beginPath();
    for (let i = 0; i < rays; i++) {
      const angle = i * tau / rays + progress * .4;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const reach = radius + 7 + 10 * (1 - progress);
      ctx.moveTo(dx * reach, dy * reach);
      ctx.lineTo(dx * (radius + 4), dy * (radius + 4));
      ctx.lineTo(dx * radius - dy * 4, dy * radius + dx * 4);
    }
    ctx.strokeStyle = amber;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  boltSeal(ctx, 13);
  ctx.restore();
}

export function drawThunderPowWake(ctx, path, end, point, unitX, unitY, compact) {
  const start = Math.max(0, end - (compact ? 5 : 9));
  if (start === end && point[0] === path[end][0] && point[1] === path[end][1]) return;
  beginEffect(ctx, 0, 0, unitX, unitY);
  ctx.beginPath();
  ctx.moveTo(path[start][0] / unitX, path[start][1] / unitY);
  for (let i = start + 1; i <= end; i++) ctx.lineTo(path[i][0] / unitX, path[i][1] / unitY);
  ctx.lineTo(point[0] / unitX, point[1] / unitY);
  ctx.strokeStyle = ink;
  ctx.globalAlpha = .76;
  ctx.lineWidth = compact ? 8 : 11;
  ctx.stroke();
  ctx.globalAlpha = .84;
  ctx.strokeStyle = cyan;
  ctx.lineWidth = compact ? 4 : 6;
  ctx.stroke();
  ctx.strokeStyle = core;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Branch off the continuous tail while leaving its bright center readable.
  ctx.beginPath();
  for (let i = start + 1; i < end; i += compact ? 3 : 2) {
    const [x, y] = path[i];
    const [nextX, nextY] = path[i + 1];
    const side = i % 4 < 2 ? -1 : 1;
    const px = x / unitX, py = y / unitY;
    const angle = Math.atan2((nextY - y) / unitY, (nextX - x) / unitX);
    const nx = -Math.sin(angle) * side, ny = Math.cos(angle) * side;
    ctx.moveTo(px, py);
    ctx.lineTo(px + nx * 8, py + ny * 8);
    ctx.lineTo(px + nx * 12 - Math.cos(angle) * 6, py + ny * 12 - Math.sin(angle) * 6);
  }
  ctx.strokeStyle = amber;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.restore();
}

export function drawThunderPowProjectile(ctx, point, tail, unitX, unitY, compact) {
  beginEffect(ctx, ...point, unitX, unitY);
  ctx.rotate(Math.atan2((point[1] - tail[1]) / unitY, (point[0] - tail[0]) / unitX));
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.lineTo(8, -10);
  ctx.lineTo(-12, -8);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-12, 8);
  ctx.lineTo(8, 10);
  ctx.closePath();
  ctx.fillStyle = '#365281';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fill();
  ctx.strokeStyle = cyan;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  boltSeal(ctx, 12);
  ctx.restore();
  if (!compact) {
    ctx.beginPath();
    ctx.moveTo(-12, -10);
    ctx.lineTo(-19, -15);
    ctx.lineTo(-24, -10);
    ctx.moveTo(-12, 10);
    ctx.lineTo(-19, 15);
    ctx.lineTo(-24, 10);
    ctx.strokeStyle = amber;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawThunderPowImpact(ctx, {point, elapsed, unitX, unitY, compact, reducedMotion}) {
  if (!point || elapsed < 0 || elapsed >= 415) return;
  beginEffect(ctx, ...point, unitX, unitY);
  if (reducedMotion) {
    boltSeal(ctx, 11);
    ctx.restore();
    return;
  }
  const age = elapsed / 415;
  const spread = 1 - (1 - age) ** 2;
  const radius = 12 + spread * (compact ? 28 : 40);
  ctx.globalAlpha = (1 - age) * .84;
  ctx.beginPath();
  ctx.ellipse(0, -2, radius, radius * .29, 0, 0, tau);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.4;
  ctx.stroke();
  ctx.strokeStyle = cyan;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (elapsed < 235) {
    const fade = (1 - elapsed / 235) ** 1.45;
    const height = (compact ? 62 : 91) + spread * 16;
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(-12, -height);
    ctx.lineTo(7, -height * .64);
    ctx.lineTo(-7, -height * .43);
    ctx.lineTo(11, -height * .24);
    ctx.lineTo(0, 0);
    ctx.moveTo(-7, -height * .43);
    ctx.lineTo(-height * .35, -height * .26);
    ctx.lineTo(-height * .42, -height * .10);
    if (!compact) {
      ctx.moveTo(7, -height * .64);
      ctx.lineTo(height * .29, -height * .48);
      ctx.lineTo(height * .4, -height * .52);
    }
    ctx.strokeStyle = '#416ac0';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = core;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = amber;
    ctx.beginPath();
    ctx.ellipse(0, -1, 19 + spread * 10, 7, 0, 0, tau);
    ctx.fill();
  }
  ctx.restore();
}
