# Arco no Godot

Abra `arco-godot/project.godot` no gerenciador do Godot 4.5.1 e pressione **F5**. A arena tem nove mapas, Brisa e Casca, oito armas e seleção de tiro normal, Escavação ou POW. O seletor da barra alterna entre **Duelo local** e **Contra a IA**.

## Onde está cada parte

| Arquivo | Responsabilidade |
| --- | --- |
| `project.godot` | Cena inicial, resolução lógica de apresentação e escala uniforme da janela. |
| `scenes/arena.tscn` e `scripts/arena.gd` | Cena, câmera, fundo decorativo, seleção dos mapas, disparo e queda. |
| `assets/dados/mapas.json` | Cadastro dos nove mapas com caminho para cada fundo e terreno, 161 alturas iniciais, spawns e plataformas. |
| `scripts/terrain_model.gd` | Geometria de 640 × 360, amostras a cada 4 unidades, contato dos tiros, apoio e crateras. |
| `scripts/terrain_view.gd` | Malha da superfície, textura, partes móveis, cordas decorativas e visualização de colisão. |
| `scripts/duel_ai.gd` | Simulação compartilhada do tiro e busca de ângulo e força para a IA. |
| `assets/fundos/` | Um JPG por mapa, sem colisão. |
| `assets/terrenos/` | PNGs individuais numerados de `terreno_01_colinas.png` a `terreno_09_ponte.png`. Ilhas e tabuleiro têm peças próprias. |
| `tests/terrain_checks.gd` | Verificação dos mapas, colisão, cratera e queda. |

Nenhum arquivo de terreno Godot preexistia. O Arco web forneceu as alturas, pinturas, fundos e referências visuais. Os PNGs foram exportados individualmente das pinturas originais do Arco. O projeto Godot carrega os PNGs diretamente e não usa atlas. As imagens principais de terreno têm 764 × 508 px, à exceção das peças das Ilhas, que têm 508 × 508 px, e do tabuleiro de 1280 × 160 px.

A textura de cada malha é ancorada na posição e no relevo original, com a mesma escala nos dois eixos. Uma cratera reconstrói somente os vértices e seus UVs. As amostras mutáveis são compartilhadas pelo desenho, pelo contato dos projéteis e pelo teste de apoio. A base das ilhas fixas fica ancorada no relevo original nesta versão para que a face inferior não desça a cada tiro. A ponte mantém espessura finita e cordas decorativas. O limite visual inferior é 536 unidades.

## Como conferir

- Selecione um mapa na barra. Use as setas para mover e mirar, segure **Espaço** ou o botão de disparo para carregar e solte para atirar. Use **Disparo manual** para repetir uma força.
- Arraste a arena na vertical, use a roda do mouse ou os botões de câmera para conferir o subsolo.
- Pressione **F3** ou **Colisão**. Verde indica o topo dos sólidos; azul indica as faces inferiores ou o retângulo físico da ilha móvel. A sobreposição usa a geometria própria do Arco, por isso aparece pelo controle da cena e não no depurador de corpos 2D do editor.
- Na Ponte Suspensa, dispare no tabuleiro várias vezes e confirme que a abertura revela o fundo. Em janelas estreitas, o Godot conserva a proporção e usa barras quando necessário.

## Duelo contra a IA

Selecione **Contra a IA** e dispare com Brisa. Casca usa Tijolo e espera o fim de qualquer queda antes de mirar. A busca testa ângulos e forças em pequenos lotes por quadro, usando o vento atual e o primeiro contato com personagens, terreno ou obstáculos. A IA procura um tiro que cause dano. Se só encontrar trajetórias bloqueadas, prefere acertar o chão perto do alvo para abrir espaço na jogada seguinte.

Experimente **Ilhas do Céu** e **Ponte Suspensa**. Observe se o tiro atravessa os vãos livres e para ao atingir uma face sólida. Confirme que Casca dá um disparo por vez, que a mira humana volta quando Brisa reassume o turno e que **Reiniciar** cancela uma resposta pendente.

## Versão de navegador

A rota `/arco/index.html` serve a versão oficial do Arco no Godot 4.5.1, com renderizador Compatibility e template Web sem threads. A rota `/arco-beta/index.html` recebe a exportação de teste. O menu abre a Partida rápida, o duelo contra o computador, o modo de dois jogadores no mesmo aparelho, o Treino e a entrada online. Em celular, configure em retrato e jogue em paisagem. A entrada em partida solicita tela cheia nos navegadores compatíveis. Use o botão Disparar por toque e arraste o mapa na vertical. O cronômetro permite soltar a carga depois do zero se ela começou dentro do tempo.

**Partida rápida** sorteia o mapa, os dois personagens, as armas e as habilidades em um toque, com o oponente no Fácil. **Treino** permite testar os especiais desde o início, sem cronômetro ou troca de vez, e repetir o último tiro na arena atual.

Na configuração local, cada pessoa escolhe personagem, arma e habilidade. Contra o computador, a dificuldade Fácil dá mais tolerância ao impacto do jogador e mais margem de erro à IA. No Duelo padrão, cair no vão custa até 15 de vida e recoloca quem ainda tem vida. Em Demolição, uma queda encerra a rodada. Vento Forte dobra o vento e Linha do Tempo usa o atraso acumulado para ordenar as jogadas. Após 30 turnos, vence quem tem mais vida. Vida igual dá empate. **Jogar novamente** reinicia a arena, mantém as escolhas e alterna quem começa no modo de dois jogadores.

