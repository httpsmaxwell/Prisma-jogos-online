# Arco · Fechamento da Etapa 1

Reteste local das quatro ocorrências reportadas em 15/12/2026.

| Ponto | Reprodução | Correção e verificação |
| --- | --- | --- |
| Enquadramento do voo | Com o enquadramento anterior à esquerda, a borda direita do quadro de voo ficava em x≈510 e o rival em x=550, fora da tela. | A câmera abre suavemente durante a preparação, mostra a arena inteira no voo e volta a usar o foco no impacto. Dez disparos seguidos no Treino, com pousos entre x=144 e x=505, mantiveram os dois personagens e as placas dentro da arena nos 783 quadros verificados. |
| Movimento após Salto de Vento | Um pouso em x=316 deixava as três posições de mira (−6, 0 e +6) presas em x=308. | A posição do pouso é a origem do movimento seguinte. O contador mostra o deslocamento planejado em metros, começando em 0 m. No Treino, teclado e botão confirmaram passos de 6 m nos dois sentidos. O teste de motor confirmou o mesmo depois de passar a vez ao rival. |
| Nome nos banners | O banner ativo e o aviso da próxima vez obtinham o nome genérico do adversário automático. | Ambos usam o nome do personagem e distinguem dois jogadores com o mesmo personagem. Chromium confirmou a indicação da vez própria e a preparação do turno rival por nome. |
| Bônus de dano e estatísticas | Acionar apenas +30% marcava os cinco bônus como usados. O motor registrava o disparo do POW sem contabilizar seu uso no resumo do jogador. | Cada bônus é consumido pelo próprio identificador. A estatística lista habilidade, itens, modificadores e POW realmente acionados, com contagem para usos repetidos. A partida rápida verificou +30%, +40% e POW no resultado, além do reinício das estatísticas na revanche. |

## Verificação

- Chromium local em 1366 × 768, com mouse e teclado. Partida rápida no Fácil até o resultado, seguida de revanche e saída. No roteiro do placar, a preparação do POW e dos bônus foi habilitada no estado de teste para evitar depender da carga natural; os disparos e o resultado passaram pela interface normal.
- Chromium com toque em 800 × 360, 844 × 390 e 915 × 412, na horizontal. Disparos por pressão e soltura, placas inteiras em voo e aviso de próxima vez por nome. A partida completa foi feita no desktop.
- Os 453 testes Node passaram, incluindo os 57 do Arco. O empacotamento seletivo da função Arco passou.
- Celular físico, sala online com outra pessoa e partidas completas nas três dimensões móveis ficaram fora deste reteste. Em partidas antigas, um POW anterior que já saiu do histórico disponível pode faltar no placar.

## Arquivos

- `arco/game.mjs` e `arco/game.test.mjs` para movimento e uso de especiais.
- `arco/ui.mjs`, `arco/index.html` e `arco/style.css` para câmera, turno, contador e placar.
- `supabase/functions/arco/index.ts` para o bundle local do mesmo motor online.

As correções estão locais. A Etapa 2 aguarda a confirmação do Max.
