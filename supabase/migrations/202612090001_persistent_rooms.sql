-- Prisma: salas persistentes. Execute uma vez no SQL Editor do projeto.
-- Estado completo e recibos são acessíveis exclusivamente pelo servidor.
begin;
create table if not exists public.prisma_rooms (
  code text primary key check (code ~ '^[a-z]+-[a-z0-9]{7}$'),
  game text not null,
  created_by uuid not null,
  version bigint not null default 1,
  state jsonb not null,
  last_seen jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index if not exists prisma_rooms_expiry on public.prisma_rooms(expires_at);
create index if not exists prisma_rooms_owner on public.prisma_rooms(created_by,expires_at);
create table if not exists public.prisma_room_views (
  room_code text not null references public.prisma_rooms(code) on delete cascade,
  user_id uuid not null,
  version bigint not null,
  view jsonb not null,
  expires_at timestamptz not null default now()+interval '24 hours',
  primary key(room_code,user_id)
);
create table if not exists public.prisma_room_requests (
  room_code text not null references public.prisma_rooms(code) on delete cascade,
  request_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key(room_code,request_id)
);
alter table public.prisma_rooms enable row level security;
alter table public.prisma_room_views enable row level security;
alter table public.prisma_room_requests enable row level security;
revoke all on public.prisma_rooms, public.prisma_room_requests, public.prisma_room_views from anon, authenticated;
grant usage on schema public to authenticated, service_role;
grant select on public.prisma_room_views to authenticated;
grant all on public.prisma_rooms, public.prisma_room_views, public.prisma_room_requests to service_role;
drop policy if exists prisma_read_own_view on public.prisma_room_views;
create policy prisma_read_own_view on public.prisma_room_views for select to authenticated using (user_id = (select auth.uid()) and expires_at>now());

-- Grava estado, visões privadas e recibo da jogada na mesma transação.
-- Versão esperada evita perder jogadas simultâneas; recibo evita compra duplicada.
create or replace function public.prisma_commit_room(
  p_code text,p_expected bigint,p_game text,p_actor uuid,p_state jsonb,
  p_seen jsonb,p_views jsonb,p_request uuid default null
) returns text language plpgsql security definer set search_path = '' as $$
declare
  current_version bigint;
  next_version bigint;
  item jsonb;
begin
  if p_expected = -1 then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_actor::text,0));
    delete from public.prisma_rooms where expires_at < now();
    if (select count(*) from public.prisma_rooms where created_by=p_actor and expires_at>now()) >= 5 then
      raise exception 'Limite de salas ativas atingido.';
    end if;
    insert into public.prisma_rooms(code,game,created_by,state,last_seen)
      values(p_code,p_game,p_actor,p_state,p_seen) on conflict do nothing;
    if not found then return 'conflict'; end if;
    next_version := 1;
  else
    select version into current_version from public.prisma_rooms where code=p_code and expires_at>now() for update;
    if not found then return 'missing'; end if;
    if p_request is not null and exists(select 1 from public.prisma_room_requests where room_code=p_code and request_id=p_request and user_id=p_actor) then
      return 'duplicate';
    end if;
    if current_version <> p_expected then return 'conflict'; end if;
    next_version := current_version + 1;
    update public.prisma_rooms set state=p_state,last_seen=p_seen,version=next_version,updated_at=now(),expires_at=now()+interval '24 hours' where code=p_code;
  end if;
  if p_request is not null then
    if (select count(*) from public.prisma_room_requests where user_id=p_actor and room_code=p_code and created_at>now()-interval '1 minute') >= 90 then
      raise exception 'Muitas ações. Aguarde um momento.';
    end if;
    insert into public.prisma_room_requests(room_code,request_id,user_id) values(p_code,p_request,p_actor);
  end if;
  for item in select value from pg_catalog.jsonb_array_elements(p_views) loop
    insert into public.prisma_room_views(room_code,user_id,version,view)
      values(p_code,(item->>'user_id')::uuid,next_version,item->'view')
      on conflict(room_code,user_id) do update set version=excluded.version,view=excluded.view,expires_at=now()+interval '24 hours';
  end loop;
  return 'applied';
end $$;
revoke all on function public.prisma_commit_room(text,bigint,text,uuid,jsonb,jsonb,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.prisma_commit_room(text,bigint,text,uuid,jsonb,jsonb,jsonb,uuid) to service_role;
-- Somente as visões individuais são publicadas no Realtime, protegidas por RLS.
do $$ begin
  if exists(select 1 from pg_catalog.pg_publication where pubname='supabase_realtime') and not exists(
    select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='prisma_room_views'
  ) then alter publication supabase_realtime add table public.prisma_room_views; end if;
end $$;
commit;
