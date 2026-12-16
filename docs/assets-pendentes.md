# Arte dos mapas do Arco

## Revisão dos nove mapas

O conjunto atual tem nove fundos, nove pinturas de material em corte lateral, um tabuleiro de cedro e uma ilha móvel de ardósia. Cada arte tem uma versão HD e uma versão móvel derivadas da mesma imagem. Os fundos foram gerados separadamente do relevo. As pinturas de solo preenchem a seção inteira com detalhes pequenos em escala constante para acomodar rampas, margens e crateras.

Nas novas partidas, o motor interpola o terreno entre as amostras. O Canvas recorta a pintura usando esse mesmo contorno. A faixa superficial acompanha o relevo intacto, enquanto o impacto revela o acabamento do material exposto. A escavação usa um perfil arredondado com raio e profundidade próprios da arma e do material. O tabuleiro conserva a quebra por tábua, e o fundo das ilhas fixas conserva o perfil original após o impacto. As arenas salvas antes da revisão conservam a geometria anterior.

## Conjunto anterior

A revisão do Arco web usa uma imagem independente de fundo e uma de terreno por mapa em `arco/art/mapas/`. O tabuleiro da Ponte Suspensa e a ilha móvel das Ilhas do Céu têm imagens próprias. O Canvas escolhe WebP por tamanho de renderização e tipo de ponteiro, e carrega a arte usada pela arena ou pela prévia. Os fundos têm 1536 × 1280 px no notebook e 912 × 760 px no celular. Os terrenos contínuos usam 1536 × 768 px e 960 × 480 px.

A pintura do terreno cobre as coordenadas originais do mundo. A máscara usa a geometria atual da partida, então a cratera revela o interior da mesma pintura. O acabamento usa uma borda fina e marcas de desgaste de acordo com o material. A seleção de recorte compensa a escala horizontal da tela sem mudar as coordenadas da câmera, da colisão ou da mira.

## Direção e prompts de geração

As imagens foram produzidas com a ferramenta integrada de geração. Para cada fundo, o prompt pede uma paisagem original, em pintura digital, com perspectiva atmosférica, contraste moderado na área de combate e cenário até a parte inferior visível pela câmera. Cada terreno pede uma única pintura opaca em seção lateral ortográfica, preenchida até as bordas, com detalhe proporcional aos personagens e sem repetição de placas. Os pedidos específicos por imagem foram estes.

| Mapa | Fundo | Terreno |
| --- | --- | --- |
| Colinas | Vale temperado com moinhos distantes, aqueduto e luz de fim de tarde. | Terra castanha, raízes finas e pequenas lascas de rocha. |
| Dunas | Dunas douradas ao amanhecer, com mesas de arenito e horizonte enevoado. | Sedimento fino em faixas ocre, cobre e siena. |
| Ilhas do Céu | Arquipélago alto com cascatas, neblina azul e um corredor central aberto. | Ardósia azul fraturada com musgo e raízes curtas. |
| Convés do Salto | Enseada com porto de telhados claros e velas no horizonte. | Tábuas horizontais de cedro envelhecido, com juntas irregulares. |
| Praia da Casca | Água turquesa, luz refletida e promontórios tropicais distantes. | Areia seca clara que escurece em profundidade, com pequenos fragmentos de concha. |
| Caverna | Câmara índigo ampla, com cristais distantes e feixe suave no alto. | Basalto azul-violeta com veios discretos de cristal. |
| Lagoa | Água violeta ao crepúsculo, arcos distantes e reflexos dourados. | Ardósia lavanda com veios finos de quartzo. |
| Cânion | Desfiladeiro de arenito com profundidade e rio distante. | Estratos em ferrugem, cobre e ocre com pequenas fissuras. |
| Ponte Suspensa | Ravina verde com cascatas e névoa mais densa ao fundo do vão. | Terra de floresta com raízes finas e acabamento de musgo nas bordas intactas. |

O tabuleiro foi gerado como uma faixa frontal de cedro âmbar, com veios horizontais e juntas variadas. A ilha móvel foi gerada com transparência, topo plano de musgo, base irregular de ardósia e cristais lilás.

