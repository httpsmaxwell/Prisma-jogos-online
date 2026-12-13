# Tutoriais e regras implementadas

Revisão de 2026-12-13 dos12jogos, com três agentes e a skill `gemini-frontend-design`. A referência foram os motores locais/online, configurações e testes do repositório. Não foram substituídas variantes do Prisma por regras genéricas de outros sites.

As explicações continuam dentro do tutorial, sem novos textos nas páginas principais. O componente, o fluxo de passos e os exercícios permanecem compartilhados em `prisma-tutorial.js`.

## Conferência por jogo

| Jogo | Conferido no funcionamento real | Correção / decisão |
| --- | --- | --- |
| Entre Pontos | Quarto lado dá ponto e nova jogada; cadeias automáticas; limite online faz jogada automática | Tutorial usa nomes reais Dois toques/Preenchimento, explica cadeias de pelo menos dois quadrados com três lados e o limite opcional de30s. Motor preservado |
| Connect Four | Gravidade, coluna cheia, quatro em linha, empate, alternância do início e desafio contra computador | Regras básicas já corretas. Explicado que Desafio: vire o jogo começa com ameaça de três peças do rival |
| Batalha Naval | Cinco navios, tiros em casas livres, acerto também passa a vez, vitória por frota e disparo automático no limite | Limite opcional de30s explicado. Exercício tinha eixos transpostos; letras agora são linhas e números colunas, mantendo o navio em A2/B2 |
| Memória | Par dá1ponto/nova vez, erro fica1,8s, Risco & Roubo dá ponto ao rival por erro com carta previamente vista; revanche normal mantém placar | Tutorial explica placar acumulado e alternância nas partidas normais, separando o desafio5pares/12tentativas. Corrigido defeito de reinício do desafio, descrito abaixo |
| Damas | Captura obrigatória e máxima, captura para trás, continuação com mesma peça, promoção ao terminar lance, repetição tripla e contador de quietude | “40 jogadas” passou a “40 lances”, pois a contagem é por turno individual. Sem mudança de regra |
| Xadrez | Movimentos, promoção escolhida, roque/en passant, xeque, relógio/acréscimo, material, empates | Primeiro ensina objetivo/movimentos. Acrescentados empates automáticos por repetição tripla,50lances por lado e material insuficiente. Timeout descrito como verificação de material, evitando prometer um solucionador geral de posições mortas |
| Velha | Linhas, empate, alternância X nas ímpares/O nas pares, exercício | Tutorial já correspondia ao motor; preservado |
| Blackjack | Uma carta inicial, ás1, figuras10, banca até17 no solo/local, online sem banca, leitura do exercício6→16→20→25 | Explicado término automático da vez ao chegar a21 e empate se os dois estouram no duelo. Variante e tempos da banca preservados |
| Uno | Sete cartas, compras acumuladas+2/+4, inversão com duas pessoas, UNO, última carta imediata, capacidade e revanche por todos | Regras da casa já corretas. Acrescentado empate por monte esgotado sem jogada possível; motor preservado |
| Forca | Letras usadas indisponíveis, seis erros compartilhados, pontos por letra/final, autor não adivinha, Solo progressivo e revanche | Exercício agora desativa G/T/O já reveladas e encerra teclado ao completar GATO. Tutorial distingue Solo/local/online, erro mantém desafio e revanche reinicia dificuldade inicial |
| Stop | Oito categorias, escolha do líder, roleta antes do relógio, tempos configuráveis,10/5/0, revisão/votos, penalidade−2 | Tempos120s/30s identificados como padrão ajustável. Explicado que ninguém vota na própria resposta e empate dos votos mantém resposta com letra correta válida |
| Traço | Dois a oito, escolha20s, palavra automática, ordem sorteada, presentes desenham,40–100por rapidez e30ao artista | Números e avanço exclusivo do líder explicitados, sem afirmar que ausência pausa relógio ou exigir acerto de quem está desconectado |

## Defeito funcional encontrado na Memória

O desafio reiniciava tentativas, mas herdava o placar anterior. Com5pontos de uma tentativa anterior, um único par na seguinte levava a6pontos e vitória, contradizendo a meta apresentada de conquistar5pares naquela tentativa.

`jogo-da-memoria/index.html` agora zera `scores` **somente dentro do ramo de desafio ativo**. Configuração4×4/Clássico/início do jogador continua própria do desafio. Partidas normais e online preservam o placar acumulado e suas opções, inclusive quando o seletor local ficou marcado. Não houve mudança no adaptador online ou no cálculo competitivo.

## Evidências e arquivos

- Conteúdo e demonstrações: `prisma-tutorial.js`.
- Novos testes de demonstração: `prisma-tutorial-practice.test.mjs`, com Forca, coordenadas/afundamento da Naval e sequência da variante Blackjack.
- Regressão do desafio: `jogo-da-memoria/challenge-reset.test.mjs`, executando `newGame`, `pick`, `settleMemoryChallenge` e `PrismaChallenges` reais.
- Fonte de regras: `tabuleiro/damas.mjs`, `tabuleiro/chess-clock.mjs`, `xadrez/vendor/chess.mjs`, `jogo-da-velha/game.mjs`, `entre-pontos/cloud-engine.mjs`, adaptadores em `batalha-naval/`, `jogo-da-memoria/`, `blackjack/game.mjs` e motores `stop/game.mjs`, `forca/game.mjs`, `uno/game.mjs`, `traco/game.mjs`.
- A falha do exercício da Forca, a coordenada da Naval e a vitória herdada no desafio foram reproduzidas antes das respectivas correções. Revisão independente dos textos dos grupos e tabuleiros sem achados bloqueantes.

Suíte completa final: **351/351 testes passaram**, incluindo as seis regressões novas de demonstração/desafio. Sintaxe do tutorial e `git diff --check` aprovados. A execução usa motores/DOM simulados: não equivale a conferência visual ou multiplayer real em aparelhos. Nesta revisão, não foi repetida a tentativa de navegador já bloqueada pelo erro Windows32; a aparência dos passos novos permanece pendente de conferência visual.

Sem Git/deploy nesta etapa. Mudanças do cliente e do exercício local; sem alteração de SQL, funções ou publicação no Supabase. Tempos de apresentação, sons, temas e voo aprovado dos cards para a roleta preservados.
