(() => {
  async function share({url, title, text, copy}) {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({url, title, text});
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    return copy(url);
  }

  window.PrismaInvite = {share};

  const prefix = document.currentScript?.dataset.roomPrefix;
  if (!prefix || !new RegExp(`^#${prefix}-[a-z0-9]{7}$`, 'i').test(location.hash)) return;

  const root = document.documentElement;
  root.classList.add('prisma-invite-loading');
  let loader;
  let finished = false;

  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(showTimer);
    clearTimeout(deadline);
    root.classList.remove('prisma-invite-loading');
    loader?.remove();
  }

  const showTimer = setTimeout(() => {
    if (finished || !document.body) return;
    loader = document.createElement('div');
    loader.className = 'prisma-invite-loader';
    loader.setAttribute('role', 'status');
    loader.textContent = 'Abrindo convite…';
    document.body.append(loader);
  }, 160);
  const deadline = setTimeout(finish, 6000);

  // Os scripts do jogo selecionam a tela de destino antes deste evento.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', finish, {once: true});
  } else {
    finish();
  }
})();