## Revisões anteriores

Registro dos prompts anteriores ao conjunto atual. Os JPGs e atlas antigos estão no histórico até o commit `c90c64b`. Enquanto a arte atual carrega, o Canvas desenha o fundo e o terreno básicos.

**Instrução comum para as nove células** Pintura digital de seção lateral para um jogo de artilharia, luz ambiente suave, textura legível no celular. Desenhar superfície fina, material intermediário e interior escuro em transição contínua. Distribuir detalhes de forma irregular por toda a largura. Evitar padrões, formas espelhadas, emendas horizontais, perspectiva oblíqua, texto, personagens e marcas d’água.

| Mapa | Pintura integrada |
| --- | --- |
| 0 · Colinas | Pintura dedicada integrada. |
| 1 · Dunas | Areia ocre e cobre em estratos suaves, luz quente, pequenas variações granuladas e interior escuro sem ondas idênticas. |
| 2 · Ilhas | Cinco pinturas para as ilhas fixas e uma arte transparente para a ilha móvel. |
| 3 · Convés | Pintura dedicada integrada. |
| 4 · Praia | Areia bege e dourada com poucas conchas discretas e variadas. Transição para areia úmida, sem linhas repetidas de espuma dentro do solo. |
| 5 · Caverna | Pintura dedicada integrada. |
| 6 · Cânion | Pintura dedicada integrada. |
| 7 · Lagoa | Ardósia lavanda, cinza-azulada e violeta sob luz de fim de tarde. Veios suaves e espaçados para tolerar as margens em degraus. |
| 8 · Ponte | Margens com raízes e terra sob musgo. O tabuleiro tem pintura própria de cedro. |

O conjunto anterior tinha fundos JPG de 900 × 750 px para celular e de 1374 × 1145 px para notebook.

### Ilhas do Céu

As cinco ilhas fixas usam pinturas próprias no atlas WebP de 1536 × 1024 px para desktop e de 960 × 640 px para celular. A ilha móvel passou a usar uma pintura transparente própria, com musgo, ardósia e cristais lilás.

**Prompt usado na geração**

> Create one high resolution LANDSCAPE 3:2 game texture atlas, a perfectly aligned 3-column 2-row contact sheet of SIX equal square edge-to-edge material paintings for an original side-view fantasy artillery game. Crisp painterly illustrated game environment, green moss over blue-grey layered slate/basalt, misty sky islands mood. Each exact square cell is FULLY FILLED from edge to edge with its own continuous rock face painting, no outline or transparent regions, no separate objects, no islands silhouette, no sky, no perspective, no border or gutters, no text. The top 14 percent of every square is a thin deep-green moss band with irregular roots below. Rest of each square is a different hand-painted cross section of slate layers with subtle horizontal and diagonal varied strata, crisp readable features and no repeated motifs, chevron, zigzag, or mirrored patterns. Order: top-left cool blue slate with dark lateral strata, top-mid deep gray fine shelves, top-right layered large blue-gray slabs, bottom-left varied violet slate flecks, bottom-mid rich grey cliffs with dark roots, bottom-right unique teal-stone slate and soft turquoise mineral grain for a moving platform. All rocks cohesive in hue, depth and illumination. Max available output resolution, sharp details, intended to be cropped at exact thirds horizontally and halves vertically.

**Prompt usado para a ilha móvel**

> Create an original transparent-background 2D side-view terrain sprite for Ilhas do Céu, a polished painterly fantasy artillery game. A SINGLE small horizontal floating island, wide and squat, active silhouette ratio 2.5:1 width to height. The upper edge is an exactly flat walkable strip of lush green moss with just tiny organic speckles and roots below; entire left-to-right strip readable at a tiny 40x16 pixel scale. The bottom edge is naturally irregular like a chipped wedge, with just three large rocky shapes and deep teal-blue layered slate. A couple of bright chunky lilac crystal facets embedded in the left and right flanks below the moss, to distinguish this moving platform. Front-on side-view flat cross-section only. Crisp illustrated game terrain asset, full rich painted material detail, use silhouette and clear shapes over noise. Center it and leave transparent margins around it. No framed rectangle, no metallic trim, no light bars, no UI or outline stroke, no text, no drop shadow, no particles, no background.

