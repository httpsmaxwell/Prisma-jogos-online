// Original Arco score. Render a reusable stereo loop away from the render loop,
// with hand-written arrangements and small locally synthesized instrument samples.
const SAMPLE_RATE = 22050;
const TAU = 2 * Math.PI;
const TABLE_SIZE = 2048;
const wave = Float32Array.from({length: TABLE_SIZE}, (_, i) => Math.sin(i * TAU / TABLE_SIZE));
const pitch = midi => 440 * 2 ** ((midi - 69) / 12);
const sine = cycles => wave[(cycles * TABLE_SIZE | 0) & (TABLE_SIZE - 1)];
const yieldFrame = () => new Promise(resolve => setTimeout(resolve, 0));

// Scale-degree progressions, part voicings and grooves give each map its own cue.
const scores = {
  colinas: {bpm: 133, key: 62, mode: 'major', groove: 'drive', lead: 'mallet', answer: 'flute', chords: [0, 4, 5, 3, 0, 1, 3, 4, 5, 3, 0, 4, 1, 3, 4, 0]},
  dunas: {bpm: 126, key: 64, mode: 'minor', groove: 'swing', lead: 'flute', answer: 'strings', chords: [0, 5, 2, 6, 0, 3, 5, 4, 5, 6, 0, 3, 1, 5, 4, 0]},
  ilhas: {bpm: 139, key: 67, mode: 'major', groove: 'lift', lead: 'keys', answer: 'mallet', chords: [0, 2, 3, 4, 5, 2, 3, 4, 3, 0, 1, 4, 5, 3, 4, 0]},
  conves: {bpm: 130, key: 60, mode: 'dorian', groove: 'swing', lead: 'strings', answer: 'flute', chords: [0, 3, 6, 0, 0, 2, 3, 4, 3, 2, 0, 6, 1, 3, 4, 0]},
  praia: {bpm: 124, key: 65, mode: 'major', groove: 'coast', lead: 'strings', answer: 'mallet', chords: [0, 5, 1, 4, 0, 2, 3, 4, 3, 4, 2, 5, 1, 4, 0, 4]},
  caverna: {bpm: 121, key: 59, mode: 'minor', groove: 'lift', lead: 'keys', answer: 'flute', chords: [0, 2, 5, 6, 0, 3, 1, 4, 5, 2, 3, 4, 1, 5, 4, 0]},
  canyon: {bpm: 136, key: 62, mode: 'dorian', groove: 'drive', lead: 'flute', answer: 'mallet', chords: [0, 3, 0, 6, 0, 2, 1, 4, 6, 3, 2, 0, 1, 3, 4, 0]},
  lagoa: {bpm: 128, key: 63, mode: 'major', groove: 'coast', lead: 'mallet', answer: 'keys', chords: [0, 2, 1, 4, 0, 5, 3, 4, 3, 2, 5, 1, 1, 3, 4, 0]},
  ponte: {bpm: 134, key: 66, mode: 'minor', groove: 'drive', lead: 'strings', answer: 'keys', chords: [0, 6, 5, 4, 0, 2, 3, 4, 5, 6, 2, 0, 1, 5, 4, 0]},
};
const menuScore = {bpm: 108, key: 62, mode: 'major', groove: 'coast', lead: 'strings', answer: 'mallet', chords: [0, 5, 1, 4, 0, 2, 3, 4, 5, 1, 3, 0, 1, 3, 4, 0]};
const scales = {major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10]};
const grooves = {
  drive: {kick: [0, 3, 6, 10, 14], snare: [4, 12], hat: [2, 5, 7, 8, 11, 15], bass: [0, 3, 6, 8, 11, 14], keys: [2, 7, 10, 14]},
  swing: {kick: [0, 6, 9, 14], snare: [4, 11, 12], hat: [2, 5, 7, 10, 14, 15], bass: [0, 4, 6, 9, 12, 14], keys: [2, 6, 11, 15]},
  lift: {kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14, 15], bass: [2, 6, 9, 10, 14], keys: [2, 5, 10, 13]},
  coast: {kick: [0, 6, 8, 11, 14], snare: [4, 12], hat: [1, 3, 6, 7, 9, 13, 15], bass: [0, 4, 7, 8, 12, 15], keys: [3, 6, 11, 14]},
};

