import {chargeDuration} from './game.mjs';

const chargeReadoutInterval = 60;
const angleSensitivity = new Map([
  ['soft', {holdDelay: 375, repeatStart: 155, repeatMinimum: 70, acceleration: 28}],
  ['standard', {holdDelay: 285, repeatStart: 120, repeatMinimum: 42, acceleration: 24}],
  ['fast', {holdDelay: 215, repeatStart: 90, repeatMinimum: 30, acceleration: 18}],
]);
const touchReleaseMargin = 20;
const touchCancelMargin = 44;

function withinBounds({clientX, clientY}, {left, right, top, bottom}, margin = 0) {
  return clientX >= left - margin && clientX <= right + margin &&
    clientY >= top - margin && clientY <= bottom + margin;
}

export function isBattleKeyEvent(event) {
  const {target} = event;
  return !event.defaultPrevented && !event.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey &&
    !target?.isContentEditable &&
    !target?.closest?.('dialog[open], select, textarea, input:not([type="checkbox"], [type="range"]), [role="textbox"], [role="combobox"], [role="spinbutton"]');
}

export const characterShortcutsEnabled = arena => arena.dataset.hudCharacterShortcuts !== 'off';

export function wireBattleControls({form, fire, angle, power, powerFill, moveLeft, moveRight, angleDown, angleUp,
  canPlay, isAdjustable, refresh, onChargeStart, onChargeCancel, onChargeFrame}) {
  const arena = form.closest('.arena-table');
  let charge = null;
  let angleHold = null;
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
    onChargeFrame?.(now);
    const value = chargedPower(now);
    if (value === Number(power.max)) {
      if (charge.inReleaseArea) release(charge.source, now);
      else cancel();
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

  function start(source, bounds = null, touch = false) {
    if (charge || !canPlay() || isAdjustable() || onChargeStart?.() === false) return false;
    const start = performance.now();
    const animation = powerFill.animate?.(
      [{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}],
      {duration: chargeDuration, fill: 'both'}
    );
    charge = {source, bounds, touch, start, animation, inReleaseArea: true,
      nextReadout: start, frame: requestAnimationFrame(tick)};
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
    delete form.dataset.chargeOutside;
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
    if (!canPlay()) return false;
    const current = Number(angle.value);
    const next = Math.min(Number(angle.max), Math.max(Number(angle.min), current + delta));
    if (next === current) return false;
    angle.value = next;
    angle.dispatchEvent(new Event('input', {bubbles: true}));
    return true;
  }

  function stopAngleHold() {
    if (!angleHold) return;
    delete angleHold.button.dataset.angleHeld;
    clearTimeout(angleHold.timer);
    angleHold = null;
  }

  function holdAngle(source, button, delta) {
    if (angleHold || button.disabled || !adjustAngle(delta)) return;
    // Fixe a cadência no início do gesto, inclusive se a preferência mudar em outra aba.
    const {holdDelay, repeatStart, repeatMinimum, acceleration} =
      angleSensitivity.get(arena.dataset?.hudSensitivity) ?? angleSensitivity.get('standard');
    const start = performance.now();
    const repeat = () => {
      const hold = angleHold;
      if (button.disabled || !adjustAngle(delta)) { stopAngleHold(); return; }
      const held = performance.now() - start;
      if (hold && hold === angleHold) {
        hold.timer = setTimeout(repeat, Math.max(repeatMinimum, repeatStart - held / acceleration));
      }
    };
    button.dataset.angleHeld = '';
    angleHold = {source, button, timer: setTimeout(repeat, holdDelay)};
  }

  for (const [button, delta] of [[angleDown, -1], [angleUp, 1]]) {
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      holdAngle(event.pointerId, button, delta);
      if (angleHold?.source === event.pointerId) {
        angleHold.bounds = button.getBoundingClientRect();
        button.setPointerCapture?.(event.pointerId);
      }
    });
    button.addEventListener('pointermove', event => {
      if (angleHold?.source === event.pointerId && !withinBounds(event, angleHold.bounds, touchReleaseMargin)) stopAngleHold();
    });
    button.addEventListener('lostpointercapture', event => {
      if (angleHold?.source === event.pointerId) stopAngleHold();
    });
    // O ponteiro já aplicou o passo inicial. Ativação por teclado mantém um passo.
    button.onclick = event => { if (!event?.detail) adjustAngle(delta); };
  }

  fire.addEventListener('pointerdown', event => {
    if (event.button === 0) start(event.pointerId, fire.getBoundingClientRect(), event.pointerType === 'touch');
  });
  fire.addEventListener('lostpointercapture', event => {
    if (charge?.source === event.pointerId) cancel();
  });
  document.addEventListener('pointermove', event => {
    if (charge?.source !== event.pointerId) return;
    const {bounds, touch} = charge;
    charge.inReleaseArea = withinBounds(event, bounds, touch ? touchReleaseMargin : 0);
    form.toggleAttribute('data-charge-outside', !charge.inReleaseArea);
    if (touch && !withinBounds(event, bounds, touchCancelMargin)) cancel();
  });
  document.addEventListener('pointerup', event => {
    if (angleHold?.source === event.pointerId) stopAngleHold();
    if (charge?.source !== event.pointerId) return;
    if (!withinBounds(event, charge.bounds, charge.touch ? touchReleaseMargin : 0)) {
      cancel();
      return;
    }
    release(event.pointerId);
  });
  document.addEventListener('pointercancel', event => {
    if (angleHold?.source === event.pointerId) stopAngleHold();
    if (charge?.source === event.pointerId) cancel();
  });
  fire.addEventListener('click', event => {
    if (!isAdjustable() && event.detail > 0) event.preventDefault();
  });
  const touchOnly = matchMedia('(hover: none) and (pointer: coarse)');
  arena.addEventListener('contextmenu', event => {
    const control = event.target.closest('button, .arena-slot, #arena');
    if (control && (event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents ||
      !event.pointerType && touchOnly.matches || control === fire && charge)) {
      event.preventDefault();
    }
  });
  document.addEventListener('pointerdown', () => {
    pointerPlay = true;
    delete arena.dataset.keyboardInput;
  });
  document.addEventListener('keydown', event => {
    // Return to native control activation when the player navigates with Tab.
    if (event.key === 'Tab') pointerPlay = false;
    if (event.code === 'Escape') resetControls();
    const target = event.target;
    if (!canPlay() || !isBattleKeyEvent(event) ||
      !pointerPlay && target !== power && target.closest?.('input, a, summary')) return;
    const characterKey = /^[aAdD1-8]$/.test(event.key);
    if (characterKey && !characterShortcutsEnabled(arena)) return;
    const arrowKey = /^Arrow(?:Up|Down|Left|Right)$/.test(event.key);
    if (characterKey || event.code === 'Space' || event.key === 'Tab' || arrowKey) {
      arena.toggleAttribute('data-keyboard-input', true);
    }
    if (target === power && isAdjustable()) {
      if (arrowKey) return;
      if (event.key === 'PageUp' || event.key === 'PageDown') {
        event.preventDefault();
        const delta = event.key === 'PageUp' ? 10 : -10;
        power.value = Math.min(Number(power.max), Math.max(Number(power.min), Number(power.value) + delta));
        power.dispatchEvent(new Event('input', {bubbles: true}));
        return;
      }
    }
    if (event.code === 'Space') {
      if (target === angleDown || target === angleUp || target.id === 'use-last-aim') return;
      if (!pointerPlay && target.closest?.('button') && target !== fire) return;
      event.preventDefault();
      if (!event.repeat) {
        if (isAdjustable()) form.requestSubmit(fire);
        else start('keyboard');
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!event.repeat) {
        const down = event.key === 'ArrowDown';
        holdAngle(event.key, down ? angleDown : angleUp, down ? -1 : 1);
      }
      return;
    }
    const directions = {
      ArrowLeft: moveLeft, ArrowRight: moveRight,
      a: moveLeft, A: moveLeft, d: moveRight, D: moveRight,
    };
    const control = directions[event.key];
    if (!control) return;
    event.preventDefault();
    if (!control.disabled) control.click();
  });
  document.addEventListener('keyup', event => {
    if (angleHold?.source === event.key) stopAngleHold();
    if (event.code !== 'Space' || charge?.source !== 'keyboard') return;
    if (!isBattleKeyEvent(event)) return cancel();
    event.preventDefault();
    release('keyboard');
  });
  function resetControls() {
    stopAngleHold();
    cancel();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetControls(); });
  addEventListener('blur', resetControls);
  addEventListener('resize', () => {
    if (charge?.bounds || !canPlay()) resetControls();
  });
  return resetControls;
}
