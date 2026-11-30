-- 0039: 맡아주기 보호 강화.
--
-- 1) 옛 앱이 맡기는 쪽에 끼지 못하게 sitting_request / sitting_respond 에 앱 버전 검사(_require_client)를 건다.
--    (0022 의 규칙과 같다: app_config.min_client_version 이 '0.0.0' 이면 검사하지 않고, 올리면 낮은 버전·버전 없음은 'client_outdated'.)
-- 2) 맡기는 중(active)인 주인의 펫을 서버가 지킨다. 지금까지는 여행 중 동작 차단이 새 앱 화면에만 있어서,
--    맡긴 뒤 옛 앱을 쓰는 다른 PC 로 로그인하면 그 펫을 팔거나 바꿀 수 있었다.
--      - create_listing: 키우는 펫(equipped_pet_id)은 맡기는 중에 판매 등록할 수 없다 → 'pet_away'
--      - equip_pet:      맡기는 중에는 키우는 펫을 바꿀 수 없다 → 'pet_away'
--      - evolve_pet:     키우는 펫은 맡기는 중에 진화시킬 수 없다 → 'pet_away'
--    맡김이 끝나거나(데려오기·그만두기) 요청 단계(requested)일 때는 막지 않는다.
--    서버는 맡긴 펫의 id 를 따로 저장하지 않고, "맡기는 중인 주인의 키우는 펫"을 맡긴 펫으로 본다(앱이 맡길 때 키우는 펫을 넘기므로).

drop function public.sitting_request(uuid, text, jsonb);
drop function public.sitting_respond(uuid, boolean, jsonb);

