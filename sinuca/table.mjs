import {ballGroup, THREE_COLORS} from './game.mjs';
import {CUE_LENGTH} from './gesture.mjs';
import {HEIGHT, POCKETS, RADIUS, WIDTH, firstContact} from './physics.mjs';
import {DEFAULT_TABLE_THEME, TABLE_THEMES} from './table-themes.mjs';
import {tableArtworkURL} from './table-picker.mjs';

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
  for (const pocket of POCKETS) {
    circle(ctx,pocket.x,pocket.y,26,theme.rail);
    circle(ctx,pocket.x,pocket.y,23.5,theme.trim);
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
    const tipX = ballX - visibleGap * dx * scaleX;
    const tipY = ballY - visibleGap * dy * scaleY;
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
