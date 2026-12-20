export const TRACK = [
  [6,1], [6,2], [6,3], [6,4], [6,5], [5,6], [4,6], [3,6], [2,6], [1,6], [0,6], [0,7], [0,8],
  [1,8], [2,8], [3,8], [4,8], [5,8], [6,9], [6,10], [6,11], [6,12], [6,13], [6,14], [7,14], [8,14],
  [8,13], [8,12], [8,11], [8,10], [8,9], [9,8], [10,8], [11,8], [12,8], [13,8], [14,8], [14,7], [14,6],
  [13,6], [12,6], [11,6], [10,6], [9,6], [8,5], [8,4], [8,3], [8,2], [8,1], [8,0], [7,0], [6,0],
];
export const COLORS = [
  {id:'vermelho', name:'Vermelho', base:[0,0], start:0, home:[7,1], step:[0,1]},
  {id:'verde', name:'Verde', base:[0,9], start:13, home:[1,7], step:[1,0]},
  {id:'amarelo', name:'Amarelo', base:[9,9], start:26, home:[7,13], step:[0,-1]},
  {id:'azul', name:'Azul', base:[9,0], start:39, home:[13,7], step:[-1,0]},
];
export const SAFE = new Set([0,8,13,21,26,34,39,47]);
export const BASE = -1;
export const HOME = 51;
export const FINISH = 56;

export function goalFor(mode) {
  return mode === 'quick' ? 1 : 4;
}

export function createGame(count, mode = 'classic') {
  if (![2, 3, 4].includes(count)) throw new RangeError('Escolha de 2 a 4 jogadores.');
  const seats = count === 2 ? [0, 2] : COLORS.slice(0, count).map((_, index) => index);
  return {
    players: seats.map(color => ({color, pieces: Array(4).fill(BASE)})),
    turn: 0, die: null, phase: 'roll', winner: null, mode,
  };
}

export function trackIndex(color, progress) {
  return progress >= 0 && progress < HOME ? (COLORS[color].start + progress) % TRACK.length : null;
}

export function coordinate(color, piece, progress) {
  const {base, home, step} = COLORS[color];
  if (progress === BASE) return [base[0] + 1.15 + 2.7 * Math.floor(piece / 2), base[1] + 1.15 + 2.7 * (piece % 2)];
  if (progress < HOME) return TRACK[trackIndex(color, progress)];
  return [home[0] + step[0] * (progress - HOME), home[1] + step[1] * (progress - HOME)];
}

function target(progress, die) {
  if (progress === BASE) return die === 6 ? 0 : null;
  return progress + die <= FINISH ? progress + die : null;
}

export function legalMoves(game) {
  if (game.phase !== 'move') return [];
  const {pieces, color} = game.players[game.turn];
  return pieces.flatMap((progress, piece) => {
    const to = target(progress, game.die);
    if (to === null) return [];
    const index = trackIndex(color, to);
    if (index !== null && !SAFE.has(index) && pieces.includes(to)) return [];
    return [{piece, to}];
  });
}

export function roll(game, die) {
  if (game.phase !== 'roll' || !Number.isInteger(die) || die < 1 || die > 6) return game;
  const next = {...game, die, phase: 'move'};
  return legalMoves(next).length ? next : nextTurn(next);
}

export function pass(game) {
  if (game.phase !== 'pass') return game;
  return nextTurn(game);
}

function nextTurn(game) {
  return {...game, phase: 'roll', turn: (game.turn + 1) % game.players.length};
}

export function move(game, piece) {
  const selected = legalMoves(game).find(option => option.piece === piece);
  if (!selected) return null;
  const {to} = selected;
  const {color} = game.players[game.turn];
  const square = trackIndex(color, to);
  const captures = [];
  const players = game.players.map((player, index) => {
    if (index === game.turn) {
      return {...player, pieces: player.pieces.map((progress, id) => id === piece ? to : progress)};
    }
    if (square === null || SAFE.has(square)) return player;
    return {...player, pieces: player.pieces.map((progress, id) => {
      if (trackIndex(player.color, progress) !== square) return progress;
      captures.push({color: player.color, piece: id});
      return BASE;
    })};
  });
  const arrived = players[game.turn].pieces.filter(progress => progress === FINISH).length;
  const winner = arrived >= goalFor(game.mode) ? game.turn : null;
  const extra = game.die === 6 && winner === null;
  return {
    game: {
      ...game, players, winner,
      turn: winner !== null || extra ? game.turn : (game.turn + 1) % players.length,
      phase: winner === null ? 'roll' : 'finished',
    },
    captures, extra, to,
  };
}
