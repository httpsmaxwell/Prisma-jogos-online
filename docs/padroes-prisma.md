# Padrões do Prisma

Referência de implementação dos doze jogos. Atualizada em 2026-12-10. As regras e o conteúdo de cada jogo continuam próprios; apresentação e comportamento de conexão devem seguir o mesmo contrato de experiência.

## Nomes exibidos

| Função | Nome |
|---|---|
| Jogar por convite | Online |
| Adversário controlado pelo jogo | Contra o computador |
| Nome do adversário automático no placar | Computador |
| Duas pessoas no mesmo aparelho | 2 jogadores |
| Palavra sorteada sem adversário na Forca | Solo |
| Registrar sala | Criar sala |
| Abrir o formulário de código | Entrar com código |
| Confirmar entrada | Entrar na sala |
| Compartilhar convite | Compartilhar convite |
| Copiar URL | Copiar link |
| Abrir a prévia do convite em QR | Mostrar QR Code |
| Jogador inicial do aparelho | Seu nome ou Jogador 1 no modo local |

Stop oferece apenas Online; Forca oferece Online, Solo e 2 jogadores. O catálogo usa os mesmos nomes completos, sem Contra IA, 2P ou Multiplayer. Identificadores internos, protocolos existentes e nomes escolhidos pelo próprio usuário não devem ser reescritos por essa regra.

## Da home até a partida

- Ordem dos modos: Online, Contra o computador/Solo, 2 jogadores, Entrar com código e Tutorial; mostrar apenas os modos existentes. Configuração: nomes, opções essenciais, Personalizar partida, Criar/Jogar e Tutorial. A ordem deve ser real no DOM e no foco, não apenas no CSS.
- Convite prioriza Compartilhar, Copiar link e QR antes do código manual. Comparação por jogo em [ordem das ações](auditoria-ordem-acoes.md).

- Na home, manter o catálogo compacto, Aleatório centralizado e Retomar sala visível quando há participação ativa confirmada. Ao voltar do jogo, mostrar novamente a grade se a página voltar do cache do navegador.
- Preservar a animação aprovada dos cards subindo da grade para formar a roleta: voo de 1000 ms, cascata de 55 ms e curva `cubic-bezier(.22,.65,.2,1)`. Não remover nem substituir esse efeito ao refinar a abertura da home. Medir apenas `.game[data-roulette-game]`, os mesmos jogos de `GAMES`; atalhos extras como GTA 6 não entram no sorteio nem podem cancelar o voo. Movimento reduzido mantém a alternativa direta. Giro de 4,4 s e ações de confirmação permanecem separados da chegada dos cards.
- A abertura da home reutiliza a órbita dos convites enquanto prepara as capas visíveis, com liberação independente após no máximo 2 s. Cabeçalho entra em 180 ms; cards em 760 ms, subida de 28 px, escala .94 e inclinação alternada discreta com acomodação. Cascata de 55 ms limitada a 385 ms, sem apagar texto ou bloquear ações. Movimento reduzido libera sem espera visual e interação cancela efeitos, inclusive durante o loader. Retorno por histórico/cache ou link interno de jogo não repete a abertura; acesso direto, link externo e recarga mantêm a abertura. Não depender do Supabase para liberar a página.
- Usar `prisma-pregame.css` nos menus, formulários e lobbies, carregado depois das folhas específicas do jogo. Aplicar `prisma-lobby` no cartão raiz da sala; manter componentes e estilos compartilhados fora de sobrescritas locais. Aplicar `prisma-step` quando configuração e lobby alternam painéis dentro da mesma tela. A entrada dura 180 ms, acompanha movimento reduzido e não reinicia quando a lista de participantes é atualizada.
- Em lobby, colocar a saída e o estado da conexão no topo, depois o título, as ações de convite e o código copiável como alternativa manual. Usar Aguardando amigo nos duelos e Aguardando a turma nos grupos. Dar prioridade a Compartilhar convite, seguido de Copiar link e Mostrar QR Code lado a lado. Disponibilizar as ações após confirmar a sala.
- `prisma-invite.js` cuida da abertura pelo hash válido e do compartilhamento nativo. O carregamento usa órbitas suaves com pontos coloridos e indicador nas mensagens assíncronas, estáticos com movimento reduzido. Se compartilhar estiver indisponível ou falhar, usar a ação de copiar link do jogo. Cancelar a folha de compartilhamento devolve o usuário ao lobby.
- Nos jogos em grupo, a lista de participantes com números, cores estáveis e contagem vem depois do convite. Os duelos iniciam quando ambos entram, conforme o fluxo do jogo.
- Na pré-partida, manter as telas principais minimalistas e usar no máximo uma orientação curta e útil por etapa. Explicações e exemplos ficam nos tutoriais, que seguem acessíveis após as opções de configuração/entrada, sem anteceder o título; exercícios deixam claro que não alteram a partida. Ajustes opcionais usam details.prisma-settings-details com o mesmo botão Personalizar partida, descrição curta específica e seta. Nome e dificuldade essencial permanecem visíveis; jogos sem extras não recebem painel vazio. Não apagar escolhas nem mudar padrões. Erros de configuração devem abrir o painel correspondente.
- Textos auxiliares e descrições de opções usam pelo menos 14 px nas telas pré-partida. Preservar contraste dos temas e alvos de toque com pelo menos 44 px.

