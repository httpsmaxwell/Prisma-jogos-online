import {fire} from './game.mjs';

export function captureFreePracticeShot(arena, command) {
  return structuredClone({arena, command});
}

export function fireFreePracticeShot({arena, command}) {
  const after = fire(arena, command, arena.wind);
  if (after.outcome === null) after.turn = 0;
  return after;
}
