import {HEIGHT, WIDTH, MAPS, bridgeBottom, bridgeSpans, fighterGround, groundAt, arenaGroundAt, mapFeature, teamForSeat} from './game.mjs';
import {originalSurface, paintArtwork, paintMovingIsland, paintTerrain, terrainSections} from './terrain.mjs';
import {drawPennant, drawUpdraftLanterns} from './ambience.mjs';
import {arenaVisualHeight} from './camera.mjs';
import {paintBeachTide} from './tide-visual.mjs';
import {missionSpec, missionStrikeZones, missionTargets} from './missions.mjs';
import {PRECISION_CHALLENGES} from './practice-challenges.mjs';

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

const MAP_THEMES = {
  colinas: {skyTop: '#f6dfa1', skyBottom: '#fff0c9', ground: '#996849', edge: '#4e653e', band: '#abb65d'},
  dunas: {skyTop: '#f9d4a7', skyBottom: '#fdebd0', ground: '#c9975b', edge: '#8b5e2b', band: '#e2b679'},
  ilhas: {skyTop: '#79a5cb', skyBottom: '#deebe7', ground: '#746755', edge: '#355944', band: '#a9b86f'},
  conves: {skyTop: '#d7ecfa', skyBottom: '#f2f9ff', ground: '#8d5b3a', edge: '#4e311d', band: '#b37a52'},
  praia: {skyTop: '#d4f1f9', skyBottom: '#f4fcff', ground: '#dec089', edge: '#a6844c', band: '#edd4a4'},
  caverna: {skyTop: '#262b40', skyBottom: '#3a415c', ground: '#4f556e', edge: '#89a7d6', band: '#64748b'},
  canyon: {skyTop: '#d49a73', skyBottom: '#fff0c4', ground: '#a2593e', edge: '#653e32', band: '#da9a5d'},
  lagoa: {skyTop: '#544571', skyBottom: '#c995a2', ground: '#62677f', edge: '#b6c9ae', band: '#839b96'},
  ponte: {skyTop: '#afd5d9', skyBottom: '#6a9e9d', ground: '#996847', edge: '#515139', band: '#9da873'},
};
export const groundColor = map => (MAP_THEMES[map] || MAP_THEMES.colinas).ground;

