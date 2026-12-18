import {HEIGHT, WIDTH} from './game.mjs';

const arenaScale = 1.12;
export const arenaVisualHeight = HEIGHT + 176;
const baseScale = map => map === 'ponte' ? 1 : arenaScale;
const between = (value, low, high) => Math.max(low, Math.min(high, value));

export function cameraFrame(x, y, scale, skyRoom = 0) {
  const horizontalRoom = WIDTH - WIDTH / scale;
  const verticalRoom = arenaVisualHeight - HEIGHT / scale;
  return {
    x: between(x, Math.min(horizontalRoom, 0), Math.max(horizontalRoom, 0)),
    y: Math.max(-skyRoom, Math.min(verticalRoom, y)),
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

export function flightCamera(point, ahead, scale) {
  // Anticipe a curva sem tirar o projétil do quadro nem revelar as laterais do terreno.
  const x = point[0] + Math.max(-56, Math.min(56, ahead[0] - point[0])) * .45;
  const y = point[1] + Math.max(-55, Math.min(55, ahead[1] - point[1])) * .35;
  return cameraFrame(x - WIDTH / scale * .5, y - HEIGHT / scale * .5, scale, HEIGHT * 1.7);
}

// Frame the combatants in the part of the stage left visible by the HUD.
export function frameCombatCamera(preferred, {positions, point, safe, fighterHeight, fighterHalfWidth = 16, keepPoint = false}) {
  if (!positions.length) return preferred;
  const left = Math.min(...positions.map(([x]) => x)) - fighterHalfWidth;
  const right = Math.max(...positions.map(([x]) => x)) + fighterHalfWidth;
  const upper = Math.min(...positions.map(([, y]) => y)) - fighterHeight;
  const lower = Math.max(...positions.map(([, y]) => y)) + 8;
  let bounds = {left, right, upper, lower};
  const fit = box => Math.min(preferred.scaleX,
    WIDTH * (safe.right - safe.left) / Math.max(1, box.right - box.left),
    HEIGHT * (safe.bottom - safe.top) / Math.max(1, box.lower - box.upper));
  if (point && point[0] >= 0 && point[0] <= WIDTH && point[1] <= HEIGHT) {
    const withPoint = {left: Math.min(left, point[0] - 10), right: Math.max(right, point[0] + 10),
      upper: Math.min(upper, point[1] - 10), lower: Math.max(lower, point[1] + 10)};
    const minimumFit = keepPoint ? .58 : Math.min(.9, fit(bounds)) * .92;
    const weight = keepPoint ? 1 : between((fit(withPoint) - minimumFit + .05) / .1, 0, 1);
    if (weight) {
      bounds = {
        left: left + (withPoint.left - left) * weight, right: right + (withPoint.right - right) * weight,
        upper: upper + (withPoint.upper - upper) * weight, lower: lower + (withPoint.lower - lower) * weight,
      };
    }
  }
  const scale = Math.max(.58, fit(bounds));
  const width = WIDTH / scale, height = HEIGHT / scale;
  const place = (origin, size, oldSize, start, end, first, last) => {
    const min = last - end * size;
    const max = first - start * size;
    const preferredOrigin = origin + (oldSize - size) * (start + end) / 2;
    return max < min ? (min + max) / 2 : between(preferredOrigin, min, max);
  };
  const x = place(preferred.x, width, WIDTH / preferred.scaleX, safe.left, safe.right, bounds.left, bounds.right);
  const y = place(preferred.y, height, HEIGHT / preferred.scaleY, safe.top, safe.bottom, bounds.upper, bounds.lower);
  return {x, y, scaleX: scale, scaleY: scale};
}

export function blendCamera(from, to, weight) {
  const mix = (first, last) => first + (last - first) * weight;
  const scaleX = mix(from.scaleX, to.scaleX), scaleY = mix(from.scaleY, to.scaleY);
  const x = mix(from.x + WIDTH / (2 * from.scaleX), to.x + WIDTH / (2 * to.scaleX)) - WIDTH / (2 * scaleX);
  const y = mix(from.y + HEIGHT / (2 * from.scaleY), to.y + HEIGHT / (2 * to.scaleY)) - HEIGHT / (2 * scaleY);
  return {x, y, scaleX, scaleY};
}
