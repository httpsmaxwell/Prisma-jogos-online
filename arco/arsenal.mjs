import {drawWeaponPowProjectile, drawWeaponPowWake, isWeaponPow} from './weapon-pow.mjs';

const profiles = {
  tijolo: {id: 'tijolo', shape: 'block', color: '#c96245', light: '#ffda9c', pitch: 185, wave: 'triangle'},
  cesto: {id: 'cesto', shape: 'fruit', color: '#d85969', light: '#ffedb0', pitch: 580, wave: 'sine'},
  ventosa: {id: 'ventosa', shape: 'cup', color: '#aa62ae', light: '#f5bfee', pitch: 330, wave: 'sine'},
  arcoiris: {id: 'arcoiris', shape: 'prism', color: '#38b7cb', light: '#f6b9f7', pitch: 800, wave: 'triangle'},
  trovao: {id: 'trovao', shape: 'bolt', color: '#ffc552', light: '#fff8d0', pitch: 440, wave: 'sawtooth'},
  kitmedico: {id: 'kitmedico', shape: 'cross', color: '#51bd98', light: '#c7ffe1', pitch: 500, wave: 'sine'},
  cometa: {id: 'cometa', shape: 'kite', color: '#e8798a', light: '#fff2a9', pitch: 590, wave: 'triangle'},
  sino: {id: 'sino', shape: 'bell', color: '#df9a53', light: '#fff0a0', pitch: 670, wave: 'sine'},
};

export const weaponProfile = id => Object.hasOwn(profiles, id) ? profiles[id] : profiles.tijolo;
const specials = {
  brisa: {color: '#b9fbff', label: 'Calmaria', notes: [340, 470]},
  duna: {color: '#ffa970', label: 'Escavação', notes: [170, 95]},
  casca: {color: '#aaf7a1', label: 'Casulo', notes: [270, 540]},
  salto: {color: '#e2adff', label: 'Impulso', notes: [290, 630]},
  lumo: {color: '#ffd373', label: 'Pulso', notes: [260, 380]},
  nevoa: {color: '#b5adff', label: 'Contravento', notes: [520, 340]},
  pow: {color: '#ffe080', label: 'POW', notes: [110, 240]},
  duplo: {color: '#b7ddff', label: 'Tiro Duplo', notes: [350, 350]},
  triplo: {color: '#9ed3ff', label: 'Rajada Tripla', notes: [260, 350, 440]},
  leque: {color: '#a6eee1', label: 'Tiro em Leque', notes: [410, 490, 580]},
  tiroForte: {color: '#ffc173', label: 'Dano +20%'},
  ...Object.fromEntries([10, 30, 40, 50].map(bonus => ['dano' + bonus, {
    color: '#ffc173', label: 'Dano +' + bonus + '%',
  }])),
  reparo: {color: '#a0f4cc', label: 'Reparo', notes: [420, 630]},
};
export const specialProfile = id => Object.hasOwn(specials, id) ? specials[id] : null;

const spectrum = ['#ed736f', '#ffce63', '#80e2bd', '#8bcafb', '#e5a7ff'];

const weaponArt = new Map();
const projectileArt = new Map();

export function weaponArtUrl(id) {
  return new URL('./art/weapon-' + (Object.hasOwn(profiles, id) ? id : 'tijolo') + '.png', import.meta.url).href;
}

export function loadWeaponArt(onReady) {
  for (const id of Object.keys(profiles)) {
    const image = new Image();
    image.onload = () => { weaponArt.set(id, image); onReady(); };
    image.src = weaponArtUrl(id);
    const proj = new Image();
    proj.onload = () => { projectileArt.set(id, proj); onReady(); };
    proj.src = new URL('./art/proj-' + id + '.png', import.meta.url).href;
  }
}

