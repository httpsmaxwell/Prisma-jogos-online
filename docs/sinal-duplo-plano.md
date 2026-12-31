# Sinal Duplo · Pesquisa e plano para o Prisma

**Primeira versão publicada.** Jogo original de observação para 2 a 4 pessoas. Todos recebem os mesmos dois painéis e procuram os dois símbolos que aparecem em ambos. Cada jogador pode pontuar na mesma rodada.

## O que a referência ensina

- **Dobble e Spot It!** são nomes do jogo de referência. A edição clássica tem 55 cartas, oito símbolos por carta e exatamente uma coincidência entre quaisquer duas cartas. O tamanho da figura pode variar. A editora indica 2 a 8 participantes, a partir de seis anos, e cerca de 15 minutos para a edição clássica. O manual começa com uma demonstração de duas cartas. [Página da editora](https://www.zygomatic-games.com/game/dobble/) · [Manual clássico](https://images-fr-cdn.asmodee.com/eu-central-1/filer_public/d6/21/d6217fa7-0ee5-4f6e-8216-d42bdf6f3b13/dobb01es_rules_lr.pdf)
- **A ação simultânea mantém todos procurando.** Os cinco minijogos mudam o destino da carta, a condição de vitória e quais cartas se comparam. Capturar da pilha altera a próxima busca para todos. Descartar reduz a própria pilha. Passar cartas a outros cria interação direta. Para uma primeira partida digital, vale aproveitar a demonstração em uma jogada e a busca simultânea. Pontuar por acerto em uma janela comum permite que várias pessoas participem da mesma resolução. [Manual clássico](https://images-fr-cdn.asmodee.com/eu-central-1/filer_public/d6/21/d6217fa7-0ee5-4f6e-8216-d42bdf6f3b13/dobb01es_rules_lr.pdf)
- **A coincidência única é uma propriedade combinatória.** Em um plano projetivo finito, duas retas distintas se cruzam num único ponto. Convertendo retas em cartas e pontos em símbolos, a propriedade vale para todo o baralho, independentemente da ordem de compra. Ordem 3 dá 13 cartas com quatro símbolos cada. Ordem 7 dá 57 cartas teóricas com oito símbolos. A edição comercial usa 55 cartas. Para o Sinal Duplo, como cada rodada tem exatamente dois painéis e duas coincidências, basta construir cada par com duas figuras comuns e dois conjuntos disjuntos de distrações. Isso simplifica a geração e permite ajustar a densidade por rodada. [Estudo sobre o modelo e uma versão reduzida](https://www.j3ea.org/articles/j3ea/pdf/2022/02/j3ea222028.pdf#page=2) · [Notas de geometria da Charles University](https://iuuk.mff.cuni.cz/~ipenev/KG1W2021Lecture05.pdf)
- **A legibilidade deve entrar antes da dificuldade.** O relato da editora destaca que figuras complexas atrapalhavam o reconhecimento rápido. O protótipo começa com posições fixas e símbolos identificáveis pela silhueta. A WCAG orienta uso de cor acompanhado de outro sinal, operação por teclado e alvos de pelo menos 24 × 24 CSS px no critério AA, com exceções. Para o jogo, a meta de conforto é 44 × 44 CSS px. [História contada pela editora](https://cdn.svc.asmodee.net/production-asmodeeca/uploads/2025/09/SPR203ENFR_RULES_220x275mm_20250106-web.pdf#page=2) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- **A rede muda uma corrida de reflexos.** A Board Game Arena chama a atenção para vantagem do toque e atraso de conexão na adaptação digital. A proposta usa a mesma ordem de figuras para todos em cada painel, pontos por acerto dentro da janela e tempo estendido. O guia Access+ também sugere ajustar complexidade visual, velocidade e pressão competitiva. [Board Game Arena](https://en.boardgamearena.com/news?id=567) · [Asmodee Access+](https://www.asmodeeaccess.com/game/dobble/)

## Primeira versão jogável

1. Dois painéis retangulares mostram seis símbolos cada. Exatamente dois aparecem nos dois painéis. Toque ou use o teclado para marcar os símbolos no painel de resposta. Dá para alterar a seleção até confirmar.
2. A rodada aceita uma confirmação de até dois símbolos por jogador. Cada símbolo correto vale um ponto. Sem confirmação, a rodada fica sem pontuação para aquele jogador. As escolhas dos demais ficam ocultas durante a busca.
3. Revelar quando todos os participantes elegíveis confirmarem ou quando acabar o prazo. Destacar as duas coincidências com contorno e marca, mostrar os pontos da rodada e abrir o próximo desafio após uma pausa curta. A pontuação independe da ordem de chegada. No fim, quem tiver mais pontos vence. Empates ficam empatados.
4. Começar com oito rodadas, dez segundos por rodada e cerca de dois segundos de revelação. São valores iniciais para medir, com alvo de 1 a 2 minutos de jogo e opção de tempo estendido na sala. O treino individual tem demonstração e opção sem cronômetro.

**Exemplo de rodada.** Na referência aparecem pipa, cuia, canoa, caju, farol e baleia. No painel de resposta aparecem concha, canoa, ponte, lua, cuia e sino. O jogador confirma canoa e cuia para ganhar dois pontos.

**Direção visual.** Começar com 18 símbolos originais e silhuetas bem distintas, usando a paleta do Prisma. Guardar nome em português, identificador e arte de cada símbolo no mesmo catálogo. No celular em pé, empilhar os painéis, manter confirmação e relógio visíveis e deixar a área tocável no painel inferior. Deitado e no notebook, apresentar lado a lado quando houver espaço. Usar rótulos acessíveis, foco visível, seleção anunciada e feedback de acerto compreensível com som desligado e movimento reduzido. Testar leitura de figuras em monocromia e com texto ampliado. [Padrões do Prisma](padroes-prisma.md) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Etapas de implementação e aceite

| Etapa | Entrega | Critério de aceite |
| --- | --- | --- |
| 1. Protótipo local | Uma rodada tutorial, gerador de pares, seleção e revelação. Jogável com toque e teclado. | Gerador produz dois painéis com seis símbolos distintos cada, interseção igual a dois e posições embaralhadas independentemente. Pares seguidos não repetem a mesma solução. O primeiro jogador entende a ação com a demonstração e confirma em celular sem rolar. |
| 2. Partida completa | Motor com contagem regressiva, busca, revelação, placar, fim e revanche. Treino sem relógio. | Uma partida percorre as oito rodadas. Pontos e empates são corretos. Confirmação repetida, rodada anterior e clique depois do prazo deixam o placar consistente. Revanche reinicia as rodadas e conserva os participantes. |
| 3. Online direto | Sala de 2 a 4 com link, código, retomada e estado autoritativo no Supabase. | Dois acertos concorrentes contam para jogadores diferentes. O servidor rejeita seleção com mais de dois símbolos e segunda confirmação do mesmo participante. Timeout, reconexão e repetição de requisição mantêm o placar consistente. A partida continua sem depender de o anfitrião estar online. |
| 4. Sala da Turma e catálogo | Entrada nas pré-partidas do Prisma, capa marfim original, retorno para a Turma e seleção com o convite existente. | Grupos de 2, 3 e 4 entram e voltam pelo mesmo convite. Grupo maior recebe explicação no seletor. Chegada durante uma partida fica na espera para a próxima. |
| 5. Validação e publicação | Teste local em navegador e teste em rede real antes da abertura no catálogo. | Confirmar jornada em 360 × 800, 800 × 360 e 1366 × 768, texto ampliado, teclado e foco. Jogar com quatro perfis em rede mista, testar atraso, interrupção de Realtime, queda do anfitrião, retorno de todos e revanche. Conferir produção quando houver publicação autorizada. |

## Contrato técnico para detalhar na etapa online

- O servidor cria os pares, controla prazo e pontuação e persiste a confirmação de cada jogador. O navegador envia `matchId`, `roundId`, `requestId` e os identificadores selecionados. Validar identidade, participação, fase, prazo e que a seleção contém um ou dois símbolos distintos do painel de resposta. Aceitar a primeira confirmação válida de cada jogador e devolver o recibo salvo nas retransmissões. No conflito de gravação, reler o estado e revalidar a fase. Uma confirmação de outro jogador na mesma rodada não invalida a revisão anterior se a fase e o prazo ainda permitirem a jogada. [Servidor compartilhado](../blackjack/server-common.mjs) · [Referência de revisão no The Mind](../the-mind/cloud-game.mjs)
- Distribuir apenas o par atual e o que cada perfil pode ver. Como os painéis são públicos, um programa pode calcular sua interseção. O servidor protege a integridade do placar e da rodada, enquanto a proposta é para jogo casual entre amigos. Manter desafios futuros e respostas alheias fora dos dados enviados durante a busca.
- Durante uma queda, o relógio da rodada segue. Se o jogador voltar antes do prazo, recuperar a confirmação já salva ou permitir que confirme se ainda estiver elegível. Quem voltar depois recebe a fase e o placar atuais. Na desconexão de todos, a retomada aplica o prazo vencido uma vez e abre o próximo desafio para quem voltou, evitando consumir rodadas sem ninguém. Recuperar pelo snapshot atual se eventos chegarem atrasados ou forem perdidos.
- Reaproveitar o padrão de Link, RLS, Realtime e leitura HTTP do Prisma. Fazer o primeiro teste de rede com a infraestrutura existente e medir tempo entre publicação e renderização nos quatro aparelhos e entre confirmação e reconhecimento no servidor. Verificar a diferença de tempo efetivo entre perfis antes de ajustar prazo ou transporte. Postgres Changes autoriza eventos por assinante e tem limites de vazão próprios. [Documentação do Supabase](https://supabase.com/docs/guides/realtime/postgres-changes#scaling-postgres-changes)
- Integrar o cartão e o botão Aleatório pela lista da home. Registrar o jogo no fluxo de retomada e na configuração online. Na Turma, usar o catálogo e o criador de partida filha, registrar a nova opção no RPC de troca de jogo e conferir o limite do grupo. [Catálogo da home](../index.html) · [Sessões retomáveis](../prisma-resume.mjs) · [Catálogo da Turma](../turma/catalog.mjs) · [Criação da partida na Turma](../turma/child-game.mjs)

## Primeira rodada de projeto

Protótipo de treino com quatro ou seis símbolos por painel para comparar densidade, duas coincidências e feedback após confirmação. Medir tempo até o primeiro acerto, toques errados que vieram de confusão visual e capacidade de jogar sem rolar. Depois decidir densidade padrão, tempo e velocidade da revelação. Os números da proposta são hipóteses de teste. Modo cooperativo pode ser avaliado depois de medir a partida competitiva.

## Validação do primeiro lançamento

O Chrome local confirmou os dois tamanhos de painel nos três formatos abaixo. O teste executou seleção, confirmação e revelação por toque nos dois perfis móveis e por teclado no notebook. O treino de seis símbolos no notebook chegou a 16 pontos em oito rodadas e reiniciou pela revanche. O tutorial interativo foi exercitado no celular em pé.

| Janela | Símbolos por painel | Menor lado do alvo | Confirmar, borda inferior |
| --- | --- | --- | --- |
| 360 × 800 | 4 e 6 | 64 px | 671 px |
| 800 × 360 | 4 e 6 | 54 px | 337 px |
| 1366 × 768 | 4 e 6 | 100 px | 591 px |

As seis combinações ficaram sem rolagem horizontal e com o botão inteiro visível na janela. A densidade de seis segue como opção padrão. A comparação mede o encaixe e a operação dos controles em navegador, com tempo de reconhecimento e esforço visual ainda a medir com jogadores.

Com texto a 200% e os símbolos em escala de cinza, a seleção e a confirmação funcionaram em 360 × 800 e no notebook. Em 320 × 720 com texto a 200%, Confirmar exigiu cerca de 11 px de rolagem vertical.

### Produção

- A `main` recebeu o jogo em `0669b60` e o ajuste de tema e saída em `732d8b7`. O Supabase aplica a migração `202612290001_sinal_duplo_party.sql` e serve `sinal-duplo` v1 e `turma` v18. A suíte local passou com 543 testes e o GitHub Actions do ajuste passou.
- Quatro perfis no Netlify entraram por link e por código, responderam em paralelo e empataram em 16 pontos após oito rodadas. Os quatro confirmaram a revanche. O cronômetro avançou com o anfitrião offline, e ele retomou pelo mesmo perfil.
- Na Sala da Turma, os quatro abriram Sinal Duplo com quatro símbolos, pontuaram e voltaram ao seletor. A próxima partida foi Ludo, com o mesmo convite.
- Após interromper a conexão dos quatro no início de outra partida, o primeiro retorno resolveu o prazo vencido e abriu só a rodada 2. O grupo voltou e pontuou junto. Um celular emulado usou apenas HTTP, com 240 ms de atraso simulado na função do jogo.

## Comparativo com o vídeo e modo Em cadeia

O vídeo anexado tem 5 min 54 s. No início, a demonstração mostra que a posição do símbolo pode mudar de uma carta para a outra. Depois, as cinco montagens dão funções diferentes à mesma busca visual. Os marcadores abaixo acompanham a narração do vídeo. [Vídeo de referência](https://www.youtube.com/watch?v=s7sQWvLS7dE) · [Manual clássico](https://www.tabuleirocriativo.com.br/Manuals/manual_dobble.pdf)

| Trecho | O que muda na mesa |
| --- | --- |
| 0:26 · Torre do Caos | O jogador captura a carta do centro e a usa como nova carta pessoal. Quem acumula mais cartas vence. |
| 1:14 · O Poço | O jogador descarta no centro e muda a referência de todos. Quem esvazia a própria pilha primeiro vence. |
| 1:58 · Batata Quente | O jogador compara o topo de seu monte com a carta de outra pessoa e passa o monte inteiro. Quem está com todas as cartas guarda a penalidade da rodada. Vence quem acumula menos cartas. |
| 3:10 · Presente de Grego | O jogador compara a carta central com a carta de um adversário e entrega a carta central para ele. Vence quem recebe menos cartas. |
| 4:07 · Melhor de Três | Cada jogador recebe nove cartas próprias, procura três com o mesmo símbolo, separa a trinca e repõe as cartas enquanto houver pilha de compra. Quando a pilha acaba, todos continuam formando as trincas que ainda conseguirem. Vence quem separou mais trincas. |

O Sinal Duplo aproveita a passagem de informação de uma rodada para a próxima no modo **Em cadeia**. A primeira rodada funciona como a clássica. Depois, um dos dois acertos anteriores retorna marcado na referência, e a outra coincidência muda. Os dois ainda precisam ser encontrados na barra de opções. Cada jogador pontua pelos próprios acertos, sem bônus por ordem de chegada. O modo pode ser escolhido no treino, na criação de sala direta e no seletor da Sala da Turma. O Clássico segue como opção padrão e as partidas antigas continuam válidas.

## Modo Fluxo

Em 60 segundos, encontre duas coincidências por desafio. Ao confirmar duas escolhas, cada acerto dá um ponto e surge o próximo par de painéis com o saldo da última resposta. Uma trava de 350 ms impede que um toque em sequência selecione por acidente a primeira opção do desafio novo. O Clássico e o Em cadeia continuam com oito rodadas.

No online, os participantes recebem a mesma sequência, com um relógio comum. Cada pessoa tem progresso próprio. O servidor valida duas escolhas distintas, o identificador do desafio daquele jogador e o prazo da partida. Uma tentativa repetida não soma pontos novamente. Em caso de reconexão, o perfil volta ao próprio desafio com os pontos já confirmados. Na Sala da Turma, o líder escolhe Fluxo no seletor e mantém o convite da sala.

O treino foi verificado com quatro e seis símbolos em Chrome de 360 × 800, 800 × 360 e 1366 × 768. As seis combinações mantiveram Confirmar visível e alvos de pelo menos 44 px. Também foram verificados o relógio de 60 segundos, a pontuação, a revanche e o uso por teclado.

## Modo Três Sinais

As três referências A, B e C trazem exatamente um símbolo em comum. A barra inferior inclui a solução e distrações que aparecem em dois painéis. Cada jogador escolhe um único símbolo por rodada. Um acerto vale um ponto e, após oito rodadas, vence quem somar mais pontos. O modo usa quatro ou seis figuras por referência, treino sem relógio ou cronometrado e partidas online de 2 a 4 pessoas.

O treino foi verificado com toque e teclado em 320 × 720, 360 × 800, 800 × 360 e 1366 × 768. Em todas as combinações, os três conjuntos ficaram lado a lado, e o botão Confirmar apareceu sem rolar. Os alvos da barra mantiveram pelo menos 44 px. A revelação marcou o símbolo correto nas três referências. Com seis símbolos, o treino no notebook chegou a 8 de 8 pontos.

## Modo Revezamento

Para 2 a 4 pessoas no online e na Sala da Turma. Em cada rodada, o relógio é compartilhado e dura 20 segundos. Quem está com o desafio marca as duas coincidências e escolhe outro participante conectado. Acertar as duas rende um ponto e entrega um novo desafio à pessoa escolhida. Errar troca o par de símbolos, mantém o desafio com a mesma pessoa e libera nova tentativa após uma breve pausa. O repasse mantém o tempo restante. Quem estiver com o desafio ao zerar o relógio perde um ponto. Oito rodadas, com rotação de quem começa, definem o placar.

O servidor valida portador, destinatário, símbolos e identificador do desafio. Um comando atrasado de outro desafio não pode transferir a vez. Se a ausência do portador for detectada antes do fim do prazo, o servidor redireciona o desafio a quem estiver conectado. Se só uma pessoa permanecer após saídas confirmadas, ela vence.

O repasse foi validado localmente com quatro perfis em Chrome, janelas 360 × 800, 800 × 360 e 1366 × 768. Nas duas densidades, a lista de destinatários e o botão de confirmar ficaram visíveis sem rolagem, com alvos de toque de pelo menos 44 px. A suíte local passou com 549 testes.
