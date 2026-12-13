/* A abertura depende somente das capas iniciais, nunca da conexão de salas. */
(() => {
  const opening = window.prismaHomeOpening;
  if (!opening || opening.done) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const animations = [];
  let revealTimer;
  const stopAnimations = () => animations.splice(0).forEach(animation => animation.cancel());
  const skipOpening = () => {
    clearTimeout(revealTimer);
    opening.finish();
    stopAnimations();
  };

  function reveal() {
    if (!opening.finish()) return;
    if (reducedMotion.matches || document.hidden || typeof Element.prototype.animate !== 'function') return;

    const elements = document.querySelectorAll('main > header, main > .bar, .party-entry, #pick-random-btn, #games > .game');
    let cardIndex = 0;
    for (const element of elements) {
      const isCard = element.classList.contains('game');
      const index = isCard ? cardIndex++ : 0;
      const direction = index % 2 ? 1 : -1;
      // Um pequeno salto coordenado, sem apagar nomes nem prolongar o loader.
      const frames = isCard ? [
        { transform: `translateY(28px) scale(.94) rotate(${direction * 1.4}deg)`, offset: 0, easing: 'cubic-bezier(.16,.8,.25,1)' },
        { transform: `translateY(-3px) scale(1.012) rotate(${direction * -.15}deg)`, offset: .72, easing: 'cubic-bezier(.22,1,.36,1)' },
        { transform: 'translateY(0) scale(1) rotate(0deg)', offset: 1 }
      ] : [{ transform: 'translateY(6px)' }, { transform: 'translateY(0)' }];
      animations.push(element.animate(frames, {
        duration: isCard ? 760 : 180,
        delay: isCard ? Math.min(index, 7) * 55 : 0,
        fill: 'backwards',
        easing: isCard ? 'linear' : 'cubic-bezier(.22,1,.36,1)'
      }));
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
  document.addEventListener('pointerdown', skipOpening, { once: true, capture: true });
  document.addEventListener('keydown', skipOpening, { once: true, capture: true });
  reducedMotion.addEventListener('change', event => {
    if (event.matches) skipOpening();
  });
  addEventListener('pagehide', skipOpening, { once: true });
})();
