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

export function drawDebris(ctx, {point, elapsed, unitX = 1, unitY = 1, material, compact, wind = 0, radius, reducedMotion = false}) {
  const pieces = fragments[material];
  if (reducedMotion || !point || !pieces || elapsed < 0 || elapsed >= 570) return;
  ctx.save();
  ctx.translate(point[0], point[1]);
  ctx.scale(unitX, unitY);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.35;
  const grainy = material === 'sand' || material === 'sandstone' || material === 'shell';
  const extent = radius === undefined ? 1 : Math.max(.45, Math.min(1.4, radius / 28));
  if (!compact || grainy) dust(ctx, elapsed, wind, material, extent, grainy ? .62 : .32);
  const count = compact ? 4 : paths.length;
  for (let i = 0; i < count; i++) {
    const [range, height, duration, size] = paths[i];
    const t = elapsed / duration;
    if (t >= 1) continue;
    const piece = pieces[i % pieces.length];
    const drift = wind * t * t * (piece === leaf || piece === grain ? 5 : 1.2);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 9, (1 - t) * 3);
    ctx.translate((range * t + drift) * extent, -height * extent * 4 * t * (1 - t));
    ctx.rotate(i * 1.7 + Math.sign(range) * t * (piece === leaf ? 3 : 6));
    ctx.scale(size, size);
    piece(ctx);
    ctx.restore();
  }
  ctx.restore();
}
