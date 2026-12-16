// Sons sintetizados em PCM, com uma única fonte Web Audio por evento.
const sampleRate = 24000;
const tau = Math.PI * 2;
const stopFloor = .0001;
const buffers = new WeakMap();

const profiles = {
  // Barro e pedra: um golpe seco seguido por estilhaços que assentam.
  tijolo: {
    launch: {air: [480, 190, .18, .48], body: [145, 58, .19, .75], strikes: [[.023, 810, .08, .35], [.067, 495, .09, .19]]},
    impact: {air: [1450, 220, .31, .66], body: [118, 42, .31, .9], strikes: [[.016, 1040, .08, .36], [.067, 635, .1, .31], [.13, 390, .08, .16]]},
    charge: {air: [270, 680, .18, .48], body: [95, 129, .18, .35], strikes: [[.015, 470, .09, .24], [.11, 655, .06, .19]]},
  },
  // Fruta: polpa, pingos ascendentes na saída e respingos graves na chegada.
  cesto: {
    launch: {air: [890, 500, .16, .26], body: [185, 95, .12, .38], strikes: [[.016, 310, .079, .5, 2], [.072, 437, .09, .36, 1.8], [.12, 575, .09, .31, 1.6]]},
    impact: {air: [1270, 300, .23, .62], body: [171, 59, .25, .73], strikes: [[.036, 595, .09, .4, .46], [.085, 412, .1, .44, .4], [.146, 322, .09, .25, .45]]},
    charge: {air: [540, 680, .2, .21], body: [120, 140, .14, .28], strikes: [[.025, 220, .08, .33, 1.7], [.102, 365, .09, .31, 1.34]]},
  },
  // Ventosa: vedação curta e borracha que descomprime, sem nota reta.
  ventosa: {
    launch: {air: [735, 300, .145, .35], body: [355, 73, .13, .79], strikes: [[.007, 465, .16, .49, .26], [.075, 190, .13, .22, 1.4]]},
    impact: {air: [700, 250, .25, .32], body: [177, 45, .29, .91], strikes: [[.013, 286, .21, .65, .28], [.127, 117, .16, .26, 1.8]]},
    charge: {air: [500, 250, .18, .31], body: [245, 82, .17, .39], strikes: [[.016, 270, .16, .36, .37]]},
  },
  // Prisma: cacos brilhantes inarmônicos, sem imitar uma melodia eletrônica.
  arcoiris: {
    launch: {air: [1860, 690, .24, .37], body: [185, 85, .16, .32], strikes: [[.012, 645, .3, .37], [.043, 982, .26, .29], [.077, 1401, .23, .21]]},
    impact: {air: [2350, 390, .32, .56], body: [140, 53, .24, .57], strikes: [[.01, 1120, .28, .4, .89], [.055, 779, .33, .36], [.132, 1620, .29, .19]]},
    charge: {air: [1400, 2900, .2, .2], body: [130, 200, .17, .22], strikes: [[.035, 614, .17, .27], [.108, 1024, .16, .23]]},
  },
  // Trovão: estalo com duas reflexões e cauda grave em banda larga.
  trovao: {
    launch: {air: [3100, 480, .28, .93], body: [111, 48, .31, .71], strikes: [[.008, 1900, .072, .37, .5], [.076, 1350, .068, .27, .4]]},
    impact: {air: [3500, 140, .55, 1], body: [100, 29, .53, .91], strikes: [[.008, 2750, .065, .49, .77], [.062, 1450, .09, .32, .62], [.18, 307, .19, .2, .55]]},
    charge: {air: [900, 2600, .2, .61], body: [84, 195, .21, .49], strikes: [[.014, 1080, .072, .23, 1.1], [.113, 1575, .075, .29, 1.4]]},
  },
  // Kit: frasco, tampa e um brilho quente ao espalhar o conteúdo.
  kitmedico: {
    launch: {air: [1020, 463, .16, .41], body: [171, 77, .17, .37], strikes: [[.012, 515, .09, .42], [.046, 731, .19, .27], [.097, 947, .17, .19]]},
    impact: {air: [865, 460, .26, .34], body: [140, 59, .24, .5], strikes: [[.027, 421, .25, .31], [.091, 634, .25, .25], [.146, 850, .25, .21]]},
    charge: {air: [460, 1100, .19, .27], body: [125, 160, .19, .26], strikes: [[.021, 415, .12, .22], [.117, 612, .1, .27]]},
  },
  // Papel: ar e fibras em três estalos, com pouco subgrave.
  cometa: {
    launch: {air: [1250, 2200, .31, .53], body: [190, 79, .1, .22], strikes: [[.026, 570, .07, .25, 1.7], [.101, 710, .06, .21, .58], [.181, 635, .09, .12]]},
    impact: {air: [2420, 670, .31, .7], body: [167, 81, .17, .32], strikes: [[.013, 965, .07, .34, .41], [.072, 750, .09, .25, .64], [.148, 470, .08, .15]]},
    charge: {air: [1050, 1800, .21, .52], body: [160, 170, .16, .14], strikes: [[.012, 781, .045, .28], [.092, 575, .054, .23]]},
  },
  // Bronze: modos de ressonância de um sino com badalo pesado.
  sino: {
    launch: {air: [1720, 405, .15, .26], body: [155, 68, .22, .47], strikes: [[.012, 390, .57, .52], [.016, 1040, .19, .28], [.085, 273, .37, .23]]},
    impact: {air: [2190, 410, .23, .5], body: [127, 45, .3, .59], strikes: [[.009, 329, .71, .57], [.013, 783, .28, .33], [.066, 429, .47, .3]]},
    charge: {air: [640, 970, .15, .22], body: [120, 155, .15, .28], strikes: [[.02, 290, .18, .28], [.096, 467, .15, .21]]},
  },
};

