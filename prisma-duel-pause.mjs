export function createDuelPauseDialog(page = globalThis.document, {group = false} = {}) {
  let panel, title, description, countdown, waiting, finish, timer, current, send, selfId, clockOffset = 0, keepWaiting = false, ending = false;
  const close = () => { clearInterval(timer); timer = null; if (panel?.open) panel.close(); };
  function paint() {
    if (!current?.active) return;
    const seconds = Math.max(0, Math.ceil((current.waitUntil - (Date.now() + clockOffset)) / 1000));
    const mine = current.missingIds.includes(selfId);
    description.textContent = mine ? 'Confirmando sua conexão para retomar a mesma partida…'
      : group ? 'Aguardando a reconexão. O estado da partida foi preservado.'
      : 'Aguardando seu amigo voltar. A posição e os relógios estão preservados.';
    const keeping = group ? 'A partida retoma quando todos estiverem conectados.' : 'A partida retoma quando os dois estiverem conectados.';
    const deciding = group ? 'Ainda há jogadores ausentes. Você decide se quer continuar esperando.' : 'Seu amigo ainda não voltou. Você decide se quer continuar esperando.';
    countdown.textContent = ending ? 'Encerrando a partida…' : seconds ? `Aguarde ${seconds}s. Depois você pode encerrar ou continuar esperando.` : keepWaiting ? 'Continuamos aguardando. ' + keeping : deciding;
    finish.hidden = seconds > 0 || mine;
    waiting.hidden = finish.hidden || keepWaiting;
    finish.disabled = ending;
  }
  return {
    bind(callback) { send = callback; },
    update(pause, id) {
      if (!pause?.active || current?.since !== pause.since) keepWaiting = false;
      current = pause; selfId = id; ending = false;
      if (!pause?.active || !page?.createElement) { close(); return; }
      clockOffset = pause.now - Date.now();
      if (!panel) {
        panel = page.createElement('dialog'); panel.className = 'pm-dialog';
        panel.setAttribute('aria-labelledby','prisma-duel-pause-title');
        title = page.createElement('h2'); title.id = 'prisma-duel-pause-title'; title.textContent = 'Partida pausada';
        description = page.createElement('p'); description.setAttribute('role','status');
        countdown = page.createElement('p'); countdown.className = 'hint';
        waiting = page.createElement('button'); waiting.type = 'button'; waiting.className = 'sec'; waiting.textContent = 'Continuar esperando';
        waiting.onclick = () => { keepWaiting = true; paint(); };
        finish = page.createElement('button'); finish.type = 'button'; finish.textContent = 'Encerrar partida';
        finish.onclick = () => { if (send?.({type:'finish-wait'})) { ending = true; paint(); } };
        panel.addEventListener('cancel',event => event.preventDefault());
        panel.append(title,description,countdown,waiting,finish); page.body.append(panel);
      }
      paint(); if (!panel.open && !page.hidden) panel.showModal();
      if (!timer) timer = setInterval(paint,1000);
    },
    dispose() { close(); panel?.remove(); panel = null; },
  };
}
