import {WIDTH, HEIGHT, MAPS, mapFeature} from './game.mjs';
import {originalSurface} from './terrain.mjs';
import {paintBeachTide} from './tide-visual.mjs';

const wrap = (x, length) => ((x % length) + length) % length;
const surface = (terrain, x) => terrain[Math.round(x / 4)];

// Tempo de cena independente do relógio da partida. Uma pausa nunca acumula
// partículas e a troca de vento muda a velocidade sem teleportá-las.
export function advanceAir(air, now, wind) {
  const dt = Math.max(0, Math.min(.16, (now - air.last) / 1000));
  air.last = now;
  air.time += dt;
  air.drift += wind * dt * 6;
}

function gleam(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - radius, y);
  ctx.quadraticCurveTo(x, y, x, y - radius * 1.35);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.quadraticCurveTo(x, y, x, y + radius * 1.35);
  ctx.quadraticCurveTo(x, y, x - radius, y);
  ctx.fill();
}

function leaves(ctx, time, drift, count, bridge) {
  for (let i = 0; i < count; i++) {
    const phase = i * 2.4 + time * (1.1 + i * .07);
    const x = wrap(69 + i * 147 + drift * (.8 + i * .14) + 14 * Math.sin(phase), WIDTH);
    const fall = wrap(36 + i * 43 + time * (8 + i), 156);
    ctx.save();
    ctx.translate(x, 80 + fall + Math.sin(phase * 2) * 3);
    ctx.rotate(.9 * Math.sin(phase) + i);
    ctx.globalAlpha = .9 * Math.min(1, fall / 26, (156 - fall) / 26);
    ctx.fillStyle = bridge ? '#f7b34c' : '#689529';
    ctx.strokeStyle = bridge ? '#865726' : '#416323';
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(-6, 1);
    ctx.quadraticCurveTo(-2, -5, 6, -2);
    ctx.quadraticCurveTo(3, 4, -6, 1);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fff595';
    ctx.beginPath();
    ctx.moveTo(-5, 1);
    ctx.lineTo(2, -1);
    ctx.stroke();
    ctx.restore();
  }
}

function grass(ctx, terrain, time, wind, compact) {
  const turf = originalSurface('colinas');
  ctx.fillStyle = '#71932a';
  ctx.beginPath();
  for (let x = 35; x < WIDTH; x += compact ? 68 : 44) {
    const y = surface(terrain, x);
    if (y > surface(turf, x)) continue;
    const lean = wind * .9 + Math.sin(time * 2.5 + x) * (1 + Math.abs(wind) * .3);
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(x + i, y + 1);
      ctx.quadraticCurveTo(x + i, y - 3, x + lean + i * 5, y - (i ? 5 : 8));
      ctx.lineTo(x + i + 2, y + 1);
    }
  }
  ctx.fill();
}

function dust(ctx, terrain, time, drift, wind, count, canyon) {
  const direction = Math.sign(wind) || 1;
  ctx.strokeStyle = canyon ? '#ffdda4' : '#fff4bd';
  ctx.fillStyle = canyon ? '#894022' : '#fff8c7';
  for (let i = 0; i < count; i++) {
    const phase = i * 2.3 + time * 1.6;
    const x = wrap(40 + i * 113 + drift * (1 + .07 * i), WIDTH);
    const y = surface(terrain, x) - 12 - (i % 3) * 14 - Math.sin(phase) * 8;
    const length = direction * (10 + Math.abs(wind) * 4);
    ctx.globalAlpha = (.47 + .36 * Math.sin(phase)) * (wind ? 1 : .4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - length * .5, y + 4, x - length, y);
    ctx.stroke();
    ctx.fillRect(x + direction * 5, y - 2, 2.4, 1.8);
    ctx.fillRect(x, y + 5, 1.5, 1.5);
  }
  if (canyon) {
    for (const x of [163, 459]) {
      const t = wrap(time * .48 + x, 3);
      if (t > 1) continue;
      ctx.globalAlpha = .85 * Math.sin(t * Math.PI);
      ctx.fillRect(x + direction * 6 * t, surface(terrain, x) + 42 * t * t, 4, 3);
    }
  }
}

