const MIN_PULL = 11;
export const FULL_PULL = 150;

export function onCue(cue, point, angle, tolerance) {
  const x = point.x - cue.x, y = point.y - cue.y;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const behind = -(x * dx + y * dy);
  return behind >= -tolerance && behind <= 195 + tolerance && Math.abs(y * dx - x * dy) <= tolerance;
}

export function pullPower(origin,point,angle,range = FULL_PULL) {
  const pull = (origin.x - point.x) * Math.cos(angle) + (origin.y - point.y) * Math.sin(angle);
  if (pull < MIN_PULL) return 0;
  return .08 + .92 * Math.min(1,(pull - MIN_PULL) / (range - MIN_PULL));
}
