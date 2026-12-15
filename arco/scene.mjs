import {HEIGHT, WIDTH} from './game.mjs';

function oval(ctx, x, y, width, height, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, width, height, rotation, 0, Math.PI * 2);
  ctx.fill();
}

function drawSun(ctx) {
  const x = 320;
  const y = 67;
  ctx.fillStyle = '#f7ce77';
  oval(ctx, x, y, 39, 39);
  ctx.fillStyle = '#e99e35';
  oval(ctx, x, y, 29, 29);
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    oval(ctx, x + Math.cos(angle) * 47, y + Math.sin(angle) * 47, 5, 1.8, angle);
  }
}

function drawCloud(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff5da';
  ctx.beginPath();
  ctx.moveTo(-72, 8);
  ctx.bezierCurveTo(-67, -4, -55, -11, -42, -7);
  ctx.bezierCurveTo(-46, -45, 4, -43, 16, -16);
  ctx.bezierCurveTo(29, -27, 48, -20, 52, -8);
  ctx.bezierCurveTo(73, -12, 81, 3, 79, 8);
  ctx.quadraticCurveTo(3, 26, -72, 8);
  ctx.fill();
  ctx.restore();
}

function drawHills(ctx) {
  ctx.fillStyle = '#d2d8a0';
  ctx.beginPath();
  ctx.moveTo(0, 219);
  ctx.bezierCurveTo(124, 158, 175, 147, 252, 192);
  ctx.bezierCurveTo(390, 262, 507, 117, WIDTH, 169);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.fill();

  ctx.fillStyle = '#a8bf84';
  ctx.beginPath();
  ctx.moveTo(0, 239);
  ctx.bezierCurveTo(95, 168, 151, 182, 214, 227);
  ctx.bezierCurveTo(340, 300, 499, 158, WIDTH, 224);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.fill();
}

function traceGround(ctx, terrain) {
  ctx.beginPath();
  ctx.moveTo(0, terrain[0]);
  for (let i = 1; i < terrain.length; i++) ctx.lineTo(i * 4, terrain[i]);
}

function drawGround(ctx, terrain) {
  ctx.save();
  traceGround(ctx, terrain);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#996849';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  traceGround(ctx, terrain);
  ctx.strokeStyle = '#abb65d';
  ctx.lineWidth = 24;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // The blades and the pebbles follow the current surface, including new craters.
  for (let column = 3; column < terrain.length - 2; column += 3) {
    const x = column * 4;
    const y = terrain[column];
    ctx.fillStyle = '#72844b';
    oval(ctx, x, y + 7, 1.1, 2.4, column % 2 ? -.5 : .6);
    ctx.fillStyle = column % 2 ? '#b48055' : '#785641';
    oval(ctx, x + 2, y + 18 + column % 17, 1.5 + column % 3, 1.2, .2);
  }
  ctx.restore();

  traceGround(ctx, terrain);
  ctx.strokeStyle = '#4e653e';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

export function drawLandscape(ctx, terrain) {
  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, '#f6dfa1');
  sky.addColorStop(.75, '#fff0c9');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  drawSun(ctx);
  drawCloud(ctx, 102, 92, .95);
  drawCloud(ctx, 502, 77, .82);
  drawCloud(ctx, 423, 148, .42);
  drawCloud(ctx, 216, 154, .48);
  drawHills(ctx);
  drawGround(ctx, terrain);
  ctx.restore();
}

export function drawFighterBadge(ctx, {x, y, name, life, active, seat}) {
  ctx.save();
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const health = Math.min(100, Math.max(0, life));
  const width = Math.max(77, Math.min(148, ctx.measureText(name).width + 18));
  const left = Math.min(WIDTH - width - 4, Math.max(4, x - width / 2));
  const top = Math.max(4, y - 82);
  ctx.fillStyle = '#25332d';
  ctx.beginPath();
  ctx.roundRect(left, top, width, 27, 7);
  ctx.fill();
  if (active) {
    ctx.strokeStyle = '#ffe294';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.fillStyle = '#fff3d5';
  ctx.fillText(name, left + width / 2, top + 8.5, width - 12);

  const barLeft = left + 8;
  const barWidth = width - 16;
  ctx.fillStyle = '#556259';
  ctx.fillRect(barLeft, top + 18, barWidth, 4);
  ctx.fillStyle = seat ? '#f09b67' : '#8cc8ab';
  ctx.fillRect(barLeft, top + 18, barWidth * health / 100, 4);
  ctx.restore();
}
