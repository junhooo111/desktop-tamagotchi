-- 0052: 크리스마스 이벤트 — 기간 한정 꾸미기 6종(크리스마스 트리·선물 상자·크리스마스 목도리·루돌프·산타 할아버지·크리스마스 눈사람)
--
-- 이벤트 기간(한국 시간 12-02 12:00 ~ 12-27 00:00)에 접속하면 하루에 한 번 안 가진 크리스마스 꾸미기를 하나 받는다(하루 1개씩, 6종을 모두 받을 수 있다).
-- 이 꾸미기는 뽑기에 나오지 않고(gacha=false) 사고팔거나 선물할 수 없다(tradable=false). 이벤트가 끝나면 더 받을 수 없다.
-- 받은 날은 event_gift_claims 에 적어 하루 한 번만 받게 한다. 이벤트는 game_events 에 한 번만 열리는 행으로 둔다(yearly=false).

insert into public.cosmetic_items (kind, item_id, rarity, gacha, tradable) values
  ('prop', 'xmastree', 'special', false, false),
  ('prop', 'giftbox', 'special', false, false),
  ('neck', 'candycane', 'special', false, false),
  ('prop', 'rudolf', 'special', false, false),
  ('prop', 'santaclaus', 'special', false, false),
  ('prop', 'xmassnowman', 'special', false, false);

insert into public.game_events (id, title_ko, title_en, starts_at, ends_at, mission_bonus, companion_mult, yearly) values
  ('christmas-2026', '크리스마스 선물 이벤트', 'Christmas gift event', '2026-12-02T03:00:00Z', '2026-12-26T15:00:00Z', 0, 1, false)
on conflict (id) do nothing;

create table public.event_gift_claims (
  user_id    uuid not null references public.profiles (user_id) on delete cascade,
  event_id   text not null,
  day        date not null,
  kind       text not null,
  item_id    text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id, day)
);
alter table public.event_gift_claims enable row level security;
revoke all on public.event_gift_claims from public, anon, authenticated;

-- 이벤트 선물을 받는다. 결과: granted(받았으면 true), kind·item_id(받은 꾸미기), reason('no_event' | 'already_today' | 'all_collected', 못 받았을 때)
create function public.claim_event_gift() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_event constant text := 'christmas-2026';
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_kind  text;
  v_item  text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;

  if not exists (select 1 from public.game_events e where e.id = v_event and now() >= e.starts_at and now() < e.ends_at) then
    return jsonb_build_object('granted', false, 'reason', 'no_event');
  end if;
  if exists (select 1 from public.event_gift_claims c where c.user_id = v_uid and c.event_id = v_event and c.day = v_today) then
    return jsonb_build_object('granted', false, 'reason', 'already_today');
  end if;

  select i.kind, i.item_id into v_kind, v_item
    from public.cosmetic_items i
   where i.item_id in ('xmastree', 'giftbox', 'candycane', 'rudolf', 'santaclaus', 'xmassnowman')
     and not exists (select 1 from public.cosmetics o where o.user_id = v_uid and o.kind = i.kind and o.item_id = i.item_id)
   order by random()
   limit 1;
  if not found then
    return jsonb_build_object('granted', false, 'reason', 'all_collected');
  end if;

  insert into public.cosmetics (user_id, kind, item_id) values (v_uid, v_kind, v_item);
  insert into public.event_gift_claims (user_id, event_id, day, kind, item_id) values (v_uid, v_event, v_today, v_kind, v_item);
  return jsonb_build_object('granted', true, 'kind', v_kind, 'item_id', v_item);
end $$;

revoke all on function public.claim_event_gift() from public, anon, authenticated;
grant execute on function public.claim_event_gift() to authenticated;

-- 프로필 카드가 새 꾸미기를 그리도록 set_card_extras 의 허용 목록에 넣는다(함수 본문은 0047 그대로, 목록만 늘린다)
do $$
declare
  d text := pg_get_functiondef('public.set_card_extras(jsonb)'::regprocedure);
  n text;
begin
  n := replace(d, '''rainbowscarf'', ''diamond'')', '''rainbowscarf'', ''diamond'', ''candycane'')');
  if n = d then raise exception 'set_card_extras: neck list not found'; end if;
  d := n;
  n := replace(d, '''trophy'', ''crystalball'')', '''trophy'', ''crystalball'', ''xmastree'', ''giftbox'', ''rudolf'', ''santaclaus'', ''xmassnowman'')');
  if n = d then raise exception 'set_card_extras: prop list not found'; end if;
  execute n;
end $$;
