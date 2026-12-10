# Stop (Adedonha)

Jogo online em grupo do Prisma, servido como site estático. Usa Supabase para salas persistentes, sem cadastro na interface. O motor roda no servidor e as visões são privadas por participante; fechar a aba do criador não encerra a sala. Publicação e limites em [Supabase dos grupos](../docs/supabase-grupos.md). As descrições de P2P abaixo são do transporte room.mjs legado, desativado pelas flags.

## Prontidão no lobby online

Antes de iniciar, cada pessoa, inclusive o líder, confirma **Estou pronto**. A sala mostra quantos participantes estão prontos; somente o líder inicia, com pelo menos duas pessoas e todos conectados e confirmados. É possível cancelar a própria confirmação.

Retornar à sala após recarga/desconexão exige confirmar novamente. Ao sair temporariamente do lobby para compartilhar o convite, a confirmação é retirada sem encerrar a participação. Mudança real das regras também desmarca todos. O líder pode remover outros participantes ausentes do lobby para liberar o grupo; jogadores conectados não podem ser removidos por essa ação. Modos locais e regras das partidas permanecem iguais.

## Regras

- O criador é o líder. Só ele configura e inicia, com pelo menos duas pessoas conectadas; não há início automático nem limite artificial de participantes.
- Antes de cada rodada, todos acompanham uma roleta horizontal sincronizada de 4 segundos. Só o líder pode girar novamente após o término ou confirmar a letra com pelo menos duas pessoas conectadas. O relógio do preenchimento começa na confirmação. Giros rejeitados não consomem letras; o sorteio e seus horários são preservados na retomada/troca de líder.
- Cada rodada sorteia 12 categorias distintas do catálogo de 60 e uma letra ainda não usada. Categorias podem reaparecer em rodadas futuras, mas o conjunto não é idêntico ao anterior. As 26 letras limitam a configuração de rodadas.
- Padrões: 3 rodadas, 120 segundos de preenchimento, STOP liberado após 30 segundos e revisão sem limite de tempo. Os tempos de preenchimento e liberação do STOP ficam em `DEFAULT_CONFIG` no motor e no formulário do líder.
- STOP ou fim do prazo bloqueiam as respostas. A autoridade da sala aplica o prazo do preenchimento; o relógio continua durante quedas e reconexões.
- Resposta não vazia que começa com a letra sorteada é provisoriamente válida. Não há dicionário automático capaz de validar as 60 categorias, especialmente as subjetivas.
- Na revisão, cada participante pode contestar respostas dos outros; não pode contestar nem votar na própria resposta. Cada outro participante pode votar na validade; o autor não vota na própria resposta. Há um voto por pessoa por resposta, alterável enquanto a revisão estiver aberta. Só o líder encerra a avaliação e confirma os pontos; não há avanço por tempo. Mais votos de invalidação que de validação anulam a resposta; empate mantém a validação básica.
- Válida exclusiva: 10 pontos; válida repetida na mesma categoria: 5; vazia ou inválida: 0. A comparação normaliza acentos, caixa e espaços. Penalidades de 2 pontos por saída se acumulam e o total pode ser negativo.
- O líder avança após os resultados das rodadas intermediárias. Ao encerrar a última revisão, a partida vai diretamente para animação e ranking, com revanche ao final. Participantes novos não entram depois de iniciada a partida; os existentes podem reconectar.

## Telas e apresentação

A criação reúne nome e configuração antes da sala de convites. O lobby apresenta participantes e resumo das regras; o líder pode abrir a configuração separadamente e voltar sem desconectar o grupo. Na partida, os campos ficam em duas colunas também no celular, com rótulos completos, cabeçalho compacto, progresso recolhido e STOP acessível junto ao rodapé.

Na revisão, uma categoria aparece por vez, com seletor e navegação anterior/próxima. Respostas maiores usam cores e rótulos: verde exclusiva, azul repetida, vermelho inválida e amarelo em votação. A escolha da categoria e o foco do voto permanecem durante atualizações. Ao encerrar, o placar aparece primeiro, com pontos da rodada e total acumulado destacados. As respostas ficam recolhidas em Conferir respostas; a legenda e as ações de votação são retiradas após o encerramento. No celular, o resultado aparece em cartões com valores identificados, sem depender de rolagem horizontal.

O lobby reúne participantes em cartões com iniciais e indicação de conexão/liderança, botões de convite compactos e regras recolhidas. Avisos temporários somem após 3,5 segundos e na troca de fase; avisos de problema permanecem.

A capa atual é `img/capa-v2.jpg` (960×720), gerada com ImageGen usando as capas de Connect Four e Damas como referência visual. O prompt final está em `img/capa-v2-prompt.md`; a capa SVG anterior foi preservada.

## Privacidade, saídas e retomada

Os participantes recebem suas próprias respostas e apenas o progresso dos demais durante o preenchimento. A autoridade mantém o estado privado necessário à pontuação. O checkpoint distribuído não contém as respostas nem os salts privados durante essa etapa; compromissos SHA-256 com salt e revisão permitem recuperar o último rascunho confirmado sem aceitar alterações depois do corte.

A identidade da sessão e seus rascunhos ficam no armazenamento da aba. Use a mesma aba/dispositivo para retomar. A conexão permanece na mesma sala após o ranking e durante a preparação da revanche. Canais sem mensagens autenticadas por 15 segundos são reabertos automaticamente; falhas no registro da sala permitem recuperar a liderança com o checkpoint atualizado. A saída voluntária do líder aguarda confirmação de aplicação do estado final pelos canais autenticados (até 1,2 segundo após o envio, com teto total de 2,6 segundos para encerrar). Esses mecanismos não garantem entrega em encerramento abrupto do aplicativo.

Os canais vinculam comandos à identidade autenticada; clientes não escolhem o autor, o placar ou a liderança em seus comandos. Na saída do líder, os participantes conhecidos tentam assumir o mesmo identificador de sala, evitando duas autoridades simultâneas no serviço de sinalização.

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

A base inicial foi validada com 20 testes Node. Na revisão da roleta, os testes de regras e interface incluem autorização do líder, novo giro, confirmação, retomada do sorteio e preservação da faixa em snapshots. Os testes usam DOM e transporte simulados; não houve validação visual no navegador nem conexão entre aparelhos/redes reais nesta revisão.