Auditoria por jogo e comparação antes/depois em [auditoria das telas antes da partida](auditoria-pre-partida.md).

## Navegação e escolhas

- Voltar preserva campos existentes. Avançar para uma partida descartada deve usar configuração com URL limpa, sem regravar convite antigo. Não ressuscitar partidas por histórico.
- Preferências guardam somente configuração pública. Restaurar apenas na entrada inicial sem convite e com menu visível; gravar somente quando o controle de configuração está visível e não há hash de sala. Não regravar preferências a partir de atualizações de sala ativa.
- Personalizar partida usa painel com fundo/borda neutros e seta. Tutorial é uma ação de ajuda discreta, sem preenchimento ou borda colorida, com foco visível e alvo44px. São controles visualmente distintos.
- Relatório antes/depois em [navegação, escolhas e controles neutros](auditoria-navegacao-controles-neutros.md).

## Botões e formulários

- Seleções de configuração usam estado acessível sincronizado com a seleção real, além de borda/contorno. Campos inválidos são destacados após a validação e a indicação é removida quando corrigidos, somente na pré-partida.
- Código de sala não usa correção automática ou capitalização. Nomes usam autocomplete nickname, teclado de texto e não sofrem correção automática. Preservar limites e obrigatoriedade do jogo. Botões sem envio usam type=button; dicas de teclado correspondem ao comportamento existente.
- Relatório em [botões e formulários no celular](auditoria-botoes-formularios.md).
- Tutoriais descrevem as variantes dos motores do Prisma, usando nomes reais dos controles e distinguindo padrões configuráveis, Solo/local/online e próxima rodada/revanche. Demonstrações podem simplificar adversário/tempo quando isso está explícito, mas devem respeitar ações válidas e coordenadas. Explicações detalhadas ficam no tutorial, sem sobrecarregar a tela principal. Auditoria em [tutoriais e regras](auditoria-tutoriais-regras.md). O desafio local da Memória reinicia pontos/tentativas; o placar das revanches normais continua acumulado.
- Campos antes da partida e de cópia usam `max(1rem,16px)`, acompanhando a preferência de fonte sem reduzir abaixo de16px. Não fixar altura das respostas de texto; manter mínimo de toque e permitir crescimento. Viewports dos12jogos/Turma solicitam `interactive-widget=resizes-content` sem bloquear zoom. Tratar como solicitação ao navegador, não garantia de teclado real; não simular aprovação visual por testes de código. Achados e limites em [celular, teclado e texto ampliado](auditoria-mobile-teclado-texto.md).

## Telas recorrentes

