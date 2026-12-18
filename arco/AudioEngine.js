import {playCombatSound} from './combat-sound.mjs';
import {prepareBattleMusic} from './battle-music.mjs';
import {playActionSound} from './action-sound.mjs';

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));

const WEAPONS = {
  tijolo: {pitch: 146.83, filter: 'lowpass', cutoff: 720, material: 'sand'},
  cesto: {pitch: 587.33, filter: 'bandpass', cutoff: 1480, material: 'wood'},
  ventosa: {pitch: 246.94, filter: 'lowpass', cutoff: 590, material: 'rubber'},
  arcoiris: {pitch: 659.25, filter: 'bandpass', cutoff: 2100, material: 'crystal'},
  trovao: {pitch: 392, filter: 'highpass', cutoff: 2450, material: 'stone'},
  kitmedico: {pitch: 523.25, filter: 'lowpass', cutoff: 1180, material: 'cloth'},
  cometa: {pitch: 493.88, filter: 'bandpass', cutoff: 1120, material: 'paper'},
  sino: {pitch: 784, filter: 'bandpass', cutoff: 1750, material: 'metal'},
};

const THUNDER_POW_PHASES = {
  windup: 'playThunderPowWindup',
  launch: 'playThunderPowLaunch',
  impact: 'playThunderPowImpact',
};

const MAP_AMBIENCE = {
  colinas: {kind: 'brown', filter: 'lowpass', cutoff: 430, q: .45, rhythm: 'birds'},
  dunas: {kind: 'brown', filter: 'lowpass', cutoff: 310, q: .6, rhythm: 'wind'},
  ilhas: {kind: 'white', filter: 'lowpass', cutoff: 780, q: .35, rhythm: 'wind'},
  conves: {kind: 'brown', filter: 'bandpass', cutoff: 390, q: .8, rhythm: 'wood'},
  praia: {kind: 'brown', filter: 'lowpass', cutoff: 520, q: .35, rhythm: 'waves'},
  caverna: {kind: 'brown', filter: 'lowpass', cutoff: 260, q: 1.1, rhythm: 'drops'},
  canyon: {kind: 'white', filter: 'bandpass', cutoff: 620, q: .45, rhythm: 'wind'},
  lagoa: {kind: 'brown', filter: 'lowpass', cutoff: 470, q: .4, rhythm: 'water'},
  ponte: {kind: 'brown', filter: 'bandpass', cutoff: 350, q: .8, rhythm: 'rope'},
};

