-- 0053: GitHub 기여 보상 늘리기 + 경험치 쿠폰
--
-- 1) 게임머니: 기여 1건당 2(하루 40) → 5(하루 100). 뽑기권 1장이 게임머니 100이라 하루 최대 뽑기권 1장 값이다.
-- 2) 경험치 먹이(쿠폰): 기여 3건마다 1개, 하루 10개까지. 1개 = 경험치 100(use_xp_coupon).
--    쿠폰은 성장 창에서 내 동물 중 원하는 한 마리에게 쓴다(레벨 10까지 810, 이후 한 레벨 190이라 하루 최대 10개면 경험치 1,000).
--    잔액(profiles.xp_coupons)은 원장(ledger)의 currency='coupon' 합계와 늘 같다(받을 때 +N 'github_coupon', 쓸 때 -N 'coupon_use').
-- 같은 날을 다시 읽으면 모자란 만큼만 더 준다(멱등). 규칙을 바꾸기 전에 이미 받은 날은 새 규칙과의 차이만큼 채워 준다.

alter table public.profiles add column xp_coupons int not null default 0 check (xp_coupons >= 0);

alter table public.ledger drop constraint ledger_currency_check;
alter table public.ledger add constraint ledger_currency_check check (currency in ('coin', 'ticket', 'coupon'));

alter table public.ledger drop constraint ledger_reason_check;
alter table public.ledger add constraint ledger_reason_check
  check (reason in ('welcome', 'learn', 'gacha', 'gacha_cosmetic', 'trade_buy', 'trade_sell', 'evolve', 'daily', 'import',
                    'uptime', 'care', 'level', 'gift', 'update', 'care_coin', 'achievement', 'github', 'friend_reward', 'friend_gift', 'mission',
                    'sitting_reward', 'ticket_buy', 'github_coupon', 'coupon_use'));

alter table public.commit_days add column coupons int not null default 0;

create or replace function public.grant_commit_coins(p_user uuid, p_days jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_item  jsonb;
  v_day   date;
  v_count int;
  v_want  int;
  v_have  int;
  v_add   int;
  v_cwant int;
  v_chave int;
  v_cadd  int;
  v_total int := 0;
  v_ctotal int := 0;
  v_coins int;
  v_cp    int;
begin
  if p_user is null or p_days is null or jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) > 7 then
    raise exception 'invalid_days';
  end if;
  perform 1 from public.profiles where user_id = p_user for update;
  if not found then raise exception 'no_profile'; end if;

  for v_item in select * from jsonb_array_elements(p_days) loop
    begin
      v_day := (v_item ->> 'day')::date;
      v_count := (v_item ->> 'count')::int;
    exception when others then
      raise exception 'invalid_days';
    end;
    if v_day is null or v_count is null or v_count < 0 or v_count > 100000 then raise exception 'invalid_days'; end if;
    continue when v_day > v_today or v_day < v_today - 2;

    v_want := least(v_count * 5, 100);
    v_cwant := least(v_count / 3, 10);
    select granted, coupons into v_have, v_chave from public.commit_days where user_id = p_user and day = v_day;
    v_have := coalesce(v_have, 0);
    v_chave := coalesce(v_chave, 0);
    v_add := greatest(0, v_want - v_have);
    v_cadd := greatest(0, v_cwant - v_chave);

    insert into public.commit_days (user_id, day, counted, granted, coupons) values (p_user, v_day, v_count, v_have + v_add, v_chave + v_cadd)
      on conflict (user_id, day) do update
        set counted = greatest(public.commit_days.counted, excluded.counted), granted = excluded.granted, coupons = excluded.coupons, updated_at = now();
    if v_add > 0 then
      update public.profiles set coins = coins + v_add where user_id = p_user;
      insert into public.ledger (user_id, delta, reason, currency) values (p_user, v_add, 'github', 'coin');
      v_total := v_total + v_add;
    end if;
    if v_cadd > 0 then
      update public.profiles set xp_coupons = xp_coupons + v_cadd where user_id = p_user;
      insert into public.ledger (user_id, delta, reason, currency) values (p_user, v_cadd, 'github_coupon', 'coupon');
      v_ctotal := v_ctotal + v_cadd;
    end if;
  end loop;

  select coins, xp_coupons into v_coins, v_cp from public.profiles where user_id = p_user;
  return jsonb_build_object('granted', v_total, 'coins', v_coins, 'coupons', v_ctotal, 'xp_coupons', v_cp);
end $$;

-- 경험치 쿠폰을 내 동물 한 마리에게 쓴다. 한 번에 1~100장, 경험치 상한(2,000,000)을 넘지 않는 만큼만 쓴다(남는 쿠폰은 그대로).
-- 성장 창의 먹이기와 같이, 서버가 아는 경험치에 더한다(앱이 먼저 올려 둔 값). 친구에게 맡겨 둔 키우는 동물은 안 된다.
create function public.use_xp_coupon(p_target uuid, p_count int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_per     constant int := 100;
  v_cap     constant int := 2000000;
  v_eq      uuid;
  v_have    int;
  v_xp      int;
  v_use     int;
  v_new     int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_target is null or p_count is null or p_count < 1 or p_count > 100 then raise exception 'invalid_count'; end if;

  select equipped_pet_id, xp_coupons into v_eq, v_have from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;
  select xp into v_xp from public.pets where id = p_target and owner_id = v_uid for update;
  if not found then raise exception 'not_your_pet'; end if;
  if p_target = v_eq and public._owner_is_away(v_uid) then raise exception 'pet_away'; end if;
  if v_have < p_count then raise exception 'insufficient_coupons'; end if;
  if v_xp >= v_cap then raise exception 'xp_full'; end if;

  v_use := least(p_count, ceil((v_cap - v_xp)::numeric / v_per)::int);
  v_new := least(v_cap, v_xp + v_use * v_per);
  update public.pets set xp = v_new where id = p_target;
  update public.profiles set xp_coupons = xp_coupons - v_use where user_id = v_uid;
  insert into public.ledger (user_id, delta, reason, currency) values (v_uid, -v_use, 'coupon_use', 'coupon');

  return jsonb_build_object('target_xp', v_new, 'gained', v_new - v_xp, 'used', v_use, 'xp_coupons', v_have - v_use);
end $$;

revoke all on function public.use_xp_coupon(uuid, int) from public, anon, authenticated;
grant execute on function public.use_xp_coupon(uuid, int) to authenticated;
