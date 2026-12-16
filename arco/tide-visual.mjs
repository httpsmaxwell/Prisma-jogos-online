import {groundAt} from './game.mjs';

function shoreHeight(arena, x, time, wet) {
  const ripple = Math.sin(x * .1 + time * 1.55) * 1.2;
  return groundAt(arena.terrain, x, arena.map) - (wet ? 1.7 : 3.2) + ripple;
}

export function paintBeachTide(ctx, arena, feature, time = 0, compact = false) {
  const left = feature.x - feature.width / 2;
  const wet = feature.active;
  const sections = compact ? 12 : 24;

  ctx.save();
  ctx.lineCap = 'round';
  if (wet) {
    ctx.fillStyle = '#6fbebd';
    ctx.globalAlpha = .3;
    ctx.beginPath();
    ctx.moveTo(left, shoreHeight(arena, left, time, true));
    for (let i = 1; i <= sections; i++) {
      const x = left + feature.width * i / sections;
      ctx.lineTo(x, shoreHeight(arena, x, time, true));
    }
    for (let i = sections; i >= 0; i--) {
      const along = i / sections;
      const x = left + feature.width * along;
      ctx.lineTo(x, shoreHeight(arena, x, time, true) + 9 * Math.sin(Math.PI * along));
    }
    ctx.closePath();
    ctx.fill();
  }

  // Broken foam crests mark the shore without covering the terrain or the aim guide.
  const crests = compact ? 6 : 9;
  const interval = feature.width / crests;
  ctx.strokeStyle = wet ? '#eef6dd' : '#d1e8cf';
  ctx.lineWidth = wet ? 1.6 : 1;
  for (let i = 0; i < crests; i++) {
    const phase = time * 1.45 + i * 1.4;
    const x = left + interval * (i + .19) + Math.sin(phase) * interval * .09;
    const mid = x + interval * .35;
    const end = x + interval * .68;
    const fade = Math.sin(Math.PI * (i + .5) / crests);
    ctx.globalAlpha = wet ? .48 + .34 * fade : .34 + .17 * fade;
    ctx.beginPath();
    ctx.moveTo(x, shoreHeight(arena, x, time, wet));
    ctx.quadraticCurveTo(mid, shoreHeight(arena, mid, time, wet) - (wet ? 2.8 : 1.2),
      end, shoreHeight(arena, end, time, wet));
    ctx.stroke();
  }
  ctx.restore();
}
