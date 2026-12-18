import {fire} from './game.mjs';

export const FREE_PRACTICE_BREEZE = 2;

export function captureFreePracticeShot(arena, command) {
  return structuredClone({arena, command});
}

export function fireFreePracticeShot({arena, command}) {
  const after = fire(arena, command, FREE_PRACTICE_BREEZE);
  if (after.outcome === null) after.turn = 0;
  return after;
}
