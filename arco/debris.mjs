import {HEIGHT, WIDTH, MAPS, arenaGroundAt, bridgeBottom, bridgeSpans, islandDepth, islandSpans, mapFeature} from './game.mjs';
import {terrainMaterial} from './terrain.mjs';

// Contatos sem alteração do terreno, como a face inferior de uma ilha.
export function surfaceContact(arena, point) {
  if (!point) return null;
  const [x, y] = point;
  if (x < 0 || x > WIDTH || y < 0 || y >= HEIGHT) return null;
  const contact = (map, faceAngle = 0) => ({point, material: terrainMaterial(map), wind: arena.wind, radius: 0, faceAngle});
  const feature = mapFeature(arena);
  if (feature?.kind === 'island' && Math.abs(x - feature.x) <= feature.width / 2 + 1 &&
      y >= feature.y - 1 && y <= feature.y + feature.depth + 1) return contact(arena.map);
  const spec = MAPS[arena.map];
  const mast = arena.mapSeed != null && spec.mast;
  if (mast && Math.abs(x - mast.x) <= mast.width / 2 + 1 &&
      y >= mast.y - 1 && y <= mast.y + mast.depth + 1) return contact('conves', Math.PI / 2);
  const barrels = arena.mapSeed != null && spec.barrels;
  if (barrels && barrels.positions.some((bx, i) => (arena.mapState?.barrels?.[i] ?? barrels.hp) > 0 &&
      Math.hypot(x - bx, y - arenaGroundAt(arena, bx) + 10) <= 13)) return contact('conves');
  if (arena.mapSeed != null && spec.ceiling?.some(([center, halfWidth, depth]) =>
    Math.abs(x - center) <= halfWidth && y <= depth * (1 - Math.abs(x - center) / halfWidth) + 1)) return contact(arena.map);
  if (arena.map !== 'ponte' && arena.map !== 'ilhas') {
    return y >= arenaGroundAt(arena, x) - 1 ? contact(arena.map) : null;
  }

  const bridge = arena.map === 'ponte';
  const spans = bridge ? bridgeSpans : islandSpans(arena.terrain);
  const column = x / 4;
  const span = spans.find(([first, last]) => column >= first && column <= last);
  if (!span) return null;
  const left = Math.floor(column), right = Math.ceil(column);
  const deck = bridge && span === bridgeSpans[1];
  const bottomAt = col => bridge ? bridgeBottom(col) : islandDepth(arena.terrain, ...span, col, arena.terrainRevision);
  const amount = column - left;
  const bottom = bottomAt(left) * (1 - amount) + bottomAt(right) * amount;
  const top = arena.terrainRevision === 2 ? arenaGroundAt(arena, x)
    : arena.terrain[left] * (1 - amount) + arena.terrain[right] * amount;
  if (top >= bottom || y < top - 1 || y > bottom + 1) return null;
  const side = Math.min(column - span[0], span[1] - column) * 4;
  const vertical = side < 2 && y > top + 2 && y < bottom - 2;
  return contact(deck ? 'conves' : arena.map, vertical ? Math.PI / 2 : 0);
}

// Fragmentos em pixels de tela. Cada silhueta e o detalhe iluminado são
// compilados só no primeiro impacto que os usa.
function chip(shape, glint, edge, fill, light) {
  let body, facet;
  return ctx => {
    body ??= new Path2D(shape);
    facet ??= new Path2D(glint);
    ctx.fillStyle = fill;
    ctx.strokeStyle = edge;
    ctx.fill(body);
    ctx.stroke(body);
    ctx.fillStyle = light;
    ctx.fill(facet);
  };
}

const leaf = chip('M-7 2Q-4-7 7-3Q4 6-7 2Z', 'M-6 2Q-2-6 6-3L-1-1Z',
  '#284723', '#75b335', '#e8fc78');
const earth = chip('M-4-1L-1-4L4-3L5 2L-2 4Z', 'M-4-1L-1-4L4-3L2-1Z',
  '#512e1b', '#a0592a', '#ffbd69');
