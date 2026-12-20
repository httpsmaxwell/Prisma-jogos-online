const instruments = {
  cue: {frequency:430, duration:.055, noise:1450, weight:.54},
  ball: {frequency:1040, duration:.043, noise:2700, weight:.52},
  rail: {frequency:145, duration:.095, noise:750, weight:.45},
  pocket: {frequency:105, duration:.15, noise:460, weight:.58},
  foul: {frequency:170, duration:.18, noise:340, weight:.34},
  win: {frequency:523.25, duration:.26, noise:820, weight:.5},
};

export function createPoolSound(toggle) {
  let enabled = true;
  try { enabled = localStorage.getItem('prisma_sound') !== '0'; } catch {}
  let audio, master, texture;
  const sources = new Set();
  const last = new Map();
  const refresh = () => { toggle.textContent = enabled ? '🔊' : '🔇'; };

  function silence() {
    for (const source of sources) {
      try { source.stop(); } catch {}
    }
  }

  function unlock() {
    if (!enabled || document.hidden) return;
    try {
      if (!audio) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        audio = new Audio();
        master = audio.createDynamicsCompressor();
        master.threshold.value = -25;
        master.ratio.value = 4;
        master.connect(audio.destination);
        texture = audio.createBuffer(1,Math.ceil(audio.sampleRate * .27),audio.sampleRate);
        const data = texture.getChannelData(0);
        for (let index=0;index<data.length;index++) data[index] = Math.random() * 2 - 1;
      }
      if (audio.state === 'suspended') void audio.resume().catch(()=>{});
    } catch {}
  }

  function play(name,strength = 1) {
    if (!enabled || document.hidden || audio?.state !== 'running' || !master || !texture) return;
    const now = audio.currentTime;
    if (now - (last.get(name) ?? -Infinity) < (name === 'ball' ? .024 : .045)) return;
    last.set(name,now);
    const instrument = instruments[name];
    const start = now + .012;
    const end = start + instrument.duration;
    const prefs = window.PrismaFeedback?.audio;
    const level = Math.min(prefs?.maxPeak ?? .10,name === 'win' ? prefs?.resultPeak ?? .08 : prefs?.actionPeak ?? .05);
    const peak = level * instrument.weight * (.3 + Math.min(1,strength) * .7);
    const source = audio.createOscillator(), strike = audio.createBufferSource();
    const grain = audio.createBiquadFilter(), envelope = audio.createGain(), noise = audio.createGain();
    source.type = name === 'ball' || name === 'cue' ? 'triangle' : 'sine';
    source.frequency.setValueAtTime(instrument.frequency * (.9 + .1 * strength),start);
    source.frequency.exponentialRampToValueAtTime(instrument.frequency * (name === 'pocket' ? .57 : .78),end);
    strike.buffer = texture;
    grain.type = 'bandpass';
    grain.frequency.value = instrument.noise;
    grain.Q.value = name === 'ball' ? .9 : .58;
    noise.gain.value = name === 'win' ? .07 : .48;
    envelope.gain.setValueAtTime(.0001,start);
    envelope.gain.exponentialRampToValueAtTime(peak,start + .006);
    envelope.gain.exponentialRampToValueAtTime(.0001,end);
    source.connect(envelope);
    strike.connect(grain).connect(noise).connect(envelope);
    envelope.connect(master);
    sources.add(source);
    sources.add(strike);
    strike.onended = () => {sources.delete(strike);strike.disconnect();grain.disconnect();noise.disconnect();};
    source.onended = () => {sources.delete(source);source.disconnect();envelope.disconnect();};
    source.start(start);
    strike.start(start);
    source.stop(end);
    strike.stop(end);
  }

  toggle.addEventListener('click',()=>{
    enabled = !enabled;
    refresh();
    if (enabled) unlock();
    else silence();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden) silence();});
  refresh();
  return {play,unlock,silence};
}
