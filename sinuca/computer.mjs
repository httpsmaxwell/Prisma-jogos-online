import {canHit} from './game.mjs';
import {HEIGHT, POCKETS, RADIUS, WIDTH, canPlace, firstContact, freePosition} from './physics.mjs';

export function computerPlace(game) {
  const target = game.balls.find(ball => !ball.down && canHit(game,ball.id));
  if (!target) return freePosition(game.balls,WIDTH / 4,HEIGHT / 2);
  for (const pocket of POCKETS) {
    const dx = pocket.x - target.x, dy = pocket.y - target.y, length = Math.hypot(dx,dy);
    if (!length) continue;
    const spot = {x:target.x - dx / length * 78, y:target.y - dy / length * 78};
    if (canPlace(game.balls,spot.x,spot.y)) return spot;
  }
  return freePosition(game.balls,WIDTH / 4,HEIGHT / 2);
}

export function computerShot(game) {
  const cue = game.balls[0];
  const objects = game.balls.filter(ball => !ball.down && canHit(game,ball.id));
  let best = null;
  for (const ball of objects) {
    for (const pocket of POCKETS) {
      const dx = pocket.x - ball.x, dy = pocket.y - ball.y, travel = Math.hypot(dx,dy);
      if (!travel) continue;
      const x = ball.x - dx / travel * 2 * RADIUS, y = ball.y - dy / travel * 2 * RADIUS;
      const angle = Math.atan2(y - cue.y, x - cue.x);
      const alignment = (Math.cos(angle) * dx + Math.sin(angle) * dy) / travel;
      if (alignment < .42 || firstContact(game.balls,angle).ball?.id !== ball.id) continue;
      // Use the same collision envelope to check the ball's path to the pocket.
      const origin = {...ball,id:0};
      const obstacles = [origin,...game.balls.filter(other => other.id !== ball.id)];
      const exit = firstContact(obstacles,Math.atan2(dy,dx));
      if (exit.ball && Math.hypot(exit.x - ball.x,exit.y - ball.y) < travel - 20) continue;
      const distance = Math.hypot(cue.x - x,cue.y - y);
      const score = alignment - (distance + travel) / 1100;
      if (!best || score > best.score) {
        best = {angle,power:Math.min(.98,Math.max(.32,(distance + travel / alignment) / 870)),score};
      }
    }
  }
  if (best) return best;
  const angles = objects.map(ball => Math.atan2(ball.y - cue.y,ball.x - cue.x));
  const direct = angles.find(angle => {
    const ball = firstContact(game.balls,angle).ball;
    return ball && canHit(game,ball.id);
  });
  if (direct !== undefined) return {angle:direct,power:.82};
  for (let step = -36; step < 36; step++) {
    const angle = step * Math.PI / 36;
    const contact = firstContact(game.balls,angle).ball;
    if (contact && canHit(game,contact.id)) return {angle,power:.86};
  }
  return {angle:angles[0] ?? 0,power:.9};
}
