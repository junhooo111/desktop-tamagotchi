-- 0041: 동물을 마리마다(개체) 따로 키운다.
--
-- 지금까지 앱은 같은 종을 한 마리로 합쳐 경험치를 종 단위로 맞췄다(report_pet_progress 가 같은 종의 모든 행을 같은 경험치로 올렸다).
-- 이제 마리마다 경험치·레벨이 다르다. 이 파일이 하는 일:
--   1) pets.locked: 잠근 동물은 판매(create_listing)에서 빠진다(조합·먹이기도 앞으로 이 열을 본다).
--   2) 기존 계정 이전: 같은 종을 여러 마리 가진 경우, "대표 1마리"(키우는 동물이면 그것, 아니면 가장 먼저 얻은 것)만 종 경험치를 그대로 두고,
--      나머지는 갓 뽑은 상태(경험치 20)로 되돌린다. 나머지는 따로 키운 적이 없고 종 경험치를 같이 받았을 뿐이라서다.
--   3) report_pet_progress(종 단위)는 아무것도 하지 않게 한다. 옛 앱이 계속 부르면 마리별 경험치를 종 경험치로 덮어쓰기 때문이다.
--      새 report_pets_progress 가 개체 id 별로 올린다(올라가기만 한다).
--   4) pet_set_locked, pet_set_name(마리마다 닉네임), my_pets(locked·name 추가), create_listing('pet_locked'), import_local_collection(새 모양·중복 횟수 처리).

alter table public.pets add column locked boolean not null default false;
-- 마리마다 닉네임(앱은 12자까지, 꺾쇠·따옴표·& 와 제어문자는 뺀다). 앱의 sanitizePetName 과 같은 규칙으로 서버도 다듬는다.
alter table public.pets add column name text not null default '' check (char_length(name) <= 12);
-- 이전으로 낮춘 마리는 원래 경험치를 남겨 둔다(되돌릴 일이 생겼을 때 쓰는 기록이다. 앱은 읽지 않는다).
alter table public.pets add column legacy_xp int;

-- 2) 같은 종 여러 마리: 대표 1마리만 경험치를 둔다
with ranked as (
  select p.id,
         row_number() over (partition by p.owner_id, p.species_id order by (p.id = pr.equipped_pet_id) desc, p.created_at, p.id) as rn
    from public.pets p
    join public.profiles pr on pr.user_id = p.owner_id
)
update public.pets p set legacy_xp = case when p.xp > 20 then p.xp end, xp = least(p.xp, 20) from ranked r where r.id = p.id and r.rn > 1;

