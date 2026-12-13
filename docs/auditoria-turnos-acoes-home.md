# Turnos, ações indisponíveis e entrada da home

Revisão de 2026-12-12 com três agentes e a skill `gemini-frontend-design`. Os avisos existentes passam a explicar a disponibilidade real, sem novas faixas, cores ou sons. Regras, transporte, relógios das partidas e sequência de leitura do Blackjack permanecem preservados.

## Antes e depois por jogo

| Jogo | Antes | Depois / arquivos |
| --- | --- | --- |
| Damas | Pausa podia manter anúncio e seleção de turno | Pausa prevalece sobre turno; seleção bloqueada; casas associadas ao aviso e com `aria-disabled`. `tabuleiro/ui.mjs` |
| Xadrez | Mesmo problema de pausa; atualização sem novo lance podia não redesenhar o aviso | Mudança de pausa também atualiza a interface. “Sua vez” no próprio turno; lado da vez preservado no local. `tabuleiro/ui.mjs` |
| Jogo da Velha | Podia convidar a jogar enquanto enviava a jogada | “Enviando jogada…”, pausa e reconexão explicam o bloqueio; casas descrevem a mensagem. `jogo-da-velha/ui.mjs` |
| Connect Four | Contra o computador podia mostrar apenas o nome; queda podia manter “Sua vez” | “Sua vez” com instrução curta; espera, pausa e reconexão distintas, colunas associadas ao aviso. `connect-four/index.html` |
| Memória | Observador recebia “Escolha a segunda carta”; anfitrião desconectado podia clicar | Segunda carta só é pedida ao jogador ativo; espera de virada, pausa e reconexão explícitas. Cartas ocultas não expõem identidade em rótulo. `jogo-da-memoria/index.html` |
| Entre Pontos | Contra o computador não explicitava “Sua vez”; preenchimento podia esconder o aviso de queda | Disponibilidade, envio, preenchimento e vez do computador distintos; arestas descrevem o aviso. `entre-pontos/index.html` |
| Batalha Naval | Queda podia conservar convite para atacar | Pausa, reconexão, envio de tiro e vez do adversário distintos; grade associada ao aviso; pausa bloqueia disparo. `batalha-naval/index.html` |
| Blackjack | Pausa podia anunciar “Sua vez”; controles habilitados no estado final | Comprar/parar e destaque de turno seguem estado jogável. Pausa, reconexão e envio prevalecem sobre convite a jogar. `blackjack/ui.mjs` |
| Uno | Desconectado podia mostrar o próprio nome como jogador da vez | Reconexão/pausa explícitas; ações indisponíveis coerentes. Dica contextual explica compras acumuladas, carta recém-comprada e segundo toque de confirmação. `uno/ui.mjs` |
| Forca | “Sua vez” permanecia com teclado desabilitado na desconexão; dica genérica para quem aguardava | Mensagem de reconexão junto ao teclado, vez de cada participante e letra ainda não usada. Local preserva passagem privada e nome da vez; preparação e continuação explicam indisponibilidade. `forca/ui.mjs`, `forca/index.html` |
| Stop | STOP desabilitado podia dizer apenas “Encerrar rodada” durante queda | Explica reconexão, espera inicial ou prazo encerrado. Rascunhos continuam editáveis offline: Stop tem respostas simultâneas e não recebe um turno individual artificial. Continuação aguarda conexão/líder. `stop/ui.mjs` |
| Traço | Escolha/tempo vencido ou queda podiam manter convite a agir | Escolha, desenho, palpite, acerto e fim separados. Relógio atualiza bloqueios e mensagem mesmo antes de novo snapshot; ferramentas e opções de palavra indisponíveis no prazo vencido. Palpites e escolhas associados às dicas. Continuação exclusiva do líder, após conexão. `traco/ui.mjs`, `traco/index.html` |

Os controles continuam próprios de cada jogo. Nos modos locais, o nome/lado da vez evita sugerir um único dono do aparelho. Estados encerrados não convidam a jogar. Durante a partida, ausência/pausa/envio não devem exibir um convite incompatível com a ação disponível. Erros de jogada e conexão continuam nas áreas existentes.

## Abertura da página inicial

`prisma-home-opening.js` mantém o círculo e o tempo de preparação existentes. Antes, os cards tinham deslocamento de 180 ms e sequência curta. Agora cada card entra em 760 ms, subindo 28 px com escala inicial .94 e inclinação alternada de ±1,4°. Acomoda em -3 px / escala 1.012 antes da posição final. Cascata de 55 ms, limitada a 385 ms: a sequência dos cards termina em até 1,145 s depois da liberação.

O texto não desaparece, o layout final é o mesmo e os controles ficam disponíveis. Interação cancela a animação, inclusive durante o loader, evitando uma entrada tardia. Movimento reduzido libera diretamente; retorno interno/histórico/cache não repete a abertura. Cabeçalho continua com 180 ms; mínimo de preparação de 450 ms e fallback independente de 2 s preservados. Roleta, som, topo compacto e descrições apenas no desktop preservados. Sem efeitos contínuos.

## Validação

- 324 testes passaram na suíte completa, incluindo regressões que falhavam antes das correções: estados de turno, pausa, envio, reconexão, prazo, privacidade e abertura.
- Testes novos em `tabuleiro/turn-classics.test.mjs`; ampliados `blackjack/ui.test.mjs`, `uno/ui.test.mjs`, `forca/ui.test.mjs`, `stop/ui.test.mjs`, `traco/ui.test.mjs` e `prisma-home-opening.test.mjs`.
- Revisão independente dos grupos e cartas/tabuleiros; sintaxe e `git diff --check` conferidos.
- Conferência visual não concluída: a tentativa de iniciar o navegador falhou com `CreateProcessWithLogonW failed: 32`. Os testes simulados não aprovam aparência real da animação nem latência/presença entre aparelhos.

Validar manualmente home no celular/computador, claro/escuro, movimento reduzido e clique durante entrada; nas partidas, conferir troca de turno, segundo toque/carta, pausa e reconexão com dois perfis/aparelhos. Sem alteração de servidor, SQL ou publicação no Supabase. Mudanças locais, aguardando pedido de envio ao Git.
