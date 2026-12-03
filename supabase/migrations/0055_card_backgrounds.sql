-- 0055: 프로필 카드 배경을 게임머니로 산다
--
-- 카드 배경은 기본 '밤 마을'(night, 무료)과 산 배경 도시(city)·크리스마스(christmas)·숲(forest)이다. 산 배경은 500 게임머니, 한 번 사면 계속 쓴다.
-- 고른 배경은 profiles.card_extras 의 background 칸에 둔다(카드 함수가 이미 이 칸을 읽는다).
-- set_card_extras 는 앱이 입은 모습을 올릴 때마다 card_extras 를 통째로 바꾸므로, 고른 배경이 지워지지 않게 이어 붙이도록 고친다.

alter table public.ledger drop constraint ledger_reason_check;
alter table public.ledger add constraint ledger_reason_check
  check (reason in ('welcome', 'learn', 'gacha', 'gacha_cosmetic', 'trade_buy', 'trade_sell', 'evolve', 'daily', 'import',
                    'uptime', 'care', 'level', 'gift', 'update', 'care_coin', 'achievement', 'github', 'friend_reward', 'friend_gift', 'mission',
                    'sitting_reward', 'ticket_buy', 'github_coupon', 'coupon_use', 'background_buy'));

create table public.card_backgrounds (
  user_id   uuid not null references public.profiles (user_id) on delete cascade,
  bg        text not null check (bg in ('city', 'christmas', 'forest')),
  bought_at timestamptz not null default now(),
  primary key (user_id, bg)
);
alter table public.card_backgrounds enable row level security;
revoke all on public.card_backgrounds from public, anon, authenticated;

-- 산 배경을 사려면 고른다: 값은 'night'(기본)이거나 산 배경
create function public.buy_card_background(p_bg text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_price constant int := 500;
  v_coins int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_bg is null or p_bg not in ('city', 'christmas', 'forest') then raise exception 'unknown_background'; end if;

  select coins into v_coins from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;
  if exists (select 1 from public.card_backgrounds where user_id = v_uid and bg = p_bg) then raise exception 'already_owned'; end if;
  if v_coins < v_price then raise exception 'insufficient_coins'; end if;

  update public.profiles set coins = coins - v_price where user_id = v_uid returning coins into v_coins;
  insert into public.card_backgrounds (user_id, bg) values (v_uid, p_bg);
  insert into public.ledger (user_id, delta, reason, currency) values (v_uid, -v_price, 'background_buy', 'coin');

  return jsonb_build_object('bg', p_bg, 'price', v_price, 'coins', v_coins);
end $$;

create function public.set_card_background(p_bg text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_bg is null or p_bg not in ('night', 'city', 'christmas', 'forest') then raise exception 'unknown_background'; end if;
  if p_bg <> 'night' and not exists (select 1 from public.card_backgrounds where user_id = v_uid and bg = p_bg) then
    raise exception 'not_owned';
  end if;
  update public.profiles
     set card_extras = coalesce(card_extras, '{}'::jsonb) || jsonb_build_object('background', p_bg)
   where user_id = v_uid;
  if not found then raise exception 'no_profile'; end if;
end $$;

create function public.my_card_backgrounds() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object(
    'owned', coalesce((select jsonb_agg(bg order by bought_at) from public.card_backgrounds where user_id = v_uid), '[]'::jsonb),
    'selected', coalesce((select card_extras ->> 'background' from public.profiles where user_id = v_uid), 'night'),
    'price', 500);
end $$;

revoke all on function public.buy_card_background(text) from public, anon, authenticated;
revoke all on function public.set_card_background(text) from public, anon, authenticated;
revoke all on function public.my_card_backgrounds() from public, anon, authenticated;
grant execute on function public.buy_card_background(text) to authenticated;
grant execute on function public.set_card_background(text) to authenticated;
grant execute on function public.my_card_backgrounds() to authenticated;

-- set_card_extras: 새로 쓸 때 이미 고른 배경을 이어 붙인다(함수 본문은 그대로, 마지막 갱신 줄만 바꾼다)
do $$
declare
  d text := pg_get_functiondef('public.set_card_extras(jsonb)'::regprocedure);
  n text;
begin
  n := replace(d, 'update public.profiles set card_extras = v_out where user_id = v_uid;',
    'update public.profiles set card_extras = v_out || case when card_extras ? ''background'' then jsonb_build_object(''background'', card_extras -> ''background'') else ''{}''::jsonb end where user_id = v_uid;');
  if n = d then raise exception 'set_card_extras: update line not found'; end if;
  execute n;
end $$;
