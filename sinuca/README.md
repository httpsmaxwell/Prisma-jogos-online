# Sinuca do Prisma

A Sinuca tem mesa própria de feltro verde, mira com previsão do primeiro contato e um único taco com a mesma potência máxima em todos os modos. A pré-partida segue os padrões do Prisma para Online, Contra o computador e jogo local.

## Modos e regras

- Duas pessoas jogam Bola 8 com lisas e listradas. Quatro jogam em duas duplas, com os parceiros se revezando nas tacadas da equipe.
- Com três pessoas, cada uma recebe quatro bolas de uma cor. Uma bola 8 derrubada antes da hora volta à mesa e vale falta.
- Limpe seu grupo e depois encaçape a bola 8. Em duelos e duplas, encaçapar a 8 cedo ou com falta dá a vitória ao outro lado.
- A primeira bola atingida deve ser do seu grupo, ou a 8 quando o grupo estiver limpo. Na mesa aberta, a primeira bola encaçapada numa tacada válida define os grupos. Uma tacada sem caçapa deve tocar uma tabela depois do primeiro contato. Encaçapar a branca também é falta. O próximo jogador recebe a branca na mão.
- Online e local aceitam 2 a 4 pessoas. No computador, uma pessoa joga com 1 a 3 participantes automáticos. Na mesa de quatro, um dos computadores joga na dupla da pessoa. As regras e a física são as mesmas.

## Etapas da primeira versão

1. Motor compartilhado com colisão, tabela, atrito, caçapas, faltas, troca de turno e fim de partida.
2. Mesa responsiva com jogadores no topo e bolas encaçapadas junto ao feltro. No celular, a partida pede a tela na horizontal. Toque ou arraste no feltro para mirar. Puxe o taco na direção oposta à tacada e solte, com força proporcional ao deslocamento. Para jogar pelo teclado, use as setas para mirar e segure e solte Espaço para tacar.
3. Computador que escolhe tacadas usando a geometria da mesa e as regras de jogada válida.
4. Sala persistente para até quatro pessoas. Criar, convidar por link ou código, receber a tacada confirmada do servidor, retomar e jogar a revanche.
5. Catálogo, validação em celular e notebook e publicação seletiva da função `sinuca`.

O servidor recebe ângulo e força e executa a simulação. O navegador usa o mesmo motor para reproduzir a tacada, com o resultado do servidor como referência.

### Referências de interação e regras

- O controle web de 8 Ball Pool documenta puxar e soltar para tacar. O Prisma aplica esse gesto no próprio taco com mouse e toque. [Manual de mira da Miniclip](https://support.miniclip.com/hc/en-us/articles/203747546-How-to-Aim-with-the-Cue-8-Ball-Pool)
- As faltas de contato e de tabela e a branca na mão têm referência nas regras de Bola 8. As regras do Prisma incluem variantes próprias para mesas de três e quatro pessoas. [Regras da WPA, seções 3 e 4](https://www.wpapool.com/wp-content/uploads/2026/01/2026.01.02-WPA-Rules.pdf)
