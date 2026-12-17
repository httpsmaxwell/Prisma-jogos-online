import test from 'node:test';
import assert from 'node:assert/strict';
import {wireBattleControls} from './controls.mjs';
import {chargeDuration, turnDuration} from './game.mjs';

function element(properties = {}) {
  return Object.assign(new EventTarget(), {
    dataset: {},
    disabled: false,
    closest: () => null,
    toggleAttribute(name, enabled) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      if (enabled) this.dataset[key] = '';
      else delete this.dataset[key];
    },
    ...properties,
  });
}

function event(type, properties) {
  return Object.assign(new Event(type, {cancelable: true}), properties);
}

// Avance o relógio e exercite os mesmos listeners de entrada usados na arena.
function controls(t) {
  const doc = element({hidden: false});
  const browserWindow = new EventTarget();
  const arena = element();
  const fire = element({id: 'fire', getBoundingClientRect: () => ({left: 0, right: 90, top: 0, bottom: 60})});
  const power = element({value: 0, min: 0, max: 100});
  const angle = element({value: 45, min: 8, max: 85});
  const state = {
    allowed: true, manual: false, deadline: turnDuration, starts: 0, cancels: 0, shots: [], moves: [],
  };
  let now = 0, frame;
  t.mock.method(performance, 'now', () => now);
  const globals = {
    document: doc, matchMedia: () => ({matches: true}),
    addEventListener: browserWindow.addEventListener.bind(browserWindow),
    requestAnimationFrame: fn => { frame = fn; return 1; },
    cancelAnimationFrame: () => { frame = null; },
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable: true});
    t.after(() => before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]);
  }
  const form = element({
    closest: selector => selector === '.arena-table' ? arena : null,
    requestSubmit: button => {
      assert.equal(button, fire);
      state.shots.push({power: power.value, released: 'releasing' in form.dataset});
    },
  });
  const cancel = wireBattleControls({
    form, fire, angle, power, powerFill: element(), angleDown: element(), angleUp: element(),
    moveLeft: element({click: () => state.moves.push('left')}),
    moveRight: element({click: () => state.moves.push('right')}),
    canPlay: () => state.allowed, isAdjustable: () => state.manual, refresh: () => {},
    onChargeStart: () => { state.starts++; return now < state.deadline; },
    onChargeCancel: () => { state.cancels++; },
  });
  return {
    state, form, power, angle, arena, cancel,
    advance(ms) {
      now += ms;
      const callback = frame;
      frame = undefined;
      callback?.(now);
    },
    pointer(type, pointerType = 'touch', x = 45, pointerId = 1) {
      const input = event(type, {
        pointerId, pointerType, isPrimary: pointerId === 1, button: 0, clientX: x, clientY: 30,
      });
      if (type === 'pointerdown') fire.dispatchEvent(input);
      doc.dispatchEvent(input);
    },
    key(type, code = 'Space', {target, ...options} = {}) {
      const input = event(type, {code, key: code === 'Space' ? ' ' : code, repeat: false, ...options});
      if (target) Object.defineProperty(input, 'target', {value: target});
      doc.dispatchEvent(input);
      return input;
    },
    blur() { browserWindow.dispatchEvent(new Event('blur')); },
    clickFire() {
      const input = event('click', {detail: 1});
      if (fire.dispatchEvent(input)) form.requestSubmit(fire);
      return input;
    },
  };
}

for (const pointer of ['mouse', 'touch']) {
  test(`carga válida por ${pointer} pode terminar depois do prazo`, t => {
    const c = controls(t);
    c.advance(turnDuration - 1);
    c.pointer('pointerdown', pointer);
    assert.equal(c.power.value, 0);
    c.advance(chargeDuration / 2);
    c.pointer('pointerup', pointer);
    assert.deepEqual(c.state.shots, [{power: 50, released: true}]);
    assert.deepEqual(c.form.dataset, {});
    assert.equal(c.power.value, 0);
    assert.equal(c.state.cancels, 0);
    c.pointer('pointerdown', pointer);
    c.advance(chargeDuration);
    assert.equal(c.state.shots.length, 1);
    assert.equal(c.state.starts, 2);
  });
}

test('Espaço dispara uma única vez em 100% e não marca o envio manual', t => {
  const c = controls(t);
  c.advance(turnDuration - 1);
  c.key('keydown');
  c.key('keydown', 'Space', {repeat: true});
  c.advance(chargeDuration);
  c.key('keyup');
  c.key('keyup');
  assert.equal(c.state.starts, 1);
  assert.deepEqual(c.form.dataset, {});
  c.state.manual = true;
  c.power.value = 66;
  c.key('keydown');
  c.key('keydown', 'Space', {repeat: true});
  assert.deepEqual(c.state.shots, [{power: 100, released: true}, {power: 66, released: false}]);
  assert.equal(c.state.cancels, 0);
});

