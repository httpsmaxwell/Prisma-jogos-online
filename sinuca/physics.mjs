export const WIDTH = 900;
export const HEIGHT = 450;
export const RADIUS = 11;
export const POCKETS = [
  {x: 0, y: 0}, {x: WIDTH / 2, y: 0}, {x: WIDTH, y: 0},
  {x: 0, y: HEIGHT}, {x: WIDTH / 2, y: HEIGHT}, {x: WIDTH, y: HEIGHT},
];
const POCKET_RADIUS = 23;
const DIAMETER = RADIUS * 2;
const REST_SPEED = 7;
const LEGACY_ROLL_DRAG = 1.08;
export const FELT_DRAG = .74;
export const MAX_SPIN = .8;

// The offset is relative to the face of the white ball and the shot direction.
export function validSpin(x, y) {
  return Number.isFinite(x) && Number.isFinite(y) && Math.hypot(x,y) <= MAX_SPIN + 1e-9;
}

export function shotSpeed(power, opening) {
  return 75 + power * 1130 + power ** 3 * (opening ? 595 : 285);
}

export function canPlace(balls, x, y, omit = 0) {
  return Number.isFinite(x) && Number.isFinite(y) &&
    x >= RADIUS && x <= WIDTH - RADIUS && y >= RADIUS && y <= HEIGHT - RADIUS &&
    POCKETS.every(pocket => Math.hypot(x - pocket.x, y - pocket.y) > POCKET_RADIUS + 4) &&
    balls.every(ball => ball.id === omit || ball.down || Math.hypot(x - ball.x, y - ball.y) >= DIAMETER + .5);
}

export function freePosition(balls, x, y, omit = 0) {
  if (canPlace(balls, x, y, omit)) return {x, y};
  for (let radius = 24; radius <= 240; radius += 24) {
    for (let step = 0; step < 16; step++) {
      const angle = step * Math.PI / 8;
      const next = {x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius};
      if (canPlace(balls, next.x, next.y, omit)) return next;
    }
  }
  return {x: WIDTH / 4, y: HEIGHT / 2};
}

function collide(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  if (distance >= DIAMETER) return false;
  const nx = distance ? dx / distance : 1, ny = distance ? dy / distance : 0;
  const correction = (DIAMETER - distance + .001) / 2;
  a.x -= nx * correction;
  a.y -= ny * correction;
  b.x += nx * correction;
  b.y += ny * correction;
  const relative = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (relative <= 0) return false;
  const impulse = relative * .985;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  return impulse;
}

function orderedContacts(balls) {
  const contacts = [];
  for (let i = 0; i < balls.length - 1; i++) {
    const a = balls[i];
    if (a.down) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (b.down) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const squared = dx * dx + dy * dy;
      if (squared >= DIAMETER ** 2) continue;
      const distance = Math.sqrt(squared);
      const closing = distance ? ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / distance : 0;
      const age = closing > 0 ? (DIAMETER - distance) / closing : -Infinity;
      contacts.push({a,b,age});
    }
  }
  // Estimate which contacts began earlier in this step before resolving a cluster.
  return contacts.sort((a,b)=>a.age === b.age ? 0 : b.age - a.age);
}

function cushion(ball, spin) {
  let hit = false;
  if (ball.x < RADIUS || ball.x > WIDTH - RADIUS) {
    ball.x = Math.max(RADIUS, Math.min(WIDTH - RADIUS, ball.x));
    const normal = ball.x === RADIUS ? -1 : 1;
    if (spin) railSpin(ball,spin,0,normal,Math.abs(ball.vx));
    ball.vx = -normal * Math.abs(ball.vx) * .79;
    hit = true;
  }
  if (ball.y < RADIUS || ball.y > HEIGHT - RADIUS) {
    ball.y = Math.max(RADIUS, Math.min(HEIGHT - RADIUS, ball.y));
    const normal = ball.y === RADIUS ? -1 : 1;
    if (spin) railSpin(ball,spin,-normal,0,Math.abs(ball.vy));
    ball.vy = -normal * Math.abs(ball.vy) * .79;
    hit = true;
  }
  return hit;
}

// Friction at the cushion exchanges sideways surface speed and translation.
// Spin is expressed as radius times angular velocity (table units per second).
function railSpin(ball, spin, tx, ty, normalSpeed) {
  const slip = ball.vx * tx + ball.vy * ty + spin.side;
  const limit = normalSpeed * .22;
  const change = Math.max(-limit,Math.min(limit,-slip / 3.5));
  ball.vx += change * tx;
  ball.vy += change * ty;
  spin.side += change * 2.5;
}

// Sliding cloth friction drives the cue ball toward rolling without slipping.
// The solid sphere's rotational inertia gives a ratio of 2.5 between changes
// in surface speed and linear speed. The cloth coefficient is tuned to the table.
function clothSpin(ball, spin, step, friction) {
  if (spin.vertical) {
    const dx = ball.vx - spin.rollX, dy = ball.vy - spin.rollY;
    const slip = Math.hypot(dx,dy);
    if (slip > 0) {
      const fraction = Math.min(1 / 3.5,420 * step / slip);
      ball.vx -= dx * fraction;
      ball.vy -= dy * fraction;
      spin.rollX += dx * fraction * 2.5;
      spin.rollY += dy * fraction * 2.5;
    }
    spin.rollX *= friction;
    spin.rollY *= friction;
  }
  spin.side *= Math.exp(-.85 * step);
}