- Resultados, confirmações e QR usam o contrato de prisma-dialogs.css/js: largura até460px, borda/fundo dos temas, ações com alvo44px e foco visível. Privacidade opaca e bloqueio de Escape da pausa não fazem parte desse contrato.
- Confirmar saída prioriza Continuar jogando; ação secundária Sair da partida. Consequências específicas da Turma continuam explícitas. Resultado mantém informação antes das ações; não substituir próxima rodada por revanche.
- PrismaCopy centraliza confirmação acessível e alternativa selecionável quando a cópia automática falha, mantendo rótulos dos botões. QR continua na implementação existente.
- Comparação por jogo em [auditoria das telas recorrentes](auditoria-telas-recorrentes.md).
- Fim e continuidade: mostrar resultado e placar da série quando disponíveis; distinguir próxima rodada de revanche. A espera de revanche identifica aceites/faltantes e explica indisponibilidade por conexão/saída, respeitando o protocolo canônico de cada jogo. Priorizar continuar/jogar novamente e manter escolher outro jogo antes de sair, com consulta da última partida disponível. No iframe da Turma, troca e saída passam pelo coordenador e suas confirmações, sem abandonar apenas o jogo filho. Relatório em [fim de partida e continuidade](auditoria-fim-continuidade.md).

## Controles e acessibilidade

- Ao reconstruir grades, preservar a casa focada quando o foco estava na própria grade; não tomar foco de controles externos. Damas/Xadrez usam setas para navegação espacial, sem capturar Enter/Espaço/Tab nem combinações Alt/Ctrl/Meta/Shift. Título focado de tutorial referencia instrução/contador, sem anúncios contínuos. Relações ARIA e testes de DOM não equivalem à escuta de leitor de tela real. Evidências separadas em [jornada e acessibilidade](auditoria-jornada-acessibilidade.md).

- Carregar `prisma-controls.js` de forma síncrona no cabeçalho, antes dos motores: migra a preferência de áudio do jogo para `prisma_sound` e mantém compatibilidade com suas chaves anteriores. Tema continua em `prisma_theme`. Ambos sincronizam entre telas, abas e retorno do histórico.
- Sons de ação usam pico .05 e resultados .08, limitados a .10 por voz, pelo contrato `PrismaFeedback.audio`. Preservar timbres e manter ataque suave. Som desligado ou aba oculta impedem novas notas e vibração; nunca usar áudio como único retorno. Não alterar o som aprovado da roleta ao ajustar motores dos jogos. Ver `auditoria-sons-feedback.md` para cobertura e limites de cancelamento.
- O utilitário e `prisma-controls.css` oferecem controles vetoriais de 44 px no canto direito de menus, configuração, lobby e partida. Mostrar áudio somente onde existe motor; não criar sons para Stop, Forca, Traço ou Turma. Preservar os motores originais e evitar controles duplicados no iframe da Turma.
- Naval: navios de posicionamento são botões nativos com nome, tamanho e estado, foco preservado e seleção por Enter/Espaço. Casas atacadas identificam água/acerto/afundado; os dois últimos disparos ficam em texto com anúncio acessível.
- Destinos válidos de Damas têm anel de alto contraste, sem destaque da última jogada. Uno diferencia cartas jogáveis por contorno e símbolos maiores, preservando a confirmação por dois toques.
- Memória e Connect Four mantêm a descrição correspondente ao modo selecionado. Entre Pontos mostra efeito e estado dos alternadores; Stop resume a penalidade na configuração e mantém detalhes no tutorial.

## Conexão

- Apresentação comum: Conectando à sala… antes do primeiro estado confirmado; Reconectando… Sua sala continua salva. somente após confirmação. Usar connectionStatusText apenas nas fases técnicas, preservando erros e avisos de partida. Indicador ocupado termina no erro/sucesso; espera por jogador não é carregamento.
- Não apagar avisos de jogada ou penalidades ao recuperar conexão; limpar apenas a mensagem de conexão correspondente. Comparação em [auditoria de estados de conexão](auditoria-estados-conexao.md).

