/* Aparência e retorno de foco das telas recorrentes; não altera regras ou temporizadores. */
(() => {
  if (window.prismaDialogsReady) return;
  window.prismaDialogsReady = true;
  const script = document.currentScript;
  if (script?.src) {
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';sheet.href = new URL('./prisma-dialogs.css', script.src).href;
    document.head.append(sheet);
  }
  document.addEventListener('close', event => {
    const dialog = event.target;
    if (dialog.id !== 'result-dialog') return;
    // O jogo primeiro atualiza suas ações após fechar; só depois devolvemos o foco.
    Promise.resolve().then(() => {
      if (dialog.open) return;
      const button = document.querySelector('.prisma-result-reopen');
      if (button && !button.hidden && !button.closest('.hide,[hidden]') && button.getClientRects().length) button.focus({preventScroll:true});
    });
  }, true);
})();
