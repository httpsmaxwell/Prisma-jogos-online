(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let context;
  let output;
  let noise;
  let activeBursts = 0;
  const profile = document.currentScript?.dataset.game;
  const bank = window.PrismaSoundbanks?.[profile];

  function envelope(audio, start, length, peak) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    return gain;
  }

  function sound(name, delay = 0) {
    const cue = bank?.[name];
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!cue || !Audio || navigator.userActivation?.hasBeenActive === false) return;
    try {
      context ||= new Audio();
      if (!output) {
        output = context.createGain();
        output.gain.value = .54;
        output.connect(context.destination);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
      const at = context.currentTime + .008 + delay;
      for (const [from, to, delay, length, peak, type] of cue.notes) {
        const start = at + delay;
        const voice = context.createOscillator();
        const gain = envelope(context, start, length, peak);
        voice.type = type;
        voice.frequency.setValueAtTime(from, start);
        voice.frequency.exponentialRampToValueAtTime(to, start + length);
        voice.connect(gain).connect(output);
        voice.start(start);
        voice.stop(start + length);
        voice.onended = () => { voice.disconnect(); gain.disconnect(); };
      }
      for (const [frequency, length, peak, q, offset] of cue.textures) {
        const start = at + offset;
        if (!noise) {
          noise = context.createBuffer(1, Math.ceil(context.sampleRate / 2), context.sampleRate);
          const samples = noise.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        const source = context.createBufferSource();
        const filter = context.createBiquadFilter();
        const gain = envelope(context, start, length, peak);
        source.buffer = noise;
        filter.type = 'bandpass';
        filter.frequency.value = frequency;
        filter.Q.value = q;
        source.connect(filter).connect(gain).connect(output);
        source.start(start, Math.random() * Math.max(0, noise.duration - length));
        source.stop(start + length);
        source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
      }
    } catch {}
  }

  const bursts = {
    soft:[0,0,180], spark:[6,31,320], reveal:[0,0,300], impact:[8,45,420],
    water:[5,29,360], explosion:[17,76,680], win:[16,93,740],
  };

  function hit(element, {color = 'var(--p1, #5472e8)', kind = 'spark'} = {}) {
    if (!element?.isConnected || motion.matches || activeBursts >= 8 || !Element.prototype.animate) return;
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const [count, reach, duration] = bursts[kind] || bursts.spark;
    const burst = document.createElement('div');
    burst.className = 'prisma-burst';
    burst.setAttribute('aria-hidden', 'true');
    burst.dataset.kind = kind;
    burst.dataset.game = profile || '';
    burst.style.left = `${rect.left + rect.width / 2}px`;
    burst.style.top = `${rect.top + rect.height / 2}px`;
    burst.style.setProperty('--burst-color', color);
    burst.style.setProperty('--impact-width', `${Math.min(rect.width, 160)}px`);
    burst.style.setProperty('--impact-height', `${Math.min(rect.height, 100)}px`);
    burst.style.setProperty('--impact-duration', `${duration}ms`);
    const surface = document.createElement('i');
    surface.className = 'prisma-impact-surface';
    burst.append(surface);
    document.body.append(burst);
    activeBursts++;
    for (let i = 0; i < count; i++) {
      const mote = document.createElement('i');
      mote.className = 'prisma-mote';
      if (kind === 'explosion' && i % 3 === 0) mote.classList.add('ember');
      const angle = (i + Math.random() * .6) * Math.PI * 2 / count;
      const distance = reach * (.45 + Math.random() * .55);
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance * (kind === 'water' ? .38 : 1);
      const fall = kind === 'explosion' ? 32 : 12;
      burst.append(mote);
      mote.animate([
        {transform:'scale(.4)', opacity:0},
        {transform:`translate(${x * .46}px,${y * .46}px) rotate(${angle}rad) scale(1.2)`, opacity:.85, offset:.23},
        {transform:`translate(${x}px,${y + fall}px) rotate(110deg) scale(.2)`, opacity:0},
      ], {duration, easing:'cubic-bezier(.19,.71,.34,1)'});
    }
    setTimeout(() => { burst.remove(); activeBursts--; }, duration);
  }

  const entrances = new WeakMap();
  function enter(element) {
    if (!element?.animate || motion.matches) return;
    entrances.get(element)?.cancel();
    const animation = element.animate([
      {opacity:.28, transform:'translateY(12px)', clipPath:'inset(0 0 7% 0 round 16px)'},
      {opacity:1, transform:'none', clipPath:'inset(0 round 0px)'},
    ], {duration:380, easing:'cubic-bezier(.19,.76,.28,1)'});
    entrances.set(element, animation);
  }

  window.PrismaFX = Object.freeze({hit, enter, sound});
})();