- Entrada e retomada têm prazo total de 25 segundos. Abrir o canal de dados não basta: o primeiro estado da partida precisa chegar. Cada tentativa pode ter um prazo menor.
- Ao vencer o prazo, encerrar tentativas pendentes e apresentar erro claro com nova tentativa disponível. Não permanecer em Conectando indefinidamente.
- Retornar do aplicativo de convite tenta recuperar sinalização/canal; canal saudável não é recriado e partida não é reiniciada.
- Callbacks de pares/canais antigos devem ser ignorados. Uma autenticação encerrada durante uma operação assíncrona não pode acrescentar participante fantasma.
- Só confirmar recuperação após estado válido ou publicação bem-sucedida. Limpar o aviso de conexão correspondente, preservando avisos diferentes, como penalidades.
- Reutilizar código e identidade/chave da mesma sessão ao tentar novamente. Finalizar temporizadores e observadores ao sair.
- Código de sala inexistente ou expirada é erro definitivo de entrada: preservar nome e código em formulário editável, encerrar carregamento e não oferecer reconexão da sala inexistente. Falha temporária de rede mantém a tentativa e a opção de reconectar; função do servidor indisponível não deve ser confundida com sala inexistente.
- Lobbies distinguem conexão com servidor de presença do adversário. Compartilhar e iniciar só ficam disponíveis quando seus requisitos estão confirmados, com motivo de espera visível. Sair do lobby com outras pessoas pede confirmação; sozinho sai imediatamente. Atualizações de presença não fecham uma confirmação de saída aberta.
- Canal silencioso: nos duelos modulares, heartbeat é negociado antes de aplicar watchdog, preservando compatibilidade com clientes antigos. Stop/Forca usam snapshots autenticados e seu próprio watchdog.

### Implementações atuais

| Jogos | Transporte ativo |
|---|---|
| Todos os doze jogos online | Supabase: autenticação anônima, estado privado persistente, visões individuais por RLS, Realtime e leitura HTTP alternativa |
| Damas e Xadrez | Cliente tabuleiro/supabase-room.mjs; regras de sala em tabuleiro/cloud-game.mjs |
| Entre Pontos, Connect Four e Jogo da Velha | Cliente entre-pontos/cloud-room.mjs; regras de sala em entre-pontos/cloud-engine.mjs |
| Blackjack, Memória e Batalha Naval | Cliente blackjack/cloud-client.mjs; serviço blackjack/server-common.mjs e adaptadores próprios |
| Stop, Forca e Uno | Adaptadores supabase-room.mjs e funções de cada jogo |

Os transportes PeerJS anteriores permanecem no código como alternativa pelas flags; salas antigas não são convertidas. As regras continuam específicas por jogo. Consultar [Supabase](supabase.md), [grupos](supabase-grupos.md) e [clássicos](supabase-classicos.md). Não publicar estado privado em snapshots públicos nem aceitar posição/baralho completo enviado por um participante. Os modos locais não dependem de rede.

### Avisos de presença nas salas persistentes

- Apresentação comum em prisma-connection.mjs: Conectado, Ausente temporariamente e Saiu da partida. Ausência temporária não revela o motivo da troca de aplicativo; não afirmar que alguém saiu para convidar sem essa informação.
- Falha de rede em sala já confirmada mostra Reconectando e informa que a sala continua salva. O alerta de erro aguarda 8s em primeiro plano, permitindo recuperação automática; enquanto a página está oculta, o aviso fica pendente. Sucesso cancela o alerta; fechar a sessão cancela os temporizadores.
- Código incorreto, identidade, jogada inválida e falha inicial continuam com erro imediato conforme o timeout de entrada. Não esconder erros reais de ação como se fossem apenas ausência.
- Nos oito duelos, perda temporária em sala Supabase não abre automaticamente o popup de encerramento. Saída explícita permanece distinta; resultado/revanche e transporte legado preservam seus comportamentos. A pausa dos duelos segue o contrato abaixo; os demais jogos e modos locais mantêm suas regras.

### Pausa por desconexão nos oito duelos

