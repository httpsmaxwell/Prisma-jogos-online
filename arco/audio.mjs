import {specialProfile, weaponProfile} from './arsenal.mjs';

const soundAccents = {
  block: [.55, .45, .035], fruit: [1.45, 1.2, .065], cup: [.7, .29, .015],
  prism: [1.5, 1.75, .045], bolt: [1.8, .55, .008], cross: [1.25, 1.65, .065],
};

export function wireArcoAudio(button) {
  const active = new Set();
  let context;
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
  function voice(wave, start, end, now, duration, peak) {
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = wave;
    tone.frequency.setValueAtTime(start, now);
    tone.frequency.exponentialRampToValueAtTime(end, now + duration);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    tone.connect(gain);
    gain.connect(context.destination);
    active.add(tone);
    tone.onended = () => { active.delete(tone); tone.disconnect(); gain.disconnect(); };
    tone.start(now);
    tone.stop(now + duration);
  }
  return (weapon, phase, special) => {
    if (!enabled || document.hidden || context?.state !== 'running') return;
    const profile = weaponProfile(weapon);
    const now = context.currentTime;
    const impact = phase === 'impact';
    const peak = window.PrismaFeedback?.audio?.actionPeak ?? .05;
    const [accentStart, accentEnd, delay] = soundAccents[profile.shape];
    voice(profile.wave, impact ? profile.pitch : profile.pitch * 1.35,
      impact ? profile.end : profile.pitch * .67, now, impact ? profile.length : .12, peak * .6);
    voice('sine', profile.pitch * accentStart, profile.pitch * accentEnd, now + delay, .105, peak * .22);
    const effect = specialProfile(special);
    if (effect && !impact) voice('triangle', ...effect.notes, now + .025, .21, peak * .18);
  };
}
