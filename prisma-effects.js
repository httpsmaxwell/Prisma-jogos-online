(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let context;
  let output;
  let noise;
  let activeBursts = 0;

  const tones = {
    place: [[230, 176, 0, .092, .16, 'sine']],
    slide: [],
    capture: [[215, 136, 0, .13, .18, 'sine']],
    reveal: [],
    match: [[330, 330, 0, .16, .11, 'sine'], [440, 440, .035, .19, .08, 'sine']],
    miss: [],
    hit: [[178, 103, 0, .17, .19, 'sine']],
    water: [[275, 180, 0, .10, .055, 'sine']],
    win: [[330, 330, 0, .25, .12, 'sine'], [416, 416, .045, .27, .10, 'sine'], [494, 494, .09, .29, .09, 'sine']],
    draw: [[294, 294, 0, .19, .09, 'sine']],
    turn: [[370, 370, 0, .11, .075, 'sine']],
    click: [],
  };
  const textures = {
    place:[1000,.047,.16], slide:[1250,.065,.15], capture:[920,.085,.21],
    reveal:[2100,.074,.20], miss:[720,.052,.105], hit:[410,.13,.21],
    water:[1450,.13,.16], click:[1350,.035,.12],
  };

  function envelope(audio, start, length, peak) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    return gain;
  }

  function sound(name, delay = 0) {
    const notes = tones[name];
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!notes || !Audio || navigator.userActivation?.hasBeenActive === false) return;
    try {
      context ||= new Audio();
      if (!output) {
        output = context.createGain();
        output.gain.value = .44;
        output.connect(context.destination);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
      const at = context.currentTime + .008 + delay;
      for (const [from, to, delay, length, peak, type] of notes) {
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
      if (textures[name]) {
        const [frequency, length, peak] = textures[name];
        if (!noise) {
          noise = context.createBuffer(1, Math.ceil(context.sampleRate / 3), context.sampleRate);
          const samples = noise.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        const source = context.createBufferSource();
        const filter = context.createBiquadFilter();
        const gain = envelope(context, at, length, peak);
        source.buffer = noise;
        filter.type = 'bandpass';
        filter.frequency.value = frequency;
        source.connect(filter).connect(gain).connect(output);
        source.start(at);
        source.stop(at + length);
        source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
      }
    } catch {}
  }

  const bursts = {spark:[4,27,260], reveal:[4,25,260], impact:[5,37,300], win:[10,73,610]};

  function hit(element, {color = 'var(--p1, #5472e8)', kind = 'spark'} = {}) {
    if (kind === 'soft') return;
    if (!element?.isConnected || motion.matches || activeBursts >= 6 || !Element.prototype.animate) return;
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const [count, reach, duration] = bursts[kind] || bursts.spark;
    const burst = document.createElement('div');
    burst.className = 'prisma-burst';
    burst.setAttribute('aria-hidden', 'true');
    burst.style.cssText = `left:${rect.left + rect.width / 2}px;top:${rect.top + rect.height / 2}px`;
    burst.style.setProperty('--burst-color', color);
    document.body.append(burst);
    activeBursts++;
    for (let i = 0; i < count; i++) {
      const mote = document.createElement('i');
      mote.className = 'prisma-mote';
      const angle = (i + Math.random() * .6) * Math.PI * 2 / count;
      const distance = reach * (.45 + Math.random() * .55);
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance;
      burst.append(mote);
      mote.animate([
        {transform:'scale(.4)', opacity:0},
        {transform:`translate(${x * .46}px,${y * .46}px) rotate(32deg) scale(1.2)`, opacity:1, offset:.23},
        {transform:`translate(${x}px,${y + 15}px) rotate(110deg) scale(.2)`, opacity:0},
      ], {duration, easing:'cubic-bezier(.19,.71,.34,1)'});
    }
    setTimeout(() => { burst.remove(); activeBursts--; }, duration);
  }

  const entrances = new WeakMap();
  function enter(element) {
    if (!element?.animate || motion.matches) return;
    entrances.get(element)?.cancel();
    const animation = element.animate([
        {opacity:.85, transform:'translateY(6px)'},
      {opacity:1, transform:'none'},
    ], {duration:310, easing:'cubic-bezier(.19,.76,.28,1)'});
    entrances.set(element, animation);
  }

  window.PrismaFX = Object.freeze({hit, enter, sound});
})();
