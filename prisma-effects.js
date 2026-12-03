(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let context;
  let output;
  let noise;
  let activeBursts = 0;

  const tones = {
    place: [[240, 95, 0, .13, .18, 'triangle'], [510, 255, .018, .08, .06, 'sine']],
    slide: [[390, 245, 0, .11, .09, 'sine']],
    capture: [[170, 65, 0, .19, .23, 'triangle'], [720, 360, .025, .12, .10, 'triangle']],
    reveal: [[420, 640, 0, .11, .10, 'sine']],
    match: [[523, 523, 0, .23, .12, 'sine'], [784, 784, .075, .29, .11, 'triangle']],
    miss: [[325, 205, 0, .20, .10, 'sine']],
    hit: [[120, 42, 0, .30, .34, 'triangle'], [330, 90, .015, .14, .13, 'triangle']],
    water: [[300, 105, 0, .25, .17, 'sine'], [540, 310, .055, .12, .07, 'sine']],
    win: [[392, 392, 0, .34, .10, 'triangle'], [523, 523, .078, .35, .10, 'sine'], [659, 659, .16, .42, .13, 'triangle'], [784, 784, .245, .48, .14, 'sine']],
    draw: [[392, 392, 0, .25, .11, 'sine'], [330, 330, .12, .28, .11, 'sine']],
    turn: [[480, 540, 0, .12, .08, 'sine'], [680, 715, .08, .15, .07, 'sine']],
    click: [[480, 310, 0, .073, .07, 'sine']],
  };
  const textures = {slide:[1800,.075,.11], reveal:[3100,.090,.18], hit:[420,.24,.28], water:[1150,.21,.22], capture:[1800,.12,.13]};

  function envelope(audio, start, length, peak) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    return gain;
  }

  function sound(name) {
    const notes = tones[name];
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!notes || !Audio || navigator.userActivation?.hasBeenActive === false) return;
    try {
      context ||= new Audio();
      if (!output) {
        output = context.createDynamicsCompressor();
        output.connect(context.destination);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
      const at = context.currentTime + .008;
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

  const bursts = {
    soft:[4,24,260], spark:[8,48,420], reveal:[10,55,500], impact:[13,66,540], win:[20,115,920],
  };

  function hit(element, {color = 'var(--p1, #5472e8)', kind = 'spark'} = {}) {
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
    const ring = document.createElement('i');
    ring.className = 'prisma-burst-ring';
    burst.append(ring);
    ring.animate([
      {transform:'translate(-50%,-50%) scale(.35)',opacity:.85},
      {transform:'translate(-50%,-50%) scale(3.4)',opacity:0},
    ], {duration: duration * .72, easing:'cubic-bezier(.16,.76,.34,1)'});
    for (let i = 0; i < count; i++) {
      const mote = document.createElement('i');
      mote.className = i % 3 === 0 ? 'prisma-mote prism' : 'prisma-mote';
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
      {opacity:.25, transform:'perspective(1000px) translateY(9px) rotateX(-1.8deg) scale(.992)'},
      {opacity:1, transform:'none'},
    ], {duration:310, easing:'cubic-bezier(.19,.76,.28,1)'});
    entrances.set(element, animation);
  }

  window.PrismaFX = Object.freeze({hit, enter, sound});
})();