const VOICES = {
  brisa: {pitch: 520, formants: [740, 1450, 2700], q: [4, 6, 7], breath: 2100},
  duna: {pitch: 235, formants: [430, 980, 1850], q: [3, 4, 5], breath: 850},
  casca: {pitch: 310, formants: [510, 920, 1500], q: [6, 7, 8], breath: 1050},
  salto: {pitch: 650, formants: [950, 1750, 3100], q: [4, 5, 6], breath: 2600},
  lumo: {pitch: 425, formants: [600, 1250, 2300], q: [5, 6, 6], breath: 1700},
  nevoa: {pitch: 370, formants: [530, 1150, 2450], q: [3, 5, 7], breath: 2300},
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

const combatMusicFocus = {
  ground: [.83, .27],
  hit: [.63, .4],
  shield: [.69, .32],
  repair: [.73, .44],
};

/** Lightweight, procedural sound engine for Arco. No downloaded audio assets. */
export class AudioEngine {
  constructor({effectsVolume = 0.8, musicVolume = 0.45, ambienceVolume = 0.24, enabled = true, musicEnabled = true, suspended = false} = {}) {
    this.effectsVolume = clamp(effectsVolume, 0, 1);
    this.musicVolume = clamp(musicVolume, 0, 1);
    this.ambienceVolume = clamp(ambienceVolume, 0, 1);
    this.enabled = Boolean(enabled);
    this.musicEnabled = Boolean(musicEnabled);
    this.battleActive = false;
    this.menuActive = true;
    this.battleMap = 'colinas';
    this.context = null;
    this.effectsGain = null;
    this.musicGain = null;
    this.ambienceGain = null;
    this.compressor = null;
    this.saturator = null;
    this.masterGain = null;
    this.reverb = null;
    this.reverbGain = null;
    this.whiteNoise = null;
    this.brownNoise = null;
    this.activeSources = new Set();
    this.chargeHandle = null;
    this.projectileHandle = null;
    this.musicHandle = null;
    this.musicTimer = null;
    this.ambienceTimer = null;
    this.ambientRecord = null;

    this.musicDuck = 1;
    this.duckUntil = 0;
    this.tension = 0;
    this.previewTimer = null;
    this.voiceAt = new Map();
    this.angleTickAt = -Infinity;
    this.disposed = false;
    this.suspended = suspended;
  }

  /** Create the graph on demand and ask the browser to unlock it. Safe to call repeatedly. */
  init() {
    if (this.disposed || this.suspended) return Promise.resolve(false);
    try {
      const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioContextClass) return Promise.resolve(false);
      if (!this.context) {
        const context = new AudioContextClass();
        const effectsGain = context.createGain();
        const musicGain = context.createGain();
        const ambienceGain = context.createGain();
        const compressor = context.createDynamicsCompressor();
        let saturator = null;
        const masterGain = context.createGain();
        compressor.threshold.value = -17;
        compressor.knee.value = 12;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.16;
        effectsGain.connect(compressor);
        musicGain.connect(compressor);
        ambienceGain.connect(compressor);
        let reverb = null, reverbGain = null;
        try {
          if (context.createConvolver) {
            reverb = context.createConvolver();
            reverbGain = context.createGain();
            const length = Math.ceil(context.sampleRate * 0.28);
            const impulse = context.createBuffer(2, length, context.sampleRate);
            for (let channel = 0; channel < 2; channel++) {
              const samples = impulse.getChannelData(channel);
              for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.6) * 0.32;
            }
            reverb.buffer = impulse;
            reverbGain.gain.value = 0.048;
            reverb.connect(reverbGain);
            reverbGain.connect(compressor);
          }
        } catch { reverb = null; reverbGain = null; }
        try { saturator = context.createWaveShaper ? context.createWaveShaper() : null; } catch { saturator = null; }
        if (saturator) {
          try {
            const curve = new Float32Array(1024);
            const scale = Math.tanh(1.05);
            for (let i = 0; i < curve.length; i++) {
              const x = i / (curve.length - 1) * 2 - 1;
              curve[i] = Math.tanh(1.05 * x) / scale;
            }
            saturator.curve = curve;
            saturator.oversample = '2x';
            compressor.connect(saturator); saturator.connect(masterGain);
          } catch { saturator = null; }
        }
        if (!saturator) compressor.connect(masterGain);
        masterGain.connect(context.destination);
        masterGain.gain.value = 0.84;
        this.context = context;
        this.effectsGain = effectsGain;
        this.musicGain = musicGain;
        this.ambienceGain = ambienceGain;
        this.compressor = compressor;
        this.saturator = saturator;
        this.masterGain = masterGain;
        this.reverb = reverb;
        this.reverbGain = reverbGain;
        this._setBusLevels(0.005);
        this.context.onstatechange = () => {
          if (this.context?.state === 'running') this._resumeLoops();
        };
      }
      const resume = this.context.state === 'suspended' ? this.context.resume() : Promise.resolve();
      return Promise.resolve(resume).then(() => {
        if (this.disposed || this.suspended) return false;
        this._resumeLoops();
        return true;
      }).catch(() => false);
    } catch {
      return Promise.resolve(false);
    }
  }

  _ensureContext() {
    if (this.disposed || this.suspended) return null;
    if (!this.context) void this.init();
    else if (this.context?.state === 'suspended') void this.context.resume().catch(() => {});
    return this.context;
  }

  _setBusLevels(timeConstant = 0.04) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const audible = this.enabled && !this.suspended;
    const effectsTarget = audible ? this.effectsVolume : 0;
    const activeMusic = this.battleActive || this.menuActive;
    const focus = Math.min(this.musicDuck, this.chargeHandle ? .76 : 1);
    const musicTarget = audible && this.musicEnabled && activeMusic
      ? this.musicVolume * (this.battleActive ? .79 + this.tension * .08 : .38) * focus : 0;
    this.effectsGain.gain.setTargetAtTime(effectsTarget, now, timeConstant);
    this.musicGain.gain.setTargetAtTime(musicTarget, now, timeConstant);
    this.ambienceGain.gain.setTargetAtTime(audible && this.battleActive
      ? this.ambienceVolume * .23 * (.5 + .5 * focus) : 0, now, timeConstant);
  }

  _value(value) { return clamp(value > 1 ? value / 100 : value, 0, 1); }
  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) {
      void this.init();
      this._setBusLevels();
      this._resumeLoops();
    } else {
      this.stopAll();
      this._setBusLevels(0.012);
    }
  }
  setSuspended(suspended) {
    if (this.suspended === suspended) return;
    this.suspended = suspended;
    if (suspended) this.stopAll();
    else if (this.enabled) void this.init();
    this._setBusLevels();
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
    else if ((this.battleActive || this.menuActive) && this.enabled && this.musicEnabled) this._startMusic();
    this._setBusLevels();
  }

  setAmbienceVolume(volume) {
    this.ambienceVolume = this._value(Number(volume) || 0);
    if (this.enabled && this.ambienceVolume > 0) this._ensureContext();
    if (this.battleActive && this.ambienceVolume > 0) this._startMapAmbience();
    else if (!this.ambienceVolume) this._stopMapAmbience();
    this._setBusLevels();
  }

  setBattleActive(active, map = this.battleMap) {
    this._cancelThemePreview();
    const next = Boolean(active);
    const nextMap = Object.hasOwn(MAP_AMBIENCE, map) ? map : 'colinas';
    const mapChanged = next && nextMap !== this.battleMap;
    this.battleMap = nextMap;
    if (this.battleActive === next && !mapChanged) {
      if (next && this.enabled && this.musicEnabled && !this.musicHandle) {
        void this.init();
        this._startMusic();
      }
      if (next && this.enabled && this.ambienceVolume > 0 && !this.ambientRecord) this._startMapAmbience();
      return;
    }
    this.battleActive = next;
    this.menuActive = false;
    if (!this.battleActive) {
      this._stopMusic();
      this._stopMapAmbience();
      this.stopCharge({released: true});
      this.stopProjectileWind();
    } else {
      this._stopMusic();
      this._stopMapAmbience();
      if (this.enabled) {
        void this.init();
        if (this.musicEnabled) this._startMusic();
        this._startMapAmbience();
      }
    }
    this._setBusLevels();
  }

  setMenuActive(active) {
    this._cancelThemePreview();
    this.menuActive = Boolean(active);
    if (this.menuActive) { this.battleActive = false; this._stopMapAmbience(); }
    if (this.enabled && this.musicEnabled && this.menuActive) {
      void this.init();
      this._startMusic();
    } else if (!this.menuActive && !this.battleActive) this._stopMusic();
    this._setBusLevels();
  }

  _resumeLoops() {
    if (this.suspended) return;
    if (this.enabled && this.musicEnabled && (this.battleActive || this.menuActive)) this._startMusic();
    if (this.enabled && this.battleActive && this.ambienceVolume > 0) this._startMapAmbience();
  }

  setTension(value = 0) {
    const tension = clamp(Number(value), 0, 1);
    if (this.tension === tension) return;
    this.tension = tension;
    this._setBusLevels(.25);
  }

  _cancelThemePreview(resume = true) {
    if (this.previewTimer === null || this.previewTimer === undefined) return;
    clearTimeout(this.previewTimer); this.previewTimer = null;
    if (!this.previewRestore) return;
    const restore = this.previewRestore; this.previewRestore = null;
    this._stopMusic();
    this.battleActive = restore.battleActive; this.menuActive = restore.menuActive; this.battleMap = restore.battleMap;
    this._setBusLevels();
    if (resume) this._resumeLoops();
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

  _connectOutput(node, category = 'effects', position) {
    const destination = category === 'music' ? this.musicGain
      : category === 'ambience' ? this.ambienceGain : this.effectsGain;
    const distance = category === 'effects' ? position?.distance : 0;
    const lowpass = distance > .22 && this.context?.createBiquadFilter();
    if (lowpass) {
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 6600 * .14 ** clamp((distance - .22) / .78, 0, 1);
      node.connect(lowpass);
    }
    const output = lowpass || node;
    output.connect(destination);
    if (category !== 'ambience' && this.reverb) {
      try { output.connect(this.reverb); } catch {}
    }
    return lowpass ? [lowpass] : [];
  }

  _track(source, nodes, category = 'effects', sources = [source], tail = 0) {
    const record = {source, sources, nodes, category, stopped: false, tail, cleanupTimer: null};
    this.activeSources.add(record);
    source.onended = () => {
      const cleanup = () => {
        this.activeSources.delete(record);
        for (const node of nodes) { try { node.disconnect(); } catch {} }
        if (this.chargeHandle?.record === record) this.chargeHandle = null;
        if (this.projectileHandle?.record === record) this.projectileHandle = null;
        if (this.ambientRecord === record) this.ambientRecord = null;
      };
      if (tail > 0 && !record.stopped) record.cleanupTimer = setTimeout(cleanup, tail * 1000);
      else cleanup();
    };
    return record;
  }

  _stopRecord(record, fade = 0.035) {
    if (!record || record.stopped) return;
    record.stopped = true;
    if (record.cleanupTimer !== null) clearTimeout(record.cleanupTimer);
    record.cleanupTimer = null;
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

  _tone({frequency = 440, endFrequency = frequency, duration = 0.12, peak = 0.025, delay = 0, position, category = 'effects', attack = 0.008, decay = 0.025, sustain = 0.48, release = 0.025, panNode, filter, filterFrequency = 1200} = {}) {
    if (!this.enabled || (category === 'effects' && this.effectsVolume <= 0) ||
      (category === 'ambience' && (!this.battleActive || this.ambienceVolume <= 0)) ||
      (category === 'music' && (!this.musicEnabled || !(this.battleActive || this.menuActive) || this.musicVolume <= 0))) return null;
    const context = this._ensureContext();
    if (!context) return null;
    const now = context.currentTime + Math.max(0, delay);
    const oscillator = context.createOscillator();
    const toneFilter = filter ? context.createBiquadFilter() : null;
    const gain = context.createGain();
    oscillator.type = 'sine';
    const pitchVariation = 0.97 + Math.random() * 0.06;
    oscillator.frequency.setValueAtTime(Math.max(8, frequency * pitchVariation), now);
    if (endFrequency !== frequency) oscillator.frequency.exponentialRampToValueAtTime(Math.max(8, endFrequency * pitchVariation), now + Math.max(0.025, duration * 0.82));
    const panner = panNode ?? this._panNode(position);
    if (toneFilter) { toneFilter.type = filter; toneFilter.frequency.value = filterFrequency; oscillator.connect(toneFilter); toneFilter.connect(gain); }
    else oscillator.connect(gain);
    if (panner) gain.connect(panner);
    const acousticNodes = this._connectOutput(panner || gain, category, position);
    const end = this._envelope(gain, now, duration, peak, {attack, decay, sustain, release});
    const record = this._track(oscillator, [oscillator, ...(toneFilter ? [toneFilter] : []), gain, ...(panner ? [panner] : []), ...acousticNodes], category);
    oscillator.start(now);
    oscillator.stop(end + 0.01);
    return record;
  }

  _noise({kind = 'white', filter = 'lowpass', frequency = 1200, endFrequency, duration = 0.15, peak = 0.02, delay = 0, position, category = 'effects', attack = 0.008, decay = 0.025, sustain = 0.35, release = 0.035, q = 0.7} = {}) {
    if (!this.enabled || (category === 'effects' && this.effectsVolume <= 0) ||
      (category === 'ambience' && (!this.battleActive || this.ambienceVolume <= 0)) ||
      (category === 'music' && (!this.musicEnabled || !(this.battleActive || this.menuActive) || this.musicVolume <= 0))) return null;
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
    if (panner) gain.connect(panner);
    const acousticNodes = this._connectOutput(panner || gain, category, position);
    const end = this._envelope(gain, now, duration, peak, {attack, decay, sustain, release});
    const record = this._track(source, [source, filterNode, gain, ...(panner ? [panner] : []), ...acousticNodes], category);
    source.start(now);
    source.stop(end + 0.01);
    return record;
  }

  _fmBell({frequency = 660, duration = 0.28, peak = 0.009, ratio = 2.76, index = 1.8, delay = 0, position, category = 'effects'} = {}) {
    if (!this.enabled || category === 'effects' && !this.effectsVolume ||
      category === 'music' && (!this.musicEnabled || !this.musicVolume || !(this.menuActive || this.battleActive)) ||
      category === 'ambience' && (!this.ambienceVolume || !this.battleActive)) return null;
    const context = this._ensureContext();
    if (!context) return null;
    const now = context.currentTime + Math.max(0, delay);
    const carrier = context.createOscillator();
    const modulator = context.createOscillator();
    const depth = context.createGain();
    const tone = context.createGain();
    const filter = context.createBiquadFilter();
    const panner = this._panNode(position);
    carrier.type = modulator.type = 'sine';
    carrier.frequency.setValueAtTime(frequency, now);
    modulator.frequency.setValueAtTime(frequency * ratio, now);
    depth.gain.setValueAtTime(frequency * index, now);
    modulator.connect(depth);
    depth.connect(carrier.frequency);
    filter.type = 'lowpass';
    filter.frequency.value = Math.max(900, frequency * 5.5);
    carrier.connect(filter);
    filter.connect(tone);
    if (panner) tone.connect(panner);
    const acousticNodes = this._connectOutput(panner || tone, category, position);
    const end = this._envelope(tone, now, duration, peak, {attack: .004, decay: duration * .25, sustain: .12, release: duration * .42});
    depth.gain.setTargetAtTime(frequency * .08, now + duration * .28, Math.max(.02, duration * .18));
    const record = this._track(carrier, [carrier, modulator, depth, filter, tone, ...(panner ? [panner] : []), ...acousticNodes], category, [carrier, modulator]);
    carrier.start(now); modulator.start(now);
    carrier.stop(end + .01); modulator.stop(end + .01);
    return record;
  }

  /** A one-sample noise impulse excites a damped feedback delay (Karplus–Strong pluck). */
  _pluck({frequency = 330, duration = .42, peak = .009, position, category = 'effects', delay = 0, damping = 0.76} = {}) {
    if (!this.enabled || category === 'effects' && !this.effectsVolume ||
      category === 'music' && (!this.musicEnabled || !this.musicVolume || !(this.menuActive || this.battleActive)) ||
      category === 'ambience' && (!this.ambienceVolume || !this.battleActive)) return null;
    const context = this._ensureContext();
    if (!context?.createDelay) {
      this._noise({kind: 'white', filter: 'bandpass', frequency, duration: .12, peak: peak * .55, position, category});
      this._fmBell({frequency, duration: .2, peak: peak * .45, position, category});
      return null;
    }
    const now = context.currentTime + Math.max(0, delay);
    const impulse = context.createBuffer(1, 1, context.sampleRate);
    impulse.getChannelData(0)[0] = .9;
    const source = context.createBufferSource(); source.buffer = impulse;
    const resonator = context.createDelay(.08); resonator.delayTime.value = 1 / clamp(frequency, 70, 1600);
    const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = Math.min(5600, frequency * 3.8);
    const feedback = context.createGain(); feedback.gain.value = clamp(damping, .35, .86);
    const output = context.createGain();
    const panner = this._panNode(position);
    source.connect(resonator); resonator.connect(filter);
    filter.connect(feedback); feedback.connect(resonator);
    filter.connect(output);
    output.gain.setValueAtTime(Math.max(.0001, peak), now);
    output.gain.setTargetAtTime(.0001, now + .025, Math.max(.035, duration / 5));
    feedback.gain.setTargetAtTime(.0001, now + .04, Math.max(.03, duration / 5));
    if (panner) output.connect(panner);
    const acousticNodes = this._connectOutput(panner || output, category, position);
    const record = this._track(source, [source, resonator, filter, feedback, output, ...(panner ? [panner] : []), ...acousticNodes], category, [source], duration + .08);
    source.start(now);
    return record;
  }

  playAngleTick(angle = 45, position) {
    if (!this.enabled || this.effectsVolume <= 0) return;
    const context = this._ensureContext();
    if (!context || context.currentTime - this.angleTickAt < 0.045) return;
    this.angleTickAt = context.currentTime;
    const normalized = clamp(Number(angle), 0, 90) / 90;
    this._noise({kind: 'white', filter: 'bandpass', frequency: 1750 + normalized * 500, duration: .035, peak: .0025,
      position, attack: .002, decay: .006, sustain: .08, release: .012, q: 1.2});
    this._fmBell({frequency: 720 + normalized * 260, duration: .065, peak: .0028, ratio: 3.1, index: .6, position});
  }

  startCharge(position, weapon = 'tijolo') {
    if (this.chargeHandle) return this.chargeHandle.stop;
    if (!this.enabled || this.effectsVolume <= 0) return () => {};
    const context = this._ensureContext();
    if (!context) return () => {};
    const source = context.createBufferSource();
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const panner = this._panNode(position);
    source.buffer = this._noiseBuffer('brown');
    source.loop = true;
    oscillator.type = 'sine';
    const weaponId = keyFor(weapon);
    const profile = WEAPONS[weaponId];
    oscillator.frequency.value = Math.min(200, profile.pitch * .56);
    filter.type = 'lowpass';
    filter.frequency.value = profile.cutoff * .42;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(.006, context.currentTime + .09);
    source.connect(filter); oscillator.connect(filter); filter.connect(gain);
    if (panner) { gain.connect(panner); this._connectOutput(panner); } else this._connectOutput(gain);
    const record = this._track(source, [source, oscillator, filter, gain, ...(panner ? [panner] : [])], 'effects', [source, oscillator]);
    const handle = {record, source, oscillator, filter, gain, panner, percent: 0, position, profile, weapon: weaponId, stop: () => this.stopCharge()};
    this.chargeHandle = handle;
    this._setBusLevels(.045);
    source.start(); oscillator.start();
    playCombatSound(this, {weapon: weaponId, phase: 'charge-start', position});
    return handle.stop;
  }

  updateCharge(percent = 0) {
    const handle = this.chargeHandle;
    if (!handle || handle.record.stopped) return;
    const value = clamp(percent, 0, 100);
    handle.percent = value;
    const now = this.context.currentTime;
    handle.oscillator.frequency.setTargetAtTime(Math.min(200, handle.profile.pitch * .56) + value * (1.4 + handle.profile.cutoff / 1700), now, 0.065);
    handle.filter.frequency.setTargetAtTime(handle.profile.cutoff * (.42 + value * .011), now, 0.075);
    handle.gain.gain.setTargetAtTime(.006 + value * .00017, now, .07);
  }

  stopCharge({released = false} = {}) {
    const handle = this.chargeHandle;
    this.chargeHandle = null;
    if (handle) {
      this._stopRecord(handle.record, .055);
      this._setBusLevels(.14);
    }
    if (!released && handle?.percent > 4) {
      if (playCombatSound(this, {weapon: handle.weapon, phase: 'charge-cancel', position: handle.position})) return;
      this._noise({kind: 'brown', filter: 'bandpass', frequency: 260 + handle.percent * 7, endFrequency: 180, duration: .12,
        peak: .006, position: handle.panner ? undefined : null, attack: .012, decay: .04, sustain: .2, release: .045, q: .5});
    }
  }

  playShoot(weapon = 'tijolo', isPowerShot = false, position) {
    playCombatSound(this, {weapon: keyFor(weapon), phase: 'launch', powered: isPowerShot, position});
  }

  playWeaponPow(weapon, phase, position) {
    if (!Object.hasOwn(THUNDER_POW_PHASES, phase)) return;
    const id = keyFor(weapon);
    if (id === 'trovao') return this[THUNDER_POW_PHASES[phase]](position);
    playCombatSound(this, {weapon: id, phase: 'pow-' + phase, position});
  }

  playThunderPowWindup(position) { playCombatSound(this, {weapon: 'trovao', phase: 'pow-windup', position}); }
  playThunderPowLaunch(position) { playCombatSound(this, {weapon: 'trovao', phase: 'pow-launch', position}); }
  playThunderPowImpact(position) { playCombatSound(this, {weapon: 'trovao', phase: 'pow-impact', position}); }

  updateProjectileWind(speed = 0, height = 0, position) {
    const handle = this.projectileHandle;
    if (!handle || handle.record.stopped) return;
    const now = this.context.currentTime;
    if (handle.lastUpdate !== undefined && now - handle.lastUpdate < 0.045) return;
    handle.lastUpdate = now;
    const intensity = clamp(Math.abs(Number(speed) || 0) / 8, 0, 1);
    const altitude = clamp(Number(height) || 0, 0, 1);
    handle.filter.frequency.setTargetAtTime(handle.cutoff * (.62 + intensity * .69 + altitude * .33), now, 0.09);
    handle.gain.gain.setTargetAtTime(0.006 + intensity * 0.012 + altitude * 0.003, now, 0.08);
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
    this.projectileHandle = {record, filter, gain, panner, cutoff: profile.cutoff, lastUpdate: context.currentTime, stop: () => this.stopProjectileWind()};
    source.start();
    return this.projectileHandle.stop;
  }

  stopProjectileWind(immediate = false) {
    const handle = this.projectileHandle;
    this.projectileHandle = null;
    if (handle) this._stopRecord(handle.record, immediate ? 0.025 : 0.08);
  }

  playExplosion(radius = 1, weapon = 'tijolo', position) {
    playCombatSound(this, {weapon: keyFor(weapon), phase: 'impact', radius, position});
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
      this._tone({frequency: tone, endFrequency: tone * 0.78,
        duration: surface === 'crystal' ? 0.2 : 0.11, peak: surface === 'crystal' ? 0.007 : 0.009,
        position, attack: 0.006, decay: 0.025, sustain: 0.24, release: 0.035});
    }
    if (surface === 'wood' || surface === 'roots') this._pluck({frequency: surface === 'wood' ? 210 : 160, duration: .22, peak: .008, position, damping: .52});
    if (surface === 'crystal' || surface === 'shell') this._fmBell({frequency: surface === 'crystal' ? 1174 : 880, duration: .25, peak: .006, ratio: 2.93, index: .9, position});
  }

  playAmbience(map, position) {
    const profile = MAP_AMBIENCE[map];
    if (!profile || !this.battleActive || !this.ambienceVolume) return;
    if (profile.rhythm === 'birds') {
      this._fmBell({frequency: 1680 + Math.random() * 420, duration: .18, peak: .0025, ratio: 1.5, index: .28, position, category: 'ambience'});
      this._fmBell({frequency: 1280 + Math.random() * 300, duration: .15, peak: .0018, ratio: 1.8, index: .22, delay: .13, position, category: 'ambience'});
    } else if (map === 'ilhas') {
      this._fmBell({frequency: 1245, duration: .42, peak: .0027, ratio: 2.1, index: .4, position, category: 'ambience'});
      this._fmBell({frequency: 1661, duration: .31, peak: .0018, ratio: 2, index: .4, delay: .11, position, category: 'ambience'});
    } else if (profile.rhythm === 'drops' || profile.rhythm === 'water') {
      this._fmBell({frequency: profile.rhythm === 'drops' ? 920 : 740, duration: .32, peak: .003, ratio: 2.74, index: .8, position, category: 'ambience'});
    } else if (profile.rhythm === 'wood' || profile.rhythm === 'rope') {
      this._pluck({frequency: profile.rhythm === 'rope' ? 132 : 186, duration: .32, peak: .0028, position, category: 'ambience', damping: .52});
    } else {
      this._noise({kind: profile.kind, filter: profile.filter, frequency: profile.cutoff * 1.7, endFrequency: profile.cutoff,
        duration: .52, peak: .0034, position, category: 'ambience', attack: .08, decay: .16, sustain: .14, release: .15, q: profile.q});
    }
  }

  _startMapAmbience() {
    if (this.ambientRecord || !this.battleActive || !this.enabled || this.ambienceVolume <= 0) return;
    const context = this._ensureContext();
    if (!context) return;
    const profile = MAP_AMBIENCE[this.battleMap] || MAP_AMBIENCE.colinas;
    const source = context.createBufferSource(); source.buffer = this._noiseBuffer(profile.kind); source.loop = true;
    const filter = context.createBiquadFilter(); filter.type = profile.filter;
    filter.frequency.value = profile.cutoff; filter.Q.value = profile.q;
    const gain = context.createGain(); gain.gain.setValueAtTime(.0001, context.currentTime);
    gain.gain.setTargetAtTime(.012, context.currentTime + .08, .5);
    const lfo = context.createOscillator(); const depth = context.createGain();
    lfo.type = 'sine'; lfo.frequency.value = profile.rhythm === 'waves' ? .12 : .07;
    depth.gain.value = profile.cutoff * .23;
    lfo.connect(depth); depth.connect(filter.frequency);
    source.connect(filter); filter.connect(gain); this._connectOutput(gain, 'ambience');
    const record = this._track(source, [source, filter, gain, lfo, depth], 'ambience', [source, lfo]);
    this.ambientRecord = record;
    source.start(); lfo.start();
    const cue = () => {
      if (this.suspended || !this.battleActive || this.ambientRecord !== record) return;
      if (this.context?.state === 'running') this.playAmbience(this.battleMap);
      this.ambienceTimer = setTimeout(cue, 7500 + Math.random() * 6000);
    };
    this.ambienceTimer = setTimeout(cue, 4500 + Math.random() * 3500);
  }

  _stopMapAmbience() {
    if (this.ambienceTimer !== null) clearTimeout(this.ambienceTimer);
    this.ambienceTimer = null;
    const record = this.ambientRecord;
    this.ambientRecord = null;
    if (record) this._stopRecord(record, .12);
  }

  _duckMusic(level = .2, release = .48) {
    if (!this.context || !this.enabled || this.effectsVolume <= 0 || !this.musicEnabled || !(this.battleActive || this.menuActive)) return;
    const now = performance.now();
    this.musicDuck = Math.min(this.musicDuck, clamp(level, .04, 1));
    this.duckUntil = Math.max(this.duckUntil, now + Math.max(130, release * 720));
    this._setBusLevels(.012);
    clearTimeout(this.duckTimer);
    this.duckTimer = setTimeout(() => {
      this.duckTimer = null;
      this.duckUntil = 0;
      this.musicDuck = 1;
      this._setBusLevels(.22);
    }, this.duckUntil - now);
  }

  focusCombatAudio(kind) {
    const settings = combatMusicFocus[kind];
    if (settings && this.battleActive) this._duckMusic(...settings);
  }

  playImpactTail(position) {
    if (!this.battleActive || this.battleMap !== 'caverna') return;
    this._noise({filter: 'bandpass', frequency: 1420, endFrequency: 680, duration: .19,
      peak: .005, delay: .09, position, attack: .012, decay: .041, sustain: .16, q: 1.7});
    this._fmBell({frequency: 720, duration: .19, peak: .0026, ratio: 2.08, index: .6, delay: .13, position});
  }

  playBuff(comboIndex = 0, position) {
    const pitch = 680 + clamp(Number(comboIndex), 0, 3) * 65;
    this._noise({kind: 'white', filter: 'bandpass', frequency: 2100, endFrequency: 1100, duration: .18, peak: .0045, position,
      attack: .035, decay: .04, sustain: .12, release: .045, q: .6});
    this._fmBell({frequency: pitch, duration: .28, peak: .01, ratio: 2.4, index: .9, delay: .045, position});
  }
  playMovement(position) {
    this._noise({kind: 'brown', filter: 'lowpass', frequency: 360, endFrequency: 150, duration: .07, peak: .006, position,
      attack: .002, decay: .014, sustain: .12, release: .02});
    this._pluck({frequency: 132, duration: .14, peak: .006, delay: .006, position, damping: .45});
  }
  playImpulse(position) {
    this._noise({kind: 'white', filter: 'bandpass', frequency: 850, endFrequency: 2400, duration: .2, peak: .009, position,
      attack: .025, decay: .04, sustain: .18, release: .05, q: .6});
    this._pluck({frequency: 160, duration: .22, peak: .014, delay: .035, position, damping: .52});
    this._fmBell({frequency: 880, duration: .24, peak: .006, ratio: 2.2, index: .8, delay: .06, position});
  }
  playPower(power = 'brisa', position) {
    playActionSound(this, 'power', {power, position});
  }
  playDoubleShot(position) { this.playPower('duplo', position); }
  playRepair(position) { this.playPower('reparo', position); }
  playPowReady(position) { this.playPower('pow', position); this._duckMusic(.7, .43); }
  playTurnAlert(position) { this.playPower('turno', position); this._duckMusic(.72, .38); }
  playAction(cue, detail) { playActionSound(this, cue, detail); }

  playHitDamage(damage = 10, position) {
    const heavy = Number(damage) >= 25;
    this._noise({kind: 'white', filter: 'bandpass', frequency: heavy ? 1240 : 2090, endFrequency: 540, duration: heavy ? .15 : .095,
      peak: heavy ? .018 : .011, position, attack: .002, decay: .025, sustain: .15, release: .06, q: 1.05});
    this._tone({frequency: heavy ? 175 : 300, endFrequency: heavy ? 64 : 140, duration: heavy ? .24 : .15,
      peak: heavy ? .027 : .016, position, attack: .004, decay: .035, sustain: .18, release: .07});
    if (heavy) this._duckMusic(.54, .4);
  }
  playNearMiss(position) {
    this._noise({kind: 'white', filter: 'bandpass', frequency: 2100, endFrequency: 850, duration: .21, peak: .01, position,
      attack: .012, decay: .045, sustain: .15, release: .065, q: .7});
    this._fmBell({frequency: 520, duration: .17, peak: .005, ratio: 1.8, index: .6, delay: .06, position});
  }
  playCraterFall(position) {
    this._noise({kind: 'brown', filter: 'lowpass', frequency: 640, endFrequency: 115, duration: .42, peak: .018, position,
      attack: .025, decay: .08, sustain: .24, release: .13});
    this._pluck({frequency: 104, duration: .32, peak: .012, delay: .035, position, damping: .4});
  }
  playChest(position) {
    this._noise({kind: 'white', filter: 'lowpass', frequency: 1800, endFrequency: 3200, duration: .4, peak: .006, position,
      attack: .08, decay: .08, sustain: .14, release: .12});
    this._fmBell({frequency: 784, duration: .54, peak: .014, ratio: 3.2, index: 1.7, delay: .08, position});
  }
  playVictory(position) {
    this.playPower('vitoria', position);
    this._duckMusic(.32, .9);
  }
  playDefeat(position) { this.playPower('derrota', position); }
  playUIClick(position) { this.playAction('ui-click', {position}); }
  playGameOver(position) { this.playPower('empate', position); }

  playVoice(character = 'brisa', cue = 'hit', position) {
    const profile = VOICES[character] || VOICES.brisa;
    const now = this.context?.currentTime ?? 0;
    if (now - (this.voiceAt.get(character) ?? -Infinity) < .34) return;
    this.voiceAt.set(character, now);
    const contour = cue === 'victory' ? [1, 1.28, 1.55] : cue === 'defeat' ? [1, .84, .68]
      : cue === 'miss' ? [1, 1.22, 1.06] : cue === 'heavy' ? [1.12, .78, .62] : [1, .9, .76];
    const duration = cue === 'victory' ? .27 : .18;
    contour.forEach((multiplier, index) => {
      const base = profile.pitch * multiplier;
      const partials = [1, 2.04, 3.02];
      profile.formants.forEach((formant, band) => {
        const frequency = base * partials[band];
        this._tone({frequency, endFrequency: frequency * (cue === 'victory' ? 1.04 : .94), duration,
          peak: [.0045, .0028, .0015][band], delay: index * .075, position, filter: 'bandpass', filterFrequency: formant,
          attack: .012, decay: .04, sustain: .16, release: .045});
      });
    });
    this._noise({kind: 'brown', filter: 'bandpass', frequency: profile.breath, duration: .12, peak: .0022, position,
      attack: .015, decay: .035, sustain: .12, release: .035, q: .7});
  }

  previewTheme(map = 'colinas', duration = 5000) {
    if (this.suspended || !this.enabled) return;
    const next = Object.hasOwn(MAP_AMBIENCE, map) ? map : 'colinas';
    const restore = this.previewRestore || {battleActive: this.battleActive, menuActive: this.menuActive, battleMap: this.battleMap};
    this.previewRestore = restore;
    clearTimeout(this.previewTimer);
    this._stopMusic();
    this.battleActive = true; this.menuActive = false; this.battleMap = next;
    this._setBusLevels(); this._startMusic();
    this.previewTimer = setTimeout(() => this._cancelThemePreview(), Math.max(1200, duration));
  }

  _startMusic() {
    if (this.suspended || this.musicHandle || !(this.battleActive || this.menuActive) || !this.enabled ||
      !this.musicEnabled || this.musicVolume <= 0 || !this.context) return;
    const context = this.context;
    const handle = {stopped: false};
    this.musicHandle = handle;
    const menu = this.menuActive;
    this.musicTheme = menu ? 'colinas' : this.battleMap;
    const map = this.musicTheme;
    this._setBusLevels();
    void Promise.resolve().then(() => {
      if (handle.stopped || this.musicHandle !== handle) return null;
      return prepareBattleMusic(context, map, menu);
    }).then(buffer => {
      if (this.suspended || !buffer || handle.stopped || this.musicHandle !== handle || this.context !== context) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(this.musicGain);
      this._track(source, [source], 'music');
      source.start();
    }).catch(() => {
      if (this.musicHandle === handle) this.musicHandle = null;
    });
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
    this._cancelThemePreview(false);
    this._stopMusic();
    this._stopMapAmbience();
    this.stopCharge({released: true});
    this.stopProjectileWind();
    clearTimeout(this.duckTimer);
    this.duckTimer = null;
    this.musicDuck = 1;
    this.duckUntil = 0;
    this._setBusLevels(.12);
    for (const record of [...this.activeSources]) this._stopRecord(record, 0.035);
  }

  dispose() {
    if (this.disposed) return;
    this.stopAll();
    clearTimeout(this.previewTimer);
    this.previewTimer = null;
    this.previewRestore = null;
    this.disposed = true;
    const context = this.context;
    this.context = null;
    this.effectsGain = this.musicGain = this.ambienceGain = this.compressor = this.saturator = this.masterGain = null;
    this.reverb = this.reverbGain = null;
    this.whiteNoise = this.brownNoise = null;
    if (context) { context.onstatechange = null; void context.close().catch(() => {}); }
  }
}
