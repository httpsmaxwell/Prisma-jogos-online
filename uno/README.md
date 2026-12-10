# Uno — Prisma

Modos Online (2–6 pessoas) e Contra o computador (um a cinco adversários; Fácil, Médio ou Difícil). Sem build, servido por HTTP. Interface e motor independentes dos outros jogos.

## Prontidão no lobby online

Antes de iniciar, cada pessoa, inclusive o líder, confirma **Estou pronto**. A sala mostra quantos participantes estão prontos; somente o líder inicia, com pelo menos duas pessoas e todos conectados e confirmados. É possível cancelar a própria confirmação.

Retornar à sala após recarga/desconexão exige confirmar novamente. Ao sair temporariamente do lobby para compartilhar o convite, a confirmação é retirada sem encerrar a participação. Mudança real das regras também desmarca todos. O líder pode remover outros participantes ausentes do lobby para liberar o grupo; jogadores conectados não podem ser removidos por essa ação. Modos locais e regras das partidas permanecem iguais.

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

Reconexão do convidado preserva a partida; enquanto houver participante desconectado, a jogada aguarda retomada ou saída explícita. Após 30 segundos de desconexão durante partida/resultado, o líder pode encerrar manualmente sua participação; no lobby, pode removê-lo antes de iniciar. Ninguém é removido automaticamente por trocar de aplicativo. O motor e o botão de início exigem todos os participantes conectados. Recarregar o anfitrião recupera seu checkpoint privado. Se o líder abandonar a sala e a liderança migrar para um convidado sem checkpoint privado, a turma volta ao lobby para iniciar outra partida: não se inventam cartas nem se divulgam mãos para permitir migração.

## Interface e computadores (2026-12-09)

- Cartas com índice nos dois cantos, símbolo de cor (● ■ ▲ ★) para quem não distingue bem vermelho e verde e coringas de quatro cores.
- A cor ativa aparece em um aro ao redor da carta do descarte e em uma etiqueta com o sentido da mesa; vale também depois de um coringa.
- A mão fica ordenada por cor e valor; cartas jogáveis sobem e as demais escurecem. Com mais de seis cartas elas se sobrepõem. Toque uma vez para escolher e outra para jogar.
- Linha de dica acima da mão diz o que fazer (jogar, comprar, responder à compra acumulada, passar).
- UNO! pode ser armado com duas cartas, na sua vez, e a jogada já sai com UNO. Com uma carta e ainda sem chamar, o botão pulsa. O protocolo online já aceitava o campo `uno` na jogada.
- Adversários mostram um leque com a quantidade de cartas e destacam UNO; o monte mostra quantas cartas restam. Vibração curta e título da aba avisam a sua vez. Movimento respeita a preferência por reduzir animações.
- Computadores (bot.mjs), no nível Médio: guardam coringas, usam +2/+4/bloquear sob ameaça de UNO, escolhem a cor que mais têm e às vezes esquecem de chamar UNO (85% de acerto), o que torna a denúncia útil. Pensam entre 0,9 e 1,5 s.
- Correção: quem saía na própria vez fazia a vez voltar ao primeiro jogador da lista em vez do seguinte.

## Arquivos

- game.mjs: baralho, regras, visões privadas, recuperação e ordenação da mão.
- bot.mjs: estratégia dos computadores (pura, sem acesso ao estado).
- room.mjs: transporte de salas em grupo.
- ui.mjs, index.html, style.css: telas, computador, mão e escolha de cor.
- game.test.mjs: `node --test uno/game.test.mjs` (empilhamento, UNO, saída na vez, ordenação, bots e 40 partidas simuladas).
- img/capa.svg: capa vetorial no estilo do catálogo.

Tutorial integrado ao prisma-tutorial.js.

## Melhorias de continuidade e UX — 2026-12-09

- Voltar encerra também engine e timers do computador, mantendo a etapa anterior sem retorno forçado à partida.
- Revanche informa aceites e nomes pendentes. O jogador inicial alterna. Ausente pode ser removido pelo líder após o prazo de reconexão, permitindo continuar; se restar uma pessoa, o resultado explica vitória por saída.
- As cartas de quem sai são devolvidas e embaralhadas no monte. Jogador removido não pode voltar durante a mesma partida.
- Adversários em faixa horizontal compacta; pulsos repetidos substituídos por destaques estáticos. Última jogada por 1,4s, celebração por 2s e só então popup, usando os tempos compartilhados.
- Computador permite de 1 a 5 bots, com opções lembradas no navegador. Fácil escolhe cartas legais aleatórias e esquece UNO com maior frequência; Médio mantém a estratégia; Difícil usa estratégia e denuncia/chama UNO com maior consistência. Todos enxergam somente a própria mão.
- Regras da casa disponíveis no lobby e tutorial atualizado para UNO antecipado, +4 livre e vitória com carta de compra.
- Hash malformado não impede abrir o jogo. Checkpoints privados têm validação de cartas/IDs e formato.
- Se o monte não puder ser reabastecido, a compra informa a quantidade real; não reutiliza uma carta antiga como comprada. Se todos passarem consecutivamente sem conseguir comprar, encerra em empate.
- Migração sem checkpoint privado continua voltando ao lobby com explicação. Continuidade perfeita sem expor mãos requer uma solução própria e não é prometida por esta atualização.
- O líder acompanha confirmações de estado dos convidados: um canal sem resposta por mais de 15 segundos é marcado como desconectado. O prazo de 30 segundos para saída manual começa após essa detecção, sem expulsão automática.

## Design e efeitos — 2026-12-09

- Paleta viva nas quatro cores, preservada também nas cartas desabilitadas; amarelo forte e vermelho vivo. Botões de compra e UNO com maior contraste, mesa texturizada discreta e largura de até 1040px somente durante a partida. Temas e disposição principal preservados.
- Voo curto de carta entre mão/adversário e descarte; compra com verso da carta do monte para o participante, sem revelar mãos alheias. Pequeno pulso nas ações especiais; respeita movimento reduzido.
- Sons sintetizados curtos de compra/jogada, sem música, com botão visível e preferência prisma_uno_sound. Som requer interação inicial do usuário para desbloquear áudio no navegador.
- Confete na celebração de vencedor antes do popup; empate não recebe confete. Histórico completo da partida atual, do mais recente ao mais antigo, registra somente ações públicas e reinicia na revanche. Incluído nas visões/checkpoints para sincronização e retomada.
- Sair usa popup próprio. Confirmação encerra a interface e cancela timers/efeitos imediatamente; a notificação de saída online segue em segundo plano. Não depende de confirm nativo nem espera o fechamento da rede.

## Salas persistentes no Supabase

A versão local seleciona o Supabase em uno/online.mjs conforme prisma-supabase-config.mjs (unoEnabled=true). O transporte PeerJS anterior permanece em room.mjs para referência/retorno controlado. A configuração e os limites atualizados estão em [docs/supabase.md](../docs/supabase.md).

Neste transporte, o motor completo roda no servidor e o checkpoint fica no banco, sem depender de um anfitrião confiável no navegador. Fechar/reabrir a aba preserva o assento enquanto a identidade anônima permanecer no perfil. Troca de liderança não precisa reiniciar as mãos. Ausência é calculada no servidor, e salas têm expiração inicial de 24h de inatividade. As limitações de migração sem checkpoint privado descritas acima se referem ao transporte PeerJS antigo. A integração inicial foi enviada ao Git em 2026-12-09; o roteiro atual de publicação está na documentação compartilhada.
