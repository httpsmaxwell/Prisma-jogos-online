const holdDelay = 140;
const chargeDuration = 1600;

export function wireBattleControls({form, fire, angle, power, moveLeft, moveRight, angleDown, angleUp, canPlay, isAdjustable, refresh}) {
  let charge = null;
  const idleLabel = () => isAdjustable?.() ? 'Disparar' : 'Segure para carregar · solte para disparar';
  const updatePower = value => {
    power.value = value;
    if (charge) fire.textContent = `Disparar (${value}%)`;
    refresh();
  };

  function tick(now) {
    if (!charge) return;
    if (!canPlay()) {
      cancel();
      return;
    }
    const elapsed = now - charge.start;
    if (charge.adjustable) {
      if (elapsed >= holdDelay) {
        const fraction = Math.min(1, (elapsed - holdDelay) / chargeDuration);
        const startPower = Number(charge.power);
        updatePower(Math.round(startPower + fraction * (Number(power.max) - startPower)));
      }
      if (elapsed < holdDelay + chargeDuration) charge.frame = requestAnimationFrame(tick);
      return;
    }
    const fraction = Math.min(1, elapsed / chargeDuration);
    const min = Number(power.min);
    const val = Math.round(min + fraction * (Number(power.max) - min));
    updatePower(val);
    if (fraction >= 1) {
      if (stop() && canPlay()) form.requestSubmit(fire);
      return;
    }
    charge.frame = requestAnimationFrame(tick);
  }

  function isInsideFire(event) {
    const rect = fire.getBoundingClientRect();
    return event.clientX >= rect.left && event.clientX <= rect.right &&
      event.clientY >= rect.top && event.clientY <= rect.bottom;
  }

  function start(source) {
    if (charge || !canPlay()) return false;
    const adjustable = Boolean(isAdjustable?.());
    if (!adjustable) power.value = power.min;
    charge = {source, adjustable, start: performance.now(), power: power.value, frame: requestAnimationFrame(tick)};
    form.dataset.charging = '';
    fire.textContent = `Disparar (${power.value}%)`;
    return true;
  }

  function stop() {
    const previous = charge;
    charge = null;
    if (previous) cancelAnimationFrame(previous.frame);
    delete form.dataset.charging;
    fire.textContent = idleLabel();
    return previous;
  }

  function cancel() {
    const previous = stop();
    if (previous) updatePower(previous.adjustable ? previous.power : power.min);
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
  fire.addEventListener('pointermove', event => {
    if (charge?.source === event.pointerId && !isInsideFire(event)) cancel();
  });
  fire.addEventListener('pointerup', event => {
    if (charge?.source !== event.pointerId) return;
    if (!isInsideFire(event)) {
      cancel();
      return;
    }
    release(event.pointerId);
  });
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
    const directions = {
      ArrowLeft: moveLeft, ArrowRight: moveRight,
      a: moveLeft, A: moveLeft, d: moveRight, D: moveRight,
      ArrowDown: angleDown, ArrowUp: angleUp
    };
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