const miniMapFrames = new WeakMap();
export function drawMiniMap(node, arena, movingX, {always = false} = {}) {
  if (!always && miniMapFrames.get(node)?.arena === arena && miniMapFrames.get(node).movingX === movingX) return;
  miniMapFrames.set(node, {arena, movingX});
  const pen = node.getContext('2d');
  const mx = x => 9 + x * (node.width - 18) / WIDTH;
  const my = y => node.height - (HEIGHT - y) * .23;
  pen.clearRect(0, 0, node.width, node.height);
  pen.strokeStyle = 'rgba(255, 248, 217, 0.28)';
  pen.lineWidth = 1;
  for (let step = 1; step < 10; step++) {
    const rx = mx(WIDTH * step / 10);
    pen.beginPath();
    pen.moveTo(rx, node.height - 5);
    pen.lineTo(rx, node.height);
    pen.stroke();
  }
  pen.fillStyle = '#829e8b';
  for (const {top, bottom} of terrainSections(arena.map, arena.terrain, arena.terrainRevision)) {
    pen.beginPath();
    if (top.length) pen.moveTo(mx(top[0][0]), my(top[0][1]));
    for (const [x, y] of top) pen.lineTo(mx(x), my(y));
    for (let i = bottom.length - 1; i >= 0; i--) pen.lineTo(mx(bottom[i][0]), my(bottom[i][1]));
    pen.fill();
  }
  const labels = arena.fighters.flatMap((fighter, seat) => {
    if (arena.precision && seat !== 0) return [];
    if (arena.fighters.length > 2 && !fighter.hp) return [];
    const active = seat === arena.turn;
    const x = active ? movingX ?? fighter.x : fighter.x;
    const y = Math.max(9, my(fighterGround(arena, fighter, x)) - 8);
    pen.beginPath();
    const team = arena.mode === 'duplas' ? teamForSeat(seat) : null;
    if (team ?? seat) pen.roundRect(mx(x) - 5, y - 5, 10, 10, 2);
    else pen.arc(mx(x), y, 5.5, 0, Math.PI * 2);
    pen.fillStyle = team === null ? fighterColors[seat] : teamColors[team];
    pen.fill();
    pen.lineWidth = active ? 2.5 : 1.5;
    pen.strokeStyle = active ? '#fff8d9' : '#172621';
    pen.stroke();
    return 'Jogador ' + (seat + 1) + (team === null ? '' : team ? ' da equipe Coral' : ' da equipe Azul') +
      ' a ' + Math.round(x / WIDTH * 100) + '% da esquerda';
  });
  const feature = mapFeature(arena);
  const spec = MAPS[arena.map];
  if (arena.precision) {
    const target = PRECISION_CHALLENGES[arena.map];
    pen.beginPath();
    pen.arc(mx(target.x), my(target.y), 4, 0, Math.PI * 2);
    pen.strokeStyle = '#ffdb81';
    pen.lineWidth = 2;
    pen.stroke();
    labels.push('Alvo a ' + Math.round(target.x / WIDTH * 100) + '% da esquerda');
  }
  for (const target of missionTargets(arena)) {
    pen.fillStyle = '#ffab74';
    pen.fillRect(mx(target.x) - 2, my(target.y) - 2, 5, 5);
    labels.push(target.name + ' a ' + Math.round(target.x / WIDTH * 100) + '% da esquerda');
  }
  if (feature) {
    pen.fillStyle = feature.kind === 'island' ? '#e7b7ff' : feature.active === false ? '#a9c4c4' : '#83e4f4';
    pen.fillRect(mx(feature.x) - 5, Math.max(1, my(feature.y) - 3), 10, 5);
    labels.push(feature.label);
  }
  if (spec.barrels) {
    pen.fillStyle = '#ffad75';
    for (let i = 0; i < spec.barrels.positions.length; i++) {
      const x = spec.barrels.positions[i];
      if ((arena.mapState?.barrels?.[i] ?? spec.barrels.hp) > 0) pen.fillRect(mx(x) - 3, my(arenaGroundAt(arena, x)) - 5, 6, 4);
    }
  }
  if (spec.sand || spec.planks || spec.windScale) {
    pen.strokeStyle = '#ffcd85';
    pen.strokeRect(mx(320) - 4, 3, 8, 4);
    labels.push(spec.sand ? 'Areia instável' : spec.planks ? 'Tabuleiro destrutível' : 'Rajadas fortes');
  }
  const landing = arena.last?.landing;
  if (landing) {
    const [x, y] = landing;
    pen.save();
    pen.translate(mx(x), my(y));
    pen.rotate(Math.PI / 4);
    pen.fillStyle = '#ffd374';
    pen.strokeStyle = '#162722';
    pen.lineWidth = 2;
    pen.fillRect(-4, -4, 8, 8);
    pen.strokeRect(-4, -4, 8, 8);
    pen.restore();
    labels.push('Último tiro terminou a ' + Math.round(x / WIDTH * 100) + '% da esquerda');
  }
  if (arena.chest) {
    const {x, y, reward} = arena.chest;
    const markerX = mx(x), markerY = Math.max(9, my(y));
    pen.beginPath();
    pen.roundRect(markerX - 7, markerY - 5, 14, 10, 2);
    pen.fillStyle = '#ffe29a';
    pen.fill();
    pen.strokeStyle = '#352517';
    pen.lineWidth = 1.5;
    pen.stroke();
    pen.beginPath();
    pen.moveTo(markerX - 7, markerY - 1);
    pen.lineTo(markerX + 7, markerY - 1);
    pen.moveTo(markerX, markerY - 1);
    pen.lineTo(markerX, markerY + 2);
    pen.stroke();
    labels.push('Baú no centro. ' + (reward === 'hp' ? 'Até 10 de vida'
      : reward === 'pow' ? 'Até 30 de POW' : 'Recarga de item'));
  }
  node.setAttribute('aria-label', labels.join('. '));
}

export function drawPrecisionTarget(ctx, arena, unitX, unitY) {
  if (!arena.precision) return;
  const {x, y, radius} = PRECISION_CHALLENGES[arena.map];
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#29332fe8';
  ctx.fill();
  ctx.lineWidth = 2.2 * Math.min(unitX, unitY);
  ctx.strokeStyle = arena.precision.attempt?.hit ? '#bdeccb' : '#ffdb81';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * .52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * .18, 0, Math.PI * 2);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.fill();
  ctx.restore();
}

