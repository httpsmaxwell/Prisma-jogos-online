const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
const TAU = Math.PI * 2;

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

const MAP_THEMES = {
  colinas: {title: 'Colinas da Brisa', instrument: 'marimba', root: 261.63, bpm: 115, pattern: [0, null, 2, 4, null, 5, 4, null, 2, null, 1, 0, null, 2, 4, null]},
  dunas: {title: 'Dunas da Duna', instrument: 'flute', root: 293.66, bpm: 108, pattern: [0, null, 3, null, 2, null, 5, null, 4, null, 2, null, 0, null, null, null]},
  ilhas: {title: 'Ilhas do Céu', instrument: 'musicbox', root: 220, bpm: 112, pattern: [0, null, 4, 7, null, 5, 4, null, 2, null, 5, 7, null, 4, 2, null]},
  conves: {title: 'Convés do Salto', instrument: 'reed', root: 196, bpm: 110, pattern: [0, null, null, 3, 5, null, 3, null, 0, null, 2, 3, null, null, 5, null]},
  praia: {title: 'Praia da Casca', instrument: 'guitar', root: 220, bpm: 116, pattern: [0, null, 2, null, 4, null, 5, null, 7, null, 5, 4, null, 2, 0, null]},
  caverna: {title: 'Caverna de Cristal', instrument: 'piano', root: 164.81, bpm: 106, pattern: [0, null, null, 4, null, 2, null, 6, null, 5, null, 2, null, 0, null, null]},
  canyon: {title: 'Cânion dos Ventos', instrument: 'flute', root: 146.83, bpm: 112, pattern: [0, null, 1, null, null, 4, null, 3, null, null, 2, null, 0, null, null, null]},
  lagoa: {title: 'Lagoa das Lanternas', instrument: 'musicbox', root: 246.94, bpm: 114, pattern: [0, null, 3, null, 5, null, 7, null, 5, null, 3, null, 2, null, 0, null]},
  ponte: {title: 'Ponte Suspensa', instrument: 'guitar', root: 196, bpm: 109, pattern: [0, null, 2, null, 4, 3, null, 2, null, 5, null, 4, null, 2, 0, null]},
};

const MAP_GROOVES = {
  colinas: {bpm: 128, chords: [0, 5, 7, 0], accents: [2, 6], drum: 1800},
  dunas: {bpm: 120, chords: [0, 2, 5, 7], accents: [3, 6], drum: 1100},
  ilhas: {bpm: 132, chords: [0, 9, 5, 7], accents: [2, 5, 7], drum: 3400},
  conves: {bpm: 126, chords: [0, 7, 5, 7], accents: [2, 4, 7], drum: 850},
  praia: {bpm: 124, chords: [0, 4, 5, 7], accents: [3, 7], drum: 2800},
  caverna: {bpm: 118, chords: [0, 5, 9, 7], accents: [2, 7], drum: 2500},
  canyon: {bpm: 130, chords: [0, 5, 0, 7], accents: [1, 4, 6], drum: 1400},
  lagoa: {bpm: 122, chords: [0, 9, 2, 7], accents: [3, 5], drum: 4200},
  ponte: {bpm: 128, chords: [0, 5, 4, 7], accents: [2, 4, 6], drum: 650},
};

const WEAPON_ACCENTS = {
  tijolo: {notes: [132, 91], ratio: 1.5, tail: .12},
  cesto: {notes: [465, 685, 930], ratio: 1.75, tail: .11},
  ventosa: {notes: [310, 205], ratio: 1.22, tail: .19},
  arcoiris: {notes: [659, 880, 1318], ratio: 2.5, tail: .21},
  trovao: {notes: [465, 171], ratio: 3.18, tail: .16},
  kitmedico: {notes: [523, 659, 784], ratio: 1.99, tail: .23},
  cometa: {notes: [740, 988], ratio: 2.17, tail: .15},
  sino: {notes: [784, 1175], ratio: 2.76, tail: .34},
};

