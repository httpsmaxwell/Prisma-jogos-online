/* Tela local de passagem do aparelho. Não armazena nem transmite dados de partida. */
(() => {
  function create({root = document.querySelector('main'), onLock = () => {}, onReveal = () => {}, onExit = () => {}} = {}) {
    const dialog = document.createElement('dialog');
    dialog.className = 'pp-dialog';
    const card = document.createElement('div');
    card.className = 'pp-card';
    const icon = document.createElement('span');
    icon.className = 'pp-icon';
    icon.textContent = '▣';
    icon.setAttribute('aria-hidden','true');
    const title = document.createElement('h2');
    title.id = 'pp-title';
    title.textContent = 'Passe o aparelho';
    const player = document.createElement('p');
    player.className = 'pp-player';
    const hint = document.createElement('p');
    hint.className = 'pp-hint';
    hint.textContent = 'Entregue o aparelho à pessoa indicada. Só confirme quando estiver com ele em mãos.';
    const reveal = document.createElement('button');
    reveal.type = 'button';
    const exit = document.createElement('button');
    exit.className = 'sec';
    exit.type = 'button';
    exit.textContent = 'Sair para o menu';
    const note = document.createElement('p');
    note.className = 'pp-note';
    note.textContent = 'Ao sair do aplicativo ou trocar de janela, esta proteção volta a aparecer.';
    card.append(icon,title,player,hint,reveal,exit,note);
    dialog.append(card);
    dialog.setAttribute('aria-labelledby',title.id);
    let context = null, authorized = false;
    let previousAria, previousInert;
    function mask() {
      document.documentElement.classList.add('prisma-private-locked');
      if (root && previousAria === undefined) {
        previousAria = root.getAttribute('aria-hidden');
        previousInert = root.inert;
        root.setAttribute('aria-hidden','true');
        root.inert = true;
      }
    }
    function unmask() {
      document.documentElement.classList.remove('prisma-private-locked');
      if (root && previousAria !== undefined) {
        if (previousAria === null) root.removeAttribute('aria-hidden');
        else root.setAttribute('aria-hidden',previousAria);
        root.inert = previousInert;
        previousAria = undefined;
      }
    }
    function present() {
      if (!context || authorized || document.hidden || !document.body) return;
      if (!dialog.isConnected) document.body.append(dialog);
      // pagehide can run after the document ceased being fully active; the mask remains until pageshow.
      try { if (!dialog.open) dialog.showModal(); } catch {}
    }
    function lock() {
      if (!context) return;
      authorized = false;
      mask();
      onLock();
      player.textContent = 'Agora é com ' + context.player;
      reveal.textContent = 'Sou ' + context.player + ' · ' + context.action;
      present();
    }
    function protect(next) {
      if (!context || context.key !== next.key) {
        context = {...next};
        lock();
      } else context = {...next};
      return authorized;
    }
    function release() {
      context = null;
      authorized = false;
      if (dialog.open) dialog.close();
      unmask();
    }
    reveal.onclick = () => {
      if (!context || document.hidden) return;
      // Continue rendering under the opaque mask, then expose only the confirmed player's view.
      authorized = true;
      onReveal();
      if (!authorized || !context) return;
      dialog.close();
      unmask();
      root?.querySelector(context.focus || '[data-privacy-focus]:not(:disabled)')?.focus();
    };
    exit.onclick = () => { release(); onExit(); };
    dialog.addEventListener('cancel',event => event.preventDefault());
    dialog.addEventListener('close',() => {
      if (context && !authorized) queueMicrotask(present);
    });
    addEventListener('blur',lock);
    addEventListener('pagehide',lock);
    document.addEventListener('visibilitychange',() => { if (document.hidden) lock(); else present(); });
    addEventListener('pageshow',present);
    addEventListener('focus',present);
    return {protect, release, lock, get locked() { return !!context && !authorized; }};
  }
  window.PrismaPrivacy = {create};
})();
