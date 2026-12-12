# Traço (Gartic) · Prisma

Jogo online de desenhar e adivinhar para 2 a 8 pessoas. O anfitrião cria uma sala persistente, compartilha o convite e inicia quando houver pelo menos duas pessoas conectadas. Segue os temas e componentes de pré-partida do Prisma.

## Partida

- O líder escolhe 1 a 5 rodadas completas, 45 a 180 segundos por desenho e dificuldade Fácil, Médio ou Difícil. Padrão: 3 rodadas, 90 segundos e Médio.
- Cada rodada completa sorteia uma nova ordem: cada participante presente no início desenha uma vez, sem repetição dentro da rodada. A ordem sorteada fica salva e não muda ao reconectar. Pessoas ausentes são puladas. O artista escolhe uma entre três palavras; somente ele recebe as opções. Após 20 segundos sem escolha, a primeira opção é usada automaticamente.
- O catálogo tem 165 palavras concretas e desenháveis. Palavras usadas são evitadas enquanto houver opções suficientes.
- Palpites têm até 120 caracteres. Acentos, espaços, hífens, pontuação e maiúsculas não diferenciam um acerto. O artista não adivinha e quem já acertou não pontua novamente.
- Acertar rende de 100 a 40 pontos, proporcionalmente ao tempo restante. Cada acerto da turma dá mais 30 pontos ao artista. A mensagem de acerto não revela o palpite. Frases extras contendo a resposta são recusadas para não entregar a palavra no chat.
- O turno termina quando todos os adivinhadores conectados acertam, acaba o tempo ou o artista sai explicitamente. O líder avança para o próximo artista sorteado. Os pontos são acumulados durante toda a partida: vence a maior pontuação final, com empate quando necessário. Uma revanche volta ao lobby e zera os pontos.

## Quadro e limites

Somente o artista atual altera o quadro durante o desenho. Cada segmento tem identificador de traço, cor hexadecimal, espessura 2, 5, 10 ou 18 e até 100 pontos normalizados entre 0 e 1. Um comando aceita até 20 segmentos e 600 pontos. O quadro aceita até 2.000 segmentos e 20.000 pontos por turno. Desfazer remove todos os segmentos do último traço; Limpar esvazia o quadro.

O servidor valida o lote inteiro antes de aplicá-lo. O chat guarda as 60 mensagens mais recentes. A interface agrupa traços para respeitar o limite compartilhado de ações das salas; o motor não recebe coordenadas em pixels nem imagens arbitrárias.

## Desenho ao vivo

O lápis envia prévias pelo WebSocket privado do Supabase enquanto se move, em intervalos mínimos de80ms. Essas prévias não aguardam o lote de persistência de1,2s e não contêm palavras, palpites ou pontos. O atraso final depende da rede e da disponibilidade do Realtime; quando o canal rápido falha, os traços confirmados continuam chegando pela sincronização persistente.

Cada rodada/artista usa um tópico próprio, autorizado por RLS: participantes recebem e somente o artista daquela rodada envia. Trocar de rodada recria o canal, pois a autorização do Realtime é calculada ao entrar. A interface valida rodada, sequência, revisão do quadro e limites antes de renderizar; Limpar e Desfazer invalidam prévias antigas. O estado salvo continua sendo a fonte definitiva para quem reconecta.

A primeira publicação desta melhoria exige `npm run deploy:traco-live` para aplicar `202612110001_traco_live_drawing.sql`, depois `npm run deploy:traco` e o envio do site ao Git. Migração isolada e reaplicável; não muda as políticas das salas nem os outros jogos.

## Motor e persistência

`createTrace({leader, config, now, random})` cria o lobby. `restoreTrace(checkpoint)` recupera o estado privado sem perder palavra, desenho, pontos ou prazos. Métodos: `dispatch(actorId, command, now)`, `tick(now)`, `view(actorId, now)`, `checkpoint()` e `migrateLeader(id)`.

Fases: `lobby`, `choosing`, `drawing`, `result` e `finished`. Comandos de turno exigem `matchId` e `roundId`; somente o líder configura, inicia, avança ou pede revanche. Ausência temporária preserva desenho e relógio absoluto; saída explícita do artista encerra o turno. Quem saiu definitivamente não volta durante a mesma partida.

O checkpoint completo fica privado no Supabase. Visões individuais escondem opções e palavra dos adivinhadores até o resultado. Acertar não libera a palavra na visão antes do fim do turno. O desenho é público para os participantes autorizados da sala.

## Conferência

`node --test traco/game.test.mjs` cobre catálogo, limites de sala, permissões, sigilo, traços e lotes, pontos, mensagens, relógio absoluto, rodízio, recuperação e revanche. Não substitui conferência visual em celular nem uma partida online em aparelhos separados.
