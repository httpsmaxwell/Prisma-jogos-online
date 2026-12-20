const MIN_PULL = 11;
export const CUE_LENGTH = 590;
export const CUE_RECOIL = 190;
export const FULL_PULL = 240;

export function onCue(cue, point, angle, tolerance) {
  const x = point.x - cue.x, y = point.y - cue.y;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const behind = -(x * dx + y * dy);
  return behind >= -tolerance && behind <= CUE_LENGTH + 18 + tolerance && Math.abs(y * dx - x * dy) <= tolerance;
}

export function pullPower(origin,point,angle,range = FULL_PULL) {
  const pull = (origin.x - point.x) * Math.cos(angle) + (origin.y - point.y) * Math.sin(angle);
  if (pull < MIN_PULL) return 0;
  return .08 + .92 * Math.min(1,(pull - MIN_PULL) / (range - MIN_PULL));
}

export function cueDragMode(origin, point, angle) {
  const dx = point.x - origin.x, dy = point.y - origin.y;
  const backwards = -dx * Math.cos(angle) - dy * Math.sin(angle);
  const sideways = Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle));
  if (backwards >= MIN_PULL && backwards > sideways) return 'pull';
  if (sideways >= MIN_PULL) return 'rotate';
  return null;
}

export function rotateCue(cue, origin, point, angle) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const lever = Math.max(48,(cue.x - origin.x) * dx + (cue.y - origin.y) * dy);
  return Math.atan2(dy * lever - (point.y - origin.y),dx * lever - (point.x - origin.x));
}
