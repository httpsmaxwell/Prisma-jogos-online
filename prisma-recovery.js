(() => {
  const prefixes = ['naval','connect-four','pontinhos','memoria','damas','xadrez','blackjack'];

  function inviteCode() {
    const hash = location.hash.slice(1).toLowerCase();
    if (/^[a-z]+-[a-z0-9]{1,7}$/.test(hash)) return hash;
    for (const prefix of prefixes) {
      try {
        const host = JSON.parse(sessionStorage.getItem('prisma_host_room_' + prefix) || 'null');
        const code = String(host?.code || host?.room || '').toLowerCase();
        if (/^[a-z]+-[a-z0-9]{1,7}$/.test(code)) return code;
        const returned = JSON.parse(localStorage.getItem('prisma_return_' + prefix) || 'null');
        const saved = returned?.until > Date.now() ? returned.room : null;
        const returnedCode = String(saved?.code || saved?.room || '').toLowerCase();
        if (/^[a-z]+-[a-z0-9]{1,7}$/.test(returnedCode)) return returnedCode;
      } catch {}
    }
    return '';
  }

  function attachActions(status) {
    let actions = status.nextElementSibling;
    if (!actions?.classList.contains('prisma-recovery-actions')) {
      actions = document.createElement('div');
      actions.className = 'prisma-recovery-actions';
      actions.setAttribute('role', 'group');
      actions.setAttribute('aria-label', 'Ações para recuperar a partida');
      status.after(actions);
    }
    actions.replaceChildren();
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Tentar reconectar';
    retry.onclick = () => location.reload();
    actions.append(retry);

    const code = inviteCode();
    if (code) {
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'sec';
      copy.textContent = 'Copiar convite';
      copy.onclick = async () => {
        const link = `${location.origin}${location.pathname}#${code}`;
        try {
          await navigator.clipboard.writeText(link);
          copy.textContent = 'Convite copiado';
        } catch {
          window.prompt('Copie o convite para compartilhar:', link);
        }
      };
      actions.append(copy);
    }
    actions.hidden = false;
  }

  function observe() {
    const statuses = [...document.querySelectorAll('#msg, #message, #table-status')];
    for (const status of statuses) {
      const update = () => {
        const lost = /conexão (caiu|foi encerrada|com o outro jogador foi encerrada)/i.test(status.textContent);
        if (lost) attachActions(status);
        else if (status.nextElementSibling?.classList.contains('prisma-recovery-actions')) {
          status.nextElementSibling.hidden = true;
        }
      };
      new MutationObserver(update).observe(status, {childList: true, characterData: true, subtree: true});
      update();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observe, {once: true});
  else observe();
})();
