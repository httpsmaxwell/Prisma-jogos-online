/* Cópia de convites: feedback na sala e alternativa acessível sem prompt nativo. */
(() => {
  if (window.PrismaCopy) return;
  let dialog, field, opener;
  const visible = node => node && !node.closest('.hide,[hidden]');

  function feedback(source, success) {
    const nearby = source?.closest?.('.prisma-lobby') || source?.closest?.('.prisma-invite-actions')?.parentElement;
    const section = source?.closest?.('section');
    const area = visible(nearby) ? nearby : [...document.querySelectorAll('.prisma-lobby')].find(visible) || (visible(section) ? section : null);
    if (!area) return;
    let status = area.querySelector('.prisma-invite-feedback');
    if (!status) {
      status = document.createElement('p');
      status.className = 'prisma-invite-feedback';
      const actions = area.querySelector('.prisma-invite-actions') || area.querySelector('.party-bar');
      if (actions) actions.insertAdjacentElement('afterend', status); else area.append(status);
    }
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = success;
  }

  function createDialog() {
    if (dialog) return;
    dialog = document.createElement('dialog');
    dialog.className = 'prisma-dialog prisma-copy-dialog';
    dialog.setAttribute('aria-labelledby', 'prisma-copy-title');
    dialog.setAttribute('aria-describedby', 'prisma-copy-help');
    const title = document.createElement('h2'); title.id = 'prisma-copy-title'; title.textContent = 'Copiar convite';
    const help = document.createElement('p'); help.id = 'prisma-copy-help';
    help.textContent = 'Não foi possível copiar automaticamente. Copie o texto abaixo.';
    const label = document.createElement('label'); label.htmlFor = 'prisma-copy-value'; label.textContent = 'Texto do convite';
    field = document.createElement('input'); field.id = 'prisma-copy-value'; field.type = 'text';
    field.readOnly = true; field.autocomplete = 'off'; field.spellcheck = false; field.style.fontSize = 'max(1rem, 16px)';
    const actions = document.createElement('div'); actions.className = 'prisma-dialog-actions';
    const select = document.createElement('button'); select.type = 'button'; select.textContent = 'Selecionar texto';
    select.onclick = () => { field.focus(); field.select(); };
    const close = document.createElement('button'); close.type = 'button'; close.className = 'sec'; close.textContent = 'Fechar';
    close.onclick = () => dialog.close();
    actions.append(select, close); dialog.append(title, help, label, field, actions);
    dialog.addEventListener('close', () => {
      field.value = '';
      const menu = opener?.closest?.('details:not([open])');
      const target = menu?.querySelector('summary') || opener;
      target?.focus?.();
    });
    document.body.append(dialog);
  }

  window.PrismaCopy = async function(text, {source = document.activeElement, success = 'Link copiado!'} = {}) {
    const value = String(text ?? '');
    try {
      if (typeof navigator.clipboard?.writeText !== 'function') throw new Error('Clipboard indisponível');
      await navigator.clipboard.writeText(value);
      feedback(source, success);
      return true;
    } catch {
      createDialog(); opener = source; field.value = value;
      if (!dialog.open) dialog.showModal();
      field.focus(); field.select();
      return false;
    }
  };
})();
