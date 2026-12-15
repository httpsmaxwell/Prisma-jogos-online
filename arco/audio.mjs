import {specialProfile, weaponProfile} from './arsenal.mjs';

const soundAccents = {
  block: [.55, .45, .035], fruit: [1.45, 1.2, .065], cup: [.7, .29, .015],
  prism: [1.5, 1.75, .045], bolt: [1.8, .55, .008], cross: [1.25, 1.65, .065],
  kite: [1.33, .86, .055], bell: [1.5, 1.48, .02],
};
const distinctImpacts = {
  block: {
    tones: [
      ['triangle', 195, 112, 0, .105, .46, .006],
      ['triangle', 680, 380, .008, .041, .2, .003],
    ],
    noises: [['lowpass', 1050, .075, .16]],
  },
  fruit: {
    tones: [
      ['sine', 480, 245, 0, .077, .44, .006],
      ['sine', 710, 405, .055, .078, .29, .008],
    ],
    noises: [['bandpass', 1150, .09, .18]],
  },
  cup: {
    tones: [
      ['sine', 180, 350, 0, .095, .3, .013],
      ['triangle', 620, 220, .1, .092, .4, .004],
    ],
    noises: [['bandpass', 980, .038, .12, .097]],
  },
  prism: {
    tones: [
      ['triangle', 1470, 1390, 0, .11, .32, .007],
      ['sine', 1100, 1050, .032, .13, .29, .01],
      ['sine', 820, 790, .064, .145, .24, .011],
    ],
  },
  bolt: {
    tones: [
      ['sawtooth', 850, 230, 0, .075, .26, .004],
      ['triangle', 570, 166, .038, .103, .37, .005],
    ],
    noises: [['bandpass', 2800, .098, .23]],
  },
  cross: {
    tones: [
      ['sine', 520, 520, 0, .105, .33, .017],
      ['sine', 660, 660, .07, .112, .29, .018],
      ['sine', 880, 890, .14, .142, .28, .018],
    ],
  },
  kite: {
    tones: [
      ['triangle', 970, 640, .014, .061, .24, .01],
      ['triangle', 750, 510, .055, .075, .22, .01],
    ],
    noises: [['bandpass', 3400, .14, .33]],
  },
  bell: {
    tones: [
      ['sine', 790, 778, 0, .31, .48, .005],
      ['sine', 1585, 1560, .082, .205, .34, .004],
    ],
  },
};

// Duas vozes breves para os detritos, depois do ataque da arma.
const debrisSounds = {
  grass: {
    noises: [['bandpass', 1550, .09, .38, .055], ['highpass', 3400, .145, .16, .105]],
  },
  sand: {
    noises: [['lowpass', 1950, .18, .43, .065], ['bandpass', 4050, .17, .22, .125]],
  },
  granite: {
    tones: [['triangle', 318, 144, .062, .112, .29, .004]],
    noises: [['lowpass', 940, .14, .46, .093]],
  },
  wood: {
    tones: [['triangle', 552, 343, .053, .082, .28, .004], ['triangle', 370, 212, .129, .088, .24, .004]],
  },
  shell: {
    tones: [['sine', 1390, 1240, .088, .122, .17, .005]],
    noises: [['bandpass', 3200, .102, .33, .056]],
  },
  crystal: {
    tones: [['sine', 1568, 1568, .073, .208, .18, .006], ['sine', 2349, 2349, .138, .177, .12, .005]],
  },
  sandstone: {
    tones: [['triangle', 380, 235, .119, .072, .2, .004]],
    noises: [['bandpass', 1240, .177, .46, .052]],
  },
  slate: {
    tones: [['triangle', 920, 738, .065, .082, .21, .003], ['sine', 650, 497, .104, .114, .18, .005]],
  },
  roots: {
    tones: [['triangle', 248, 422, .056, .1, .22, .007]],
    noises: [['bandpass', 2230, .094, .39, .123]],
  },
};

// Sons avulsos do cenário, com ataque mais suave que o dos impactos.
const ambience = {
  colinas: {tones: [['sine', 1450, 2210, 0, .124, .092, .028], ['sine', 1910, 1530, .156, .153, .074, .035]]},
  dunas: {noises: [['bandpass', 1180, .198, .32, 0], ['bandpass', 1850, .196, .22, .115]]},
  ilhas: {tones: [['sine', 1046, 1175, 0, .38, .075, .08], ['sine', 1568, 1568, .1, .35, .04, .085]]},
  conves: {tones: [['triangle', 268, 387, 0, .222, .13, .044], ['triangle', 360, 276, .16, .21, .09, .05]]},
  praia: {noises: [['lowpass', 1150, .197, .38, 0], ['highpass', 2350, .199, .106, .128]]},
  caverna: {tones: [['sine', 536, 1310, 0, .165, .141, .013], ['sine', 536, 1310, .234, .18, .055, .019]]},
  canyon: {tones: [['sine', 450, 374, 0, .46, .077, .102]], noises: [['bandpass', 805, .198, .264, .046]]},
  lagoa: {tones: [['sine', 1620, 1690, 0, .14, .06, .032], ['sine', 1620, 1690, .089, .14, .06, .032]]},
  ponte: {noises: [['bandpass', 2670, .189, .164, 0], ['bandpass', 1760, .173, .2, .149]]},
};

