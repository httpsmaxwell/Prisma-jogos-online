import {fighterGround, HEIGHT, WIDTH} from './game.mjs';

const arenaScale = 1.12;
export const arenaVisualHeight = HEIGHT + 176;
const baseScale = map => map === 'ponte' ? 1 : arenaScale;
const clamp = (value, max) => Math.max(0, Math.min(max, value));
const between = (value, low, high) => Math.max(low, Math.min(high, value));

export function cameraFrame(x, y, scale, skyRoom = 0) {
  const horizontalRoom = WIDTH - WIDTH / scale;
  const verticalRoom = arenaVisualHeight - HEIGHT / scale;
  return {
    x: clamp(x, horizontalRoom),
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

export function flightCamera(point, ahead, {compact = false} = {}) {
  // Anticipe a curva sem tirar o projétil do quadro nem revelar as laterais do terreno.
  const scale = compact ? 1.09 : 1.23;
  const x = point[0] + Math.max(-56, Math.min(56, ahead[0] - point[0])) * .45;
  const y = point[1] + Math.max(-55, Math.min(55, ahead[1] - point[1])) * .35;
  return cameraFrame(x - WIDTH / scale * .5, y - HEIGHT / scale * .5, scale, HEIGHT * 1.7);
}

// Preserve the combatants during transitions between the projectile and impact cameras.
export function frameCombatCamera(arena, preferred, {top = 86, bottom = 32, horizontal = 38, point, positions} = {}) {
  const visible = positions ?? arena.fighters.flatMap((fighter, seat) =>
    (fighter.hp > 0 || !arena.mission && arena.fighters.length === 2 || seat === arena.last?.seat)
      ? [[fighter.x, Math.min(HEIGHT, fighterGround(arena, fighter))]] : []);
  if (!visible.length) return preferred;
  const left = Math.min(...visible.map(([x]) => x)) - horizontal;
  const right = Math.max(...visible.map(([x]) => x)) + horizontal;
  const upper = Math.min(...visible.map(([, y]) => y)) - top;
  const lower = Math.max(...visible.map(([, y]) => y)) + bottom;
  let bounds = {left, right, upper, lower};
  const fit = box => Math.min(preferred.scaleX, WIDTH / Math.max(1, box.right - box.left), HEIGHT / Math.max(1, box.lower - box.upper));
  if (point && point[0] >= 0 && point[0] <= WIDTH && point[1] < HEIGHT) {
    const withPoint = {left: Math.min(left, point[0] - 10), right: Math.max(right, point[0] + 10),
      upper: Math.min(upper, point[1] - 16), lower: Math.max(lower, point[1] + 16)};
    if (fit(withPoint) >= Math.min(.85, fit(bounds))) bounds = withPoint;
  }
  const scale = fit(bounds);
  const width = WIDTH / scale, height = HEIGHT / scale;
  const centerX = preferred.x + WIDTH / preferred.scaleX / 2;
  const centerY = preferred.y + HEIGHT / preferred.scaleY / 2;
  const sideRoom = Math.max(horizontal, (width - WIDTH) / 2);
  const x = between(centerX - width / 2, Math.max(-sideRoom, bounds.right - width),
    Math.min(WIDTH + sideRoom - width, bounds.left));
  const y = between(centerY - height / 2, Math.max(-HEIGHT * 1.7, bounds.lower - height),
    Math.min(arenaVisualHeight - height, bounds.upper));
  return {x, y, scaleX: scale, scaleY: scale};
}

export function blendCamera(from, to, weight) {
  const mix = key => from[key] + (to[key] - from[key]) * weight;
  return {x: mix('x'), y: mix('y'), scaleX: mix('scaleX'), scaleY: mix('scaleY')};
}
