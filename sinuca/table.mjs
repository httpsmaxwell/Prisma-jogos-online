import {ballGroup, THREE_COLORS} from './game.mjs';
import {CUE_LENGTH} from './gesture.mjs';
import {HEIGHT, POCKETS, RADIUS, WIDTH, firstContact} from './physics.mjs';
import {DEFAULT_TABLE_THEME, TABLE_THEMES} from './table-themes.mjs';
import {tableArtworkURL} from './table-picker.mjs';

const EDGE = 43;
const CUSHION_DEPTH = 17;
const POCKET_MOUTH = 23;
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

function drawCushion(ctx,x,y,length,angle,felt) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  // The beveled ends run into the pocket, with the cushion face on the rail line.
  ctx.beginPath();
  ctx.moveTo(18,-CUSHION_DEPTH);
  ctx.lineTo(length - 18,-CUSHION_DEPTH);
  ctx.lineTo(length - 26,0);
  ctx.lineTo(26,0);
  ctx.closePath();
  ctx.fillStyle = felt;
  ctx.fill();
  const bevel = ctx.createLinearGradient(0,-CUSHION_DEPTH,0,0);
  bevel.addColorStop(0,'#090e14b0');
  bevel.addColorStop(.25,'#11192220');
  bevel.addColorStop(.64,'#e3edf444');
  bevel.addColorStop(.70,'#b7c9d12e');
  bevel.addColorStop(.74,'#0d141d48');
  bevel.addColorStop(1,'#0b141bc9');
  ctx.fillStyle = bevel;
  ctx.fill();
  ctx.strokeStyle = '#11161a90';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function drawPocket(ctx,pocket,theme) {
  const {x,y} = pocket;
  const outsideX = Math.sign(x - WIDTH / 2);
  const outsideY = Math.sign(y - HEIGHT / 2);
  const rim = ctx.createLinearGradient(x + 15 * outsideX,y + 15 * outsideY,x - 15 * outsideX,y - 15 * outsideY);
  rim.addColorStop(0,theme.trim);
  rim.addColorStop(.48,theme.rail);
  rim.addColorStop(1,'#13171b');
  circle(ctx,x,y,POCKET_MOUTH + 4,rim);
  const cavity = ctx.createRadialGradient(x + 5 * outsideX,y + 5 * outsideY,6,x,y,POCKET_MOUTH);
  cavity.addColorStop(0,'#020406');
  cavity.addColorStop(.73,'#080b0e');
  cavity.addColorStop(1,'#32363c');
  circle(ctx,x,y,POCKET_MOUTH,cavity);
}

function makeSurface(theme, artwork) {
  const canvas = document.createElement('canvas');
  canvas.width = artwork?.naturalWidth ?? TABLE_WIDTH;
  canvas.height = artwork?.naturalHeight ?? TABLE_HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / TABLE_WIDTH,canvas.height / TABLE_HEIGHT);
  if (!artwork) {
    rounded(ctx,0,0,TABLE_WIDTH,TABLE_HEIGHT,27,theme.rail);
    rounded(ctx,7,7,TABLE_WIDTH - 14,TABLE_HEIGHT - 14,22,theme.trim);
    rounded(ctx,10,10,TABLE_WIDTH - 20,TABLE_HEIGHT - 20,20,theme.rail);
  }
  ctx.fillStyle = theme.felt;
  ctx.fillRect(EDGE,EDGE,WIDTH,HEIGHT);
  if (artwork) ctx.drawImage(artwork,0,0,TABLE_WIDTH,TABLE_HEIGHT);
  ctx.translate(EDGE, EDGE);
  for (const pocket of POCKETS) drawPocket(ctx,pocket,theme);
  for (const x of [0,WIDTH / 2]) {
    drawCushion(ctx,x,0,WIDTH / 2,0,theme.felt);
    drawCushion(ctx,WIDTH - x,HEIGHT,WIDTH / 2,Math.PI,theme.felt);
  }
  drawCushion(ctx,0,HEIGHT,HEIGHT,-Math.PI / 2,theme.felt);
  drawCushion(ctx,WIDTH,0,HEIGHT,Math.PI / 2,theme.felt);
  return canvas;
}

function drawBall(ctx,ball,count) {
  const {id,x,y} = ball;
  const striped = count !== 3 && id > 8;
  const color = ballColor(id,count);
  circle(ctx,x + 1,y + 2.5,RADIUS + .75,'#080b10a8');
  circle(ctx,x,y,RADIUS,striped ? '#fff6df' : color);
  if (striped) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = color;
    ctx.fillRect(x - RADIUS,y - 4.75,2 * RADIUS,9.5);
    ctx.restore();
  }
  const shading = ctx.createRadialGradient(x - 4,y - 5,.8,x + 1,y + 2,RADIUS + 3);
  shading.addColorStop(0,'#ffffffac');
  shading.addColorStop(.48,'#ffffff08');
  shading.addColorStop(1,'#00000078');
  circle(ctx,x,y,RADIUS,shading);
  ctx.beginPath();
  ctx.arc(x,y,RADIUS - .65,0,Math.PI * 2);
  ctx.strokeStyle = id === 8 ? '#e1ebedc4' : '#0c131b9c';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  if (id !== 0) {
    circle(ctx,x,y,6.15,'#fffaea');
    ctx.fillStyle = '#10171a';
    ctx.font = 'bold 10px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(id,x,y + .3);
  }
}