// Uma única mancha suave em memória evita filtros por quadro.
let mist;
function mistSprite() {
  if (!mist) {
    mist = document.createElement('canvas');
    mist.width = 160;
    mist.height = 64;
    const pen = mist.getContext('2d');
    const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, '#fffefa');
    glow.addColorStop(1, '#ffffff00');
    pen.scale(2.5, 1);
    pen.fillStyle = glow;
    pen.fillRect(0, 0, 64, 64);
  }
  return mist;
}

function driftingClouds(ctx, time, drift, offsetX, compact, haze) {
  const sprite = mistSprite();
  const count = compact ? 2 : 3;
  for (let i = 0; i < count; i++) {
    const width = 155 + i * 36;
    const x = wrap(100 + i * 270 + time * (3 + i) + drift * .12, WIDTH + width) - width;
    const y = (haze ? 121 : 38) + 23 * i + 3 * Math.sin(time * .48 + i);
    ctx.globalAlpha = haze ? .105 : .18;
    ctx.drawImage(sprite, x + offsetX * .45, y, width, haze ? 18 : 30);
  }
}

function vapor(ctx, time, drift, bridge) {
  const sprite = mistSprite();
  for (let i = 0; i < 3; i++) {
    const x = wrap(i * 292 + drift * .56 + time * 1.8 + 210, 880) - 120;
    const y = (bridge ? 222 : 132) + i * 26 + Math.sin(i + time * .65) * 5;
    ctx.globalAlpha = bridge ? .27 : .38;
    ctx.drawImage(sprite, x - 110, y, 220, 37);
    if (!bridge) ctx.drawImage(sprite, x - 60, y - 14, 115, 49);
  }
}

function waves(ctx, time, drift, terrain, sea, count) {
  ctx.strokeStyle = sea ? '#edffff' : '#ffe4a3';
  for (let i = 0; i < count; i++) {
    const phase = i * 3.5 + time * 1.8;
    const x = sea ? wrap(i * 193 + drift * .38 + 50, WIDTH) : 265 + wrap(i * 23 + drift * .18, 103);
    const y = (sea ? 199 + i % 4 * 14 : 273 + i % 5 * 5) + Math.sin(phase) * 2.3;
    if (surface(terrain, x) < y + 6) continue;
    ctx.globalAlpha = .48 + Math.cos(phase) * .36;
    const w = (sea ? 9 : 4) + 3 * Math.sin(phase);
    ctx.beginPath();
    ctx.moveTo(x - w, y + 1);
    ctx.quadraticCurveTo(x, y - 2, x + w, y);
    ctx.stroke();
    if (sea && i % 3 === 0) gleam(ctx, x, y, w * .42, '#ffffdf');
  }
}

function foam(ctx, time, drift) {
  ctx.strokeStyle = '#f3fffe';
  for (let i = 0; i < 5; i++) {
    const t = wrap(time * .32 + i * .63, 1);
    const x = wrap(115 + 137 * i + drift * .33, WIDTH);
    if (Math.abs(x - 320) < 80) continue;
    const y = 244 + t * 34;
    ctx.globalAlpha = .78 * Math.sin(t * Math.PI);
    ctx.beginPath();
    ctx.moveTo(x - 25, y);
    ctx.quadraticCurveTo(x - 10, y - 7, x, y - 3);
    ctx.quadraticCurveTo(x + 11, y + 1, x + 25, y - 2);
    ctx.stroke();
    ctx.fillStyle = '#dbfcff';
    ctx.fillRect(x - 12, y, 5, 1.6);
    ctx.fillRect(x + 8, y + 2, 2, 2);
  }
}

