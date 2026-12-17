import assert from 'node:assert/strict';
import test from 'node:test';

class Control extends EventTarget {
  dataset = {};
  attributes = new Map();
  style = {setProperty() {}};
  open = false;

  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  toggleAttribute(name, on) { if (on) this.setAttribute(name, ''); else this.removeAttribute(name); }
  getClientRects() { return []; }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatchEvent(new Event('close')); }
}

test('atalhos conservam o padrão legado, persistem desligados e voltam no Restaurar padrão', async t => {
  const nodes = new Map();
  const node = key => {
    if (!nodes.has(key)) nodes.set(key, new Control());
    return nodes.get(key);
  };
  let stored = JSON.stringify({side: 'left', size: 'large', sensitivity: 'soft'});
  const controls = ['side', 'size', 'sensitivity', 'character-shortcuts'].map(name => node(`[name="hud-${name}"]`));
  const dialog = node('hud-preferences');
  dialog.querySelector = node;
  dialog.querySelectorAll = selector => selector === 'select, input[type="range"]' ? controls : [];
  const move = node('move-left');
  move.dataset = {essentialShortcut: 'ArrowLeft', characterShortcut: 'A'};
  const modifier = node('modifier-first');
  modifier.dataset.characterShortcut = '1';
  const arena = node('game');
  arena.querySelectorAll = () => [move, modifier];

  for (const [name, value] of Object.entries({
    document: {getElementById: node}, window: new EventTarget(),
    localStorage: {getItem: () => stored, setItem: (_, value) => { stored = value; }},
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable: true});
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }

  await import('./hud-preferences.mjs');
  assert.equal(arena.dataset.hudCharacterShortcuts, 'classic');
  assert.equal(move.getAttribute('aria-keyshortcuts'), 'ArrowLeft A');
  assert.equal(modifier.getAttribute('aria-keyshortcuts'), '1');
  node('open-hud-preferences').onclick();
  const selector = controls.at(-1);
  selector.value = 'off';
  const change = new Event('change');
  Object.defineProperty(change, 'target', {value: selector});
  dialog.dispatchEvent(change);
  node('hud-save').onclick();
  assert.equal(JSON.parse(stored).characterShortcuts, 'off');
  assert.equal(JSON.parse(stored).side, 'left');
  assert.equal(move.getAttribute('aria-keyshortcuts'), 'ArrowLeft');
  assert.equal(modifier.getAttribute('aria-keyshortcuts'), undefined);

  await import('./hud-preferences.mjs?reload');
  assert.equal(arena.dataset.hudCharacterShortcuts, 'off');
  node('open-hud-preferences').onclick();
  node('hud-reset').onclick();
  node('hud-save').onclick();
  assert.equal(JSON.parse(stored).characterShortcuts, 'classic');
  assert.equal(move.getAttribute('aria-keyshortcuts'), 'ArrowLeft A');
  assert.equal(modifier.getAttribute('aria-keyshortcuts'), '1');
});