-- 3) 옛 종 단위 경험치 맞추기는 더는 하지 않는다(옛 앱이 불러도 아무 일도 없다)
create or replace function public.report_pet_progress(p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return 0;
end $$;

-- { "개체 id(uuid)": 경험치 } 를 받아서, 내 그 동물의 경험치가 더 낮으면 올린다(내려가지 않는다). 한 번에 200마리·200만까지.
create function public.report_pets_progress(p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_key  text;
  v_val  jsonb;
  v_xp   int;
  v_rows int;
  v_done int := 0;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if jsonb_typeof(p_items) is distinct from 'object' then return 0; end if;
  for v_key, v_val in select key, value from jsonb_each(p_items) limit 200 loop
    if jsonb_typeof(v_val) is distinct from 'number' then continue; end if;
    if v_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then continue; end if;
    v_xp := least(greatest(floor((v_val #>> '{}')::numeric), 0), 2000000)::int;
    update public.pets set xp = v_xp where id = v_key::uuid and owner_id = v_uid and xp < v_xp;
    get diagnostics v_rows = row_count;
    if v_rows > 0 then v_done := v_done + 1; end if;
  end loop;
  return v_done;
end $$;

-- 잠그거나 푼다(내 동물만)
create function public.pet_set_locked(p_pet uuid, p_locked boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_locked is null then raise exception 'bad_state'; end if;
  update public.pets set locked = p_locked where id = p_pet and owner_id = v_uid;
  if not found then raise exception 'not_your_pet'; end if;
  return p_locked;
end $$;

-- 닉네임을 정한다(내 동물만). 다듬은 값을 돌려준다.
create function public.pet_set_name(p_pet uuid, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_clean text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_clean := btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>&"]', '', 'g'), '[[:space:]]+', ' ', 'g'));
  v_clean := btrim(left(v_clean, 12));
  update public.pets set name = v_clean where id = p_pet and owner_id = v_uid;
  if not found then raise exception 'not_your_pet'; end if;
  return v_clean;
end $$;

-- 내 동물 목록에 locked·name 을 더한다(반환 열이 바뀌어서 지우고 다시 만든다)
drop function public.my_pets();
create function public.my_pets() returns table (
  pet_id uuid, species_id text, species_name text, rarity text, level int, xp int, equipped boolean, listing_id uuid, price int, locked boolean, name text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return query
    select p.id, p.species_id, s.name, s.rarity, p.level, p.xp, p.id = pr.equipped_pet_id, l.id, l.price, p.locked, p.name
      from public.pets p
      join public.species s on s.id = p.species_id
      join public.profiles pr on pr.user_id = p.owner_id
      left join public.listings l on l.pet_id = p.id and l.status = 'active'
     where p.owner_id = auth.uid()
     order by p.xp desc, p.created_at;
end $$;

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

create or replace function public.import_local_collection() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_save      public.account_saves;
  v_col       jsonb;
  v_key       text;
  v_val       jsonb;
  v_xp        int;
  v_pet       uuid;
  v_first     uuid;
  v_equipped  uuid;
  v_pets      int := 0;
  v_tickets   int := 0;
  v_cos       int := 0;
  v_since     int := 0;
  v_rows      int;
  v_item      text;
  v_sp        text;
  v_n         int;
  v_i         int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  perform 1 from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;

  if exists (select 1 from public.account_imports where user_id = v_uid) then
    return jsonb_build_object('imported', false, 'reason', 'already_imported');
  end if;
  if exists (select 1 from public.pets where owner_id = v_uid) then
    return jsonb_build_object('imported', false, 'reason', 'has_pets');
  end if;

  select * into v_save from public.account_saves where user_id = v_uid;
  if not found then return jsonb_build_object('imported', false, 'reason', 'no_save'); end if;

  v_col := v_save.data -> 'files' -> 'collection.json';
  if jsonb_typeof(v_col) is distinct from 'object' then
    return jsonb_build_object('imported', false, 'reason', 'no_collection');
  end if;

  -- 동물: 새 모양(pets: 개체 id → 한 마리)이면 마리마다 한 행. 옛 모양(owned: 종 → 한 마리 + 중복 횟수 count)이면 종마다 count 마리:
  -- 첫 마리가 경험치를 이어받고, 나머지는 갓 뽑은 상태(경험치 20)로 만든다(마리마다 경험치가 따로이기 때문).
  if jsonb_typeof(v_col -> 'pets') = 'object' then
    for v_key, v_val in select key, value from jsonb_each(v_col -> 'pets') limit 200 loop
      if jsonb_typeof(v_val) is distinct from 'object' then continue; end if;
      v_sp := v_val -> 'pet' ->> 'speciesId';
      if v_sp is null or not exists (select 1 from public.species where id = v_sp) then continue; end if;
      v_xp := case when jsonb_typeof(v_val -> 'pet' -> 'xp') = 'number'
                   then least(greatest(floor((v_val -> 'pet' ->> 'xp')::numeric), 0), 2000000)::int
                   else 0 end;
      insert into public.pets (owner_id, species_id, xp) values (v_uid, v_sp, v_xp) returning id into v_pet;
      v_pets := v_pets + 1;
      v_first := coalesce(v_first, v_pet);
      if v_key = v_col ->> 'active' then v_equipped := v_pet; end if;
    end loop;
  elsif jsonb_typeof(v_col -> 'owned') = 'object' then
    for v_key, v_val in select key, value from jsonb_each(v_col -> 'owned') limit 40 loop
      if jsonb_typeof(v_val) is distinct from 'object' then continue; end if;
      if not exists (select 1 from public.species where id = v_key) then continue; end if;
      v_xp := case when jsonb_typeof(v_val -> 'pet' -> 'xp') = 'number'
                   then least(greatest(floor((v_val -> 'pet' ->> 'xp')::numeric), 0), 2000000)::int
                   else 0 end;
      v_n := case when jsonb_typeof(v_val -> 'count') = 'number' then least(greatest(floor((v_val ->> 'count')::numeric), 1), 20)::int else 1 end;
      insert into public.pets (owner_id, species_id, xp) values (v_uid, v_key, v_xp) returning id into v_pet;
      v_pets := v_pets + 1;
      v_first := coalesce(v_first, v_pet);
      if v_key = v_col ->> 'active' then v_equipped := v_pet; end if;
      for v_i in 2..v_n loop
        insert into public.pets (owner_id, species_id, xp) values (v_uid, v_key, 20);
        v_pets := v_pets + 1;
      end loop;
    end loop;
  end if;

  -- 뽑기권, 천장 카운트
  if jsonb_typeof(v_col -> 'tickets') = 'number' then
    v_tickets := least(greatest(floor((v_col ->> 'tickets')::numeric), 0), 1000)::int;
  end if;
  if jsonb_typeof(v_col -> 'sinceHidden') = 'number' then
    v_since := least(greatest(floor((v_col ->> 'sinceHidden')::numeric), 0), 40)::int;
  end if;

  update public.profiles
     set tickets = tickets + v_tickets,
         pity = case when v_pets > 0 then v_since else pity end,
         equipped_pet_id = coalesce(equipped_pet_id, v_equipped, v_first)
   where user_id = v_uid;
  if v_tickets > 0 then
    insert into public.ledger (user_id, delta, reason, currency) values (v_uid, v_tickets, 'import', 'ticket');
  end if;

  -- 꾸미기: 서버 목록에 있는 것만
  for v_item in select jsonb_array_elements_text(case when jsonb_typeof(v_col -> 'accessories') = 'array' then v_col -> 'accessories' else '[]'::jsonb end) limit 50 loop
    insert into public.cosmetics (user_id, kind, item_id)
    select v_uid, 'accessory', c.item_id from public.cosmetic_catalog() c where c.kind = 'accessory' and c.item_id = v_item
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_cos := v_cos + v_rows;
  end loop;
  for v_item in select jsonb_array_elements_text(case when jsonb_typeof(v_col -> 'variants') = 'array' then v_col -> 'variants' else '[]'::jsonb end) limit 50 loop
    insert into public.cosmetics (user_id, kind, item_id)
    select v_uid, 'variant', c.item_id from public.cosmetic_catalog() c where c.kind = 'variant' and c.item_id = v_item
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_cos := v_cos + v_rows;
  end loop;

  insert into public.account_imports (user_id, pets, tickets, cosmetics) values (v_uid, v_pets, v_tickets, v_cos);
  return jsonb_build_object('imported', true, 'pets', v_pets, 'tickets', v_tickets, 'cosmetics', v_cos);
end $$;

revoke all on function public.report_pets_progress(jsonb) from public, anon, authenticated;
revoke all on function public.pet_set_locked(uuid, boolean) from public, anon, authenticated;
revoke all on function public.pet_set_name(uuid, text) from public, anon, authenticated;
revoke all on function public.my_pets() from public, anon, authenticated;
grant execute on function public.report_pets_progress(jsonb) to authenticated;
grant execute on function public.pet_set_locked(uuid, boolean) to authenticated;
grant execute on function public.pet_set_name(uuid, text) to authenticated;
grant execute on function public.my_pets() to authenticated;
