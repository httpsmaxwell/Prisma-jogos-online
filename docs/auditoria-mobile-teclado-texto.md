# Celular, teclado e texto ampliado

## Revisão do catálogo e dos clássicos

No Chrome emulado, foram conferidos menu, entrada por código, configuração e partida de Jogo da Velha, Connect Four, Memória, Entre Pontos, Damas e Xadrez. Os percursos cobriram 360 × 800 com texto normal e 320 × 420 com fonte raiz a 200% e altura reduzida. A altura reduzida simula o espaço disponível com teclado aberto.

- Com nomes longos e texto a 200%, os placares alargavam Connect Four e Memória para 530 px e Entre Pontos para 554 px. Após o ajuste, as três partidas cabem em 320 px. Os botões do topo têm alvos de 44 px.
- No Connect Four, as colunas ficaram mais largas no celular. Círculo e losango repetem a indicação do placar nas peças. A árvore de acessibilidade identifica as peças de cada coluna da base para cima. As setas movem o foco e Enter joga na coluna escolhida.
- Na Memória, a grade de 36 cartas ganhou espaço por carta. O número e o rótulo “Vista” cabem juntos, e a carta já vista mantém essa indicação na árvore de acessibilidade. Uma carta pareada expõe também o nome da figura.
- Com cache vazio, 1,64 Mb/s e 160 ms de latência simulada, o total das 17 capas carregadas ao percorrer o catálogo caiu de 1.534.531 para 435.380 bytes. Nessa medição, todas as capas terminaram em 4,4 s, ante 8,9 s. A abertura liberou a página em aproximadamente 2 s nas duas versões.

Passaram 93 testes dirigidos. As verificações de acessibilidade usaram a árvore do Chrome e navegação por teclado. A escuta em leitor de tela e o teclado virtual em aparelho físico continuam pendentes.

## Revisão anterior

Revisão de 2026-12-13 com dois agentes de auditoria e as skills de design e computer use. **A conferência visual solicitada não pôde ser concluída.** As duas tentativas de iniciar as ferramentas de navegador falharam com `CreateProcessWithLogonW failed: 32`, antes de abrir uma página. Não houve captura, emulação de teclado, inspeção de texto a 200% nem teste em aparelho físico.

As correções abaixo derivam de regras concretas encontradas no código, e não de uma aprovação visual. São independentes de tema: cores/tokens claro e escuro foram preservados.

## Achados e correções

| Área | Antes | Depois / arquivos |
| --- | --- | --- |
| Teclado nos jogos e Turma | Só Stop solicitava que o teclado redimensionasse a área de conteúdo | `interactive-widget=resizes-content` nos viewports dos12jogos e Turma; Stop já estava correto. Não restringe zoom e não instala manipulação de foco/rolagem. Navegadores que ignoram a opção continuam com o comportamento nativo |
| Campos compartilhados | Fonte fixa16px, sem acompanhar o tamanho raiz configurado | `max(1rem,16px)`, largura mínima0 e máxima100% nos campos antes da partida; campo de cópia em diálogo acompanha a mesma fonte. `prisma-pregame.css`, `prisma-dialogs.css` |
| Respostas do Stop | Altura fixa44px, fonte16px e margem de rolagem fixa | Altura automática com mínimo44px, linha1.5, fonte que acompanha a preferência raiz e margem inferior de rolagem proporcional. Campos de configuração também acompanham a fonte. `stop/style.css` |
| Cabeçalho do Traço | Bloco de título flex sem redução da largura mínima; nome sem espaços podia disputar espaço com o relógio | Bloco textual com `min-width:0` e quebra em qualquer ponto; relógio não encolhe. `traco/style.css` |
| Aviso da Batalha Naval | Altura de uma linha, sem quebra e com reticências | Altura mínima, crescimento e quebra de linha para mostrar a orientação completa. Nomes nos placares também quebram. `batalha-naval/index.html` |
| Nomes do Blackjack e Uno | Uma linha obrigatória com reticências | Nomes podem ocupar mais linhas, mantendo os cartões existentes. `blackjack/style.css`, `uno/style.css` |

Não foram alterados regras, timers, tema, sons, comportamento da roleta ou sua animação de subida dos cards. Não foi aplicado um redimensionador JavaScript do teclado nem rolagem/foco automático.

## Verificação executada

- 39/39 testes dirigidos de controles, retorno de foco dos diálogos, campos do Stop e interface do Traço passaram.
- Sete folhas/blocos CSS analisados pelo esbuild sem avisos.
- Viewports das13páginas conferidos: atributo válido, único e sem bloqueio de zoom.
- `git diff --check` aprovado. Segunda leitura estática pelos agentes; nenhuma evidência visual inferida desses resultados.

## Conferência visual ainda necessária

Em aproximadamente390×844 e360×800, nos temas claro e escuro, com fonte padrão e ampliada a200%:

1. Abrir configuração e entrada por convite/código de cada jogo; digitar nomes de20caracteres, inclusive sem espaços, e alcançar a ação final com teclado aberto.
2. Expandir Personalizar partida e conferir rótulos, seletores, foco e rolagem.
3. No Stop, editar primeira/última resposta e verificar relação entre teclado, barra STOP e mensagens. Sua barra fixa permanece: não foi mudada sem validação visual. O redimensionamento solicitado pelo viewport depende do navegador; Safari/iOS e WebView precisam de teste próprio.
4. No Traço, escrever um palpite, ler o título com nome longo e enviar com o teclado aberto.
5. Conferir nomes do Uno/Blackjack, aviso longo da Naval, diálogos/QR/resultados e retorno de foco.

Sem publicação nesta etapa. Alterações locais de HTML/CSS, sem servidor, SQL ou publicação no Supabase.