const phases = {
  launch: {recipe: 'launch', scale: 1, rate: 1, gain: .53, duck: [.66, .28]},
  impact: {recipe: 'impact', scale: 1, rate: 1, gain: .61, duck: [.54, .46]},
  'pow-windup': {recipe: 'charge', scale: 1.48, rate: .89, gain: .51, rising: true, duck: [.58, .46]},
  'pow-launch': {recipe: 'launch', scale: 1.36, rate: .83, gain: .68, boom: true, duck: [.48, .6]},
  'pow-impact': {recipe: 'impact', scale: 1.36, rate: .83, gain: .73, boom: true, duck: [.4, .75]},
  'charge-start': {recipe: 'charge', scale: 1, rate: 1, gain: .29, rising: true},
  'charge-cancel': {recipe: 'charge', scale: .72, rate: .87, gain: .22, falling: true},
};

function integerSeed(text) {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return seed;
}

function mixAir(samples, [start, end, length, weight], seed, phase) {
  const duration = length * phase.scale;
  const attack = phase.rising ? .055 : .003;
  const finish = Math.min(samples.length, Math.ceil(duration * sampleRate));
  let slow = 0, fast = 0;
  for (let i = 0; i < finish; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const noise = seed / 2147483648;
    const time = i / sampleRate;
    const progress = time / duration;
    const sweep = phase.falling ? 1 - progress : progress;
    const corner = (start + (end - start) * sweep) * phase.rate;
    const coefficient = Math.min(.76, (tau * corner) / sampleRate);
    fast += (noise - fast) * coefficient;
    slow += (noise - slow) * coefficient * .21;
    const flutter = .7 + .3 * Math.sin(time * tau * (phase.rising ? 27 : 53));
    const remaining = 1 - progress;
    const decay = phase.rising ? remaining * (.84 + .16 * remaining) : remaining ** 2 * (.75 + .25 * remaining);
    const envelope = Math.min(1, time / attack) * decay;
    samples[i] += (fast - slow * .78) * weight * envelope * flutter;
  }
}

