(() => {
  const content = {
    'entre-pontos': ['Entre Pontos', [
      ['Ligue os pontos', 'Toque no espaço entre dois pontos vizinhos para traçar uma linha horizontal ou vertical. Cada jogador coloca uma linha por vez.', '• ─ •'],
      ['Feche um quadrado', 'Quem traça o quarto lado de um quadrado ganha esse quadrado e joga novamente. Você pode fechar mais de um quadrado com a mesma linha!', '□ → ■'],
      ['Pense na próxima jogada', 'Cuidado ao deixar um quadrado com três lados: o adversário pode fechar o quarto e continuar jogando. Vence quem conquistar mais quadrados quando a grade estiver completa.', '🏆'],
      ['Use os controles', 'No computador, use as setas para escolher uma linha e Enter ou Espaço para jogar. O botão 👆 ativa a confirmação por segundo toque; ⚡ alterna o preenchimento automático de sequências.', '👆 ⚡']
    ]],
    'connect-four': ['Connect Four', [
      ['Escolha uma coluna', 'Toque ou clique em uma coluna para soltar sua peça. Ela cai até o espaço vazio mais baixo. Depois, é a vez do adversário.', '🔵 ↓'],
      ['Conecte quatro', 'Vence quem alinhar primeiro quatro peças da própria cor: na horizontal, na vertical ou na diagonal.', '🔵 🔵 🔵 🔵'],
      ['Ataque e defenda', 'Observe as sequências do adversário e bloqueie antes que ele complete quatro. Colunas cheias não aceitam peças. Se o tabuleiro encher sem vencedor, a partida empata.', '🛡️']
    ]],
    blackjack: ['Blackjack (21)', [
      ['Chegue perto de 21', 'O objetivo é ter a melhor mão sem passar de 21. Cartas de 2 a 10 valem o número indicado; J, Q e K valem 10. O Ás vale 1 ou 11, conforme for melhor para sua mão.', 'A + K = 21'],
      ['Pedir ou parar', 'Na sua vez, peça outra carta para aumentar o total ou pare para manter sua mão. Passou de 21? Você estourou. Um Ás com uma carta de valor 10 nas duas cartas iniciais forma um blackjack, que supera um 21 com mais cartas.', '🃏'],
      ['Contra o dealer', 'Contra o computador e no modo local, cada pessoa disputa com o dealer. Ele pede cartas enquanto tiver menos de 17 e para ao chegar a 17 ou mais. Totais equivalentes empatam; estourar perde. Aqui a partida é sem fichas.', '♠ ♥'],
      ['Duelo online', 'No online, você enfrenta seu amigo diretamente, sem dealer. Cada pessoa vê apenas a própria mão durante as jogadas. No fim, as duas mãos são reveladas: vence a melhor mão válida; mãos equivalentes empatam.', '🤝']
    ]]
  };
  const trigger = document.querySelector('[data-tutorial]');
  if (!trigger) return;
  const [name, steps] = content[trigger.dataset.tutorial];
  const style = document.createElement('style');
  style.textContent = `
    .pt-dialog{margin:auto;width:calc(100% - 32px);max-width:460px;max-height:85dvh;overflow:auto;padding:24px 20px;border:1px solid var(--line);border-radius:20px;background:var(--card);color:var(--fg);font:inherit;user-select:text}
    .pt-dialog::backdrop{background:#0009}
    .pt-head,.pt-actions{display:flex;align-items:center;justify-content:space-between;gap:10px}
    .pt-head small,.pt-count{color:var(--muted);font-size:.8rem}
    .pt-dialog h2{text-align:left;font-size:1.25rem;margin:12px 0}
    .pt-art{padding:18px;margin:16px 0;border-radius:14px;background:var(--bg);color:var(--p1);text-align:center;font-size:1.8rem;letter-spacing:.08em}
    .pt-dialog p{font-size:.94rem;line-height:1.65;margin:0 0 22px}
    .pt-actions button{flex:1;min-height:44px}
    .pt-dialog button:focus-visible{outline:3px solid var(--p1);outline-offset:3px}
    .pt-trigger{display:flex;margin:8px auto 0;align-items:center;justify-content:center;gap:7px;background:transparent;color:var(--muted);border:1px solid var(--line);border-radius:12px;padding:8px 14px;min-height:40px;font:inherit;font-size:.85rem;cursor:pointer}
    .pt-trigger:hover{color:var(--p1);border-color:var(--p1)}
  `;
  document.head.append(style);
  const dialog = document.createElement('dialog');
  dialog.className = 'pt-dialog';
  dialog.setAttribute('aria-labelledby', 'pt-title');
  dialog.innerHTML = `<div class="pt-head"><small>Tutorial · <span></span></small><button type="button" class="ghost" aria-label="Fechar tutorial">✕</button></div><div class="pt-art" aria-hidden="true"></div><div class="pt-count"></div><h2 id="pt-title" tabindex="-1"></h2><p></p><div class="pt-actions"><button type="button" class="sec">Anterior</button><button type="button">Próximo</button></div>`;
  document.body.append(dialog);
  dialog.querySelector('.pt-head span').textContent = name;
  const title = dialog.querySelector('h2');
  const [previous, next] = dialog.querySelectorAll('.pt-actions button');
  let index = 0;
  function render() {
    const [heading, text, art] = steps[index];
    title.textContent = heading;
    dialog.querySelector('p').textContent = text;
    dialog.querySelector('.pt-art').textContent = art;
    dialog.querySelector('.pt-count').textContent = `Passo ${index + 1} de ${steps.length}`;
    previous.disabled = index === 0;
    next.textContent = index === steps.length - 1 ? 'Entendi!' : 'Próximo';
    dialog.scrollTop = 0;
    title.focus();
  }
  trigger.addEventListener('click', () => { index = 0; dialog.showModal(); render(); });
  dialog.querySelector('.pt-head button').onclick = () => dialog.close();
  previous.onclick = () => { if (index > 0) { index--; render(); } };
  next.onclick = () => { if (index === steps.length - 1) dialog.close(); else { index++; render(); } };
  dialog.addEventListener('close', () => trigger.focus());
})();
