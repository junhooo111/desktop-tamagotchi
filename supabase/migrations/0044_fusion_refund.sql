-- 0044: 조합에 실패해도 빈손이 아니다.
--
-- 0043 에서는 실패하면 재료 3개가 모두 사라졌다. 이제 실패하면 재료 3개는 사라지지만 **같은 등급의 무작위 동물(꾸미기) 한 개**가 나온다.
-- 결국 실패하면 재료 두 개를 잃는 셈이다(성공하면 그대로 재료 3개를 쓰고 다음 등급 한 개).
--   동물: 그 등급의 종 중 무작위 한 마리(경험치 20, 재료로 쓴 동물의 경험치는 이어지지 않는다).
--   꾸미기: 그 등급의 아직 안 가진 뽑기 꾸미기 중 하나(방금 쓴 재료도 후보에 다시 들어간다).
--   반환값의 pet_id·species_id(꾸미기는 kind·item_id)·rarity 는 "이번에 얻은 것"이다. 성공하면 다음 등급, 실패하면 같은 등급.
--   연속 실패 횟수와 5번째 확정 규칙은 그대로다.
-- 뽑기와의 비용 비교: 실패 시 순손실이 2개라서 확정까지 포함한 평균 재료는 일반→고급 3.5 · 고급→희귀 4.3 · 희귀→특별 5.6 · 특별→전설 7.7 · 전설→히든 9.2 로
-- 줄지만, 뽑기로 같은 등급을 얻는 비용보다는 여전히 1.7~3.3배 비싸서 확률은 그대로 둔다.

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
  if v_eq = any (v_ids) then raise exception 'pet_active'; end if;
  if exists (select 1 from public.listings where pet_id = any (v_ids) and status = 'active') then raise exception 'pet_is_listed'; end if;

  select min(s.rarity), count(distinct s.rarity) into v_tier, v_kinds
    from public.pets p join public.species s on s.id = p.species_id where p.id = any (v_ids);
  if v_kinds <> 1 then raise exception 'mixed_rarity'; end if;
  v_next := public._fusion_next(v_tier);
  if v_next is null then raise exception 'max_rarity'; end if;
  if not exists (select 1 from public.species where rarity = v_next) then raise exception 'tier_empty'; end if;

  select fails into v_fails from public.fusion_pity where user_id = v_uid and kind = 'pet' and tier = v_tier for update;
  v_fails := coalesce(v_fails, 0);
  v_chance := public._fusion_chance(v_tier);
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
  v_chance := public._fusion_chance(v_tier);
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
