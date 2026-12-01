-- 0051: 패시브 — 키우는 펫의 레벨 단계가 계정에 붙는 작은 효과(설계: docs/adventure-design.md 의 패시브 절).
--
--   숙련 Lv.10  : 먹이기 효율 +2%p
--   베테랑 Lv.20: 조합 성공 확률 +2%p
--   달인 Lv.30  : 선물 상자 뽑기권 확률 +3%p
--   명인 Lv.40  : 먹이기 효율 +2%p 더(합 +4%p), 조합 성공 확률 +2%p 더(합 +4%p)
--   신화 Lv.50  : 선물 상자 뽑기권 확률 +3%p 더(합 +6%p)
-- 기준은 서버가 아는 **키우는 펫**(profiles.equipped_pet_id)의 레벨이다. 앱이 경험치를 서버에 올려 두는 시점(5분마다·먹이기/조합 직전)의 값을 쓴다.
-- 서버가 판정하는 것: 먹이기 효율(pet_feed), 조합 성공 확률(pet_fuse·cosmetic_fuse·fusion_state). 5번째 확정 규칙은 그대로다.
-- 선물 상자 확률은 앱이 굴리는 난수라 앱(shared/passive.ts)이 같은 표로 계산한다(하루 받는 선물 뽑기권은 서버가 상한을 둔다).
-- 앱의 shared/passive.ts 와 같은 표여야 한다(supabase/tests/passive.test.ts 가 나란히 비교한다).

-- 레벨 → 효과(정수 %p: 먹이기·선물, 소수: 조합)
create function public._passive_of(p_level int) returns table (feed_pct int, fuse numeric, gift_pct int)
language sql immutable set search_path = '' as $$
  select (case when p_level >= 10 then 2 else 0 end) + (case when p_level >= 40 then 2 else 0 end),
         ((case when p_level >= 20 then 2 else 0 end) + (case when p_level >= 40 then 2 else 0 end)) / 100.0,
         (case when p_level >= 30 then 3 else 0 end) + (case when p_level >= 50 then 3 else 0 end)
$$;

-- 이 사람의 키우는 펫 레벨에 따른 효과(키우는 펫이 없으면 효과 없음)
create function public._my_passive(p_user uuid) returns table (feed_pct int, fuse numeric, gift_pct int)
language sql stable security definer set search_path = '' as $$
  select p.* from public._passive_of(coalesce((
    select e.level from public.profiles pr join public.pets e on e.id = pr.equipped_pet_id where pr.user_id = p_user
  ), 0)) p
$$;

revoke all on function public._passive_of(int) from public, anon, authenticated;
revoke all on function public._my_passive(uuid) from public, anon, authenticated;

-- 앱이 보여 주는 값: 키우는 펫 레벨과 지금 받는 효과
create function public.passive_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_lv  int;
  r     record;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select coalesce(e.level, 0) into v_lv from public.profiles pr left join public.pets e on e.id = pr.equipped_pet_id where pr.user_id = v_uid;
  select * into r from public._passive_of(coalesce(v_lv, 0));
  return jsonb_build_object('level', coalesce(v_lv, 0), 'feed_pct', 60 + r.feed_pct, 'fuse_bonus', r.fuse, 'gift_bonus_pct', r.gift_pct);
end $$;
revoke all on function public.passive_state() from public, anon, authenticated;
grant execute on function public.passive_state() to authenticated;

create or replace function public.pet_fuse(p_pets uuid[]) returns jsonb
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
  if not exists (select 1 from public.species where rarity = v_next) then raise exception 'tier_empty'; end if;

  select fails into v_fails from public.fusion_pity where user_id = v_uid and kind = 'pet' and tier = v_tier for update;
  v_fails := coalesce(v_fails, 0);
  select fuse into v_fb from public._my_passive(v_uid);
  v_chance := least(1, public._fusion_chance(v_tier) + coalesce(v_fb, 0)); -- 키우는 펫 레벨 패시브(+%p)
  v_ok := v_fails >= 4 or random() < v_chance;

  delete from public.pets where id = any (v_ids);

  if v_ok then
    select * into v_sp from public.species where rarity = v_next order by random() limit 1;
    insert into public.pets (owner_id, species_id, xp) values (v_uid, v_sp.id, 20) returning id into v_new;
    insert into public.fusion_pity (user_id, kind, tier, fails) values (v_uid, 'pet', v_tier, 0)
      on conflict (user_id, kind, tier) do update set fails = 0;
    v_fails := 0;
  else
    v_fails := v_fails + 1;
    insert into public.fusion_pity (user_id, kind, tier, fails) values (v_uid, 'pet', v_tier, v_fails)
      on conflict (user_id, kind, tier) do update set fails = excluded.fails;
    -- 실패해도 빈손이 아니다: 같은 등급의 무작위 동물 한 마리가 나온다(재료 3마리 중 2마리만 잃는 셈)
    select * into v_sp from public.species where rarity = v_tier order by random() limit 1;
    insert into public.pets (owner_id, species_id, xp) values (v_uid, v_sp.id, 20) returning id into v_new;
  end if;

  if v_eq = any (v_ids) then
    update public.profiles set equipped_pet_id = v_new where user_id = v_uid and equipped_pet_id is null;
  end if;

  return jsonb_build_object('success', v_ok, 'tier', v_tier, 'next', v_next, 'chance', v_chance, 'fails', v_fails,
                            'pet_id', v_new, 'species_id', v_sp.id, 'rarity', case when v_ok then v_next else v_tier end);
