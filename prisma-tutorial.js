(() => {
  const content = {
    'entre-pontos': ['Entre Pontos', [
      ['Ligue os pontos', 'Toque no espaço entre dois pontos vizinhos para traçar uma linha horizontal ou vertical. Cada jogador coloca uma linha por vez.', '• ─ •'],
      ['Feche um quadrado', 'Quem traça o quarto lado de um quadrado ganha esse quadrado e joga novamente. Você pode fechar mais de um quadrado com a mesma linha!', '□ → ■'],
      ['Pense na próxima jogada', 'Cuidado ao deixar um quadrado com três lados: o adversário pode fechar o quarto e continuar jogando. Vence quem conquistar mais quadrados quando a grade estiver completa.', '🏆'],
      ['Use os controles', 'No computador, use as setas para escolher uma linha e Enter ou Espaço para jogar. Dois toques exige confirmação antes de traçar. Preenchimento completa cadeias de pelo menos dois quadrados com três lados.', '👆 ⚡'],
      ['Tempo opcional', 'No online, o limite opcional de 30 segundos faz uma jogada automática quando o tempo acaba. Sem esse limite, cada pessoa joga no seu ritmo.', '⏱']
    ]],
    'connect-four': ['Connect Four', [
      ['Escolha uma coluna', 'Toque ou clique em uma coluna para soltar sua peça. Ela cai até o espaço vazio mais baixo. Depois, é a vez do adversário.', '🔵 ↓'],
      ['Conecte quatro', 'Vence quem alinhar primeiro quatro peças da própria cor: na horizontal, na vertical ou na diagonal.', '🔵 🔵 🔵 🔵'],
      ['Ataque e defenda', 'Observe as sequências do adversário e bloqueie antes que ele complete quatro. Colunas cheias não aceitam peças. Se o tabuleiro encher sem vencedor, a partida empata. Contra o computador, Desafio: vire o jogo começa com uma ameaça de três peças do rival para você bloquear.', '🛡️']
    ]],
    'batalha-naval': ['Batalha Naval', [
      ['Prepare sua frota', 'Posicione seus cinco navios no tabuleiro antes do combate. Escolha um navio, gire para deixá-lo na horizontal ou vertical e toque onde ele deve ficar. Se preferir, peça ao jogo para posicionar todos.', '🚢'],
      ['Encontre os navios', 'Na sua vez, escolha uma casa ainda não atacada no tabuleiro inimigo. Água significa que não havia navio ali; acerto revela parte de um navio. Mesmo depois de acertar, a vez passa ao outro jogador.', '🎯'],
      ['Afunde a frota adversária', 'Um navio afunda quando todas as suas casas são atingidas. Vence quem afundar todos os navios do adversário primeiro. No modo local, passe o aparelho quando a tela pedir. Com o limite opcional de 30 segundos, o jogo faz um disparo automático ao acabar o tempo.', '🏆']
    ]],
    damas: ['Damas', [
      ['Mova pelas diagonais', 'Você joga nas casas escuras. Selecione uma peça e depois uma casa destacada. Peças comuns avançam uma casa na diagonal quando não há captura. No teclado, use as setas para navegar e Enter ou Espaço para selecionar.', '●'],
      ['Capture quando puder', 'Para capturar, pule uma peça adversária e pare numa casa vazia. Peças comuns também capturam para trás. A captura é obrigatória: se houver alternativas, deve ser feita a sequência que captura mais peças. Continue com a mesma peça até terminar.', '● ↗'],
      ['Promova sua peça', 'Ao terminar a jogada na última fileira, a peça vira dama. Ela se move várias casas livres pela diagonal. Vence quem deixar o adversário sem jogadas; nesta versão, repetir uma posição três vezes ou completar 40 lances seguidos só de damas, sem captura, resulta em empate.', '◆']
    ]],
    xadrez: ['Xadrez', [
      ['Proteja o rei', 'As brancas começam. Selecione uma peça e uma casa destacada. O objetivo é encurralar o rei adversário sem que ele consiga escapar. O rei não é capturado. No teclado, use as setas para navegar e Enter ou Espaço para selecionar.', '♔ ♚'],
      ['Conheça os movimentos', 'A torre anda em linha reta; o bispo, na diagonal; a dama combina os dois. O cavalo faz um L e pode saltar peças. O rei anda uma casa. O peão avança para a frente e captura na diagonal.', '♜ ♝ ♞'],
      ['Observe xeque e promoção', 'Você precisa proteger seu rei quando ele estiver ameaçado. Ao chegar à última fileira, escolha uma peça para transformar seu peão. Roque e captura en passant aparecem quando podem ser usados.', '♟ → ♛'],
      ['Conheça os empates', 'Dá empate quando não há jogada legal e o rei não está em xeque. O jogo também reconhece repetição da posição três vezes, material insuficiente e 50 lances por lado sem captura nem movimento de peão.', '＝'],
      ['Tempo e material', 'Você pode jogar sem relógio ou escolher um tempo por pessoa. O acréscimo soma segundos após cada lance. Se o tempo acabar, o jogo verifica o material para decidir vitória ou empate. Material mostra o saldo das peças: peão 1, cavalo e bispo 3, torre 5 e dama 9. Essa vantagem não garante a vitória.', '♔ ♚']
    ]],
    'jogo-da-memoria': ['Jogo da Memória', [
      ['Encontre dois iguais', 'Na sua vez, vire duas cartas e procure imagens iguais. Cada par vale 1 ponto e permite jogar novamente. Escolha com atenção onde cada imagem apareceu.', '🦊 🦊'],
      ['Memorize as posições', 'Se as imagens forem diferentes, elas ficam visíveis por 1,8 segundo e depois viram para baixo. A vez passa ao outro jogador. Na partida normal, vence quem tiver mais pontos no placar; pontuações iguais empatam. Nas revanches normais, o placar continua acumulado e quem começa alterna.', '🧠'],
      ['Escolha a regra', 'No Clássico, cartas já vistas são pistas para os próximos pares. Em Risco & Roubo, errar um par que tenha pelo menos uma carta já vista também dá 1 ponto ao rival.', '🎯'],
      ['Experimente o desafio', 'Contra o computador, você pode escolher 5 pares em 12 tentativas. Cada duas cartas que você vira contam como uma tentativa. O desafio usa 4×4 e regra Clássico. Conquiste 5 pares em até 12 tentativas; sem a meta, acabar as tentativas ou os pares encerra o desafio. Jogar novamente reinicia pontos e tentativas.', '5 / 12']
    ]],
    'jogo-da-velha': ['Jogo da Velha', [
      ['Escolha uma casa', 'Cada pessoa usa X ou O. Na sua vez, toque numa casa vazia para colocar seu símbolo. Uma casa ocupada não pode ser usada de novo.', 'X O'],
      ['Complete uma linha', 'Vence quem colocar três símbolos iguais na horizontal, na vertical ou na diagonal. Se as nove casas forem preenchidas sem uma linha vencedora, a rodada empata.', 'X X X'],
      ['Bloqueie e tente de novo', 'Antes de jogar, veja se o adversário já tem dois símbolos numa linha. Bloqueie a terceira casa. O símbolo que começa alterna a cada rodada: X nas ímpares e O nas pares.', '🛡️']
    ]],
    uno: ['Uno', [
      ['Termine suas cartas', 'Cada pessoa começa com sete cartas. Combine a cor ou o símbolo da carta da mesa. Toque numa carta e confirme com outro toque. Os coringas permitem escolher a próxima cor.', '7 → 0'],
      ['Mude o rumo da mesa', 'Bloquear pula o próximo jogador. Inverter muda o sentido; com duas pessoas, também pula o adversário. O coringa comum troca a cor e o +4 troca a cor e soma quatro à compra.', '⊘ ⇄'],
      ['Acumule as compras', 'Nesta regra da casa, +2 pode responder a +2. +4 pode responder a +2 ou +4. +2 nunca responde a +4. Sem responder, compre o total acumulado e perca a vez. O +4 pode ser usado sem desafio. A última carta vence imediatamente, inclusive +2 ou +4.', '+2 → +4'],
      ['Compre ou chame UNO', 'Se não jogar, compre uma carta. Se ela servir, você pode jogá-la ou passar. Com duas cartas, você pode armar UNO! antes de jogar. Ou toque no botão ao ficar com uma, antes da próxima ação. Quem esquecer pode ser denunciado e compra duas cartas.', 'UNO!'],
      ['Convide e jogue novamente', 'Online comporta de duas a seis pessoas por link, código ou QR Code. O líder inicia e todos precisam aceitar a revanche. Uma queda pausa a mesa; após 30 segundos, o líder pode retirar o ausente. Se o monte acabar e ninguém conseguir jogar, dá empate. Contra o computador, escolha de um a cinco adversários e a dificuldade.', '2–6']
    ]],
    traco: ['Traço (Gartic)', [
      ['Reúna a turma', 'Crie uma sala e compartilhe o convite. Podem jogar de duas a oito pessoas. O líder escolhe tempo, dificuldade e quantas vezes cada pessoa vai desenhar.', '✎'],
      ['Escolha e desenhe', 'Na sua vez, escolha uma das três palavras em até 20 segundos. Sem escolher, a primeira opção é usada. Use pincel, cores, borracha e Desfazer para desenhar sem escrever a resposta.', '✎ → □'],
      ['Adivinhe a palavra', 'Quem não está desenhando envia palpites. Acentos e maiúsculas não mudam o acerto. Respostas corretas ficam escondidas para não entregar a palavra aos outros.', '?'],
      ['Some pontos e troque de vez', 'Acertar vale de 40 a 100 pontos: quanto antes, mais pontos. Quem desenha ganha 30 por acerto. Cada pessoa presente desenha uma vez por rodada, em ordem sorteada. Quando os adivinhadores conectados acertam ou o tempo acaba, o líder avança. Ao final, vence a maior pontuação.', '🏆']
    ]],
    forca: ['Forca', [
      ['Escolha como jogar', 'Jogue solo, passe o aparelho no modo local ou convide duas ou mais pessoas por código ou link. No online, o líder inicia a partida.', 'A → Z'],
      ['Escolha a palavra', 'No online e local, uma pessoa prepara a palavra e a categoria em segredo e não dá palpites. No solo, escolha a dificuldade inicial. Acertar aumenta o desafio; errar mantém o nível. Palavras não se repetem na partida. A revanche volta à dificuldade inicial.', 'PALAVRA'],
      ['Toque em uma letra', 'Use o teclado de A a Z na tela. Cada pessoa escolhe uma letra por turno; acertos e erros passam a vez. Uma letra usada não pode ser repetida. Acentos e Ç correspondem às letras sem acento.', 'A B C'],
      ['Descubra antes de seis erros', 'Acertos revelam todas as ocorrências da letra. São seis erros compartilhados por rodada. Espaços e hífens já aparecem na palavra.', '6'],
      ['Some pontos', 'Cada letra correta escolhida vale 1 ponto; completar a palavra rende mais 3. Quem preparou a palavra ganha 3 se o grupo atingir seis erros. No online e local, vence o maior total; no solo, acompanhe sua pontuação.', '+1 · +3']
    ]],
    stop: ['Stop (Adedonha)', [
      ['Entre com seus amigos', 'Crie uma sala ou entre por código ou link. O líder escolhe as rodadas e inicia quando houver pelo menos duas pessoas. A partida não começa sozinha.', 'A → Z'],
      ['Sorteie a letra com a turma', 'Todos acompanham a roleta. Só o líder pode girar novamente ou confirmar a letra para começar. O tempo de resposta começa após a confirmação; letras confirmadas não se repetem na partida.', 'A → Z'],
      ['Uma letra, 8 categorias', 'A cada rodada, vocês respondem em 8 categorias. O líder escolhe se elas serão sorteadas ou se ele seleciona as 8 para toda a partida. As respostas ficam escondidas até a revisão.', '✎'],
      ['Chame STOP', 'Por padrão, a rodada dura 120 segundos e STOP libera após 30. O líder pode ajustar os dois tempos. Qualquer pessoa pode encerrar, mesmo sem preencher tudo. Se ninguém chamar, o relógio encerra a rodada.', '⏱'],
      ['Revise e pontue', 'Resposta válida exclusiva vale 10 pontos; repetida na mesma categoria, 5; vazia ou inválida, 0. A turma confere se as respostas valem na categoria; ninguém vota na própria. A revisão não tem limite de tempo. Empate nos votos mantém uma resposta com letra correta válida. O líder confirma os pontos e as penalidades são descontadas.', '10 · 5 · 0'],
      ['Fique na rodada', 'Sair da tela durante o preenchimento desconta 2 pontos por saída detectada. Trocar de aba, abrir outro aplicativo ou bloquear a tela pode contar como saída; abrir o teclado e uma queda de internet não contam como saída. Ao voltar, tente retomar a mesma sala.', '−2']
    ]],
    blackjack: ['Blackjack (21)', [
      ['Chegue perto de 21', 'Cada pessoa começa com uma carta. O objetivo é chegar perto de 21 sem passar. O ás vale sempre 1; cartas de 2 a 10 valem seu número; J, Q e K valem 10.', 'A + K = 11'],
      ['Pedir ou parar', 'Na sua vez, peça outra carta ou pare para manter sua mão. Ao chegar a 21, sua vez termina automaticamente. Passou de 21? Você estourou. Todo 21 tem o mesmo valor, independentemente da quantidade de cartas.', '🃏'],
      ['Contra a banca', 'Contra o computador e no modo local, cada pessoa disputa com a banca do computador. Ela pede cartas enquanto tiver menos de 17 e para ao chegar a 17 ou mais. Totais iguais empatam; passar de 21 faz você perder. Aqui a partida é sem fichas.', '♠ ♥'],
      ['Duelo online', 'No online, você enfrenta seu amigo diretamente, sem banca. Cada pessoa vê apenas a própria mão durante as jogadas. No fim, as duas mãos são reveladas: vence a melhor mão válida. Totais iguais ou duas mãos estouradas empatam.', '🤝']
    ]]
  };
  const triggers = [...document.querySelectorAll('[data-tutorial]')];
  if (!triggers.length) return;
  const game = triggers[0].dataset.tutorial;
  for (const screen of document.querySelectorAll('.prisma-pregame:not(.prisma-menu):not(.prisma-lobby)')) {
    if (screen.querySelector('.pt-trigger')) continue;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'pt-trigger';
    trigger.dataset.tutorial = game;
    trigger.textContent = 'ⓘ Tutorial · Como jogar';
    // Ajuda permanece disponível depois das opções, sem anteceder o título.
    screen.append(trigger);
    triggers.push(trigger);
  }
  const [name, steps] = content[game];
  const exercises = {
    'entre-pontos': ['Agora feche um quadrado', 'Os três primeiros lados já estão desenhados. Toque no lado que falta para conquistar o quadrado e jogar novamente.'],
    'connect-four': ['Agora conecte quatro', 'Há três peças azuis na base. Escolha a coluna que completa a sequência horizontal.'],
    'batalha-naval': ['Acerte um navio', 'Neste recorte de demonstração, o navio está nas casas A2 e B2. Atinja as duas partes para afundá-lo. Na partida real, os navios ficam escondidos.'],
    damas: ['Faça uma captura', 'Selecione a peça em A3. Depois, escolha C5 para saltar a adversária em B4. Este é um recorte do tabuleiro.'],
    xadrez: ['Mova a torre', 'Selecione a torre em A1 e escolha A4 para avançar em linha reta. As casas entre elas estão livres neste recorte.'],
    'jogo-da-memoria': ['Vire um par', 'Vire duas cartas para encontrar um par. Se forem diferentes, use Virar para baixo para continuar esta demonstração no seu ritmo.'],
    'jogo-da-velha': ['Complete a linha de X', 'Você é X. Escolha uma casa vazia para completar a linha do topo e vencer esta demonstração.'],
    uno: ['Responda à compra acumulada', 'A mesa tem um +4. Escolha a carta que pode responder, seguindo a regra da casa. Esta demonstração não altera a partida.'],
    traco: ['Adivinhe o desenho', 'Observe o desenho e escolha seu palpite. Este exercício não altera a partida.'],
    forca: ['Experimente uma letra', 'A palavra é GATO. Toque em A no teclado para completar G _ T O. Este exercício não altera a partida.'],
    stop: ['Experimente uma resposta', 'Neste exercício, a letra é B e a categoria é Animal. Digite Baleia para conhecer o preenchimento. Não altera uma partida real.'],
    blackjack: ['Experimente pedir e parar', 'Você começa com uma carta de 6. Peça cartas ou pare para comparar sua mão com um dealer de 19. Esta é só uma demonstração, sem alterar suas partidas.']
  };
  steps.push([...exercises[game], '']);

  const dialog = document.createElement('dialog');
  dialog.className = 'pt-dialog';
  dialog.setAttribute('aria-labelledby', 'pt-title');
  dialog.innerHTML = `<div class="pt-head"><small>Tutorial · <span></span></small><button type="button" class="ghost" aria-label="Fechar tutorial">✕</button></div><div class="pt-art" aria-hidden="true"></div><div class="pt-count" id="pt-count"></div><h2 id="pt-title" tabindex="-1" aria-describedby="pt-count pt-description"></h2><p class="pt-description" id="pt-description"></p><div class="pt-practice" hidden></div><div class="pt-actions"><button type="button" class="sec">Anterior</button><button type="button">Próximo</button></div>`;
  document.body.append(dialog);
  dialog.querySelector('.pt-head span').textContent = name;
  const title = dialog.querySelector('h2');
  const [previous, next] = dialog.querySelectorAll('.pt-actions button');
  let index = 0;
  function render() {
    const [heading, text, art] = steps[index];
    title.textContent = heading;
    dialog.querySelector('.pt-description').textContent = text;
    const practice = dialog.querySelector('.pt-practice');
    practice.hidden = index !== steps.length - 1;
    dialog.querySelector('.pt-art').hidden = !art;
    if (!practice.hidden) {
      renderPractice(practice);
      const note=document.createElement('p');
      note.className='pt-practice-note';
      note.textContent='Experimente aqui. Esta demonstração não altera sua partida.';
      practice.prepend(note);
    }
    dialog.querySelector('.pt-art').textContent = art;
    dialog.querySelector('.pt-count').textContent = `Passo ${index + 1} de ${steps.length}`;
    previous.disabled = index === 0;
    next.textContent = index === steps.length - 1 ? 'Entendi!' : 'Próximo';
    dialog.scrollTop = 0;
    title.focus();
  }
  function renderPractice(root) {
    root.replaceChildren();
    const stage = document.createElement('div');
    const feedback = document.createElement('p');
    feedback.className = 'pt-feedback';
    feedback.setAttribute('role', 'status');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'sec pt-retry';
    retry.textContent = 'Tentar novamente';
    retry.onclick = () => { renderPractice(root); root.querySelector('button:not(:disabled):not([hidden])')?.focus(); };
    root.append(stage, feedback, retry);
    function button(text, action) {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = text;
      control.onclick = action;
      return control;
    }
    if (game === 'entre-pontos') {
      stage.className = 'pt-square';
      stage.innerHTML = '<span class="pt-dot pt-tl"></span><span class="pt-dot pt-tr"></span><span class="pt-dot pt-bl"></span><span class="pt-dot pt-br"></span><span class="pt-edge pt-top"></span><span class="pt-edge pt-left"></span><span class="pt-edge pt-right"></span><span class="pt-square-owner"></span>';
      const line = button('Traçar linha', () => {
        stage.classList.add('pt-claimed');
        line.textContent = 'Linha traçada';
        line.disabled = true;
        stage.querySelector('.pt-square-owner').textContent = '+1';
        feedback.textContent = 'Quadrado conquistado! Você ganhou 1 ponto e continua jogando. Em uma partida, procure o próximo quadrado que pode fechar.';
      });
      line.className = 'pt-missing-edge';
      line.setAttribute('aria-label', 'Traçar o quarto lado, na parte de baixo do quadrado');
      stage.append(line);
    } else if (game === 'connect-four') {
      stage.className = 'pt-connect';
      const columns = document.createElement('div');
      columns.className = 'pt-columns';
      columns.setAttribute('role', 'group');
      columns.setAttribute('aria-label', 'Escolha uma coluna para soltar a peça azul');
      const board = document.createElement('div');
      board.className = 'pt-connect-board';
      board.setAttribute('aria-hidden', 'true');
      const cells = Array.from({length: 28}, (_, i) => {
        const cell = document.createElement('span');
        if (i >= 21 && i <= 23) { cell.className = 'pt-blue'; cell.textContent = '●'; }
        board.append(cell);
        return cell;
      });
      for (let column = 0; column < 7; column++) {
        const control = button(String(column + 1), () => {
          const row = column < 3 ? 2 : 3;
          cells[row * 7 + column].className = 'pt-blue';
          cells[row * 7 + column].textContent = '●';
          columns.querySelectorAll('button').forEach(item => { item.disabled = true; });
          if (column === 3) {
            for (let i = 21; i <= 24; i++) cells[i].classList.add('pt-connected');
            feedback.textContent = 'Quatro azuis na horizontal! Você venceu. Sequências na vertical e na diagonal também valem.';
          } else {
            feedback.textContent = column < 3 ? 'A peça caiu em cima da outra e ainda não formou quatro. Tente novamente: a coluna 4 completa a linha da base.' : 'A peça caiu na base, mas deixou um espaço na sequência. Tente novamente e escolha a coluna 4.';
          }
        });
        control.setAttribute('aria-label', 'Soltar peça na coluna ' + (column + 1));
        columns.append(control);
      }
      stage.append(columns, board);
    } else if (game === 'blackjack') {
      stage.className = 'pt-blackjack';
      const hand = document.createElement('div');
      hand.className = 'pt-demo-hand';
      const total = document.createElement('strong');
      const controls = document.createElement('div');
      controls.className = 'pt-demo-actions';
      let cards = [6];
      let done = false;
      function paint() {
        hand.replaceChildren(...cards.map(value => {
          const card = document.createElement('span');
          card.textContent = value + ' ♠';
          return card;
        }));
        total.textContent = 'Seu total: ' + cards.reduce((sum, value) => sum + value, 0);
      }
      const hit = button('Pedir carta', () => {
        if (done) return;
        cards.push(cards.length === 1 ? 10 : cards.length === 2 ? 4 : 5);
        paint();
        if (cards.length === 4) {
          done = true;
          hit.disabled = stand.disabled = true;
          feedback.textContent = '25: você estourou e perdeu. Depois de chegar a 20, parar teria protegido uma mão melhor que o 19 do dealer.';
        } else feedback.textContent = cards.length === 2 ? 'Veio um 10! Agora você tem 16. Pode pedir outra carta ou parar.' : 'Veio um 4! Agora você tem 20. Pode parar ou arriscar outra carta, lembrando do limite de 21.';
      });
      const stand = button('Parar', () => {
        if (done) return;
        done = true;
        hit.disabled = stand.disabled = true;
        const sum = cards.reduce((value, card) => value + card, 0);
        feedback.textContent = sum < 19 ? `Você parou com ${sum}. O dealer tem 19 e vence esta demonstração. Pedir uma carta poderia melhorar sua mão, mas sempre há risco de estourar.` : 'Você parou com 20 e venceu o dealer de 19! Você manteve uma boa mão sem arriscar ultrapassar 21.';
      });
      controls.append(hit, stand);
      stage.append(hand, total, controls);
      paint();
    } else if (game === 'batalha-naval') {
      const ship = new Set([1,4]);
      const hits = new Set();
      grid(3, 9, (control, i) => {
        const coordinate = 'ABC'[Math.floor(i / 3)] + (i % 3 + 1);
        control.textContent = coordinate;
        control.setAttribute('aria-label', 'Atacar ' + coordinate);
        control.onclick = () => {
          control.disabled = true;
          const hit = ship.has(i);
          if (hit) hits.add(i);
          control.textContent = hit ? '✕' : '≈';
          control.classList.add(hit ? 'pt-hit' : 'pt-water');
          control.setAttribute('aria-label', coordinate + (hit ? ': acerto' : ': água'));
          feedback.textContent = hits.size === 2 ? 'Navio afundado! Você atingiu todas as partes. Na partida, continue procurando os demais navios.' : hit ? 'Acertou parte do navio! Na partida real, agora seria a vez do adversário. Aqui você pode continuar a demonstração.' : 'Água! Não havia navio nesta casa. Procure A2 e B2 neste exemplo.';
          if (hits.size === 2) stage.querySelectorAll('button').forEach(item => { item.disabled = true; });
        };
      });
    } else if (game === 'damas' || game === 'xadrez') {
      const checkers = game === 'damas';
      const from = checkers ? 8 : 12, target = checkers ? 2 : 0;
      let selected = false, done = false;
      const cells = grid(4, 16, (control, i) => {
        const coordinate = 'ABCD'[i % 4] + (checkers ? 5 - Math.floor(i / 4) : 4 - Math.floor(i / 4));
        const piece = i === from ? checkers ? '●' : '♜' : checkers && i === 5 ? '●' : '';
        control.textContent = piece;
        control.classList.toggle('pt-dark-square', (Math.floor(i / 4) + i % 4) % 2 === (checkers ? 0 : 1));
        control.classList.toggle('pt-piece-mine', i === from);
        control.setAttribute('aria-label', coordinate + (i === from ? checkers ? ': sua peça' : ': sua torre' : piece ? ': peça adversária' : ': casa vazia'));
        control.onclick = () => {
          if (done) return;
          if (i === from) {
            selected = true;
            control.setAttribute('aria-pressed', 'true');
            cells[target].classList.add('pt-target');
            feedback.textContent = checkers ? 'Peça selecionada. Escolha C5 para saltar B4.' : 'Torre selecionada. Escolha A4, na mesma coluna.';
          } else if (selected && i === target) {
            done = true;
            cells[from].textContent = '';
            control.textContent = checkers ? '●' : '♜';
            control.classList.add('pt-piece-mine');
            if (checkers) cells[5].textContent = '';
            cells.forEach(item => { item.disabled = true; });
            feedback.textContent = checkers ? 'Captura feita! Você saltou a adversária e parou na casa vazia. Se houvesse outra captura obrigatória com essa peça, deveria continuar.' : 'Movimento correto! A torre percorreu a coluna livre de A1 até A4. Ela também pode andar na horizontal, mas não na diagonal.';
          } else feedback.textContent = !selected ? 'Selecione primeiro sua peça para ver o destino do exercício.' : checkers ? 'Neste exercício, a captura termina em C5, depois da peça em B4.' : 'Neste exercício, o destino é A4, em linha reta acima da torre.';
        };
      });
    } else if (game === 'jogo-da-memoria') {
      const images = ['🦊','🐼','🦊','🐼'];
      let open = [], matched = new Set();
      const cover = button('Virar para baixo', () => {
        const firstRevealed = open[0];
        open.forEach(i => { cells[i].textContent = '?'; cells[i].disabled = false; cells[i].setAttribute('aria-label', 'Carta ' + (i + 1) + ', virada para baixo'); });
        open = []; cover.hidden = true;
        cells[firstRevealed]?.focus();
        feedback.textContent = 'Agora tente um novo par. As posições continuam iguais.';
      });
      cover.className = 'sec pt-cover';
      cover.hidden = true;
      const cells = grid(2, 4, (control, i) => {
        control.textContent = '?';
        control.setAttribute('aria-label', 'Carta ' + (i + 1) + ', virada para baixo');
        control.onclick = () => {
          if (open.length === 2 || matched.has(i) || open.includes(i)) return;
          control.textContent = images[i];
          control.setAttribute('aria-label', 'Carta ' + (i + 1) + ': ' + (images[i] === '🦊' ? 'raposa' : 'panda'));
          control.disabled = true;
          open.push(i);
          if (open.length === 1) feedback.textContent = 'Escolha outra carta para procurar o par.';
          else if (images[open[0]] === images[open[1]]) {
            open.forEach(index => matched.add(index)); open = [];
            feedback.textContent = matched.size === 4 ? 'Você encontrou todos os pares! Na partida, vence quem tiver mais pontos.' : 'Par encontrado! Você ganha 1 ponto e pode jogar novamente.';
          } else {
            cover.hidden = false;
            feedback.textContent = 'São diferentes. Memorize as posições e vire as cartas para baixo. Na partida real, isso acontece após 1,8 segundo e a vez passa ao adversário.';
          }
        };
      });
      root.insertBefore(cover, feedback);
    } else if (game === 'jogo-da-velha') {
      const marks = ['X','X','','O','O','','','',''];
      grid(3, 9, (control, i) => {
        control.textContent = marks[i];
        control.disabled = Boolean(marks[i]);
        control.setAttribute('aria-label', 'Linha ' + (Math.floor(i / 3) + 1) + ', coluna ' + (i % 3 + 1) + (marks[i] ? ': ' + marks[i] : ': vazia'));
        control.onclick = () => {
          control.textContent = 'X';
          stage.querySelectorAll('button').forEach(item => { item.disabled = true; });
          feedback.textContent = i === 2 ? 'Três X na horizontal: você venceu! Linhas verticais e diagonais também valem.' : 'Você marcou uma casa, mas não completou três. Tente novamente: a casa livre no topo à direita fecha a linha de X.';
        };
      });
    } else if(game === 'uno') {
      stage.append(button('+2', () => { feedback.textContent = 'O +2 não pode responder a +4. Escolha outro +4 ou compre o total acumulado.'; }), button('+4', () => { feedback.textContent = 'Isso! +4 pode responder a +4: a compra acumulada agora é de oito cartas.'; }));
    } else if(game === 'forca') {
      stage.className='pt-forca';
      const word=document.createElement('strong');word.textContent='G _ T O';
      const keyboard=document.createElement('div');keyboard.className='pt-forca-keys';
      for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
        const key=button(letter,()=>{if(key.disabled)return;key.disabled=true;if(letter==='A'){word.textContent='G A T O';keyboard.querySelectorAll('button').forEach(item=>{item.disabled=true;});feedback.textContent='Acertou! Todas as ocorrências da letra são reveladas. Você completou a palavra.';}else feedback.textContent='Essa letra não completa a palavra. Experimente a letra A.';});
        key.disabled='GTO'.includes(letter);key.setAttribute('aria-label',letter+(key.disabled?', já revelada':', escolher letra'));keyboard.append(key);
      }
      stage.append(word,keyboard);
    } else if(game === 'traco') {
      stage.className='pt-stop';
      const drawing=document.createElement('div');
      drawing.innerHTML='<svg viewBox="0 0 160 120" width="160" height="120" role="img" aria-label="Desenho de demonstração"><g fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"><path d="M20 55 80 12 140 55M35 48v58h90V48M67 106V70h26v36"/><path d="M46 62h12v14H46z"/></g></svg>';
      stage.append(drawing,button('Casa',()=>{feedback.textContent='Acertou! Na partida, seu acerto fica escondido dos outros e vale mais pontos quanto antes chegar.';}),button('Gato',()=>{feedback.textContent='Ainda não. Veja o telhado e a porta e tente novamente.';}));
    } else if(game === 'stop') {
      const label=document.createElement('label');label.textContent='Animal com B';label.htmlFor='pt-stop-answer';
      const input=document.createElement('input');input.id='pt-stop-answer';input.type='text';input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocorrect','off');input.placeholder='Digite Baleia';input.maxLength=60;
      const check=button('Conferir resposta',()=>{const value=input.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();feedback.textContent=value==='baleia'?'Baleia começa com B e é um animal. Se for válida e só você a usar, vale 10 pontos; se outra pessoa também usar, vale 5.':'Tente escrever Baleia. Na partida, todos revisam se a resposta pertence à categoria.';});
      input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();check.click();}});
      stage.className='pt-stop';stage.append(label,input,check);
    }
    function grid(columns, count, setup) {
      stage.className = 'pt-demo-grid';
      stage.style.setProperty('--pt-columns', columns);
      stage.setAttribute('role', 'group');
      stage.setAttribute('aria-label', 'Tabuleiro de demonstração');
      return Array.from({length:count}, (_, i) => {
        const control = button('', () => {});
        stage.append(control);
        setup(control, i);
        return control;
      });
    }
  }
  let openedBy = triggers[0];
  triggers.forEach(trigger => trigger.addEventListener('click', () => { openedBy=trigger;index = 0; dialog.showModal(); render(); }));
  dialog.querySelector('.pt-head button').onclick = () => dialog.close();
  previous.onclick = () => { if (index > 0) { index--; render(); } };
  next.onclick = () => { if (index === steps.length - 1) dialog.close(); else { index++; render(); } };
  dialog.addEventListener('close', () => openedBy.focus());
})();
