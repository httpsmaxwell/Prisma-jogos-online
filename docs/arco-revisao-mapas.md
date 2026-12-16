# Revisão dos nove mapas do Arco

## Diagnóstico antes da implementação

Foram renderizados os nove mapas no Chromium com dois impactos resolvidos pelo motor em cada arena e com a extensão inferior de 176 unidades visível, no viewport 800 × 360. O cache reutilizou a paisagem entre composições. As capturas tinham fundo até a borda. O teste de diagnóstico não mediu FPS nem reproduziu uma sala real.

| Mapa | Área que precisa de atenção |
| --- | --- |
| Colinas | Raízes espelhadas e transição reta para a camada profunda. |
| Dunas | Repetição simétrica na areia profunda e pequenos degraus na crista. |
| Ilhas | Textura muito deformada em algumas faces das plataformas. Vãos intencionais. |
| Convés | Madeira espelhada e corte horizontal entre o deck e o casco profundo. |
| Praia | Conchas repetidas no solo e degrau vertical no meio. |
| Caverna | Cristais alongados na metade inferior e recortes na borda das crateras. |
| Cânion | Espelhamento na rocha profunda e pequenos degraus nos mirantes. |
| Lagoa | Emendas verticais de ardósia nos degraus e faixas repetidas no fundo do solo. |
| Ponte | Raízes repetidas abaixo das margens. Vãos e bordas do tabuleiro pertencem à colisão. |

`terrain.mjs` recorta a textura com o perfil sólido, repete partes do atlas e estende uma camada profunda. `scene.mjs` carrega a variante mobile ou HD do fundo, pinta até 536 unidades e armazena a paisagem por terreno e resolução. `ambience.mjs` pinta partículas e efeitos por mapa em uma camada separada. A câmera já limita os alvos ao mundo e usa interpolação. Ilhas e Ponte já estão disponíveis no Duelo padrão.

## Ordem por risco

1. Unir o perfil de colisão e o desenho nas transições suaves. Conferir câmera, vãos e Duelo padrão.
2. Ajustar a amostragem das texturas e a camada profunda, usando os fundos atuais enquanto cobrirem o mundo. Conferir cada mapa novamente antes de trocar imagens.
3. Declarar mecânicas e eventos por mapa. Rajadas, maré, areia e corrente precisam de cálculos no motor. A ilha móvel e o teto precisam de faces adicionais com colisão; a ilha também precisa carregar quem estiver apoiado nela. Barris, mirante e tábuas precisam de estado de integridade sincronizado. Altura por coluna continua suficiente para o chão; o relevo com múltiplos sólidos no mesmo x precisa das faces adicionais.
4. Integrar os eventos ao minimapa e ao ambiente, com aviso e desenho coerentes com a física. Medir composição em 640 × 360, 800 × 360 e 932 × 430.

## Entrega por fase

1. **Terreno e câmera.** `game.mjs`, `terrain.mjs`, `scene.mjs`, `impact.mjs` e `ui.mjs` compartilham a altura interpolada nas transições suaves. As amostras, os degraus altos e as faces da Ponte e das Ilhas foram preservados. A câmera mantém a janela dentro do mundo. A seleção do Duelo padrão já inclui ambos os mapas e o motor conserva a queda de até 15 de vida. Para conferir, arraste a câmera até embaixo, dispare sobre o relevo e abra um vão no tabuleiro.
2. **Texturas.** `terrain.mjs` deixou de repetir e espelhar o atlas em sequência e passou a escurecer o subsolo com gradiente. `scene.mjs` cobre a área do mundo com o fundo sem alterar a proporção da imagem. As referências dos fundos vêm de `MAPS`. Nenhum arquivo foi criado ou substituído, com **0 bytes adicionados**. Os nove JPGs mobile existentes medem 900 × 750 e somam 1.457.822 bytes; os nove HD medem 1374 × 1145 e somam 3.915.385 bytes. Ainda há deformação visível em encostas e quinas íngremes, principalmente nas Ilhas e na Lagoa. [Pinturas específicas para refinar as texturas](assets-pendentes.md).
3. **Mecânicas.** `game.mjs` declara parâmetros em `MAPS` e registra os resultados dos impactos em `last.mapEvents`. A seed e o turno reproduzem o vento e a posição dos elementos. Estado de barris, mirante e tábuas viaja com a própria arena, inclusive em impactos intermediários. A ilha móvel anda entre turnos e carrega o personagem apoiado nela. O embarque testado usa Salto de Vento. O bundle local `supabase/functions/arco/index.ts` usa o mesmo motor. Para conferir, atravesse o cristal após a metade da partida, atinja um barril duas vezes, passe turnos na Lagoa e na Praia e use Salto de Vento para pousar de cima na ilha.
4. **Ambiente.** `scene.mjs` sinaliza os elementos no minimapa e desenha as formas com colisão. `ambience.mjs` usa o movimento de nuvens existente como paralaxe e acrescenta indicações de rajada, corrente e moinho. O cabo visual da Ponte balança nas áreas atingidas e continua decorativo. O nome do mapa já aparece no quadro superior ao entrar na partida.

## Verificação

- Duas crateras geradas pelo motor em cada mapa, com composições dos nove cenários em 640 × 360, 800 × 360 e 932 × 430 e inspeção da extensão inferior. As áreas abertas dos vãos mostram o fundo do cenário.
- Um disparo pela interface de Treino em cada um dos nove mapas em Chromium a 800 × 360, sem erro de JavaScript. Em repouso, a média de 16,58 ms por quadro foi medida durante 1,5 segundo.
- Testes de motor para rampa e colisão, queda no Duelo padrão, integridade das tábuas e barris, rajadas, areia, maré, ilha móvel, cristal, mirante e determinismo após serializar o estado. Suite do repositório com 462 testes aprovados e bundle seletivo gerado localmente.
- Os 60 fps em todas as fases, a ausência de alocações por quadro e a sincronização em sala real ainda precisam de validação. A paisagem continua em cache e os elementos por turno são memorizados por estado.
