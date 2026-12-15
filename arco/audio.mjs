import {specialProfile, weaponProfile} from './arsenal.mjs';

const soundAccents = {
  block: [.55, .45, .035], fruit: [1.45, 1.2, .065], cup: [.7, .29, .015],
  prism: [1.5, 1.75, .045], bolt: [1.8, .55, .008], cross: [1.25, 1.65, .065],
  kite: [1.33, .86, .055], bell: [1.5, 1.48, .02],
};
const impactTextures = {
  block: [390, .18], fruit: [1300, .075], cup: [550, .065],
  prism: [2100, .11], bolt: [3300, .12], cross: [1050, .045],
  kite: [1460, .07], bell: [2500, .04],
};

const distinctImpacts = {
  block: {
    tones: [
      ['triangle', 195, 112, 0, .105, .46, .006],
      ['triangle', 680, 380, .008, .041, .2, .003],
    ],
    texture: ['lowpass', 1050, .075, .16],
  },
  cup: {
    tones: [
      ['sine', 180, 350, 0, .095, .3, .013],
      ['triangle', 620, 220, .1, .092, .4, .004],
    ],
    texture: ['bandpass', 980, .038, .12, .097],
  },
  bell: {
    tones: [
      ['sine', 790, 778, 0, .31, .48, .005],
      ['sine', 1585, 1560, .082, .205, .34, .004],
    ],
  },
};

export function wireArcoAudio(button) {
  const active = new Set();
  let context;
  let noise;
  let enabled = true;
  try { enabled = localStorage.getItem('prisma_sound') !== '0'; } catch {}
  const paint = () => {
    button.textContent = enabled ? '🔊' : '🔇';
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Desativar som do jogo' : 'Ativar som do jogo');
  };
  const unlock = () => {
    if (!enabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context ??= new AudioContext();
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {}
  };
  const stop = () => {
    for (const source of active) {
      try { source.stop(); } catch {}
    }
    active.clear();
  };
  button.onclick = () => {
    enabled = !enabled;
    paint();
    if (enabled) unlock();
    else stop();
  };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  paint();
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
  function texture(type, frequency, duration, time, peak) {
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
    gain.gain.setValueAtTime(peak, time);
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
  return (weapon, phase, special) => {
    if (!enabled || document.hidden || context?.state !== 'running') return;
    const profile = weaponProfile(weapon);
    const now = context.currentTime;
    const impact = phase === 'impact';
    const peak = window.PrismaFeedback?.audio?.actionPeak ?? .05;
    const effect = specialProfile(special);
    if (phase === 'recovery') {
      if (effect) voice('sine', ...effect.notes, now, .2, peak * .65);
      return;
    }
    const signature = impact ? distinctImpacts[profile.shape] : null;
    if (signature) {
      for (const [wave, start, end, delay, duration, level, attack] of signature.tones) {
        voice(wave, start, end, now + delay, duration, peak * level, attack);
      }
      if (signature.texture) {
        const [type, frequency, duration, level, delay = 0] = signature.texture;
        texture(type, frequency, duration, now + delay, peak * level);
      }
    } else {
      const [accentStart, accentEnd, delay] = soundAccents[profile.shape];
      voice(profile.wave, impact ? profile.pitch : profile.pitch * 1.35,
        impact ? profile.end : profile.pitch * .67, now, impact ? profile.length : .12, peak * .6);
      voice('sine', profile.pitch * accentStart, profile.pitch * accentEnd, now + delay, .105, peak * .22);
      if (impact) {
        const [frequency, duration] = impactTextures[profile.shape];
        texture('lowpass', frequency, duration, now, peak * .16);
      }
    }
    if (effect) voice('triangle', ...effect.notes, now + .025, .21, peak * .18);
  };
}
