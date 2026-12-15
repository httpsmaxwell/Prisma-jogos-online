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
    ['ambience-volume', new FakeControl()],
    ['effects-volume-value', new FakeControl()], ['music-volume-value', new FakeControl()],
    ['ambience-volume-value', new FakeControl()],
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
  assert.equal(play.engine.musicVolume, 0.45);
  assert.equal(play.engine.ambienceVolume, 0.24);
  assert.equal(elements.get('effects-volume').value, '75');
  assert.equal(elements.get('music-volume').value, '45');
  assert.equal(elements.get('effects-volume-value').value, '75%');
  assert.equal(elements.get('music-volume-value').value, '45%');
  assert.equal(elements.get('ambience-volume').value, '24');
  assert.equal(elements.get('ambience-volume-value').value, '24%');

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

  const ambience = elements.get('ambience-volume');
  ambience.value = '37';
  ambience.events.input();
  assert.equal(play.engine.ambienceVolume, .37);
  assert.equal(store.get('prisma_arco_ambience_volume'), '37');

  button.onclick();
  assert.equal(store.get('prisma_sound'), '1');
  assert.equal(button.attributes['aria-pressed'], 'true');

  const audioMethods = ['startCharge', 'updateCharge', 'stopCharge', 'playImpulse', 'playShoot'];
  const originalAudioMethods = Object.fromEntries(audioMethods.map(method => [method, play.engine[method]]));
  play.engine.startCharge = () => { throw new Error('AudioContext indisponível no aparelho'); };
  play.engine.updateCharge = () => { throw new Error('AudioParam indisponível'); };
  play.engine.stopCharge = () => { throw new Error('não foi possível parar o som'); };
  assert.doesNotThrow(() => play.chargeStart({x: 0.5}));
  assert.doesNotThrow(() => play.chargeProgress(35));
  assert.doesNotThrow(() => play.chargeEnd());

  let launched = 0;
  play.engine.playImpulse = () => { throw new Error('efeito indisponível'); };
  play.engine.playShoot = () => { launched++; };
  assert.doesNotThrow(() => play('tijolo', 'launch', 'salto', null, {position: {x: 0.5}}));
  assert.equal(launched, 1, 'a falha do som do poder não deve impedir nem o som do disparo');
  Object.assign(play.engine, originalAudioMethods);

  const phases = [];
  for (const method of ['playThunderPowWindup', 'playThunderPowLaunch', 'playThunderPowImpact',
    'playShoot', 'playExplosion']) {
    t.mock.method(play.engine, method, (...args) => phases.push([method, ...args]));
  }
  const playWeaponPow = play.engine.playWeaponPow.bind(play.engine);
  t.mock.method(play.engine, 'playWeaponPow', (weapon, phase, position) => {
    if (weapon !== 'trovao') phases.push([weapon, phase, position]);
    playWeaponPow(weapon, phase, position);
  });
  const source = {x: .25};
  const impact = {x: .75};
  play.event('thunder-pow-windup', {position: source});
  play('trovao', 'launch', 'pow', null, {position: source});
  play.landing({weapon: 'trovao', special: 'pow', position: impact});
  play.landing({weapon: 'trovao', special: 'pow', impact: true, position: impact});
  for (const weapon of ['tijolo', 'cesto', 'ventosa', 'arcoiris', 'kitmedico', 'cometa', 'sino']) {
    play.event('weapon-pow-windup', {weapon, position: source});
    play(weapon, 'launch', 'pow', null, {position: source});
    play.landing({weapon, special: 'pow', position: impact});
    play.landing({weapon, special: 'pow', impact: true, position: impact});
  }
  play.landing({weapon: 'trovao', position: impact, radius: 45});
  assert.deepEqual(phases, [
    ['playThunderPowWindup', source], ['playThunderPowLaunch', source], ['playThunderPowImpact', impact],
    ...['tijolo', 'cesto', 'ventosa', 'arcoiris', 'kitmedico', 'cometa', 'sino'].flatMap(weapon =>
      [[weapon, 'windup', source], [weapon, 'launch', source], [weapon, 'impact', impact]]),
    ['playExplosion', 45, 'trovao', impact],
  ]);
  globalThis.document.hidden = true;
  play.event('thunder-pow-windup', {position: source});
  play('trovao', 'launch', 'pow', null, {position: source});
  play.landing({weapon: 'trovao', special: 'pow', impact: true, position: impact});
  play.event('weapon-pow-windup', {weapon: 'sino', position: source});
  play('sino', 'launch', 'pow', null, {position: source});
  play.landing({weapon: 'sino', special: 'pow', impact: true, position: impact});
  assert.equal(phases.length, 25, 'a sequência do POW não toca com a aba oculta');
  play.engine.dispose();
});

test('sound preview panel routes map samples to the procedural engine', t => {
  const previous = {document: globalThis.document, window: globalThis.window};
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const previewPanel = new FakeControl();
  const elements = new Map([['audio-previews', previewPanel]]);
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, writable: true, value: {getItem: () => '1', setItem() {}}});
  globalThis.document = {hidden: false, getElementById: id => elements.get(id) || null, addEventListener() {}};
  globalThis.window = {addEventListener() {}};
  t.after(() => {
    globalThis.document = previous.document;
    globalThis.window = previous.window;
    if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
    else delete globalThis.localStorage;
  });

  const play = wireArcoAudio(null);
  const calls = [];
  play.engine.init = () => Promise.resolve(true);
  play.engine.previewTheme = (...args) => calls.push(['theme', ...args]);
  const selected = {dataset: {audioPreview: 'theme:ponte'}, disabled: false};
  previewPanel.events.click({target: {closest: () => selected}});
  assert.deepEqual(calls, [['theme', 'ponte', 5200]]);
  t.mock.timers.enable({apis: ['setTimeout']});
  t.mock.method(play.engine, 'playWeaponPow', (...args) => calls.push(['pow', ...args]));
  t.mock.method(play.engine, 'startProjectileWind', (...args) => calls.push(['flight', ...args]));
  for (const audioPreview of ['pow:sino', 'effect:pow']) {
    calls.length = 0;
    selected.dataset.audioPreview = audioPreview;
    previewPanel.events.click({target: {closest: () => selected}});
    t.mock.timers.tick(900);
    const weapon = audioPreview === 'pow:sino' ? 'sino' : 'trovao';
    assert.deepEqual(calls, [
      ['pow', weapon, 'windup', {x: .5}], ['pow', weapon, 'launch', {x: .5}],
      ['flight', weapon, {x: .5}], ['pow', weapon, 'impact', {x: .5}],
    ]);
  }
  play.stopAll();
  play.engine.dispose();
});
