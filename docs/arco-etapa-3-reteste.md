# Arco · Etapa 3

| Área | Antes | Depois |
| --- | --- | --- |
| Fácil | A mira do computador se aproximava do alvo em três disparos. Ainda havia acertos fortes na abertura. | A mira converge em cerca de oito disparos e o dano do computador aumenta de 55% a 100% ao longo dos primeiros dez. A área de dano por proximidade do jogador passou de 120 para 150 unidades da arena. O vento assistido, a trajetória física e o Normal mantêm seus parâmetros. |
| Baú | A partida já permitia um baú. A coleta era conferida nos pontos amostrados do disparo e o primeiro projétil de uma rajada podia desaparecer do resumo da coleta. | O baú aparece no mapa e no minimapa, com recompensa anunciada. A colisão acompanha o segmento entre pontos, e o aviso informa o ganho real. Máximo de um por partida. Desaparece se alguém fica abaixo de 20 HP, inclusive no meio de uma rajada, e não aparece se o duelo já termina naquela jogada. |
| Reparo | A cura acontecia ao disparar, mas o indicador podia se confundir com a placa de vida. | Halo verde e valor real recuperado no lançamento, com leitura acessível. A disponibilidade indica o quinto turno do próprio jogador. Movimento reduzido usa feedback estático. |
| Impulso | A animação local já existia, mas o observador podia ver um deslocamento que incluía a posição final depois de uma queda. | O passo tem um arco mais claro durante a mira, e o rival vê o deslocamento até a origem do projétil antes do disparo. Queda continua no impacto. |

## Verificação

- Simulação do Fácil em nove mapas e cinco intensidades de vento. Nas 540 amostras do primeiro disparo do computador, a média caiu de 1,90 para 0,87 e os tiros de pelo menos 20 de dano caíram de 28 para zero. O resultado amostrado do Normal ficou igual.
- Coleta de baú validada pelos dois lados nos nove mapas com configuração neutra. Chromium com toque e movimento reduzido confirmou coleta de +6 de POW perto do limite, aviso com valor real e remoção do marcador.
- Chromium em 800 × 360, 844 × 390, 915 × 412 e desktop conferiu cura parcial de 94 para 100 e movimento do Impulso além do alcance normal. Mouse, toque, teclado e feedback estático em movimento reduzido foram exercitados. Usa-se vida inicial e turno preparados no teste para reproduzir o Reparo de forma determinística.
- Partidas completas no Fácil e no Normal pelo Chromium de desktop, com revanche e saída. A simulação de toque cobriu a arena e os itens.
- Os 456 testes Node e o empacotamento seletivo da função Arco passaram.
- Conferência em aparelho físico e em sala real do Supabase pendente.

## Arquivos

`arco/game.mjs`, `arco/game.test.mjs`, `arco/impact.mjs`, `arco/index.html`, `arco/scene.mjs`, `arco/ui.mjs` e `supabase/functions/arco/index.ts`.
