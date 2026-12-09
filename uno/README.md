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

## Interface e computadores (2026-12-09)

- Cartas com índice nos dois cantos, símbolo de cor (● ■ ▲ ★) para quem não distingue bem vermelho e verde e coringas de quatro cores.
- A cor ativa aparece em um aro ao redor da carta do descarte e em uma etiqueta com o sentido da mesa; vale também depois de um coringa.
- A mão fica ordenada por cor e valor; cartas jogáveis sobem e as demais escurecem. Com mais de seis cartas elas se sobrepõem. Toque uma vez para escolher e outra para jogar.
- Linha de dica acima da mão diz o que fazer (jogar, comprar, responder à compra acumulada, passar).
- UNO! pode ser armado com duas cartas, na sua vez, e a jogada já sai com UNO. Com uma carta e ainda sem chamar, o botão pulsa. O protocolo online já aceitava o campo `uno` na jogada.
- Adversários mostram um leque com a quantidade de cartas e destacam UNO; o monte mostra quantas cartas restam. Vibração curta e título da aba avisam a sua vez. Movimento respeita a preferência por reduzir animações.
- Computadores (bot.mjs): guardam coringas, usam +2/+4/bloquear sob ameaça de UNO, escolhem a cor que mais têm e às vezes esquecem de chamar UNO (85% de acerto), o que torna a denúncia útil. Pensam entre 0,9 e 1,5 s.
- Correção: quem saía na própria vez fazia a vez voltar ao primeiro jogador da lista em vez do seguinte.

## Arquivos

- game.mjs: baralho, regras, visões privadas, recuperação e ordenação da mão.
- bot.mjs: estratégia dos computadores (pura, sem acesso ao estado).
- room.mjs: transporte de salas em grupo.
- ui.mjs, index.html, style.css: telas, computador, mão e escolha de cor.
- game.test.mjs: `node --test uno/game.test.mjs` (empilhamento, UNO, saída na vez, ordenação, bots e 40 partidas simuladas).
- img/capa.svg: capa vetorial no estilo do catálogo.

Tutorial integrado ao prisma-tutorial.js.
