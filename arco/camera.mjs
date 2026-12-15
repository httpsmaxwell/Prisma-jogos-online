import {HEIGHT, WIDTH} from './game.mjs';

export const arenaScale = 1.12;
export const arenaVisualHeight = HEIGHT + 176;
export const arenaScaleX = map => map === 'ponte' ? 1 : arenaScale;
const clamp = (value, max) => Math.max(0, Math.min(max, value));

export function cameraFrame(x, y, scaleX, scaleY) {
  const horizontalRoom = WIDTH - WIDTH / scaleX;
  const verticalRoom = arenaVisualHeight - HEIGHT / scaleY;
  return {
    x: clamp(x, horizontalRoom),
    y: clamp(y, verticalRoom),
    scaleX, scaleY,
  };
}

export function arenaViewport(offset, map) {
  const scaleX = arenaScaleX(map);
  // Reserve espaço abaixo do combate para o HUD, inclusive quando ele está oculto.
  const verticalCenter = 60;
  return cameraFrame((WIDTH - WIDTH / scaleX) / 2 + offset.x,
    verticalCenter + offset.y, scaleX, arenaScale);
}

export function focusCamera(point, map, zoom, verticalAnchor = .5) {
  const scaleX = arenaScaleX(map) * zoom;
  const scaleY = arenaScale * zoom;
  return cameraFrame(point[0] - WIDTH / scaleX / 2, point[1] - HEIGHT / scaleY * verticalAnchor, scaleX, scaleY);
}

export function blendCamera(from, to, weight) {
  const mix = key => from[key] + (to[key] - from[key]) * weight;
  return {x: mix('x'), y: mix('y'), scaleX: mix('scaleX'), scaleY: mix('scaleY')};
}
