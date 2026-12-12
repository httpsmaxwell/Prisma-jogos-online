-- Prévia do desenho por WebSocket privado. O desenho confirmado continua nas salas.
-- A autorização Realtime é calculada ao entrar: cada rodada/artista tem tópico próprio.
begin;
create or replace function public.prisma_traco_live_allowed(p_topic text,p_write boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
    and p_topic ~ '^traco-live:traco-[a-z0-9]{7}:[a-f0-9-]{36}:[a-f0-9-]{36}$'
    and exists (
      select 1 from public.prisma_rooms r
      where r.code=pg_catalog.split_part(p_topic,':',2) and r.game='traco'
        and r.expires_at>now() and r.state->>'phase'='drawing'
        and r.state->>'roundId'=pg_catalog.split_part(p_topic,':',3)
        and r.state->>'artistId'=pg_catalog.split_part(p_topic,':',4)
        and exists (
          select 1 from pg_catalog.jsonb_array_elements(r.state->'players') p
          where p->>'id'=(select auth.uid())::text and coalesce(p->'left','false'::jsonb)<>'true'::jsonb
        )
        and (not p_write or r.state->>'artistId'=(select auth.uid())::text)
    );
$$;
revoke all on function public.prisma_traco_live_allowed(text,boolean) from public,anon;
grant execute on function public.prisma_traco_live_allowed(text,boolean) to authenticated;
-- realtime.messages já tem RLS habilitado pelo Supabase; não alterar essa tabela.
drop policy if exists prisma_traco_live_receive on realtime.messages;
create policy prisma_traco_live_receive on realtime.messages for select to authenticated
  using (extension='broadcast' and public.prisma_traco_live_allowed((select realtime.topic()),false));
drop policy if exists prisma_traco_live_send on realtime.messages;
create policy prisma_traco_live_send on realtime.messages for insert to authenticated
  with check (extension='broadcast' and public.prisma_traco_live_allowed((select realtime.topic()),true));
commit;
