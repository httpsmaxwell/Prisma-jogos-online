export const impactDuration = 720;

const progressAt = (elapsed, duration) => Math.max(0, Math.min(1, elapsed / duration));
const lerp = (start, end, progress) => start + (end - start) * progress;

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

export function drawImpact(ctx, {point, elapsed, unitX = 1, unitY = 1}) {
  if (!point || elapsed < 0 || elapsed >= 380) return;
  const flash = progressAt(elapsed, 150);
  const dust = progressAt(elapsed, 380);
  ctx.save();
  ctx.translate(...point);
  ctx.scale(unitX, unitY);

  if (flash < 1) {
    // Just one burst fades from the impact point.
    ctx.globalAlpha = (1 - flash) * .8;
    ctx.fillStyle = '#ffd37c';
    ctx.beginPath();
    ctx.arc(0, 0, lerp(11, 25, flash), 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath();
    ctx.arc(0, 0, lerp(6, 13, flash), 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.globalAlpha = (1 - dust) * .62;
  ctx.fillStyle = '#b47750';
  for (const [i, direction] of [-1, -.58, -.2, .26, .68, 1].entries()) {
    const height = i % 2 ? 20 : 13;
    ctx.beginPath();
    ctx.arc(direction * lerp(6, 36, dust), -height * Math.sin(dust * Math.PI / 2),
      lerp(2.4, 4.8, dust), 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

export function drawDamage(ctx, {x, y, amount, elapsed, unitX = 1, unitY = 1}) {
  if (!(amount > 0) || elapsed < 0 || elapsed >= impactDuration) return;
  const rise = progressAt(elapsed, impactDuration);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.globalAlpha = 1 - progressAt(elapsed - 480, impactDuration - 480);
  ctx.font = '800 23px system-ui, sans-serif';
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
