import {HEIGHT, WIDTH} from './game.mjs';

export const arenaScale = 1.12;
export const arenaVisualHeight = HEIGHT + 176;
export const arenaScaleX = map => map === 'ponte' ? 1 : arenaScale;
const clamp = (value, max) => Math.max(0, Math.min(max, value));

export function arenaViewport(hudRatio, offset, map) {
  const horizontalRoom = WIDTH - WIDTH / arenaScaleX(map);
  const verticalRoom = HEIGHT - HEIGHT * (1 - hudRatio) / arenaScale;
  const lowerBias = hudRatio === 0 ? 102 : 0;
  const maxY = verticalRoom + (arenaVisualHeight - HEIGHT) * (hudRatio === 0 ? 1 : .55) - 3;
  return {
    x: clamp(horizontalRoom / 2 + offset.x, horizontalRoom),
    y: clamp(verticalRoom - 26 + lowerBias + offset.y, maxY),
  };
}