export function drawEquippedWeapon(ctx, id, angle, pull = 0) {
  if ((id === 'cometa' || id === 'sino') && !weaponArt.has(id)) {
    const profile = weaponProfile(id);
    ctx.save();
    ctx.translate(15, -17);
    ctx.rotate(-angle * Math.PI / 180);
    ctx.translate(-pull, 0);
    ctx.fillStyle = profile.color;
    ctx.strokeStyle = '#24303b';
    ctx.beginPath();
    ctx.roundRect(-4, -4, 20, 8, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = profile.light;
    ctx.beginPath();
    ctx.ellipse(15, 0, 4, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return true;
  }
  const image = weaponArt.get(id) || weaponArt.get('tijolo');
  if (!image) return false;
  const width = 30;
  const height = width * image.naturalHeight / image.naturalWidth;
  ctx.save();
  ctx.translate(10, -17);
  ctx.rotate(-angle * Math.PI / 180);
  ctx.translate(-pull, 0);
  ctx.drawImage(image, -5, -height * .54, width, height);
  ctx.restore();
  return true;
}

export function flightDuration(points) {
  return Math.max(780, Math.min(2380, 510 + points.length * 19));
}

function trailStart(path, end, point, unitX, unitY, distance, samples) {
  const first = Math.max(0, end - samples);
  let previous = point;
  for (let i = end; i >= first; i--) {
    const current = path[i];
    const dx = current[0] - previous[0], dy = current[1] - previous[1];
    const length = Math.hypot(dx / unitX, dy / unitY);
    if (length > distance) {
      const t = distance / length;
      return {index: i, point: [previous[0] + dx * t, previous[1] + dy * t]};
    }
    distance -= length;
    previous = current;
  }
  return {index: first, point: previous};
}

function drawBoltWake(ctx, profile, path, end, point, unitX, unitY, special, compact, trail) {
  const {index: start, point: startPoint} = trail;
  ctx.save();
  ctx.scale(unitX, unitY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(startPoint[0] / unitX, startPoint[1] / unitY);
  for (let i = start; i <= end; i++) {
    const [x, y] = i === start ? startPoint : path[i];
    const [nextX, nextY] = i === end ? point : path[i + 1];
    const dx = (nextX - x) / unitX;
    const dy = (nextY - y) / unitY;
    const length = Math.hypot(dx, dy);
    if (length < .5) continue;
    const offset = Math.min(length * .35, compact ? 2.8 : 4.6) * (i % 2 ? -1 : 1);
    ctx.lineTo(x / unitX + dx * .48 - dy / length * offset,
      y / unitY + dy * .48 + dx / length * offset);
    ctx.lineTo(nextX / unitX, nextY / unitY);
  }
  ctx.strokeStyle = '#2f3e76';
  ctx.lineWidth = special === 'pow' ? 6 : 4.5;
  ctx.globalAlpha = .72;
  ctx.stroke();
  ctx.strokeStyle = specialProfile(special)?.color ?? profile.light;
  ctx.lineWidth = compact ? 2.1 : 1.8;
  ctx.globalAlpha = .96;
  ctx.stroke();
  ctx.restore();
}

function drawWakeMark(ctx, shape, x, y, size, dx, dy) {
  if (shape === 'block') {
    ctx.rect(x - size, y - size, size * 2, size * 2);
  } else if (shape === 'fruit') {
    ctx.moveTo(x + size, y);
    ctx.ellipse(x, y, size, size * .62, 0, 0, Math.PI * 2);
  } else if (shape === 'cross') {
    ctx.moveTo(x - size, y); ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size); ctx.lineTo(x, y + size);
  } else {
    // Suction cups trail narrow rings. Bells leave wider wavefronts.
    const bell = shape === 'bell';
    const radius = size * (bell ? 1.7 : 1.2);
    const start = bell ? Math.PI * .25 : 0;
    const angle = Math.atan2(dy, dx);
    const along = radius * .52 * Math.cos(start), across = radius * Math.sin(start);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    ctx.moveTo(x + along * cos - across * sin, y + along * sin + across * cos);
    ctx.ellipse(x, y, radius * .52, radius, angle, start, bell ? Math.PI * 1.75 : Math.PI * 2);
  }
}

function drawRibbon(ctx, path, trail, end, point, unitX, unitY, compact, prism, profile) {
  const {index: start, point: startPoint} = trail;
  const bands = prism ? (compact ? 3 : 5) : 1;
  for (let band = 0; band < bands; band++) {
    const offset = (band - (bands - 1) / 2) * 2.7;
    ctx.beginPath();
    for (let i = start; i <= end + 1; i++) {
      const [x, y] = i === start ? startPoint : i === end + 1 ? point : path[i];
      const taper = (end + 1 - i) / (end + 1 - start);
      const wave = prism ? offset : (i % 2 ? -1 : 1) * 4;
      const px = x / unitX, py = y / unitY + taper * wave;
      if (i === start) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = '#293044';
    ctx.lineWidth = prism ? 3.3 : 4.6;
    ctx.stroke();
    ctx.strokeStyle = prism ? spectrum[compact ? band * 2 : band] : profile.light;
    ctx.lineWidth = prism ? compact ? 2 : 1.6 : 2.5;
    ctx.stroke();
  }
}

const trailWidths = {block: 3, fruit: 2.4, cup: 2, cross: 2.6, bell: 1.8};

function drawTrailBody(ctx, path, trail, end, point, unitX, unitY, profile, compact, powered) {
  const {index: start, point: startPoint} = trail;
  const width = trailWidths[profile.shape];
  ctx.beginPath();
  ctx.moveTo(startPoint[0] / unitX, startPoint[1] / unitY);
  for (let i = start + 1; i <= end; i++) ctx.lineTo(path[i][0] / unitX, path[i][1] / unitY);
  ctx.lineTo(point[0] / unitX, point[1] / unitY);
  ctx.strokeStyle = '#293044';
  ctx.lineWidth = width + (powered ? 3 : 2);
  ctx.globalAlpha = .56;
  ctx.stroke();
  ctx.strokeStyle = powered ? '#ffe6a4' : compact ? profile.light : profile.color;
  ctx.lineWidth = width + (powered ? 1.1 : 0);
  ctx.globalAlpha = .86;
  ctx.stroke();
  if (compact) return;
  ctx.strokeStyle = profile.light;
  ctx.lineWidth = .9;
  ctx.globalAlpha = .8;
  ctx.stroke();
}

export function drawShotWake(ctx, profile, path, index, point, unitX, unitY, special, {compact = false} = {}) {
  const end = Math.floor(index);
  const powered = special === 'pow';
  if (isWeaponPow(profile.id, special)) {
    drawWeaponPowWake(ctx, profile.id, path, end, point, unitX, unitY, compact);
    return;
  }
  const trail = trailStart(path, end, point, unitX, unitY, compact ? 56 : 84, compact ? 6 : powered ? 9 : 7);
  if (profile.shape === 'bolt') {
    drawBoltWake(ctx, profile, path, end, point, unitX, unitY, special, compact, trail);
    return;
  }
  const {index: start, point: startPoint} = trail;
  if (start === end && point[0] === startPoint[0] && point[1] === startPoint[1]) return;
  ctx.save();
  ctx.scale(unitX, unitY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = .85;
  const {shape} = profile;
  if (powered && (shape === 'prism' || shape === 'kite')) {
    // Keep a fine warm streak behind the weapon's own trail, including on small screens.
    ctx.beginPath();
    ctx.moveTo(startPoint[0] / unitX, startPoint[1] / unitY);
    for (let i = start + 1; i <= end; i++) ctx.lineTo(path[i][0] / unitX, path[i][1] / unitY);
    ctx.lineTo(point[0] / unitX, point[1] / unitY);
    ctx.strokeStyle = '#684934';
    ctx.lineWidth = compact ? 4 : 7;
    ctx.globalAlpha = .54;
    ctx.stroke();
    ctx.strokeStyle = '#ffe6a4';
    ctx.lineWidth = compact ? 1.5 : 2.5;
    ctx.globalAlpha = .85;
    ctx.stroke();
  }
  if (shape === 'prism' || shape === 'kite') {
    drawRibbon(ctx, path, trail, end, point, unitX, unitY, compact, shape === 'prism', profile);
  } else {
    drawTrailBody(ctx, path, trail, end, point, unitX, unitY, profile, compact, powered);
    const filled = shape === 'block' || shape === 'fruit';
    ctx.globalAlpha = .86;
    ctx.beginPath();
    const spacing = compact ? 3 : 2;
    for (let i = end - 1; i > start; i -= spacing) {
      const [x, y] = path[i];
      const [nextX, nextY] = path[i + 1];
      const size = 1.3 + (powered ? 3.2 : compact ? 2.7 : 2.3) * (i - start) / (end - start);
      drawWakeMark(ctx, shape, x / unitX, y / unitY, size, (nextX - x) / unitX, (nextY - y) / unitY);
    }
    ctx.strokeStyle = '#293044';
    ctx.lineWidth = filled ? 1.6 : 4.1;
    ctx.stroke();
    if (filled) {
      ctx.fillStyle = profile.light;
      ctx.fill();
    } else {
      ctx.strokeStyle = profile.light;
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawMuzzle(ctx, {origin, direction, angle, elapsed, profile, special, unitX, unitY,
  compact = false}) {
  const powered = special === 'pow';
  const duration = powered ? 270 : 190;
  if (elapsed < 0 || elapsed >= duration) return;
  const progress = elapsed / duration;
  const fade = 1 - progress;
  ctx.save();
  ctx.translate(...origin);
  ctx.scale(unitX, unitY);
  const radians = angle * Math.PI / 180;
  ctx.rotate(Math.atan2(-Math.sin(radians) / unitY, direction * Math.cos(radians) / unitX));
  const radius = (powered ? 11 : 7) + progress * (powered ? 20 : 11);
  ctx.beginPath();
  ctx.ellipse(4, 0, radius * .4, radius, 0, -Math.PI * .78, Math.PI * .78);
  ctx.lineWidth = powered ? 3 : 1.75;
  ctx.strokeStyle = powered ? '#ffe6a4' : profile.color;
  ctx.globalAlpha = fade * .75;
  ctx.stroke();

  if (special === 'leque') {
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(2, 0);
      ctx.lineTo(15 + progress * 12, side * (7 + progress * 12));
    }
    ctx.strokeStyle = '#a6eee1';
    ctx.stroke();
  } else if (special === 'triplo' || special === 'duplo') {
    ctx.beginPath();
    ctx.ellipse(8, 0, radius * .46, radius * .7, 0, -Math.PI * .65, Math.PI * .65);
    ctx.strokeStyle = specialProfile(special).color;
    ctx.stroke();
  }

  const tip = (powered ? 30 : 18) * fade;
  ctx.fillStyle = profile.light;
  ctx.globalAlpha = fade * .86;
  ctx.beginPath();
  ctx.moveTo(-3, 0);
  ctx.lineTo(4, -radius * .28 * fade);
  ctx.lineTo(tip, 0);
  ctx.lineTo(4, radius * .28 * fade);
  ctx.closePath();
  ctx.fill();

  if (compact) {
    ctx.restore();
    return;
  }
  const count = powered ? 3 : 2;
  ctx.beginPath();
  for (let i = -count; i <= count; i++) {
    const x = 8 + progress * (powered ? 28 : 18) - Math.abs(i) * 2.5;
    const y = i * (3 + progress * 6);
    const size = 1.5 + fade;
    drawWakeMark(ctx, profile.shape, x, y, size, 1, 0);
  }
  ctx.strokeStyle = profile.light;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function drawProjectile(ctx, profile, point, tail, unitX, unitY, special, elapsed, {compact = false} = {}) {
  if (isWeaponPow(profile.id, special)) {
    drawWeaponPowProjectile(ctx, profile.id, point, tail, unitX, unitY, elapsed, compact);
    return;
  }
  const [x, y] = point;
  const [tx, ty] = tail;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  const angle = Math.atan2((y - ty) / unitY, (x - tx) / unitX);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (special === 'pow') {
    // Draw separated shoulders so the tinted shell never covers the sprite.
    ctx.beginPath();
    ctx.ellipse(-2, 0, 23, 18, 0, .7, 2.55);
    ctx.moveTo(-2 + 23 * Math.cos(3.73), 18 * Math.sin(3.73));
    ctx.ellipse(-2, 0, 23, 18, 0, 3.73, 5.58);
    ctx.strokeStyle = profile.color;
    ctx.globalAlpha = .84;
    ctx.lineWidth = compact ? 3 : 5;
    ctx.stroke();
    ctx.strokeStyle = profile.light;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (profile.shape === 'bolt') {
    ctx.globalAlpha = .76;
    ctx.strokeStyle = profile.light;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-30, 2); ctx.lineTo(-21, -3); ctx.lineTo(-18, 2); ctx.lineTo(-7, -2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const sprite = projectileArt.get(profile.id);
  if (sprite) {
    const size = special === 'pow' && !compact ? 48 : 42;
    if (profile.id === 'tijolo') ctx.rotate((elapsed || 0) * .008);
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
    ctx.restore();
    return;
  }
  ctx.scale(1.45, 1.45);
  const effect = specialProfile(special);
  if (effect) {
    ctx.strokeStyle = effect.color;
    ctx.lineWidth = special === 'pow' ? 3 : 1.5;
    ctx.beginPath();
    ctx.ellipse(-3, 0, 12, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (profile.shape === 'block') ctx.rotate(elapsed / 110);
  ctx.fillStyle = profile.color;
  ctx.strokeStyle = '#24303b';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  switch (profile.shape) {
    case 'block':
      ctx.roundRect(-6, -3.5, 12, 7, 1);
      break;
    case 'fruit':
      for (const [cx, cy] of [[-4, 3], [0, -3], [5, 2]]) {
        ctx.moveTo(cx + 3.25, cy);
        ctx.arc(cx, cy, 3.25, 0, 2 * Math.PI);
      }
      break;
    case 'cup':
      ctx.moveTo(5, -6); ctx.quadraticCurveTo(-7, -5, -5, 0); ctx.quadraticCurveTo(-7, 5, 5, 6);
      break;
    case 'prism':
      ctx.moveTo(8, 0); ctx.lineTo(-2, -6); ctx.lineTo(-6, 0); ctx.lineTo(-2, 6);
      break;
    case 'bolt':
      ctx.moveTo(-8, -4); ctx.lineTo(1, -5); ctx.lineTo(-1, -1); ctx.lineTo(8, -1);
      ctx.lineTo(-1, 6); ctx.lineTo(1, 1);
      break;
    case 'cross':
      ctx.moveTo(-2, -6); ctx.lineTo(2, -6); ctx.lineTo(2, -2); ctx.lineTo(6, -2);
      ctx.lineTo(6, 2); ctx.lineTo(2, 2); ctx.lineTo(2, 6); ctx.lineTo(-2, 6);
      ctx.lineTo(-2, 2); ctx.lineTo(-6, 2); ctx.lineTo(-6, -2); ctx.lineTo(-2, -2);
      break;
    case 'kite':
      ctx.moveTo(9, 0); ctx.lineTo(0, -7); ctx.lineTo(-8, 0); ctx.lineTo(0, 7);
      break;
    case 'bell':
      ctx.moveTo(5, -6); ctx.quadraticCurveTo(6, 0, 5, 6);
      ctx.lineTo(1, 6); ctx.quadraticCurveTo(1, 4, -4, 3);
      ctx.quadraticCurveTo(-7, 0, -4, -3); ctx.quadraticCurveTo(1, -4, 1, -6);
      break;
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (profile.shape === 'block' || profile.shape === 'prism') {
    ctx.strokeStyle = profile.light;
    ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.stroke();
  }
  ctx.restore();
}