export function wireArcoAudio(button) {
  const active = new Set();
  const touchScreen = matchMedia('(pointer: coarse)');
  let context;
  let noise;
  let enabled = true;
  let battleActive = false;
  let musicTimer = null;
  let musicStep = 0;
  let chargeActive = false;
  let chargePower = 0;
  let chargeTone = null;
  let flightNodes = null;
  let lastMovement = 0;
  try { enabled = localStorage.getItem('prisma_sound') !== '0'; } catch {}

  const audioPeak = () => window.PrismaFeedback?.audio?.actionPeak ?? .05;
  const ready = () => enabled && !document.hidden && context?.state === 'running';

  const paint = () => {
    button.textContent = enabled ? '🔊' : '🔇';
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Desativar som do jogo' : 'Ativar som do jogo');
  };

  function voice(wave, start, end, now, duration, peak, attack = .012) {
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = wave;
    tone.frequency.setValueAtTime(start, now);
    tone.frequency.exponentialRampToValueAtTime(end, now + duration);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    tone.connect(gain);
    gain.connect(context.destination);
    active.add(tone);
    tone.onended = () => { active.delete(tone); tone.disconnect(); gain.disconnect(); };
    tone.start(now);
    tone.stop(now + duration);
  }
  function texture(type, frequency, duration, time, peak, attack = 0) {
    if (!noise) {
      noise = context.createBuffer(1, Math.ceil(context.sampleRate * .2), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise;
    filter.type = type;
    filter.frequency.value = frequency;
    if (attack) {
      gain.gain.setValueAtTime(.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + attack);
    } else gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    active.add(source);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    source.start(time, 0, duration);
  }

  function playSignature(signature, now, peak, noiseAttack = 0) {
    for (const [wave, start, end, delay, duration, level, attack] of signature.tones ?? []) {
      voice(wave, start, end, now + delay, duration, peak * level, attack);
    }
    for (const [type, frequency, duration, level, delay = 0] of signature.noises ?? []) {
      texture(type, frequency, duration, now + delay, peak * level, noiseAttack);
    }
  }

  function stopMusic() {
    if (musicTimer !== null) clearTimeout(musicTimer);
    musicTimer = null;
  }

  function scheduleMusic() {
    if (!battleActive || !ready() || musicTimer !== null) return;
    const notes = [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 349.23];
    const note = notes[musicStep % notes.length];
    const now = context.currentTime;
    const peak = audioPeak();
    voice('sine', note, note * .997, now, .52, peak * .075, .07);
    if (musicStep % 4 === 0) voice('sine', note / 2, note / 2 * .997, now, .68, peak * .028, .09);
    musicStep++;
    musicTimer = setTimeout(() => {
      musicTimer = null;
      scheduleMusic();
    }, 480);
  }

  function startChargeTone() {
    if (!chargeActive || chargeTone || !ready()) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(125 + chargePower * 3.4, now);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.linearRampToValueAtTime(audioPeak() * .13, now + .08);
    oscillator.connect(gain);
    gain.connect(context.destination);
    const token = {oscillator, gain};
    chargeTone = token;
    active.add(oscillator);
    oscillator.onended = () => {
      active.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
      if (chargeTone === token) chargeTone = null;
    };
    oscillator.start(now);
  }

  function endChargeTone(immediate = false) {
    const token = chargeTone;
    chargeTone = null;
    if (!token || !context) return;
    const now = context.currentTime;
    try {
      token.gain.gain.cancelScheduledValues(now);
      token.gain.gain.setTargetAtTime(0, now, immediate ? .006 : .035);
      token.oscillator.stop(now + (immediate ? .03 : .15));
    } catch { try { token.oscillator.stop(); } catch {} }
  }

  function flightStop(immediate = false) {
    const nodes = flightNodes;
    flightNodes = null;
    if (!nodes || !context) return;
    const now = context.currentTime;
    try {
      nodes.gain.gain.cancelScheduledValues(now);
      nodes.gain.gain.setTargetAtTime(0, now, immediate ? .006 : .055);
      nodes.source.stop(now + (immediate ? .025 : .2));
    } catch { try { nodes.source.stop(); } catch {} }
  }

  function stopAll() {
    stopMusic();
    chargeActive = false;
    endChargeTone(true);
    flightStop(true);
    for (const source of active) {
      try { source.stop(); } catch {}
    }
    active.clear();
  }

  function startMusicIfReady() {
    if (battleActive && ready()) scheduleMusic();
  }

  function unlock() {
    if (!enabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context ??= new AudioContext();
      if (context.state === 'suspended') {
        context.resume().then(() => {
          startChargeTone();
          startMusicIfReady();
        }).catch(() => {});
      } else {
        startChargeTone();
        startMusicIfReady();
      }
    } catch {}
  }

  button.onclick = () => {
    enabled = !enabled;
    try { localStorage.setItem('prisma_sound', enabled ? '1' : '0'); } catch {}
    paint();
    if (enabled) unlock();
    else stopAll();
  };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAll();
    else if (enabled) unlock();
  });
  paint();

  const playWeaponSound = (weapon, phase, special, surface = null) => {
    if (!ready()) return;
    const now = context.currentTime;
    const peak = audioPeak();
    if (phase === 'tick') {
      const pitch = 620 + (5 - special) * 90;
      voice('sine', pitch, pitch * .92, now, special === 1 ? .14 : .085, peak * .48, .006);
      return;
    }
    if (phase === 'ambience') {
      if (Object.hasOwn(ambience, surface)) playSignature(ambience[surface], now, peak, .065);
      return;
    }
    const profile = weaponProfile(weapon);
    const effect = specialProfile(special);
    if (phase === 'recovery') {
      if (effect) voice('sine', ...effect.notes, now, .2, peak * .65);
      return;
    }
    if (phase === 'impact') {
      playSignature(distinctImpacts[profile.shape], now, peak);
      if (Object.hasOwn(debrisSounds, surface)) playSignature(debrisSounds[surface], now, peak, .004);
    } else {
      const [accentStart, accentEnd, delay] = soundAccents[profile.shape];
      voice(profile.wave, profile.pitch * 1.35, profile.pitch * .67, now, .12, peak * .6);
      voice('sine', profile.pitch * accentStart, profile.pitch * accentEnd, now + delay, .105, peak * .22);
    }
    if (effect) voice('triangle', ...effect.notes, now + .025, .21, peak * .18);
  };

  playWeaponSound.chargeStart = () => {
    chargeActive = true;
    chargePower = 0;
    startChargeTone();
  };
  playWeaponSound.chargeProgress = value => {
    chargePower = Math.max(0, Math.min(100, Number(value) || 0));
    startChargeTone();
    if (!ready() || !chargeTone) return;
    const now = context.currentTime;
    const frequency = 125 + chargePower * 3.4;
    chargeTone.oscillator.frequency.cancelScheduledValues(now);
    chargeTone.oscillator.frequency.setTargetAtTime(frequency, now, .045);
    chargeTone.gain.gain.setTargetAtTime(audioPeak() * (.1 + chargePower * .00055), now, .05);
  };
  playWeaponSound.chargeEnd = fired => {
    chargeActive = false;
    if (fired && ready()) {
      const now = context.currentTime;
      const peak = audioPeak();
      voice('sine', 780, 520, now, .1, peak * .2, .008);
    }
    endChargeTone();
  };
  playWeaponSound.flightStart = (weapon, special) => {
    flightStop(true);
    if (!ready()) return;
    const shape = weaponProfile(weapon).shape;
    const filters = {
      block: ['lowpass', 560], fruit: ['bandpass', 1350], cup: ['bandpass', 720],
      prism: ['highpass', 2250], bolt: ['bandpass', 1780], cross: ['lowpass', 920],
      kite: ['bandpass', 1080], bell: ['bandpass', 1560],
    };
    const [filterType, frequency] = filters[shape] || filters.block;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise || (noise = (() => {
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * .2), context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      return buffer;
    })());
    source.loop = true;
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = shape === 'bolt' ? 1.8 : .75;
    gain.gain.setValueAtTime(.0001, context.currentTime);
    gain.gain.linearRampToValueAtTime(audioPeak() * (special === 'pow' ? .11 : .075), context.currentTime + .11);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    const nodes = {source, filter, gain};
    flightNodes = nodes;
    active.add(source);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      if (flightNodes === nodes) flightNodes = null;
    };
    source.start();
  };
  playWeaponSound.flightStop = immediate => flightStop(Boolean(immediate));
  playWeaponSound.event = name => {
    if (!ready()) return;
    const now = context.currentTime;
    const peak = audioPeak();
    const cues = {
      'pow-ready': [[720, 980], .24, .45],
      'pow-fired': [[220, 440, 660], .38, .5],
      'turn-start': [[450, 590], .16, .28],
      'game-over': [[520, 390], .24, .24],
      victory: [[520, 660, 820], .34, .4],
      defeat: [[460, 330, 220], .38, .35],
      movement: [[105, 78], .06, .13],
    };
    const [notes, duration, volume] = cues[name] || [];
    if (!notes) return;
    const rate = name === 'movement' && !touchScreen.matches ? 110 : 75;
    if (name === 'movement' && now - lastMovement < rate / 1000) return;
    if (name === 'movement') lastMovement = now;
    notes.forEach((note, index) => {
      const delay = index * (name === 'movement' ? .008 : .09);
      const peakScale = name === 'movement' ? .17 : volume;
      voice(name === 'movement' ? 'triangle' : 'sine', note, note * .96,
        now + delay, duration, peak * peakScale, .01);
    });
  };
  playWeaponSound.setBattleActive = active => {
    battleActive = Boolean(active);
    if (battleActive) {
      unlock();
      startMusicIfReady();
    } else stopAll();
  };
  return playWeaponSound;
}