### Colinas, Convés, Caverna e Cânion

Quatro pinturas em WebP de 1536 × 1024 px para desktop e 960 × 640 px para celular. O recorte proporcional fica ancorado no relevo original e segue a máscara atual da cratera.

**Prompt usado para as quatro pinturas**

> Create one max resolution landscape 3:2 game terrain material atlas, exact 2 columns and 2 rows of four rectangular edge-to-edge continuous side-view cross-section paintings. Every quadrant fully filled, no grid marks, no borders or whitespace, no sky, no silhouettes, no objects or lettering. Original detailed painterly fantasy game art, high clarity at small scales, natural irregular variation. TOP LEFT Colinas: fertile warm chestnut soil, prominent curving roots, lively thin grass at top. TOP RIGHT Convés: weathered nautical honey-walnut timber along horizontal layers, subtle irregular seams and occasional woodworking join, no metal. BOTTOM LEFT Caverna: blue-violet fractured rock, a few irregular naturally embedded cyan and purple mineral clusters amid deep indigo planes. BOTTOM RIGHT Cânion: rust and ochre sandstone strata, crack detail, copper cliffs with warm patina, thin darker stone layers. Each exact quarter is its own different cohesive painting. The top 8 percent of each of the four cells transitions naturally from that material's finished surface into its interior; shading becomes deeper gradually. Distinct materials, no repeated tiling, no mirrored forms. Intended to crop at exact halves of canvas.

### Ponte Suspensa, Praia da Casca, Dunas e Lagoa

As quatro pinturas usavam um atlas de 1536 × 1024 px no notebook e de 960 × 640 px no celular. O tabuleiro usava uma imagem de 1280 × 160 px no notebook e de 640 × 80 px no celular.

**Prompt dos terrenos**

> Generate one high-resolution 3:2 landscape 2x2 material atlas for an original painterly side-view fantasy artillery game. Precise equal quadrants with boundaries at exactly 50% width and 50% height. Each cell fills its own edges without any gaps and is a single side-on geological cross-section with no perspective, skyline, silhouettes, text, scene objects or gutters. Top-left: weathered cedar forest cliff, a fine spring-green moss crest and layers of brown root-laced earth, medium warm stone and branch-like roots giving way to deeper umber. Top-right: golden tropical beach cross section, pale dry sand at the top grading into damp amber sand below, a few tiny subtle shell fragments and dark grains, cohesive sand layers with no foam, waves or water. Bottom-left: dry desert cross section, ochre, honey, and terracotta sedimentary beds, delicate asymmetric diagonal lines and stone inclusions, no waves or repetitive dunes. Bottom-right: lavender and blue-grey lakeside slate, violet highlights, fine irregular fractured veins of pale quartz and some very dark slate at the bottom. Large distinct material shapes readable at phone size with small fine detail for desktop. Gradual organic shading in depth, no repeated motifs or mirrored textures.

**Prompt do tabuleiro**

> Generate a high-resolution, very wide horizontal original 2D game MATERIAL STRIP, orthogonal side elevation close-up of the vertical FACE of a forest suspension footbridge deck. It will be cropped to its middle narrow ribbon, so concentrate the recognizable planking there, across the entire width. Hand-painted fantasy adventure terrain art, warm weathered cedar, thin golden upper edge catching afternoon light, dark walnut lower timber, subtle vertical irregular timber joinery and small rope lashings like lash-bound planks, a few gentle warm grain streaks, no identical repeating knots. Fill the canvas edge to edge with opaque timber and no gutters or environment. A flat side-on sample, no 3D vanishing point, no bowing or curvature, no sky, no backdrop, no railing, no structural cables, no labels, no objects. The surface will be bent and clipped to the runtime collision shape. Broad paint shapes stay readable at 20 pixels high and fine texture remains sharp when seen larger.