function mixResonance(samples, [offset, frequency, length, weight, bend = 1], phase, partials) {
  const start = Math.round(offset * phase.scale * sampleRate);
  const duration = length * phase.scale;
  const finish = Math.min(samples.length, start + Math.ceil(duration * sampleRate));
  let radians = 0;
  for (let i = start; i < finish; i++) {
    const time = (i - start) / sampleRate;
    const progress = time / duration;
    const sweep = phase.falling ? .48 : bend;
    radians += tau * frequency * phase.rate * (1 + (sweep - 1) * progress) / sampleRate;
    const remaining = 1 - progress;
    const envelope = Math.min(1, time / (phase.rising ? .028 : .004)) * remaining ** 2 * (1 - progress * .65);
    const wave = Math.sin(radians);
    const color = partials
      ? .18 * Math.sin(radians * 2.43) * remaining + .11 * Math.sin(radians * 4.16) * remaining ** 2
      : .23 * Math.sin(radians * 2.01) * remaining;
    samples[i] += (wave + color) * weight * envelope;
  }
}

/** Deterministic, inspectable asset generator. One short mono buffer per weapon and phase. */
export function synthesizeCombatSound(weapon, event) {
  if (!Object.hasOwn(phases, event)) return null;
  const phase = phases[event];
  const recipe = (Object.hasOwn(profiles, weapon) ? profiles[weapon] : profiles.tijolo)[phase.recipe];
  const duration = Math.max(recipe.air[2], recipe.body[2], ...recipe.strikes.map(([start, , span]) => start + span));
  const samples = new Float32Array(Math.ceil(duration * phase.scale * sampleRate));
  const [start, end, length, weight] = recipe.body;
  mixAir(samples, recipe.air, integerSeed(weapon + event), phase);
  mixResonance(samples, [0, start, length, weight, end / start], phase, false);
  for (const hit of recipe.strikes) mixResonance(samples, hit, phase, true);
  if (phase.boom) {
    mixResonance(samples, [.02, 132, Math.min(.44, duration), .42, .39], phase, false);
    mixAir(samples, [680, 160, Math.min(.5, duration), .24], integerSeed(event + weapon), phase);
  }
  let previous = 0, dc = 0;
  for (let i = 0; i < samples.length; i++) {
    const current = samples[i];
    // Elimina DC e contém os transientes com saturação suave, em vez de cortar os picos.
    dc = current - previous + dc * .995;
    previous = current;
    const taper = Math.min(1, i / 32, (samples.length - 1 - i) / 120);
    samples[i] = Math.tanh(dc * 1.17) * taper * .82;
  }
  return {samples, sampleRate};
}

/** Retorna false somente para permitir que a engine use o som anterior como fallback. */
export function playCombatSound(engine, {weapon = 'tijolo', phase, position, radius, powered = false}) {
  if (!Object.hasOwn(phases, phase)) return false;
  if (!engine.enabled || engine.effectsVolume <= 0) return true;
  const context = engine._ensureContext();
  if (!context) return true;
  const id = Object.hasOwn(profiles, weapon) ? weapon : 'tijolo';
  const key = id + ':' + phase;
  let cache = buffers.get(context);
  if (!cache) {
    cache = new Map();
    buffers.set(context, cache);
  }
  try {
    let buffer = cache.get(key);
    if (!buffer) {
      const {samples} = synthesizeCombatSound(id, phase);
      buffer = context.createBuffer(1, samples.length, sampleRate);
      buffer.getChannelData(0).set(samples);
      cache.set(key, buffer);
    }
    const source = context.createBufferSource();
    const gain = context.createGain();
    const panner = engine._panNode(position);
    const amount = Number(radius);
    const scale = Number.isFinite(amount) && amount > 0 ? Math.min(1.12, .66 + Math.sqrt(amount / 100) * .33) : 1;
    source.buffer = buffer;
    if (source.playbackRate) source.playbackRate.value = .976 + Math.random() * .048;
    gain.gain.value = Math.max(stopFloor, phases[phase].gain * scale * (powered ? 1.15 : 1));
    source.connect(gain);
    if (panner) gain.connect(panner);
    engine._connectOutput(panner ?? gain);
    engine._track(source, [source, gain, ...(panner ? [panner] : [])]);
    source.start();
    const duck = phases[phase].duck;
    if (duck) engine._duckMusic(...duck);
    return true;
  } catch {
    return false;
  }
}
