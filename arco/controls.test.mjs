import test from 'node:test';
import assert from 'node:assert/strict';
import {wireBattleControls} from './controls.mjs';
import {chargeDuration} from './game.mjs';

// Drive the same pointer, keyboard and animation callbacks without waiting 3.8 s.
function controls(t) {
  const doc = new EventTarget();
  const fire = new EventTarget();
  const power = {value: 0, max: 100};
  const state = {allowed: true, manual: false, starts: 0, cancels: 0, shots: []};
  let now = 0, frame;
  t.mock.method(performance, 'now', () => now);
  const globals = {
    document: doc, matchMedia: () => ({matches: true}),
    addEventListener: () => {},
    requestAnimationFrame: fn => { frame = fn; return 1; },
    cancelAnimationFrame: () => { frame = null; },
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable: true});
    t.after(() => before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]);
  }
  fire.getBoundingClientRect = () => ({left: 0, right: 90, top: 0, bottom: 60});
  doc.elementFromPoint = () => null;
  fire.contains = () => false;
  const form = {
    dataset: {}, closest: () => new EventTarget(),
    requestSubmit: button => {
      assert.equal(button, fire);
      state.shots.push({power: power.value, released: 'releasing' in form.dataset});
    },
  };
  const cancel = wireBattleControls({
    form, fire, power, powerFill: {}, angleDown: {}, angleUp: {},
    canPlay: () => state.allowed, isAdjustable: () => state.manual, refresh: () => {},
    onChargeStart: () => { state.starts++; return !state.expired; },
    onChargeCancel: () => { state.cancels++; },
  });
  return {
    state, form, power, cancel,
    advance(ms) { now += ms; frame?.(now); },
    pointer(type, pointerType = 'touch', x = 45) {
      const target = type === 'pointerdown' ? fire : doc;
      target.dispatchEvent(Object.assign(new Event(type), {
        pointerId: 1, pointerType, isPrimary: true, button: 0, clientX: x, clientY: 30,
      }));
    },
    key(type, code = 'Space') { doc.dispatchEvent(Object.assign(new Event(type), {code})); },
  };
}

for (const pointer of ['mouse', 'touch']) {
  test(`carga válida por ${pointer} pode terminar depois do prazo`, t => {
    const c = controls(t);
    c.pointer('pointerdown', pointer);
    c.state.expired = true;
    c.advance(chargeDuration / 2);
    c.pointer('pointerup', pointer);
    assert.deepEqual(c.state.shots, [{power: 50, released: true}]);
    assert.deepEqual(c.form.dataset, {});
    assert.equal(c.power.value, 0);
    assert.equal(c.state.cancels, 0);
    c.pointer('pointerdown', pointer);
    c.advance(chargeDuration);
    assert.equal(c.state.shots.length, 1);
  });
}

test('Espaço dispara uma única vez em 100% e não marca o envio manual', t => {
  const c = controls(t);
  c.key('keydown');
  c.key('keydown');
  c.state.expired = true;
  c.advance(chargeDuration);
  c.key('keyup');
  assert.equal(c.state.starts, 1);
  assert.deepEqual(c.form.dataset, {});
  c.state.manual = true;
  c.power.value = 66;
  c.key('keydown');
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
