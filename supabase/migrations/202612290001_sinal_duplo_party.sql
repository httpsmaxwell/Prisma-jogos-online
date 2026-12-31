-- Autoriza Sinal Duplo na troca atômica da Turma, preservando as validações e permissões.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
create or replace function public.prisma_commit_party(
  p_code text,p_expected bigint,p_actor uuid,p_state jsonb,p_seen jsonb,
  p_views jsonb,p_request uuid default null,p_child jsonb default null
) returns text language plpgsql security definer set search_path='' as $$
declare
  room public.prisma_rooms%rowtype; result text; old_child text; child_code text;
  child_game text; item jsonb; owner_id uuid;
begin
  if p_code !~ '^turma-[a-z0-9]{7}$' or p_state->>'game'<>'turma' then raise exception 'Sala da turma inválida.'; end if;
  if p_expected=-1 then
    if p_child is not null then raise exception 'Crie a turma antes da partida.'; end if;
    return public.prisma_commit_room(p_code,p_expected,'turma',p_actor,p_state,p_seen,p_views,p_request);
  end if;
  select * into room from public.prisma_rooms where code=p_code and game='turma' and expires_at>statement_timestamp() for update;
  if not found then return 'missing'; end if;
  if p_request is not null and exists(select 1 from public.prisma_room_requests where room_code=p_code and request_id=p_request and user_id=p_actor) then return 'duplicate'; end if;
  if room.version<>p_expected then return 'conflict'; end if;
  old_child:=room.state#>>'{current,code}';owner_id:=room.created_by;
  if p_child is not null then
    child_code:=p_child->>'code';child_game:=p_child->>'game';
    if child_game not in ('uno','stop','forca','traco','damas','xadrez','entre-pontos','connect-four','jogo-da-velha','blackjack','batalha-naval','jogo-da-memoria','the-mind','ludo','sinuca','sinal-duplo')
      or child_code !~ '^[a-z]+-[a-z0-9]{7}$' or p_state#>>'{current,code}' is distinct from child_code
      or p_state#>>'{current,game}' is distinct from child_game then raise exception 'Partida da turma inválida.'; end if;
    if exists(select 1 from public.prisma_rooms where code=child_code) then return 'conflict'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text,0));
    if (select count(*) from public.prisma_rooms where created_by=owner_id and expires_at>statement_timestamp() and code is distinct from old_child)>=5 then raise exception 'Limite de salas ativas atingido.'; end if;
  end if;
  -- Não apagar partidas em progresso em uma simples confirmação de presença.
  if old_child is not null and old_child is distinct from p_state#>>'{current,code}' then
    update public.prisma_rooms set last_seen='{}'::jsonb,expires_at=statement_timestamp()-interval '1 second' where code=old_child;
  end if;
  result:=public.prisma_commit_room(p_code,p_expected,'turma',p_actor,p_state,p_seen,p_views,p_request);
  if result<>'applied' then raise exception 'Conflito ao gravar a turma.'; end if;
  if p_child is not null then
    insert into public.prisma_rooms(code,game,created_by,state,last_seen)
      values(child_code,child_game,owner_id,p_child->'state',p_child->'seen');
    insert into public.prisma_party_children(child_code,parent_code,participants)
      values(child_code,p_code,array(select value::uuid from pg_catalog.jsonb_array_elements_text(p_state#>'{current,participants}')));
    for item in select value from pg_catalog.jsonb_array_elements(p_child->'views') loop
      insert into public.prisma_room_views(room_code,user_id,version,view)
        values(child_code,(item->>'user_id')::uuid,1,item->'view');
    end loop;
  end if;
  return 'applied';
end $$;
revoke all on function public.prisma_commit_party(text,bigint,uuid,jsonb,jsonb,jsonb,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.prisma_commit_party(text,bigint,uuid,jsonb,jsonb,jsonb,uuid,jsonb) to service_role;
commit;