// [sixteenth note, interval in scale degrees above the chord root, length in sixteenths].
// Four distinct phrases: introduction, response, bridge and closing refrain.
const phrases = [
  [[[0, 2, 3], [4, 4, 2], [7, 6, 3], [11, 5, 4]], [[1, 4, 3], [5, 2, 2], [8, 3, 2], [11, 4, 3], [15, 2, 2]], [[0, 0, 3], [3, 2, 2], [6, 4, 3], [10, 7, 5]], [[1, 6, 2], [4, 4, 3], [8, 2, 5], [14, 1, 2]]],
  [[[2, 2, 2], [5, 4, 2], [8, 7, 3], [12, 6, 2], [15, 4, 2]], [[0, 3, 4], [6, 2, 3], [11, 4, 2], [14, 6, 2]], [[0, 5, 5], [6, 4, 2], [9, 2, 2], [12, 4, 3]], [[0, 2, 2], [3, 1, 2], [6, 0, 5], [13, 2, 2]]],
  [[[0, 0, 6], [8, 2, 4]], [[2, 4, 3], [8, 3, 4], [13, 0, 3]], [[0, 5, 6], [8, 4, 4], [14, 2, 2]], [[0, 3, 4], [7, 2, 2], [10, 1, 3], [14, 2, 2]]],
  [[[0, 2, 3], [4, 4, 2], [7, 6, 3], [11, 7, 4]], [[1, 4, 3], [5, 2, 2], [8, 3, 2], [11, 4, 3], [15, 6, 2]], [[0, 5, 3], [4, 4, 3], [8, 2, 2], [11, 1, 2], [14, 2, 2]], [[0, 0, 7], [10, 2, 2], [13, 1, 3]]],
];

function percussion(name) {
  const duration = {kick: .31, snare: .22, hat: .08, openHat: .23, tom: .27, clap: .17}[name];
  const sound = new Float32Array(Math.ceil(SAMPLE_RATE * duration));
  let seed = 0x6b5d1f, smooth = 0, dark = 0;
  for (let i = 0; i < sound.length; i++) {
    const t = i / SAMPLE_RATE;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    dark += (noise - dark) * .07;
    smooth += (noise - smooth) * .45;
    const attack = Math.min(1, t / .0015);
    let value;
    switch (name) {
      case 'kick':
        value = .88 * sine(49 * t + 1.65 * (1 - Math.exp(-t * 49))) * Math.exp(-t * 15)
          + .24 * (smooth - dark) * Math.exp(-t * 82);
        break;
      case 'snare':
        value = .52 * (noise - dark) * Math.exp(-t * 27) + .29 * (sine(178 * t) + .32 * sine(335 * t)) * Math.exp(-t * 45);
        break;
      case 'tom':
        value = .66 * sine(96 * t + .5 * (1 - Math.exp(-t * 32))) * Math.exp(-t * 19)
          + .24 * (smooth - dark) * Math.exp(-t * 63);
        break;
      case 'clap':
        value = .74 * (noise - dark) * (Math.exp(-t * 86) + (t > .022 ? .6 * Math.exp(-(t - .022) * 37) : 0));
        break;
      default: {
        const shimmer = .14 * (sine(2431 * t) + sine(3133 * t) + sine(5186 * t));
        value = ((noise - smooth) * .76 + shimmer) * Math.exp(-t * (name === 'hat' ? 66 : 23));
      }
    }
    sound[i] = value * attack * Math.min(1, (duration - t) * 65);
  }
  return sound;
}

