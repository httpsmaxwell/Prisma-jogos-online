import {HEIGHT, WIDTH} from './game.mjs';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function cameraTarget({point = null, flight = false, compact = false, overview = false, hudRatio = 0} = {}) {
  if (!point || overview) return {zoom: 1, x: 0, y: 0};

  const zoom = flight ? (compact ? 1.1 : 1.17) : (compact ? 1.22 : 1.36);
  const width = WIDTH / zoom;
  const height = HEIGHT / zoom;
  const usableHeight = height * (1 - clamp(hudRatio, 0, .48));
  const [x, y] = point;

  return {
    zoom,
    x: clamp(x - width / 2, 0, WIDTH - width),
    // Allow only the portion covered by the HUD to extend beyond the ground.
    y: clamp(y - usableHeight * (flight ? .52 : .8), 0, HEIGHT - usableHeight),
  };
}

export function approachCamera(current, target, elapsedMs) {
  const amount = 1 - Math.exp(-Math.max(0, elapsedMs) / 105);
  const approach = (from, to, tolerance) => Math.abs(to - from) <= tolerance
    ? to
    : from + (to - from) * amount;

  const zoom = approach(current.zoom, target.zoom, .002);
  return {
    zoom,
    x: Math.min(WIDTH - WIDTH / zoom, approach(current.x, target.x, .6)),
    y: approach(current.y, target.y, .6),
  };
}
