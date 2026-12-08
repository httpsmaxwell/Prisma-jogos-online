# Stop (Adedonha)

Jogo online em grupo do Prisma, servido como site estático. Usa PeerJS e a configuração STUN/TURN existente. Não exige cadastro nem um servidor de aplicação próprio.

## Regras

- O criador é o líder. Só ele configura e inicia, com pelo menos duas pessoas conectadas; não há início automático nem limite artificial de participantes.
- Cada rodada sorteia 12 categorias distintas do catálogo de 60 e uma letra ainda não usada. Categorias podem reaparecer em rodadas futuras, mas o conjunto não é idêntico ao anterior. As 26 letras limitam a configuração de rodadas.
- Padrões: 3 rodadas, 120 segundos de preenchimento, STOP liberado após 30 segundos e 60 segundos de revisão. Os valores ficam em `DEFAULT_CONFIG` no motor e no formulário do líder.
- STOP ou fim do prazo bloqueiam as respostas. A autoridade da sala aplica os prazos; o relógio continua durante quedas e reconexões.
- Resposta não vazia que começa com a letra sorteada é provisoriamente válida. Não há dicionário automático capaz de validar as 60 categorias, especialmente as subjetivas.
- Na revisão, qualquer participante pode contestar. Cada outro participante pode votar na validade; o autor não vota na própria resposta. Há um voto por pessoa por resposta, alterável até o prazo. Mais votos de invalidação que de validação anulam a resposta; empate mantém a validação básica.
- Válida exclusiva: 10 pontos; válida repetida na mesma categoria: 5; vazia ou inválida: 0. A comparação normaliza acentos, caixa e espaços. Penalidades de 2 pontos por saída se acumulam e o total pode ser negativo.
- O líder avança após os resultados e pode preparar revanche ao final. Participantes novos não entram depois de iniciada a partida; os existentes podem reconectar.

## Telas e apresentação

A criação reúne nome e configuração antes da sala de convites. O lobby apresenta participantes e resumo das regras; o líder pode abrir a configuração separadamente e voltar sem desconectar o grupo. Na partida, os campos ficam em duas colunas também no celular, com rótulos completos, cabeçalho compacto, progresso recolhido e STOP acessível junto ao rodapé.

A capa atual é `img/capa-v2.jpg` (960×720), gerada com ImageGen usando as capas de Connect Four e Damas como referência visual. O prompt final está em `img/capa-v2-prompt.md`; a capa SVG anterior foi preservada.

## Privacidade, saídas e retomada

Os participantes recebem suas próprias respostas e apenas o progresso dos demais durante o preenchimento. A autoridade mantém o estado privado necessário à pontuação. O checkpoint distribuído não contém as respostas nem os salts privados durante essa etapa; compromissos SHA-256 com salt e revisão permitem recuperar o último rascunho confirmado sem aceitar alterações depois do corte.

A identidade da sessão e seus rascunhos ficam no armazenamento da aba. Use a mesma aba/dispositivo para retomar. Os canais vinculam comandos à identidade autenticada; clientes não escolhem o autor, o placar ou a liderança em seus comandos. Na saída do líder, os participantes conhecidos tentam assumir o mesmo identificador de sala, evitando duas autoridades simultâneas no serviço de sinalização.

A regra de saída é informada antes de começar. `visibilitychange` e `pagehide` representam uma única ocorrência até o retorno, com identificador reutilizado nas retransmissões. `blur` não é usado: teclado virtual e uma simples queda da rede não geram penalidade. Pendências recuperáveis são enviadas até o fim da revisão; resultados fechados não são reabertos.

## Limites técnicos

- P2P pressupõe um líder honesto. O dono da autoridade tem acesso técnico às respostas no próprio navegador; não existe garantia contra uma versão modificada do cliente/líder sem um servidor confiável.
- O navegador não detecta todas as formas de consulta externa ou troca de aplicativo. Encerramentos abruptos podem impedir a entrega da notificação de saída.
- Reconexão e transferência dependem dos pares, da sinalização e do estado confirmado disponível. Rascunhos que nunca chegaram à autoridade não podem ser promovidos a respostas oficiais após o prazo; migração tardia, aba destruída ou perda do armazenamento podem impedir recuperação completa.
- A capacidade prática de grupos depende de rede e dispositivos. Progresso é sincronizado de forma agrupada; não há cap numérico no jogo.
- Atributos dos campos desativam sugestões e preenchimento do site; teclados e navegadores podem ignorar algumas preferências de digitação.

## Arquivos e testes

`categories.mjs` contém o catálogo; `game.mjs`, as regras; `room.mjs`, o transporte; `ui.mjs` e `style.css`, a interface. O tutorial, o QR Code e a navegação reutilizam componentes do Prisma.

Execute os testes locais com `node --test stop/game.test.mjs stop/room.test.mjs stop/ui.test.mjs`. Eles exercitam regras e transporte simulado; não substituem uma partida entre celulares em redes diferentes.

Validação desta implementação: 20 testes Node aprovados (10 de regras, 5 de transporte simulado e 5 de interface/visibilidade com DOM mínimo). A inspeção de sintaxe, IDs e assets também passou. Não houve validação visual no navegador nem conexão entre aparelhos/redes reais nesta entrega.