- Servidor comum em supabase/functions/_shared/duel-pause.mjs; metadados opcionais no checkpoint existente, sem SQL novo. Stop, Forca, Uno e modos locais não recebem esta pausa.
- Trocar de aplicativo envia aviso away; quedas abruptas são reconhecidas após30s sem presença. Clientes de duelos confirmam presença a cada cerca de5s em primeiro plano. Se o aviso não chegar, vale a detecção de silêncio.
- Servidor bloqueia jogadas, confirmações de frota e outras ações de partida durante a pausa. Mensagens sociais e recuperação continuam permitidas. A posição/mãos/frotas ficam preservadas.
- Relógios de Entre Pontos/Naval e intervalo do par incorreto na Memória ficam suspensos. Na retomada, os prazos são deslocados pelo tempo pausado; um timeout sem confirmação de presença do outro navegador não dispara jogada automática. Interface mostra o tempo congelado.
- Dialog Partida pausada usa os estilos existentes. Após60s de pausa, quem está conectado pode continuar esperando ou encerrar. Não há encerramento nem vitória automática pelo tempo; encerrar fecha a sala para ambos e não acrescenta pontos.
- Voltar no mesmo perfil retoma quando os dois estiverem presentes. Pausa e prazo de espera também sobrevivem ao fechamento/recarga e à troca de líder. API valida o prazo, inclusive para clientes modificados.

## Apresentação e efeitos

- Turnos usam “Sua vez” com orientação curta quando a ação está disponível ao jogador do aparelho; nos modos locais, identificar nome/lado. Explicar espera, envio, pausa, reconexão e prazo vencido na mensagem existente junto aos controles. Estado encerrado não convida a jogar; pausa/conexão/envio prevalecem sobre convite incompatível. Associar controles ao aviso por `aria-describedby`, sem anunciar relógio a cada segundo. Stop mantém respostas simultâneas e rascunhos offline, sem turno individual artificial. Comparação por jogo em [turnos e ações indisponíveis](auditoria-turnos-acoes-home.md).

- Diálogos usam backdrop #000a pela folha compartilhada prisma-qr.css; a tela de privacidade permanece opaca. Evitar ações/faixas de resultado duplicadas atrás do diálogo e manter Escape/retorno de foco. No Blackjack, cartas desktop usam56px e mantêm quebra de linha; mobile preserva40px.

- `prisma-pregame.css` limita a padronização a menus, formulários e convites.
- `prisma-feedback.js` define `lastMoveMs: 1400` e `celebrationMs: 2000`. A última jogada permanece visível, depois vem a celebração e então o popup de resultado/revanche.
- Oito jogos usam `tabuleiro/match-ui.js`; Stop/Forca usam os mesmos tempos nas suas sequências. Não disparar confete, abalo ou resultado extra antes da sequência compartilhada. Efeitos de uma jogada correta/incorreta continuam próprios de cada jogo.
- Respeitar `prefers-reduced-motion`. Movimento não pode ser condição para a partida funcionar.
- Campos de nome não recebem foco automático; palpites da Forca usam apenas o teclado A–Z da tela.
- Testar temas claro/escuro e ausência de rolagem horizontal. Não alterar o significado das opções para obter aparência igual.

## Verificação reproduzível

- Testes Node: `node --test` com os arquivos `*.test.mjs` do projeto. Não é necessário instalar dependências para essas suítes.
- `scripts/audit-browser.cjs`: servidor local temporário, navegação nos dez jogos, capturas, erros JavaScript e geometria. Bloqueia serviços externos: não valida online.
- `scripts/audit-online.cjs`: transporte online ativo em dois contextos isolados; cria sala, entra por link e recarrega convidado. Para entrada manual, use `PRISMA_ENTRY=code`; `PRISMA_GAMES` aceita lista de pastas separadas por vírgula. No Naval, confirma as duas frotas antes de avaliar a partida.
- Ambos recebem três argumentos: caminho do módulo Playwright instalado, executável Chromium instalado e diretório de artefatos. Não instalar pacotes nem codificar caminhos pessoais no programa. Em ambientes que bloqueiam loopback, a execução local exige autorização para sair dessa restrição.
- Evidência em navegador no mesmo computador não equivale a aparelhos diferentes em redes diferentes. Separar os dois resultados no plano e nas respostas ao usuário.

- 2026-12-11: transições de menus com texto legível desde o início, até 180 ms; Forca e Blackjack disponibilizam ações finais imediatamente. Reações aparecem no fluxo da página apenas online. Controles de áudio identificam som do jogo; a home identifica som da roleta.

## Traço (Gartic)

