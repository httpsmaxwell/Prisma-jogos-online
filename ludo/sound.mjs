const cues = {
  roll: [[0, 255, .055, .55], [.075, 360, .065, .46], [.162, 285, .08, .55], [.285, 195, .095, .7]],
  step: [[0, 410, .09, .55]],
  turn: [[0, 305, .10, .43]],
  capture: [[0, 310, .095, .8], [.085, 168, .155, .67]],
  arrival: [[0, 392, .13, .61], [.085, 523.25, .16, .63], [.17, 659.25, .18, .55]],
  win: [[0, 392, .18, .63], [.105, 493.88, .19, .58], [.21, 587.33, .19, .61], [.315, 783.99, .27, .53]],
};

export function createSound(toggle) {
  let enabled = true;
  try { enabled = localStorage.getItem('prisma_sound') !== '0'; } catch {}
  let audio;
  const voices = new Set();
  function silence() {
    for (const voice of voices) {
      try { voice.stop(); } catch {}
    }
  }
  function unlock() {
    if (!enabled || document.hidden) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      audio ??= new Audio();
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch {}
  }
  function play(name, startDelay = 0) {
    if (!enabled || document.hidden || audio?.state !== 'running') return;
    try {
      const contract = window.PrismaFeedback?.audio;
      const peak = Math.min(contract?.maxPeak ?? .10, name === 'win' ? contract?.resultPeak ?? .08 : contract?.actionPeak ?? .05);
      const start = audio.currentTime + .015 + startDelay;
      for (const [offset, frequency, time, accent] of cues[name]) {
        const at = start + offset, oscillator = audio.createOscillator(), volume = audio.createGain();
        oscillator.type = name === 'roll' || name === 'capture' ? 'triangle' : 'sine';
        oscillator.frequency.setValueAtTime(frequency, at);
        oscillator.frequency.exponentialRampToValueAtTime(frequency * (name === 'roll' ? .66 : .91), at + time);
        volume.gain.setValueAtTime(.0001, at);
        volume.gain.exponentialRampToValueAtTime(peak * accent, at + .008);
        volume.gain.exponentialRampToValueAtTime(.0001, at + time);
        oscillator.connect(volume).connect(audio.destination);
        voices.add(oscillator);
        oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); volume.disconnect(); };
        oscillator.start(at);
        oscillator.stop(at + time + .004);
      }
    } catch {}
  }
  function refresh() { toggle.textContent = enabled ? '🔊' : '🔇'; }
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    refresh();
    if (enabled) unlock();
    else silence();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) silence(); });
  refresh();
  return {play, unlock, silence};
}
