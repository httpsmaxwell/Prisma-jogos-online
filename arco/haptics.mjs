const preference = 'prisma_arco_haptics';
const patterns = {charge: 14, impact: 21, shield: [12, 28, 13], repair: [7, 24, 9]};

export function wireArcoHaptics(input) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(any-pointer: coarse)');
  const supported = typeof navigator.vibrate === 'function';
  let enabled = false;
  let lastPulse = -Infinity;
  try { enabled = localStorage.getItem(preference) === '1'; } catch {}

  const vibrate = pattern => { try { navigator.vibrate(pattern); } catch {} };
  const reset = () => { if (supported && enabled) vibrate(0); };
  const sync = () => {
    if (!input) return;
    input.checked = enabled;
    input.disabled = !supported || !touch.matches || motion.matches;
    if (input.disabled) reset();
  };
  if (input) input.onchange = () => {
    if (!input.checked) reset();
    enabled = input.checked;
    try { localStorage.setItem(preference, enabled ? '1' : '0'); } catch {}
  };
  motion.addEventListener('change', sync);
  touch.addEventListener('change', sync);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  window.addEventListener('pagehide', reset);
  sync();

  return {reset, pulse(kind) {
    if (!enabled || !supported || motion.matches || !touch.matches || document.hidden) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const now = performance.now();
    if (!Object.hasOwn(patterns, kind) || now - lastPulse < 85) return;
    lastPulse = now;
    vibrate(patterns[kind]);
  }};
}