test('cancelar a carga avisa uma vez, inclusive ao perder permissão na soltura', t => {
  const c = controls(t);
  c.cancel();
  c.key('keydown');
  c.key('keydown', 'Escape');
  c.key('keyup');
  c.pointer('pointerdown');
  c.pointer('pointercancel');
  c.pointer('pointerdown');
  c.pointer('pointerup', 'touch', 120);
  c.pointer('pointerdown');
  c.state.allowed = false;
  c.pointer('pointerup');
  c.cancel();
  c.advance(chargeDuration);
  assert.equal(c.state.cancels, 4);
  assert.deepEqual(c.state.shots, []);
  assert.deepEqual(c.form.dataset, {});
});

test('perder o foco cancela a carga e voltar a soltar não dispara', t => {
  const c = controls(t);
  c.key('keydown');
  c.advance(chargeDuration / 4);
  assert.equal(c.power.value, 25);
  c.blur();
  c.key('keyup');
  c.blur();
  c.advance(chargeDuration);
  assert.deepEqual(c.state.shots, []);
  assert.equal(c.state.cancels, 1);
  assert.equal(c.power.value, 0);
  assert.deepEqual(c.form.dataset, {});
});

test('a perda de autorização durante a carga cancela antes da soltura', t => {
  const c = controls(t);
  c.pointer('pointerdown', 'mouse');
  c.advance(chargeDuration / 4);
  c.state.allowed = false;
  c.advance(chargeDuration / 4);
  assert.equal(c.state.cancels, 1);
  c.pointer('pointerup', 'mouse');
  c.advance(chargeDuration);
  assert.deepEqual(c.state.shots, []);
  assert.equal(c.state.cancels, 1);
  assert.deepEqual(c.form.dataset, {});
});

test('o segundo toque não substitui, cancela ou libera a carga do primeiro', t => {
  const c = controls(t);
  c.pointer('pointerdown');
  c.advance(chargeDuration / 4);
  c.pointer('pointerdown', 'touch', 45, 2);
  c.pointer('pointermove', 'touch', 150, 2);
  c.pointer('pointerup', 'touch', 150, 2);
  assert.equal(c.state.starts, 1);
  assert.equal(c.state.cancels, 0);
  assert.deepEqual(c.state.shots, []);
  c.advance(chargeDuration / 4);
  c.pointer('pointerup');
  assert.deepEqual(c.state.shots, [{power: 50, released: true}]);
  assert.deepEqual(c.form.dataset, {});
});

test('o clique nativo após a soltura não duplica o disparo por mouse', t => {
  const c = controls(t);
  c.pointer('pointerdown', 'mouse');
  c.advance(chargeDuration / 2);
  c.pointer('pointerup', 'mouse');
  assert.equal(c.clickFire().defaultPrevented, true);
  assert.deepEqual(c.state.shots, [{power: 50, released: true}]);
});

test('desativar atalhos de caracteres preserva setas, Espaço, Tab e toque', t => {
  const c = controls(t);
  c.key('keydown', 'KeyA', {key: 'a'});
  c.key('keydown', 'KeyD', {key: 'D'});
  assert.deepEqual(c.state.moves, ['left', 'right']);

  c.arena.dataset.hudCharacterShortcuts = 'off';
  assert.equal(c.key('keydown', 'KeyA', {key: 'a'}).defaultPrevented, false);
  assert.equal(c.key('keydown', 'KeyD', {key: 'D'}).defaultPrevented, false);
  assert.deepEqual(c.state.moves, ['left', 'right']);
  c.key('keydown', 'ArrowRight');
  assert.deepEqual(c.state.moves, ['left', 'right', 'right']);
  c.key('keydown', 'ArrowUp');
  c.key('keyup', 'ArrowUp');
  assert.equal(c.angle.value, 46);
  assert.equal(c.key('keydown', 'Tab').defaultPrevented, false);

  c.key('keydown');
  c.advance(chargeDuration / 2);
  c.key('keyup');
  c.pointer('pointerdown');
  c.advance(chargeDuration / 2);
  c.pointer('pointerup');
  assert.deepEqual(c.state.shots, [{power: 50, released: true}, {power: 50, released: true}]);
});

test('campos de texto e diálogos recebem teclas sem entrar no combate', t => {
  const c = controls(t);
  for (const match of ['textarea', 'dialog[open]']) {
    const target = element({closest: selector => selector.includes(match) ? target : null});
    assert.equal(c.key('keydown', 'KeyA', {key: 'a', target}).defaultPrevented, false);
    assert.equal(c.key('keydown', 'ArrowUp', {target}).defaultPrevented, false);
    assert.equal(c.key('keydown', 'Space', {target}).defaultPrevented, false);
    c.key('keyup', 'Space', {target});
  }
  assert.deepEqual(c.state.moves, []);
  assert.equal(c.state.starts, 0);
  assert.equal(c.angle.value, 45);
  assert.deepEqual(c.state.shots, []);
});
