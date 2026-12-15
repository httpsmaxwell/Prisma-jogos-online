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

function drawTile(ctx, image, index, x, y, unitX, unitY, size, alpha) {
  if (index < 0 || !image.naturalWidth || alpha <= 0) return;
  const width = size * unitX, height = size * unitY;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(image, index % 4 * cellSize + 1, Math.floor(index / 4) * cellSize + 1,
    cellSize - 2, cellSize - 2, x - width / 2, y - height / 2, width, height);
  ctx.restore();
}

export function paintWeaponArt(ctx, {weapon, point, elapsed, unitX, unitY, compact, phase, special}) {
  if (!point || elapsed < 0 || elapsed >= (phase === 'launch' ? 190 : 310)) return;
  const launch = phase === 'launch';
  const t = elapsed / (launch ? 190 : 310);
  const size = (launch ? 42 : compact ? 75 : 103) * (.68 + t * .55) * (special === 'pow' ? 1.12 : 1);
  drawTile(ctx, weaponArt, weaponKeys.indexOf(weapon), point[0], point[1] - (launch ? 0 : 9 * unitY),
    unitX, unitY, size, (1 - t) * (launch ? .60 : .83));
}

export function paintPowerArt(ctx, {special, x, y, elapsed, unitX = 1, unitY = 1, compact, charge = 0}) {
  const charging = special === 'charge';
  if (!charging && (elapsed < 0 || elapsed >= 330)) return;
  const t = charging ? charge : elapsed / 330;
  const size = charging ? 16 + charge * 22 : (compact ? 69 : 92) * (.68 + t * .45);
  drawTile(ctx, powerArt, powerKeys.indexOf(special), x, y, unitX, unitY, size,
    charging ? .28 + charge * .57 : .77 * (1 - t));
}
