-- 0056: 테마 팩 기반(docs/theme-packs-design.md). 동물·꾸미기를 팩(테마)으로 나누고 뽑기에서 팩을 고르게 한다.
--
-- 이 마이그레이션은 "기반"만 만든다: 팩은 기본 팩(base) 하나뿐이라 사용자에게 달라지는 것은 없다.
--   · packs(팩 목록·출시 시각 open_at·활성 여부·팩별 최소 앱 버전), species.pack_id, cosmetic_items.pack_id(기존 전부 'base').
--   · gacha_pull / gacha_cosmetic 에 p_pack(기본 'base')을 더한다. 인자를 안 주는 옛 앱은 기본 팩으로 그대로 동작한다.
--   · 천장(pity)은 팩별로 센다. 기본 팩은 지금 쓰는 profiles.pity / profiles.cosmetic_pity 를 그대로 쓰고(옛 앱이 그 값을 읽는다 — 이관 위험을 피한다),
--     다른 팩은 pack_pity 에 센다.
--   · 새 팩은 pack_state() 로 "이 앱이 쓸 수 있는 팩"만 알려 준다(출시 전·활성 아님·앱 버전이 낮으면 빠진다).
--
-- 조합(pet_fuse·cosmetic_fuse)의 결과 풀은 0057 에서 "열려 있는 팩"으로 제한한다.

create table public.packs (
  id                 text primary key check (id ~ '^[a-z][a-z0-9_]{1,23}$'),
  name               text    not null,
  kind               text    not null check (kind in ('base', 'theme')),
  sort               int     not null default 0,
  -- 이 시각 이후에 뽑기에 열린다(null 이면 바로). 미리 올려 두고 여는 시점만 조절한다.
  open_at            timestamptz,
  active             boolean not null default true,
  -- 이 버전보다 낮은 앱은 이 팩을 쓸 수 없다(옛 앱은 새 종을 그리지 못한다). null 이면 제한 없음.
  min_client_version text
);
alter table public.packs enable row level security;
revoke all on public.packs from public, anon, authenticated;
insert into public.packs (id, name, kind, sort) values ('base', '기본 팩', 'base', 0);

alter table public.species        add column pack_id text not null default 'base' references public.packs (id);
alter table public.cosmetic_items add column pack_id text not null default 'base' references public.packs (id);

-- 기본 팩이 아닌 팩의 천장 횟수(기본 팩은 profiles.pity / cosmetic_pity)
create table public.pack_pity (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  pack_id text not null references public.packs (id),
  kind    text not null check (kind in ('pet', 'cosmetic')),
  n       int  not null default 0 check (n >= 0),
  primary key (user_id, pack_id, kind)
);
alter table public.pack_pity enable row level security;
revoke all on public.pack_pity from public, anon, authenticated;

-- 이 팩을 지금 이 앱이 쓸 수 있는지 확인한다. 안 되면 pack_unavailable(없음·비활성·출시 전) 또는 client_outdated(앱 버전이 낮음).
create function public._pack_check(p_pack text, p_client_version text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  k public.packs;
begin
  select * into k from public.packs where id = p_pack;
  if not found or not k.active or (k.open_at is not null and k.open_at > now()) then raise exception 'pack_unavailable'; end if;
  if k.min_client_version is not null
     and (p_client_version is null or public._version_parts(p_client_version) < public._version_parts(k.min_client_version)) then
    raise exception 'client_outdated';
  end if;
end $$;
revoke all on function public._pack_check(text, text) from public, anon, authenticated;

-- 이 앱이 쓸 수 있는 팩과 내 팩별 천장 횟수. 앱의 뽑기 창이 팩 선택을 그릴 때 쓴다.
create function public.pack_state(p_client_version text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  p     public.profiles;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into p from public.profiles where user_id = v_uid;
  if not found then raise exception 'no_profile'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', k.id, 'name', k.name, 'kind', k.kind, 'sort', k.sort,
             'pity', case when k.id = 'base' then p.pity else coalesce((select n from public.pack_pity where user_id = v_uid and pack_id = k.id and kind = 'pet'), 0) end,
             'cosmetic_pity', case when k.id = 'base' then p.cosmetic_pity else coalesce((select n from public.pack_pity where user_id = v_uid and pack_id = k.id and kind = 'cosmetic'), 0) end)
           order by k.sort, k.id)
      from public.packs k
     where k.active and (k.open_at is null or k.open_at <= now())
       and (k.min_client_version is null or (p_client_version is not null and public._version_parts(p_client_version) >= public._version_parts(k.min_client_version)))
  ), '[]'::jsonb);
