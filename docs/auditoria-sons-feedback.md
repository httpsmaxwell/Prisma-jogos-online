# Sons e feedback das ações

Revisão de 12/12/2026 nos 12 jogos, preservando o minimalismo e as regras. Skill `gemini-frontend-design` aplicada e trabalho dividido entre agentes para os clássicos, cartas e conferência do feedback textual.

## Antes e depois

| Jogos / arquivos | Antes | Ajuste |
| --- | --- | --- |
| Damas e Xadrez — `tabuleiro/ui.mjs` | Oscilador ligado diretamente à saída, sem redução de ganho | Envelope suave com pico de ação .05 |
| Velha — `jogo-da-velha/ui.mjs` | Pico .13 nas notas | Ação .05 e resultado .08 |
| Entre Pontos, Connect Four, Batalha Naval e Memória — respectivos `index.html` | Ganhos e início das notas diferentes entre motores | Ataque suave, ação .05, resultado .08 e bloqueio de novas notas com som desligado ou aba oculta |
| Blackjack — `blackjack/fx.mjs` | Notas .12, ruído de cartas .22; vozes agendadas continuavam após silenciar | Ganhos comuns; silenciar ou ocultar cancela vozes ativas e agendadas |
| Uno — `uno/ui.mjs` | Pico .055 e vibração de turno fora da checagem de som | Ação .05; cancelamento de áudio ativo; vibração respeita mute e visibilidade |
| Stop, Forca e Traço | Sem motor de áudio; retorno por texto e estado dos controles | Mantida a ausência de bipes novos; conferidos envio, seleção, acerto, erro e resultado |

`prisma-feedback.js` compartilha `audio.actionPeak: .05`, `resultPeak: .08` e `maxPeak: .10`. O limite é por voz, não uma medição de volume percebido nem um limitador do som somado. Timbres, frequências, duração das notas e intervalos dos motores foram preservados. Nos clássicos, notas já programadas podem terminar brevemente depois de silenciar; o bloqueio impede novas notas e vibrações.

Memória também deixa de inicializar o contexto de áudio quando está silenciada. Preferências continuam no controle compartilhado existente. Não há novos sons de menu nem alteração do som e dos tempos aprovados da roleta.

## Feedback visual e textual

- Stop mantém confirmação de salvamento, votos selecionados e pontuação em texto.
- Forca mantém acerto/erro nas letras, palavra e resultado legíveis sem depender de som.
- Traço mantém sincronização do desenho, mensagens de acerto e placar; o envio de palpite recebe retorno intermediário antes da resposta do servidor.
- Turma mantém estados e ações explícitas, sem motor de áudio novo.
- Movimento reduzido e tempos de apresentação existentes foram preservados. No Blackjack, permanecem os intervalos de 900 ms por carta do robô e 1600 ms para leitura do total final.

## Validação e limites

Testes de áudio em `tabuleiro/audio-classics.test.mjs`, `blackjack/audio.test.mjs` e `uno/audio.test.mjs` usam Web Audio e visibilidade simulados para conferir ganhos, mute, vibração, notas e cancelamento. `traco/ui.test.mjs` cobre envio, deduplicação, retorno e erro de palpites; o fixture de `stop/connection-ui.test.mjs` foi atualizado para carregar o feedback real do Traço. A suíte completa e a verificação de sintaxe são registradas no estado atual da memória.

Não houve escuta real nem aprovação visual nesta revisão: o navegador de automação não iniciou (erro de ambiente Windows 32). Validar em celular e computador: volume percebido entre timbres, primeira interação que libera áudio, alternância de mute/aba e leitura do retorno de palpite com rede lenta. Testes simulados não comprovam latência de dois aparelhos reais.

Mudanças de cliente apenas; nenhuma alteração de SQL, motor de regras ou publicação no Supabase. Sem commit/push nesta etapa.
