import {characterPose} from './motion.mjs';
import {drawEquippedWeapon} from './arsenal.mjs';

const ink = '#243343';
const cream = '#fff3d5';
const rivalOrange = '#ffad79';

function oval(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
}

function shape(ctx, color, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
}

const artists = {
  brisa(ctx) {
    shape(ctx, '#36aaa1', [[-3,-20],[-14,-24],[-25,-19],[-22,-13],[-12,-17],[0,-15]]);
    oval(ctx, -1, -9, 11, 8, '#66b9dc');
    oval(ctx, 0, -23, 10, 11, '#8bd0ec');
    oval(ctx, 3, -21, 7, 7, '#efb182');
    oval(ctx, 5, -25, 5, 3, '#3c657d');
    oval(ctx, 9, -25, 2, 2, '#c4e7e8');
    oval(ctx, -4, -2, 5, 2, '#305c78');
    oval(ctx, 6, -2, 4, 2, '#305c78');
  },
  duna(ctx) {
    shape(ctx, '#dc9945', [[-10,-5],[-7,-17],[4,-17],[11,-6]]);
    oval(ctx, -3, -23, 9, 10, '#62424a');
    oval(ctx, 2, -22, 8, 8, '#d89062');
    oval(ctx, 6, -23, 1.1, 1.3, ink);
    oval(ctx, -2, -32, 9, 6, '#e9ac51');
    oval(ctx, -2, -29, 16, 3, '#f4c36b');
    oval(ctx, -5, -2, 5, 2, '#784e44');
    oval(ctx, 5, -2, 5, 2, '#784e44');
  },
  casca(ctx) {
    oval(ctx, -6, -2, 5, 3, '#a0c680');
    oval(ctx, 8, -2, 5, 3, '#a0c680');
    oval(ctx, -4, -13, 15, 12, '#4c8465');
    shape(ctx, '#7bb471', [[-15,-12],[-10,-20],[-2,-20],[5,-13],[-2,-6],[-10,-6]]);
    oval(ctx, 11, -14, 8, 7, '#b5d28b');
    oval(ctx, 14, -16, 1.1, 1.3, ink);
  },
  salto(ctx) {
    oval(ctx, -10, -8, 5, 5, cream);
    oval(ctx, -1, -12, 10, 10, '#e8818f');
    oval(ctx, -3, -35, 3.4, 10, '#e8818f');
    oval(ctx, 5, -34, 3.4, 9, '#f197a0');
    oval(ctx, 2, -23, 10, 9, '#f197a0');
    oval(ctx, 5, -12, 6, 6, cream);
    oval(ctx, 7, -24, 1.1, 1.3, ink);
    oval(ctx, -3, -2, 5, 2, '#b65573');
    oval(ctx, 8, -2, 5, 2, '#b65573');
  },
  lumo(ctx) {
    oval(ctx, -9, -3, 7, 3, '#844524');
    oval(ctx, 8, -3, 7, 3, '#844524');
    oval(ctx, 0, -15, 13, 12, '#df8442');
    oval(ctx, 0, -32, 13, 12, '#f6c55d');
    shape(ctx, '#ee9f4e', [[-6,-41],[1,-51],[7,-42]]);
    oval(ctx, 5, -32, 5, 5, '#fff5c7');
    oval(ctx, 6, -32, 1.6, 2.1, ink);
    oval(ctx, -4, -17, 5, 5, '#f4be65');
  },
  nevoa(ctx) {
    shape(ctx, '#8f78bb', [[-6,-32],[-25,-29],[-17,-11],[5,-13]]);
    oval(ctx, -5, -3, 7, 3, '#473d75');
    oval(ctx, 7, -3, 6, 3, '#473d75');
    shape(ctx, '#675594', [[-11,-5],[-7,-30],[7,-28],[13,-5]]);
    oval(ctx, 0, -35, 13, 12, '#a698cd');
    shape(ctx, '#cec4ea', [[-11,-34],[0,-49],[12,-37],[4,-32]]);
    oval(ctx, 7, -32, 5, 6, '#eee7f9');
    oval(ctx, 9, -33, 1.5, 2, ink);
  },
};

// Uma coluna por personagem, quatro linhas de poses com os pés na base da célula.
const kits = ['brisa', 'duna', 'casca', 'salto', 'lumo', 'nevoa'];
const portraits = new Map();
let sheet;
const details = {
  brisa: {color: '#5af6e3', eye: [97, 41, '#f2a772'], scarf: .29},
  duna: {color: '#ffb953', eye: [102, 41, '#ee9c63'], scarf: .16},
  casca: {color: '#a5ef77', eye: [132, 15, '#c5d85a']},
  salto: {color: '#ff9861', eye: [106, 65, '#ef8347']},
  lumo: {color: '#ffcf55', eye: [95, 55, '#f8b43a'], scarf: .16},
  nevoa: {color: '#d1adff', eye: [86, 45, '#f3a263'], scarf: .13},
};

