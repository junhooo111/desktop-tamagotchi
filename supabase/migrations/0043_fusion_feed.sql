-- 0043: 조합(같은 등급 3개 → 다음 등급, 확률) 과 경험치 먹이기. 설계는 docs/fusion-feed.md.
--
-- 모든 판정은 서버가 한다(앱은 요청만 한다). 재료는 항상 사라지고, 실패해도 사라진다.
--   조합 확률(성공 시 다음 등급 한 개): 일반→고급 80% · 고급→희귀 60% · 희귀→특별 40% · 특별→전설 20% · 전설→히든 10%.
--   같은 계정·같은 종류(동물/꾸미기)·같은 등급에서 4번 연속 실패하면 다음(5번째)은 반드시 성공한다(확정). 실패 횟수는 fusion_pity 에 센다.
--   동물 재료: 내 동물 3마리, 같은 등급, 키우는 동물·잠근 동물·경매장에 올린 동물은 안 된다. 결과는 그 등급의 종 중 무작위 한 마리(경험치 20).
--   꾸미기 재료: 뽑기로만 얻는 꾸미기(tradable) 3개, 같은 등급, 경매장에 올린 것은 안 된다. 결과는 아직 안 가진 다음 등급 뽑기 꾸미기 중 무작위.
--     꾸미기에는 히든이 없어서 특별→전설까지다. 그 등급을 이미 다 모았으면 재료를 쓰기 전에 'tier_complete' 로 거절한다.
--   먹이기: 먹이는 동물(1~20마리)의 경험치의 60% + 등급 기본값(일반 10·고급 20·희귀 40·특별 80·전설 160·히든 320)을 대상 동물이 받는다. 먹인 동물은 사라진다.
--     먹이는 동물은 키우는 동물·잠근 동물·경매장에 올린 동물이 아니어야 한다. 대상은 내 동물이면 된다(먹이는 동물과 달라야 한다).
--     서버가 아는 경험치(앱이 올려 둔 값)로 계산하므로 앱은 먹이기 전에 경험치를 먼저 올려 둔다.
-- 주의: 사라지는 동물에 걸린 지난 경매 기록(listings)은 함께 지워진다(0001 의 on delete cascade). 판매 내역(my_sales)에서 그 한 줄이 빠질 수 있다.

create table public.fusion_pity (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  kind    text not null check (kind in ('pet', 'cosmetic')),
  tier    text not null check (tier in ('common', 'uncommon', 'rare', 'special', 'legend')),
  fails   int  not null default 0 check (fails >= 0),
  primary key (user_id, kind, tier)
);
alter table public.fusion_pity enable row level security;
revoke all on public.fusion_pity from public, anon, authenticated;

create function public._fusion_chance(p_tier text) returns numeric
language sql immutable set search_path = '' as $$
  select case p_tier when 'common' then 0.80 when 'uncommon' then 0.60 when 'rare' then 0.40 when 'special' then 0.20 when 'legend' then 0.10 end
$$;

create function public._fusion_next(p_tier text) returns text
language sql immutable set search_path = '' as $$
  select case p_tier when 'common' then 'uncommon' when 'uncommon' then 'rare' when 'rare' then 'special' when 'special' then 'legend' when 'legend' then 'hidden' end
$$;

create function public._feed_base(p_rarity text) returns int
language sql immutable set search_path = '' as $$
  select case p_rarity when 'common' then 10 when 'uncommon' then 20 when 'rare' then 40 when 'special' then 80 when 'legend' then 160 when 'hidden' then 320 else 0 end
$$;

revoke all on function public._fusion_chance(text) from public, anon, authenticated;
revoke all on function public._fusion_next(text) from public, anon, authenticated;
revoke all on function public._feed_base(text) from public, anon, authenticated;

-- 내 조합 현황: 종류·등급마다 확률과 연속 실패 횟수(5번째 확정까지 남은 횟수는 앱이 4 - fails 로 계산한다)
create function public.fusion_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('kind', k.kind, 'tier', t.tier, 'chance', public._fusion_chance(t.tier), 'fails', coalesce(f.fails, 0)) order by k.kind, t.ord)
      from (values ('pet'), ('cosmetic')) as k(kind)
      cross join (values ('common', 1), ('uncommon', 2), ('rare', 3), ('special', 4), ('legend', 5)) as t(tier, ord)
      left join public.fusion_pity f on f.user_id = v_uid and f.kind = k.kind and f.tier = t.tier
     where not (k.kind = 'cosmetic' and t.tier = 'legend')
  ), '[]'::jsonb);
end $$;

-- 동물 조합
create function public.pet_fuse(p_pets uuid[]) returns jsonb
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
  end if;

  return jsonb_build_object('success', v_ok, 'tier', v_tier, 'next', v_next, 'chance', v_chance, 'fails', v_fails,
                            'pet_id', v_new, 'species_id', v_sp.id, 'rarity', case when v_ok then v_next end);
end $$;

-- 꾸미기 조합: p_items = [{"kind": "...", "item_id": "..."}, ...] 3개
create function public.cosmetic_fuse(p_items jsonb) returns jsonb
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
  end if;

  return jsonb_build_object('success', v_ok, 'tier', v_tier, 'next', v_next, 'chance', v_chance, 'fails', v_fails,
                            'kind', v_kind, 'item_id', v_item, 'rarity', case when v_ok then v_next end);
end $$;

-- 경험치 먹이기
create function public.pet_feed(p_target uuid, p_food uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_ids    uuid[];
  v_eq     uuid;
  v_n      int;
  v_gain   bigint;
  v_xp     int;
  v_new    int;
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
  if v_eq = any (v_ids) then raise exception 'pet_active'; end if;
  if exists (select 1 from public.listings where pet_id = any (v_ids) and status = 'active') then raise exception 'pet_is_listed'; end if;
  if p_target = v_eq and public._owner_is_away(v_uid) then raise exception 'pet_away'; end if;

  select coalesce(sum(floor(p.xp * 0.6)::bigint + public._feed_base(s.rarity)), 0) into v_gain
    from public.pets p join public.species s on s.id = p.species_id where p.id = any (v_ids);

  v_new := least(2000000, v_xp + v_gain)::int;
  delete from public.pets where id = any (v_ids);
  update public.pets set xp = v_new where id = p_target;

  return jsonb_build_object('target_xp', v_new, 'gained', v_new - v_xp, 'eaten', v_n);
end $$;

revoke all on function public.fusion_state() from public, anon, authenticated;
revoke all on function public.pet_fuse(uuid[]) from public, anon, authenticated;
revoke all on function public.cosmetic_fuse(jsonb) from public, anon, authenticated;
revoke all on function public.pet_feed(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.fusion_state() to authenticated;
grant execute on function public.pet_fuse(uuid[]) to authenticated;
grant execute on function public.cosmetic_fuse(jsonb) to authenticated;
grant execute on function public.pet_feed(uuid, uuid[]) to authenticated;