Novo jogo em `traco/index.html`, com salas Supabase de 2 a 8 pessoas e retomada pelo convite. O servidor controla escolhas privadas, prazos, palpites, pontos e ordem sorteada de artistas a cada rodada. Desenhos usam coordenadas normalizadas e lotes limitados para persistência; prévias rápidas usam Broadcast privado por rodada/artista, com RLS exclusiva na migração `202612110001_traco_live_drawing.sql` (`npm run deploy:traco-live`). Limpar/desfazer só pelo artista e invalidam prévias anteriores. A interface mantém pré-partida, convite, QR e participantes compartilhados. Publicação da função `traco` por `npm run deploy:traco`; as tabelas de salas existentes são reaproveitadas.

## Relógio e material do Xadrez

- Configurações locais, contra o computador e criação online oferecem Sem relógio (padrão), 5, 10 ou 15 minutos por pessoa. Mais opções contém acréscimo de 0, 2, 5 ou 10 segundos por lance. Configuração do criador é autoritativa; convites não a substituem. Salas antigas e partidas da Sala da turma começam sem relógio por padrão.
- Dois relógios discretos mostram Brancas/Pretas, com borda da vez e números tabulares, sem anúncios contínuos de leitor de tela. No online, o servidor decide o prazo e o resultado; o cliente só projeta os segundos e pede sincronização ao chegar a zero. Pausa por desconexão congela o tempo, retomada preserva o saldo e revanche reinicia os relógios com o mesmo controle.
- Vantagem de material usa a posição atual: peão 1, cavalo/bispo 3, torre 5, dama 9, rei sem valor numérico. Mostrar Material equilibrado ou Brancas/Pretas +N; não tratar esse saldo como placar de vitória. Promoções e en passant são refletidos pelo tabuleiro canônico. Explicações detalhadas ficam no tutorial.
- Timeout usa critérios de material insuficiente por lado para empate, incluindo rei sozinho, cavalo contra rei/dama e bispos na mesma cor sem peões/cavalos. Não é um solucionador de fortalezas ou de todas as posições mortas possíveis.

## Sala da turma

- O coordenador em `turma/index.html` mantém o convite `turma-xxxxxxx` entre os 12 jogos. Não é um jogo adicional. Usa o mesmo padrão de pré-partida, convites, QR, cores dos participantes, tema e reconexão.
- A turma aceita de 2 a 8 pessoas. Todos os membros precisam estar conectados antes de abrir a partida; o líder pode remover ausentes somente no lobby. A seleção respeita o total de membros: duelos para duas pessoas, Uno até seis e Stop/Forca/Traço até oito, sem excluir excedentes silenciosamente.
- O líder usa **Jogar juntos** para abrir a partida e **Escolher outro jogo** para encerrá-la e devolver todos à seleção. O convite público continua igual. Chegadas durante uma partida aguardam o próximo jogo e não recebem visões privadas da partida atual.
- Confirmar **Sair da turma** como participante da partida encerra essa partida e devolve os demais ao lobby; a confirmação precisa explicar isso. A saída de uma pessoa que apenas aguardava o próximo jogo não interrompe quem já joga. A saída interna de um jogo permanece própria dele, e a barra da turma continua disponível.
- `turma/room.mjs` mantém o coordenador conectado enquanto o jogo roda no iframe. `turma/bridge.mjs` prepara a sessão atribuída antes da abertura e conserva o iframe durante atualizações de presença. A home retoma a turma, evitando preferir o convite interno de uma partida.
- O endpoint `/functions/v1/turma` reutiliza os motores existentes e conserva as mesmas identificações. A turma transmite somente metadados; as visões individuais continuam nas partidas. Sala vazia segue a expiração compartilhada de 90 segundos.
- `202612120001_shared_party.sql` fornece troca atômica com versão/recibo e vínculo privado `prisma_party_children`. Guards bloqueiam identificações externas no estado e nas visões das partidas internas sem alterar os 12 handlers. Publicação seletiva: `build:turma`, `deploy:turma-sql`, `deploy:turma`, depois Git/Netlify. A implementação local e os testes com banco simulado ainda exigem migração real e conferência entre aparelhos após publicação. Detalhes em [turma/README.md](../turma/README.md).
