-- 0057: 조합의 결과 풀을 "열려 있는 팩"으로 제한한다(docs/theme-packs-design.md 5장 1번).
--   · 재료는 어느 팩의 것이든 쓸 수 있다(등급만 같으면 된다). 결과(성공·실패 모두)는 이 앱이 쓸 수 있게 열린 팩에서만 나온다.
--   · 출시 전·비활성 팩, 앱 버전이 낮아 그리지 못하는 팩의 동물·꾸미기는 조합으로 나오지 않는다.
--   · p_client_version 을 안 주는 옛 앱은 min_client_version 이 없는 팩(기본 팩)만 본다 — 지금과 똑같이 동작한다.

create function public._pack_open(p_pack text, p_client_version text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.packs k
     where k.id = p_pack and k.active and (k.open_at is null or k.open_at <= now())
       and (k.min_client_version is null or (p_client_version is not null and public._version_parts(p_client_version) >= public._version_parts(k.min_client_version)))
  )
$$;
revoke all on function public._pack_open(text, text) from public, anon, authenticated;

drop function public.pet_fuse(uuid[]);
drop function public.cosmetic_fuse(jsonb);

create function public.pet_fuse(p_pets uuid[], p_client_version text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_ids     uuid[];
  v_eq      uuid;
  v_tier    text;
  v_kinds   int;
  v_next    text;
  v_fails   int;
  v_chance  numeric;
  v_fb      numeric;
  v_ok      boolean;
  v_sp      public.species;
  v_new     uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_pets is null then raise exception 'need_three'; end if;
  select array_agg(distinct x) into v_ids from unnest(p_pets) as x;
  if coalesce(array_length(v_ids, 1), 0) <> 3 or array_length(p_pets, 1) <> 3 then raise exception 'need_three'; end if;

  select equipped_pet_id into v_eq from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;

  if (select count(*) from public.pets where id = any (v_ids) and owner_id = v_uid) <> 3 then raise exception 'not_your_pet'; end if;
  if exists (select 1 from public.pets where id = any (v_ids) and locked) then raise exception 'pet_locked'; end if;
  if v_eq = any (v_ids) and public._owner_is_away(v_uid) then raise exception 'pet_away'; end if; -- 맡기는 중인 펫은 재료로 쓸 수 없다
  if exists (select 1 from public.listings where pet_id = any (v_ids) and status = 'active') then raise exception 'pet_is_listed'; end if;

  select min(s.rarity), count(distinct s.rarity) into v_tier, v_kinds
    from public.pets p join public.species s on s.id = p.species_id where p.id = any (v_ids);
  if v_kinds <> 1 then raise exception 'mixed_rarity'; end if;
  v_next := public._fusion_next(v_tier);
  if v_next is null then raise exception 'max_rarity'; end if;
  if not exists (select 1 from public.species s where s.rarity = v_next and public._pack_open(s.pack_id, p_client_version)) then raise exception 'tier_empty'; end if;
  if not exists (select 1 from public.species s where s.rarity = v_tier and public._pack_open(s.pack_id, p_client_version)) then raise exception 'tier_empty'; end if;

  select fails into v_fails from public.fusion_pity where user_id = v_uid and kind = 'pet' and tier = v_tier for update;
  v_fails := coalesce(v_fails, 0);
  select fuse into v_fb from public._my_passive(v_uid);
  v_chance := least(1, public._fusion_chance(v_tier) + coalesce(v_fb, 0)); -- 키우는 펫 레벨 패시브(+%p)
  v_ok := v_fails >= 4 or random() < v_chance;

  delete from public.pets where id = any (v_ids);

  if v_ok then
    select * into v_sp from public.species s where s.rarity = v_next and public._pack_open(s.pack_id, p_client_version) order by random() limit 1;
    insert into public.pets (owner_id, species_id, xp) values (v_uid, v_sp.id, 20) returning id into v_new;
    insert into public.fusion_pity (user_id, kind, tier, fails) values (v_uid, 'pet', v_tier, 0)
      on conflict (user_id, kind, tier) do update set fails = 0;
    v_fails := 0;
  else
    v_fails := v_fails + 1;
    insert into public.fusion_pity (user_id, kind, tier, fails) values (v_uid, 'pet', v_tier, v_fails)
      on conflict (user_id, kind, tier) do update set fails = excluded.fails;
    -- 실패해도 빈손이 아니다: 같은 등급의 무작위 동물 한 마리가 나온다(재료 3마리 중 2마리만 잃는 셈)
    select * into v_sp from public.species s where s.rarity = v_tier and public._pack_open(s.pack_id, p_client_version) order by random() limit 1;
    insert into public.pets (owner_id, species_id, xp) values (v_uid, v_sp.id, 20) returning id into v_new;
  end if;

  if v_eq = any (v_ids) then
    update public.profiles set equipped_pet_id = v_new where user_id = v_uid and equipped_pet_id is null;
  end if;

  return jsonb_build_object('success', v_ok, 'tier', v_tier, 'next', v_next, 'chance', v_chance, 'fails', v_fails,
                            'pet_id', v_new, 'species_id', v_sp.id, 'rarity', case when v_ok then v_next else v_tier end);
end $$;

create function public.cosmetic_fuse(p_items jsonb, p_client_version text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_kinds   text[] := '{}';
  v_items   text[] := '{}';
  v_it      jsonb;
  v_n       int := 0;
  v_tier    text;
  v_tiers   int;
  v_next    text;
  v_fails   int;
  v_chance  numeric;
  v_fb      numeric;
  v_ok      boolean;
  v_kind    text;
  v_item    text;
  i         int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) <> 3 then raise exception 'need_three'; end if;
  perform 1 from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;

  for v_it in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_it) is distinct from 'object' or jsonb_typeof(v_it -> 'kind') is distinct from 'string' or jsonb_typeof(v_it -> 'item_id') is distinct from 'string' then
      raise exception 'bad_state';
    end if;
    v_kinds := v_kinds || (v_it ->> 'kind');
    v_items := v_items || (v_it ->> 'item_id');
    v_n := v_n + 1;
  end loop;
  if (select count(distinct (v_kinds[g] || ':' || v_items[g])) from generate_series(1, 3) as g) <> 3 then raise exception 'need_three'; end if;

  for i in 1..3 loop
    if not exists (select 1 from public.cosmetics where user_id = v_uid and kind = v_kinds[i] and item_id = v_items[i]) then raise exception 'not_owned'; end if;
    if not exists (select 1 from public.cosmetic_items where kind = v_kinds[i] and item_id = v_items[i] and tradable) then raise exception 'not_tradable'; end if;
    if exists (select 1 from public.cosmetic_listings where seller_id = v_uid and kind = v_kinds[i] and item_id = v_items[i] and status = 'active') then raise exception 'listed'; end if;
  end loop;

  select min(c.rarity), count(distinct c.rarity) into v_tier, v_tiers
    from generate_series(1, 3) as g join public.cosmetic_items c on c.kind = v_kinds[g] and c.item_id = v_items[g];
  if v_tiers <> 1 then raise exception 'mixed_rarity'; end if;
  v_next := public._fusion_next(v_tier);
  if v_next is null or v_tier = 'legend' then raise exception 'max_rarity'; end if;

  -- 결과로 줄 수 있는(아직 안 가진) 다음 등급 뽑기 꾸미기가 있어야 한다. 없으면 재료를 쓰기 전에 거절한다.
  if not exists (
    select 1 from public.cosmetic_items c
     where c.gacha and public._pack_open(c.pack_id, p_client_version) and c.rarity = v_next
       and not exists (select 1 from public.cosmetics o where o.user_id = v_uid and o.kind = c.kind and o.item_id = c.item_id)
  ) then raise exception 'tier_complete'; end if;

  select fails into v_fails from public.fusion_pity where user_id = v_uid and kind = 'cosmetic' and tier = v_tier for update;
  v_fails := coalesce(v_fails, 0);
  select fuse into v_fb from public._my_passive(v_uid);
  v_chance := least(1, public._fusion_chance(v_tier) + coalesce(v_fb, 0)); -- 키우는 펫 레벨 패시브(+%p)
  v_ok := v_fails >= 4 or random() < v_chance;

  for i in 1..3 loop
    delete from public.cosmetics where user_id = v_uid and kind = v_kinds[i] and item_id = v_items[i];
  end loop;

  if v_ok then
    select c.kind, c.item_id into v_kind, v_item
      from public.cosmetic_items c
     where c.gacha and public._pack_open(c.pack_id, p_client_version) and c.rarity = v_next
       and not exists (select 1 from public.cosmetics o where o.user_id = v_uid and o.kind = c.kind and o.item_id = c.item_id)
     order by random() limit 1;
    insert into public.cosmetics (user_id, kind, item_id) values (v_uid, v_kind, v_item);
    insert into public.fusion_pity (user_id, kind, tier, fails) values (v_uid, 'cosmetic', v_tier, 0)
      on conflict (user_id, kind, tier) do update set fails = 0;
    v_fails := 0;
  else
    v_fails := v_fails + 1;
    insert into public.fusion_pity (user_id, kind, tier, fails) values (v_uid, 'cosmetic', v_tier, v_fails)
      on conflict (user_id, kind, tier) do update set fails = excluded.fails;
    -- 실패해도 빈손이 아니다: 같은 등급의 아직 안 가진 뽑기 꾸미기 중 하나가 나온다(방금 쓴 재료도 후보에 다시 들어간다)
    select c.kind, c.item_id into v_kind, v_item
      from public.cosmetic_items c
     where c.gacha and public._pack_open(c.pack_id, p_client_version) and c.rarity = v_tier
       and not exists (select 1 from public.cosmetics o where o.user_id = v_uid and o.kind = c.kind and o.item_id = c.item_id)
     order by random() limit 1;
    insert into public.cosmetics (user_id, kind, item_id) values (v_uid, v_kind, v_item);
  end if;

  return jsonb_build_object('success', v_ok, 'tier', v_tier, 'next', v_next, 'chance', v_chance, 'fails', v_fails,
                            'kind', v_kind, 'item_id', v_item, 'rarity', case when v_ok then v_next else v_tier end);
end $$;

revoke all on function public.pet_fuse(uuid[], text) from public, anon, authenticated;
grant execute on function public.pet_fuse(uuid[], text) to authenticated;
revoke all on function public.cosmetic_fuse(jsonb, text) from public, anon, authenticated;
grant execute on function public.cosmetic_fuse(jsonb, text) to authenticated;
