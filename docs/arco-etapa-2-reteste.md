# Arco · Etapa 2

| Área | Encontrado | Ajuste |
| --- | --- | --- |
| Animação | O Arco já tinha poses próprias, arma acompanhando a mira, reação ao dano e animações de resultado. A fita do segundo personagem repetido era pequena, e a reação à cratera começava durante a queda. | Fita coral maior e contornada, recuo com retorno progressivo e reação de afundamento mais próxima do contato com o terreno. |
| Mira e rastro | A guia de ângulo existia e a camada de prévia ainda desenhava pontos durante a carga no Normal. As oito armas já tinham projéteis e rastros contínuos próprios. | Guia fina mantém a leitura do ângulo. A previsão balística é curta e discreta no Fácil e no Treino, usando vento e força do disparo. Os rastros compactos ganharam contraste e o último impacto ficou mais discreto. |
| Impacto e cenário | Os impactos já tinham fumaça, detritos por material e tremida breve para dano alto ou POW. A borda exposta das crateras ainda destacava os degraus das amostras. As nuvens e os elementos de cada mapa já tinham uma camada própria. | Clarão com contorno, fumaça mais curta no celular e efeitos próprios das armas preservados. Arredondamento interno das bordas das crateras com a máscara de colisão original. |
| HUD | Ângulo circular, controles de toque, marca do último tiro e alerta do relógio já existiam. A régua e os estados podiam perder contraste sobre o mapa. | Mostrador maior, régua discreta, contraste dos estados, minimapa com formas distintas para os dois jogadores e margem de segurança para os controles. |

## Verificações

- Chromium local em 1366 × 768 e nas emulações de toque 800 × 360, 844 × 390 e 915 × 412. Alvos principais de 44 px, rotação da arma a 60°, carga com prévia no Fácil, disparo e câmera inteira em voo.
- Os registros do Canvas emulado confirmaram que carregar atualiza a mira sem redesenhar o mapa. O ensaio sintético das oito armas contou 8,5% menos chamadas de preenchimento e contorno nos impactos compactos amostrados. A contagem de chamadas dos rastros ficou estável.
- Partidas completas no Fácil e no Normal pelo Chromium de desktop, com teclado, revanche e saída. A conferência em movimento reduzido cobriu a camada ambiente desativada e a prévia restrita ao Fácil.
- Os 453 testes Node passaram. Validação visual e de interação feita no frontend local.
- Verificação de desempenho e som em aparelho físico, partidas completas no celular e sala online com outra pessoa continuam pendentes.

## Arquivos

`arco/characters.mjs`, `arco/arsenal.mjs`, `arco/impact.mjs`, `arco/terrain.mjs`, `arco/scene.mjs`, `arco/ui.mjs`, `arco/index.html` e `arco/style.css`.
