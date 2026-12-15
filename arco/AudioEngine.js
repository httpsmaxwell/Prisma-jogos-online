const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
const TAU = Math.PI * 2;

const WEAPONS = {
  tijolo: {wave: 'triangle', pitch: 185, filter: 'lowpass', cutoff: 780},
  cesto: {wave: 'sine', pitch: 580, filter: 'bandpass', cutoff: 1250},
  ventosa: {wave: 'sine', pitch: 330, filter: 'bandpass', cutoff: 620},
  arcoiris: {wave: 'triangle', pitch: 800, filter: 'highpass', cutoff: 1850},
  trovao: {wave: 'sawtooth', pitch: 440, filter: 'bandpass', cutoff: 2050},
  kitmedico: {wave: 'sine', pitch: 500, filter: 'lowpass', cutoff: 1050},
  cometa: {wave: 'triangle', pitch: 590, filter: 'bandpass', cutoff: 980},
  sino: {wave: 'sine', pitch: 670, filter: 'bandpass', cutoff: 1480},
};

const keyFor = weapon => {
  const key = String(weapon ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  if (key.includes('trov') || key.includes('thunder')) return 'trovao';
  if (key.includes('vent') || key.includes('cup')) return 'ventosa';
  if (key.includes('cesto') || key.includes('fruit')) return 'cesto';
  if (key.includes('arcoiris') || key.includes('prism') || key.includes('rainbow')) return 'arcoiris';
  if (key.includes('kit') || key.includes('medic') || key.includes('cross')) return 'kitmedico';
  if (key.includes('cometa') || key.includes('kite') || key.includes('paper')) return 'cometa';
  if (key.includes('sino') || key.includes('bell')) return 'sino';
  return 'tijolo';
};

/** Lightweight, procedural sound engine for Arco. No downloaded audio assets. */
export class AudioEngine {
  constructor({effectsVolume = 0.8, musicVolume = 0.45, enabled = true, musicEnabled = true} = {}) {
    this.effectsVolume = clamp(effectsVolume, 0, 1);
    this.musicVolume = clamp(musicVolume, 0, 1);
    this.enabled = Boolean(enabled);
    this.musicEnabled = Boolean(musicEnabled);
    this.battleActive = false;
    this.context = null;
    this.effectsGain = null;
    this.musicGain = null;
    this.compressor = null;
    this.masterGain = null;
    this.whiteNoise = null;
    this.brownNoise = null;
    this.activeSources = new Set();
    this.chargeHandle = null;
    this.projectileHandle = null;
    this.musicHandle = null;
    this.musicTimer = null;
    this.musicStep = 0;
    this.angleTickAt = -Infinity;
    this.disposed = false;
  }

  /** Create the graph on demand and ask the browser to unlock it. Safe to call repeatedly. */
  init() {
    if (this.disposed) return Promise.resolve(false);
    try {
      const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioContextClass) return Promise.resolve(false);
      if (!this.context) {
        const context = new AudioContextClass();
        const effectsGain = context.createGain();
        const musicGain = context.createGain();
        const compressor = context.createDynamicsCompressor();
        const masterGain = context.createGain();
        compressor.threshold.value = -20;
        compressor.knee.value = 18;
        compressor.ratio.value = 3.2;
        compressor.attack.value = 0.008;
        compressor.release.value = 0.22;
        effectsGain.connect(compressor);
        musicGain.connect(compressor);
        compressor.connect(masterGain);
        masterGain.connect(context.destination);
        masterGain.gain.value = 0.84;
        this.context = context;
        this.effectsGain = effectsGain;
        this.musicGain = musicGain;
        this.compressor = compressor;
        this.masterGain = masterGain;
        this._setBusLevels(0.005);
        this.context.onstatechange = () => {
          if (this.context?.state === 'running' && this.battleActive) this._startMusic();
        };
      }
      const resume = this.context.state === 'suspended' ? this.context.resume() : Promise.resolve();
      return Promise.resolve(resume).then(() => {
        if (this.battleActive) this._startMusic();
        return true;
      }).catch(() => false);
    } catch {
      return Promise.resolve(false);
    }
  }

  _ensureContext() {
    if (!this.context && !this.disposed) void this.init();
    else if (this.context?.state === 'suspended') void this.context.resume().catch(() => {});
    return this.context;
  }

  _setBusLevels(timeConstant = 0.04) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const effectsTarget = this.enabled ? this.effectsVolume : 0;
    const musicTarget = this.enabled && this.musicEnabled && this.battleActive ? this.musicVolume * 0.72 : 0;
    this.effectsGain.gain.setTargetAtTime(effectsTarget, now, timeConstant);
    this.musicGain.gain.setTargetAtTime(musicTarget, now, timeConstant);
  }

  _value(value) { return clamp(value > 1 ? value / 100 : value, 0, 1); }
  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) {
      void this.init();
      this._setBusLevels();
      if (this.battleActive && this.musicEnabled) this._startMusic();
    } else {
      this.stopAll();
      this._setBusLevels(0.012);
    }
  }
  setEffectsVolume(volume) {
    this.effectsVolume = this._value(Number(volume) || 0);
    if (this.enabled && this.effectsVolume > 0) this._ensureContext();
    if (this.effectsVolume === 0) { this.stopCharge(); this.stopProjectileWind(); }
    this._setBusLevels();
  }
  setMusicVolume(volume) {
    this.musicVolume = this._value(Number(volume) || 0);
    if (this.enabled && this.musicVolume > 0) this._ensureContext();
    if (this.musicVolume === 0) this._stopMusic();
    else if (this.battleActive && this.enabled && this.musicEnabled) this._startMusic();
    this._setBusLevels();
  }

  setBattleActive(active) {
    const next = Boolean(active);
    if (this.battleActive === next) {
      if (next && this.enabled && this.musicEnabled && !this.musicHandle) {
        void this.init();
        this._startMusic();
      }
      return;
    }
    this.battleActive = next;
    if (!this.battleActive) {
      this._stopMusic();
      this.stopCharge();
      this.stopProjectileWind();
    } else if (this.enabled && this.musicEnabled) {
      void this.init();
      this._startMusic();
    }
    this._setBusLevels();
  }

  _noiseBuffer(kind) {
    if (!this.context) return null;
    const property = kind === 'brown' ? 'brownNoise' : 'whiteNoise';
    if (this[property]) return this[property];
    const length = Math.max(2048, Math.ceil(this.context.sampleRate * 0.35));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.025 * white) / 1.025;
      data[i] = kind === 'brown' ? brown * 3.5 : white;
    }
    this[property] = buffer;
    return buffer;
  }

  _panNode(position) {
    if (!this.context?.createStereoPanner) return null;
    const node = this.context.createStereoPanner();
    this._setPan(node, position);
    return node;
  }
  _setPan(node, position) {
    if (!node?.pan) return;
    const x = typeof position === 'number' ? position : position?.x;
    node.pan.setTargetAtTime(clamp(Number.isFinite(Number(x)) ? Number(x) * 2 - 1 : 0, -1, 1), this.context.currentTime, 0.025);
  }

  _track(source, nodes, category = 'effects', sources = [source]) {
    const record = {source, sources, nodes, category, stopped: false};
    this.activeSources.add(record);
    source.onended = () => {
      this.activeSources.delete(record);
      for (const node of nodes) { try { node.disconnect(); } catch {} }
      if (this.chargeHandle?.record === record) this.chargeHandle = null;
      if (this.projectileHandle?.record === record) this.projectileHandle = null;
    };
    return record;
  }

  _stopRecord(record, fade = 0.035) {
    if (!record || record.stopped) return;
    record.stopped = true;
    const now = this.context?.currentTime ?? 0;
    const gain = record.nodes.find(node => node?.gain && typeof node.gain.setTargetAtTime === 'function');
    try {
      if (gain) {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, Math.max(0.003, fade / 4));
      }
      for (const source of record.sources) source.stop(now + Math.max(0.025, fade));
    } catch { for (const source of record.sources) { try { source.stop(); } catch {} } }
  }

  _envelope(gain, now, duration, peak, {attack = 0.008, decay = 0.035, sustain = 0.62, release = 0.025} = {}) {
    const end = now + Math.max(attack + release + 0.01, duration);
    const peakValue = Math.max(0.0001, peak * (0.97 + Math.random() * 0.06));
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakValue, now + Math.max(0.004, attack));
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peakValue * sustain), now + Math.max(attack + 0.004, attack + decay));
    gain.gain.setValueAtTime(Math.max(0.0001, peakValue * sustain), Math.max(now + attack + decay, end - release));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    return end;
  }

  _tone({wave = 'sine', frequency = 440, endFrequency = frequency, duration = 0.12, peak = 0.025, delay = 0, position, category = 'effects', attack = 0.008, decay = 0.025, sustain = 0.48, release = 0.025, panNode, filter, filterFrequency = 1200} = {}) {
    if (!this.enabled || (category === 'effects' && this.effectsVolume <= 0) ||
      (category === 'music' && (!this.musicEnabled || !this.battleActive || this.musicVolume <= 0))) return null;
    const context = this._ensureContext();
    if (!context) return null;
    const now = context.currentTime + Math.max(0, delay);
    const oscillator = context.createOscillator();
    const toneFilter = filter ? context.createBiquadFilter() : null;
    const gain = context.createGain();
    oscillator.type = wave;
    const pitchVariation = 0.97 + Math.random() * 0.06;
    oscillator.frequency.setValueAtTime(Math.max(8, frequency * pitchVariation), now);
    if (endFrequency !== frequency) oscillator.frequency.exponentialRampToValueAtTime(Math.max(8, endFrequency * pitchVariation), now + Math.max(0.025, duration * 0.82));
    const panner = panNode ?? this._panNode(position);
    const destination = category === 'music' ? this.musicGain : this.effectsGain;
    if (toneFilter) { toneFilter.type = filter; toneFilter.frequency.value = filterFrequency; oscillator.connect(toneFilter); toneFilter.connect(gain); }
    else oscillator.connect(gain);
    if (panner) { gain.connect(panner); panner.connect(destination); }
    else gain.connect(destination);
    const end = this._envelope(gain, now, duration, peak, {attack, decay, sustain, release});
    const record = this._track(oscillator, [oscillator, ...(toneFilter ? [toneFilter] : []), gain, ...(panner ? [panner] : [])], category);
    oscillator.start(now);
    oscillator.stop(end + 0.01);
    return record;
  }

  _noise({kind = 'white', filter = 'lowpass', frequency = 1200, endFrequency, duration = 0.15, peak = 0.02, delay = 0, position, category = 'effects', attack = 0.008, decay = 0.025, sustain = 0.35, release = 0.035, q = 0.7} = {}) {
    if (!this.enabled || (category === 'effects' && this.effectsVolume <= 0) ||
      (category === 'music' && (!this.musicEnabled || !this.battleActive || this.musicVolume <= 0))) return null;
    const context = this._ensureContext();
    if (!context) return null;
    const now = context.currentTime + Math.max(0, delay);
    const source = context.createBufferSource();
    const filterNode = context.createBiquadFilter();
    const gain = context.createGain();
    const panner = this._panNode(position);
    source.buffer = this._noiseBuffer(kind);
    source.loop = duration > 0.31;
    filterNode.type = filter;
    filterNode.frequency.setValueAtTime(Math.max(60, frequency * (0.97 + Math.random() * 0.06)), now);
    if (endFrequency !== undefined) filterNode.frequency.exponentialRampToValueAtTime(Math.max(40, endFrequency), now + Math.max(0.05, duration * 0.92));
    filterNode.Q.value = q;
    source.connect(filterNode);
    filterNode.connect(gain);
    if (panner) { gain.connect(panner); panner.connect(category === 'music' ? this.musicGain : this.effectsGain); }
    else gain.connect(category === 'music' ? this.musicGain : this.effectsGain);
    const end = this._envelope(gain, now, duration, peak, {attack, decay, sustain, release});
    const record = this._track(source, [source, filterNode, gain, ...(panner ? [panner] : [])], category);
    source.start(now);
    source.stop(end + 0.01);
    return record;
  }

  _sequence(notes, {position, peak = 0.025, duration = 0.16, wave = 'sine', spacing = 0.075, category = 'effects'} = {}) {
    notes.forEach((frequency, index) => this._tone({wave, frequency, endFrequency: frequency * (index % 2 ? 0.992 : 0.985), duration,
      peak: peak * (index === 0 ? 1 : 0.84), delay: spacing * index, position, category, attack: 0.012, decay: 0.04, sustain: 0.54, release: 0.045}));
  }

  playAngleTick(angle = 45, position) {
    if (!this.enabled || this.effectsVolume <= 0) return;
    const context = this._ensureContext();
    if (!context || context.currentTime - this.angleTickAt < 0.045) return;
    this.angleTickAt = context.currentTime;
    const normalized = clamp(Number(angle), 0, 90) / 90;
    this._tone({wave: 'square', frequency: 1200 + normalized * 70, duration: 0.02, peak: 0.009, position,
      filter: 'bandpass', filterFrequency: 1200, attack: 0.002, decay: 0.004, sustain: 0.16, release: 0.008});
  }

  startCharge(position) {
    if (this.chargeHandle) return this.chargeHandle.stop;
    if (!this.enabled || this.effectsVolume <= 0) return () => {};
    const context = this._ensureContext();
    if (!context) return () => {};
    const oscillator = context.createOscillator();
    const saw = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const sawGain = context.createGain();
    const panner = this._panNode(position);
    oscillator.type = 'triangle';
    saw.type = 'sawtooth';
    oscillator.frequency.value = 160;
    saw.frequency.value = 80;
    sawGain.gain.value = 0.18;
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.005, context.currentTime + 0.06);
    oscillator.connect(filter); saw.connect(sawGain); sawGain.connect(filter); filter.connect(gain);
    if (panner) { gain.connect(panner); panner.connect(this.effectsGain); } else gain.connect(this.effectsGain);
    const record = this._track(oscillator, [oscillator, saw, filter, gain, sawGain, ...(panner ? [panner] : [])], 'effects', [oscillator, saw]);
    const handle = {record, oscillator, saw, filter, gain, panner, percent: 0, stop: () => this.stopCharge()};
    this.chargeHandle = handle;
    oscillator.start(); saw.start();
    return handle.stop;
  }

  updateCharge(percent = 0) {
    const handle = this.chargeHandle;
    if (!handle || handle.record.stopped) return;
    const value = clamp(percent, 0, 100);
    handle.percent = value;
    const now = this.context.currentTime;
    const frequency = 160 + value * 7.2;
    handle.oscillator.frequency.setTargetAtTime(frequency, now, 0.055);
    handle.saw.frequency.setTargetAtTime(frequency / 2, now, 0.055);
    handle.filter.frequency.setTargetAtTime(520 + value * 18, now, 0.07);
    handle.gain.gain.setTargetAtTime(0.004 + value * 0.00011, now, 0.06);
  }

  stopCharge() {
    const handle = this.chargeHandle;
    this.chargeHandle = null;
    if (handle) this._stopRecord(handle.record, 0.055);
  }

  playShoot(weapon = 'tijolo', isPowerShot = false, position) {
    const shape = keyFor(weapon);
    const profile = WEAPONS[shape];
    const multiplier = isPowerShot ? 1.22 : 1;
    const peak = isPowerShot ? 0.036 : 0.026;
    this._tone({wave: 'sine', frequency: 150, endFrequency: 32, duration: 0.25, peak: 0.018 * multiplier,
      position, attack: 0.008, decay: 0.045, sustain: 0.24, release: 0.07});
    this._noise({kind: 'white', filter: 'lowpass', frequency: 1500, endFrequency: 460, duration: 0.13,
      peak: 0.011, position, attack: 0.004, decay: 0.025, sustain: 0.22, release: 0.04});
    this._tone({wave: profile.wave, frequency: profile.pitch * 1.55, endFrequency: profile.pitch * 0.63, duration: isPowerShot ? 0.22 : 0.15,
      peak: peak * 0.76 * multiplier, position, attack: 0.006, decay: 0.035, sustain: 0.36, release: 0.04});
    this._tone({wave: 'sine', frequency: profile.pitch * 1.13, endFrequency: profile.pitch * 0.88, duration: 0.105,
      peak: peak * 0.42, delay: 0.025, position, attack: 0.008, decay: 0.025, sustain: 0.28, release: 0.025});
    if (keyFor(weapon) === 'trovao') this._noise({kind: 'white', filter: 'highpass', frequency: 2500, duration: 0.105, peak: 0.013, position, attack: 0.004, sustain: 0.18, q: 1.2});
    if (shape === 'cesto') {
      this._tone({wave: 'triangle', frequency: 930, endFrequency: 710, duration: 0.08, peak: 0.008, delay: 0.045, position, attack: 0.004, sustain: 0.18});
      this._tone({wave: 'triangle', frequency: 680, endFrequency: 510, duration: 0.075, peak: 0.007, delay: 0.09, position, attack: 0.004, sustain: 0.18});
    }
    if (shape === 'ventosa') this._tone({wave: 'sine', frequency: 260, endFrequency: 510, duration: 0.11, peak: 0.01, delay: 0.035, position, attack: 0.006, sustain: 0.22});
    if (shape === 'arcoiris') this._sequence([659.25, 880, 1174.66], {position, peak: 0.0055, duration: 0.12, spacing: 0.04});
    if (shape === 'kitmedico') this._sequence([523.25, 659.25], {position, peak: 0.0045, duration: 0.11, spacing: 0.06});
    if (shape === 'cometa') this._noise({kind: 'white', filter: 'bandpass', frequency: 980, duration: 0.13, peak: 0.008, position, attack: 0.015, decay: 0.035, sustain: 0.22, release: 0.04});
    if (shape === 'sino') this._tone({wave: 'sine', frequency: 1340, endFrequency: 1320, duration: 0.22, peak: 0.009, delay: 0.055, position, attack: 0.006, sustain: 0.2, release: 0.08});
    if (isPowerShot) this._sequence([392, 587, 784], {position, peak: 0.011, duration: 0.12, spacing: 0.045});
  }

  updateProjectileWind(speed = 0, height = 0, position) {
    const handle = this.projectileHandle;
    if (!handle || handle.record.stopped) return;
    const now = this.context.currentTime;
    if (handle.lastUpdate !== undefined && now - handle.lastUpdate < 0.045) return;
    handle.lastUpdate = now;
    const intensity = clamp(Math.abs(Number(speed) || 0) / 8, 0, 1);
    const altitude = clamp(Number(height) || 0, 0, 1);
    handle.filter.frequency.setTargetAtTime(520 + intensity * 1900 + altitude * 480, now, 0.09);
    handle.gain.gain.setTargetAtTime(0.003 + intensity * 0.006 + altitude * 0.002, now, 0.08);
    this._setPan(handle.panner, position);
  }

  startProjectileWind(weapon = 'tijolo', position) {
    this.stopProjectileWind();
    if (!this.enabled || this.effectsVolume <= 0) return () => {};
    const context = this._ensureContext();
    if (!context) return () => {};
    const profile = WEAPONS[keyFor(weapon)];
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const panner = this._panNode(position);
    source.buffer = this._noiseBuffer(keyFor(weapon) === 'tijolo' || keyFor(weapon) === 'ventosa' ? 'brown' : 'white');
    source.loop = true;
    filter.type = profile.filter;
    filter.frequency.value = profile.cutoff;
    filter.Q.value = keyFor(weapon) === 'trovao' ? 1.5 : 0.65;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0065, context.currentTime + 0.12);
    source.connect(filter); filter.connect(gain);
    if (panner) { gain.connect(panner); panner.connect(this.effectsGain); } else gain.connect(this.effectsGain);
    const record = this._track(source, [source, filter, gain, ...(panner ? [panner] : [])]);
    this.projectileHandle = {record, filter, gain, panner, lastUpdate: context.currentTime, stop: () => this.stopProjectileWind()};
    source.start();
    return this.projectileHandle.stop;
  }

  stopProjectileWind(immediate = false) {
    const handle = this.projectileHandle;
    this.projectileHandle = null;
    if (handle) this._stopRecord(handle.record, immediate ? 0.025 : 0.08);
  }

  playExplosion(radius = 1, weapon = 'tijolo', position) {
    const size = clamp(Number(radius) / 100 || radius, 0.25, 2.5);
    const shape = keyFor(weapon);
    const profile = WEAPONS[shape];
    if (shape === 'ventosa') {
      this._tone({wave: 'sine', frequency: 188, endFrequency: 292, duration: 0.095, peak: 0.012, position,
        attack: 0.004, decay: 0.016, sustain: 0.2, release: 0.025});
      this._noise({kind: 'brown', filter: 'lowpass', frequency: 620, duration: 0.105, peak: 0.007, position,
        attack: 0.008, decay: 0.025, sustain: 0.18, release: 0.035});
      this._duckMusic();
      return;
    }
    const peak = clamp(0.018 + size * 0.013, 0.019, 0.044);
    const thunder = shape === 'trovao';
    const rumbleDuration = 0.35 + Math.sqrt(size) * 0.25;
    this._noise({kind: 'brown', filter: 'lowpass', frequency: 900, endFrequency: 80, duration: rumbleDuration,
      peak: thunder ? peak * 1.08 : peak, position, attack: 0.009, decay: 0.09, sustain: 0.32, release: 0.12});
    this._noise({kind: 'white', filter: profile.filter, frequency: profile.cutoff * 1.3, duration: thunder ? 0.26 : 0.12 + size * 0.08, peak: peak * (thunder ? 0.72 : 0.35), delay: 0.018, position, attack: 0.006, decay: 0.04, sustain: 0.2, release: 0.055});
    this._tone({wave: 'triangle', frequency: 60, endFrequency: 18, duration: 0.6, peak: peak * (thunder ? 0.9 : 0.7), position, attack: 0.008, decay: 0.06, sustain: 0.24, release: 0.1});
    if (shape === 'arcoiris') this._sequence([784, 1046.5, 1318.5], {position, peak: 0.006, duration: 0.16, spacing: 0.055});
    if (shape === 'cesto') this._noise({kind: 'white', filter: 'bandpass', frequency: 1650, duration: 0.13, peak: 0.008, delay: 0.08, position, attack: 0.006, decay: 0.03, sustain: 0.2, release: 0.04});
    if (shape === 'bell') this._tone({wave: 'sine', frequency: 980, endFrequency: 940, duration: 0.28, peak: 0.012, delay: 0.06, position, attack: 0.008, sustain: 0.22, release: 0.09});
    this._duckMusic();
  }

  playSurfaceImpact(surface, position) {
    const profiles = {
      grass: ['bandpass', 1680, 'white', 0.012], sand: ['lowpass', 920, 'brown', 0.016],
      granite: ['lowpass', 580, 'brown', 0.018], wood: ['bandpass', 1240, 'brown', 0.013],
      shell: ['bandpass', 2680, 'white', 0.011], crystal: ['highpass', 3280, 'white', 0.009],
      sandstone: ['bandpass', 1080, 'brown', 0.014], slate: ['lowpass', 760, 'brown', 0.014],
      roots: ['bandpass', 1960, 'white', 0.012],
    };
    const [filter, frequency, kind, peak] = profiles[surface] || profiles.grass;
    this._noise({kind, filter, frequency, duration: 0.12, peak, position, attack: 0.007, decay: 0.035, sustain: 0.22, release: 0.04});
    if (surface === 'granite' || surface === 'wood' || surface === 'crystal' || surface === 'slate') {
      const tone = surface === 'crystal' ? 1397 : surface === 'wood' ? 290 : surface === 'slate' ? 470 : 205;
      this._tone({wave: surface === 'wood' ? 'triangle' : 'sine', frequency: tone, endFrequency: tone * 0.78,
        duration: surface === 'crystal' ? 0.2 : 0.11, peak: surface === 'crystal' ? 0.007 : 0.009,
        position, attack: 0.006, decay: 0.025, sustain: 0.24, release: 0.035});
    }
  }

  playAmbience(map, position) {
    const cues = {
      colinas: [1320, 1760], dunas: [420, 610], ilhas: [880, 1174.66],
      conves: [247, 330], praia: [520, 780], caverna: [392, 587],
      canyon: [293.66, 440], lagoa: [987.77, 1318.5], ponte: [659.25, 440],
    };
    const notes = cues[map];
    if (!notes) return;
    const tonal = ['colinas', 'ilhas', 'caverna', 'lagoa'].includes(map);
    const filter = map === 'praia' || map === 'dunas' ? 'lowpass' : 'bandpass';
    this._noise({kind: map === 'praia' || map === 'dunas' ? 'brown' : 'white', filter,
      frequency: map === 'ponte' ? 1850 : map === 'caverna' ? 720 : 1120,
      duration: 0.2, peak: 0.0035, position, attack: 0.025, decay: 0.055, sustain: 0.28, release: 0.06});
    if (tonal) this._sequence(notes, {position, peak: 0.0028, duration: 0.22, spacing: 0.12, wave: 'sine'});
    else this._tone({wave: map === 'conves' ? 'triangle' : 'sine', frequency: notes[0], endFrequency: notes[1],
      duration: 0.22, peak: 0.0025, position, attack: 0.04, decay: 0.06, sustain: 0.24, release: 0.06});
  }

  _duckMusic() {
    if (!this.context || !this.enabled || this.effectsVolume <= 0 || !this.musicEnabled || !this.battleActive) return;
    const now = this.context.currentTime;
    const target = this.enabled ? this.musicVolume * 0.18 : 0;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(target, now, 0.035);
    this.musicGain.gain.setTargetAtTime(this.enabled ? this.musicVolume * 0.72 : 0, now + 0.18, 0.42);
  }

  playBuff(comboIndex = 0, position) {
    const count = clamp(Number(comboIndex) + 3, 3, 6);
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51].slice(0, count);
    this._sequence(notes, {position, peak: 0.018, duration: 0.2, spacing: 0.055});
  }
  playMovement(position) {
    this._tone({wave: 'triangle', frequency: 132, endFrequency: 98, duration: 0.055, peak: 0.009, position,
      attack: 0.004, decay: 0.012, sustain: 0.18, release: 0.015});
  }
  playImpulse(position) {
    this._noise({kind: 'white', filter: 'bandpass', frequency: 680, duration: 0.13, peak: 0.009, position,
      attack: 0.018, decay: 0.04, sustain: 0.24, release: 0.04});
    this._tone({wave: 'triangle', frequency: 125, endFrequency: 218, duration: 0.17, peak: 0.016, delay: 0.055, position,
      attack: 0.006, decay: 0.035, sustain: 0.22, release: 0.04});
    this._tone({wave: 'sine', frequency: 620, endFrequency: 880, duration: 0.18, peak: 0.008, delay: 0.1, position,
      attack: 0.012, decay: 0.04, sustain: 0.22, release: 0.05});
  }
  playRepair(position) {
    this._sequence([392, 523.25, 659.25, 783.99], {position, peak: 0.021, duration: 0.23, spacing: 0.07});
    this._tone({wave: 'sine', frequency: 1046, endFrequency: 1318, duration: 0.28, peak: 0.012, delay: 0.19, position, attack: 0.025, sustain: 0.42});
  }
  playPowReady(position) { this._sequence([392, 587.33, 783.99, 1046.5], {position, peak: 0.024, duration: 0.27, spacing: 0.085}); }
  playTurnAlert(position) {
    this._tone({wave: 'triangle', frequency: 520, endFrequency: 660, duration: 0.15, peak: 0.019, position, attack: 0.01, sustain: 0.4});
    this._tone({wave: 'sine', frequency: 784, endFrequency: 740, duration: 0.2, peak: 0.014, delay: 0.095, position, attack: 0.012, sustain: 0.36});
  }
  playHitDamage(damage = 10, position) {
    const heavy = Number(damage) >= 25;
    this._tone({wave: heavy ? 'triangle' : 'sine', frequency: heavy ? 285 : 410, endFrequency: heavy ? 112 : 235, duration: heavy ? 0.22 : 0.14,
      peak: heavy ? 0.032 : 0.021, position, attack: 0.006, decay: 0.035, sustain: 0.25, release: 0.045});
  }
  playNearMiss(position) {
    this._noise({kind: 'white', filter: 'bandpass', frequency: 1700, duration: 0.16, peak: 0.014, position, attack: 0.012, decay: 0.04, sustain: 0.22, release: 0.05, q: 0.8});
    this._tone({wave: 'sine', frequency: 520, endFrequency: 350, duration: 0.17, peak: 0.011, position, attack: 0.02, sustain: 0.3});
  }
  playCraterFall(position) {
    this._noise({kind: 'brown', filter: 'lowpass', frequency: 480, duration: 0.36, peak: 0.02, position, attack: 0.025, decay: 0.08, sustain: 0.28, release: 0.1});
    this._tone({wave: 'triangle', frequency: 210, endFrequency: 82, duration: 0.25, peak: 0.016, delay: 0.035, position, attack: 0.012, sustain: 0.23});
  }
  playChest(position) { this._sequence([523.25, 659.25, 880, 1174.66], {position, peak: 0.022, duration: 0.24, spacing: 0.065}); }
  playVictory(position) { this._sequence([523.25, 659.25, 783.99, 1046.5, 1318.5], {position, peak: 0.028, duration: 0.34, spacing: 0.105}); }
  playDefeat(position) {
    this._sequence([493.88, 392, 329.63, 261.63], {position, peak: 0.023, duration: 0.34, spacing: 0.14, wave: 'triangle'});
    this._tone({wave: 'sine', frequency: 196, endFrequency: 174, duration: 0.42, peak: 0.013, delay: 0.43, position, attack: 0.04, sustain: 0.35, release: 0.1});
  }
  playUIClick(position) {
    this._tone({wave: 'sine', frequency: 680, endFrequency: 560, duration: 0.055, peak: 0.012, position, attack: 0.004, decay: 0.01, sustain: 0.2, release: 0.012});
  }
  playGameOver(position) {
    this._sequence([440, 349.23, 392], {position, peak: 0.012, duration: 0.18, spacing: 0.095, wave: 'triangle'});
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    if (!this.musicEnabled) this._stopMusic();
    else if (this.battleActive && this.enabled) { void this.init(); this._startMusic(); }
    this._setBusLevels();
    return this.musicEnabled;
  }

  _startMusic() {
    if (this.musicHandle || !this.battleActive || !this.enabled || !this.musicEnabled || this.musicVolume <= 0 || !this.context) return;
    this.musicHandle = {stopped: false};
    const handle = this.musicHandle;
    this.musicStep = 0;
    const bpm = 115;
    const beatMs = 60000 / bpm;
    const melody = [261.63, 329.63, 392, 493.88, 392, 329.63, 293.66, 349.23, 440, 523.25, 440, 349.23,
      246.94, 293.66, 369.99, 440, 369.99, 293.66, 220, 261.63, 329.63, 392, 329.63, 261.63];
    const tick = () => {
      if (handle.stopped || this.musicHandle !== handle || !this.battleActive || !this.enabled || !this.musicEnabled) return;
      const step = this.musicStep++ % melody.length;
      const note = melody[step];
      this._tone({wave: 'sine', frequency: note, endFrequency: note * 0.998, duration: beatMs / 1000 * 0.82, peak: 0.018, category: 'music',
        attack: 0.045, decay: 0.12, sustain: 0.62, release: 0.08});
      if (step % 3 === 0) this._tone({wave: 'triangle', frequency: note / 2, endFrequency: note / 2 * 0.999, duration: beatMs / 1000 * 1.4, peak: 0.006, category: 'music',
        attack: 0.075, decay: 0.2, sustain: 0.48, release: 0.12});
      if (step % 3 === 0) {
        this._tone({wave: 'sine', frequency: note * 1.25, duration: beatMs / 1000 * 0.9, peak: 0.004, category: 'music', attack: 0.055, decay: 0.16, sustain: 0.5, release: 0.08});
        this._tone({wave: 'sine', frequency: note * 1.5, duration: beatMs / 1000 * 0.9, peak: 0.0035, category: 'music', attack: 0.06, decay: 0.16, sustain: 0.48, release: 0.08});
      }
      if (step % 6 === 0) this._noise({kind: 'brown', filter: 'lowpass', frequency: 115, duration: 0.22, peak: 0.002, category: 'music',
        attack: 0.025, decay: 0.08, sustain: 0.25, release: 0.06});
      if (step % 2 === 1) this._noise({kind: 'white', filter: 'highpass', frequency: 2500, duration: 0.07, peak: 0.0012, category: 'music',
        attack: 0.003, decay: 0.02, sustain: 0.12, release: 0.025});
      this.musicTimer = setTimeout(tick, beatMs);
    };
    this._setBusLevels();
    tick();
  }

  _stopMusic() {
    const handle = this.musicHandle;
    this.musicHandle = null;
    if (handle) handle.stopped = true;
    if (this.musicTimer !== null) clearTimeout(this.musicTimer);
    this.musicTimer = null;
    for (const record of [...this.activeSources]) if (record.category === 'music') this._stopRecord(record, 0.12);
    this._setBusLevels(0.1);
  }

  stopAll() {
    this._stopMusic();
    this.stopCharge();
    this.stopProjectileWind();
    for (const record of [...this.activeSources]) this._stopRecord(record, 0.035);
  }

  dispose() {
    if (this.disposed) return;
    this.stopAll();
    this.disposed = true;
    const context = this.context;
    this.context = null;
    this.effectsGain = this.musicGain = this.compressor = this.masterGain = null;
    this.whiteNoise = this.brownNoise = null;
    if (context) { context.onstatechange = null; void context.close().catch(() => {}); }
  }
}
