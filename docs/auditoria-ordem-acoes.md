# Ordem das ações — antes e depois por jogo

Revisão de 2026-12-12, seguindo a prioridade pedida pelo usuário: jogar e convidar primeiro; alternativas e ajuda depois. A ordem foi conferida no DOM, para manter leitura e foco de teclado coerentes. Não foram criados modos, configurações ou regras novas.

## Padrão

- Menu: Online → Contra o computador → 2 jogadores → Entrar com código → Tutorial, somente nos modos existentes. Na Forca, Solo ocupa o lugar equivalente ao computador.
- Configuração: nome(s) → opções essenciais → Personalizar partida → Criar sala/Jogar → Tutorial. Sem painel artificial quando não há extras.
- Convite: Compartilhar convite → Copiar link → Mostrar QR Code → código para cópia manual. Cabeçalho/estado continuam no topo; participantes, regras e início mantêm sua posição relativa.
- Entrada manual: código → nome → Entrar na sala → Tutorial. O código vem primeiro para identificar a sala.
- Resultado: próxima rodada/jogar novamente → consultar a partida → sair. Confirmação de saída: continuar primeiro. Essas sequências já estavam corretas e foram preservadas.

## Menu de cada jogo

As sequências abaixo já estavam corretas antes desta revisão e continuam iguais.

| Jogo | Antes = depois |
|---|---|
| Entre Pontos | Online → computador → 2 jogadores → código → tutorial |
| Connect Four | Online → computador → 2 jogadores → código → tutorial |
| Batalha Naval | Online → computador → 2 jogadores → código → tutorial |
| Memória | Online → computador → 2 jogadores → código → tutorial |
| Damas | Online → computador → 2 jogadores → código → tutorial |
| Xadrez | Online → computador → 2 jogadores → código → tutorial |
| Velha | Online → computador → 2 jogadores → código → tutorial |
| Blackjack | Online → computador → 2 jogadores → código → tutorial |
| Stop | Online → código → tutorial |
| Forca | Online → Solo → 2 jogadores → código → tutorial |
| Traço | Online → código → tutorial |
| Uno | Online → computador → código → tutorial |
| Sala da turma | Criar sala → entrar com código → Como funciona |

## Configuração de cada jogo

Tutorial permanece no final das telas que o oferecem. Opções que não pertencem ao modo escolhido continuam ocultas, como antes.

| Jogo | Antes | Depois |
|---|---|---|
| Entre Pontos | Nomes → dificuldade → personalizar grade/preenchimento/tempo → jogar | Mantido |
| Connect Four | Nomes → dificuldade → personalizar desafio → jogar | Mantido |
| Batalha Naval | Nomes → dificuldade → personalizar tempo → jogar | Mantido |
| Memória | Nomes → dificuldade → personalizar temas/regras/tamanho → jogar | Mantido |
| Damas | Nomes → dificuldade → jogar | Mantido |
| Xadrez | Nomes → dificuldade → tempo principal → personalizar acréscimo → jogar | Mantido |
| Velha | Nomes → dificuldade/símbolo → jogar | Mantido |
| Blackjack | Nomes → jogar | Mantido |
| Stop | Nome → personalizar categorias/rodadas/tempo → criar sala | Mantido |
| Forca | Nomes → dificuldade solo → personalizar rodadas → criar/jogar | Mantido |
| Traço | Nome → personalizar rodadas/tempo → dificuldade → criar sala | **Nome → dificuldade → personalizar rodadas/tempo → criar sala** |
| Uno | Nome → adversários/dificuldade → criar/jogar | Mantido |
| Sala da turma | Nome → criar sala | Mantido |

## Lobby de cada jogo

C = botão de código manual. A = Compartilhar convite → Copiar link → QR. O QR dinâmico continua dentro do mesmo grupo de ações.

| Jogo | Antes | Depois |
|---|---|---|
| Entre Pontos | C → A | A → C |
| Connect Four | C → A | A → C |
| Batalha Naval | C → A | A → C |
| Memória | C → A | A → C |
| Damas | C → A | A → C |
| Xadrez | C → A | A → C |
| Velha | C → A | A → C |
| Blackjack | C → A | A → C |
| Stop | C → A | A → C |
| Forca | C → A | A → C |
| Traço | C → A | A → C |
| Uno | C → A | A → C |
| Sala da turma | C → A | A → C |

## Validação e pendências

266 testes passaram. IDs, campos, valores, padrões e handlers preservados; sintaxe inline, ordem dos13lobbies e diff-check válidos. Dois agentes e padrões de UI aplicados. Mudanças restritas aos13HTML: reposicionamento de controles existentes.

**A conferência visual solicitada não pôde ser concluída.** A ferramenta de navegador falhou ao iniciar com CreateProcessWithLogonW32. Portanto, não houve aprovação visual em celular claro/escuro, computador ou teclado aberto nesta execução. A inspeção de código e os testes não substituem essa conferência.

Sem envio ao Git ou publicação nesta revisão; nenhuma mudança de Supabase necessária.
