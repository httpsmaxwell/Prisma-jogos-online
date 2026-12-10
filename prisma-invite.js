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

  function watchLoadingMessages() {
    const messages = ['connection-status', 'invite-status', 'network-status', 'lobby-status-join', 'lobby-status', 'room-status', 'room-badge'];
    const pending = /^(Abrindo|Carregando|Criando|Conectando|Entrando|Reconectando|Registrando sala|Restaurando sua sala|Preparando (a conexão|a sala)|Recuperando (a sala|sua identificação))/i;
    for (const id of messages) {
      const message = document.getElementById(id);
      if (!message) continue;
      // Um status pode conter outro status. Animar somente o texto interno.
      if (messages.some(other => other !== id && message.querySelector('#' + other))) continue;
      const update = () => {
        const loading = pending.test(message.textContent.trim());
        message.classList.toggle('prisma-loading-status', loading);
        message.setAttribute('aria-busy', String(loading));
      };
      new MutationObserver(update).observe(message, {childList: true, characterData: true, subtree: true});
      update();
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchLoadingMessages, {once: true});
  } else {
    watchLoadingMessages();
  }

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
    loader.innerHTML = '<svg class="prisma-loading-mark" viewBox="0 0 120 100" fill="none" aria-hidden="true"><path class="prisma-loading-outline" d="M50 14 84 78H16Z" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path class="prisma-loading-beam prisma-loading-beam-blue" d="M75 48 110 34"/><path class="prisma-loading-beam prisma-loading-beam-yellow" d="M79 56h31"/><path class="prisma-loading-beam prisma-loading-beam-red" d="m83 64 27 14"/><path d="m4 49 24 7" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg><span>Abrindo convite…</span>';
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
