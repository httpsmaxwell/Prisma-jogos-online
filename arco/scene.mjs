import {HEIGHT, WIDTH, bridgeBottom, bridgeSpans, islandDepth, islandSpans} from './game.mjs';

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

const MAP_THEMES = {
  colinas: {skyTop: '#f6dfa1', skyBottom: '#fff0c9', ground: '#996849', edge: '#4e653e', band: '#abb65d'},
  dunas: {skyTop: '#f9d4a7', skyBottom: '#fdebd0', ground: '#c9975b', edge: '#8b5e2b', band: '#e2b679'},
  ilhas: {skyTop: '#79a5cb', skyBottom: '#deebe7', ground: '#746755', edge: '#355944', band: '#a9b86f'},
  conves: {skyTop: '#d7ecfa', skyBottom: '#f2f9ff', ground: '#8d5b3a', edge: '#4e311d', band: '#b37a52'},
  praia: {skyTop: '#d4f1f9', skyBottom: '#f4fcff', ground: '#dec089', edge: '#a6844c', band: '#edd4a4'},
  caverna: {skyTop: '#262b40', skyBottom: '#3a415c', ground: '#4f556e', edge: '#89a7d6', band: '#64748b'},
  canyon: {skyTop: '#d49a73', skyBottom: '#fff0c4', ground: '#a2593e', edge: '#653e32', band: '#da9a5d'},
  lagoa: {skyTop: '#544571', skyBottom: '#c995a2', ground: '#62677f', edge: '#b6c9ae', band: '#839b96'},
  ponte: {skyTop: '#afd5d9', skyBottom: '#6a9e9d', ground: '#996847', edge: '#503529', band: '#e0b77d'},
};
export const groundColor = map => (MAP_THEMES[map] || MAP_THEMES.colinas).ground;