end $$;
revoke all on function public.pack_state(text) from public, anon, authenticated;
grant execute on function public.pack_state(text) to authenticated;

-- ---------------------------------------------------------------
-- 뽑기: 팩을 고른다. 등급 확률은 모든 팩이 같고, 등급이 정해지면 그 팩의 그 등급 안에서 뽑는다(가중치는 팩 안에서 상대적으로 쓰인다).
-- ---------------------------------------------------------------
drop function public.gacha_pull(text);
drop function public.gacha_cosmetic(text);

create function public.gacha_pull(p_client_version text default null, p_pack text default 'base') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid         uuid := auth.uid();
  v_cost        constant int := 3;
  v_pity_limit  constant int := 50;
  p             public.profiles;
  v_pity        int;
  v_force       boolean;
  v_sp          public.species;
  v_pet         uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public._require_client(p_client_version);
  perform public._pack_check(p_pack, p_client_version);

  select * into p from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;
  if p.tickets < v_cost then raise exception 'insufficient_tickets'; end if;

  v_pity := case when p_pack = 'base' then p.pity
                 else coalesce((select n from public.pack_pity where user_id = v_uid and pack_id = p_pack and kind = 'pet'), 0) end;
  -- 천장에 닿았고 그 팩에 전설이 있으면 전설 중에서만 고른다. 아니면 그 팩 전체에서 가중치대로(히든도 천장 없이 여기서만 나온다).
  v_force := v_pity >= v_pity_limit
             and exists (select 1 from public.species where pack_id = p_pack and rarity = 'legend' and gacha_weight > 0);
  select * into v_sp
    from public.species
   where gacha_weight > 0 and pack_id = p_pack
     and (not v_force or rarity = 'legend')
   order by (-ln(1.0 - random())) / gacha_weight
   limit 1;
  if not found then raise exception 'no_species_available'; end if;

  insert into public.pets (owner_id, species_id) values (v_uid, v_sp.id) returning id into v_pet;

  update public.profiles
     set tickets = tickets - v_cost,
         pity = case when p_pack <> 'base' then pity when v_sp.rarity in ('legend', 'hidden') then 0 else pity + 1 end,
         equipped_pet_id = coalesce(equipped_pet_id, v_pet)
   where user_id = v_uid;
  if p_pack <> 'base' then
    insert into public.pack_pity (user_id, pack_id, kind, n) values (v_uid, p_pack, 'pet', case when v_sp.rarity in ('legend', 'hidden') then 0 else 1 end)
    on conflict (user_id, pack_id, kind) do update set n = case when v_sp.rarity in ('legend', 'hidden') then 0 else public.pack_pity.n + 1 end;
  end if;

  insert into public.ledger (user_id, delta, reason, ref_id, currency) values (v_uid, -v_cost, 'gacha', v_pet, 'ticket');

  return jsonb_build_object('pet_id', v_pet, 'species_id', v_sp.id, 'rarity', v_sp.rarity, 'tickets', p.tickets - v_cost, 'pack', p_pack);
end $$;

