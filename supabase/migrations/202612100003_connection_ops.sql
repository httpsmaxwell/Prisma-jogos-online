begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Confirma presença sem reconstruir o motor nem republicar as visões privadas.
create or replace function public.prisma_heartbeat_room(p_code text,p_actor uuid,p_game text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  room public.prisma_rooms%rowtype; player jsonb; self_player jsonb;
  clock_ms numeric := extract(epoch from statement_timestamp())*1000;
  previous_ms numeric; pause_active boolean; deadline numeric;
begin
  select * into room from public.prisma_rooms where code=p_code for update;
  if not found then return 'not-found'; end if;
  if room.expires_at<=statement_timestamp() then return 'expired'; end if;
  if room.game<>p_game then return 'forbidden'; end if;
  select value into self_player from jsonb_array_elements(room.state->'players') where value->>'id'=p_actor::text;
  if self_player is null or self_player->>'left'='true' then return 'forbidden'; end if;
  if self_player->>'online' is distinct from 'true' then return 'refresh'; end if;
  pause_active := coalesce((room.state#>>'{duelPause,active}')::boolean,false);
  if (room.state#>'{duelPause,away}') ? p_actor::text or (room.state#>'{duelPause,missingIds}') ? p_actor::text then return 'refresh'; end if;
  for player in select value from jsonb_array_elements(room.state->'players') loop
    if player->>'left'='true' then continue; end if;
    if player->>'id'=room.state->>'leaderId' and player->>'online' is distinct from 'true' then return 'refresh'; end if;
    if player->>'id'=p_actor::text then continue; end if;
    previous_ms := (room.last_seen->>(player->>'id'))::numeric;
    if player->>'online'='true' and previous_ms is not null and clock_ms-previous_ms>45000 then return 'refresh'; end if;
    if room.game in ('damas','xadrez','entre-pontos','connect-four','jogo-da-velha','batalha-naval','jogo-da-memoria','blackjack')
      and not pause_active and room.state->>'phase' not in ('lobby','result','finished','closed')
      and previous_ms is not null and clock_ms-previous_ms>=30000 then return 'refresh'; end if;
  end loop;
  if not pause_active then
    -- Os relógios continuam sendo processados pelo motor, no mesmo prazo.
    deadline := case when room.game='stop' and room.state->>'phase'='writing' then (room.state->>'deadline')::numeric
      else greatest(coalesce((room.state#>>'{data,deadline}')::numeric,0),coalesce((room.state#>>'{data,unlockAt}')::numeric,0)) end;
    if deadline>0 and deadline<=clock_ms then return 'refresh'; end if;
  end if;
  update public.prisma_rooms set last_seen=jsonb_set(last_seen,array[p_actor::text],to_jsonb(clock_ms)),version=version+1
    where code=p_code;
  return 'touched';
end $$;
revoke all on function public.prisma_heartbeat_room(text,uuid,text) from public,anon,authenticated;
grant execute on function public.prisma_heartbeat_room(text,uuid,text) to service_role;

-- A validade depende do pai: heartbeat não precisa atualizar cada linha/emitir
-- eventos Realtime apenas para renovar expires_at. RLS continua por usuário.
create or replace function public.prisma_live_own_room(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.prisma_rooms r
    join public.prisma_room_views v on v.room_code=r.code
    where r.code=p_code and r.expires_at>statement_timestamp() and v.user_id=(select auth.uid()));
$$;
revoke all on function public.prisma_live_own_room(text) from public,anon;
grant execute on function public.prisma_live_own_room(text) to authenticated;
drop policy if exists prisma_read_own_view on public.prisma_room_views;
create policy prisma_read_own_view on public.prisma_room_views for select to authenticated
  using(user_id=(select auth.uid()) and public.prisma_live_own_room(room_code));

-- Diagnóstico privado: sem payload, texto livre, IP, token ou nome de jogador.
create table if not exists public.prisma_connection_events (
  id uuid primary key,
  user_id uuid not null,
  created_at timestamptz not null default statement_timestamp(),
  game text not null,
  kind text not null,
  action text not null,
  reason text not null,
  status integer not null check(status between 0 and 599),
  duration_ms integer not null check(duration_ms between 0 and 120000),
  room_hash text check(room_hash is null or room_hash ~ '^[a-f0-9]{64}$'),
  device text not null check(device in ('celular','computador','desconhecido')),
  build text not null
);
create index if not exists prisma_connection_events_time on public.prisma_connection_events(created_at);
create index if not exists prisma_connection_events_user on public.prisma_connection_events(user_id,created_at);
alter table public.prisma_connection_events enable row level security;
revoke all on public.prisma_connection_events from public,anon,authenticated;
grant all on public.prisma_connection_events to service_role;

create or replace function public.prisma_record_connection_event(p_id uuid,p_event jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or octet_length(p_event::text)>1500 then return false; end if;
  if not pg_try_advisory_xact_lock(hashtextextended(actor::text,8143)) then return false; end if;
  if exists(select 1 from public.prisma_connection_events where id=p_id and user_id=actor) then return true; end if;
  if (select count(*) from public.prisma_connection_events where user_id=actor and created_at>statement_timestamp()-interval '1 minute')>=12 then return false; end if;
  if p_event->>'game' not in ('portal','uno','stop','forca','damas','xadrez','entre-pontos','connect-four','jogo-da-velha','batalha-naval','jogo-da-memoria','blackjack')
    or p_event->>'kind' not in ('entrada_ok','falha','recuperacao','auth_limite','auth_falha','realtime_falha')
    or p_event->>'action' not in ('auth','create','join','sync','command','away','leave','realtime')
    or p_event->>'reason' not in ('ok','rede','tempo','limite_ip','identidade','servico','sala','acao','conflito','desconhecido')
    or p_event->>'device' not in ('celular','computador','desconhecido')
    or p_event->>'build' is distinct from 'conexao-20261210-1' then return false; end if;
  insert into public.prisma_connection_events(id,user_id,game,kind,action,reason,status,duration_ms,room_hash,device,build)
    values(p_id,actor,p_event->>'game',p_event->>'kind',p_event->>'action',p_event->>'reason',
      (p_event->>'status')::integer,(p_event->>'duration_ms')::integer,nullif(p_event->>'room_hash',''),p_event->>'device',p_event->>'build')
    on conflict(id) do nothing;
  delete from public.prisma_connection_events where created_at<statement_timestamp()-interval '7 days';
  return true;
end $$;
revoke all on function public.prisma_record_connection_event(uuid,jsonb) from public,anon;
grant execute on function public.prisma_record_connection_event(uuid,jsonb) to authenticated;
commit;