O botão redondo **Disparar**, o joystick e a régua de força ficam sobre o mapa. O minimapa mostra o terreno e a posição dos jogadores. Durante o voo e na vez do adversário, a faixa de controles some. Entre disparos, arraste a arena na vertical para olhar o terreno. O modo de dois jogadores no mesmo aparelho mantém os controles disponíveis para quem assume a vez.

O joystick anda quando arrastado para o lado e move a câmera quando arrastado na vertical. **Poderes** começa fechado e abre uma faixa horizontal acima dos controles. Deslize ou use as setas da faixa para ver os demais itens. A faixa fecha após selecionar. Toque no selo com **×** para cancelar a escolha.

## Habilidades, itens e som

O seletor **Tiro normal** reúne as seis habilidades, os itens de apoio e o POW. Um especial pode ser aplicado por tiro e cada jogador tem seus próprios usos. A habilidade fica disponível uma vez por jogador. Os itens bloqueados indicam o turno de liberação. O POW fica disponível ao acumular 60 pontos de dano causado ou recebido.

Para conferir, use Calmaria ou Contravento e observe a guia azul. Use Casulo e receba um tiro para ver quanto ele absorveu. A partir da terceira vez do jogador, selecione Tiro Duplo e observe os dois impactos antes de a vez mudar. Rajada Tripla sai em sequência. O Leque lança os três projéteis juntos, com abertura de 7° para cada lado.

Na Praia da Casca, a espuma marca a faixa onde a maré alta reduz o deslocamento à metade. Na Lagoa, lanternas marcam a corrente que eleva os projéteis e muda de posição. No Convés, o primeiro impacto racha o barril e o segundo o faz explodir. A partir da segunda metade do duelo, um baú pode aparecer se ambos tiverem pelo menos 20 de vida. Cruze o brilho com um projétil para recuperar vida ou carregar o POW.

O botão **Som** controla a trilha e os efeitos sintetizados. A trilha começa com a primeira carga ou disparo para respeitar o gesto exigido pelo navegador. Os efeitos distinguem os disparos e impactos das oito armas, além dos eventos de combate. A preferência é salva no navegador.

No **Treino**, selecione uma arma e procure **POW livre** na faixa de poderes. As oito armas têm ativação, disparo, rastro, impacto e três sons próprios. Tijolo solta fragmentos de alvenaria, Cesto espalha frutas, Ventosa abre anéis de pressão, Arco-Íris abre um prisma, Trovão desenha um raio, Kit Médico emite cruzes de cura, Cometa espalha brasas e Sino solta ondas douradas. Fora do Treino, acumule 60 pontos para liberar o POW.

## Materiais, ambientes e trilhas dos mapas

Escavar a terra solta fragmentos do material removido. Experimente a areia das Dunas, as conchas da Praia, os cristais da Caverna e as lascas do tabuleiro da Ponte. Acertos sem escavação usam o som da arma. A música e o ambiente mudam com o mapa, e o volume de fundo baixa brevemente quando o terreno quebra. O botão **Som** controla as três camadas.

As trilhas em `assets/audio/` são versões mono das composições originais do Arco web, com os andamentos calmos, e a ambiência é sintetizada separadamente. Para reproduzir os arquivos, execute `node arco-godot/tools/render_map_audio.mjs` a partir da raiz do Prisma. A exportação usa os recursos de áudio já renderizados.

## Duelo online

Na beta de navegador, abra **Online**, informe seu nome e escolha Duelo padrão, Demolição, Vento Forte ou Linha do Tempo. Compartilhe o link, copie o código ou mostre o QR Code. Depois que o convidado entrar, cada jogador escolhe personagem, habilidade, arma e três itens diferentes. Ao confirmar as duas combinações, quem criou a sala pode iniciar.

O cliente Web usa a conexão Supabase já existente do Prisma. O servidor do Arco decide as jogadas, o relógio e o estado do terreno. O Godot reproduz os pontos do voo retornados pelo servidor e aplica o estado confirmado no impacto. Se a rede cair, a partida retoma a partir do estado confirmado quando a conexão volta. Reabrir o convite no mesmo navegador também recupera a identidade salva. Para testar com dois jogadores no mesmo computador, use perfis de navegador separados.

No resultado, cada jogador vê o placar, as estatísticas confirmadas e pode aceitar a revanche. Depois dos dois aceites, **Começar revanche** reinicia a rodada na mesma sala, com o mapa, a regra e as combinações anteriores.

As artes dos poderes vêm da folha de ícones original do Arco web. Para atualizar as cópias individuais usadas pelo Godot, execute `node arco-godot/tools/import_power_icons.mjs` a partir da raiz do Prisma e reimporte os recursos no editor.

Para gerar novamente, instale os templates de exportação do Godot 4.5.1, crie a pasta `arco-beta/` na raiz e execute

```powershell
godot --headless --path arco-godot --export-release Web ../arco-beta/index.html
```

Após validar a beta, execute `node scripts/promote-arco.mjs` na raiz para atualizar a versão oficial, incluindo a miniatura de compartilhamento. Os convites das duas rotas usam a mesma sala no Supabase.

Para repetir a validação com Godot instalado no PATH

```powershell
godot --headless --path arco-godot --editor --import
godot --headless --path arco-godot --script res://tests/terrain_checks.gd
godot --headless --path arco-godot --script res://tests/duel_ai_checks.gd
godot --headless --path arco-godot --script res://tests/local_match_checks.gd
```
