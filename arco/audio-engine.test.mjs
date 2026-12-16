import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {AudioEngine} from './AudioEngine.js';

class FakeParam {
  value = 0;
  events = [];
  setValueAtTime(value, time) { this.value = value; this.events.push(['set', value, time]); }
  exponentialRampToValueAtTime(value, time) { this.value = value; this.events.push(['exp', value, time]); }
  linearRampToValueAtTime(value, time) { this.value = value; this.events.push(['linear', value, time]); }
  setTargetAtTime(value, time, constant) { this.value = value; this.events.push(['target', value, time, constant]); }
  cancelScheduledValues(time) { this.events.push(['cancel', time]); }
}

class FakeNode {
  constructor() { this.connections = []; }
  connect(node) { this.connections.push(node); return node; }
  disconnect() { this.disconnected = true; }
}

class FakeSource extends FakeNode {
  constructor() { super(); this.frequency = new FakeParam(); this.pan = new FakeParam(); }
  start() { this.started = true; }
  stop() { if (this.stopped) return; this.stopped = true; this.onended?.(); }
}

class FakeBuffer {
  constructor(length) { this.channel = new Float32Array(length); }
  getChannelData() { return this.channel; }
}

class FakeAudioContext {
  static instances = [];
  constructor() {
    FakeAudioContext.instances.push(this);
    this.currentTime = 1;
    this.sampleRate = 8000;
    this.state = 'running';
    this.destination = new FakeNode();
    this.nodes = [];
  }
  node(extra = {}) { const value = Object.assign(new FakeNode(), extra); this.nodes.push(value); return value; }
  createGain() { return this.node({gain: new FakeParam()}); }
  createDynamicsCompressor() { return this.node({threshold: new FakeParam(), knee: new FakeParam(), ratio: new FakeParam(), attack: new FakeParam(), release: new FakeParam()}); }
  createWaveShaper() { return this.node({curve: null, oversample: 'none'}); }
  createOscillator() { return this.node({frequency: new FakeParam(), start: FakeSource.prototype.start, stop: FakeSource.prototype.stop}); }
  createBufferSource() { const source = new FakeSource(); this.nodes.push(source); return source; }
  createBiquadFilter() { return this.node({frequency: new FakeParam(), Q: new FakeParam()}); }
  createDelay() { return this.node({delayTime: new FakeParam()}); }
  createConvolver() { return this.node({buffer: null}); }
  createStereoPanner() { return this.node({pan: new FakeParam()}); }
  createBuffer(_channels, length) { return new FakeBuffer(length); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
}

test('procedural audio separates effects, music and ambience and cleans continuous sources idempotently', async t => {
  const previousContext = globalThis.AudioContext;
  globalThis.AudioContext = FakeAudioContext;
  t.after(() => { globalThis.AudioContext = previousContext; });

  const engine = new AudioEngine({effectsVolume: .75, musicVolume: .2, ambienceVolume: .24});
  await engine.init();
  const context = engine.context;
  assert.ok(context);
  assert.deepEqual(engine.effectsGain.connections, [engine.compressor]);
  assert.deepEqual(engine.musicGain.connections, [engine.compressor]);
  assert.deepEqual(engine.ambienceGain.connections, [engine.compressor]);
  assert.ok(engine.reverb);
  assert.deepEqual(engine.reverbGain.connections, [engine.compressor]);
  assert.deepEqual(engine.compressor.connections, [engine.saturator]);
  assert.ok(engine.saturator.curve instanceof Float32Array);
  assert.equal(engine.saturator.oversample, '2x');
  assert.deepEqual(engine.saturator.connections, [engine.masterGain]);
  assert.deepEqual(engine.masterGain.connections, [context.destination]);

  engine.setBattleActive(true, 'ilhas');
  assert.equal(engine.musicTheme, 'ilhas');
  assert.ok(engine.ambientRecord);
  assert.ok(engine.musicHandle);
  engine.setTension(.75);
  assert.equal(engine.tension, .75);
  const musicBeforeAmbienceMute = engine.musicHandle;
  engine.setAmbienceVolume(0);
  assert.equal(engine.ambientRecord, null);
  assert.equal(engine.musicHandle, musicBeforeAmbienceMute, 'ambience volume does not stop the music bus');
  engine.setAmbienceVolume(.24);
  assert.ok(engine.ambientRecord);
  const oldAmbient = engine.ambientRecord;
  engine.setBattleActive(true, 'ponte');
  assert.equal(engine.musicTheme, 'ponte');
  assert.notEqual(engine.ambientRecord, oldAmbient, 'changing map restarts its ambience');
  const battleMix = engine.musicGain.gain.value;
  engine.startCharge({x: .2});
  assert.ok(engine.musicGain.gain.value < battleMix);
  engine.updateCharge(60);
  engine.stopCharge({released: true});
  assert.equal(engine.musicGain.gain.value, battleMix);
  engine.stopCharge();
  assert.equal(engine.chargeHandle, null);
  engine._duckMusic(.4, .75);
  const impactMix = engine.musicGain.gain.value;
  const impactUntil = engine.duckUntil;
  engine._duckMusic(.72, .28);
  assert.equal(engine.musicGain.gain.value, impactMix, 'a weaker cue cannot raise music during a POW');
  assert.ok(engine.duckUntil >= impactUntil, 'overlapping cues cannot shorten the reduction');
  engine.stopAll();
  assert.equal(engine.musicGain.gain.value, battleMix);

  engine.startProjectileWind('trovao', {x: .8});
  engine.updateProjectileWind(5, .4, {x: .6});
  engine.stopProjectileWind();
  engine.stopProjectileWind();
  assert.equal(engine.projectileHandle, null);

  for (const weapon of ['tijolo', 'cesto', 'ventosa', 'arcoiris', 'trovao', 'kitmedico', 'cometa', 'sino']) {
    engine.playShoot(weapon, true, {x: .4});
    engine.playExplosion(45, weapon, {x: .7});
  }
  for (const surface of ['grass', 'sand', 'granite', 'wood', 'shell', 'crystal', 'sandstone', 'slate', 'roots']) {
    engine.playSurfaceImpact(surface, {x: .5});
  }
  engine.playAmbience('ponte');
  engine.playPower('casca');
  engine.playPower('salto');
  for (const weapon of ['tijolo', 'cesto', 'ventosa', 'arcoiris', 'trovao', 'kitmedico', 'cometa', 'sino']) {
    for (const phase of ['windup', 'launch', 'impact']) engine.playWeaponPow(weapon, phase, {x: .4});
  }
  engine.playThunderPowWindup({x: .2});
  engine.playThunderPowLaunch({x: .2});
  engine.playThunderPowImpact({x: .8});
  engine.playVoice('nevoa', 'heavy');
  const selectedBeforePreview = {battleActive: engine.battleActive, menuActive: engine.menuActive, battleMap: engine.battleMap};
  engine.previewTheme('dunas', 1200);
  assert.equal(engine.musicTheme, 'dunas');
  engine.setBattleActive(true, 'ponte');
  assert.deepEqual({battleActive: engine.battleActive, menuActive: engine.menuActive, battleMap: engine.battleMap},
    {...selectedBeforePreview, battleMap: 'ponte'}, 'starting a battle cancels a theme preview safely');
  engine.playAngleTick(45, {x: .3});
  engine.playBuff(0);
  engine.playImpulse();
  engine.playRepair();
  engine.playPowReady();
  engine.playTurnAlert();
  engine.playHitDamage(35);
  engine.playNearMiss();
  engine.playCraterFall();
  engine.playChest();
  engine.playVictory();
  engine.playDefeat();
  engine.playGameOver();
  engine.playMovement();
  engine.playUIClick();

  engine.setEffectsVolume(50);
  engine.setMusicVolume(10);
  engine.setAmbienceVolume(35);
  engine.stopAll();
  engine.stopAll();
  engine.setBattleActive(false);
  assert.equal(engine.musicTimer, null);
  assert.equal(engine.chargeHandle, null);
  assert.equal(engine.projectileHandle, null);
  assert.equal(engine.activeSources.size, 0);
  engine.dispose();
  assert.equal(engine.context, null);
});

test('muted audio does not construct or resume an AudioContext', () => {
  const previousContext = globalThis.AudioContext;
  globalThis.AudioContext = FakeAudioContext;
  const before = FakeAudioContext.instances.length;
  const engine = new AudioEngine({enabled: false});
  engine.playShoot('tijolo');
  engine.playAngleTick();
  engine.playThunderPowWindup();
  engine.playThunderPowLaunch();
  engine.playThunderPowImpact();
  engine.playWeaponPow('sino', 'windup');
  engine.playWeaponPow('ventosa', 'launch');
  engine.playWeaponPow('arcoiris', 'impact');
  engine.setBattleActive(true, 'dunas');
  engine.setEffectsVolume(25);
  engine.setMusicVolume(25);
  assert.equal(FakeAudioContext.instances.length, before);
  engine.dispose();
  globalThis.AudioContext = previousContext;
});

test('all generated oscillator voices stay smooth sine layers and each map has its own theme', async t => {
  const previousContext = globalThis.AudioContext;
  globalThis.AudioContext = FakeAudioContext;
  t.after(() => { globalThis.AudioContext = previousContext; });
  const engine = new AudioEngine({musicVolume: .35});
  await engine.init();
  engine.setBattleActive(true, 'colinas');
  const themes = ['colinas', 'dunas', 'ilhas', 'conves', 'praia', 'caverna', 'canyon', 'lagoa', 'ponte'];
  for (const theme of themes) {
    engine.setBattleActive(true, theme);
    assert.equal(engine.musicTheme, theme);
    assert.ok(engine.ambientRecord);
  }
  engine.playShoot('sino');
  engine.playVictory();
  const oscillators = engine.context.nodes.filter(node => Object.hasOwn(node, 'frequency') && Object.hasOwn(node, 'start'));
  assert.ok(oscillators.length > 0);
  assert.ok(oscillators.every(node => node.type === 'sine'));
  engine.stopAll();
  engine.dispose();
});

test('each weapon has distinct charge, launch, impact and POW samples', async t => {
  const previousContext = globalThis.AudioContext;
  globalThis.AudioContext = FakeAudioContext;
  t.after(() => { globalThis.AudioContext = previousContext; });
  const engine = new AudioEngine({musicEnabled: false});
  await engine.init();
  t.mock.method(engine, '_duckMusic', () => {});
  const weapons = ['tijolo', 'cesto', 'ventosa', 'arcoiris', 'trovao', 'kitmedico', 'cometa', 'sino'];
  const position = {x: .4};
  const play = {
    charge: weapon => { engine.startCharge(position, weapon); engine.stopCharge({released: true}); },
    shoot: weapon => engine.playShoot(weapon, false, position),
    land: weapon => engine.playExplosion(40, weapon, position),
    ...Object.fromEntries(['windup', 'launch', 'impact'].map(phase => [phase,
      weapon => engine.playWeaponPow(weapon, phase, position)])),
  };
  const signatures = Object.values(play).flatMap(effect => weapons.map(weapon => {
    effect(weapon);
    const source = engine.context.nodes.findLast(node => node.buffer && !node.loop && node.started);
    const samples = source.buffer.getChannelData(0);
    assert.ok(samples.some(value => Math.abs(value) > .01));
    assert.ok(samples.every(value => Number.isFinite(value) && Math.abs(value) < 1));
    return createHash('sha256').update(new Uint8Array(samples.buffer)).digest('hex');
  }));
  assert.equal(new Set(signatures).size, signatures.length);
  engine.dispose();
});
