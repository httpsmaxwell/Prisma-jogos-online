import {specialProfile} from './arsenal.mjs';
import {fighterGround} from './game.mjs';
import {drawWeaponPowImpact, isWeaponPow} from './weapon-pow.mjs';

export const impactDuration = 720;

const progressAt = (elapsed, duration) => Math.max(0, Math.min(1, elapsed / duration));
const lerp = (start, end, progress) => start + (end - start) * progress;

const contactFlashes = {
  block: [21, 7],
  fruit: [18, 11],
  cup: [15, 6],
  prism: [18, 13],
  cross: [12, 12],
  kite: [21, 8],
  bell: [21, 6],
};

function drawContactFlash(ctx, elapsed, profile) {
  if (elapsed >= 85) return;
  const progress = elapsed / 85;
  const [width, height] = contactFlashes[profile.shape] ?? contactFlashes.block;
  const radiusX = width * (1 + progress * .55);
  const radiusY = height * (1 + progress * .35);
  ctx.fillStyle = profile.light;
  ctx.globalAlpha = .48 * (1 - progress) ** 2;
  ctx.beginPath();
  ctx.ellipse(0, -2, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawDirectPulse(ctx, elapsed) {
  const progress = progressAt(elapsed, 170);
  if (progress >= 1) return;
  const radius = 8 + 16 * (1 - (1 - progress) ** 2);
  ctx.save();
  ctx.globalAlpha = .9 * (1 - progress);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    ctx.moveTo(x * radius * .62, y * radius * .62);
    ctx.lineTo(x * radius, y * radius);
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#282733';
  ctx.stroke();
  ctx.lineWidth = 1.75;
  ctx.strokeStyle = '#fff1bb';
  ctx.stroke();
  ctx.restore();
}

function drawGroundPuff(ctx, elapsed, ground, compact) {
  const progress = progressAt(elapsed, 280);
  if (progress >= 1) return;
  const spread = 1 - (1 - progress) ** 2;
  ctx.save();
  ctx.globalAlpha = (1 - progress) * .46;
  ctx.fillStyle = ground;
  ctx.beginPath();
  const count = compact ? 3 : 5;
  for (let i = 0; i < count; i++) {
    const side = 2 * i / (count - 1) - 1;
    const x = side * (9 + 24 * spread);
    const y = -2 - (1 - Math.abs(side)) * spread * 5;
    const radius = 4 + 6 * spread;
    ctx.moveTo(x + radius, y);
    ctx.ellipse(x, y, radius, radius * .32, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

function drawImpactSmoke(ctx, elapsed, ground, compact, strong) {
  const age = progressAt(elapsed - 64, compact ? 255 : 325);
  if (age <= 0 || age >= 1) return;
  const lift = 1 - (1 - age) ** 2;
  const count = compact ? 3 : strong ? 6 : 5;
  ctx.save();
  ctx.globalAlpha = Math.min(1, age * 7) * (1 - age) * .58;
  ctx.fillStyle = ground;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const side = i * 2 / (count - 1) - 1;
    const radius = (4 + i % 3 * 2) * (.62 + lift);
    const x = side * (8 + (strong ? 30 : 22) * lift);
    const y = -(4 + (1 - Math.abs(side) * .55) * lift * 22) + (i % 2) * 3;
    ctx.moveTo(x + radius, y);
    ctx.ellipse(x, y, radius, radius * .64, side * .4, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

function drawImpactBurst(ctx, elapsed, profile, compact, strong) {
  const phase = progressAt(elapsed, compact ? 155 : 175);
  if (phase >= 1) return;
  const reach = (strong ? 25 : 17) * (.58 + .42 * Math.sin(phase * Math.PI * .8));
  const peaks = compact ? 5 : 7;
  ctx.save();
  ctx.globalAlpha = (1 - phase) ** 1.4 * .84;
  ctx.fillStyle = profile.color;
  ctx.strokeStyle = '#272333';
  ctx.lineWidth = compact ? 1.8 : 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= peaks * 2; i++) {
    const angle = Math.PI + i * Math.PI / (peaks * 2);
    const radius = reach * (i % 2 ? 1 : .38);
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius * .8);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = profile.light;
  ctx.beginPath();
  ctx.ellipse(0, -3, reach * .58, reach * .26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPowImpact(ctx, elapsed, profile, compact) {
  const travel = progressAt(elapsed, 380);
  const spread = 1 - (1 - travel) ** 2;
  const radius = lerp(13, compact ? 42 : 53, spread);
  ctx.save();
  ctx.globalAlpha = .92 * (1 - travel);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.ellipse(0, -2, radius, radius * .37, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#48334e';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#ffe29c';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // The same small set of sparks follows a fixed arc on every device.
  const count = compact ? 3 : 6;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const angle = Math.PI + (i + .5) * Math.PI / count;
    const distance = radius * (.69 + .14 * (i % 2));
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance - 4;
    const size = lerp(4, 1.5, travel);
    ctx.moveTo(x - size, y);
    ctx.lineTo(x, y - size * 2);
    ctx.lineTo(x + size, y);
    ctx.lineTo(x, y + size);
    ctx.closePath();
  }
  ctx.fillStyle = profile.light;
  ctx.fill();

  const flash = progressAt(elapsed, 105);
  if (flash < 1) {
    ctx.globalAlpha = .62 * (1 - flash) ** 2;
    ctx.beginPath();
    ctx.ellipse(0, -3, 15 + flash * 12, 7 + flash * 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fff4cb';
    ctx.fill();
  }
  ctx.restore();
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
  if (elapsed >= 100 && elapsed < 330) {
    const ring = progressAt(elapsed - 100, 230);
    ctx.globalAlpha = .82 * (1 - ring);
    const spread = 10 + ring * 23;
    ctx.beginPath();
    ctx.ellipse(0, 0, spread, spread * .42, 0, 0, 2 * Math.PI);
    ctx.strokeStyle = '#43304f';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.strokeStyle = profile.light;
    ctx.lineWidth = 2.1;
    ctx.stroke();
  }
}

const bellWaveDelays = [0, 82];

function drawBellImpact(ctx, elapsed, profile) {
  // Each wave gets a dark edge so it stays legible over bright terrain.
  for (const delay of bellWaveDelays) {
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
  const fade = progressAt(elapsed, 255);
  if (fade === 1) return;
  const spread = lerp(.85, 1.2, progressAt(elapsed, 90));
  const flash = progressAt(elapsed, 85);
  if (flash < 1) {
    ctx.globalAlpha = .54 * (1 - flash) ** 2;
    ctx.fillStyle = profile.light;
    ctx.beginPath();
    ctx.ellipse(0, -4, lerp(11, compact ? 23 : 33, flash), lerp(7, 15, flash), 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = .98 * (1 - fade);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-13 * spread, -15 * spread); ctx.lineTo(4 * spread, -24 * spread);
  ctx.lineTo(-9 * spread, -39 * spread); ctx.lineTo(13 * spread, -55 * spread);
  ctx.moveTo(-13 * spread, -15 * spread); ctx.lineTo(-24 * spread, -17 * spread);
  ctx.lineTo(-30 * spread, -27 * spread);
  ctx.moveTo(4 * spread, -24 * spread); ctx.lineTo(21 * spread, -29 * spread);
  ctx.lineTo(27 * spread, -41 * spread);
  if (!compact) {
    ctx.moveTo(-9 * spread, -39 * spread); ctx.lineTo(-23 * spread, -42 * spread);
    ctx.lineTo(-18 * spread, -52 * spread);
    ctx.moveTo(21 * spread, -29 * spread); ctx.lineTo(30 * spread, -21 * spread);
  }
  ctx.strokeStyle = '#2f3e76';
  ctx.lineWidth = 6;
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
      const ground = fighterGround(arena, fighter);
      const heightBeforeCrater = previous ? fighterGround(previous, fighter) : ground;
      const lifeBeforeImpact = previous?.fighters[seat].hp ?? fighter.hp;
      return {
        y: lerp(heightBeforeCrater, ground, descent ** 2),
        hp: lerp(lifeBeforeImpact, fighter.hp, drain),
      };
    }),
  };
}

function strokePowerPath(ctx, color, width = 2.4) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = width + 2;
  ctx.strokeStyle = '#252538';
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function drawFighterPower(ctx, {special, x, y, unitX = 1, unitY = 1, direction = 1,
  phase = 'armed', elapsed = 0, bodyHeight = 36, compact = false, reducedMotion = false}) {
  if (special !== 'casca' && special !== 'salto') return;
  const isShield = special === 'casca';
  const blocked = isShield && phase === 'blocked';
  const progress = progressAt(elapsed, 380);
  if (blocked && progress === 1) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.beginPath();
  if (isShield) {
    const height = Math.max(25, bodyHeight);
    const radius = Math.max(14, height * .53);
    const separation = blocked ? reducedMotion ? 4 : 3 + 8 * progress : 0;
    const top = -height - 3;
    const shoulder = -height * .70;
    const waist = -height * .32;
    if (!blocked) {
      ctx.moveTo(0, top);
      ctx.lineTo(radius, shoulder);
      ctx.quadraticCurveTo(radius, waist, 0, 4);
      ctx.quadraticCurveTo(-radius, waist, -radius, shoulder);
      ctx.closePath();
      ctx.fillStyle = 'rgba(136, 240, 171, .14)';
      ctx.fill();
    } else {
      ctx.globalAlpha = reducedMotion ? 1 : 1 - progress * .74;
      for (const side of [-1, 1]) {
        const edge = side * (radius + separation);
        ctx.moveTo(side * separation, top);
        ctx.lineTo(edge, shoulder);
        ctx.quadraticCurveTo(edge, waist, side * separation, 4);
        if (!compact) {
          ctx.moveTo(edge, shoulder); ctx.lineTo(edge + side * 4, shoulder - 4);
        }
      }
    }
  } else {
    // Show both choices while waiting for input and a trail on the side the fighter left.
    const moving = phase === 'moving';
    const sides = moving ? [direction < 0 ? -1 : 1] : [-1, 1];
    const edge = Math.max(18, bodyHeight * .55);
    for (const side of sides) {
      const count = moving && !compact ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const from = side * (moving ? -edge - 6 - i * 7 : edge);
        const height = moving ? 10 + 8 * progress : 10;
        ctx.moveTo(from, -height - 5); ctx.lineTo(from + side * 6, -height);
        ctx.lineTo(from, -height + 5);
      }
    }
  }
  strokePowerPath(ctx, specialProfile(special).color);
  ctx.restore();
}

export function drawPowerEffect(ctx, {special, x, y, elapsed, unitX = 1, unitY = 1,
  phase = 'launch', reducedMotion = false}) {
  const effect = specialProfile(special);
  if (!effect || elapsed >= 440) return;
  if (special === 'casca' || special === 'salto') {
    drawFighterPower(ctx, {special, x, y, unitX, unitY, reducedMotion});
    return;
  }
  const progress = reducedMotion ? .35 : progressAt(elapsed, 440);
  const spread = 1 + progress * 18;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.globalAlpha = reducedMotion ? .95 : 1 - progress;
  ctx.beginPath();
  if (special === 'duna') {
    for (const side of [-1, 1]) {
      const edge = (phase === 'impact' ? 12 : 5) + spread;
      ctx.moveTo(side * 3, 1); ctx.lineTo(side * (edge - 7), 9);
      ctx.lineTo(side * edge, 5); ctx.lineTo(side * (edge + 7), 11);
    }
  } else if (special === 'brisa') {
    const edge = 10 + spread;
    // The wind streaks end at the upright bar.
    ctx.moveTo(-edge, -25); ctx.lineTo(5, -25);
    ctx.moveTo(-edge + 5, -17); ctx.lineTo(5, -17);
    ctx.moveTo(-edge + 9, -9); ctx.lineTo(5, -9);
    ctx.moveTo(9, -29); ctx.lineTo(9, -5);
  } else if (special === 'nevoa') {
    const edge = 11 + spread;
    ctx.moveTo(edge, -10); ctx.lineTo(edge, -18);
    ctx.quadraticCurveTo(edge, -26, edge - 10, -26);
    ctx.lineTo(-edge, -26);
    ctx.moveTo(-edge + 6, -31); ctx.lineTo(-edge, -26); ctx.lineTo(-edge + 6, -21);
  } else if (special === 'reparo') {
    ctx.moveTo(-7, -spread); ctx.lineTo(7, -spread);
    ctx.moveTo(0, -spread - 7); ctx.lineTo(0, -spread + 7);
  } else {
    const rings = special === 'pow' || special === 'lumo' ? 2 : 1;
    for (let i = 0; i < rings; i++) {
      const radius = 12 + spread + i * 9;
      const rise = special === 'lumo' ? 10 + i * 4 : 5 + i * 3;
      ctx.moveTo(radius, -6);
      ctx.ellipse(0, -6, radius, rise, 0, 0, Math.PI * 2);
    }
  }
  strokePowerPath(ctx, effect.color);
  ctx.restore();
}

function drawImpactSignature(ctx, elapsed, profile, ground, compact) {
  if (profile.shape === 'block') drawBrickImpact(ctx, elapsed, profile, ground, compact);
  else if (profile.shape === 'cup') drawCupImpact(ctx, elapsed, profile);
  else if (profile.shape === 'bell') drawBellImpact(ctx, elapsed, profile);
  else if (profile.shape === 'fruit') drawFruitImpact(ctx, elapsed, profile, compact);
  else if (profile.shape === 'prism') drawPrismImpact(ctx, elapsed, compact);
  else if (profile.shape === 'bolt') drawBoltImpact(ctx, elapsed, profile, compact);
  else if (profile.shape === 'cross') drawMedicalImpact(ctx, elapsed, profile, compact);
  else if (profile.shape === 'kite') drawPaperImpact(ctx, elapsed, profile, compact);
}

export function drawImpact(ctx, {point, elapsed, unitX = 1, unitY = 1, profile, special, damage = 0,
  ground = profile.color, compact = false, reducedMotion = false, contact = 'object', surface = false}) {
  if (!point || elapsed < 0 || elapsed >= 415) return;
  if (isWeaponPow(profile.id, special)) {
    drawWeaponPowImpact(ctx, {weapon: profile.id, point, elapsed, unitX, unitY, compact, reducedMotion});
    return;
  }
  if (reducedMotion && elapsed >= 245) return;
  const powered = special === 'pow';
  const strong = powered || damage >= 24;
  const size = 1 + Math.min(.75, damage / 58) + (powered ? .22 : 0);
  ctx.save();
  ctx.translate(...point);
  ctx.scale(unitX * size, unitY * size);

  if (reducedMotion) {
    if (contact === 'ground') {
      if (!surface) drawGroundPuff(ctx, 70, ground, true);
    }
    else if (contact === 'hit') drawDirectPulse(ctx, 42);
    else drawImpactSignature(ctx, 102, profile, ground, true);
    ctx.restore();
    return;
  }

  if (contact === 'ground') {
    if (!surface) drawGroundPuff(ctx, elapsed, ground, compact);
  } else if (contact === 'hit') {
    drawDirectPulse(ctx, elapsed);
  } else {
    drawImpactSmoke(ctx, elapsed, ground, compact, strong);
    const burst = profile.shape === 'block' || profile.shape === 'fruit' || profile.shape === 'kite';
    if (burst || !compact && strong && profile.shape !== 'bolt') {
      drawImpactBurst(ctx, elapsed, profile, compact, strong);
    }
  }
  if (powered) drawPowImpact(ctx, elapsed, profile, compact);
  else if (special === 'tiroForte' || special?.startsWith('dano')) {
    const strength = (special === 'tiroForte' ? 20 : Number(special.slice(4))) / 50;
    const progress = elapsed / 280;
    if (progress < 1) {
      ctx.save();
      ctx.globalAlpha = (1 - progress) * (.48 + strength * .45);
      ctx.strokeStyle = '#ffc173';
      ctx.lineWidth = 2 + strength * 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8 + progress * (22 + strength * 12), 6 + progress * 19, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  if (contact === 'object') {
    if (profile.shape !== 'bolt' && !compact) drawContactFlash(ctx, elapsed, profile);
    drawImpactSignature(ctx, elapsed, profile, ground, compact);
  }
  ctx.restore();
  if (special === 'duna' || special === 'lumo') {
    drawPowerEffect(ctx, {special, x: point[0], y: point[1], elapsed, unitX, unitY, phase: 'impact'});
  }
}

export function drawDecisiveImpact(ctx, {x, y, elapsed, kind, unitX = 1, unitY = 1, compact, reducedMotion}) {
  const knockout = kind === 'knockout';
  const duration = knockout ? 650 : 350;
  if (elapsed < 0 || elapsed >= duration) return;
  const progress = elapsed / duration;
  const spread = reducedMotion ? .32 : 1 - (1 - progress) ** 2;
  const radius = (knockout ? 21 : 13) + spread * (compact ? 12 : 18);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.globalAlpha = reducedMotion ? .88 : Math.min(.96, (1 - progress) * 2.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (knockout) {
    ctx.arc(0, 0, radius, -.64, .64);
    ctx.moveTo(-Math.cos(.64) * radius, Math.sin(.64) * radius);
    ctx.arc(0, 0, radius, Math.PI - .64, Math.PI + .64);
    const tick = radius + 5;
    ctx.moveTo(tick, 0);
    ctx.lineTo(tick + 4, 0);
    ctx.moveTo(-tick, 0);
    ctx.lineTo(-tick - 4, 0);
  } else {
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
  }
  ctx.lineWidth = 4.4;
  ctx.strokeStyle = '#362722';
  ctx.stroke();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = knockout ? '#ffdb89' : '#ffb889';
  ctx.stroke();
  ctx.restore();
}

// Destaque visual do dano efetivo, já descontado o escudo.
export function hitLabel(amount) {
  return amount >= 30 ? 'Crítico!' : amount >= 24 ? 'Dano alto!' : '';
}

export function drawDamage(ctx, {x, y, amount, elapsed, unitX = 1, unitY = 1, special = null, reducedMotion = false, showHitLabel = true}) {
  if (!(amount > 0) || elapsed < 0 || elapsed >= impactDuration) return;
  const rise = reducedMotion ? 0 : 1 - (1 - progressAt(elapsed, impactDuration)) ** 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.globalAlpha = 1 - progressAt(elapsed - 480, impactDuration - 480);
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#281c24';
  ctx.fillStyle = amount >= 30 ? '#ffaf72' : hitLabel(amount) ? '#ffdc54' : '#fff0b3';
  const label = '−' + amount;
  const labelY = -rise * 15;
  ctx.strokeText(label, 0, labelY);
  ctx.fillText(label, 0, labelY);
  const modifier = special === 'pow' ? 'POW' : special === 'tiroForte' ? '+20%'
    : special?.startsWith('dano') ? '+' + special.slice(4) + '%' : showHitLabel && hitLabel(amount);
  if (modifier) {
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.lineWidth = 3;
    ctx.fillStyle = '#fff2bc';
    ctx.strokeText(modifier, 0, labelY + 15);
    ctx.fillText(modifier, 0, labelY + 15);
  }
  ctx.restore();
}

export function drawHitResponse(ctx, {x, y, elapsed, shield, healed, unitX, unitY, ...options}) {
  if (elapsed >= 520 || (!shield && !healed)) return;
  if (shield) drawFighterPower(ctx, {...options, special: 'casca', x, y, elapsed, unitX, unitY, phase: 'blocked'});
  if (!healed) return;
  drawHealing(ctx, {x, y, elapsed, amount: healed, unitX, unitY, reducedMotion: options.reducedMotion});
}

export const repairFeedbackDuration = 630;

export function drawHealing(ctx, {x, y, elapsed, amount, unitX, unitY,
  labelY = -29, reducedMotion = false, repair = false}) {
  if (amount <= 0 || elapsed >= (repair ? repairFeedbackDuration : 520)) return;
  const time = reducedMotion ? 0 : elapsed;
  const growth = progressAt(time, 260);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.globalAlpha = 1 - progressAt(time - 320, repair ? 310 : 200);
  ctx.fillStyle = '#a4ffcc30';
  ctx.beginPath();
  ctx.ellipse(0, -16, 12 + growth * 12, 8 + growth * 9, 0, 0, Math.PI * 2);
  ctx.fill();
  if (repair) {
    ctx.strokeStyle = '#a4ffcc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, -2, 14 + 10 * growth, 4 + 2 * growth, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.font = repair ? '800 22px system-ui, sans-serif' : '800 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#123c2a';
  ctx.fillStyle = '#a4ffcc';
  const offset = labelY - (repair ? 9 * growth : time / 30);
  ctx.strokeText('+' + amount, 0, offset);
  ctx.fillText('+' + amount, 0, offset);
  ctx.restore();
}