export function drawPennant(ctx, wind, time) {
  const wave = Math.sin(time * (2.3 + Math.abs(wind))) * 3;
  const length = wind ? 20 + Math.abs(wind) * 3 : 13;
  ctx.save();
  ctx.translate(MAPS.conves.mast.x, MAPS.conves.mast.y);
  ctx.scale(wind < 0 ? -1 : 1, 1);
  ctx.fillStyle = '#db2042';
  ctx.strokeStyle = '#9c2535';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * .5, 4 - wave, length, (wind ? 9 : 21) + wave);
  ctx.quadraticCurveTo(length * .5, 13 - wave, 0, 20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  gleam(ctx, 5, 9, 3.5, '#ffec96');
  ctx.restore();
}

function gulls(ctx, time, drift) {
  for (let i = 0; i < 3; i++) {
    const x = wrap(195 + i * 21 + time * 7 + drift * .55, WIDTH + 40) - 20;
    const y = 179 + Math.abs(1 - i) * 11 + Math.sin(time + i) * 4;
    const wing = 3.5 + Math.sin(time * 3 + i) * 3.4;
    ctx.save();
    ctx.translate(x, y);
    const size = .82 + i * .09;
    ctx.scale(size, size);
    ctx.fillStyle = '#70828c';
    ctx.beginPath();
    ctx.moveTo(-11, -wing);
    ctx.quadraticCurveTo(-7, -wing - 3, -2, -1);
    ctx.quadraticCurveTo(4, -wing - 4, 10, -wing - 1);
    ctx.quadraticCurveTo(5, -wing, 2, 1);
    ctx.quadraticCurveTo(-4, 2, -11, -wing);
    ctx.fill();
    ctx.fillStyle = '#e8ddbe';
    ctx.beginPath();
    ctx.ellipse(1, -.25, 3.5, 1.15, -.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function lights(ctx, terrain, time, drift, count, cave) {
  for (let i = 0; i < count; i++) {
    const phase = time * 1.6 + i * 3.6;
    const x = cave ? (i + .5) * WIDTH / count : 170 + wrap(i * 67 + drift * .26 + Math.sin(phase) * 9, 300);
    const y = cave ? surface(terrain, x) + 16 : 154 + i % 4 * 28 + 9 * Math.cos(phase);
    const brightness = .55 + .44 * Math.sin(phase);
    const color = cave ? (i % 2 ? '#86eeff' : '#d6a7ff') : '#ffe169';
    ctx.fillStyle = color;
    for (let r = 3; r > 0; r--) {
      ctx.globalAlpha = brightness * (r === 1 ? .74 : .15);
      ctx.beginPath();
      ctx.arc(x, y, r * r * (cave ? 2.5 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = brightness;
    gleam(ctx, x, y, cave ? 7 : 3.4, '#fffed7');
  }
}

function caveDrips(ctx, terrain, time) {
  ctx.fillStyle = '#b1efff';
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const x = 110 + i * 175;
    const height = surface(terrain, x) - 38;
    const t = wrap(time / (1.2 + i * .35) + i * .3, 1);
    if (t > .62 || height <= 0) continue;
    const fall = t / .62;
    const y = 35 + height * fall ** 2;
    ctx.moveTo(x + 1.1, y);
    ctx.ellipse(x, y, 1.1, 2.1, 0, 0, Math.PI * 2);
  }
  ctx.globalAlpha = .58;
  ctx.fill();
}

export function drawUpdraftLanterns(ctx, feature, time, compact) {
  const count = compact ? 3 : 5;
  const rise = 104;
  ctx.save();
  ctx.lineWidth = .9;
  for (let i = 0; i < count; i++) {
    const height = wrap(time * 18 + 26 + i * rise / count, rise);
    const fade = Math.min(1, height / 16, (rise - height) / 19);
    const lane = (i / (count - 1) - .5) * feature.width * .68;
    const x = feature.x + lane + Math.sin(time * 1.2 + i * 2) * 3;
    const y = feature.y + 49 - height;

    ctx.globalAlpha = fade * .24;
    ctx.fillStyle = '#ffd68b';
    ctx.beginPath();
    ctx.ellipse(x, y, 7, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = fade * .82;
    ctx.fillStyle = '#ffce83';
    ctx.strokeStyle = '#643d49';
    ctx.beginPath();
    ctx.roundRect(x - 3.5, y - 4.5, 7, 9, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a35547';
    ctx.fillRect(x - 2, y - 5, 4, 1.5);
    ctx.fillRect(x - 2, y + 3.5, 4, 1.5);
  }
  ctx.restore();
}

export function paintAir(ctx, arena, {time, drift, x = 0}, compact, quiet = false) {
  const {map, terrain, wind} = arena;
  const showPennant = map === 'conves' && arena.mapSeed != null;
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.4;
  const count = compact ? 5 : 8;
  if (map !== 'caverna') {
    driftingClouds(ctx, time, drift, x, compact, map === 'dunas' || map === 'canyon');
    ctx.globalAlpha = 1;
  }
  const feature = mapFeature(arena);
  if (feature?.kind === 'updraft') drawUpdraftLanterns(ctx, feature, time, compact || quiet);
  if (feature?.kind === 'tide') paintBeachTide(ctx, arena, feature, time, compact || quiet);
  if (feature?.kind === 'gust' && feature.active) {
    ctx.strokeStyle = '#fff5ce';
    ctx.globalAlpha = .58;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const left = 226 + wrap(time * 35 + i * 47, 180), y = 99 + i * 9;
      ctx.moveTo(left, y);
      ctx.lineTo(left + 24, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (map === 'colinas') {
    const rotation = time * (.38 + Math.abs(wind) * .24) * (wind < 0 ? -1 : 1);
    ctx.save();
    ctx.translate(124, 139);
    ctx.fillStyle = '#9d7953';
    ctx.fillRect(-3, 0, 6, 20);
    ctx.rotate(rotation);
    ctx.strokeStyle = '#f3d7a4';
    ctx.beginPath();
    ctx.moveTo(-8, 0); ctx.lineTo(8, 0);
    ctx.moveTo(0, -8); ctx.lineTo(0, 8);
    ctx.stroke();
    ctx.restore();
  }
  if (quiet) {
    if (map === 'caverna') lights(ctx, terrain, time, drift, 3, true);
    if (map === 'ponte' || map === 'ilhas') vapor(ctx, time, drift, map === 'ponte');
    if (map === 'lagoa' || map === 'praia' || map === 'conves') waves(ctx, time, drift, terrain, map !== 'lagoa', 4);
    if (showPennant) {
      ctx.globalAlpha = 1;
      drawPennant(ctx, wind, time);
    }
    ctx.restore();
    return;
  }
  switch (map) {
    case 'colinas':
      grass(ctx, terrain, time, wind, compact);
      leaves(ctx, time, drift, count, false);
      break;
    case 'dunas':
    case 'canyon':
      dust(ctx, terrain, time, drift, wind, count, map === 'canyon');
      break;
    case 'ilhas':
      vapor(ctx, time, drift, false);
      break;
    case 'ponte':
      vapor(ctx, time, drift, true);
      leaves(ctx, time, drift, count, true);
      break;
    case 'conves':
      gulls(ctx, time, drift);
      waves(ctx, time, drift, terrain, true, count * 2);
      ctx.globalAlpha = 1;
      if (showPennant) drawPennant(ctx, wind, time);
      break;
    case 'praia':
      waves(ctx, time, drift, terrain, true, count * 3);
      foam(ctx, time, drift);
      break;
    case 'caverna':
      lights(ctx, terrain, time, drift, count, true);
      caveDrips(ctx, terrain, time);
      break;
    case 'lagoa':
      waves(ctx, time, drift, terrain, false, count);
      lights(ctx, terrain, time, drift, count, false);
      break;
  }
  ctx.restore();
}
