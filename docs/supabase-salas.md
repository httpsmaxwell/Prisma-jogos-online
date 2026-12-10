# Ciclo de vida das salas

Migração aplicada no Supabase em 2026-12-10.

## Regra

- Ao sair explicitamente, o jogador deixa de renovar a sala. Se não restar ninguém, ela expira imediatamente e libera a cota.
- Ao fechar o navegador ou perder a conexão, a sala expira depois de **90 segundos sem contato de nenhum participante**. Trocar de aplicativo por pouco tempo continua permitindo voltar pelo convite; depois desse prazo, se todos estiverem ausentes, será necessário criar outra sala.
- Se outra pessoa continuar conectada, suas sincronizações mantêm a sala aberta, inclusive durante a pausa por desconexão dos duelos. O prazo não é contado a partir da ausência do criador.
- O limite continua sendo **cinco salas ativas por criador**. Salas vazias, encerradas ou expiradas não contam. Uma sala que ainda tem pessoas jogando continua contando, mesmo que seu criador saia.

## Implementação

`supabase/migrations/202612100002_room_lifecycle.sql` adiciona a função de cálculo do prazo e gatilhos nas salas/visões. A validade é calculada pelos participantes não removidos e seus registros `last_seen`; não depende de um processo no navegador do líder.

Os gatilhos substituem a validade inicial de 24h, inclusive quando o RPC antigo propõe esse prazo. Na migração seguinte, as políticas RLS passam a consultar a validade da sala pai para permitir presença sem reescrever as visões. Um convite expirado não recupera um estado antigo pela consulta direta. Veja [operação das conexões](supabase-conexao.md).

A cota é liberada pela expiração. A remoção física da sala e de suas visões/recibos ocorre na próxima criação de sala, pelo `DELETE` com cascade que já existe no RPC. Não foi adicionado um agendador; não afirmar exclusão física no segundo exato do prazo. Isso não impede a liberação da cota ou a recusa do convite expirado.

Na aplicação, os prazos das salas antigas também são recalculados. Salas abandonadas de teste deixam de bloquear novas criações; as ocupadas e com contato recente são preservadas.

## Publicação

Para reaplicar esta migração de forma isolada, executar `npm run deploy:salas`. O comando aplica somente esta migração via `supabase db query --file`, no projeto explícito, sem `db push` nem reaplicar a migração inicial. Não exige republicar as onze Edge Functions.

## Validação

SQL executado no PostgreSQL real dentro de transação com `ROLLBACK`, sem manter alteração nem dados de verificação: prazo de 90s, sala vazia, abandono, permanência de outro participante, prazo de visões, sete ciclos de criar/sair e bloqueio da sexta sala realmente ativa aprovados. Após aplicação, sete ciclos consecutivos de criar/sair com a mesma identidade passaram pelas APIs publicadas (Stop, Forca, Uno e Damas), com visões expiradas por RLS e prazo de90s. Prazo comparado ao horário HTTP do servidor, pois o relógio local apresentou alguns segundos de diferença. Não houve teste no navegador ou alteração de arquivo de teste.