function strokeGuide(ctx,color) {
  ctx.strokeStyle = '#141821e8';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.stroke();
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

export function createTable(canvas,cueVisual,repaint) {
  const ctx = canvas.getContext('2d');
  const surfaces = new Map();

  function surfaceFor(game) {
    const id = Object.hasOwn(TABLE_THEMES,game.tableTheme) ? game.tableTheme : DEFAULT_TABLE_THEME;
    const theme = TABLE_THEMES[id];
    if (!surfaces.has(id)) {
      const entry = {image:makeSurface(theme),illustrated:false};
      surfaces.set(id,entry);
      const artwork = new Image();
      artwork.onload = () => {
        entry.image = makeSurface(theme,artwork);
        entry.illustrated = true;
        if (canvas.dataset.tableTheme === id) repaint();
      };
      artwork.src = tableArtworkURL(id);
    }
    const {image,illustrated} = surfaces.get(id);
    if (canvas.dataset.tableTheme !== id) {
      canvas.dataset.tableTheme = id;
      canvas.setAttribute('aria-label','Mesa de sinuca ' + theme.name);
    }
    canvas.toggleAttribute('data-table-illustrated',illustrated);
    return image;
  }

  function positionCue(ball,cue) {
    const {angle,gap,seat,grip} = cue;
    const box = canvas.getBoundingClientRect();
    const scaleX = box.width / TABLE_WIDTH;
    const scaleY = box.height / TABLE_HEIGHT;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const ballX = box.x + (ball.x + EDGE) * scaleX;
    const ballY = box.y + (ball.y + EDGE) * scaleY;
    const backX = dx > 0 ? ballX / (dx * scaleX) : (ballX - innerWidth) / (dx * scaleX);
    const backY = dy > 0 ? ballY / (dy * scaleY) : (ballY - innerHeight) / (dy * scaleY);
    // Keep the tip and part of the shaft visible when the white ball hugs a rail.
    const visibleGap = Math.min(gap,Math.max(12,Math.min(dx ? backX : Infinity,dy ? backY : Infinity) - 24));
    // Anchor the cue and the guides in the same coordinate space as the felt.
    const tipX = (ball.x + EDGE - visibleGap * dx) * scaleX;
    const tipY = (ball.y + EDGE - visibleGap * dy) * scaleY;
    const radians = Math.atan2(dy * scaleY,dx * scaleX);
    const width = CUE_LENGTH * Math.hypot(dx * scaleX,dy * scaleY);
    const height = Math.max(5,15 * Math.hypot(dy * scaleX,dx * scaleY));
    cueVisual.style.width = width + 'px';
    cueVisual.style.height = height + 'px';
    cueVisual.style.transform = 'translate(' + (tipX - width) + 'px,' + (tipY - height / 2) + 'px) rotate(' + radians + 'rad)';
    cueVisual.dataset.seat = seat;
    cueVisual.toggleAttribute('data-grip',grip);
    cueVisual.hidden = false;
  }

  function paint(game,{angle=0,power=0,placement=null,aim=false,frame,cue,effects=[]}={}) {
    const density = Math.min(2,window.devicePixelRatio || 1);
    const width = Math.round(canvas.clientWidth * density);
    const height = Math.round(canvas.clientHeight * density);
    if (!width || !height) { cueVisual.hidden = true; return; }
    if (cue) positionCue((frame ?? game.balls)[0],cue);
    else cueVisual.hidden = true;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / TABLE_WIDTH,0,0,height / TABLE_HEIGHT,0,0);
    ctx.clearRect(0,0,TABLE_WIDTH,TABLE_HEIGHT);
    ctx.drawImage(surfaceFor(game),0,0,TABLE_WIDTH,TABLE_HEIGHT);
    ctx.save();
    ctx.translate(EDGE, EDGE);
    ctx.beginPath();
    ctx.roundRect(-27,-27,WIDTH + 54,HEIGHT + 54,19);
    ctx.clip();
    if (aim) {
      const cue = game.balls[0];
      const contact = firstContact(game.balls,angle);
      ctx.beginPath();
      ctx.setLineDash([9,5]);
      ctx.moveTo(cue.x,cue.y);
      ctx.lineTo(contact.x,contact.y);
      strokeGuide(ctx,'#fff8df');
      ctx.setLineDash([]);
      if (contact.ball) {
        const {x,y} = contact.ball;
        const normalX = (x - contact.x) / (2 * RADIUS);
        const normalY = (y - contact.y) / (2 * RADIUS);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0,0,WIDTH,HEIGHT);
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(x + normalX * RADIUS,y + normalY * RADIUS);
        ctx.lineTo(x + normalX * 63,y + normalY * 63);
        strokeGuide(ctx,'#ffd99b');
        ctx.restore();
        ctx.beginPath();
        ctx.arc(contact.x,contact.y,RADIUS,0,Math.PI * 2);
        strokeGuide(ctx,'#fff8df');
      }
    }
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
