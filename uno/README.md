# Uno — Prisma

Modos Online (2–6 pessoas) e Contra o computador (três adversários). Sem build, servido por HTTP. Interface e motor independentes dos outros jogos.

## Regras implementadas

- Baralho de 108 cartas, sete por participante e primeira carta numérica. Vence quem esvaziar a mão, sem placar acumulado entre partidas.
- Combina cor ou símbolo. Bloquear pula uma pessoa; inverter muda o sentido e, com duas pessoas, devolve a vez a quem jogou.
- Coringa comum e +4 escolhem a cor. Regra da casa aprovada: +2 sobre +2; +4 sobre +2/+4; nunca +2 sobre +4. Total acumulado comprado de uma vez, perdendo a vez. +4 livre, sem desafio (default desta implementação).
- Compra voluntária: uma carta. Se ela servir, só essa carta pode ser jogada; também é possível passar. Se não servir, passa automaticamente.
- Botão UNO com uma carta. Denúncia por outro jogador antes da próxima compra/jogada dá duas cartas ao infrator. A última carta encerra a partida imediatamente, inclusive +2/+4.
- Revanche exige aceite de todos os participantes restantes. Computadores aceitam quando o humano solicita.

## Rede e privacidade

Transporte de grupo adaptado de forca/room.mjs, com protocolo prisma-uno-1, prefixo uno, identidade autenticada, snapshots individuais e prazo de entrada de 25s. Reutiliza a configuração ICE em blackjack/peer-config.mjs. Dependência externa de sinalização/TURN permanece: não garante funcionamento em rede restrita.

Cada convidado recebe somente sua mão e contagens dos demais. Checkpoint público não contém mãos nem ordem de compra. O anfitrião executa o motor e, por isso, é confiável por pressuposto; isso não protege contra anfitrião modificado. Snapshot privado fica somente no armazenamento de sessão do anfitrião.

Reconexão do convidado preserva a partida; enquanto houver participante desconectado, a jogada aguarda retomada ou saída explícita. Recarregar o anfitrião recupera seu checkpoint privado. Se o líder abandonar a sala e a liderança migrar para um convidado sem checkpoint privado, a turma volta ao lobby para iniciar outra partida: não se inventam cartas nem se divulgam mãos para permitir migração.

## Arquivos

- game.mjs: baralho, regras, visões privadas e recuperação.
- room.mjs: transporte de salas em grupo.
- ui.mjs, index.html, style.css: telas, computador, mão e escolha de cor.
- img/capa.svg: capa vetorial no estilo do catálogo.

Tutorial integrado ao prisma-tutorial.js. Nenhum arquivo de teste criado ou alterado nesta implementação.
