# Jornada com dois jogadores, teclado e leitor de tela

Revisão de 2026-12-13 com três agentes, skills de design e computer use. Foram separados testes **HTTP reais**, testes de **motor/DOM simulado** e validações manuais ainda pendentes. Nenhum desses níveis foi apresentado como equivalente aos outros.

## Jornada online real executada

`scripts/audit-journey-api.mjs --live` usou duas identidades anônimas distintas no Supabase configurado e uma Turma nova, isolada para o teste. O roteiro passou nas10etapas abaixo:

| Etapa | Resultado conferido por HTTP |
| --- | --- |
| Identificação | Duas identidades distintas autenticadas |
| Criar e entrar | Os dois participantes presentes no mesmo código de Turma |
| Abrir o primeiro jogo | Ambos receberam a mesma rodada de Velha |
| Retomar participação | Nova entrada com a mesma identidade preservou as jogadas realizadas |
| Ausência e retorno | `away` ativou pausa; sincronização após retorno retirou pausa e preservou jogadas |
| Finalizar | Resultado da Velha confirmado para ambos |
| Revanche | Primeiro aceite manteve espera; segundo abriu rodada2 com chave nova |
| Voltar à Turma | Retorno pelo coordenador deixou o outro participante no lobby do mesmo código |
| Trocar de jogo | Ambos receberam a mesma partida de Connect Four; sequência de jogadas chegou ao resultado |
| Sair | Saída de um participante removeu a partida atual e devolveu o outro ao lobby |

O teste encerrou suas participações e sessões de autenticação. Não foram usadas salas de terceiros, credenciais administrativas ou alterações de configuração/publicação. Tokens não são gravados nem exibidos. A execução inicial tentou repetir a saída do participante já retirado e recebeu403 nessa limpeza redundante; o outro participante saiu e as sessões foram encerradas. O roteiro passou a pular quem já saiu, sem repetir o teste real desnecessariamente.

**Limites:** os jogos executados nessa jornada real foram Velha e Connect Four, dentro da Turma. Foi usado HTTP, sem navegador, clique/cópia de convite, WebSocket/Realtime ou corte físico de rede. A ausência foi declarada à API; não representa teste de queda abrupta. A retomada não comprova recarga do navegador/armazenamento local. Não foram concluídos os12jogos pela interface real.

O roteiro exige `--live` para criar participações: sem essa opção, só mostra instruções. Uso: `node scripts/audit-journey-api.mjs --live`. Requer autorização de teste online; não é executado pela suíte local de testes.

## Conferência executável de interface e acessibilidade

| Área | Antes | Correção / preservação |
| --- | --- | --- |
| Preparação Naval | Reconstruir a grade depois de posicionar/remover navio perdia a casa focada | Índice focado é preservado no redesenho; foco externo não é tomado. Rótulo diferencia casa disponível de navio posicionado/removível |
| Damas e Xadrez | Botões nativos disponíveis por Tab, sem deslocamento espacial | Setas navegam pelas casas, respeitando bordas. Enter/Espaço/Tab continuam nativos; Alt/Ctrl/Meta/Shift não são capturados. Navegar não seleciona nem joga |
| Tutorial | O título recebia foco sem referenciar a instrução e o passo | `aria-describedby` associa contador e instrução ao título focado, sem novo live region contínuo. Escape nativo e retorno ao botão de origem preservados |
| Copiar convite | Fonte inline16px anulava a regra de ampliação por preferência raiz | Campo usa `max(1rem,16px)` também no fallback; seleção/cópia e foco preservados |
| Outros tabuleiros | Connect Four preserva coluna; Memória mantém nós; Velha tem setas; Entre Pontos tem controles de arestas | Comportamentos existentes conferidos, sem refatoração ou mudança de regra |
| Resultados/Turma/grupos | Testes já cobriam liderança, aceites, chegada tardia, privacidade, retorno, saída e montagem estável do iframe | 72testes existentes de jornada simulada conferidos sem novo bloqueio concreto; não são a jornada real dos12jogos |

Foram reproduzidas falhas de foco da Naval, relação acessível do tutorial e fonte inline. A navegação espacial e suas bordas/modificadores receberam regressões próprias. Arquivos: `batalha-naval/index.html`, `batalha-naval/accessibility.test.mjs`, `tabuleiro/ui.mjs`, novo `tabuleiro/keyboard-navigation.test.mjs`, `prisma-tutorial.js`, novo `prisma-tutorial-a11y.test.mjs`, `prisma-copy.js` e `prisma-copy.test.mjs`.

## Limites de teclado e leitor de tela

A automação integrada falhou com `CreateProcessWithLogonW failed:32`. Uma conferência posterior no Chrome local com perfil temporário validou Enter, Tab e Escape no tutorial do Xadrez, incluindo retorno de foco. A árvore de acessibilidade mostrou o passo e a instrução. A home foi inspecionada no celular emulado e no desktop, nos dois temas. As 26 verificações de formulários com fonte a 200% e altura reduzida passaram. A escuta de NVDA, VoiceOver ou TalkBack, o teclado virtual real e a jornada multiplayer pelo navegador continuam pendentes.

Validar manualmente: ordem de Tab e foco visível no claro/escuro; anúncios de turno/resultado; instruções do tutorial ao avançar; grade Naval após colocar/remover; setas e ativação nos tabuleiros; Escape/retorno de foco em tutorial, QR, resultado e saída; jornada completa por interface em dois perfis/aparelhos, incluindo Realtime e queda abrupta.

## Verificação e publicação

Suíte completa final: **357/357 testes passaram**. Sintaxe dos módulos/roteiro e `git diff --check` aprovados. Houve segunda leitura sem bloqueios dos ajustes de foco, modificadores e roteiro de teste. Sem mudança de regras, layout, áudio, identidade da Turma ou animação aprovada da roleta. Alterações de cliente e roteiro de auditoria, sem SQL/backend ou publicação nesta etapa.
