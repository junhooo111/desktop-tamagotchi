-- 0046: 도감(얻은 적 있는 종)을 따로 기록하고, 마지막 한 마리도 경매장에 올릴 수 있게 한다
--
-- 1) species_seen: 한 번이라도 가져 본 종(뽑기·구매·선물·조합 무엇으로든)과 그 종으로 키워 본 가장 높은 경험치.
--    동물을 팔아도 사라지지 않는다. pets 에 행이 생기거나(insert) 주인이 바뀌거나 경험치가 오르면(update) 트리거가 자동으로 올려 둔다.
--    이미 판 동물은 복구할 수 없어서(기록이 없다) 지금 가진 동물로만 채운다.
-- 2) create_listing: "팔지 않고 남는 펫이 한 마리는 있어야 한다"(last_pet) 검사를 없앤다. 펫이 0마리인 계정이 생길 수 있다.
--    (맡기는 중인 키우는 펫과 잠근 펫은 그대로 팔 수 없다.)

create table public.species_seen (
  user_id    uuid        not null references public.profiles (user_id) on delete cascade,
  species_id text        not null references public.species (id),
  first_at   timestamptz not null default now(),
  best_xp    int         not null default 0 check (best_xp >= 0),
  primary key (user_id, species_id)
);

alter table public.species_seen enable row level security;
revoke all on public.species_seen from public, anon, authenticated;

-- 트리거 함수: pets 의 행이 새로 생기거나 주인·경험치가 바뀌면 그 주인의 도감을 갱신한다.
create function public._pet_seen() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.species_seen (user_id, species_id, best_xp)
  values (new.owner_id, new.species_id, greatest(new.xp, 0))
  on conflict (user_id, species_id) do update set best_xp = greatest(public.species_seen.best_xp, excluded.best_xp);
  return new;
end $$;
revoke all on function public._pet_seen() from public, anon, authenticated;

create trigger pets_seen after insert or update of owner_id, xp on public.pets
  for each row execute function public._pet_seen();

-- 지금 가진 동물로 채운다(이미 판 동물은 기록이 없어서 복구할 수 없다).
insert into public.species_seen (user_id, species_id, first_at, best_xp)
select p.owner_id, p.species_id, min(p.created_at), max(p.xp)
  from public.pets p
 group by p.owner_id, p.species_id
on conflict (user_id, species_id) do nothing;

-- 내 도감 읽기(내 것만)
create function public.my_species_seen() returns table (species_id text, best_xp int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return query
    select s.species_id, s.best_xp
      from public.species_seen s
     where s.user_id = auth.uid()
     order by s.first_at, s.species_id;
end $$;
revoke all on function public.my_species_seen() from public, anon, authenticated;
grant execute on function public.my_species_seen() to authenticated;

-- 마지막 한 마리 검사를 뺀 create_listing(0041 의 나머지 규칙은 그대로)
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
  -- 잠근 펫은 팔 수 없다
  if exists (select 1 from public.pets where id = p_pet_id and locked) then raise exception 'pet_locked'; end if;
  -- 맡기는 중에는 키우는 펫을 팔 수 없다
  if public._owner_is_away(v_uid) and exists (select 1 from public.profiles where user_id = v_uid and equipped_pet_id = p_pet_id) then
    raise exception 'pet_away';
  end if;

  update public.profiles set equipped_pet_id = null
   where user_id = v_uid and equipped_pet_id = p_pet_id;

  insert into public.listings (pet_id, seller_id, price) values (p_pet_id, v_uid, p_price)
    returning id into v_id;
  return v_id;
end $$;


-- 3) 키우는 펫(마지막 한 마리 포함)도 조합·먹이기 재료로 쓸 수 있다: 'pet_active' 검사를 없앤다.
--    재료로 쓴 펫은 사라지고 키우는 펫 지정은 비워진다(조합은 새로 얻은 펫을 키우는 펫으로 이어 준다). 맡기는 중인 펫은 그대로 쓸 수 없다.
--    먹이기는 먹는 쪽(target)이 따로 있어야 해서 펫이 한 마리뿐이면 먹일 수 없다. 조합은 재료 3마리가 필요하다.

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

  if v_eq = any (v_ids) then
    update public.profiles set equipped_pet_id = v_new where user_id = v_uid and equipped_pet_id is null;
  end if;

  return jsonb_build_object('success', v_ok, 'tier', v_tier, 'next', v_next, 'chance', v_chance, 'fails', v_fails,
                            'pet_id', v_new, 'species_id', v_sp.id, 'rarity', case when v_ok then v_next else v_tier end);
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

  select coalesce(sum(floor(p.xp * 0.6)::bigint + public._feed_base(s.rarity)), 0) into v_gain
    from public.pets p join public.species s on s.id = p.species_id where p.id = any (v_ids);

  v_new := least(2000000, v_xp + v_gain)::int;
  delete from public.pets where id = any (v_ids);
  update public.pets set xp = v_new where id = p_target;

  return jsonb_build_object('target_xp', v_new, 'gained', v_new - v_xp, 'eaten', v_n);