create function public.gacha_cosmetic(p_client_version text default null, p_pack text default 'base') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid         uuid := auth.uid();
  v_cost        constant int := 2;
  v_pity_limit  constant int := 25;
  p             public.profiles;
  v_pity        int;
  v_total       numeric;
  v_roll        numeric;
  v_acc         numeric := 0;
  v_rarity      text;
  v_kind        text;
  v_item        text;
  v_left        text[];
  g             text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public._require_client(p_client_version);
  perform public._pack_check(p_pack, p_client_version);
  select * into p from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;
  if p.tickets < v_cost then raise exception 'insufficient_tickets'; end if;

  v_pity := case when p_pack = 'base' then p.cosmetic_pity
                 else coalesce((select n from public.pack_pity where user_id = v_uid and pack_id = p_pack and kind = 'cosmetic'), 0) end;

  -- 이 팩에서 안 가진 것이 남은 등급과 그 확률의 합(낮은 등급부터)
  select coalesce(array_agg(w.rarity order by w.ord), '{}'::text[]), coalesce(sum(w.pct), 0)
    into v_left, v_total
    from (values ('common', 50, 1), ('uncommon', 24, 2), ('rare', 15, 3), ('special', 7, 4), ('legend', 3, 5), ('hidden', 1, 6)) as w(rarity, pct, ord)
   where exists (
     select 1 from public.cosmetic_items i
      where i.gacha and i.pack_id = p_pack and i.rarity = w.rarity
        and not exists (select 1 from public.cosmetics o where o.user_id = v_uid and o.kind = i.kind and o.item_id = i.item_id));
  if v_total = 0 then raise exception 'all_collected'; end if;

  if v_pity + 1 >= v_pity_limit and 'legend' = any (v_left) then
    v_rarity := 'legend';
  else
    v_roll := random() * v_total;
    foreach g in array v_left loop
      v_acc := v_acc + case g when 'common' then 50 when 'uncommon' then 24 when 'rare' then 15 when 'special' then 7 when 'legend' then 3 else 1 end;
      if v_roll < v_acc then
        v_rarity := g;
        exit;
      end if;
    end loop;
    if v_rarity is null then v_rarity := v_left[array_length(v_left, 1)]; end if;
  end if;

  select i.kind, i.item_id into v_kind, v_item
    from public.cosmetic_items i
   where i.gacha and i.pack_id = p_pack and i.rarity = v_rarity
     and not exists (select 1 from public.cosmetics o where o.user_id = v_uid and o.kind = i.kind and o.item_id = i.item_id)
   order by random()
   limit 1;
  if not found then raise exception 'all_collected'; end if;

  insert into public.cosmetics (user_id, kind, item_id) values (v_uid, v_kind, v_item);
  update public.profiles
     set tickets = tickets - v_cost,
         cosmetic_pity = case when p_pack <> 'base' then cosmetic_pity when v_rarity in ('legend', 'hidden') then 0 else cosmetic_pity + 1 end
   where user_id = v_uid;
  if p_pack <> 'base' then
    insert into public.pack_pity (user_id, pack_id, kind, n) values (v_uid, p_pack, 'cosmetic', case when v_rarity in ('legend', 'hidden') then 0 else 1 end)
    on conflict (user_id, pack_id, kind) do update set n = case when v_rarity in ('legend', 'hidden') then 0 else public.pack_pity.n + 1 end;
  end if;
  insert into public.ledger (user_id, delta, reason, currency) values (v_uid, -v_cost, 'gacha_cosmetic', 'ticket');
  return jsonb_build_object('kind', v_kind, 'item_id', v_item, 'rarity', v_rarity, 'tickets', p.tickets - v_cost, 'pack', p_pack);
end $$;

revoke all on function public.gacha_pull(text, text) from public, anon, authenticated;
revoke all on function public.gacha_cosmetic(text, text) from public, anon, authenticated;
grant execute on function public.gacha_pull(text, text) to authenticated;
grant execute on function public.gacha_cosmetic(text, text) to authenticated;