export function drawMissionObjectives(ctx, arena, unitX, unitY, impact) {
  if (!arena.mission) return;
  const {mission} = arena;
  const spec = missionSpec(mission);
  const landedStrike = impact && arena.last?.missionStrike;
  const zones = landedStrike?.zones ?? missionStrikeZones(arena, landedStrike || mission.strike);
  for (const zone of zones) {
    const left = zone.x - zone.radius;
    const width = zone.radius * 2;
    ctx.save();
    ctx.fillStyle = landedStrike ? '#ec744b52' : '#eb69412c';
    ctx.fillRect(left, 0, width, HEIGHT);
    ctx.lineWidth = 1.5 * unitX;
    ctx.strokeStyle = zone.deckDamage ? '#ffd192' : '#ff987a9c';
    ctx.setLineDash([5 * unitY, 5 * unitY]);
    ctx.strokeRect(left, 0, width, HEIGHT);
    const ground = arenaGroundAt(arena, zone.x);
    ctx.setLineDash([]);
    ctx.translate(zone.x, Math.min(ground - 13, HEIGHT - 45));
    ctx.scale(unitX, unitY);
    ctx.fillStyle = '#2a1f23';
    ctx.beginPath();
    ctx.roundRect(-12, -11, 24, 22, 5);
    ctx.fill();
    ctx.font = '800 16px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = zone.deckDamage ? '#ffd192' : '#ffa88e';
    const sign = zone.push ? zone.push > 0 ? '→' : '←' : zone.pull ? '↔' : zone.barrel !== undefined ? '✦' : '!';
    ctx.fillText(sign, 0, 0);
    ctx.restore();
  }
  if (spec.protection && mission.integrity > 0) {
    const {x} = spec.protection;
    ctx.save();
    ctx.translate(x, arenaGroundAt(arena, x) - 23);
    ctx.scale(unitX, unitY);
    ctx.fillStyle = '#16392f';
    ctx.strokeStyle = '#92edd0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(11, -6);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 14);
    ctx.lineTo(-8, 8);
    ctx.lineTo(-11, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  for (const target of missionTargets(arena)) {
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.fillStyle = '#582f35dd';
    ctx.strokeStyle = target.boss?.color ?? '#ffc293';
    ctx.lineWidth = 2 * unitX;
    ctx.beginPath();
    if (target.boss) {
      for (let i = 0; i <= 12; i++) {
        const angle = i * Math.PI / 6 - Math.PI / 2;
        const length = target.radius * (i % 2 ? .8 : 1);
        if (i === 0) ctx.moveTo(Math.cos(angle) * length, Math.sin(angle) * length);
        else ctx.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
      }
      ctx.closePath();
    } else ctx.arc(0, 0, target.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.scale(unitX, unitY);
    ctx.fillStyle = target.boss?.color ?? '#fff0bb';
    if (target.boss) {
      ctx.font = '800 24px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(target.boss.sigil, 0, 0);
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#213029';
    ctx.fillRect(-17, -target.radius / unitY - 9, 34, 5);
    ctx.fillStyle = target.boss?.color ?? '#ff9d75';
    ctx.fillRect(-17, -target.radius / unitY - 9, 34 * target.hp / target.maxHp, 5);
    ctx.restore();
  }
}

function paintCrystalVolume(ctx, feature, angle) {
  const {x, y, radius} = feature;
  const halfWidth = radius * .56;
  const halfHeight = radius * .8;
  const seam = x + angle * halfWidth * .65;
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#d5f6ff';
  ctx.fillStyle = '#649bbb';
  ctx.beginPath();
  ctx.moveTo(x, y - halfHeight);
  ctx.lineTo(x + halfWidth, y);
  ctx.lineTo(x, y + halfHeight);
  ctx.lineTo(x - halfWidth, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c9f3fa';
  ctx.beginPath();
  ctx.moveTo(x, y - halfHeight);
  ctx.lineTo(seam, y);
  ctx.lineTo(x - halfWidth, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#396687';
  ctx.beginPath();
  ctx.moveTo(x + halfWidth, y);
  ctx.lineTo(seam, y);
  ctx.lineTo(x, y + halfHeight);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e1f8fa';
  oval(ctx, seam, y, 1.4, 1.4);
}

function paintIslandRim(ctx, {x, y, width, depth}, angle) {
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(x - width / 2, y);
  ctx.lineTo(x + width / 2, y);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#221c24db';
  ctx.stroke();
  ctx.lineWidth = 1.45;
  ctx.strokeStyle = '#e1cfac';
  ctx.stroke();

  ctx.lineWidth = 1.15;
  ctx.strokeStyle = '#19263866';
  ctx.beginPath();
  ctx.moveTo(x - width * .38, y + depth * .22);
  ctx.quadraticCurveTo(x + width * (-.02 + angle * .09), y + depth * .48, x + width * .4, y + depth * .34);
  ctx.stroke();
  ctx.restore();
}

export function drawMapFeatures(ctx, arena, elapsed = Infinity, renderAmbient = false, view) {
  if (arena.mapSeed == null) return;
  const spec = MAPS[arena.map];
  const feature = mapFeature(arena);
  const cameraCenter = view ? view.x + WIDTH / (2 * view.scaleX) : WIDTH / 2;
  const angle = feature ? Math.max(-1, Math.min(1, (cameraCenter - feature.x) / 180)) : 0;
  ctx.save();
  if (spec.mast && view && renderAmbient) {
    const {x, y, width, depth} = spec.mast;
    const lightAngle = Math.max(-1, Math.min(1, (cameraCenter - x) / 135));
    const visibleDepth = Math.max(0, Math.min(depth, arenaGroundAt(arena, x) - y) - 6);
    ctx.fillStyle = '#f4d39f36';
    ctx.fillRect(x + lightAngle * width * .32 - .55, y + 6, 1.1, visibleDepth);
  }
  if (feature) {
    const {kind, x, y, active} = feature;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#d5f6ff';
    ctx.fillStyle = '#87dfea';
    if (kind === 'island') {
      const art = mapArtwork.get('ilhas');
      paintMovingIsland(ctx, feature, currentImage(art?.island, art?.variant));
      paintIslandRim(ctx, feature, angle);
    } else if (kind === 'tide') {
      if (!renderAmbient) paintBeachTide(ctx, arena, feature, 0, true);
    } else if (kind === 'updraft') {
      if (!renderAmbient) drawUpdraftLanterns(ctx, feature, 0, true);
    } else if (kind === 'crystal') {
      paintCrystalVolume(ctx, feature, angle);
    } else if (kind === 'ledge' || active) {
      ctx.fillStyle = '#ffd18b';
      ctx.beginPath();
      ctx.moveTo(x, y - 18);
      ctx.lineTo(x + 7, y - 8);
      ctx.lineTo(x - 7, y - 8);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  if (spec.ceiling) {
    ctx.fillStyle = '#283655';
    ctx.strokeStyle = '#7ac2cf';
    for (const [x, width, depth] of spec.ceiling) {
      ctx.beginPath();
      ctx.moveTo(x - width, 0);
      ctx.lineTo(x, depth);
      ctx.lineTo(x + width, 0);
      ctx.fill();
      ctx.stroke();
    }
  }
  if (spec.barrels) {
    for (let i = 0; i < spec.barrels.positions.length; i++) {
      const x = spec.barrels.positions[i];
      const health = arena.mapState?.barrels?.[i] ?? spec.barrels.hp;
      if (!health) continue;
      const y = arenaGroundAt(arena, x);
      drawDeckBarrel(ctx, x, y, health < spec.barrels.hp);
    }
  }
  if (elapsed < 430) {
    for (const event of arena.last?.mapEvents ?? []) {
      if (event.kind !== 'plank' && event.kind !== 'barrel') continue;
      ctx.strokeStyle = event.kind === 'plank' ? '#e3c49b' : '#ffd18b';
      ctx.globalAlpha = 1 - elapsed / 430;
      ctx.beginPath();
      if (event.kind === 'plank') {
        ctx.moveTo(event.x, 154);
        ctx.quadraticCurveTo(event.x + 8 * Math.sin(elapsed / 38), event.y - 14, event.x + 5, event.y + 12);
      } else ctx.arc(event.x, event.y, 7 + elapsed * .09, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawDeckBarrel(ctx, x, y, damaged) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#261c20ae';
  oval(ctx, 2, -1, 11, 2);
  const wood = ctx.createLinearGradient(-10, 0, 10, 0);
  wood.addColorStop(0, '#593a27');
  wood.addColorStop(.42, '#be925e');
  wood.addColorStop(.7, '#956c42');
  wood.addColorStop(1, '#4e3528');
  ctx.fillStyle = wood;
  ctx.strokeStyle = '#392c29';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-7, -20);
  ctx.bezierCurveTo(-11, -15, -11, -6, -7, -2);
  ctx.quadraticCurveTo(0, 1, 7, -2);
  ctx.bezierCurveTo(11, -6, 11, -15, 7, -20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b58a5f';
  oval(ctx, 0, -20, 7.5, 2.6);
  ctx.fillStyle = '#63462e';
  oval(ctx, 0, -20, 5, 1.15);
  ctx.strokeStyle = '#5d402c';
  ctx.beginPath();
  ctx.moveTo(-4, -18); ctx.quadraticCurveTo(-7, -11, -4, -3);
  ctx.moveTo(4, -18); ctx.quadraticCurveTo(7, -11, 4, -3);
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#59616a';
  for (const band of [-15, -6]) {
    ctx.beginPath();
    ctx.moveTo(-8, band); ctx.quadraticCurveTo(0, band + 3, 8, band);
    ctx.stroke();
  }
  if (damaged) {
    ctx.strokeStyle = '#3c2c21';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(1, -16); ctx.lineTo(-2, -12); ctx.lineTo(2, -10); ctx.lineTo(0, -7);
    ctx.stroke();
  }
  ctx.restore();
}

export function previewMap(canvas, map) {
  const pen = canvas.getContext('2d');
  const maps = map === 'random' ? ['colinas', 'dunas', 'caverna'] : [map];
  pen.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  const slice = WIDTH / maps.length;
  maps.forEach((id, i) => {
    const art = requestMapArtwork(id, canvas.width / maps.length);
    pen.save();
    pen.beginPath();
    pen.rect(i * slice, 0, slice, HEIGHT);
    pen.clip();
    pen.translate((i + .5) * slice - WIDTH / 2, 0);
    const pixelAspect = canvas.width * HEIGHT / (canvas.height * WIDTH);
    drawLandscape(pen, originalSurface(id), id, art, false, HEIGHT, pixelAspect, 2);
    if (id === 'conves') drawPennant(pen, 2, 0);
    pen.restore();
  });
}

export function drawShadow(ctx, arena, x, scaleX, scaleY, platform) {
  const ground = arenaGroundAt(arena, x);
  const radius = 21 * scaleX;
  ctx.save();
  ctx.fillStyle = '#160f25';
  if (platform) {
    ctx.beginPath();
    ctx.rect(platform.x - platform.width / 2, platform.y, platform.width, platform.depth);
    ctx.clip();
    ctx.globalAlpha = .24;
    ctx.beginPath();
    ctx.ellipse(x + 3 * scaleX, platform.y + scaleY, radius, 4 * scaleY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = .45;
    ctx.beginPath();
    ctx.ellipse(x, platform.y + scaleY, radius * .58, 2.3 * scaleY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  for (let i = Math.floor((x - radius) / 4); i <= Math.ceil((x + radius) / 4); i++) {
    const y = arenaGroundAt(arena, i * 4);
    const weight = 1 - ((i * 4 - x) / radius) ** 2;
    if (weight <= 0 || Math.abs(y - ground) > 6 || !(y < HEIGHT)) continue;
    ctx.globalAlpha = .36 * weight ** 2;
    ctx.fillRect(i * 4 - 2, y + .6 * scaleY, 4, 4.8 * scaleY * Math.sqrt(weight));
    if (weight > .58) {
      ctx.globalAlpha = .32 * weight ** 3;
      ctx.fillRect(i * 4 - 2, y - .4 * scaleY, 4, 2 * scaleY);
    }
  }
  ctx.restore();
}

function drawSkyIslands(ctx) {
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
  ctx.save();
  ctx.globalAlpha = .66;
  drawCloud(ctx, 206, 338, .72);
  drawCloud(ctx, 421, 343, .82);
  ctx.restore();
}

function drawSuspensionBridge(ctx, terrain) {
  const [[, west], [first, last], [east]] = bridgeSpans;
  const start = west * 4, end = east * 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#aa937ed0';
  ctx.lineWidth = 1.6;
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
  ctx.strokeStyle = '#d0a678';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(start, 130); ctx.lineTo(start, terrain[west]);
  ctx.moveTo(end, 130); ctx.lineTo(end, terrain[east]);
  ctx.stroke();
}

const mapArtwork = new Map();
let landscapeReady;
let landscapeCache;
let backdropCache;

function requestImage(entry, name, variant, onReady) {
  if (Object.hasOwn(entry, variant)) return;
  entry[variant] = null;
  const image = new Image();
  image.decoding = 'async';
  image.onload = () => {
    entry[variant] = image;
    onReady();
  };
  if (variant === 'hd') image.onerror = () => requestImage(entry, name, 'mobile', onReady);
  image.src = new URL(`./art/mapas/${name}-${variant}.webp`, import.meta.url);
}

function currentImage(entry, variant = 'mobile') {
  return entry?.[variant] || entry?.[variant === 'hd' ? 'mobile' : 'hd'];
}

function requestMapArtwork(map, renderWidth) {
  const variant = renderWidth > 1000 && !matchMedia('(pointer: coarse)').matches ? 'hd' : 'mobile';
  const entry = mapArtwork.get(map) ?? {backdrop: {}, ground: {}, deck: {}, island: {}};
  entry.variant = variant;
  mapArtwork.delete(map);
  mapArtwork.set(map, entry);
  // A prévia aleatória usa três mapas e a arena mantém o mapa ativo.
  if (mapArtwork.size > 4) mapArtwork.delete(mapArtwork.keys().next().value);
  const refresh = () => {
    if (mapArtwork.get(map) === entry) landscapeReady?.(map);
  };
  requestImage(entry.backdrop, `${map}-fundo`, variant, refresh);
  requestImage(entry.ground, `${map}-terreno`, variant, refresh);
  if (map === 'ponte') requestImage(entry.deck, 'ponte-tabuleiro', variant, refresh);
  if (map === 'ilhas') requestImage(entry.island, 'ilha-movel', variant, refresh);
  return {
    backdrop: currentImage(entry.backdrop, variant),
    groundArt: currentImage(entry.ground, variant),
    bridgeArt: currentImage(entry.deck, variant),
  };
}

export function landscapeFrame({width, height, terrain, map, mapSeed, dark, revision = 1}) {
  const art = requestMapArtwork(map, width);
  const cacheHeight = Math.ceil(height * arenaVisualHeight / HEIGHT);
  const aspect = width * HEIGHT / (height * WIDTH);
  const theme = MAP_THEMES[map] || MAP_THEMES.colinas;
  const mast = mapSeed != null ? MAPS[map]?.mast : undefined;
  const skyKey = [width, height, map, dark, art.backdrop];
  if (!cacheMatches(backdropCache, skyKey)) {
    const backdrop = redrawLayer(backdropCache, skyKey, width, cacheHeight, ctx => {
      if (dark) ctx.filter = 'brightness(.78) saturate(.8)';
      drawBackdrop(ctx, map, art.backdrop, theme, arenaVisualHeight, aspect);
    });
    backdropCache = {...backdrop, mist: foregroundMist(theme), sky: theme.skyTop, dark};
  }
  const terrainKey = [width, height, terrain, map, dark, revision, mast, art.groundArt, art.bridgeArt];
  if (!cacheMatches(landscapeCache, terrainKey)) {
    landscapeCache = redrawLayer(landscapeCache, terrainKey, width, cacheHeight, ctx => {
      drawTerrainLayer(ctx, terrain, map, art, theme, dark, arenaVisualHeight, aspect, revision, mast);
    });
  }
  return {backdrop: backdropCache.canvas, ground: landscapeCache.canvas, mist: backdropCache.mist,
    sky: backdropCache.sky, dark: backdropCache.dark};
}

function cacheMatches(cache, key) {
  return cache?.key.every((value, index) => value === key[index]);
}

function redrawLayer(cache, key, width, height, draw) {
  const canvas = cache?.canvas ?? document.createElement('canvas');
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.resetTransform();
  ctx.clearRect(0, 0, width, height);
  ctx.setTransform(width / WIDTH, 0, 0, height / arenaVisualHeight, 0, 0);
  ctx.save();
  draw(ctx);
  ctx.restore();
  return {key, canvas};
}

function foregroundMist(theme) {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 44;
  const ctx = canvas.getContext('2d');
  const shadow = ctx.createLinearGradient(0, 0, 0, canvas.height);
  shadow.addColorStop(0, theme.edge + '00');
  shadow.addColorStop(1, theme.edge + '75');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const x of [38, 138]) {
    const haze = ctx.createRadialGradient(x, 42, 0, x, 42, 30);
    haze.addColorStop(0, theme.band + '45');
    haze.addColorStop(1, theme.band + '00');
    ctx.save();
    ctx.scale(1, .68);
    ctx.fillStyle = haze;
    ctx.fillRect(x - 30, 12, 60, 60);
    ctx.restore();
  }
  return canvas;
}

export function drawLandscapeLayers(ctx, layers, view, {depth = true} = {}) {
  const {x, y, scaleX, scaleY} = view;
  const distant = depth ? .7 : 0;
  const backdropX = x * distant;
  const backdropY = Math.max(0, y) * distant;
  const width = WIDTH * (1 - distant + distant / scaleX);
  const height = arenaVisualHeight * (1 - distant + distant / scaleY);
  const frameWidth = WIDTH / scaleX, frameHeight = HEIGHT / scaleY;
  const extendsLeft = x < backdropX;
  const extendsRight = x + frameWidth > backdropX + width + .01;
  const extend = y < backdropY || extendsLeft || extendsRight || y + frameHeight > backdropY + height + .01;
  const sky = layers.dark ? '#53687b' : layers.sky;
  if (extend) {
    const upper = Math.min(-80, y);
    const gradient = ctx.createLinearGradient(0, upper, 0, Math.max(1, backdropY));
    gradient.addColorStop(0, layers.dark ? '#262b44' : '#709ab7');
    gradient.addColorStop(1, sky);
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, frameWidth, frameHeight);
  }
  ctx.drawImage(layers.backdrop, backdropX, backdropY, width, height);
  if (y < backdropY) {
    // Blend the illustrated horizon into the painted sky above the playable area.
    const edge = 42;
    const blend = ctx.createLinearGradient(0, backdropY, 0, backdropY + edge);
    blend.addColorStop(0, sky);
    blend.addColorStop(1, sky + '00');
    ctx.fillStyle = blend;
    ctx.fillRect(backdropX, backdropY - .5, width, edge + .5);
  }
  for (const [extendsSide, boundary, direction] of [[extendsLeft, backdropX, 1], [extendsRight, backdropX + width, -1]]) {
    if (!extendsSide) continue;
    const inset = boundary + direction * 24;
    const blend = ctx.createLinearGradient(boundary, 0, inset, 0);
    blend.addColorStop(0, sky);
    blend.addColorStop(1, sky + '00');
    ctx.fillStyle = blend;
    ctx.fillRect(Math.min(boundary, inset), backdropY, 24, height);
  }
  ctx.drawImage(layers.ground, 0, 0, WIDTH, arenaVisualHeight);
  if (depth) {
    const edge = 40 / scaleY;
    ctx.drawImage(layers.mist, x - 20 - 16 * (x / WIDTH), y + HEIGHT / scaleY - edge,
      WIDTH / scaleX + 48, edge);
  }
}

export function loadLandscape(onReady) {
  landscapeReady = onReady;
}

function drawLandscape(ctx, terrain, mapId, art, dark, visualHeight, pixelAspect, revision) {
  const theme = MAP_THEMES[mapId] || MAP_THEMES.colinas;
  drawBackdrop(ctx, mapId, art.backdrop, theme, visualHeight, pixelAspect);
  drawTerrainLayer(ctx, terrain, mapId, art, theme, dark, visualHeight, pixelAspect, revision, MAPS[mapId]?.mast);
}

function drawBackdrop(ctx, mapId, backdrop, theme, visualHeight, pixelAspect) {
  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, visualHeight);
  sky.addColorStop(0, theme.skyTop);
  sky.addColorStop(.75, theme.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, visualHeight);
  if (backdrop) {
    paintArtwork(ctx, backdrop, 0, 0, WIDTH, arenaVisualHeight, pixelAspect);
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
  if (mapId === 'ilhas' && !backdrop) drawSkyIslands(ctx);
  if (visualHeight > HEIGHT && !backdrop) {
    const tail = ctx.createLinearGradient(0, HEIGHT, 0, visualHeight);
    tail.addColorStop(0, theme.skyBottom);
    tail.addColorStop(1, theme.skyTop);
    ctx.fillStyle = tail;
    ctx.fillRect(0, HEIGHT, WIDTH, visualHeight - HEIGHT);
  }
  ctx.restore();
}

function drawTerrainLayer(ctx, terrain, mapId, art, theme, dark, visualHeight, pixelAspect, revision, mast) {
  ctx.save();
  if (dark) ctx.filter = 'brightness(.78) saturate(.8)';
  if (mast) {
    const {x, y, width, depth} = mast;
    const left = x - width / 2;
    const wood = ctx.createLinearGradient(left, y, left + width, y);
    wood.addColorStop(0, '#523526');
    wood.addColorStop(.37, '#b28356');
    wood.addColorStop(.58, '#825231');
    wood.addColorStop(1, '#432b24');
    ctx.fillStyle = wood;
    ctx.fillRect(left, y, width, depth);
    for (const ring of [.18, .48, .78]) {
      const height = y + ring * depth;
      ctx.fillStyle = '#493a2e';
      ctx.fillRect(left, height, width, 2);
      ctx.fillStyle = '#c9a674';
      ctx.fillRect(left + width * .2, height, width * .42, 1);
    }
    ctx.fillStyle = '#eda543';
    oval(ctx, x, y, 4.5, 4.5);
  }
  if (mapId === 'praia') {
    const x = 312, y = groundAt(terrain, x, mapId, revision);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#f3c697';
    ctx.strokeStyle = '#94673d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, -2, 11, 8, 0, Math.PI, 2 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (mapId === 'ponte') drawSuspensionBridge(ctx, terrain);
  ctx.filter = 'none';
  paintTerrain(ctx, terrain, mapId, theme, art, dark, visualHeight, pixelAspect, revision);
  if (mapId === 'conves') drawDeckGrain(ctx, terrain, revision, visualHeight);
  ctx.restore();
}

function drawDeckGrain(ctx, terrain, revision, visualHeight) {
  const [{top}] = terrainSections('conves', terrain, revision);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(...top[0]);
  for (const point of top.slice(1)) ctx.lineTo(...point);
  ctx.lineTo(WIDTH, visualHeight);
  ctx.lineTo(0, visualHeight);
  ctx.closePath();
  ctx.clip();
  ctx.lineWidth = 1;
  for (let y = 336, row = 0; y < visualHeight; y += 22, row++) {
    const slope = (row % 3 - 1) * 2;
    ctx.strokeStyle = '#261b2270';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(320, y + slope, WIDTH, y);
    for (let x = 46 + row % 2 * 41; x < WIDTH; x += 126) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + slope, y + 22);
    }
    ctx.stroke();
    ctx.strokeStyle = '#e5bc8360';
    ctx.beginPath();
    for (let x = 27 + row % 3 * 30; x < WIDTH; x += 94) {
      ctx.moveTo(x, y + 7);
      ctx.quadraticCurveTo(x + 12, y + 5, x + 23, y + 7);
    }
    ctx.stroke();
  }
  ctx.restore();
}

const fighterColors = ['#8edbb5', '#f59e68', '#91b9f5', '#e7b1e3'];
export const teamColors = ['#91b9f5', '#ffa18b'];

export function drawFighterBadge(ctx, {x, y, name, life, value = life, active, seat, bounds, color}) {
  ctx.save();
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const health = Math.min(100, Math.max(0, life));
  const label = String(Math.ceil(Math.min(100, Math.max(0, value))));
  const valueWidth = ctx.measureText(label).width;
  const [minX, maxX] = bounds;
  const width = Math.min(maxX - minX, Math.max(68, Math.min(108, ctx.measureText(name).width + valueWidth + 19)));
  const left = Math.min(maxX - width, Math.max(minX, x - width / 2));
  const top = y - 25;
  ctx.fillStyle = '#25332d';
  ctx.beginPath();
  ctx.roundRect(left, top, width, 25, 6);
  ctx.fill();
  if (active) {
    ctx.strokeStyle = '#ffe294';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.fillStyle = '#fff3d5';
  ctx.fillText(name, left + 5, top + 8, width - valueWidth - 16);
  ctx.textAlign = 'right';
  ctx.fillText(label, left + width - 5, top + 8);

  const barLeft = left + 4;
  const barWidth = width - 8;
  ctx.fillStyle = '#121c17';
  ctx.fillRect(barLeft, top + 16, barWidth, 5);
  ctx.fillStyle = color ?? (seat < 2 ? (seat ? '#ffad79' : '#9ce3c1') : fighterColors[seat]);
  ctx.fillRect(barLeft, top + 16, barWidth * health / 100, 5);
  ctx.restore();
  return {left, top, width};
}
