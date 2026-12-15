import {chargeDuration} from './game.mjs';

const chargeReadoutInterval = 60;

export function wireBattleControls({form, fire, angle, power, powerFill, moveLeft, moveRight, angleDown, angleUp,
  canPlay, isAdjustable, refresh, onChargeStart, onChargeCancel}) {
  let charge = null;
  let pointerPlay = false;
  const updatePower = value => {
    power.value = value;
    refresh(value);
  };

  function chargedPower(now) {
    return Math.min(Number(power.max), Math.round((now - charge.start) * 100 / chargeDuration));
  }

  function tick(now) {
    if (!charge) return;
    const value = chargedPower(now);
    if (value === Number(power.max)) {
      release(charge.source, now);
      return;
    }
    if (now >= charge.nextReadout) {
      if (!canPlay()) {
        cancel();
        return;
      }
      charge.nextReadout = now + chargeReadoutInterval;
      if (value !== Number(power.value)) updatePower(value);
    }
    charge.frame = requestAnimationFrame(tick);
  }

  function start(source, bounds = null) {
    if (charge || !canPlay() || isAdjustable() || onChargeStart?.() === false) return false;
    const start = performance.now();
    const animation = powerFill.animate?.(
      [{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}],
      {duration: chargeDuration, fill: 'both'}
    );
    charge = {source, bounds, start, animation, nextReadout: start, frame: requestAnimationFrame(tick)};
    form.dataset.charging = '';
    updatePower(0);
    return true;
  }

  function stop() {
    const previous = charge;
    charge = null;
    if (previous) {
      cancelAnimationFrame(previous.frame);
      previous.animation?.cancel();
    }
    delete form.dataset.charging;
    return previous;
  }

  function cancel() {
    if (!stop()) return;
    updatePower(0);
    onChargeCancel?.();
  }

  function release(source, now = performance.now()) {
    if (charge?.source !== source) return;
    if (!canPlay()) return cancel();
    const value = chargedPower(now);
    stop();
    power.value = value;
    // requestSubmit dispatches synchronously. Manual shots never carry this flag.
    form.dataset.releasing = '';
    try {
      form.requestSubmit(fire);
    } finally {
      delete form.dataset.releasing;
      updatePower(0);
    }
  }

  function adjustAngle(delta) {
    if (!canPlay()) return;
    angle.value = Math.min(Number(angle.max), Math.max(Number(angle.min), Number(angle.value) + delta));
    angle.dispatchEvent(new Event('input', {bubbles: true}));
  }

  angleDown.onclick = () => adjustAngle(-1);
  angleUp.onclick = () => adjustAngle(1);
  fire.addEventListener('pointerdown', event => {
    if (event.button === 0 && event.isPrimary) start(event.pointerId, fire.getBoundingClientRect());
  });
  document.addEventListener('pointerup', event => {
    if (charge?.source !== event.pointerId) return;
    const {left, right, top, bottom} = charge.bounds;
    const inside = event.clientX >= left && event.clientX <= right &&
      event.clientY >= top && event.clientY <= bottom;
    if (!inside && !fire.contains(document.elementFromPoint(event.clientX, event.clientY))) {
      cancel();
      return;
    }
    release(event.pointerId);
  });
  document.addEventListener('pointercancel', event => { if (charge?.source === event.pointerId) cancel(); });
  fire.addEventListener('click', event => {
    if (!isAdjustable() && event.detail > 0) event.preventDefault();
  });
  const arena = form.closest('.arena-table');
  const touchOnly = matchMedia('(hover: none) and (pointer: coarse)');
  arena.addEventListener('contextmenu', event => {
    const control = event.target.closest('button, .arena-slot, #arena');
    if (control && (event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents ||
      !event.pointerType && touchOnly.matches || control === fire && charge)) {
      event.preventDefault();
    }
  });
  document.addEventListener('pointerdown', () => { pointerPlay = true; });
  document.addEventListener('keydown', event => {
    // Return to native control activation when the player navigates with Tab.
    if (event.key === 'Tab') pointerPlay = false;
    if (event.code === 'Escape') cancel();
    const target = event.target;
    if (!canPlay() || event.altKey || event.ctrlKey || event.metaKey ||
      target.closest?.('select, textarea, [contenteditable], input:not([type="checkbox"], [type="range"])') ||
      !pointerPlay && target !== power && target.closest?.('input, a, summary')) return;
    if (target === power && isAdjustable() && (event.key === 'PageUp' || event.key === 'PageDown')) {
      event.preventDefault();
      const delta = event.key === 'PageUp' ? 10 : -10;
      power.value = Math.min(Number(power.max), Math.max(Number(power.min), Number(power.value) + delta));
      power.dispatchEvent(new Event('input', {bubbles: true}));
      return;
    }
    if (event.code === 'Space') {
      if (!pointerPlay && target.closest?.('button') && target !== fire) return;
      event.preventDefault();
      if (!event.repeat) {
        if (isAdjustable()) form.requestSubmit(fire);
        else start('keyboard');
      }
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
