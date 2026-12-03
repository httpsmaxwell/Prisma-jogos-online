// Sons (sintetizados, sem arquivos) e efeitos visuais da mesa.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let audio, noise;
let enabled = true;
try { enabled = localStorage.getItem('blackjack_sound') !== '0'; } catch {}

export const soundOn = () => enabled;
export function toggleSound() {
  enabled = !enabled;
  try { localStorage.setItem('blackjack_sound',enabled ? '1' : '0'); } catch {}
  return enabled;
}

function context() {
  audio ||= new AudioContext();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
  return audio;
}

function envelope(ac, at, length, peak) {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(.0001,at);
  gain.gain.exponentialRampToValueAtTime(peak,at + .008);
  gain.gain.exponentialRampToValueAtTime(.0001,at + length);
  gain.connect(ac.destination);
  return gain;
}

function note(frequency, delay = 0, length = .14, type = 'triangle', peak = .12) {
  const ac = context(), at = ac.currentTime + delay;
  const tone = ac.createOscillator();
  tone.type = type;
  tone.frequency.value = frequency;
  tone.connect(envelope(ac,at,length,peak));
  tone.start(at);
  tone.stop(at + length);
}

// Ruído filtrado, parecido com uma carta deslizando no feltro.
function swish(delay = 0, frequency = 2600, length = .09) {
  const ac = context(), at = ac.currentTime + delay;
  if (!noise) {
    noise = ac.createBuffer(1,ac.sampleRate / 4,ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = ac.createBufferSource(), filter = ac.createBiquadFilter();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  source.connect(filter).connect(envelope(ac,at,length,.22));
  source.start(at);
  source.stop(at + length);
}

const SOUNDS = {
  deal: delay => {
    swish(delay,3100,.085);
    note(185,delay + .052,.075,'triangle',.065);
  },
  flip: delay => {
    swish(delay,1650,.12);
    note(430,delay + .044,.09,'triangle',.065);
    note(645,delay + .062,.11,'sine',.04);
  },
  stand: () => { note(310,0,.09,'triangle',.07); note(232,.055,.13,'sine',.08); },
  turn: delay => { note(660,delay,.09,'sine',.08); note(880,delay + .09,.12,'sine',.08); },
  bust: delay => { note(164,delay,.14,'triangle',.09); note(110,delay + .09,.24,'triangle',.07); },
  win: () => [523,659,784,1047].forEach((f,i) => note(f,i * .09,.22)),
  blackjack: () => [523,659,784,1047,1319,1568].forEach((f,i) => note(f,i * .075,.28)),
  loss: () => [392,330,262].forEach((f,i) => note(f,i * .15,.26,'sine')),
  tie: () => { note(440,0,.16,'sine'); note(440,.18,.2,'sine'); },
  click: () => note(520,0,.08,'sine'),
};

export function play(name, delay = 0) {
  if (!enabled || navigator.userActivation?.hasBeenActive === false) return;
  try { SOUNDS[name](delay); } catch {}
}

export function buzz(pattern) {
  if (enabled) navigator.vibrate?.(pattern);
}

let frame = 0;
export function stopConfetti() {
  cancelAnimationFrame(frame);
  document.getElementById('fx')?.remove();
}

export function confetti(amount = 90) {
  if (calm()) return;
  stopConfetti();
  const canvas = document.createElement('canvas');
  canvas.id = 'fx';
  canvas.setAttribute('aria-hidden','true');
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  document.body.append(canvas);
  const paint = canvas.getContext('2d');
  const colors = ['#2563eb','#dc2626','#f59e0b','#16a34a','#a855f7'];
  const pieces = Array.from({length:amount},(_,i) => ({
    x:canvas.width / 2, y:canvas.height * .4,
    vx:(Math.random() - .5) * 11, vy:-3 - Math.random() * 9,
    size:5 + Math.random() * 6, angle:Math.random() * 6, color:colors[i % colors.length],
    glyph:i % 6 === 0 ? ['♠','♥','♦','♣'][(i / 6) % 4] : '',
  }));
  const began = performance.now();
  function tick(now) {
    const age = now - began;
    if (age > 1900 || calm()) { canvas.remove(); return; }
    paint.clearRect(0,0,canvas.width,canvas.height);
    paint.globalAlpha = Math.min(1,(1900 - age) / 500);
    for (const piece of pieces) {
      piece.x += piece.vx;
      piece.y += piece.vy;
      piece.vy += .25;
      piece.vx *= .985;
      piece.angle += .12;
      paint.save();
      paint.translate(piece.x,piece.y);
      paint.rotate(piece.angle);
      paint.fillStyle = piece.color;
      if (piece.glyph) {
        paint.font = `${piece.size * 2.4}px system-ui`;
        paint.fillText(piece.glyph,0,0);
      } else paint.fillRect(-piece.size / 2,-piece.size / 4,piece.size,piece.size / 2);
      paint.restore();
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}
