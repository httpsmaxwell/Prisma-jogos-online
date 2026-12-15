import test from 'node:test';
import assert from 'node:assert/strict';
import {wireArcoAudio} from './audio.mjs';

class FakeControl {
  constructor() { this.events = {}; this.attributes = {}; this.value = ''; }
  addEventListener(type, callback) { this.events[type] = callback; }
  setAttribute(name, value) { this.attributes[name] = value; }
}

test('audio facade defaults to audible effects and quiet music and persists separate sliders', t => {
  const previous = {document: globalThis.document, window: globalThis.window};
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map();
  store.set('prisma_sound', '0');
  const elements = new Map([
    ['effects-volume', new FakeControl()], ['music-volume', new FakeControl()],
    ['effects-volume-value', new FakeControl()], ['music-volume-value', new FakeControl()],
  ]);
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, writable: true, value: {
    getItem: key => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value)),
  }});
  globalThis.document = {hidden: false, getElementById: id => elements.get(id) || null, addEventListener() {}};
  globalThis.window = {addEventListener() {}};
  t.after(() => {
    globalThis.document = previous.document;
    globalThis.window = previous.window;
    if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
    else delete globalThis.localStorage;
  });

  const button = new FakeControl();
  const play = wireArcoAudio(button);
  assert.equal(play.engine.effectsVolume, 0.75);
  assert.equal(play.engine.musicVolume, 0.2);
  assert.equal(elements.get('effects-volume').value, '75');
  assert.equal(elements.get('music-volume').value, '20');
  assert.equal(elements.get('effects-volume-value').value, '75%');
  assert.equal(elements.get('music-volume-value').value, '20%');

  const effects = elements.get('effects-volume');
  effects.value = '45';
  effects.events.input();
  assert.equal(play.engine.effectsVolume, 0.45);
  assert.equal(store.get('prisma_arco_effects_volume'), '45');

  const music = elements.get('music-volume');
  music.value = '32';
  music.events.input();
  assert.equal(play.engine.musicVolume, 0.32);
  assert.equal(store.get('prisma_arco_music_volume'), '32');

  button.onclick();
  assert.equal(store.get('prisma_sound'), '1');
  assert.equal(button.attributes['aria-pressed'], 'true');
  play.engine.dispose();
});
