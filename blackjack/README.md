# Blackjack (21)

Variante do Prisma solicitada pelo usuário: cada pessoa e a banca começam com uma carta. Ás vale sempre 1, cartas 2–10 valem seu número e J/Q/K valem 10. Todo 21 tem a mesma classificação; não há blackjack natural nem bônus por duas cartas.

- Solo/local: cada mão enfrenta a banca, que compra até 17 ou mais. Online: duelo direto, sem banca e com mão adversária privada até o fim.
- Retomadas preservam cartas e turno; não redistribuir partidas antigas. Resultado já concluído permanece salvo e revanche usa a nova distribuição.
- A banca aparece carta a carta com intervalo de 900 ms e total atualizado. O total final permanece por 1,6 s antes do resultado, inclusive com movimento reduzido; saída cancela a sequência.
- Motor compartilhado em game.mjs, adaptador online em cloud-game.mjs e UI em ui.mjs.
- Alterar o motor exige regenerar/publicar somente funções blackjack e turma; não requer migração SQL.
