import {applyDamasMove, damasMoves} from './damas.mjs';

const limits = {
  mid:{depth:2,nodes:400},
  hard:{depth:4,nodes:2000},
  master:{depth:6,nodes:6000},
  rafael:{depth:10,nodes:28000},
};
const MATE = 10000;

function evaluate(board,side) {
  let score = 0;
  for (const [index,piece] of board.entries()) {
    if (!piece) continue;
    const row = index >> 3, col = index % 8;
    const center = 7 - Math.abs(3.5-row) - Math.abs(3.5-col);
    const progress = piece > 0 ? 7-row : row;
    const value = Math.abs(piece) === 2 ? 280 + center * 4 : 100 + progress * 4 + center * 3;
    score += value * Math.sign(piece);
  }
  return score * side;
}

function nextBoard(board,move,side) {
  const next = board.slice();
  applyDamasMove(next,move,side);
  return next;
}

export function chooseDamasMove(position,side,level,random = Math.random) {
  const board = position.map(piece => piece ? piece.side * (piece.kind === 'dama' ? 2 : 1) : 0);
  const moves = damasMoves(board,side);
  if (moves.length < 2) return moves[0];
  if (level === 'easy') return moves[Math.floor(random() * moves.length)];

  const {depth,nodes} = limits[level] ?? limits.mid;
  let remaining = nodes;
  function search(board,side,depth,alpha,beta,ply) {
    if (--remaining < 0) return null;
    const moves = damasMoves(board,side);
    if (!moves.length) return -MATE + ply;
    if (depth === 0) return evaluate(board,side);
    let best = -Infinity;
    for (const move of moves) {
      const answer = search(nextBoard(board,move,side),-side,depth - 1,-beta,-alpha,ply + 1);
      if (answer === null) return null;
      best = Math.max(best,-answer);
      alpha = Math.max(alpha,best);
      if (alpha >= beta) break;
    }
    return best;
  }

  // Keep the strongest completed result when the next depth exhausts the budget.
  let best = moves[0];
  for (let horizon = 1; horizon <= depth; horizon++) {
    let score = -Infinity, candidate = best;
    for (const move of [best,...moves.filter(move=>move !== best)]) {
      const answer = search(nextBoard(board,move,side),-side,horizon - 1,-Infinity,-score,1);
      if (answer === null) return best;
      if (-answer > score) {
        score = -answer;
        candidate = move;
      }
    }
    best = candidate;
  }
  return best;
}