const splinter = chip('M-10 2L-5-1L-7-2L8-3L5 0L9 1Z', 'M-7 1L-3-1L7-2L2 0Z',
  '#5a290e', '#bc6521', '#ffdf83');
const root = chip('M-9 2Q-3-6 1-2L8-5L4-2L8-2L1 1Q-2-1-9 2Z', 'M-6 0Q-3-4 1-2L5-3L1-1Z',
  '#4f2b1a', '#b9732c', '#fada83');
const rock = chip('M-6 0L-3-5L3-4L6 1L1 5L-5 3Z', 'M-6 0L-3-5L3-4L1 0Z',
  '#312c42', '#73708a', '#e0dbd4');
const shale = chip('M-8-1L2-4L7-2L5 2L-3 4Z', 'M-8-1L2-4L7-2L-1 0Z',
  '#682923', '#c4542a', '#ffc16a');
const slate = chip('M-6-2Q0-6 6-2L4 2Q0 6-6 1Z', 'M-5-2Q0-5 5-2L-1-1Z',
  '#2c204a', '#56538c', '#95ece5');
const shell = chip('M-2 5L-6-1Q-6-5-3-4Q0-7 3-4Q7-5 6-1L2 5Z',
  'M0 4L-4-3L-2-3ZM1 4L2-4L4-3Z', '#98412d', '#ff987e', '#fff4d1');
const grain = chip('M-2-1L1-2L3 1L-1 2Z', 'M-2-1L1-2L2 0Z',
  '#a3622c', '#f7b445', '#fff0a8');
const prism = 'M-4-3L0-9L4-4L2 5L-2 7Z';
const shine = 'M-4-3L0-9L-1-2L-2 6ZM0-9L4-4L1-3Z';
const quartz = chip(prism, shine, '#413579', '#56dffe', '#f0ffff');
const amethyst = chip(prism, shine, '#47226b', '#c291ff', '#fff4ff');

const fragments = {
  grass: [leaf, earth, leaf],
  sand: [grain],
  granite: [rock, rock, leaf],
  wood: [splinter],
  shell: [shell, grain],
  crystal: [quartz, amethyst],
  sandstone: [shale, grain, shale],
  slate: [slate],
  roots: [root, leaf, earth],
};

const dustColors = {
  grass: '#bbac7b', sand: '#f7c864', granite: '#b0a1a0', wood: '#bd8a64',
  shell: '#f4d4a0', crystal: '#ad9ed6', sandstone: '#ea8450', slate: '#a29ab9', roots: '#ae9877',
};

const scatter = {
  grass: {reach: .92, rise: .85, cloud: .38},
  sand: {reach: 1.15, rise: .46, cloud: .64},
  granite: {reach: .8, rise: 1.1, cloud: .26},
  wood: {reach: 1.15, rise: .92, cloud: .22, streak: true},
  shell: {reach: 1, rise: .66, cloud: .51},
  crystal: {reach: .85, rise: 1.05, cloud: .21},
  sandstone: {reach: 1.05, rise: .7, cloud: .55},
  slate: {reach: .88, rise: .95, cloud: .29},
  roots: {reach: 1.05, rise: .81, cloud: .31, streak: true},
};

function drawContactMark(ctx, point, angle, material, unitX, unitY, elapsed, reducedMotion) {
  if (elapsed >= 420) return;
  const {streak} = scatter[material];
  ctx.save();
  ctx.translate(...point);
  ctx.scale(unitX, unitY);
  ctx.rotate(angle);
  ctx.globalAlpha = reducedMotion ? .9 : .9 * Math.min(1, (420 - elapsed) / 210);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, -1);
  ctx.lineTo(-3, -1);
  ctx.moveTo(streak ? -1 : 1, streak ? 1 : -4);
  ctx.lineTo(4, streak ? 0 : -1);
  ctx.moveTo(6, 0);
  ctx.lineTo(9, streak ? -2 : 0);
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#34261e';
  ctx.stroke();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = dustColors[material];
  ctx.stroke();
  ctx.restore();
}

