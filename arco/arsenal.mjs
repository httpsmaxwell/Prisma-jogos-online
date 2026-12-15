const profiles = {
  tijolo: {shape: 'block', color: '#c96245', light: '#ffda9c', pitch: 185, end: 58, wave: 'triangle', length: .21},
  cesto: {shape: 'fruit', color: '#d85969', light: '#ffedb0', pitch: 580, end: 235, wave: 'sine', length: .23},
  ventosa: {shape: 'cup', color: '#aa62ae', light: '#f5bfee', pitch: 330, end: 92, wave: 'sine', length: .18},
  arcoiris: {shape: 'prism', color: '#38b7cb', light: '#f6b9f7', pitch: 800, end: 380, wave: 'triangle', length: .27},
  trovao: {shape: 'bolt', color: '#ffc552', light: '#fff8d0', pitch: 440, end: 70, wave: 'sawtooth', length: .16},
  kitmedico: {shape: 'cross', color: '#51bd98', light: '#c7ffe1', pitch: 500, end: 730, wave: 'sine', length: .23},
};

export const weaponProfile = id => Object.hasOwn(profiles, id) ? profiles[id] : profiles.tijolo;
const weaponArt = new Map();

export function weaponArtUrl(id) {
  return new URL('./art/weapon-' + (Object.hasOwn(profiles, id) ? id : 'tijolo') + '.png', import.meta.url).href;
}

export function loadWeaponArt(onReady) {
  for (const id of Object.keys(profiles)) {
    const image = new Image();
    image.onload = () => { weaponArt.set(id, image); onReady(); };
    image.src = weaponArtUrl(id);
  }
}

export function drawEquippedWeapon(ctx, id, angle) {
  const image = weaponArt.get(id) || weaponArt.get('tijolo');
  if (!image) return false;
  const width = 30;
  const height = width * image.naturalHeight / image.naturalWidth;
  ctx.save();
  ctx.translate(10, -17);
  ctx.rotate(-angle * Math.PI / 180);
  ctx.drawImage(image, -5, -height * .54, width, height);
  ctx.restore();
  return true;
}

export function flightDuration(points) {
  return Math.max(620, Math.min(2000, 420 + points.length * 16));
}

export function drawProjectile(ctx, profile, point, tail, unitX, unitY) {
  const [x, y] = point;
  const [tx, ty] = tail;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  const angle = Math.atan2((y - ty) / unitY, (x - tx) / unitX);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = .72;
  ctx.strokeStyle = profile.light;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.lineTo(-6, 0);
  ctx.stroke();
  ctx.globalAlpha = 1;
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
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
