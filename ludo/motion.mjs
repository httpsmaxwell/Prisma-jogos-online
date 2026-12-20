import {BASE, FINISH, coordinate, legalMoves} from './game.mjs';

const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
export const ROLL_MS = 410;

export function paintFace(die, value) {
  if (!value) delete die.dataset.face;
  else die.dataset.face = value;
  for (const [index, pip] of Array.from(die.querySelectorAll('.pip')).entries()) {
    pip.classList.toggle('on', pips[value || 0].includes(index));
  }
}

export function compareMoves(before, after) {
  if (!before || !after || before.players.length !== after.players.length) return null;
  const changes = [];
  for (const [seat, player] of after.players.entries()) {
    const previous = before.players[seat];
    if (previous.color !== player.color) return null;
    for (const [piece, to] of player.pieces.entries()) {
      const from = previous.pieces[piece];
      if (from !== to) changes.push({seat, color: player.color, piece, from, to});
    }
  }
  if (before.phase === 'roll' && after.die && changes.length === 0) {
    if (before.turn === after.turn && ['move', 'pass'].includes(after.phase)) {
      return {kind:'roll', value: after.die};
    }
    if (after.phase === 'roll' && after.turn === (before.turn + 1) % before.players.length &&
        !legalMoves({...before, phase:'move', die:after.die}).length) {
      return {kind:'roll', value:after.die, skipped:true};
    }
  }
  if (before.phase === 'pass' && after.phase === 'roll' && before.turn !== after.turn && changes.length === 0) {
    return {kind:'turn'};
  }
  if (before.phase !== 'move' || !['roll', 'finished'].includes(after.phase)) return null;
  const forward = changes.find(change => change.seat === before.turn && (
    change.from === BASE ? before.die === 6 && change.to === 0 : change.to - change.from === before.die
  ));
  if (!forward || changes.some(change => change !== forward && (change.seat === forward.seat || change.to !== BASE))) return null;
  return {
    kind:'move', forward, captures:changes.filter(change => change !== forward),
    finished:after.phase === 'finished', arrived:forward.to === FINISH,
  };
}

const key = ({color, piece}) => color + '-' + piece;

export function readTokenCenters(board) {
  return new Map(Array.from(board.querySelectorAll('.token'), node => {
    const box = node.getBoundingClientRect();
    return [node.dataset.token, [box.left + box.width / 2, box.top + box.height / 2]];
  }));
}

export function moveAnimations(board, before, change) {
  const cssBox = board.getBoundingClientRect();
  const cell = board.clientWidth / 15;
  const animations = [];
  const {forward, captures, arrived} = change;
  const path = forward.from === BASE ? [] : Array.from({length:Math.max(0, forward.to - forward.from - 1)},
    (_, index) => coordinate(forward.color, forward.piece, forward.from + index + 1));
  const duration = Math.min(610, 175 + path.length * 75);
  for (const item of [forward, ...captures]) {
    const from = before.get(key(item));
    const node = board.querySelector('[data-token="' + key(item) + '"]');
    if (!from || !node?.animate || !cell) continue;
    const rect = node.getBoundingClientRect();
    const end = [rect.left + rect.width / 2, rect.top + rect.height / 2];
    const transform = (x, y, scale = 1) => `translate(${x - end[0]}px,${y - end[1]}px) scale(${scale})`;
    let frames;
    if (item === forward) {
      const cells = path.map(([row, col]) => [
        cssBox.left + board.clientLeft + (col + .5) * cell,
        cssBox.top + board.clientTop + (row + .5) * cell,
      ]);
      const hops = [from, ...cells, end];
      frames = [{transform:transform(...from)}];
      for (let i = 1; i < hops.length; i++) {
        const [x0,y0] = hops[i-1];
        const [x1,y1] = hops[i];
        frames.push({transform:transform((x0+x1)/2, (y0+y1)/2 - Math.min(9, cell*.35), 1.1)});
        frames.push({transform:transform(x1,y1)});
      }
      if (arrived) frames.splice(-1, 0, {transform:transform(...end,1.22),filter:'brightness(1.22)'});
    } else {
      frames = [
        {transform:transform(...from),opacity:1},
        {transform:transform(...from,.72),opacity:.15,offset:.52},
        {transform:transform(...end,.82),opacity:.2,offset:.66},
        {transform:transform(...end),opacity:1},
      ];
    }
    node.classList.add('moving');
    const sequence = node.animate(frames, {
      duration:item === forward ? duration : 265,
      delay:item === forward ? 0 : Math.max(0, duration - 95),
      easing:item === forward ? 'linear' : 'ease-out',
      fill:'backwards',
    });
    const clear = () => node.classList.remove('moving');
    sequence.addEventListener('finish', clear, {once:true});
    sequence.addEventListener('cancel', clear, {once:true});
    animations.push(sequence);
  }
  return {animations, duration:duration + (captures.length ? 170 : 0)};
}
