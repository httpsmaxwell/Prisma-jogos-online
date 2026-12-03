// Sons (sintetizados, sem arquivos) e efeitos visuais da mesa.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let enabled = true;
try { enabled = localStorage.getItem('blackjack_sound') !== '0'; } catch {}

export const soundOn = () => enabled;
export function toggleSound() {
  enabled = !enabled;
  try { localStorage.setItem('blackjack_sound',enabled ? '1' : '0'); } catch {}
  return enabled;
}

const cues = {
  deal:'slide', flip:'reveal', stand:'click', turn:'turn', bust:'miss',
  win:'win', blackjack:'win', loss:'miss', tie:'draw', click:'click',
};

export function play(name, delay = 0) {
  if (enabled && cues[name]) window.PrismaFX?.sound(cues[name], delay);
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
