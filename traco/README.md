# Traço (Gartic) · Prisma

Jogo online de desenhar e adivinhar para 3 a 8 pessoas. O anfitrião cria uma sala persistente, compartilha o convite e inicia quando houver pelo menos três pessoas conectadas. Segue os temas e componentes de pré-partida do Prisma.

## Partida

- O líder escolhe 1 a 5 rodadas completas, 45 a 180 segundos por desenho e dificuldade Fácil, Médio ou Difícil. Padrão: 3 rodadas, 90 segundos e Médio.
- Cada rodada completa dá uma vez de desenhar a cada participante presente no início. O artista escolhe uma entre três palavras; somente ele recebe as opções. Após 20 segundos sem escolha, a primeira opção é usada automaticamente.
- O catálogo tem 165 palavras concretas e desenháveis. Palavras usadas são evitadas enquanto houver opções suficientes.
- Palpites têm até 120 caracteres. Acentos, espaços, hífens, pontuação e maiúsculas não diferenciam um acerto. O artista não adivinha e quem já acertou não pontua novamente.
- Acertar rende de 100 a 40 pontos, proporcionalmente ao tempo restante. Cada acerto da turma dá mais 30 pontos ao artista. A mensagem de acerto não revela o palpite. Frases extras contendo a resposta são recusadas para não entregar a palavra no chat.
- O turno termina quando todos os adivinhadores conectados acertam, acaba o tempo ou o artista sai explicitamente. O líder avança para o próximo artista. O ranking aceita empates; uma revanche volta ao lobby e zera os pontos.

## Quadro e limites

Somente o artista atual altera o quadro durante o desenho. Cada segmento tem identificador de traço, cor hexadecimal, espessura 2, 5, 10 ou 18 e até 100 pontos normalizados entre 0 e 1. Um comando aceita até 20 segmentos e 600 pontos. O quadro aceita até 2.000 segmentos e 20.000 pontos por turno. Desfazer remove todos os segmentos do último traço; Limpar esvazia o quadro.

O servidor valida o lote inteiro antes de aplicá-lo. O chat guarda as 60 mensagens mais recentes. A interface agrupa traços para respeitar o limite compartilhado de ações das salas; o motor não recebe coordenadas em pixels nem imagens arbitrárias.

## Motor e persistência

`createTrace({leader, config, now, random})` cria o lobby. `restoreTrace(checkpoint)` recupera o estado privado sem perder palavra, desenho, pontos ou prazos. Métodos: `dispatch(actorId, command, now)`, `tick(now)`, `view(actorId, now)`, `checkpoint()` e `migrateLeader(id)`.

Fases: `lobby`, `choosing`, `drawing`, `result` e `finished`. Comandos de turno exigem `matchId` e `roundId`; somente o líder configura, inicia, avança ou pede revanche. Ausência temporária preserva desenho e relógio absoluto; saída explícita do artista encerra o turno. Quem saiu definitivamente não volta durante a mesma partida.

O checkpoint completo fica privado no Supabase. Visões individuais escondem opções e palavra dos adivinhadores até o resultado. Acertar não libera a palavra na visão antes do fim do turno. O desenho é público para os participantes autorizados da sala.

## Conferência

`node --test traco/game.test.mjs` cobre catálogo, limites de sala, permissões, sigilo, traços e lotes, pontos, mensagens, relógio absoluto, rodízio, recuperação e revanche. Não substitui conferência visual em celular nem uma partida online em aparelhos separados.
