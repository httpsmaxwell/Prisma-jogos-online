# Carregamento, erros e reconexão

Revisão de 2026-12-12 nos 12 jogos e Sala da turma. Somente apresentação do cliente; transportes, prazos, autenticação, identidade, regras e banco preservados.

| Situação | Antes | Agora |
|---|---|---|
| Primeira entrada | Preparando conexão, Recuperando identificação ou Reconectando antes da primeira confirmação | Conectando à sala… |
| Retomada confirmada | Recuperando sala/sua sala ou mensagens diferentes por jogo | Reconectando… Sua sala continua salva. |
| Espera por jogadores | Podia ser confundida visualmente com operação pendente | Mensagem de espera sem indicador ocupado |
| Erro final | Alguns clientes deixavam texto de carregamento junto ao erro | Estado pendente encerrado e erro apresentado sem spinner |
| Nova tentativa | Uno podia esconder a ação novamente ao renderizar | Ação preservada enquanto o erro estiver ativo |
| Recuperação | Limpeza genérica podia apagar aviso diferente | Limpa somente o aviso de conexão correspondente |
| Acessibilidade | Áreas e anúncios variavam | Status educado, erro com alerta e aria-busy coerente; texto de avisos preservado |

## Implementação

- connectionStatusText em prisma-connection.mjs normaliza somente fases técnicas conhecidas. Não reescreve erros, penalidades ou mensagens de partida.
- Os oito clássicos distinguem entrada de recuperação com confirmação real recebida do estado, não apenas código gerado. Stop, Forca, Uno, Traço e Turma usam o estado confirmado para a mesma distinção.
- prisma-invite.js compartilha indicador e semântica nas áreas dedicadas; erros explícitos vencem o texto de carregamento. prisma-pregame.css oferece texto legível e borda discreta, sem novos enfeites.
- Sala inexistente/expirada continua distinta de falha temporária: entrada editável e sem retry da sala inválida. Recuperação reutiliza a identidade e sala existentes.
- Mantidos prazo total de entrada, tolerância de 8 segundos para falha temporária em sala confirmada, pausa dos duelos e proteção de callbacks antigos. Sem publicação de servidor necessária.

## Validação

263 testes passaram, incluindo regressões novas de mensagens, indicador/erro, início sem conexão confirmada, preservação de avisos e retry. Sintaxe dos clientes/inline e diff-check válidos. Dois agentes de implementação e agente revisor forneceram evidências; as sessões de agentes foram encerradas por limite de créditos e o principal concluiu integração e conferência.

Conferência visual pendente: ferramenta do navegador não iniciou com CreateProcessWithLogonW 32. Não equivale a teste em aparelho físico, leitor de tela ou multiplayer real. Sem Git/deploy nesta revisão.
