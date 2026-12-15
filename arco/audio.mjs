import {weaponProfile} from './arsenal.mjs';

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
  return (weapon, phase) => {
    if (!enabled || document.hidden || context?.state !== 'running') return;
    const profile = weaponProfile(weapon);
    const now = context.currentTime;
    const impact = phase === 'impact';
    const duration = impact ? profile.length : .12;
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = profile.wave;
    tone.frequency.setValueAtTime(impact ? profile.pitch : profile.pitch * 1.35, now);
    tone.frequency.exponentialRampToValueAtTime(impact ? profile.end : profile.pitch * .67, now + duration);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(window.PrismaFeedback?.audio?.actionPeak ?? .05, now + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    tone.connect(gain);
    gain.connect(context.destination);
    active.add(tone);
    tone.onended = () => { active.delete(tone); tone.disconnect(); gain.disconnect(); };
    tone.start(now);
    tone.stop(now + duration);
  };
}
