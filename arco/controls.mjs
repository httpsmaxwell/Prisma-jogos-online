const holdDelay = 140;
const chargeDuration = 1450;

export function wireBattleControls({form, fire, angle, power, moveLeft, moveRight, angleDown, angleUp, canPlay, refresh}) {
  let charge = null;
  const updatePower = value => {
    power.value = value;
    refresh();
  };

  function tick(now) {
    if (!charge) return;
    if (!canPlay()) {
      cancel();
      return;
    }
    const elapsed = now - charge.start;
    if (elapsed >= holdDelay) {
      const fraction = Math.min(1, (elapsed - holdDelay) / chargeDuration);
      const startPower = Number(charge.power);
      updatePower(Math.round(startPower + fraction * (Number(power.max) - startPower)));
    }
    if (elapsed < holdDelay + chargeDuration) charge.frame = requestAnimationFrame(tick);
  }

  function start(source) {
    if (charge || !canPlay()) return false;
    charge = {source, start: performance.now(), power: power.value, frame: requestAnimationFrame(tick)};
    form.dataset.charging = '';
    return true;
  }

  function stop() {
    const previous = charge;
    charge = null;
    if (previous) cancelAnimationFrame(previous.frame);
    delete form.dataset.charging;
    return previous;
  }

  function cancel() {
    const previous = stop();
    if (previous) updatePower(previous.power);
  }

  function release(source) {
    if (charge?.source !== source) return;
    tick(performance.now());
    if (!stop() || !canPlay()) return;
    form.requestSubmit(fire);
  }

  function adjustAngle(delta) {
    if (!canPlay()) return;
    angle.value = Number(angle.value) + delta;
    angle.dispatchEvent(new Event('input', {bubbles: true}));
  }

  angleDown.onclick = () => adjustAngle(-1);
  angleUp.onclick = () => adjustAngle(1);
  fire.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || !start(event.pointerId)) return;
    fire.setPointerCapture(event.pointerId);
  });
  fire.addEventListener('pointerup', event => release(event.pointerId));
  for (const type of ['pointercancel', 'lostpointercapture']) {
    fire.addEventListener(type, event => { if (charge?.source === event.pointerId) cancel(); });
  }
  fire.addEventListener('click', event => {
    if (event.detail > 0) event.preventDefault();
  });
  fire.addEventListener('contextmenu', event => { if (charge) event.preventDefault(); });
  document.addEventListener('keydown', event => {
    if (event.code === 'Escape') cancel();
    if (!canPlay() || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest?.('input, select, textarea, a, [contenteditable]')) return;
    if (event.code === 'Space') {
      if (event.target.closest?.('button') && event.target !== fire) return;
      event.preventDefault();
      if (!event.repeat) start('keyboard');
      return;
    }
    const directions = {ArrowLeft: moveLeft, ArrowRight: moveRight, ArrowDown: angleDown, ArrowUp: angleUp};
    const control = directions[event.key];
    if (!control) return;
    event.preventDefault();
    if (!control.disabled) control.click();
  });
  document.addEventListener('keyup', event => {
    if (event.code !== 'Space' || charge?.source !== 'keyboard') return;
    event.preventDefault();
    release('keyboard');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  addEventListener('blur', cancel);
  addEventListener('resize', () => { if (charge && !canPlay()) cancel(); });
  return cancel;
}
