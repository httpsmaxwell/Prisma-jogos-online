# Sinuca do Prisma

A mira da Sinuca prevê o primeiro contato. Cada posição tem um taco ilustrado, com a mesma potência máxima em todos os modos. Os quatro desenhos são jacarandá, cobalto, vinho e esmeralda. Cada taco mede cerca de 60% da largura da mesa. O detalhe junto ao nome identifica o taco da pessoa. A pré-partida segue os padrões do Prisma para Online, Contra o computador e jogo local.

Antes de jogar, escolha Jacarandá, Maré, Vinho, Ônix ou The Rock. As quatro primeiras têm bordas ilustradas com IA e feltro de cor lisa. A The Rock usa a foto fornecida pelo jogador. A opção Aleatória sorteia uma das cinco, inclusive nas revanches. Online e na Sala da Turma, o líder escolhe a mesa e todos jogam com o mesmo visual, inclusive ao reconectar. A revanche preserva a opção escolhida. Partidas salvas antes dos temas abrem com a mesa Jacarandá.

## Modos e regras

- Duas pessoas jogam Bola 8 com lisas e listradas. Quatro jogam em duas duplas, com os parceiros se revezando nas tacadas da equipe.
- Com três pessoas, cada uma recebe quatro bolas de uma cor. Uma bola 8 derrubada antes da hora volta à mesa e vale falta.
- Limpe seu grupo e depois encaçape a bola 8. Em duelos e duplas, encaçapar a 8 cedo ou com falta dá a vitória ao outro lado.
- A primeira bola atingida deve ser do seu grupo, ou a 8 quando o grupo estiver limpo. Na mesa aberta, a primeira bola encaçapada numa tacada válida define os grupos. Uma tacada sem caçapa deve tocar uma tabela depois do primeiro contato. Encaçapar a branca também é falta. O próximo jogador recebe a branca na mão.
- Online e local aceitam 2 a 4 pessoas. No computador, uma pessoa joga com 1 a 3 participantes automáticos. Na mesa de quatro, um dos computadores joga na dupla da pessoa. As regras e a física são as mesmas.

## Etapas da primeira versão

1. Motor compartilhado com colisão, tabela, atrito, caçapas, faltas, troca de turno e fim de partida.
2. Mesa responsiva com jogadores no topo e bolas encaçapadas junto ao feltro. No celular, a partida pede a tela na horizontal. Gire o taco com um arrasto lateral ou ajuste a direção tocando ou arrastando no feltro. Puxe o taco para trás e solte, com força proporcional ao deslocamento. Para jogar pelo teclado, use as setas para mirar e segure e solte Espaço para tacar.
3. Computador que escolhe tacadas usando a geometria da mesa e as regras de jogada válida.
4. Sala persistente para até quatro pessoas. Criar, convidar por link ou código, receber a tacada confirmada do servidor, retomar e jogar a revanche.
5. Catálogo, validação em celular e notebook e publicação seletiva da função `sinuca`.

O servidor recebe ângulo, força e ponto de impacto e executa a simulação. O navegador usa o mesmo motor para reproduzir a tacada confirmada. Tacadas guardadas sem ponto de impacto usam o centro.

Abra a bola branca no placar e escolha o ponto com toque, mouse ou setas. O efeito volta ao centro após a tacada. O atrito do feltro reduz o deslizamento e determina quanto a branca segue ou recua após bater em outra bola. O giro lateral altera o ângulo do rebote nas tabelas. [Efeito na branca no 8 Ball Pool](https://support.miniclip.com/hc/en-us/articles/35451960569361-Advanced-Plays-Spins-8-Ball-Pool) · [Física de deslizamento e rolagem](https://drdavepoolinfo.com/technical_proofs/TP_4-1.pdf) · [Física do rebote](https://drdavepoolinfo.com/FAQ/bank-kick/effects/)

No celular, a mesa abre na horizontal em tela cheia. Se o navegador não oferecer tela cheia para páginas, adicione o Prisma à Tela de Início e abra como app. A partida móvel bloqueia os gestos de ampliação. O taco é desenhado com a mesma origem da mesa para manter a ponta alinhada à branca após mudanças de tamanho da janela.

O taco passa visualmente por cima das bordas da mesa ao recuar. O curso completo é de 240 unidades da mesa e se adapta ao espaço de arrasto perto das bordas da tela. As bolas restantes aparecem abaixo dos nomes depois da definição dos grupos. As bolas encaçapadas rolam para baixo no retorno à direita e ficam na ordem em que caíram. O golpe, os contatos entre bolas, as tabelas e as caçapas têm efeitos sincronizados. O jogo usa o controle de áudio do Prisma e respeita a preferência de movimento reduzido.

### Referências de interação e regras

- O controle web de 8 Ball Pool documenta ajustar a direção arrastando e puxar e soltar para tacar. O Prisma distingue o arrasto lateral do recuo no próprio taco, com mouse ou toque, e fixa o ângulo durante o recuo. [Controles básicos da Miniclip](https://support.miniclip.com/hc/en-us/articles/35451942766865-Basic-Controls-Improving-your-skills-8-Ball-Pool)
- As faltas de contato e de tabela e a branca na mão têm referência nas regras de Bola 8. As regras do Prisma incluem variantes próprias para mesas de três e quatro pessoas. [Regras da WPA, seções 3 e 4](https://www.wpapool.com/wp-content/uploads/2026/01/2026.01.02-WPA-Rules.pdf)
- A saída combina um triângulo mais justo, potência progressiva e resolução dos contatos pela ordem estimada do impacto. Na comparação do motor com uma saída central a 100% e 15 bolas, o deslocamento médio entre início e repouso passou de 75 para 165 unidades em uma mesa de 900. Uma bola tocava a tabela antes do ajuste, contra oito depois. A velocidade inicial vai junto com a jogada confirmada para o navegador reproduzir a mesma tacada. [Técnica de saída, Dr. Dave](https://drdavepoolinfo.com/bd_articles/2016/june16.pdf)
