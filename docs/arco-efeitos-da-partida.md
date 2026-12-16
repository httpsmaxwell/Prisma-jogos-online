# Efeitos da partida do Arco

Referência visual: trecho de combate do vídeo DDCLÁSSICO · O Upgrade Deu Errado, capturas em 6:53–6:56, 8:44, 10:56–11:01 e 13:05–14:00, e os prints de partidas com baús, escudo e rajadas. Os tempos indicam quadros amostrados.

| O que aparece na referência | Aplicação na partida do Arco |
| --- | --- |
| Ícones de múltiplos tiros e bônus aparecem junto a quem prepara a jogada em 6:53 e 13:05. A sequência de POW aparece em 13:47. | Ícone do especial no personagem durante a preparação. No disparo confirmado, o letreiro central identifica a habilidade. O POW recebe arte própria, nome da arma e aura de ativação. |
| Projéteis e rajadas deixam rastros distintos. O enquadramento passa do autor para o voo e para a área do impacto. | Preservar as oito silhuetas ilustradas de projéteis, seus rastros e o voo de cada tiro de uma rajada. Usar um clarão na saída e um reforço visual dedicado para leque e tiros múltiplos, sem mudar a câmera ou o tempo de voo. |
| Os prints mostram brilho de impacto, fumaça e leitura de dano junto ao personagem. | Atlas de clarão, explosão, fumaça, impacto prismático, raio e nocaute. Avisos curtos junto ao evento mostram crítico, bloqueio ou tiro curto/longo. O efeito da arma e os detritos do terreno continuam identificáveis. Vida e dano seguem o pouso do projétil. |
| A aura dourada de 13:43 e o escudo em um dos prints tornam a defesa visível sobre o personagem. | Aura de carga e de POW, Casulo ativo, clarão verde na cura, vento de Calmaria e portal no Salto de Vento. |
| Baús se destacam do mapa e a queda deixa clara a perda de apoio. | Baú fechado no mapa, baú aberto na coleta, rastro de queda e explosão curta no nocaute. |
| Retratos, tempo, vento, força, minimapa e barra de vida permanecem disponíveis durante a ação. A seleção tem ícones próprios. | Manter o HUD do Arco e os valores em texto com ícones. Usar emblemas ilustrados na tela de vitória, derrota e empate. |

A arte é original. As folhas de sprites e o letreiro ficam em `arco/art/`. O Canvas reutiliza imagens já carregadas. Tremida e animação adicional respeitam movimento reduzido, e efeitos secundários baixam de intensidade no modo compacto.

## Arte gerada e integrada

| Arquivo | Brief usado na ferramenta integrada de geração de imagens |
| --- | --- |
| `pow-announcement.webp` | Letreiro “POW!” dourado com contorno roxo, brilhos prismáticos e fundo transparente. |
| `fx-combat-atlas.webp` | Três folhas transparentes em estilo arcade pintado à mão. Uma com seis sprites de impacto, outra com seis sprites de poderes, e uma terceira com seis sprites de baú, queda e resultado. As 18 artes foram reunidas em um atlas. |
| `fx-flight-atlas.webp` | Oito rastros horizontais transparentes, um por arma, com a ponta luminosa à direita. O jogo gira a arte para acompanhar a direção do voo. |
| `fx-readout-atlas.webp` | Quatro ícones transparentes: bandeirola de turno, explosão estrelada de crítico, escudo de bloqueio e marcador de alcance. O texto acompanha o ícone e continua em HTML ou Canvas. |
| `fx-weapon-gesture-atlas.webp` | Duas folhas de oito artes transparentes, geradas com a ferramenta integrada. O prompt da carga pediu efeitos compactos convergindo para a arma. O do disparo pediu a mesma identidade por arma, com a energia saindo para a direita. Motivos: cacos de tijolo, frutas e gotas, anéis de ventosa, prisma, arcos elétricos, cruz de cura, papel e fitas, sino e ondas sonoras. O atlas único de cerca de 60 KiB é usado da pequena camada do personagem durante a carga e nos quadros de voo já existentes durante a soltura. |

## Verificação local

- Os 55 testes do Arco passaram.
- No Chromium, em 800 × 360 com toque emulado e 1280 × 720 com mouse, disparei um POW do Trovão no Treino e conferi a sequência do letreiro, do rastro e do impacto até o retorno dos controles.
- Em ambas as dimensões, exercitei estados de combate controlados para conferir escudo, cura, portal, baú fechado e aberto, queda, nocaute, vitória, derrota, empate e os avisos de impacto. Conferi também que as oito células do atlas de voo são desenhadas pelo Canvas.
- A conferência no celular físico e em sala online fica pendente.
