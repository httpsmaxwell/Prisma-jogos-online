/* Presentation shared by the eight games. Game state remains owned by each game. */
(() => {
  let current, panel, detail, notice, started = 0, elapsed = 0, ended = false, knownStart = false;
  let mine = false, theirs = false, launching = false;
  const clock = () => performance.now();
  function reset(known = true) { knownStart = known; started = clock(); elapsed = 0; ended = mine = theirs = launching = false; }
  function paintRequest() {
    if (!current?.over || !current.online || !current.send || !current.again) return;
    const button = document.getElementById(current.again);
    if (!button) return;
    button.disabled = mine;
    button.textContent = mine ? 'Aguardando seu amigo…' : theirs ? 'Aceitar revanche' : 'Pedir revanche';
    notice.textContent = mine ? 'Pedido enviado. A nova rodada começa quando seu amigo aceitar.'
      : theirs ? 'Seu amigo pediu revanche. Quer jogar mais uma?' : 'Os dois precisam aceitar para começar outra rodada.';
  }
  function launch() {
    if (!mine || !theirs || launching || !current.host) return;
    launching = true;
    current.restart();
  }
  window.PrismaMatch = {
    reset,
    receive(message) {
      if (message?.type !== 'prisma-rematch-ready') return false;
      if (current?.online && current.over && !current.lost && current.send && message.round === current.key &&
          !document.getElementById(current.message)?.closest('.hide,[hidden]')) {
        theirs = true;
        paintRequest();
        launch();
      }
      return true;
    },
    update(config) {
      current = config;
      if (!started) reset(false);
      else if (ended && !config.over) reset();
      const message = document.getElementById(config.message);
      if (!message) return;
      message.classList.add('pm-status');
      message.classList.toggle('pm-playing',!config.over && !config.lost);
      message.dataset.turn = config.turnLabel || '';
      if (!panel) {
        panel = document.createElement('section');
        panel.className = 'pm-summary';
        panel.setAttribute('aria-label','Resumo da rodada');
        const title = document.createElement('h2');
        title.textContent = 'Resumo da rodada';
        detail = document.createElement('p');
        notice = document.createElement('p');
        notice.className = 'pm-notice';
        notice.setAttribute('role','status');
        const link = document.createElement('a');
        link.href = '../index.html';
        link.textContent = 'Escolher outro jogo →';
        panel.append(title,detail,notice,link);
      }
      const end = document.getElementById(config.end);
      (end || message).insertAdjacentElement('beforebegin',panel);
      panel.hidden = !config.over;
      if (config.over && !ended) { elapsed = Math.max(0,clock()-started); ended = true; }
      if (config.over) {
        const seconds = Math.floor(elapsed/1000);
        detail.textContent = `${config.result || message.textContent} · ${knownStart ? 'Duração desta rodada' : 'Tempo observado'}: ${Math.floor(seconds/60)}min ${String(seconds%60).padStart(2,'0')}s${config.score ? ' · '+config.score : ''}`;
        notice.textContent = '';
        paintRequest();
        if (config.lost && config.again) { const button = document.getElementById(config.again); if (button) button.disabled = true; }
      }
    }
  };
  document.addEventListener('click',event => {
    if (!current?.over || !current.online || current.lost || !current.send || !current.again ||
        !event.target.closest('#'+current.again)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (mine) return;
    if (current.send({type:'prisma-rematch-ready',round:current.key}) === false) return;
    mine = true;
    paintRequest(); launch();
  },true);
})();
