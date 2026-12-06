const lines = [
  [0,1,2], [3,4,5], [6,7,8], [0,3,6], [1,4,7], [2,5,8], [0,4,8], [2,4,6],
];

export const other = symbol => symbol === 'X' ? 'O' : 'X';
// Quem abre cada rodada alterna: X nas rodadas ímpares, O nas pares.
export const starterOf = round => round % 2 === 0 ? 'O' : 'X';
export const emptyBoard = () => Array(9).fill(null);
export const legalMoves = board => board.flatMap((mark, index) => mark === null ? [index] : []);

export function result(board) {
  const line = lines.find(([a,b,c]) => board[a] && board[a] === board[b] && board[a] === board[c]);
  return line ? {winner:board[line[0]], line} : board.includes(null) ? null : {winner:null, line:[]};
}

export function replay(moves, first = 'X') {
  if (!Array.isArray(moves) || moves.length > 9 || (first !== 'X' && first !== 'O')) return null;
  const board = emptyBoard();
  let turn = first;
  for (const index of moves) {
    if (!Number.isInteger(index) || board[index] !== null || result(board)) return null;
    board[index] = turn;
    turn = other(turn);
  }
  return {board, turn, outcome:result(board)};
}

function minimax(board, turn, computer, depth) {
  const outcome = result(board);
  if (outcome) return outcome.winner === computer ? 10 - depth : outcome.winner ? depth - 10 : 0;
  let best = turn === computer ? -Infinity : Infinity;
  for (const index of legalMoves(board)) {
    board[index] = turn;
    const score = minimax(board, other(turn), computer, depth + 1);
    board[index] = null;
    best = turn === computer ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

export function computerMove(board, computer, level, random = Math.random) {
  if (result(board)) return null;
  const available = legalMoves(board);
  const choose = items => items[Math.floor(random() * items.length)];
  const position = board.slice();
  if (level === 'easy') return choose(available);
  if (level === 'medium') {
    for (const symbol of [computer, other(computer)]) {
      for (const index of available) {
        position[index] = symbol;
        const wins = result(position)?.winner === symbol;
        position[index] = null;
        if (wins) return index;
      }
    }
    return choose(available);
  }
  let best = -Infinity, candidates = [];
  for (const index of available) {
    position[index] = computer;
    const score = minimax(position, other(computer), computer, 1);
    position[index] = null;
    if (score > best) { best = score; candidates = []; }
    if (score === best) candidates.push(index);
  }
  return choose(candidates);
}