end $$;


-- 4) 도감 수(랭킹의 "도감"·"히든", 프로필 카드의 도감 수)는 지금 가진 동물이 아니라 한 번이라도 가져 본 종(species_seen)으로 센다.
create or replace function public.ranking_scores() returns table (
  user_id uuid, github_login text, avatar_url text, visible boolean,
  species int, hidden int, pets int, level int, pulls int, cosmetics int
)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.github_login, p.avatar_url, p.show_in_ranking,
         (select count(*) from public.species_seen d where d.user_id = p.user_id)::int,
         (select count(*) from public.species_seen d join public.species s on s.id = d.species_id
           where d.user_id = p.user_id and s.rarity = 'hidden')::int,
         (select count(*) from public.pets t where t.owner_id = p.user_id)::int,
         (select coalesce(max(t.level), 0) from public.pets t where t.owner_id = p.user_id)::int,
         (select count(*) from public.ledger l where l.user_id = p.user_id and l.reason = 'gacha')::int,
         (select count(*) from public.cosmetics c where c.user_id = p.user_id)::int
    from public.profiles p
$$;

create or replace function public.public_card_data(p_login text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p       public.profiles;
  v_sp    text;
  v_xp    int;
  v_count int;
  v_pick  text;
  v_out   jsonb;
begin
  if p_login is null or p_login !~ '^[A-Za-z0-9-]{1,39}$' then
    return jsonb_build_object('found', false);
  end if;

  select * into p
    from public.profiles
   where lower(github_login) = lower(p_login) and show_in_ranking
   order by created_at desc
   limit 1;
  if not found then return jsonb_build_object('found', false); end if;

  -- 카드에 보여 줄 동물로 고른 종을 실제로 가지고 있으면 그 동물(경험치가 가장 높은 개체), 아니면 장착한(없으면 가장 센) 펫
  v_pick := p.card_extras ->> 'species';
  if v_pick is not null then
    select t.species_id, t.xp into v_sp, v_xp
      from public.pets t
     where t.owner_id = p.user_id and t.species_id = v_pick
     order by t.xp desc, t.created_at
     limit 1;
  end if;
  if v_sp is null then
    select t.species_id, t.xp into v_sp, v_xp
      from public.pets t
     where t.owner_id = p.user_id
     order by (t.id = p.equipped_pet_id) desc, t.xp desc, t.created_at
     limit 1;
  end if;

  select count(*)::int into v_count from public.species_seen d where d.user_id = p.user_id;

  v_out := jsonb_build_object(
    'found', true,
    'github_login', p.github_login,
    'species_id', v_sp,
    'xp', v_xp,
    'species_count', v_count
  );
  if p.card_extras is not null then v_out := v_out || jsonb_build_object('extras', p.card_extras); end if;
  return v_out;
end $$;