// A nuvem fica junto ao chão enquanto os fragmentos seguem o vento.
function dust(ctx, elapsed, wind, material, extent, opacity) {
  const t = elapsed / 465;
  if (t >= 1) return;
  ctx.save();
  ctx.translate(wind * t * 3, -2 * t);
  ctx.scale((.25 + t) * extent, (.15 + t * .27) * extent);
  ctx.fillStyle = dustColors[material];
  ctx.globalAlpha = opacity * (1 - t * t);
  ctx.beginPath();
  ctx.moveTo(-50, 3);
  ctx.quadraticCurveTo(-49, -8, -36, -7);
  ctx.bezierCurveTo(-36, -24, -18, -24, -13, -19);
  ctx.bezierCurveTo(-5, -41, 17, -32, 19, -15);
  ctx.quadraticCurveTo(30, -24, 37, -7);
  ctx.quadraticCurveTo(46, -10, 50, 3);
  ctx.quadraticCurveTo(0, 13, -50, 3);
  ctx.fill();
  ctx.fillStyle = '#fff2b0';
  ctx.beginPath();
  ctx.moveTo(-32, -12);
  ctx.quadraticCurveTo(-29, -24, -16, -18);
  ctx.quadraticCurveTo(-25, -19, -32, -12);
  ctx.moveTo(-10, -20);
  ctx.quadraticCurveTo(0, -40, 14, -21);
  ctx.quadraticCurveTo(0, -30, -10, -20);
  ctx.fill();
  ctx.restore();
}

// Trajetórias fixas permitem pular quadros no celular sem acumular partículas.
// Distância horizontal, altura, tempo de voo em ms e escala.
const paths = [
  [-61, 27, 460, 1], [43, 43, 540, .92], [-23, 51, 570, .75], [68, 19, 410, .84],
  [-46, 13, 330, .62], [23, 34, 490, .64], [-40, 41, 510, .68],
];

export function drawDebris(ctx, {point, elapsed, unitX = 1, unitY = 1, material, compact, wind = 0, radius,
  reducedMotion = false, faceAngle = 0}) {
  const pieces = fragments[material];
  if (!point || !pieces || elapsed < 0 || elapsed >= 570) return;
  if (radius === 0) drawContactMark(ctx, point, faceAngle, material, unitX, unitY, elapsed, reducedMotion);
  if (reducedMotion && (radius === 0 || elapsed >= 420)) return;
  const {reach, rise, cloud} = scatter[material];
  ctx.save();
  ctx.translate(point[0], point[1]);
  ctx.scale(unitX, unitY);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.35;
  if (reducedMotion) {
    ctx.globalAlpha = .85;
    ctx.translate(0, -4);
    ctx.scale(.66, .66);
    pieces[0](ctx);
    ctx.restore();
    return;
  }
  const extent = radius === undefined ? 1 : Math.max(.45, Math.min(1.4, radius / 28));
  if (!compact || cloud >= .5) dust(ctx, elapsed, wind, material, extent, cloud);
  const count = radius === 0 ? (compact ? 2 : 3) : compact ? 4 : paths.length;
  for (let i = 0; i < count; i++) {
    const [range, height, duration, size] = paths[i];
    const t = elapsed / duration;
    if (t >= 1) continue;
    const piece = pieces[i % pieces.length];
    const drift = wind * t * t * (piece === leaf || piece === grain ? 5 : 1.2);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 9, (1 - t) * 3);
    ctx.translate((range * reach * t + drift) * extent, -height * rise * extent * 4 * t * (1 - t));
    ctx.rotate(i * 1.7 + Math.sign(range) * t * (piece === leaf ? 3 : 6));
    ctx.scale(size, size);
    piece(ctx);
    ctx.restore();
  }
  ctx.restore();
}