function drawIdle(ctx, image, kit, pose, height) {
  const w = image.naturalWidth, h = image.naturalHeight;
  const {eye, scarf} = details[kit];
  ctx.save();
  ctx.scale(height / h, height / h);
  ctx.translate(-w * .55, -h);
  // A ponta do tecido ou das orelhas oscila em torno da costura.
  const split = scarf ? Math.round(w * scarf) : 0;
  const top = kit === 'salto' ? 34 : kit === 'duna' ? 34 : 0;
  if (top) {
    // A costura fica fixa enquanto a ponta do chapéu ou das orelhas oscila.
    const drift = pose.accent * (kit === 'salto' ? .16 : .085);
    ctx.save();
    ctx.transform(1, 0, drift, 1, -top * drift, 0);
    ctx.drawImage(image, 0, 0, w, top, 0, 0, w, top);
    ctx.restore();
  }
  if (split) {
    const drift = pose.accent * .1;
    ctx.save();
    ctx.translate(0, top);
    ctx.transform(1, drift, 0, 1, 0, -split * drift);
    ctx.drawImage(image, 0, top, split, h - top, 0, 0, split, h - top);
    ctx.restore();
  }
  ctx.drawImage(image, split, top, w - split, h - top, split, top, w - split, h - top);
  const [x, y, tint] = eye;
  if ((pose.blink || pose.dizzy) && kit !== 'lumo') {
    const size = kit === 'casca' ? 10 : 6;
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pose.blink && !pose.dizzy && kit !== 'lumo') {
    const size = kit === 'casca' ? 10 : 6;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.quadraticCurveTo(x, y + size * .7, x + size, y);
    ctx.stroke();
  }
  if (kit === 'lumo' && !pose.dizzy) {
    ctx.fillStyle = '#fff8ad';
    ctx.beginPath();
    ctx.arc(x, y, pose.blink ? 1 : 5 + pose.accent * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pose.dizzy) drawSpiral(ctx, x, y, kit === 'casca' ? 8 : 6);
  ctx.restore();
}

function drawPose(ctx, fighter, pose, row) {
  const kit = fighter.kit;
  const height = kit === 'casca' ? 46 : 57;
  if (sheet && row >= 0) {
    const tile = sheet.naturalWidth / kits.length;
    const size = row === 3 ? 45 : row === 2 ? 54 : row === 1 ? height * .93 : height;
    ctx.drawImage(sheet, kits.indexOf(kit) * tile, row * tile, tile, tile,
      -size * (row < 2 ? .57 : .5), 1 - size, size, size);
  } else if (portraits.has(kit)) {
    drawIdle(ctx, portraits.get(kit), kit, pose, height);
  } else (artists[kit] ?? artists.brisa)(ctx);
}

function drawSpiral(ctx, x, y, radius) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1, radius * .27);
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 1; i <= 16; i++) {
    const t = i * .72, r = i * radius / 16;
    ctx.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
  }
  ctx.stroke();
}

function drawRivalRibbon(ctx, kit, accent) {
  // A fita acompanha a pose sem precisar recolorir o sprite ou carregar outro atlas.
  const y = kit === 'casca' ? -24 : -30;
  const tail = y + accent * 3;
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = ink;
  shape(ctx, rivalOrange, [[-5, y - 3], [-14, y - 5], [-29, tail - 3],
    [-25, tail + 1], [-29, tail + 6], [-14, y + 3], [-5, y + 3]]);
  ctx.beginPath();
  ctx.moveTo(-10, y - 1);
  ctx.quadraticCurveTo(-17, y - 2, -25, tail + 1);
  ctx.strokeStyle = cream;
  ctx.stroke();
  oval(ctx, -5, y, 3.2, 3.2, rivalOrange);
}

function drawSurprise(ctx, intensity) {
  ctx.save();
  ctx.globalAlpha *= Math.min(1, intensity * 2.5);
  ctx.translate(-11 - 4 * (1 - intensity), -52 - 3 * (1 - intensity));
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.1;
  shape(ctx, cream, [[-1.3, -8], [1.5, -8], [1, -2], [-.7, -2]]);
  oval(ctx, .1, .6, 1.2, 1.2, cream);
  ctx.restore();
}

