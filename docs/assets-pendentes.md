# Arte pendente dos mapas do Arco

Os fundos atuais cobrem a janela móvel da câmera. Nesta revisão, o terreno passou a usar um recorte único por largura e um gradiente de profundidade. A arte ainda conserva algum alongamento em encostas e quinas. Para refinar essas áreas, a próxima revisão pode substituir as células do atlas em uso por pintura específica para cada mapa.

**Entrega sugerida por mapa** Media de origem sem texto. Célula de **512 × 512 px** para mobile e **768 × 768 px** para HD. Organizar na ordem da tabela em `arco/art/terrain-mobile.jpg` de **1536 × 1536 px** e `arco/art/terrain-hd.jpg` de **2304 × 2304 px**. Preservar os nomes e reservar margem para o recorte. Os arquivos atuais podem continuar até a substituição.

**Instrução comum para as nove células** Pintura digital de seção lateral para um jogo de artilharia, luz ambiente suave, textura legível no celular. Desenhar superfície fina, material intermediário e interior escuro em transição contínua. Distribuir detalhes de forma irregular por toda a largura. Evitar padrões, formas espelhadas, emendas horizontais, perspectiva oblíqua, texto, personagens e marcas d’água.

| Célula | Complemento do prompt |
| --- | --- |
| 0 · Colinas | Grama verde sob luz diurna, terra castanha e raízes irregulares que ficam mais finas e desaparecem na sombra. |
| 1 · Dunas | Areia ocre e cobre em estratos suaves, luz quente, pequenas variações granuladas e interior escuro sem ondas idênticas. |
| 2 · Ilhas | Concluída com seis pinturas próprias. Veja a entrega abaixo. |
| 3 · Convés | Madeira naval castanha, poucos veios e nós assimétricos, interior do casco sombreado. Tábua superior legível em recorte estreito. |
| 4 · Praia | Areia bege e dourada com poucas conchas discretas e variadas. Transição para areia úmida, sem linhas repetidas de espuma dentro do solo. |
| 5 · Caverna | Rocha violeta e azul, cristais em concentrações variadas, luz fria. Preservar áreas de rocha sem cristais entre veios. |
| 6 · Cânion | Arenito vermelho, ferrugem e cobre, estratos soltos em inclinações diferentes, com interior vinho em sombra. |
| 7 · Lagoa | Ardósia lavanda, cinza-azulada e violeta sob luz de fim de tarde. Veios suaves e espaçados para tolerar as margens em degraus. |
| 8 · Ponte | Raízes e terra sob grama, com raízes finas e assimétricas. O tabuleiro usa a célula de madeira do Convés. |

Se uma nova composição pedir troca de fundo, mantenha `arco/art/arena-<id>-mobile.jpg` em **900 × 750 px** e `arco/art/arena-<id>-hd.jpg` em **1374 × 1145 px**, usando a paisagem existente de cada mapa como referência de estilo. A pintura deve preencher a área visível e a extensão inferior de câmera, com as estruturas jogáveis reservadas à camada do terreno.

## Ilhas do Céu

Seis pinturas em um atlas WebP de 1536 × 1024 px para desktop e outro de 960 × 640 px para celular. Cada plataforma usa uma célula própria. A sexta pintura acompanha a ilha móvel.

**Prompt usado na geração**

> Create one high resolution LANDSCAPE 3:2 game texture atlas, a perfectly aligned 3-column 2-row contact sheet of SIX equal square edge-to-edge material paintings for an original side-view fantasy artillery game. Crisp painterly illustrated game environment, green moss over blue-grey layered slate/basalt, misty sky islands mood. Each exact square cell is FULLY FILLED from edge to edge with its own continuous rock face painting, no outline or transparent regions, no separate objects, no islands silhouette, no sky, no perspective, no border or gutters, no text. The top 14 percent of every square is a thin deep-green moss band with irregular roots below. Rest of each square is a different hand-painted cross section of slate layers with subtle horizontal and diagonal varied strata, crisp readable features and no repeated motifs, chevron, zigzag, or mirrored patterns. Order: top-left cool blue slate with dark lateral strata, top-mid deep gray fine shelves, top-right layered large blue-gray slabs, bottom-left varied violet slate flecks, bottom-mid rich grey cliffs with dark roots, bottom-right unique teal-stone slate and soft turquoise mineral grain for a moving platform. All rocks cohesive in hue, depth and illumination. Max available output resolution, sharp details, intended to be cropped at exact thirds horizontally and halves vertically.