create function public.sitting_request(p_friendship uuid, p_as text, p_state jsonb default null, p_client_version text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  f       public.friendships;
  v_other uuid;
  s       public.pet_sittings;
  v_owner uuid;
  v_sitter uuid;
  v_state jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public._require_client(p_client_version);
  if p_as not in ('owner', 'sitter') then raise exception 'bad_role'; end if;
  perform public._sitting_housekeeping();
  select * into f from public.friendships where id = p_friendship and v_uid in (user_lo, user_hi);
  if not found or f.status <> 'accepted' then raise exception 'not_friends'; end if;
  v_other := case when f.user_lo = v_uid then f.user_hi else f.user_lo end;
  v_owner := case when p_as = 'owner' then v_uid else v_other end;
  v_sitter := case when p_as = 'owner' then v_other else v_uid end;

  if p_as = 'owner' then
    v_state := public._sitting_clean_state(p_state);
  end if;
  if exists (select 1 from public.pet_sittings where owner_id = v_owner and status in ('requested', 'active')) then
    raise exception 'already_sitting';
  end if;
  -- 거절당한 지 24시간이 안 지났으면 같은 상대에게 다시 요청하지 못한다
  if exists (select 1 from public.pet_sittings where owner_id = v_owner and sitter_id = v_sitter and status = 'declined' and requested_at > now() - interval '24 hours') then
    raise exception 'declined_recently';
  end if;

  insert into public.pet_sittings (owner_id, sitter_id, friendship_id, initiator, state, as_of)
  values (v_owner, v_sitter, f.id, p_as, v_state, case when v_state is null then null else now() end)
  returning * into s;
  perform public._sitting_event(s.id, v_other, 'requested');
  return public._sitting_view(s, v_uid);
end $$;

create function public.sitting_respond(p_id uuid, p_accept boolean, p_state jsonb default null, p_client_version text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s     public.pet_sittings;
  v_other uuid;
  v_active int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public._require_client(p_client_version);
  perform public._sitting_housekeeping();
  select * into s from public.pet_sittings where id = p_id and v_uid in (owner_id, sitter_id) for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> 'requested' then raise exception 'not_requested'; end if;
  -- 요청을 낸 쪽은 응답할 수 없다(취소는 sitting_cancel)
  if (s.initiator = 'owner' and v_uid = s.owner_id) or (s.initiator = 'sitter' and v_uid = s.sitter_id) then raise exception 'not_responder'; end if;
  v_other := case when v_uid = s.owner_id then s.sitter_id else s.owner_id end;

  if not p_accept then
    update public.pet_sittings set status = 'declined' where id = s.id returning * into s;
    perform public._sitting_event(s.id, v_other, 'declined');
    return public._sitting_view(s, v_uid);
  end if;

  if not exists (select 1 from public.friendships where id = s.friendship_id and status = 'accepted') then raise exception 'not_friends'; end if;
  select count(*) into v_active from public.pet_sittings where sitter_id = s.sitter_id and status = 'active';
  if v_active >= 3 then raise exception 'sitter_limit'; end if;
  -- 돌보미가 제안한 요청을 주인이 수락하면 그 순간의 상태를 받는다. 주인이 부탁한 요청은 보내 둔 상태에서 시작한다.
  if s.initiator = 'sitter' then
    update public.pet_sittings set state = public._sitting_clean_state(p_state), as_of = now() where id = s.id returning * into s;
  end if; -- 주인이 부탁한 요청에서 돌보미가 보낸 p_state 는 무시한다(돌보미는 상태를 바꿀 수 없다)
  update public.pet_sittings set status = 'active', started_at = now(), as_of = coalesce(as_of, now()) where id = s.id returning * into s;
  perform public._sitting_event(s.id, v_other, 'accepted');
  return public._sitting_view(s, v_uid);
end $$;

revoke all on function public.sitting_request(uuid, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.sitting_respond(uuid, boolean, jsonb, text) from public, anon, authenticated;
grant execute on function public.sitting_request(uuid, text, jsonb, text) to authenticated;
grant execute on function public.sitting_respond(uuid, boolean, jsonb, text) to authenticated;

-- 맡기는 중인 주인인가(요청 단계는 아직 떠나지 않았으므로 제외)
create function public._owner_is_away(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pet_sittings where owner_id = p_user and status = 'active')
$$;
revoke all on function public._owner_is_away(uuid) from public, anon, authenticated;

create or replace function public.create_listing(p_pet_id uuid, p_price int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_price is null or p_price < 1 or p_price > 1000000 then raise exception 'invalid_price'; end if;

  perform 1 from public.pets where id = p_pet_id and owner_id = v_uid for update;
  if not found then raise exception 'not_your_pet'; end if;
  if exists (select 1 from public.listings where pet_id = p_pet_id and status = 'active') then
    raise exception 'already_listed';
  end if;
  -- 맡기는 중에는 키우는 펫을 팔 수 없다
  if public._owner_is_away(v_uid) and exists (select 1 from public.profiles where user_id = v_uid and equipped_pet_id = p_pet_id) then
    raise exception 'pet_away';
  end if;
  -- 팔지 않고 남는 펫이 한 마리는 있어야 한다(판매 중인 펫은 세지 않는다).
  if (select count(*) from public.pets p
       where p.owner_id = v_uid and p.id <> p_pet_id
         and not exists (select 1 from public.listings l where l.pet_id = p.id and l.status = 'active')) < 1 then
    raise exception 'last_pet';
  end if;

  update public.profiles set equipped_pet_id = null
   where user_id = v_uid and equipped_pet_id = p_pet_id;

  insert into public.listings (pet_id, seller_id, price) values (p_pet_id, v_uid, p_price)
    returning id into v_id;
  return v_id;
end $$;

create or replace function public.equip_pet(p_pet_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.pets where id = p_pet_id and owner_id = v_uid;
  if not found then raise exception 'not_your_pet'; end if;
  if exists (select 1 from public.listings where pet_id = p_pet_id and status = 'active') then
    raise exception 'pet_is_listed';
  end if;
  if public._owner_is_away(v_uid) then raise exception 'pet_away'; end if;
  update public.profiles set equipped_pet_id = p_pet_id where user_id = v_uid;
end $$;

create or replace function public.evolve_pet(p_pet_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_pet   public.pets;
  v_sp    public.species;
  v_coins int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_pet from public.pets where id = p_pet_id and owner_id = v_uid for update;
  if not found then raise exception 'not_your_pet'; end if;
  if exists (select 1 from public.listings where pet_id = p_pet_id and status = 'active') then
    raise exception 'pet_is_listed';
  end if;
  if public._owner_is_away(v_uid) and exists (select 1 from public.profiles where user_id = v_uid and equipped_pet_id = p_pet_id) then
    raise exception 'pet_away';
  end if;

  select * into v_sp from public.species where id = v_pet.species_id;
  if v_sp.evolves_to is null then raise exception 'cannot_evolve'; end if;
  if v_pet.level < v_sp.evolve_level then raise exception 'level_too_low'; end if;

  select coins into v_coins from public.profiles where user_id = v_uid for update;
  if v_coins < v_sp.evolve_cost then raise exception 'insufficient_coins'; end if;

  update public.profiles set coins = coins - v_sp.evolve_cost where user_id = v_uid;
  update public.pets set species_id = v_sp.evolves_to where id = p_pet_id;
  insert into public.ledger (user_id, delta, reason, ref_id) values (v_uid, -v_sp.evolve_cost, 'evolve', p_pet_id);

  return jsonb_build_object('pet_id', p_pet_id, 'species_id', v_sp.evolves_to, 'coins', v_coins - v_sp.evolve_cost);
end $$;
