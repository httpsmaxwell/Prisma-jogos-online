// Relógio puro compartilhado pelo cliente local e pelo serviço autoritativo.
export function normalizeTimeControl(value) {
  const minutes = [0,5,10,15].includes(Number(value?.minutes)) ? Number(value.minutes) : 0;
  const increment = minutes && [0,2,5,10].includes(Number(value?.increment)) ? Number(value.increment) : 0;
  return {minutes,increment};
}
export function createClock(control, now, turn = 1) {
  const value = normalizeTimeControl(control);
  return value.minutes ? {remaining:{'1':value.minutes*60000,'-1':value.minutes*60000},turn,startedAt:now,incrementMs:value.increment*1000} : null;
}
export function remainingClock(clock, now) {
  if (!clock) return null;
  const remaining = {...clock.remaining};
  if (Number.isFinite(clock.startedAt)) remaining[clock.turn] = Math.max(0, remaining[clock.turn] - Math.max(0, now-clock.startedAt));
  return remaining;
}
// Estes dois helpers alteram o relógio recebido e o retornam.
export function settleClock(clock, now) {
  if (clock) { clock.remaining = remainingClock(clock,now); clock.startedAt = now; }
  return clock;
}
export function switchClock(clock, nextTurn, now) {
  if (!clock) return null;
  settleClock(clock,now);
  clock.remaining[clock.turn] += clock.incrementMs;
  clock.turn = nextTurn;
  return clock;
}
export function timeoutResult(engine, flaggedSide) {
  const board = engine.board(), winner = -flaggedSide;
  const pieces = board.map((piece,index)=>piece && {...piece,index}).filter(piece=>piece && piece.kind!=='k');
  const own = pieces.filter(piece=>piece.side===winner);
  if (!own.length) return 0;
  if (own.some(piece=>['p','r','q'].includes(piece.kind))) return winner;
  // Material insuficiente por lado. Não tenta resolver fortalezas posicionais.
  if (own.length===1 && own[0].kind==='n' && pieces.filter(piece=>piece.side===flaggedSide).every(piece=>piece.kind==='q')) return 0;
  const bishops=pieces.filter(piece=>piece.kind==='b');
  if (own.every(piece=>piece.kind==='b') && !pieces.some(piece=>['p','n'].includes(piece.kind)) &&
    new Set(bishops.map(piece=>((piece.index>>3)+(piece.index%8))%2)).size===1) return 0;
  return winner;
}
