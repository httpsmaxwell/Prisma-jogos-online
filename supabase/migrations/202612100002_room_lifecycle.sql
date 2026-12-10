-- Salas vazias deixam de ocupar a cota sem alterar o contrato dos onze serviços.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create or replace function public.prisma_room_deadline(
  p_state jsonb, p_seen jsonb, p_now timestamptz
) returns timestamptz language sql immutable set search_path = '' as $$
  select case when p_state->>'phase' = 'closed' or count(*) = 0 then p_now - interval '1 second' else coalesce(
    pg_catalog.to_timestamp((least(
      extract(epoch from p_now) * 1000,
      max((p_seen->>(player->>'id'))::numeric)
    ) / 1000)::double precision) + interval '90 seconds', p_now)
  end
  from pg_catalog.jsonb_array_elements(
    case when pg_catalog.jsonb_typeof(p_state->'players') = 'array'
      then p_state->'players' else '[]'::jsonb end
  ) player
  where coalesce(player->>'left','false') <> 'true'
    and pg_catalog.jsonb_typeof(p_seen->(player->>'id')) = 'number';
$$;

create or replace function public.prisma_expire_room()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.expires_at := public.prisma_room_deadline(new.state,new.last_seen,pg_catalog.statement_timestamp());
  return new;
end $$;

create or replace function public.prisma_expire_room_view()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select expires_at into new.expires_at from public.prisma_rooms where code=new.room_code;
  return new;
end $$;

revoke all on function public.prisma_room_deadline(jsonb,jsonb,timestamptz),
  public.prisma_expire_room(), public.prisma_expire_room_view() from public,anon,authenticated;
grant execute on function public.prisma_room_deadline(jsonb,jsonb,timestamptz) to service_role;

drop trigger if exists prisma_room_lifecycle on public.prisma_rooms;
create trigger prisma_room_lifecycle before insert or update on public.prisma_rooms
  for each row execute function public.prisma_expire_room();
drop trigger if exists prisma_room_view_lifecycle on public.prisma_room_views;
create trigger prisma_room_view_lifecycle before insert or update on public.prisma_room_views
  for each row execute function public.prisma_expire_room_view();

alter table public.prisma_rooms alter column expires_at set default now() + interval '90 seconds';
alter table public.prisma_room_views alter column expires_at set default now() + interval '90 seconds';

-- Recalcula inclusive as antigas salas de teste; nenhuma sala ativa é apagada.
update public.prisma_rooms set expires_at=expires_at;
update public.prisma_room_views v set expires_at=r.expires_at
  from public.prisma_rooms r where r.code=v.room_code;

-- O RPC existente já ignora expiradas na cota de5 e as remove na próxima criação,
-- com cascade das visões/recibos. A saída ainda pode receber seu recibo normalmente.
commit;