const POW_VOICES = {
  tijolo: {
    windup: [
      ['_noise', {kind: 'brown', frequency: 260, endFrequency: 880, duration: .28, peak: .018, attack: .08}],
      ['_tone', {frequency: 59, endFrequency: 105, duration: .27, peak: .022, attack: .06}],
    ],
    launch: [
      ['_tone', {frequency: 118, endFrequency: 41, duration: .23, peak: .045, attack: .003}],
      ['_noise', {kind: 'brown', frequency: 880, endFrequency: 200, duration: .15, peak: .027, attack: .003}],
    ],
    impact: [
      ['_tone', {frequency: 85, endFrequency: 32, duration: .41, peak: .049, release: .13}],
      ['_noise', {kind: 'brown', frequency: 1140, endFrequency: 110, duration: .37, peak: .034, attack: .002}],
      ['_noise', {kind: 'brown', filter: 'bandpass', frequency: 520, duration: .14, peak: .014, delay: .14}],
    ],
  },
  cesto: {
    windup: [
      ['_pluck', {frequency: 330, duration: .12, peak: .015, damping: .52}],
      ['_pluck', {frequency: 495, duration: .14, peak: .018, damping: .55, delay: .13}],
    ],
    launch: [
      ['_tone', {frequency: 190, endFrequency: 510, duration: .19, peak: .032, attack: .004}],
      ['_pluck', {frequency: 720, duration: .17, peak: .028, damping: .47, delay: .04}],
    ],
    impact: [
      ['_noise', {kind: 'brown', filter: 'bandpass', frequency: 750, endFrequency: 340, duration: .13, peak: .035, q: 1.3}],
      ['_tone', {frequency: 345, endFrequency: 152, duration: .14, peak: .034, attack: .005}],
      ['_pluck', {frequency: 560, duration: .19, peak: .023, damping: .44, delay: .095}],
      ['_pluck', {frequency: 410, duration: .15, peak: .017, damping: .48, delay: .17}],
    ],
  },
  ventosa: {
    windup: [
      ['_noise', {filter: 'bandpass', frequency: 260, endFrequency: 740, duration: .29, peak: .023, attack: .085, q: 2.2}],
      ['_tone', {frequency: 360, endFrequency: 175, duration: .23, peak: .018, attack: .06}],
    ],
    launch: [
      ['_tone', {frequency: 260, endFrequency: 670, duration: .11, peak: .027, attack: .002}],
      ['_tone', {frequency: 520, endFrequency: 262, duration: .14, peak: .022, delay: .065}],
      ['_noise', {kind: 'brown', filter: 'bandpass', frequency: 430, endFrequency: 1010, duration: .14, peak: .018, q: 1.5}],
    ],
    impact: [
      ['_tone', {frequency: 510, endFrequency: 125, duration: .11, peak: .039, attack: .002}],
      ['_noise', {kind: 'brown', filter: 'bandpass', frequency: 670, endFrequency: 295, duration: .24, peak: .024, q: 2}],
      ['_tone', {frequency: 145, endFrequency: 242, duration: .15, peak: .019, delay: .14}],
    ],
  },
  arcoiris: {
    windup: [
      ['_fmBell', {frequency: 440, duration: .17, peak: .014, ratio: 3.16, index: 1}],
      ['_fmBell', {frequency: 660, duration: .19, peak: .015, ratio: 3.16, index: 1, delay: .11}],
    ],
    launch: [
      ['_fmBell', {frequency: 880, duration: .39, peak: .023, ratio: 3.16, index: 2.1}],
      ['_fmBell', {frequency: 1318, duration: .36, peak: .014, ratio: 2.64, index: 1.7, delay: .075}],
      ['_noise', {filter: 'bandpass', frequency: 2630, duration: .23, peak: .013, attack: .022}],
    ],
    impact: [
      ['_fmBell', {frequency: 330, duration: .46, peak: .025, ratio: 2.96, index: 2.15}],
      ['_fmBell', {frequency: 990, duration: .41, peak: .016, ratio: 2.67, delay: .035}],
      ['_fmBell', {frequency: 1480, duration: .34, peak: .013, ratio: 2.14, delay: .12}],
      ['_noise', {filter: 'highpass', frequency: 1800, duration: .16, peak: .018, attack: .002}],
    ],
  },
  kitmedico: {
    windup: [
      ['_tone', {frequency: 440, duration: .12, peak: .016, attack: .023}],
      ['_tone', {frequency: 587, duration: .14, peak: .019, delay: .105, attack: .023}],
    ],
    launch: [
      ['_fmBell', {frequency: 524, duration: .21, peak: .017, ratio: 1.5, index: .54}],
      ['_fmBell', {frequency: 784, duration: .28, peak: .019, ratio: 2, index: .55, delay: .09}],
    ],
    impact: [
      ['_tone', {frequency: 262, duration: .29, peak: .024, attack: .014}],
      ['_fmBell', {frequency: 698, duration: .32, peak: .018, ratio: 1.68, index: .66, delay: .055}],
      ['_fmBell', {frequency: 1047, duration: .39, peak: .018, ratio: 1.5, index: .55, delay: .13}],
    ],
  },
  cometa: {
    windup: [
      ['_noise', {filter: 'bandpass', frequency: 800, endFrequency: 1420, duration: .29, peak: .025, attack: .075, q: .8}],
      ['_pluck', {frequency: 410, duration: .17, peak: .012, delay: .1, damping: .42}],
    ],
    launch: [
      ['_noise', {filter: 'bandpass', frequency: 2340, endFrequency: 540, duration: .31, peak: .029, q: .55}],
      ['_tone', {frequency: 350, endFrequency: 1150, duration: .23, peak: .019, attack: .015}],
    ],
    impact: [
      ['_noise', {filter: 'bandpass', frequency: 1470, endFrequency: 790, duration: .13, peak: .036, attack: .002, q: .9}],
      ['_noise', {filter: 'highpass', frequency: 2400, endFrequency: 620, duration: .24, peak: .017, delay: .071}],
      ['_pluck', {frequency: 214, duration: .25, peak: .015, delay: .028, damping: .48}],
    ],
  },
  sino: {
    windup: [
      ['_fmBell', {frequency: 440, duration: .22, peak: .018, ratio: 3.82, index: 1.6}],
      ['_fmBell', {frequency: 585, duration: .2, peak: .013, ratio: 3.82, index: 1.7, delay: .12}],
    ],
    launch: [
      ['_fmBell', {frequency: 396, duration: .53, peak: .025, ratio: 3.82, index: 2.65}],
      ['_fmBell', {frequency: 960, duration: .39, peak: .015, ratio: 2.42, index: 2.4, delay: .038}],
    ],
    impact: [
      ['_fmBell', {frequency: 222, duration: .69, peak: .039, ratio: 3.82, index: 2.9}],
      ['_fmBell', {frequency: 560, duration: .61, peak: .023, ratio: 2.36, index: 2.15, delay: .08}],
      ['_tone', {frequency: 111, endFrequency: 101, duration: .44, peak: .02, attack: .013}],
    ],
  },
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

/** Lightweight, procedural sound engine for Arco. No downloaded audio assets. */
export class AudioEngine {
  constructor({effectsVolume = 0.8, musicVolume = 0.45, ambienceVolume = 0.24, enabled = true, musicEnabled = true} = {}) {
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
    this.musicStep = 0;
    this.musicDuck = 1;
    this.tension = 0;
    this.previewTimer = null;
    this.voiceAt = new Map();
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
        const ambienceGain = context.createGain();
        const compressor = context.createDynamicsCompressor();
        let saturator = null;
        const masterGain = context.createGain();
        compressor.threshold.value = -14;
        compressor.knee.value = 6;
        compressor.ratio.value = 10;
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
            reverbGain.gain.value = 0.075;
            reverb.connect(reverbGain);
            reverbGain.connect(compressor);
          }
        } catch { reverb = null; reverbGain = null; }
        try { saturator = context.createWaveShaper ? context.createWaveShaper() : null; } catch { saturator = null; }
        if (saturator) {
          try {
            const curve = new Float32Array(1024);
            const scale = Math.tanh(1.25);
            for (let i = 0; i < curve.length; i++) {
              const x = i / (curve.length - 1) * 2 - 1;
              curve[i] = Math.tanh(1.25 * x) / scale;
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
        this._resumeLoops();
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
    const activeMusic = this.battleActive || this.menuActive;
    const musicTarget = this.enabled && this.musicEnabled && activeMusic
      ? this.musicVolume * (this.battleActive ? .82 : .42) * this.musicDuck : 0;
    this.effectsGain.gain.setTargetAtTime(effectsTarget, now, timeConstant);
    this.musicGain.gain.setTargetAtTime(musicTarget, now, timeConstant);
    this.ambienceGain.gain.setTargetAtTime(this.enabled && this.battleActive ? this.ambienceVolume * 0.27 : 0, now, timeConstant);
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
    const nextMap = MAP_THEMES[map] ? map : 'colinas';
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
      this.stopCharge();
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
    if (this.enabled && this.musicEnabled && (this.battleActive || this.menuActive)) this._startMusic();
    if (this.enabled && this.battleActive && this.ambienceVolume > 0) this._startMapAmbience();
  }

  setTension(value = 0) { this.tension = clamp(Number(value), 0, 1); }

  _cancelThemePreview() {
    if (this.previewTimer === null || this.previewTimer === undefined) return;
    clearTimeout(this.previewTimer); this.previewTimer = null;
    if (!this.previewRestore) return;
    const restore = this.previewRestore; this.previewRestore = null;
    this._stopMusic();
    this.battleActive = restore.battleActive; this.menuActive = restore.menuActive; this.battleMap = restore.battleMap;
    this._setBusLevels(); this._resumeLoops();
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

  _connectOutput(node, category = 'effects') {
    const destination = category === 'music' ? this.musicGain
      : category === 'ambience' ? this.ambienceGain : this.effectsGain;
    node.connect(destination);
    if (category !== 'ambience' && this.reverb) {
      try { node.connect(this.reverb); } catch {}
    }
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
    if (panner) { gain.connect(panner); this._connectOutput(panner, category); }
    else this._connectOutput(gain, category);
    const end = this._envelope(gain, now, duration, peak, {attack, decay, sustain, release});
    const record = this._track(oscillator, [oscillator, ...(toneFilter ? [toneFilter] : []), gain, ...(panner ? [panner] : [])], category);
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
    if (panner) { gain.connect(panner); this._connectOutput(panner, category); }
    else this._connectOutput(gain, category);
    const end = this._envelope(gain, now, duration, peak, {attack, decay, sustain, release});
    const record = this._track(source, [source, filterNode, gain, ...(panner ? [panner] : [])], category);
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
    if (panner) { tone.connect(panner); this._connectOutput(panner, category); }
    else this._connectOutput(tone, category);
    const end = this._envelope(tone, now, duration, peak, {attack: .004, decay: duration * .25, sustain: .12, release: duration * .42});
    depth.gain.setTargetAtTime(frequency * .08, now + duration * .28, Math.max(.02, duration * .18));
    const record = this._track(carrier, [carrier, modulator, depth, filter, tone, ...(panner ? [panner] : [])], category, [carrier, modulator]);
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
    const end = now + duration;
    output.gain.setValueAtTime(Math.max(.0001, peak), now);
    output.gain.setTargetAtTime(.0001, now + .025, Math.max(.035, duration / 5));
    feedback.gain.setTargetAtTime(.0001, now + .04, Math.max(.03, duration / 5));
    if (panner) { output.connect(panner); this._connectOutput(panner, category); }
    else this._connectOutput(output, category);
    const record = this._track(source, [source, resonator, filter, feedback, output, ...(panner ? [panner] : [])], category, [source], duration + .08);
    source.start(now);
    return record;
  }

  _flute({frequency = 440, duration = .38, peak = .006, position, category = 'music', delay = 0, breath = 900} = {}) {
    this._noise({kind: 'brown', filter: 'bandpass', frequency: breath, duration: Math.min(.48, duration), peak: peak * .22,
      position, category, attack: .045, decay: .12, sustain: .18, release: .11, q: .45, delay});
    return this._tone({frequency, endFrequency: frequency * .998, duration, peak, position, category, delay,
      filter: 'lowpass', filterFrequency: Math.min(4800, frequency * 5), attack: .07, decay: .13, sustain: .58, release: .12});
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

  startCharge(position) {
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
    oscillator.frequency.value = 125;
    filter.type = 'lowpass';
    filter.frequency.value = 360;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(.0038, context.currentTime + .09);
    source.connect(filter); oscillator.connect(filter); filter.connect(gain);
    if (panner) { gain.connect(panner); this._connectOutput(panner); } else this._connectOutput(gain);
    const record = this._track(source, [source, oscillator, filter, gain, ...(panner ? [panner] : [])], 'effects', [source, oscillator]);
    const handle = {record, source, oscillator, filter, gain, panner, percent: 0, stop: () => this.stopCharge()};
    this.chargeHandle = handle;
    source.start(); oscillator.start();
    return handle.stop;
  }

  updateCharge(percent = 0) {
    const handle = this.chargeHandle;
    if (!handle || handle.record.stopped) return;
    const value = clamp(percent, 0, 100);
    handle.percent = value;
    const now = this.context.currentTime;
    handle.oscillator.frequency.setTargetAtTime(115 + value * 2.6, now, 0.065);
    handle.filter.frequency.setTargetAtTime(320 + value * 20, now, 0.075);
    handle.gain.gain.setTargetAtTime(0.0025 + value * 0.000065, now, 0.07);
  }

  stopCharge({released = false} = {}) {
    const handle = this.chargeHandle;
    this.chargeHandle = null;
    if (handle) this._stopRecord(handle.record, 0.055);
    if (!released && handle?.percent > 4) {
      this._noise({kind: 'brown', filter: 'bandpass', frequency: 260 + handle.percent * 7, endFrequency: 180, duration: .12,
        peak: .006, position: handle.panner ? undefined : null, attack: .012, decay: .04, sustain: .2, release: .045, q: .5});
    }
  }

  playShoot(weapon = 'tijolo', isPowerShot = false, position) {
    const shape = keyFor(weapon);
    const profile = WEAPONS[shape];
    const boost = isPowerShot ? 1.22 : 1;
    const accent = WEAPON_ACCENTS[shape];
    this._fmBell({frequency: accent.notes[0], duration: accent.tail, peak: .0055 * boost,
      ratio: accent.ratio, index: .95, position});
    this._noise({kind: shape === 'tijolo' || shape === 'trovao' ? 'brown' : 'white',
      filter: profile.filter, frequency: profile.cutoff, endFrequency: profile.cutoff * .35, duration: .18,
      peak: (shape === 'trovao' ? .021 : .012) * boost, position, attack: .003, decay: .035, sustain: .16, release: .065, q: .85});
    switch (shape) {
      case 'tijolo':
        this._tone({frequency: 92, endFrequency: 38, duration: .22, peak: .026 * boost, position, attack: .002, decay: .035, sustain: .12, release: .08});
        this._noise({kind: 'brown', filter: 'lowpass', frequency: 260, endFrequency: 75, duration: .3, peak: .011, position, attack: .005, decay: .06, sustain: .2, release: .09});
        break;
      case 'cesto':
        this._pluck({frequency: 245, duration: .24, peak: .014, position, damping: .52});
        this._fmBell({frequency: 520, duration: .13, peak: .006, ratio: 1.7, index: .35, delay: .035, position});
        this._noise({kind: 'brown', filter: 'bandpass', frequency: 1050, duration: .1, peak: .008, delay: .025, position, attack: .003, sustain: .12, q: 1.2});
        break;
      case 'ventosa':
        this._noise({kind: 'brown', filter: 'bandpass', frequency: 390, endFrequency: 760, duration: .17, peak: .013, position, attack: .018, decay: .035, sustain: .22, release: .04, q: 1.7});
        this._tone({frequency: 180, endFrequency: 430, duration: .14, peak: .012, delay: .045, position, attack: .012, decay: .03, sustain: .16, release: .04});
        break;
      case 'arcoiris':
        this._noise({kind: 'white', filter: 'bandpass', frequency: 2550, endFrequency: 1200, duration: .32, peak: .008, position, attack: .055, decay: .06, sustain: .18, release: .09, q: .45});
        this._fmBell({frequency: 740, duration: .28, peak: .008, ratio: 3.2, index: 1.1, delay: .04, position});
        this._fmBell({frequency: 1046.5, duration: .36, peak: .006, ratio: 2.65, index: .8, delay: .15, position});
        break;
      case 'trovao':
        this._noise({kind: 'white', filter: 'highpass', frequency: 2850, endFrequency: 900, duration: .17, peak: .023, position, attack: .001, decay: .018, sustain: .12, release: .06, q: 1.3});
        this._tone({frequency: 130, endFrequency: 48, duration: .34, peak: .023 * boost, delay: .018, position, attack: .003, decay: .055, sustain: .14, release: .11});
        this._fmBell({frequency: 310, duration: .13, peak: .005, ratio: 5.2, index: 2.2, delay: .012, position});
        break;
      case 'kitmedico':
        this._noise({kind: 'white', filter: 'lowpass', frequency: 1200, endFrequency: 2200, duration: .22, peak: .006, position, attack: .055, decay: .04, sustain: .12, release: .08});
        this._fmBell({frequency: 587, duration: .36, peak: .009, ratio: 2.7, index: .8, position});
        this._fmBell({frequency: 880, duration: .4, peak: .007, ratio: 3.05, index: .7, delay: .11, position});
        break;
      case 'cometa':
        this._noise({kind: 'white', filter: 'bandpass', frequency: 1450, endFrequency: 850, duration: .29, peak: .011, position, attack: .025, decay: .05, sustain: .16, release: .08, q: .5});
        this._pluck({frequency: 392, duration: .38, peak: .008, delay: .025, position, damping: .66});
        break;
      case 'sino':
        this._noise({kind: 'white', filter: 'highpass', frequency: 3100, duration: .06, peak: .006, position, attack: .001, decay: .01, sustain: .1, release: .025, q: .7});
        this._fmBell({frequency: 740, duration: .62, peak: .018 * boost, ratio: 3.64, index: 2.8, position});
        this._fmBell({frequency: 1110, duration: .46, peak: .008, ratio: 2.31, index: 1.7, delay: .028, position});
        break;
    }
    if (isPowerShot) this._duckMusic(.08, .65);
  }

  playWeaponPow(weapon, phase, position) {
    if (!this.enabled || this.effectsVolume <= 0 || !Object.hasOwn(THUNDER_POW_PHASES, phase)) return;
    const id = keyFor(weapon);
    if (id === 'trovao') return this[THUNDER_POW_PHASES[phase]](position);
    if (phase !== 'windup') this._duckMusic(.05, phase === 'impact' ? .82 : .65);
    for (const [method, voice] of POW_VOICES[id][phase]) {
      this[method]({...voice, position});
    }
  }

  playThunderPowWindup(position) {
    this._noise({kind: 'white', filter: 'bandpass', frequency: 530, endFrequency: 3200, duration: .28,
      peak: .012, position, attack: .085, decay: .045, sustain: .75, release: .035, q: 1.6});
    this._tone({frequency: 128, endFrequency: 337, duration: .28, peak: .016, position,
      attack: .07, decay: .08, sustain: .65, release: .035});
  }

  playThunderPowLaunch(position) {
    if (!this.enabled || this.effectsVolume <= 0) return;
    this._duckMusic(.045, .9);
    this._noise({kind: 'white', filter: 'highpass', frequency: 3550, endFrequency: 1040, duration: .13,
      peak: .037, position, attack: .002, decay: .02, sustain: .17, release: .04, q: 1.2});
    this._fmBell({frequency: 245, duration: .24, peak: .018, ratio: 4.4, index: 2.7, position});
    this._tone({frequency: 145, endFrequency: 62, duration: .25, peak: .024, position, delay: .012,
      attack: .002, decay: .035, sustain: .27, release: .08});
  }

  playThunderPowImpact(position) {
    if (!this.enabled || this.effectsVolume <= 0) return;
    this._duckMusic(.048, .85);
    this._noise({kind: 'white', filter: 'bandpass', frequency: 2650, endFrequency: 590, duration: .19,
      peak: .036, position, attack: .001, decay: .027, sustain: .22, release: .055, q: 1.25});
    this._noise({kind: 'brown', frequency: 720, endFrequency: 85, duration: .42,
      peak: .035, delay: .013, position, attack: .005, decay: .082, sustain: .19, release: .145});
    this._tone({frequency: 79, endFrequency: 32, duration: .36, peak: .028, position,
      attack: .004, decay: .09, sustain: .29, release: .09});
    this._fmBell({frequency: 570, duration: .15, peak: .009, ratio: 5.8, index: 1.7, delay: .11, position});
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
    const accent = WEAPON_ACCENTS[shape];
    accent.notes.slice(1).forEach((frequency, index) => {
      this._fmBell({frequency, duration: accent.tail, peak: .005 * Math.min(1.4, size + .5),
        ratio: accent.ratio, index: .72, delay: .055 + index * .066, position});
    });
    if (shape === 'ventosa') {
      this._noise({kind: 'brown', filter: 'bandpass', frequency: 420, endFrequency: 880, duration: .12, peak: .016, position,
        attack: .018, decay: .025, sustain: .18, release: .04, q: 1.9});
      this._tone({frequency: 188, endFrequency: 292, duration: 0.095, peak: 0.012, position,
        attack: 0.004, decay: 0.016, sustain: 0.2, release: 0.025});
      this._noise({kind: 'brown', filter: 'lowpass', frequency: 620, duration: 0.105, peak: 0.009, position,
        attack: 0.008, decay: 0.025, sustain: 0.18, release: 0.035});
      this._duckMusic();
      return;
    }
    const peak = clamp(0.018 + size * 0.013, 0.019, 0.044);
    const thunder = shape === 'trovao';
    const rumbleDuration = 0.35 + Math.sqrt(size) * 0.25;
    const surfaceKind = ['cesto', 'cometa'].includes(shape) ? 'wood' : shape === 'arcoiris' || shape === 'sino' ? 'crystal' : 'sand';
    this._noise({kind: 'brown', filter: 'lowpass', frequency: thunder ? 1250 : 760, endFrequency: 70, duration: rumbleDuration,
      peak: thunder ? peak * 1.18 : peak * .75, position, attack: 0.009, decay: 0.09, sustain: 0.32, release: 0.12});
    this._noise({kind: 'white', filter: profile.filter, frequency: profile.cutoff * 1.3, duration: thunder ? 0.26 : 0.12 + size * 0.08,
      peak: peak * (thunder ? 0.92 : 0.46), delay: 0.018, position, attack: 0.003, decay: 0.04, sustain: 0.18, release: 0.055});
    this._tone({frequency: thunder ? 72 : 94, endFrequency: 20, duration: 0.6, peak: peak * (thunder ? 1.1 : 0.62), position, attack: 0.008, decay: 0.06, sustain: 0.24, release: 0.1});
    if (shape === 'arcoiris') this._fmBell({frequency: 1046, duration: .38, peak: .009, ratio: 3.16, index: 1.6, delay: .05, position});
    if (shape === 'cesto') this._pluck({frequency: 180, duration: .24, peak: .012, delay: .075, position, damping: .5});
    if (shape === 'sino') this._fmBell({frequency: 988, duration: .48, peak: .014, ratio: 2.76, index: 2.4, delay: .055, position});
    if (shape === 'kitmedico') this._fmBell({frequency: 784, duration: .36, peak: .009, ratio: 2.4, index: .8, delay: .05, position});
    if (shape === 'cometa') this._noise({kind: 'white', filter: 'bandpass', frequency: 1850, endFrequency: 780, duration: .22, peak: .011, delay: .075, position, attack: .02, decay: .05, sustain: .17, release: .06});
    if (shape === 'tijolo') this._noise({kind: 'brown', filter: 'lowpass', frequency: 340, endFrequency: 110, duration: .2, peak: .01, delay: .04, position, attack: .006, sustain: .2});
    if (shape === 'ventosa') this._fmBell({frequency: 260, duration: .14, peak: .005, ratio: 1.4, index: .3, delay: .04, position});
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
      if (!this.battleActive || this.ambientRecord !== record || this.context?.state !== 'running') return;
      this.playAmbience(this.battleMap);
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
    this.musicDuck = clamp(level, .04, 1);
    this._setBusLevels(.025);
    clearTimeout(this.duckTimer);
    this.duckTimer = setTimeout(() => { this.musicDuck = 1; this._setBusLevels(release); }, Math.max(220, release * 1000));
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
    if (power === 'tiroForte' || /^dano(?:10|30|40|50)$/.test(power)) {
      const amount = power === 'tiroForte' ? 20 : Number(power.slice(4));
      this._fmBell({frequency: 390 + amount * 5, duration: .22, peak: .013, ratio: 2.1, index: 1.3, position});
      this._fmBell({frequency: 520 + amount * 7, duration: .24, peak: .008, ratio: 2.1, index: .8, delay: .07, position});
      return;
    }
    switch (power) {
      case 'triplo':
        [260, 392, 523].forEach((frequency, index) => this._pluck({frequency, duration: .16, peak: .013,
          delay: index * .065, damping: .48, position})); break;
      case 'leque':
        this._noise({kind: 'white', filter: 'bandpass', frequency: 540, endFrequency: 2350,
          duration: .19, peak: .012, attack: .02, position});
        [556, 745, 990].forEach((frequency, index) => this._fmBell({frequency, duration: .19, peak: .006,
          ratio: 1.75, index: .6, delay: index * .022, position})); break;
      case 'saltoVento':
        this._noise({kind: 'white', filter: 'bandpass', frequency: 2000, endFrequency: 780, duration: .26,
          peak: .01, attack: .024, position});
        this._tone({frequency: 523, endFrequency: 784, duration: .26, peak: .008, attack: .033, position}); break;
      case 'duna':
        this._noise({kind: 'brown', filter: 'lowpass', frequency: 780, endFrequency: 180, duration: .34, peak: .018, position,
          attack: .008, decay: .075, sustain: .2, release: .09, q: .7});
        this._pluck({frequency: 82, duration: .26, peak: .009, delay: .04, position, damping: .42}); break;
      case 'casca':
        this._noise({kind: 'brown', filter: 'lowpass', frequency: 540, endFrequency: 220, duration: .28, peak: .008, position,
          attack: .035, decay: .055, sustain: .16, release: .08, q: 1.5});
        this._fmBell({frequency: 430, duration: .34, peak: .012, ratio: 1.45, index: .45, position}); break;
      case 'salto': case 'impulso': this.playImpulse(position); break;
      case 'lumo': case 'pulso':
        this._noise({kind: 'white', filter: 'bandpass', frequency: 500, endFrequency: 2500, duration: .32, peak: .012, position,
          attack: .035, decay: .055, sustain: .18, release: .08, q: .8});
        this._fmBell({frequency: 660, duration: .38, peak: .012, ratio: 3.1, index: 1.8, delay: .035, position}); break;
      case 'nevoa': case 'contravento':
        this._noise({kind: 'white', filter: 'bandpass', frequency: 2400, endFrequency: 420, duration: .36, peak: .011, position,
          attack: .055, decay: .07, sustain: .17, release: .1, q: .55}); break;
      case 'brisa': case 'calmaria': default:
        this._noise({kind: 'brown', filter: 'lowpass', frequency: 1050, endFrequency: 300, duration: .38, peak: .009, position,
          attack: .08, decay: .08, sustain: .17, release: .1, q: .4});
        this._fmBell({frequency: 587, duration: .32, peak: .007, ratio: 2.6, index: .5, delay: .08, position}); break;
    }
  }
  playDoubleShot(position) {
    this._noise({kind: 'white', filter: 'bandpass', frequency: 1900, endFrequency: 900, duration: .1, peak: .005, position,
      attack: .004, decay: .02, sustain: .12, release: .03, q: .7});
    this._noise({kind: 'white', filter: 'bandpass', frequency: 1500, endFrequency: 720, duration: .12, peak: .006, delay: .13, position,
      attack: .004, decay: .02, sustain: .12, release: .035, q: .7});
  }
  playRepair(position) {
    this._noise({kind: 'white', filter: 'lowpass', frequency: 1500, endFrequency: 2900, duration: .3, peak: .006, position,
      attack: .07, decay: .06, sustain: .15, release: .1});
    this._fmBell({frequency: 659, duration: .42, peak: .012, ratio: 2.4, index: .8, position});
    this._fmBell({frequency: 880, duration: .4, peak: .009, ratio: 2.7, index: .7, delay: .12, position});
  }
  playPowReady(position) {
    this._noise({kind: 'brown', filter: 'lowpass', frequency: 210, endFrequency: 75, duration: .42, peak: .011, position,
      attack: .025, decay: .07, sustain: .22, release: .11});
    this._fmBell({frequency: 392, duration: .5, peak: .017, ratio: 3.05, index: 2.4, position});
    this._fmBell({frequency: 587, duration: .42, peak: .01, ratio: 2.4, index: 1.2, delay: .15, position});
  }
  playTurnAlert(position) {
    this._pluck({frequency: 220, duration: .22, peak: .008, position, damping: .58});
    this._fmBell({frequency: 660, duration: .26, peak: .01, ratio: 2.2, index: .55, delay: .08, position});
  }
  playHitDamage(damage = 10, position) {
    const heavy = Number(damage) >= 25;
    this._noise({kind: 'white', filter: 'bandpass', frequency: heavy ? 950 : 1450, endFrequency: 520, duration: heavy ? .22 : .14,
      peak: heavy ? .018 : .011, position, attack: .002, decay: .025, sustain: .15, release: .06, q: 1.05});
    this._tone({frequency: heavy ? 175 : 300, endFrequency: heavy ? 64 : 140, duration: heavy ? .24 : .15,
      peak: heavy ? .027 : .016, position, attack: .004, decay: .035, sustain: .18, release: .07});
    if (heavy) this._duckMusic(.16, .5);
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
    this._pluck({frequency: 262, duration: .6, peak: .012, position, damping: .74});
    this._fmBell({frequency: 523, duration: .68, peak: .018, ratio: 2.1, index: 1.35, delay: .1, position});
    this._fmBell({frequency: 784, duration: .62, peak: .014, ratio: 2.55, index: 1.1, delay: .28, position});
    this._duckMusic(.32, .9);
  }
  playDefeat(position) {
    this._noise({kind: 'brown', filter: 'lowpass', frequency: 360, endFrequency: 120, duration: .5, peak: .009, position,
      attack: .08, decay: .08, sustain: .18, release: .15});
    this._fmBell({frequency: 330, duration: .4, peak: .01, ratio: 2.2, index: .65, position});
    this._fmBell({frequency: 246, duration: .48, peak: .007, ratio: 2.4, index: .55, delay: .2, position});
  }
  playUIClick(position) {
    this._noise({kind: 'brown', filter: 'bandpass', frequency: 1250, endFrequency: 720, duration: .045, peak: .0035, position,
      attack: .001, decay: .009, sustain: .1, release: .012, q: .9});
    this._fmBell({frequency: 480, duration: .055, peak: .0025, ratio: 2.6, index: .25, position});
  }
  playGameOver(position) {
    this._noise({kind: 'brown', filter: 'lowpass', frequency: 260, endFrequency: 100, duration: .38, peak: .01, position,
      attack: .04, decay: .08, sustain: .2, release: .11});
    this._fmBell({frequency: 392, duration: .24, peak: .008, ratio: 2.1, index: .6, position});
    this._fmBell({frequency: 330, duration: .28, peak: .006, ratio: 1.8, index: .5, delay: .15, position});
  }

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
    const next = MAP_THEMES[map] ? map : 'colinas';
    const restore = this.previewRestore || {battleActive: this.battleActive, menuActive: this.menuActive, battleMap: this.battleMap};
    this.previewRestore = restore;
    clearTimeout(this.previewTimer);
    this._stopMusic();
    this.battleActive = true; this.menuActive = false; this.battleMap = next;
    this._setBusLevels(); this._startMusic();
    this.previewTimer = setTimeout(() => {
      this.previewTimer = null; this._stopMusic();
      this.battleActive = restore.battleActive; this.menuActive = restore.menuActive; this.battleMap = restore.battleMap;
      this.previewRestore = null;
      this._setBusLevels(); this._resumeLoops();
    }, Math.max(1200, duration));
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    if (!this.musicEnabled) this._stopMusic();
    else if ((this.battleActive || this.menuActive) && this.enabled) { void this.init(); this._startMusic(); }
    this._setBusLevels();
    return this.musicEnabled;
  }

  _startMusic() {
    if (this.musicHandle || !(this.battleActive || this.menuActive) || !this.enabled || !this.musicEnabled || this.musicVolume <= 0 || !this.context) return;
    this.musicHandle = {stopped: false};
    const handle = this.musicHandle;
    const menu = this.menuActive;
    this.musicTheme = this.menuActive ? 'colinas' : this.battleMap;
    const theme = MAP_THEMES[this.musicTheme] || MAP_THEMES.colinas;
    const groove = MAP_GROOVES[this.musicTheme] || MAP_GROOVES.colinas;
    this.musicStep = 0;
    const scale = [0, 2, 4, 7, 9, 12, 14, 16];
    const beatMs = 60000 / (menu ? theme.bpm : groove.bpm) * (menu ? 1.32 : .5);
    const tick = () => {
      if (handle.stopped || this.musicHandle !== handle || !(this.battleActive || this.menuActive) || !this.enabled || !this.musicEnabled) return;
      const position = this.musicStep++;
      const step = position % theme.pattern.length;
      const chord = menu ? 0 : groove.chords[Math.floor(position / 8) % groove.chords.length];
      const degree = theme.pattern[step];
      if (degree !== null && degree !== undefined) {
        const frequency = theme.root * 2 ** ((chord + scale[degree % scale.length]) / 12);
        const noteLength = Math.max(.24, beatMs / 1000 * (menu ? .64 : 1.7));
        if (theme.instrument === 'marimba' || theme.instrument === 'guitar')
          this._pluck({frequency, duration: noteLength, peak: menu ? .0048 : .0062, category: 'music', damping: theme.instrument === 'guitar' ? .74 : .56});
        else if (theme.instrument === 'flute' || theme.instrument === 'reed')
          this._flute({frequency, duration: noteLength, peak: menu ? .004 : .0054, category: 'music', breath: theme.instrument === 'reed' ? 620 : 1120});
        else this._fmBell({frequency, duration: noteLength, peak: menu ? .0043 : .0055,
          ratio: theme.instrument === 'piano' ? 1.92 : 3.05, index: theme.instrument === 'piano' ? .7 : 1.5, category: 'music'});
      }
      if (menu ? step % 8 === 0 : step % 4 === 0) {
        const bass = theme.root / 2 * 2 ** ((chord + (step % 8 === 4 ? 7 : 0)) / 12);
        this._pluck({frequency: bass, duration: Math.max(.3, beatMs / 1000 * 2.4),
          peak: menu ? .0026 : .008, category: 'music', damping: .5});
      }
      if (!menu && groove.accents.includes(step % 8)) {
        this._noise({kind: 'white', filter: 'bandpass', frequency: groove.drum, duration: .085,
          peak: .0052, category: 'music', attack: .004, decay: .018, sustain: .09, release: .03, q: .85});
      }
      if (!menu && step % 8 === 6) {
        this._fmBell({frequency: theme.root * 2 ** ((chord + 7) / 12), duration: .24, peak: .0036,
          ratio: 1.7, index: .38, category: 'music'});
      }
      if (step % 4 === 2) this._noise({kind: 'brown', filter: 'lowpass', frequency: 145, duration: .32, peak: .0014, category: 'music',
        attack: .09, decay: .08, sustain: .12, release: .08});
      if (!menu && this.tension > .05 && step % 4 === 0) {
        this._noise({kind: 'brown', filter: 'lowpass', frequency: 78 + this.tension * 72, duration: .36,
          peak: .0015 + this.tension * .0023, category: 'music', attack: .09, decay: .08, sustain: .18, release: .12});
      }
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
    this._stopMapAmbience();
    this.stopCharge();
    this.stopProjectileWind();
    clearTimeout(this.duckTimer);
    this.duckTimer = null;
    this.musicDuck = 1;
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
