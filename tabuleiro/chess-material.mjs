// Material presente, não pontos acumulados por captura: promoções e en passant
// ficam refletidos pela própria posição canônica do motor.
const VALUES = Object.freeze({p:1,n:3,b:3,r:5,q:9,k:0});

export function materialBalance(board) {
  return board.reduce((balance,piece) => balance + (piece ? (VALUES[piece.kind] || 0) * piece.side : 0),0);
}

export function materialLabel(balance) {
  return balance === 0 ? 'Material equilibrado' : `${balance > 0 ? 'Brancas' : 'Pretas'} +${Math.abs(balance)}`;
}
