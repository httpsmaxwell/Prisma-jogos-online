import test from 'node:test';
import assert from 'node:assert/strict';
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
  createOscillator() { return this.node({frequency: new FakeParam(), start: FakeSource.prototype.start, stop: FakeSource.prototype.stop}); }
  createBufferSource() { const source = new FakeSource(); this.nodes.push(source); return source; }
  createBiquadFilter() { return this.node({frequency: new FakeParam(), Q: new FakeParam()}); }
  createStereoPanner() { return this.node({pan: new FakeParam()}); }
  createBuffer(_channels, length) { return new FakeBuffer(length); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
}

test('procedural audio has separated buses, supports game cues, and cleans continuous sources idempotently', async t => {
  const previousContext = globalThis.AudioContext;
  globalThis.AudioContext = FakeAudioContext;
  t.after(() => { globalThis.AudioContext = previousContext; });

  const engine = new AudioEngine({effectsVolume: .75, musicVolume: .2});
  await engine.init();
  const context = engine.context;
  assert.ok(context);
  assert.deepEqual(engine.effectsGain.connections, [engine.compressor]);
  assert.deepEqual(engine.musicGain.connections, [engine.compressor]);
  assert.deepEqual(engine.compressor.connections, [engine.masterGain]);
  assert.deepEqual(engine.masterGain.connections, [context.destination]);

  engine.setBattleActive(true);
  engine.startCharge({x: .2});
  engine.updateCharge(60);
  engine.stopCharge();
  engine.stopCharge();
  assert.equal(engine.chargeHandle, null);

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
  engine.setEffectsVolume(25);
  engine.setMusicVolume(25);
  assert.equal(FakeAudioContext.instances.length, before);
  engine.dispose();
  globalThis.AudioContext = previousContext;
});