function drawGround(ctx, terrain, theme = MAP_THEMES.colinas) {
  ctx.save();
  traceGround(ctx, terrain);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = theme.ground;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  traceGround(ctx, terrain);
  ctx.strokeStyle = theme.band;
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
  ctx.strokeStyle = theme.edge;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawIslandSurface(ctx, terrain, first, last, offset = 0) {
  ctx.beginPath();
  ctx.moveTo(first * 4, terrain[first] + offset);
  for (let column = first + 1; column <= last; column++) {
    ctx.lineTo(column * 4, terrain[column] + offset);
  }
}

function drawIsland(ctx, terrain, first, last, theme) {
  ctx.save();
  drawIslandSurface(ctx, terrain, first, last);
  for (let column = last; column >= first; column--) {
    ctx.lineTo(column * 4, islandDepth(terrain, first, last, column));
  }
  ctx.closePath();
  ctx.fillStyle = theme.ground;
  ctx.fill();
  ctx.clip();

  // Alternating facets give the hanging rock volume without obscuring the ground line.
  for (let column = first; column < last; column += 6) {
    const right = Math.min(last, column + 6);
    const tip = Math.min(last, Math.max(first, column + (column % 2 ? 2 : 6)));
    ctx.beginPath();
    ctx.moveTo(column * 4, terrain[column]);
    ctx.lineTo(right * 4, terrain[right]);
    ctx.lineTo(tip * 4, islandDepth(terrain, first, last, tip));
    ctx.closePath();
    ctx.fillStyle = column % 4 < 2 ? '#998773' : '#514d49';
    ctx.fill();
  }
  drawIslandSurface(ctx, terrain, first, last, 4);
  ctx.strokeStyle = theme.band;
  ctx.lineWidth = 15;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  drawIslandSurface(ctx, terrain, first, last);
  ctx.strokeStyle = theme.edge;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  for (let column = first + 3; column < last - 1; column += 5) {
    ctx.fillStyle = '#c4d687';
    oval(ctx, column * 4, terrain[column] + 5, 2.2, 1.2, -.45);
  }
}

function drawSkyIslands(ctx, terrain, theme) {
  ctx.save();
  ctx.globalAlpha = .45;
  drawCloud(ctx, 45, 210, .82);
  drawCloud(ctx, 226, 248, .95);
  drawCloud(ctx, 414, 261, 1.12);
  drawCloud(ctx, 635, 196, .65);
  ctx.restore();
  ctx.fillStyle = '#8daab2';
  for (const [x, y, width] of [[38, 180, 45], [242, 173, 30], [438, 157, 41], [581, 176, 51]]) {
    ctx.beginPath();
    ctx.moveTo(x - width / 2, y);
    ctx.quadraticCurveTo(x, y - 13, x + width / 2, y);
    ctx.quadraticCurveTo(x + width / 5, y + 14, x - 5, y + 26);
    ctx.quadraticCurveTo(x - width / 3, y + 15, x - width / 2, y);
    ctx.fill();
  }
  for (const [first, last] of islandSpans(terrain)) drawIsland(ctx, terrain, first, last, theme);
  ctx.save();
  ctx.globalAlpha = .66;
  drawCloud(ctx, 206, 338, .72);
  drawCloud(ctx, 421, 343, .82);
  ctx.restore();
}

function drawSuspensionBridge(ctx, terrain, theme) {
  const [[, west], [first, last], [east]] = bridgeSpans;
  const start = west * 4, end = east * 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#e3c49b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(start, 130);
  ctx.quadraticCurveTo(320, 181, end, 130);
  for (let column = first + 2; column < last; column += 4) {
    if (terrain[column] >= bridgeBottom(column)) continue;
    const x = column * 4, t = (x - start) / (end - start);
    ctx.moveTo(x, 130 + 102 * t * (1 - t));
    ctx.lineTo(x, terrain[column]);
  }
  ctx.stroke();
  for (const [left, right] of [bridgeSpans[0], bridgeSpans[2]]) {
    drawIslandSurface(ctx, terrain, left, right);
    ctx.lineTo(right * 4, HEIGHT);
    ctx.lineTo(left * 4, HEIGHT);
    ctx.closePath();
    ctx.fillStyle = theme.ground;
    ctx.fill();
    drawIslandSurface(ctx, terrain, left, right);
    ctx.strokeStyle = theme.edge;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.strokeStyle = '#d0a678';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(start, 130); ctx.lineTo(start, terrain[west]);
  ctx.moveTo(end, 130); ctx.lineTo(end, terrain[east]);
  ctx.stroke();
  for (let column = first; column < last; column++) {
    const top = terrain[column], bottom = bridgeBottom(column);
    const nextTop = terrain[column + 1], nextBottom = bridgeBottom(column + 1);
    if (top >= bottom && nextTop >= nextBottom) continue;
    const x = column * 4;
    ctx.beginPath();
    ctx.moveTo(x, top); ctx.lineTo(x + 4, nextTop);
    ctx.lineTo(x + 4, nextBottom); ctx.lineTo(x, bottom); ctx.closePath();
    ctx.fillStyle = column % 4 < 2 ? theme.ground : theme.band;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, top); ctx.lineTo(x + 4, nextTop);
    ctx.strokeStyle = theme.edge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

const backdrops = new Map();
let landscapeCache;

export function landscapeFrame({width, height, terrain, map, wind, dark}) {
  const flagWind = map === 'conves' ? wind : 0;
  const key = [width, height, terrain, map, flagWind, dark, backdrops.get(map)];
  if (landscapeCache?.key.every((value, i) => value === key[i])) return landscapeCache.canvas;

  const canvas = landscapeCache?.canvas || document.createElement('canvas');
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.resetTransform();
  ctx.fillStyle = '#263a30';
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(width / WIDTH, 0, 0, height / HEIGHT, 0, 0);
  ctx.save();
  if (dark) ctx.filter = 'brightness(.78) saturate(.8)';
  drawLandscape(ctx, terrain, map, flagWind);
  ctx.restore();
  landscapeCache = {key, canvas};
  return canvas;
}

export function loadLandscape(onReady) {
  for (const map of Object.keys(MAP_THEMES)) {
    if (map === 'canyon' || map === 'lagoa') continue;
    const image = new Image();
    image.onload = () => { backdrops.set(map, image); onReady(map); };
    image.src = new URL('./art/' + map + '.jpg', import.meta.url);
  }
}

function drawLandscape(ctx, terrain, mapId, wind) {
  const theme = MAP_THEMES[mapId] || MAP_THEMES.colinas;
  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, theme.skyTop);
  sky.addColorStop(.75, theme.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const backdrop = backdrops.get(mapId);
  if (backdrop) {
    ctx.drawImage(backdrop, 0, 0, WIDTH, HEIGHT);
  } else if (mapId === 'caverna') {
    ctx.fillStyle = '#2d3348';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(WIDTH, 0);
    ctx.lineTo(WIDTH, 88);
    ctx.quadraticCurveTo(320, 12, 0, 88);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7dd3fc';
    for (const [cx, cy] of [[120, 74], [320, 26], [520, 72]]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - 7, cy - 18);
      ctx.lineTo(cx + 7, cy - 18);
      ctx.closePath();
      ctx.fill();
    }
  } else if (mapId === 'canyon' || mapId === 'lagoa') {
    const lagoon = mapId === 'lagoa';
    ctx.fillStyle = lagoon ? '#eece9e' : '#f8cc81';
    ctx.beginPath();
    ctx.arc(478, 94, lagoon ? 27 : 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lagoon ? '#6c6486' : '#c98161';
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (const [x, y] of [[88,170],[152,175],[242,248],[341,190],[405,188],[502,255],[640,193]]) {
      ctx.lineTo(x, y);
    }
    ctx.lineTo(WIDTH, HEIGHT); ctx.lineTo(0, HEIGHT); ctx.closePath(); ctx.fill();
    if (lagoon) {
      ctx.fillStyle = '#8eb5b4';
      ctx.fillRect(0, 268, WIDTH, HEIGHT - 268);
      ctx.strokeStyle = '#d7b9ab';
      ctx.beginPath();
      for (let y = 279; y < 330; y += 12) {
        ctx.moveTo(126 + y % 20, y); ctx.lineTo(510 - y % 20, y);
      }
      ctx.stroke();
      ctx.strokeStyle = '#fce1b0a8';
      ctx.beginPath();
      for (const x of [278, 320, 362]) {
        ctx.moveTo(x - 4, 254);
        ctx.quadraticCurveTo(x + 8, 239, x, 228);
        ctx.moveTo(x - 6, 234); ctx.lineTo(x, 228); ctx.lineTo(x + 7, 233);
      }
      ctx.stroke();
    }
  } else {
    drawSun(ctx);
    drawCloud(ctx, 102, 92, .95);
    drawCloud(ctx, 502, 77, .82);
    if (mapId !== 'ilhas') {
      drawCloud(ctx, 423, 148, .42);
      drawCloud(ctx, 216, 154, .48);
    }
    if (mapId === 'colinas') drawHills(ctx);
    if (mapId === 'dunas') {
      ctx.fillStyle = '#6b8e4e';
      ctx.fillRect(154, 212, 10, 44);
      ctx.fillRect(144, 224, 10, 8);
      ctx.fillRect(164, 218, 10, 8);
    }
    if (mapId === 'praia') {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 304, 36, HEIGHT - 304);
      ctx.fillRect(WIDTH - 36, 304, 36, HEIGHT - 304);
    }
  }
  if (mapId === 'conves') {
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(316, 130, 8, 92);
    ctx.fillStyle = '#e11d48';
    const dir = wind >= 0 ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(320, 134);
    ctx.lineTo(320 + dir * (22 + Math.min(18, Math.abs(wind) * 3)), 144);
    ctx.lineTo(320, 154);
    ctx.closePath();
    ctx.fill();
  }
  if (mapId === 'ponte') drawSuspensionBridge(ctx, terrain, theme);
  else if (mapId === 'ilhas') drawSkyIslands(ctx, terrain, theme);
  else drawGround(ctx, terrain, theme);
  ctx.restore();
}

export function drawFighterBadge(ctx, {x, y, name, life, active, seat, bounds = [4, WIDTH - 4]}) {
  ctx.save();
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const health = Math.min(100, Math.max(0, life));
  const [minX, maxX] = bounds;
  const width = Math.min(maxX - minX, Math.max(28, Math.min(50, ctx.measureText(name).width + 8)));
  const left = Math.min(maxX - width, Math.max(minX, x - width / 2));
  const top = Math.max(4, y - 76);
  ctx.fillStyle = '#25332d';
  ctx.beginPath();
  ctx.roundRect(left, top, width, 18, 5);
  ctx.fill();
  if (active) {
    ctx.strokeStyle = '#ffe294';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.fillStyle = '#fff3d5';
  ctx.fillText(name, left + width / 2, top + 6.5, width - 8);

  const barLeft = left + 4;
  const barWidth = width - 8;
  ctx.fillStyle = '#556259';
  ctx.fillRect(barLeft, top + 13, barWidth, 3);
  ctx.fillStyle = seat ? '#f09b67' : '#8cc8ab';
  ctx.fillRect(barLeft, top + 13, barWidth * health / 100, 3);
  ctx.restore();
}