function drawCharge(ctx, charge, now, color, compact, reduced) {
  ctx.save();
  const ready = Math.max(0, Math.min(1, (charge - .82) / .18));
  const pulse = reduced ? .5 : .5 + Math.sin(now / 72) * .5;
  const radius = 6 + charge * 5;
  ctx.beginPath();
  ctx.ellipse(18, -18, radius + ready * pulse * 2, 4 + charge * 2,
    0, -Math.PI * .8, -Math.PI * .8 + Math.PI * 1.6 * charge);
  ctx.lineWidth = 1.2 + ready * .8;
  ctx.strokeStyle = color;
  ctx.globalAlpha = .24 + charge * .42 + ready * pulse * .2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(18, -18, 1.2 + charge * 1.4 + ready * pulse, 0, Math.PI * 2);
  ctx.fillStyle = cream;
  ctx.globalAlpha = .4 + charge * .4 + ready * pulse * .2;
  ctx.fill();

  ctx.lineWidth = 1.6;
  ctx.strokeStyle = color;
  ctx.fillStyle = cream;
  ctx.globalAlpha = .35 + charge * .5;
  for (let i = 0; i < (reduced || compact ? 0 : 3); i++) {
    const phase = (now / 600 + i / 3) % 1;
    const x = -22 - Math.sin(phase * Math.PI) * 8 + i * 4;
    const y = -4 - phase * (16 + charge * 18);
    ctx.beginPath();
    ctx.arc(x, y, 1 + charge * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (ready > 0) {
    ctx.globalAlpha = ready * (.35 + pulse * .25);
    ctx.beginPath();
    ctx.arc(18, -18, radius + 3 + pulse * 2, -.5, 1.2);
    ctx.strokeStyle = cream;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCharacter(ctx, fighter, y, options = {}) {
  const {seat = 0, angle = 45, active, now = 0, stride, direction, charge = 0,
    recoil = 0, reaction = 0, dizzy, result = 0, showWeapon = true, reduced, variant = false,
    preparation = 0, compact = false} = options;
  const brace = active && !reduced && !result ? Math.max(charge, preparation) : 0;
  const surprise = reduced || result ? 0 : options.surprise || 0;
  const burial = reduced || result ? 0 : options.burial || 0;
  const pose = characterPose(fighter.kit, fighter.weapon, options);
  pose.dizzy = Boolean(dizzy && !reduced && !result);
  const walking = !reduced && stride > 0 && stride < 1;
  const row = result > 0 ? 2 : result < 0 ? 3 : reduced ? -1 : walking ? 0 :
    brace > .08 || recoil > .2 || reaction > .45 && !pose.dizzy ? 1 : -1;
  ctx.save();
  ctx.translate(fighter.x, y);
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  if (walking) {
    ctx.fillStyle = options.dust;
    ctx.globalAlpha = 1 - stride;
    for (let n = 0; n < 3; n++) {
      ctx.beginPath();
      ctx.arc(-direction * (8 + stride * 6 + n * 4), -2 - stride * (n + 1) * 4, 3 - n * .6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.scale(options.facing ?? (seat ? -1 : 1), 1);
  if (burial) {
    ctx.save();
    ctx.fillStyle = options.dust || ink;
    ctx.globalAlpha *= burial * .7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 13 + burial * 5, 2.5 + burial, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.rect(-78, -95, 156, 96);
    ctx.clip();
  }
  ctx.translate(-pose.kick - surprise * 1.7 - brace * 1.6, burial * 11 - pose.lift - surprise * 3.5 + brace * 1.25);
  ctx.save();
  ctx.rotate(pose.lean - surprise * .17 - brace * .058);
  ctx.scale(1 + pose.squash * .35, 1 - pose.squash + surprise * .065);
  drawPose(ctx, fighter, pose, row);
  if (variant) drawRivalRibbon(ctx, fighter.kit, pose.accent);
  if (surprise) drawSurprise(ctx, surprise);
  if (charge) drawCharge(ctx, charge, now, details[fighter.kit].color, compact, reduced);
  ctx.restore();

  // O corpo acompanha a mira, mas o ângulo absoluto continua sendo o da guia.
  if (showWeapon && !result) {
    const pull = active && !reduced ? brace * 2.6 + pose.kick * .52 : 0;
    const equipped = drawEquippedWeapon(ctx, fighter.weapon, active ? angle + (reduced ? 0 : recoil * 7) : 12, pull);
    if (active && !equipped) {
      const radians = angle * Math.PI / 180;
      oval(ctx, 11 + Math.cos(radians) * 8, -15 - Math.sin(radians) * 8, 3.5, 3.5, '#f4c56b');
    }
  }
  ctx.restore();
}

export function loadCharacters(onReady) {
  const atlas = new Image();
  atlas.onload = () => { sheet = atlas; onReady(); };
  atlas.src = new URL('./art/poses.webp', import.meta.url);
  for (const kit of kits) {
    const image = new Image();
    image.onload = () => { portraits.set(kit, image); onReady(); };
    image.src = new URL('./art/' + kit + '.png', import.meta.url);
  }
}
