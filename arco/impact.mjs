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

export function drawImpact(ctx, {point, elapsed, unitX = 1, unitY = 1, profile}) {
  if (!point || elapsed < 0 || elapsed >= 380) return;
  const flash = progressAt(elapsed, 150);
  const dust = progressAt(elapsed, 380);
  ctx.save();
  ctx.translate(...point);
  ctx.scale(unitX, unitY);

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
  if (profile.shape === 'cup' || profile.shape === 'prism') {
    const spread = lerp(8, 39, dust);
    ctx.beginPath();
    ctx.ellipse(0, 0, spread, spread * .42, 0, 0, 2 * Math.PI);
    ctx.stroke();
  }
  for (const [i, direction] of [-1, -.58, -.2, .26, .68, 1].entries()) {
    const height = i % 2 ? 20 : 13;
    const x = direction * lerp(6, 36, dust);
    const y = -height * Math.sin(dust * Math.PI / 2);
    const radius = lerp(2.4, 4.8, dust);
    ctx.beginPath();
    if (profile.shape === 'block') ctx.rect(x - radius, y - radius, radius * 2, radius * 2);
    else if (profile.shape === 'bolt' || profile.shape === 'cross') {
      ctx.moveTo(x - radius, y); ctx.lineTo(x + radius, y);
      ctx.moveTo(x, y - radius); ctx.lineTo(x, y + radius);
      ctx.stroke();
      continue;
    } else ctx.arc(x, y, radius, 0, 2 * Math.PI);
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
