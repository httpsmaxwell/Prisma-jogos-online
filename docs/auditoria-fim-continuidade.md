# Fim de partida e continuidade

Revisão de 2026-12-13 dos 12 jogos e da Sala da turma. Foram usados três agentes e a skill `gemini-frontend-design`, com reprodução dos problemas por testes antes das correções. O foco foi o comportamento dos caminhos finais, aproveitando a apresentação compartilhada existente.

## Contrato de interação

- Resultado informa vencedor/empate e placar quando há pontuação ou série. Pontos de material do Xadrez continuam separados de vitória.
- Próxima palavra/desenho/rodada não é uma revanche. Jogos com avanço exclusivo do líder continuam seguindo essa regra; duelos e Uno mantêm seus protocolos de aceite.
- Ações finais priorizam continuar/jogar novamente, depois escolher outro jogo e sair. Consulta da última partida/palavra/desenho/respostas continua disponível.
- A espera de revanche explica aceites e o que falta; reconexão e saída explícita não são apresentadas como a mesma situação.
- Dentro da Turma, escolher outro jogo devolve o grupo à seleção pelo coordenador, com confirmação de encerramento da partida atual. Sair da turma tem consequência própria e explícita. O convite estável é preservado.

## Antes e depois por jogo

| Jogo | Achado / comportamento anterior | Ajuste ou preservação |
| --- | --- | --- |
| Entre Pontos | Popup compartilhado ignorava o placar fornecido pelo jogo; aviso inicial de revanche vazio | Placar visível e progresso de aceite na área existente; acesso a outro jogo antes de sair |
| Connect Four | Mesmas lacunas do popup; reinício contra computador já tinha regressão própria | Apresentação comum de placar/aceite, preservando o reinício e a alternância do computador |
| Batalha Naval | Resultado e continuação dependiam do popup comum | Mesmo contrato comum, preservando vitória por frota e regras de preparação |
| Memória | Resultado e revanche usavam o componente comum | Placar e aceites apresentados sem expor cartas ocultas nem alterar o turno/par |
| Damas | Aceites nativos recebidos em snapshots não eram detalhados no popup | Metadados canônicos de revanche alimentam a apresentação, preservando o protocolo nativo |
| Xadrez | Mesmo fluxo nativo dos tabuleiros | Mesma apresentação de aceites e placar da série; relógio/material e empate preservados |
| Velha | Votação nativa sem progresso detalhado no resultado | Progresso sincronizado com os estados recebidos, sem outro protocolo de revanche |
| Blackjack | Popup não exibia a série fornecida | Placar da série e continuidade comuns; uma carta inicial, ás 1 e leitura das compras do computador preservados |
| Stop | Ranking e avanço pelo líder já explícitos; opção de outro jogo vinha depois de sair | Ordem das ações alinhada, mantendo confirmação dos pontos, respostas e liderança |
| Forca | Final dizia apenas “Ranking final/Confira o placar”, sem declarar vencedor/empate | Resumo explícito do resultado e pontuação, inclusive Solo; próxima palavra e passagem privada preservadas |
| Uno | Espera de revanche não explicava queda local; empate podia receber efeito de derrota | Contexto de conexão/aceites claro e celebração de empate correta; votação existente preservada |
| Traço | Liderança do próximo desenho já correta; motivo de saída do artista pouco explícito no resultado | Resultado canônico explica saída do artista; escolha de outro jogo e saída ordenadas; pontuação por rapidez preservada |

## Sala da turma

Os links para a home já eram interceptados, mas botões internos de “Sair da partida” podiam desmontar apenas o jogo filho e deixar o coordenador com partida ativa. A bridge passa a encaminhar essas saídas à confirmação da turma antes dos listeners internos, com rótulo correspondente apenas no iframe.

O líder confirma a troca; convidados recebem orientação para pedir ao líder, sem abandonar o iframe. O retorno pendente tem mensagem própria e sobrevive a atualizações de presença. Confirmações de saída não devem desaparecer por heartbeat. Chegadas que aguardam o próximo jogo continuam sem acesso à partida atual.

## Troca entre dois amigos

Na camada `prisma-party.js`, uma recusa imediata do transporte ao enviar aceite/preparação/confirmação podia manter “Preparando…” ou agendar navegação de apenas um lado. Agora o aceite recusado permite nova tentativa; recusas das etapas seguintes encerram a tentativa com explicação, sem navegar.

Essa correção verifica a resposta local do transporte. Não promete entrega remota quando a fila aceita um pacote: seguem válidos os mecanismos e prazos do protocolo existente. O caminho com dois participantes simulados cobre oferta, consentimento, confirmações e destino com o mesmo código.

## Arquivos e verificação

- Resultados dos oito duelos: `tabuleiro/match-ui.js`, `tabuleiro/match-ui.css` e adaptadores de interface que fornecem o progresso nativo.
- Grupos: `stop/`, `forca/`, `uno/` e `traco/`, nas interfaces/HTMLs de resultado e testes.
- Turma: `turma/ui.mjs`, `turma/bridge.mjs` e respectivos testes de coordenação/iframe.
- Troca entre amigos: `prisma-party.js` e regressão `prisma-party.test.mjs`.
- Relatório e padrão compartilhado: este documento e `docs/padroes-prisma.md`.

Suíte completa final: **345/345 testes passaram**. Sintaxe dos módulos e de 11 scripts inline válida; `git diff --check` aprovado. O principal revisou a integração e acrescentou regressões de navegação em nova aba e de protocolo nativo. Os testes usam motores/estado e dois participantes simulados; não equivalem a multiplayer em aparelhos reais.

Conferência visual pendente: a tentativa de abrir o navegador falhou com `CreateProcessWithLogonW failed: 32`. Validar celular de aproximadamente 390 px e computador, claro/escuro: ordem/foco dos botões, leitura do placar, empate, recarga durante revanche, queda/retorno e saída/troca na Turma com dois perfis/aparelhos.

Não há publicação nesta etapa. Regras, tempos de resultado, sons e animação aprovada dos cards subindo para a roleta devem permanecer preservados.
