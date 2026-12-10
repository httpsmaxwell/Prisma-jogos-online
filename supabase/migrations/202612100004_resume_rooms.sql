begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- A home confirma somente metadados da própria participação, sem renovar salas
-- nem devolver mãos, palavras, respostas, nomes ou estado completo.
create or replace function public.prisma_resumable_rooms(p_codes text[])
returns table(room_code text,game text,phase text,expires_at timestamptz,server_now timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.code,r.game,r.state->>'phase',r.expires_at,statement_timestamp()
  from public.prisma_rooms r
  join public.prisma_room_views v on v.room_code=r.code and v.user_id=(select auth.uid())
  where auth.uid() is not null
    and cardinality(p_codes) between 1 and 64
    and r.code=any(p_codes)
    and r.expires_at>statement_timestamp()
    and r.state->>'phase'<>'closed'
    and coalesce(v.view->>'removed','false')<>'true'
    and jsonb_typeof(r.last_seen->(auth.uid()::text))='number'
    and exists(select 1 from jsonb_array_elements(r.state->'players') p
      where p->>'id'=auth.uid()::text and coalesce(p->>'left','false')<>'true');
$$;
revoke all on function public.prisma_resumable_rooms(text[]) from public,anon;
grant execute on function public.prisma_resumable_rooms(text[]) to authenticated;
commit;
