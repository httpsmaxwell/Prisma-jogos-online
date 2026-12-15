import {drawEquippedWeapon} from './arsenal.mjs';

const ink = '#243343';
const cream = '#fff3d5';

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

export function drawCharacter(ctx, fighter, y, {seat = 0, angle = 45, active = false,
  now = 0, recoil = 0, reaction = 0, dizzy = false, result = 0, showWeapon = true} = {}) {
  ctx.save();
  ctx.translate(fighter.x, y);
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;

  if (fighter.shield) {
    ctx.strokeStyle = '#eeb349';
    oval(ctx, 0, -20, 22, 24, 'rgba(252, 205, 95, .18)');
    ctx.strokeStyle = ink;
  }
  if (active) {
    const top = fighter.kit === 'salto' ? -50 : -43;
    shape(ctx, cream, [[-4,top],[4,top],[0,top + 5]]);
  }
  ctx.scale(seat ? -1 : 1, 1);
  const breath = now ? Math.sin(now / 380 + seat) * .018 : 0;
  const bounce = now && result > 0 ? Math.abs(Math.sin(now / 150)) * 5 : 0;
  ctx.translate(-recoil * 4, -bounce);
  ctx.rotate(reaction * -.18 + (result < 0 ? -.22 : 0));
  ctx.scale(1 + recoil * .06, 1 + breath - reaction * .12 - (result < 0 ? .12 : 0));
  const portrait = portraits.get(fighter.kit);
  if (portrait) {
    const height = fighter.kit === 'casca' ? 46 : 57;
    const width = height * portrait.naturalWidth / portrait.naturalHeight;
    ctx.drawImage(portrait, -width * .55, -height, width, height);
  } else (artists[fighter.kit] ?? artists.brisa)(ctx);

  const equipped = showWeapon && drawEquippedWeapon(ctx, fighter.weapon, active ? angle + recoil * 9 : 12);
  if (active && !equipped) {
    // A semente luminosa mostra para onde o personagem está mirando.
    const radians = angle * Math.PI / 180;
    oval(ctx, 11 + Math.cos(radians) * 8, -15 - Math.sin(radians) * 8, 3.5, 3.5, '#f4c56b');
  }
  if (dizzy || result < 0) {
    ctx.strokeStyle = '#fff1ae';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 20; i++) {
      const t = i * .56, r = i * .28;
      const sx = 7 + Math.cos(t) * r, sy = -33 + Math.sin(t) * r;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }
  ctx.restore();
}
const portraits = new Map();

export function loadCharacters(onReady) {
  for (const kit of ['brisa', 'duna', 'casca', 'salto', 'lumo', 'nevoa']) {
    const image = new Image();
    image.onload = () => { portraits.set(kit, image); onReady(); };
    image.src = new URL('./art/' + kit + '.png', import.meta.url);
  }
}