// Instrument voices with overtone decay, mechanical transients and vibrato.
function instrument(name, midi, duration) {
  const f = pitch(midi);
  const sound = new Float32Array(Math.ceil(SAMPLE_RATE * duration));
  let seed = 0x258d6e, phase = 0, breath = 0;
  for (let i = 0; i < sound.length; i++) {
    const t = i / SAMPLE_RATE;
    const end = (sound.length - i) / SAMPLE_RATE;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    breath += (noise - breath) * .21;
    const strike = Math.min(1, t * 180) * Math.min(1, end * 26);
    const bloom = Math.min(1, t * 25) * Math.min(1, end * 12);
    const c = f * t;
    let value;
    switch (name) {
      case 'bass':
        value = strike * Math.exp(-t * 2.8) * (.79 * sine(c) + .24 * sine(c * 2) + .13 * sine(c * 3) * Math.exp(-t * 16));
        break;
      case 'strings':
        value = strike * (.6 * sine(c) * Math.exp(-t * 3.3) + .28 * sine(c * 2.005) * Math.exp(-t * 6.4) +
          .17 * sine(c * 3.013) * Math.exp(-t * 16) + .1 * sine(c * 5.021) * Math.exp(-t * 34) + .18 * breath * Math.exp(-t * 77));
        break;
      case 'flute':
        phase += (f / SAMPLE_RATE) * (1 + .003 * sine(t * 5.4));
        value = bloom * (.72 * sine(phase) + .11 * sine(phase * 2) + .08 * sine(phase * 3) + .16 * breath);
        break;
      case 'pad':
        value = bloom * (.46 * (sine(c * .998) + sine(c * 1.002)) + .13 * sine(c * 2.002));
        break;
      case 'keys':
        value = strike * Math.exp(-t * 2.25) * (.63 * sine(c + .23 * sine(c * 2.007) * Math.exp(-t * 8)) +
          .24 * sine(c * 2.003) + .1 * sine(c * 4.028) * Math.exp(-t * 15) + .025 * noise * Math.exp(-t * 70));
        break;
      default:
        value = strike * (.67 * sine(c) * Math.exp(-t * 3.6) + .23 * sine(c * 3.998) * Math.exp(-t * 22) +
          .16 * sine(c * 9.01) * Math.exp(-t * 56) + .12 * breath * Math.exp(-t * 71));
    }
    sound[i] = value;
  }
  return sound;
}

function mixSample(left, right, sample, start, level, pan = 0) {
  const gainL = Math.sqrt((1 - pan) * .5) * level;
  const gainR = right === left ? 0 : Math.sqrt((1 + pan) * .5) * level;
  const first = Math.floor(start * SAMPLE_RATE) % left.length;
  let index = first;
  for (let i = 0; i < sample.length; i++) {
    left[index] += sample[i] * gainL;
    if (right !== left) right[index] += sample[i] * gainR;
    if (++index === left.length) index = 0;
  }
}

const caches = new WeakMap();

/** Each cue loops without a seam. Rendering yields once per measure and shares no per-frame gameplay state. */
export function prepareBattleMusic(context, map, menu = false) {
  let cache = caches.get(context);
  if (!cache) { cache = new Map(); caches.set(context, cache); }
  const key = menu ? 'menu' : Object.hasOwn(scores, map) ? map : 'colinas';
  const existing = cache.get(key);
  cache.delete(key);
  const controller = existing?.controller ?? new AbortController();
  const entry = existing || {controller, cue: renderMusic(context, menu ? menuScore : scores[key], menu, controller.signal)};
  cache.set(key, entry);
  if (cache.size > 2) {
    const oldest = cache.keys().next().value;
    cache.get(oldest).controller.abort();
    cache.delete(oldest);
  }
  entry.cue.catch(() => { if (cache.get(key) === entry) cache.delete(key); });
  return entry.cue;
}