export function simulate(source, angle, power, record = false, launchSpeed, spinX = 0, spinY = 0, rollDrag) {
  const balls = source.map(ball => ({...ball, vx: 0, vy: 0}));
  const sunk = [];
  const frames = [];
  const events = [];
  const snapshot = () => balls.map(({vx, vy, ...ball}) => ball);
  // Older server snapshots have no launch speed. Replay them with the old step and force.
  const stepsPerFrame = launchSpeed === undefined ? 3 : 5;
  const ticksPerSecond = stepsPerFrame * 50;
  const step = 1 / ticksPerSecond;
  const friction = Math.exp(-(rollDrag ?? LEGACY_ROLL_DRAG) * step);
  const speed = launchSpeed ?? 75 + power * 1130;
  balls[0].vx = Math.cos(angle) * speed;
  balls[0].vy = Math.sin(angle) * speed;
  const spin = validSpin(spinX,spinY) && (spinX || spinY) ? {
    vertical:spinY !== 0,
    rollX:balls[0].vx * spinY * 2,
    rollY:balls[0].vy * spinY * 2,
    side:-speed * spinX * 2,
  } : null;
  let first = null, rail = false;
  function resolve(a,b) {
    const impact = collide(a,b);
    if (!impact) return;
    if (a.id === 0 && first === null) first = b.id;
    if (record) events.push({type:'ball',frame:frames.length,x:(a.x + b.x) / 2,y:(a.y + b.y) / 2,
      strength:Math.min(1,impact / 840)});
  }
  if (record) frames.push(snapshot());
  // Lower drag needs more time to settle. Old shots keep their original cutoff.
  const maxTicks = (rollDrag === undefined ? 7 : 10) * ticksPerSecond;
  for (let tick = 0; tick < maxTicks; tick++) {
    for (const ball of balls) {
      if (ball.down) continue;
      ball.x += ball.vx * step;
      ball.y += ball.vy * step;
      const pocket = POCKETS.find(pocket => Math.hypot(ball.x - pocket.x, ball.y - pocket.y) < POCKET_RADIUS);
      if (pocket) {
        if (record) events.push({type:'pocket',frame:frames.length,id:ball.id,x:pocket.x,y:pocket.y,
          fromX:ball.x,fromY:ball.y,strength:1});
        ball.down = true;
        ball.vx = ball.vy = 0;
        sunk.push(ball.id);
      } else if (cushion(ball,ball.id === 0 && spin?.side ? spin : null)) {
        if (first !== null) rail = true;
        if (record) events.push({type:'rail',frame:frames.length,id:ball.id,x:ball.x,y:ball.y,
          strength:Math.min(1,Math.hypot(ball.vx,ball.vy) / 640)});
      }
    }
    if (launchSpeed === undefined) {
      for (let i = 0; i < balls.length - 1; i++) {
        if (balls[i].down) continue;
        for (let j = i + 1; j < balls.length; j++) {
          if (!balls[j].down) resolve(balls[i],balls[j]);
        }
      }
    } else {
      for (const {a,b} of orderedContacts(balls)) resolve(a,b);
    }
    let moving = false;
    for (const ball of balls) {
      if (ball.down) continue;
      const cueSpin = ball.id === 0 ? spin : null;
      if (cueSpin) clothSpin(ball,cueSpin,step,friction);
      ball.vx *= friction;
      ball.vy *= friction;
      const sliding = cueSpin?.vertical && Math.hypot(cueSpin.rollX - ball.vx,cueSpin.rollY - ball.vy) > REST_SPEED * 3.5;
      if (!sliding && ball.vx ** 2 + ball.vy ** 2 < REST_SPEED ** 2) ball.vx = ball.vy = 0;
      else moving = true;
    }
    if (record && (tick + 1) % stepsPerFrame === 0) frames.push(snapshot());
    if (!moving) break;
  }
  const result = snapshot();
  if (record) frames.push(result);
  return {balls: result, first, sunk, rail, frames, events};
}

export function firstContact(balls, angle) {
  const cue = balls[0], dx = Math.cos(angle), dy = Math.sin(angle);
  const railX = ((dx > 0 ? WIDTH - RADIUS : RADIUS) - cue.x) / dx;
  const railY = ((dy > 0 ? HEIGHT - RADIUS : RADIUS) - cue.y) / dy;
  let distance = Math.min(dx === 0 ? Infinity : railX, dy === 0 ? Infinity : railY);
  let ball = null;
  for (const target of balls.slice(1)) {
    if (target.down) continue;
    const x = target.x - cue.x, y = target.y - cue.y;
    const along = x * dx + y * dy, lateral = x * dy - y * dx;
    if (Math.abs(lateral) >= DIAMETER || along <= 0) continue;
    const contact = Math.max(0, along - Math.sqrt(DIAMETER ** 2 - lateral ** 2));
    if (contact >= distance) continue;
    distance = contact;
    ball = target;
  }
  return {x: cue.x + dx * distance, y: cue.y + dy * distance, ball};
}
