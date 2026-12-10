/* Guarda o primeiro toque enquanto os módulos do jogo terminam de carregar. */
(() => {
  let ready = false;
  let replaying = false;
  let pending = null;

  const style = document.createElement('style');
  style.textContent = '.prisma-click-pending{opacity:.72;cursor:progress}';
  document.head.append(style);

  document.addEventListener('click', event => {
    if (ready || replaying) return;
    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
    const button = target?.closest('button');
    if (!button || button.disabled) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    if (pending) return;
    pending = button;
    button.classList.add('prisma-click-pending');
    button.setAttribute('aria-busy', 'true');
  }, true);

  document.addEventListener('DOMContentLoaded', () => {
    ready = true;
    const button = pending;
    pending = null;
    if (!button?.isConnected || button.disabled) return;

    button.classList.remove('prisma-click-pending');
    button.removeAttribute('aria-busy');
    setTimeout(() => {
      if (!button.isConnected || button.disabled) return;
      replaying = true;
      try {
        button.click();
      } finally {
        replaying = false;
      }
    }, 0);
  }, { once: true });

  addEventListener('pageshow', event => {
    if (event.persisted) ready = true;
  });
})();