async function renderMusic(context, score, menu, signal) {
  await yieldFrame();
  const checkActive = () => {
    if (signal.aborted || context.state === 'closed') throw Error('Music render stopped');
  };
  checkActive();
  const step = 60 / score.bpm / 4;
  const length = Math.round(SAMPLE_RATE * 16 * score.chords.length * step);
  const buffer = context.createBuffer(2, length, SAMPLE_RATE);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  const sampleCache = new Map();
  const percussionSamples = Object.fromEntries(['kick', 'snare', 'hat', 'openHat', 'tom', 'clap'].map(name => [name, percussion(name)]));
  const scale = scales[score.mode];
  const note = (degree, octave = 0) => score.key + scale[degree % 7] + Math.floor(degree / 7) * 12 + octave * 12;
  const groove = grooves[score.groove];
  const swing = score.groove === 'swing' ? .19 : score.groove === 'coast' ? .095 : .055;

  for (let bar = 0; bar < score.chords.length; bar++) {
    checkActive();
    const root = score.chords[bar];
    const section = Math.floor(bar / 4);
    const bridge = section === 2;
    const events = [];
    const collect = (...event) => events.push(event);
    if (!menu) {
      for (const at of bridge ? [0, 6, 10] : groove.kick) collect('kick', at, at % 4 === 0 ? .54 : .37, 0);
      for (const at of groove.snare) collect('snare', at, (at % 4 === 0 ? .36 : .12) * (bridge ? .72 : 1), .08);
      for (const at of groove.hat) collect(at === 14 && !bridge ? 'openHat' : 'hat', at, at % 4 === 2 ? .19 : .13, -.25);
      if (section === 1 || section === 3) {
        collect('clap', 4.05, .24, .34);
        collect('clap', 12.07, .21, .25);
      }
      if (bar % 4 === 3) {
        collect('tom', 13, .33, -.32);
        collect('tom', 15, .39, .33);
      }
    } else {
      collect('kick', 0, .19, 0);
      for (const at of [3, 6, 11, 14]) collect('hat', at, .085, -.26);
    }

    const bassSteps = menu ? [0, 6, 10] : bridge ? [0, 5, 10, 14] : groove.bass;
    bassSteps.forEach((at, i) => {
      const degree = at === 15 ? score.chords[(bar + 1) % score.chords.length] : root + (i % 3 === 2 ? 4 : 0);
      collect('bass', at, menu ? .22 : i ? .32 : .4, -.07, note(degree, -2), i % 3 === 0 ? 4 : 2);
    });
    const palette = score.lead === 'strings' || score.lead === 'flute' ? 'keys' : 'strings';
    for (const at of bridge ? [2, 9] : groove.keys) {
      for (let voice = 0; voice < 3; voice++) {
        const degree = root + voice * 2;
        collect(palette, at + voice * .11, menu ? .093 : .135, -.54 + voice * .16, note(degree, degree > 6 ? -1 : 0), bridge ? 6 : 3);
      }
    }
    if (bridge || section === 3) {
      for (const degree of [root, root + 4]) {
        collect('pad', 0, .074, degree === root ? -.37 : .38, note(degree, -1), 15);
      }
    }

    for (const [at, degree, duration] of phrases[section][bar % 4]) {
      const melody = root + degree + (score.groove === 'coast' && section === 1 ? 1 : 0);
      const midi = note(melody, melody > 8 ? -1 : 0);
      collect(bridge ? score.answer : score.lead, at, (menu ? .28 : .38) * (at % 4 === 0 ? 1 : .84), .19, midi, duration);
      if ((section === 1 || section === 3) && at % 3 === 0) {
        collect(score.answer, at + .17, .12, .5, note(melody + 2, melody > 6 ? -1 : 0), Math.max(2, duration - 1));
      }
    }
    let deadline = performance.now() + 7;
    for (const [name, at, level, pan, midi, steps] of events) {
      // Exact shared durations within each cue make overlapping parts cheap.
      const key = `${name}:${midi}:${steps}`;
      let sample = percussionSamples[name] || sampleCache.get(key);
      if (!sample) {
        sample = instrument(name, midi, step * steps + .075);
        sampleCache.set(key, sample);
      }
      const eighthSwing = at % 2 >= 1 ? swing : 0;
      mixSample(left, right, sample, (bar * 16 + at + eighthSwing) * step, level, pan);
      if (performance.now() > deadline) {
        await yieldFrame();
        checkActive();
        deadline = performance.now() + 7;
      }
    }
    await yieldFrame();
  }
  // Soft saturation and tails wrapped into the next cycle avoid discontinuities.
  for (let offset = 0; offset < length; offset += 65536) {
    checkActive();
    const end = Math.min(length, offset + 65536);
    for (let i = offset; i < end; i++) {
      left[i] = .86 * Math.tanh(left[i] * 1.46);
      if (right !== left) right[i] = .86 * Math.tanh(right[i] * 1.46);
    }
    if (end !== length) await yieldFrame();
  }
  return buffer;
}
