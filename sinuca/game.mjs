import {FELT_DRAG, HEIGHT, RADIUS, WIDTH, canPlace, freePosition, shotSpeed, simulate, validSpin} from './physics.mjs';
import {resolveTableTheme} from './table-themes.mjs';

const THREE_GROUPS = [[1, 2, 3, 4], [5, 6, 7, 9], [10, 11, 12, 13]];
const RACK = [1, 9, 2, 10, 8, 3, 4, 11, 5, 12, 6, 13, 14, 7, 15];
const RACK_SPACING = 2 * RADIUS + .025;
export const THREE_COLORS = ['#daac46', '#5fa9e5', '#db7771'];
export const groupName = (count, group) => count === 3
  ? ['Douradas', 'Azuis', 'Vermelhas'][group]
  : ['Lisas', 'Listradas'][group];

export function ballGroup(id, count) {
  if (id === 0 || id === 8) return null;
  if (count === 3) return THREE_GROUPS.findIndex(group => group.includes(id));
  return id < 8 ? 0 : 1;
}

export const teamFor = (seat, count) => count === 4 ? seat % 2 : seat;

export function pocketedBalls(game) {
  if (game.pocketed) return game.pocketed;
  const latest = game.lastShot?.sunk ?? [];
  const down = game.balls.filter(ball => ball.down && ball.id !== 0).map(ball => ball.id);
  return [...down.filter(id => !latest.includes(id)), ...latest.filter(id => down.includes(id))];
}

export function createGame(count, {tableChoice = 'random', random = Math.random} = {}) {
  if (![2, 3, 4].includes(count)) throw new RangeError('Escolha de 2 a 4 jogadores.');
  const rack = count === 3 ? RACK.filter(id => id < 14) : RACK;
  const balls = [{id: 0, x: WIDTH / 4, y: HEIGHT / 2, down: false}];
  let index = 0;
  for (let row = 0; index < rack.length; row++) {
    for (let col = 0; col <= row && index < rack.length; col++) {
      balls.push({id: rack[index++], x: 620 + row * RACK_SPACING * Math.sqrt(3) / 2,
        y: HEIGHT / 2 + (col - row / 2) * RACK_SPACING, down: false});
    }
  }
  return {
    count, balls, pocketed: [], tableTheme: resolveTableTheme(tableChoice,random), turn: 0, phase: 'aim',
    groups: count === 3 ? [0, 1, 2] : [null, null],
    nextSeats: count === 3 ? [0, 1, 2] : [0, 1], winner: null, shot: 0, lastShot: null,
  };
}

export function canHit(game, id) {
  if (id === null || id === 0) return false;
  const assigned = game.groups[teamFor(game.turn, game.count)];
  if (id === 8) return assigned !== null &&
    !game.balls.some(ball => !ball.down && ballGroup(ball.id, game.count) === assigned);
  return assigned === null || ballGroup(id, game.count) === assigned;
}

export function placeCue(game, x, y) {
  if (game.phase !== 'place' || !canPlace(game.balls, x, y)) return null;
  const balls = game.balls.slice();
  balls[0] = {id: 0, x, y, down: false};
  return {...game, balls, phase: 'aim'};
}

export function shoot(game, angle, power, spinX = 0, spinY = 0) {
  if (game.phase !== 'aim' || !Number.isFinite(angle) || Math.abs(angle) > Math.PI ||
      !Number.isFinite(power) || power < .08 || power > 1 || !validSpin(spinX,spinY)) return null;
  const {count, turn} = game;
  const team = teamFor(turn,count);
  const speed = shotSpeed(power,game.shot === 0);
  const {balls, first, sunk, rail} = simulate(game.balls,angle,power,false,speed,spinX,spinY,FELT_DRAG);
  const scratch = sunk.includes(0);
  const foul = scratch ? 'scratch' : !canHit(game,first) ? 'contact' : !rail && !sunk.length ? 'cushion' : null;
  const black = sunk.includes(8);
  const legalBlack = black && !foul && canHit(game,8);
  const winner = legalBlack ? team : black && count !== 3 ? 1 - team : null;
  const foulReason = black && !legalBlack ? 'eight' : foul;
  if (black && count === 3 && !legalBlack) {
    const spot = freePosition(balls,620,HEIGHT / 2,8);
    Object.assign(balls.find(ball => ball.id === 8),spot,{down:false});
  }
  const groups = game.groups.slice();
  const scored = sunk.map(id => ballGroup(id,count)).filter(group => group !== null);
  if (groups[team] === null && !foulReason && scored.length) {
    groups[team] = scored[0];
    groups[1 - team] = 1 - scored[0];
  }
  const continues = !foulReason && scored.includes(groups[team]);
  const nextSeats = game.nextSeats.slice();
  if (count === 4) nextSeats[team] = (turn + 2) % 4;
  const nextTeam = continues ? team : (team + 1) % groups.length;
  if (winner === null && foulReason) balls[0].down = true;
  const pocketed = [...pocketedBalls(game), ...sunk.filter(id => id !== 0 && (id !== 8 || count !== 3 || legalBlack))];
  return {
    ...game, balls, pocketed, groups, nextSeats, winner, shot: game.shot + 1,
    turn: winner === null ? nextSeats[nextTeam] : turn,
    phase: winner !== null ? 'finished' : foulReason ? 'place' : 'aim',
    lastShot: {angle, power, speed, spinX, spinY, rollDrag:FELT_DRAG, from:game.balls, sunk, foul:foulReason, continues, seat:turn},
  };
}
