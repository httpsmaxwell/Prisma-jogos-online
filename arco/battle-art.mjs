const cellSize = 96;
const weaponKeys = ['tijolo', 'cesto', 'ventosa', 'arcoiris', 'trovao', 'kitmedico', 'cometa', 'sino'];
const powerKeys = ['brisa', 'duna', 'casca', 'salto', 'lumo', 'nevoa', 'saltoVento', 'charge'];

function loadAtlas(name) {
  const image = new Image();
  image.src = new URL('./art/fx-' + name + '-atlas.png', import.meta.url).href;
  return image;
}

const weaponArt = loadAtlas('weapon');
const powerArt = loadAtlas('power');

function drawTile(ctx, image, index, x, y, unitX, unitY, size, alpha, columns = 4, cell = cellSize) {
  if (index < 0 || !image.naturalWidth || alpha <= 0) return;
  const width = size * unitX, height = size * unitY;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(image, index % columns * cell + 1, Math.floor(index / columns) * cell + 1,
    cell - 2, cell - 2, x - width / 2, y - height / 2, width, height);
  ctx.restore();
  return true;
}

const eventArt = new Image();
eventArt.src = new URL('./art/fx-combat-atlas.webp', import.meta.url).href;
const flightArt = new Image();
flightArt.src = new URL('./art/fx-flight-atlas.webp', import.meta.url).href;
const gestureArt = new Image();
gestureArt.src = new URL('./art/fx-weapon-gesture-atlas.webp', import.meta.url).href;
const readoutArt = new Image();
readoutArt.src = new URL('./art/fx-readout-atlas.webp', import.meta.url).href;
const eventKeys = ['contact', 'blast', 'smoke', 'prism', 'lightning', 'knockout',
  'shield', 'heal', 'wind', 'portal', 'aura', 'spread',
  'chest', 'chest-open', 'fall', 'victory', 'defeat', 'draw'];

// The art stays within the small fighter canvas during charge and uses the regular flight frames on release.
const chargeShape = [
  [1, .8, -.20], [.9, 1.05, .35], [.78, 1.17, 0], [1, 1, .65],
  [1.12, .92, .24], [1, 1, 0], [1.13, .8, -.65], [.93, 1.12, .14],
];

export function paintWeaponGesture(ctx, {weapon, x, y, facing, angle, unitX = 1, unitY = 1,
  charge = 0, elapsed = 0, compact}) {
  const index = weaponKeys.indexOf(weapon);
  if (index < 0 || !gestureArt.naturalWidth || (!charge && (elapsed < 0 || elapsed >= 245))) return false;
  const [stretch, height, twist] = chargeShape[index];
  const age = charge || elapsed / 245;
  const size = charge ? (compact ? 18 : 20) + charge * (compact ? 15 : 17)
    : (compact ? 46 : 60) * (.62 + age * .53);
  const radians = angle * Math.PI / 180;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * unitX, unitY);
  ctx.rotate(-radians + (charge ? twist * age : 0));
  if (charge) ctx.scale(stretch, height);
  const drawn = drawTile(ctx, gestureArt, index + (charge ? 0 : 8), charge ? 0 : size * .24, 0,
    1, 1, size, charge ? .62 + age * .36 : Math.min(1, (1 - age) * 1.65), 8, 80);
  ctx.restore();
  return drawn;
}

export function paintCombatArt(ctx, key, x, y, {unitX = 1, unitY = 1, size, alpha = 1} = {}) {
  return drawTile(ctx, eventArt, eventKeys.indexOf(key), x, y, unitX, unitY, size, alpha, 6, 112);
}

export function paintImpactReadout(ctx, {key, label, x, y, unitX, unitY, elapsed}) {
  if (elapsed < 0 || elapsed > 710) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.globalAlpha *= Math.min(1, (710 - elapsed) / 190);
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const width = ctx.measureText(label).width + 32;
  ctx.fillStyle = '#182725f2';
  ctx.strokeStyle = '#b6c8b1';
  ctx.beginPath();
  ctx.roundRect(-width / 2, -12, width, 24, 6);
  ctx.fill();
  ctx.stroke();
  drawTile(ctx, readoutArt, key, -width / 2 + 13, 0, 1, 1, 21, 1, 4, 56);
  ctx.fillStyle = '#fff2ca';
  ctx.textAlign = 'left';
  ctx.fillText(label, -width / 2 + 25, 0);
  ctx.restore();
}

export function paintCombatImpact(ctx, {point, elapsed, unitX, unitY, profile, special, damage, compact}) {
  if (!point || elapsed < 0 || elapsed >= 430) return;
  const [x, y] = point;
  const intense = special === 'pow' || damage >= 24;
  const start = Math.min(1, elapsed / (compact ? 400 : 260));
  const shape = profile.id === 'trovao' ? 'lightning' : profile.id === 'arcoiris' ? 'prism' : intense ? 'blast' : 'contact';
  const size = (compact ? 76 : 82) * (intense ? 1.25 : 1) * (.84 + start * .2);
  paintCombatArt(ctx, shape, x, y - 12 * unitY, {unitX, unitY, size, alpha: .94 * Math.min(1, (1 - start) * 1.5)});
  if (compact || elapsed < 75) return;
  const smoke = (elapsed - 75) / 355;
  paintCombatArt(ctx, 'smoke', x, y - (12 + smoke * 21) * unitY,
    {unitX, unitY, size: 54 + smoke * 34, alpha: Math.min(smoke * 4, 1 - smoke) * .66});
}

export function paintFlightArt(ctx, {weapon, point, tail, elapsed, unitX, unitY, compact, special}) {
  if (!flightArt.naturalWidth || elapsed < 20) return;
  const index = weaponKeys.indexOf(weapon);
  if (index < 0) return;
  const dx = (point[0] - tail[0]) / unitX;
  const dy = (point[1] - tail[1]) / unitY;
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return;
  const width = Math.min(compact ? 52 : 64, 36 + distance * 2.8) * (special === 'pow' ? 1.3 : 1);
  const height = width * .46;
  ctx.save();
  ctx.translate(...point);
  ctx.scale(unitX, unitY);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.globalAlpha *= (compact ? .88 : .8) * Math.min(1, (elapsed - 20) / 70);
  ctx.drawImage(flightArt, index % 4 * 136, Math.floor(index / 4) * 64, 136, 64,
    -width - 4, -height / 2, width, height);
  ctx.restore();
}

export function paintWeaponArt(ctx, {weapon, point, elapsed, unitX, unitY, compact, special}) {
  if (!point || elapsed < 0 || elapsed >= 310) return;
  const t = elapsed / 310;
  const size = (compact ? 75 : 103) * (.68 + t * .55) * (special === 'pow' ? 1.12 : 1);
  drawTile(ctx, weaponArt, weaponKeys.indexOf(weapon), point[0], point[1] - 9 * unitY,
    unitX, unitY, size, (1 - t) * .83);
}

export function paintPowerArt(ctx, {special, x, y, elapsed, unitX = 1, unitY = 1, compact, charge = 0}) {
  const charging = special === 'charge';
  if (!charging && (elapsed < 0 || elapsed >= 330)) return;
  const t = charging ? charge : elapsed / 330;
  const size = charging ? 16 + charge * 22 : (compact ? 69 : 92) * (.68 + t * .45);
  drawTile(ctx, powerArt, powerKeys.indexOf(special), x, y, unitX, unitY, size,
    charging ? .28 + charge * .57 : .77 * (1 - t));
}
