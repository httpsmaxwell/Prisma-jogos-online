import {BASE, FINISH, HOME, SAFE, legalMoves, move, trackIndex} from './game.mjs';

export function computerMove(game) {
  const {color, pieces} = game.players[game.turn];
  let best;
  let bestScore = -Infinity;
  for (const {piece, to} of legalMoves(game)) {
    const result = move(game, piece);
    if (to === FINISH) return result;
    const safe = to >= HOME || SAFE.has(trackIndex(color, to));
    const score = to / FINISH + (safe ? 1 : 0) + (pieces[piece] === BASE ? 2 : 0)
      + result.captures.length * 4;
    if (score > bestScore) {
      best = result;
      bestScore = score;
    }
  }
  return best;
}
