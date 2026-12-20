import {ballGroup, THREE_COLORS} from './game.mjs';
import {HEIGHT, POCKETS, RADIUS, WIDTH, firstContact} from './physics.mjs';

const EDGE = 43;
const PIGMENTS = ['#f5ebd2','#eeb42f','#3675c3','#cb4531','#6f438f','#df7b2a','#3f8c68','#a44940','#202b2b'];
export const TABLE_WIDTH = WIDTH + EDGE * 2;
export const TABLE_HEIGHT = HEIGHT + EDGE * 2;

export function ballColor(id,count) {
  if (count === 3 && id !== 0 && id !== 8) return THREE_COLORS[ballGroup(id,count)];
  return PIGMENTS[id > 8 ? id - 8 : id];
}

function circle(ctx,x,y,radius,fill) {
  ctx.beginPath();
  ctx.arc(x,y,radius,0,Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function rounded(ctx,x,y,w,h,radius,fill) {
  ctx.beginPath();
  ctx.roundRect(x,y,w,h,radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function grain(ctx) {
  let seed = 207;
  for (let index = 0; index < 4700; index++) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    const x = (seed & 65535) / 65535 * WIDTH;
    const y = (seed >>> 16) / 65535 * HEIGHT;
    ctx.fillStyle = index % 2 ? '#fff4d109' : '#09251f24';
    ctx.fillRect(x,y,2,1);
  }
}

function makeSurface() {
  const canvas = document.createElement('canvas');
  canvas.width = TABLE_WIDTH;
  canvas.height = TABLE_HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.translate(EDGE, EDGE);
  const wood = ctx.createLinearGradient(0,-EDGE,70,HEIGHT + EDGE);
  wood.addColorStop(0,'#754b30');
  wood.addColorStop(.48,'#452b23');
  wood.addColorStop(1,'#241916');
  rounded(ctx,-EDGE,-EDGE,TABLE_WIDTH,TABLE_HEIGHT,29,wood);
  rounded(ctx,-35,-35,WIDTH + 70,HEIGHT + 70,24,'#b5814c');
  rounded(ctx,-32,-32,WIDTH + 64,HEIGHT + 64,22,'#392820');
  rounded(ctx,-17,-17,WIDTH + 34,HEIGHT + 34,18,'#153e30');
  const felt = ctx.createRadialGradient(445,140,20,445,210,590);
  felt.addColorStop(0,'#377459');
  felt.addColorStop(1,'#245441');
  rounded(ctx,0,0,WIDTH,HEIGHT,15,felt);
  grain(ctx);
  ctx.strokeStyle = '#bfd3a132';
  ctx.setLineDash([5,7]);
  ctx.beginPath();
  ctx.moveTo(WIDTH / 4,5);
  ctx.lineTo(WIDTH / 4,HEIGHT - 5);
  ctx.stroke();
  ctx.setLineDash([]);
  circle(ctx,WIDTH / 4,HEIGHT / 2,3,'#c8d3a65c');
  circle(ctx,620,HEIGHT / 2,3,'#c8d3a65c');
  for (let index = 1; index < 8; index++) {
    if (index !== 4) {
      circle(ctx,WIDTH / 8 * index,-25,3,'#d7b77f');
      circle(ctx,WIDTH / 8 * index,HEIGHT + 25,3,'#d7b77f');
    }
    if (index % 2 === 0) {
      circle(ctx,-25,HEIGHT / 8 * index,3,'#d7b77f');
      circle(ctx,WIDTH + 25,HEIGHT / 8 * index,3,'#d7b77f');
    }
  }
  for (const pocket of POCKETS) {
    circle(ctx,pocket.x,pocket.y,26,'#0d251c');
    circle(ctx,pocket.x,pocket.y,22,'#111615');
    circle(ctx,pocket.x + 1,pocket.y - 2,16,'#080d0c');
  }
  return canvas;
}

function drawBall(ctx,ball,count) {
  const {id,x,y} = ball;
  circle(ctx,x + 1,y + 3,RADIUS + 1,'#07191277');
  circle(ctx,x,y,RADIUS,ballColor(id,count));
  if (count !== 3 && id > 8) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#f0e7d0';
    ctx.fillRect(x - RADIUS,y - RADIUS,2 * RADIUS,5);
    ctx.fillRect(x - RADIUS,y + RADIUS - 5,2 * RADIUS,5);
    ctx.restore();
  }
  const shading = ctx.createRadialGradient(x - 4,y - 5,1,x,y,12);
  shading.addColorStop(0,'#ffffff80');
  shading.addColorStop(.52,'#ffffff05');
  shading.addColorStop(1,'#00000073');
  circle(ctx,x,y,RADIUS,shading);
  if (id !== 0) {
    circle(ctx,x,y,5.5,'#fcf2d9');
    ctx.fillStyle = '#1b2422';
    ctx.font = 'bold 8px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(id,x,y + .3);
  }
}

function drawCue(ctx,cue,angle,gap) {
  ctx.save();
  ctx.translate(cue.x,cue.y);
  ctx.rotate(angle);
  const wood = ctx.createLinearGradient(0,-4,0,4);
  wood.addColorStop(0,'#d79858');
  wood.addColorStop(.38,'#c08049');
  wood.addColorStop(1,'#593424');
  rounded(ctx,-gap - 180,-3.7,180,7.4,3,wood);
  rounded(ctx,-gap - 114,-2.5,114,5,2,'#edd299');
  rounded(ctx,-gap - 10,-2.5,10,5,2,'#76a8ae');
  ctx.restore();
}

function drawContact(ctx,effect,count) {
  const {type,x,y,strength,progress} = effect;
  ctx.save();
  if (type === 'pocket') {
    const eased = 1 - (1 - progress) ** 2;
    ctx.translate(effect.fromX+(x-effect.fromX)*eased,effect.fromY+(y-effect.fromY)*eased);
    ctx.scale(1 - eased * .84,1 - eased * .84);
    ctx.globalAlpha = 1 - progress;
    drawBall(ctx,{id:effect.id,x:0,y:0},count);
  } else {
    ctx.strokeStyle = type === 'rail' ? '#b3e6c9' : '#ffe0a1';
    ctx.globalAlpha = (1-progress) * (.23 + .5*strength);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x,y,4 + progress*(12 + strength*10),0,Math.PI*2);
    ctx.stroke();
  }
  ctx.restore();
}

export function createTable(canvas) {
  const ctx = canvas.getContext('2d');
  const surface = makeSurface();
  function paint(game,{angle=0,power=0,placement=null,aim=false,frame,stroke,effects=[]}={}) {
    const density = Math.min(2,window.devicePixelRatio || 1);
    const width = Math.round(canvas.clientWidth * density);
    const height = Math.round(canvas.clientHeight * density);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / TABLE_WIDTH,0,0,height / TABLE_HEIGHT,0,0);
    ctx.clearRect(0,0,TABLE_WIDTH,TABLE_HEIGHT);
    ctx.drawImage(surface,0,0);
    ctx.save();
    ctx.translate(EDGE, EDGE);
    ctx.beginPath();
    ctx.roundRect(-20,-20,WIDTH + 40,HEIGHT + 40,17);
    ctx.clip();
    if (aim) {
      const cue = game.balls[0];
      const contact = firstContact(game.balls,angle);
      ctx.beginPath();
      ctx.setLineDash([7,7]);
      ctx.strokeStyle = '#f8f2d8b5';
      ctx.lineWidth = 1.4;
      ctx.moveTo(cue.x,cue.y);
      ctx.lineTo(contact.x,contact.y);
      ctx.stroke();
      ctx.setLineDash([]);
      if (contact.ball) {
        const {x,y} = contact.ball;
        const normalX = (x - contact.x) / (2 * RADIUS);
        const normalY = (y - contact.y) / (2 * RADIUS);
        circle(ctx,contact.x,contact.y,RADIUS,'#fff5cd40');
        ctx.save();
        ctx.beginPath();
        ctx.rect(0,0,WIDTH,HEIGHT);
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(x + normalX * RADIUS,y + normalY * RADIUS);
        ctx.lineTo(x + normalX * 63,y + normalY * 63);
        ctx.strokeStyle = '#f3d18dc9';
        ctx.stroke();
        ctx.restore();
      }
      drawCue(ctx,cue,angle,18 + power * 82);
    }
    if (stroke) drawCue(ctx,frame[0],stroke.angle,stroke.gap);
    for (const ball of frame ?? game.balls) if (!ball.down) drawBall(ctx,ball,game.count);
    for (const effect of effects) drawContact(ctx,effect,game.count);
    if (aim && power > 0) {
      const cue = game.balls[0];
      ctx.strokeStyle = '#f3d18d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cue.x,cue.y,RADIUS + 5,angle - Math.PI / 2,angle - Math.PI / 2 + power * 2 * Math.PI);
      ctx.stroke();
    }
    if (placement) {
      ctx.globalAlpha = .76;
      drawBall(ctx,{...placement,id:0},game.count);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  function position(event) {
    const box = canvas.getBoundingClientRect();
    return {x:(event.clientX - box.left) / box.width * TABLE_WIDTH - EDGE,
      y:(event.clientY - box.top) / box.height * TABLE_HEIGHT - EDGE};
  }
  return {paint,position};
}
