/* A abertura depende somente das capas iniciais, nunca da conexão de salas. */
(() => {
  const opening = window.prismaHomeOpening;
  if (!opening || opening.done) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const animations = [];
  let revealTimer;
  const stopAnimations = () => animations.splice(0).forEach(animation => animation.cancel());

  function reveal() {
    if (!opening.finish()) return;
    if (reducedMotion.matches || document.hidden || typeof Element.prototype.animate !== 'function') return;

    const elements = document.querySelectorAll('main > header, main > .bar, .party-entry, #pick-random-btn, #games > .game');
    let cardIndex = 0;
    for (const element of elements) {
      const isCard = element.classList.contains('game');
      const delay = isCard ? 100 + Math.min(cardIndex++, 6) * 40 : 0;
      animations.push(element.animate([
        { opacity: .7, transform: `translateY(${isCard ? 14 : 6}px)` },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: isCard ? 380 : 180, delay, fill: 'backwards', easing: 'cubic-bezier(.22,1,.36,1)' }));
    }
  }

  // Não esperar imagens com loading="lazy" que estão fora da primeira tela.
  const covers = [...document.querySelectorAll('#games .cover-art img')].filter(image => {
    const rect = image.getBoundingClientRect();
    return rect.top < innerHeight && rect.bottom > 0;
  });
  const ready = covers.map(image => {
    image.loading = 'eager';
    if (typeof image.decode === 'function') return image.decode().catch(() => {});
    if (image.complete) return Promise.resolve();
    return new Promise(resolve => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  });

  if (reducedMotion.matches) {
    reveal();
  } else {
    Promise.allSettled(ready).then(() => {
      if (opening.done) return;
      revealTimer = setTimeout(reveal, Math.max(0, 450 - (performance.now() - opening.started)));
    });
  }

  // Qualquer interação fica imediata; voltar de uma partida não repete a abertura.
  document.addEventListener('pointerdown', stopAnimations, { once: true, capture: true });
  document.addEventListener('keydown', stopAnimations, { once: true, capture: true });
  reducedMotion.addEventListener('change', event => {
    if (event.matches) { clearTimeout(revealTimer); opening.finish(); stopAnimations(); }
  });
  addEventListener('pagehide', () => {
    clearTimeout(revealTimer);
    opening.finish();
    stopAnimations();
  }, { once: true });
})();
