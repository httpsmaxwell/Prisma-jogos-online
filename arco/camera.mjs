import {HEIGHT, WIDTH} from './game.mjs';

export const arenaScale = 1.12;
export const arenaVisualHeight = HEIGHT + 176;
const baseScale = map => map === 'ponte' ? 1 : arenaScale;
const clamp = (value, max) => Math.max(0, Math.min(max, value));

export function cameraFrame(x, y, scale) {
  const horizontalRoom = WIDTH - WIDTH / scale;
  const verticalRoom = arenaVisualHeight - HEIGHT / scale;
  return {
    x: clamp(x, horizontalRoom),
    y: clamp(y, verticalRoom),
    scaleX: scale, scaleY: scale,
  };
}

export function arenaViewport(offset, map) {
  const scale = baseScale(map);
  // Reserve espaço abaixo do combate para o HUD, inclusive quando ele está oculto.
  const verticalCenter = 60;
  return cameraFrame((WIDTH - WIDTH / scale) / 2 + offset.x,
    verticalCenter + offset.y, scale);
}

export function focusCamera(point, map, zoom, verticalAnchor = .5) {
  const scale = baseScale(map) * zoom;
  return cameraFrame(point[0] - WIDTH / scale / 2, point[1] - HEIGHT / scale * verticalAnchor, scale);
}

export function blendCamera(from, to, weight) {
  const mix = key => from[key] + (to[key] - from[key]) * weight;
  return {x: mix('x'), y: mix('y'), scaleX: mix('scaleX'), scaleY: mix('scaleY')};
}