end $$;

create or replace function public.cosmetic_fuse(p_items jsonb) returns jsonb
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
     where c.gacha and c.rarity = v_next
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
     where c.gacha and c.rarity = v_next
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
     where c.gacha and c.rarity = v_tier
       and not exists (select 1 from public.cosmetics o where o.user_id = v_uid and o.kind = c.kind and o.item_id = c.item_id)
     order by random() limit 1;
    insert into public.cosmetics (user_id, kind, item_id) values (v_uid, v_kind, v_item);
  end if;

  return jsonb_build_object('success', v_ok, 'tier', v_tier, 'next', v_next, 'chance', v_chance, 'fails', v_fails,
                            'kind', v_kind, 'item_id', v_item, 'rarity', case when v_ok then v_next else v_tier end);
end $$;

create or replace function public.pet_feed(p_target uuid, p_food uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_ids    uuid[];
  v_eq     uuid;
  v_n      int;
  v_gain   bigint;
  v_xp     int;
  v_new    int;
  v_pct    int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_target is null or p_food is null then raise exception 'bad_state'; end if;
  select array_agg(distinct x) into v_ids from unnest(p_food) as x;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 1 or v_n > 20 or v_n <> array_length(p_food, 1) then raise exception 'bad_food'; end if;
  if p_target = any (v_ids) then raise exception 'bad_food'; end if;

  select equipped_pet_id into v_eq from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;

  select xp into v_xp from public.pets where id = p_target and owner_id = v_uid for update;
  if not found then raise exception 'not_your_pet'; end if;
  if (select count(*) from public.pets where id = any (v_ids) and owner_id = v_uid) <> v_n then raise exception 'not_your_pet'; end if;
  if exists (select 1 from public.pets where id = any (v_ids) and locked) then raise exception 'pet_locked'; end if;
  if v_eq = any (v_ids) and public._owner_is_away(v_uid) then raise exception 'pet_away'; end if; -- 맡기는 중인 펫은 재료로 쓸 수 없다
  if exists (select 1 from public.listings where pet_id = any (v_ids) and status = 'active') then raise exception 'pet_is_listed'; end if;
  if p_target = v_eq and public._owner_is_away(v_uid) then raise exception 'pet_away'; end if;

  select 60 + (select feed_pct from public._my_passive(v_uid)) into v_pct; -- 기본 60% + 키우는 펫 레벨 패시브
  select coalesce(sum((p.xp::bigint * v_pct) / 100 + public._feed_base(s.rarity)), 0) into v_gain
    from public.pets p join public.species s on s.id = p.species_id where p.id = any (v_ids);

  v_new := least(2000000, v_xp + v_gain)::int;
  delete from public.pets where id = any (v_ids);
  update public.pets set xp = v_new where id = p_target;

  return jsonb_build_object('target_xp', v_new, 'gained', v_new - v_xp, 'eaten', v_n);
end $$;

create or replace function public.fusion_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('kind', k.kind, 'tier', t.tier, 'chance', least(1, public._fusion_chance(t.tier) + (select fuse from public._my_passive(v_uid))), 'fails', coalesce(f.fails, 0)) order by k.kind, t.ord)
      from (values ('pet'), ('cosmetic')) as k(kind)
      cross join (values ('common', 1), ('uncommon', 2), ('rare', 3), ('special', 4), ('legend', 5)) as t(tier, ord)
      left join public.fusion_pity f on f.user_id = v_uid and f.kind = k.kind and f.tier = t.tier
     where not (k.kind = 'cosmetic' and t.tier = 'legend')
  ), '[]'::jsonb);
end $$;
