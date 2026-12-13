# Auditoria das telas recorrentes

Revisão de UI em 2026-12-12 nos 12 jogos e na Sala da turma. Escopo: convite/espera, conexão, cópia/QR, resultado, consulta da partida e confirmação de saída. Tabuleiros, regras, capacidade, pontuação e protocolo de revanche preservados.

## Diferenças e correções

| Área | Encontrado | Padronizado |
|---|---|---|
| Resultado | Duelo com 420 px e padding de 26×22 px; grupos com 460 px; Uno tinha estrela grande, sombra e título próprios | Base compartilhada de 460 px, padding de 24×20 px, título de 24 px, fundo/borda dos temas e backdrop#000a, sem decoração especial do Uno |
| Hierarquia | Aviso de revanche depois das ações em duelos; grupos sem estrutura comum | Título, informação, ações principais e consulta da partida; wrappers comuns e botões de pelo menos 44 px |
| Consulta | Duelo dizia Ver tabuleiro até em cartas; reabertura de 40 px; grupos com estilos próprios | Ver partida nos duelos; Ver resultado com alvo de 44 px; Ver palavra/desenho/respostas preservados onde descrevem melhor a função |
| Resultado aberto | Ações de reabrir podiam aparecer atrás do modal em alguns grupos | Ocultação comum enquanto resultado aberto; ao fechar, foco retorna à ação disponível sem forçar telas ocultas |
| Saída | Sair, Sair da mesa e Sair para o menu; ordem/destaque divergentes | Sair da partida nos jogos, Continuar jogando como ação prioritária; Turma mantém Sair da sala porque a consequência é diferente |
| Acessibilidade | Algumas confirmações sem título associado e retorno explícito de foco | Associação de títulos/descrição onde faltava, foco inicial na continuação e retorno à ação de origem |
| Copiar convite | Botão mudava de texto em Naval/Memória/Blackjack; demais usavam avisos; falhas tinham prompt/campo/aviso diferentes | PrismaCopy com confirmação em status acessível sem mudar botão, e janela comum com campo selecionável se clipboard indisponível |
| Reconexão/menu da Turma | Reconectar e Tentar reconectar; Copiar convite durante a partida e Copiar link no lobby | Tentar reconectar e Copiar link para a mesma ação |
| QR | Estrutura já compartilhada; dimensões internas podiam depender do estilo da página | Base comum e gráfico limitado à área disponível, preservando margem branca, URL e retorno de foco existentes |

## Cobertura por jogo

| Jogo | Resultado/saída | Convite e cópia |
|---|---|---|
| Entre Pontos | Componente comum dos duelos | Cópia e QR comuns |
| Connect Four | Componente comum dos duelos | Cópia e QR comuns |
| Memória | Componente comum dos duelos | Cópia comum substitui mudança do botão e fallback nativo |
| Naval | Componente comum dos duelos | Cópia comum substitui mudança do botão e fallback nativo |
| Damas | Componente comum dos duelos | Cópia e QR comuns |
| Xadrez | Componente comum dos duelos | Cópia e QR comuns |
| Velha | Componente comum dos duelos | Cópia comum substitui campo de fallback específico |
| Blackjack | Componente comum dos duelos; ritmo do computador preservado | Cópia comum substitui mudança do botão e campo específico |
| Stop | Base comum, ranking e consulta de respostas preservados | Cópia e QR comuns |
| Forca | Base comum, próxima palavra e consulta da palavra preservadas | Cópia e QR comuns |
| Traço | Base comum, próximo desenho e consulta do desenho preservados | Cópia e QR comuns |
| Uno | Base comum sem estrela/sombra próprias; Jogar novamente mantém votação existente | Cópia e QR comuns |
| Sala da turma | Confirmações alinhadas, preservando efeito sobre a turma | Copiar link no menu e lobby; feedback na seção visível |

## Componentes e limites

- Novos prisma-dialogs.css/js e prisma-copy.js carregados nas 13 páginas. Resultados dos oito duelos continuam em tabuleiro/match-ui.js/css; grupos mantêm suas regras e rankings.
- Lobbies já usavam prisma-invite-actions, estado de conexão e QR compartilhados. Não foi criada outra implementação de salas ou QR.
- Privacidade opaca ao passar aparelho preservada; pausa de desconexão continua bloqueando Escape por exigir decisão específica. Fechamento normal de resultado e QR continua disponível.
- Tempos de resultado de 1400+2000 ms existentes e Blackjack com 900 ms por carta + 1600 ms de leitura final preservados. Próxima rodada, votação de revanche e liderança não foram unificados artificialmente.
- 241 testes passaram; 17 testes dirigidos passaram após o último alinhamento das classes de confirmação. Sintaxe, IDs existentes, assets e diff-check válidos. Três agentes e revisão independente aplicados.
- Conferência visual real pendente: ferramenta não iniciou com CreateProcessWithLogonW32. Não equivale a aprovação em celular/computador claro/escuro, leitor de tela ou multiplayer real.
- Alterações somente de cliente; sem publicação incluída e sem necessidade de SQL ou regeneração de motor Supabase.
