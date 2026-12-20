import {ballGroup, canHit, shoot, teamFor} from './game.mjs';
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

export function computerShot(game,level = 'mid',random = Math.random) {
  const cue = game.balls[0];
  const objects = game.balls.filter(ball => !ball.down && canHit(game,ball.id));
  const angles = objects.map(ball => Math.atan2(ball.y - cue.y,ball.x - cue.x));
  const direct = angles.filter(angle => {
    const ball = firstContact(game.balls,angle).ball;
    return ball && canHit(game,ball.id);
  });
  if (level === 'easy' && direct.length) {
    const angle = direct[Math.floor(random() * direct.length)] + (random() - .5) * .085;
    return {angle:Math.atan2(Math.sin(angle),Math.cos(angle)),power:.45 + random() * .23};
  }
  const candidates = [];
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
      candidates.push({angle,power:Math.min(.98,Math.max(.32,(distance + travel / alignment) / 870)),score});
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  if (level === 'hard' && (candidates.length || direct.length)) return simulateCandidates(game,candidates,direct);
  if (candidates.length) return candidates[0];
  if (direct.length) return {angle:direct[0],power:.82};
  for (let step = -36; step < 36; step++) {
    const angle = step * Math.PI / 36;
    const contact = firstContact(game.balls,angle).ball;
    if (contact && canHit(game,contact.id)) return {angle,power:.86};
  }
  return {angle:angles[0] ?? 0,power:.9};
}

function simulateCandidates(game,candidates,direct) {
  const team = teamFor(game.turn,game.count);
  const shots = candidates.slice(0,5).flatMap(({angle,power})=>[
    {angle,power},{angle,power:Math.max(.22,power * .72)},
  ]);
  shots.push(...direct.slice(0,4).map(angle=>({angle,power:game.shot === 0 ? 1 : .82})));
  let best = shots[0], bestScore = -Infinity;
  for (const shot of shots) {
    const next = shoot(game,shot.angle,shot.power);
    const {foul,sunk} = next.lastShot;
    const group = next.groups[team];
    const own = sunk.filter(id=>group !== null && ballGroup(id,game.count) === group).length;
    const score = next.winner !== null ? (next.winner === team ? 100 : -100)
      : foul ? -20 : own * 5 - (sunk.length - own) + (next.lastShot.continues ? 2 : 0);
    if (score > bestScore) {
      best = shot;
      bestScore = score;
    }
  }
  return best;
}
