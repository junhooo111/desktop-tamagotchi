-- 0042: 하루 단위 초기화를 한국 시간(KST, UTC+9) 자정으로 맞춘다.
--
-- 지금까지 서버는 날짜를 UTC 로 잘라서 한국 시간 오전 9시에 하루가 바뀌었다(일일 미션·친구 인사·뽑기권 선물·동행 한도·출석·게임머니 한도 등).
-- 이 파일은 그 "오늘"을 `Asia/Seoul` 기준으로 바꾼 같은 함수들을 다시 만든다(규칙은 그대로, 날짜 경계만 바뀜).
-- 바뀌는 날 하루는 경계가 어긋나서, 이미 UTC 날짜로 쌓인 오늘 기록과 새 한국 날짜가 겹치는 구간에 한도를 한 번 더 쓸 수 있다(한 번뿐이고 이후는 정상).
-- 오류 집계(report_errors)의 날짜는 운영자용 통계라 UTC 그대로 둔다.
-- 이 목록은 마이그레이션 파일들에서 함수의 마지막 정의를 찾아 자동으로 만들었다(날짜 계산 외에는 원문 그대로).

create or replace function public.report_learning(p_events jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_daily_cap constant int := 150;
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_used      int;
  v_total     int := 0;
  v_ignored   int := 0;
  v_ev        jsonb;
  v_id        uuid;
  v_kind      text;
  v_amount    int;
  v_grant     int;
  v_rows      int;
  v_coins     int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) > 50 then
    raise exception 'invalid_events';
  end if;

  -- 같은 사람의 동시 호출을 한 줄로 세워서 하루 상한 계산이 어긋나지 않게 한다.
  perform 1 from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;

  select coalesce(sum(delta), 0) into v_used
    from public.ledger
   where user_id = v_uid and reason = 'learn' and created_at >= v_day_start;

  for v_ev in select value from jsonb_array_elements(p_events) loop
    begin
      v_id := (v_ev ->> 'id')::uuid;
    exception when others then
      raise exception 'invalid_events';
    end;
    v_kind := v_ev ->> 'kind';
    v_amount := case v_kind when 'confirm' then 10 when 'quiz_bonus' then 5 when 'fixed' then 20 when 'tip' then 2 end;
    if v_amount is null then raise exception 'invalid_events'; end if;

    -- 이미 처리한 이벤트는 건너뛴다(같은 이벤트를 두 번 보내도 한 번만 인정).
    insert into public.learning_events (id, user_id, kind) values (v_id, v_uid, v_kind)
      on conflict (id) do nothing;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then
      v_ignored := v_ignored + 1;
      continue;
    end if;

    v_grant := greatest(0, least(v_amount, v_daily_cap - v_used));
    if v_grant > 0 then
      update public.profiles set coins = coins + v_grant where user_id = v_uid;
      insert into public.ledger (user_id, delta, reason, ref_id) values (v_uid, v_grant, 'learn', v_id);
      v_used := v_used + v_grant;
      v_total := v_total + v_grant;
    end if;
  end loop;

  -- 장착한 펫이 있으면 같은 양의 경험치를 준다.
  if v_total > 0 then
    update public.pets set xp = xp + v_total
     where id = (select equipped_pet_id from public.profiles where user_id = v_uid)
       and owner_id = v_uid;
  end if;

  select coins into v_coins from public.profiles where user_id = v_uid;
  return jsonb_build_object('granted', v_total, 'ignored', v_ignored, 'coins', v_coins);
end $$;

create or replace function public.claim_daily_ticket() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_got       int := 0;
  v_tickets   int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;
  if not exists (select 1 from public.ledger where user_id = v_uid and reason = 'daily' and currency = 'ticket' and created_at >= v_day_start) then
    update public.profiles set tickets = tickets + 1 where user_id = v_uid;
    insert into public.ledger (user_id, delta, reason, currency) values (v_uid, 1, 'daily', 'ticket');
    v_got := 1;
  end if;
  select tickets into v_tickets from public.profiles where user_id = v_uid;
  return jsonb_build_object('granted', v_got, 'tickets', v_tickets);
end $$;

create or replace function public.grant_tickets(p_kind text, p_amount int, p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_day_cap   int;
  v_max_each  int;
  v_used      int;
  v_grant     int;
  v_rows      int;
  v_tickets   int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_kind is null or p_key is null or char_length(p_key) not between 1 and 64 then raise exception 'invalid_grant'; end if;
  if p_amount is null or p_amount < 1 then raise exception 'invalid_grant'; end if;

  select cap, each into v_day_cap, v_max_each
    from (values ('uptime', 1, 1), ('care', 8, 1), ('level', 6, 2), ('gift', 3, 1), ('update', null, 2)) as t(kind, cap, each)
   where t.kind = p_kind;
  if not found then raise exception 'invalid_grant'; end if;
  if p_amount > v_max_each then raise exception 'invalid_grant'; end if;

  -- 같은 사람의 동시 호출을 한 줄로 세워서 하루 상한 계산이 어긋나지 않게 한다.
  perform 1 from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;

  select coalesce(sum(amount), 0) into v_used
    from public.ticket_grants where user_id = v_uid and kind = p_kind and created_at >= v_day_start;

  v_grant := case when v_day_cap is null then p_amount else greatest(0, least(p_amount, v_day_cap - v_used)) end;

  if v_grant > 0 then
    insert into public.ticket_grants (user_id, kind, key, amount) values (v_uid, p_kind, p_key, v_grant)
      on conflict do nothing;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then
      v_grant := 0; -- 이미 받은 열쇠
    else
      update public.profiles set tickets = tickets + v_grant where user_id = v_uid;
      insert into public.ledger (user_id, delta, reason, currency) values (v_uid, v_grant, p_kind, 'ticket');
    end if;
  end if;

  select tickets into v_tickets from public.profiles where user_id = v_uid;
  return jsonb_build_object('granted', v_grant, 'tickets', v_tickets);
end $$;

create or replace function public.grant_coins(p_kind text, p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_amount    int;
  v_day_cap   int;
  v_used      int;
  v_grant     int;
  v_rows      int;
  v_coins     int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_kind is null or p_key is null or char_length(p_key) not between 1 and 64 then raise exception 'invalid_grant'; end if;

  select amount, cap into v_amount, v_day_cap
    from (values ('care', 5, 100), ('achievement', 30, 300)) as t(kind, amount, cap)
   where t.kind = p_kind;
  if not found then raise exception 'invalid_grant'; end if;

  perform 1 from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;

  select coalesce(sum(amount), 0) into v_used
    from public.coin_grants where user_id = v_uid and kind = p_kind and created_at >= v_day_start;
  v_grant := greatest(0, least(v_amount, v_day_cap - v_used));

  if v_grant > 0 then
    insert into public.coin_grants (user_id, kind, key, amount) values (v_uid, p_kind, p_key, v_grant)
      on conflict do nothing;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then
      v_grant := 0;
    else
      update public.profiles set coins = coins + v_grant where user_id = v_uid;
      insert into public.ledger (user_id, delta, reason, currency) values (v_uid, v_grant, case p_kind when 'care' then 'care_coin' else 'achievement' end, 'coin');
    end if;
  end if;

  select coins into v_coins from public.profiles where user_id = v_uid;
  return jsonb_build_object('granted', v_grant, 'coins', v_coins);
end $$;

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
  v_total int := 0;
  v_coins int;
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

    v_want := least(v_count * 2, 40);
    select granted into v_have from public.commit_days where user_id = p_user and day = v_day;
    v_have := coalesce(v_have, 0);
    v_add := greatest(0, v_want - v_have);

    insert into public.commit_days (user_id, day, counted, granted) values (p_user, v_day, v_count, v_have + v_add)
      on conflict (user_id, day) do update
        set counted = greatest(public.commit_days.counted, excluded.counted), granted = excluded.granted, updated_at = now();
    if v_add > 0 then
      update public.profiles set coins = coins + v_add where user_id = p_user;
      insert into public.ledger (user_id, delta, reason, currency) values (p_user, v_add, 'github', 'coin');
      v_total := v_total + v_add;
    end if;
  end loop;

  select coins into v_coins from public.profiles where user_id = p_user;
  return jsonb_build_object('granted', v_total, 'coins', v_coins);
end $$;

create or replace function public._friend_add_xp(p_friendship uuid, p_kind text, p_key text, p_xp int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f         public.friendships;
  v_day     timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_used    int;
  v_grant   int;
  v_rows    int;
  v_old     int;
  v_new     int;
  v_lvl     int;
  v_tickets int;
  v_given   int;
  v_uid     uuid;
  v_total   int := 0;
  v_xp_now  int;
begin
  select * into f from public.friendships where id = p_friendship for update;
  if not found or f.status <> 'accepted' then return jsonb_build_object('granted', 0, 'level', 1); end if;

  select coalesce(sum(xp), 0) into v_used from public.friend_events where friendship_id = f.id and created_at >= v_day;
  v_grant := greatest(0, least(p_xp, 40 - v_used));
  if v_grant > 0 then
    insert into public.friend_events (friendship_id, kind, key, xp) values (f.id, p_kind, p_key, v_grant) on conflict do nothing;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then v_grant := 0; end if;
  end if;

  v_old := public.friend_level(f.xp);
  if v_grant > 0 then
    update public.friendships set xp = xp + v_grant where id = f.id returning xp into v_xp_now;
  else
    v_xp_now := f.xp;
  end if;
  v_new := public.friend_level(v_xp_now);

  -- 레벨이 오른 만큼(여러 단계도 가능) 보상을 한 번씩 준다
  for v_lvl in v_old + 1 .. v_new loop
    insert into public.friend_rewards (friendship_id, level) values (f.id, v_lvl) on conflict do nothing;
    get diagnostics v_rows = row_count;
    continue when v_rows = 0;
    v_tickets := public.friend_reward_tickets(v_lvl);
    for v_uid in select unnest(array[f.user_lo, f.user_hi]) loop
      select coalesce(sum(delta), 0) into v_given from public.ledger where user_id = v_uid and reason = 'friend_reward';
      if v_tickets > 0 and v_given < 100 then
        update public.profiles set tickets = tickets + least(v_tickets, 100 - v_given) where user_id = v_uid;
        insert into public.ledger (user_id, delta, reason, currency) values (v_uid, least(v_tickets, 100 - v_given), 'friend_reward', 'ticket');
        v_total := v_total + least(v_tickets, 100 - v_given);
      end if;
    end loop;
  end loop;

  return jsonb_build_object('granted', v_grant, 'level', v_new, 'leveled_up', v_new > v_old, 'tickets_each', public.friend_reward_tickets(v_new));
end $$;

create or replace function public.friend_gift_ticket(p_friendship uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_day     timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_today   text := (now() at time zone 'Asia/Seoul')::date::text;
  f         public.friendships;
  v_other   uuid;
  v_sent    int;
  v_tickets int;
  r         jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into f from public.friendships where id = p_friendship and v_uid in (user_lo, user_hi) for update;
  if not found or f.status <> 'accepted' then raise exception 'not_found'; end if;
  v_other := case when f.user_lo = v_uid then f.user_hi else f.user_lo end;

  if exists (select 1 from public.friend_events where friendship_id = f.id and kind = 'gift' and key = v_today || ':' || v_uid::text) then
    raise exception 'already_gifted';
  end if;
  select count(*) into v_sent from public.ledger where user_id = v_uid and reason = 'friend_gift' and delta < 0 and created_at >= v_day;
  if v_sent >= 3 then raise exception 'gift_limit'; end if;

  -- 두 지갑을 번호 순서로 잠가서 서로 동시에 선물해도 교착하지 않게 한다
  perform 1 from public.profiles where user_id in (v_uid, v_other) order by user_id for update;
  select tickets into v_tickets from public.profiles where user_id = v_uid;
  if v_tickets < 1 then raise exception 'insufficient_tickets'; end if;

  update public.profiles set tickets = tickets - 1 where user_id = v_uid;
  update public.profiles set tickets = tickets + 1 where user_id = v_other;
  insert into public.ledger (user_id, delta, reason, currency) values (v_uid, -1, 'friend_gift', 'ticket'), (v_other, 1, 'friend_gift', 'ticket');

  r := public._friend_add_xp(f.id, 'gift', v_today || ':' || v_uid::text, 5);
  return r || jsonb_build_object('tickets', v_tickets - 1);
end $$;

create or replace function public.friend_wave(p_friendship uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  f       public.friendships;
  v_mine  date;
  v_theirs date;
  v_xp    int;
  v_mutual boolean;
  r       jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into f from public.friendships where id = p_friendship and v_uid in (user_lo, user_hi) for update;
  if not found or f.status <> 'accepted' then raise exception 'not_found'; end if;

  v_mine := case when v_uid = f.user_lo then f.last_wave_lo else f.last_wave_hi end;
  v_theirs := case when v_uid = f.user_lo then f.last_wave_hi else f.last_wave_lo end;
  if v_mine = v_today then raise exception 'already_waved'; end if;

  if v_uid = f.user_lo then
    update public.friendships set last_wave_lo = v_today where id = f.id;
  else
    update public.friendships set last_wave_hi = v_today where id = f.id;
  end if;

  v_mutual := coalesce(v_theirs = v_today, false);
  v_xp := 3 + least(3, floor((v_today - f.accepted_at::date) / 30.0)::int) + case when v_mutual then 2 else 0 end;
  r := public._friend_add_xp(f.id, 'wave', v_today::text || ':' || v_uid::text, v_xp);
  return r || jsonb_build_object('mutual', v_mutual, 'xp_total', (select xp from public.friendships where id = f.id));
end $$;

create or replace function public.friend_gift_cosmetic(p_friendship uuid, p_kind text, p_item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  f       public.friendships;
  v_other uuid;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_sent  int;
  r       jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into f from public.friendships where id = p_friendship and v_uid in (user_lo, user_hi);
  if not found or f.status <> 'accepted' then raise exception 'not_found'; end if;
  v_other := case when f.user_lo = v_uid then f.user_hi else f.user_lo end;

  perform 1 from public.profiles where user_id in (v_uid, v_other) order by user_id for update;
  perform 1 from public.cosmetic_items where kind = p_kind and item_id = p_item and tradable;
  if not found then raise exception 'not_tradable'; end if;
  if exists (select 1 from public.cosmetic_listings where seller_id = v_uid and kind = p_kind and item_id = p_item and status = 'active') then
    raise exception 'already_listed';
  end if;
  select count(*) into v_sent from public.cosmetic_gifts where from_user = v_uid and (created_at at time zone 'Asia/Seoul')::date = v_today;
  if v_sent >= 3 then raise exception 'gift_limit'; end if;
  if exists (select 1 from public.cosmetics where user_id = v_other and kind = p_kind and item_id = p_item) then raise exception 'already_owned'; end if;

  delete from public.cosmetics where user_id = v_uid and kind = p_kind and item_id = p_item;
  if not found then raise exception 'not_yours'; end if;
  insert into public.cosmetics (user_id, kind, item_id) values (v_other, p_kind, p_item);
  insert into public.cosmetic_gifts (from_user, to_user, kind, item_id) values (v_uid, v_other, p_kind, p_item);

  r := public._friend_add_xp(f.id, 'gift_cosmetic', v_today::text || ':' || v_uid::text || ':' || p_kind || ':' || p_item, 5);
  return r;
end $$;

create or replace function public.set_card_extras(p_extras jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v         jsonb := coalesce(p_extras, '{}'::jsonb);
  v_today   date := (now() at time zone 'Asia/Seoul')::date;
  v_variant text;
  v_acc     text;
  v_neck    text;
  v_effect  text;
  v_prop    text;
  v_name    text;
  v_stage   text;
  v_species text;
  v_day     date;
  v_out     jsonb;
  num       text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if jsonb_typeof(v) <> 'object' then raise exception 'invalid_extras'; end if;

  v_variant := case when v ->> 'variant' in ('default', 'pastel', 'deep', 'mono') then v ->> 'variant' else 'default' end;
  v_acc := case when v ->> 'accessory' in ('none', 'ribbon', 'glasses', 'crown', 'wings', 'sprout', 'flower', 'partyhat', 'halo', 'cap', 'witch',
                                           'chef', 'santa', 'headband', 'antenna', 'bunnyears', 'eyepatch', 'monocle', 'star',
                                           'beret', 'beanie', 'bandana', 'cowboy', 'headphones', 'pirate', 'knight', 'devil', 'unicornhorn', 'flamecrown')
                    then v ->> 'accessory' else 'none' end;
  v_neck := case when v ->> 'neck' in ('none', 'bell', 'scarf', 'bowtie', 'pearl', 'starpendant', 'goldchain') then v ->> 'neck' else 'none' end;
  v_effect := case when v ->> 'effect' in ('none', 'sparkles', 'hearts', 'notes', 'snow', 'flameaura') then v ->> 'effect' else 'none' end;
  v_prop := case when v ->> 'prop' in ('none', 'ball', 'bone', 'fish', 'balloon', 'pot', 'butterfly', 'lantern', 'dragonegg', 'yarn', 'kite', 'snowman', 'cloud') then v ->> 'prop' else 'none' end;
  v_name := left(btrim(regexp_replace(coalesce(v ->> 'name', ''), '[[:cntrl:]<>&"]', '', 'g')), 12);
  v_stage := case when v ->> 'stage' in ('baby', 'adult', 'legend') then v ->> 'stage' else null end;
  v_species := case when v ->> 'species' in ('rabbit', 'cat', 'dog', 'turtle', 'chick', 'duck', 'fox', 'hamster', 'penguin', 'panda', 'bear',
                                              'pig', 'sheep', 'owl', 'dragon', 'azure', 'whitetiger', 'tortoise', 'phoenix', 'qilin',
                                              'otter', 'alpaca', 'parrot', 'raccoon',
                                              'redpanda', 'arcticfox', 'peacock', 'lion',
                                              'unicorn', 'kumiho', 'griffin')
                    then v ->> 'species' else null end;

  -- 보낸 날(UTC). 어제~내일 안이 아니면 오늘로 본다(연속일이 얼마나 최신인지 카드가 판단하는 데 쓴다).
  begin
    v_day := (v ->> 'day')::date;
  exception when others then
    v_day := v_today;
  end;
  if v_day is null or v_day < v_today - 1 or v_day > v_today + 1 then v_day := v_today; end if;

  v_out := jsonb_build_object(
    'variant', v_variant,
    'accessory', v_acc,
    'neck', v_neck,
    'effect', v_effect,
    'prop', v_prop,
    'day', v_day::text,
    'streak', 0, 'fixes', 0, 'quiz', 0, 'rules', 0, 'tips', 0, 'badges', 0
  );
  if v_name <> '' then v_out := v_out || jsonb_build_object('name', v_name); end if;
  if v_stage is not null then v_out := v_out || jsonb_build_object('stage', v_stage); end if;
  if v_species is not null then v_out := v_out || jsonb_build_object('species', v_species); end if;

  -- 숫자: 숫자가 아니면 0, 범위를 넘으면 한계값
  for num in select unnest(array['streak', 'fixes', 'quiz', 'rules', 'tips', 'badges']) loop
    if jsonb_typeof(v -> num) = 'number' then
      v_out := jsonb_set(v_out, array[num], to_jsonb(least(case num when 'rules' then 50 when 'tips' then 200 when 'badges' then 50 else 100000 end,
                                                             greatest(0, floor((v ->> num)::numeric)::int))));
    end if;
  end loop;

  update public.profiles set card_extras = v_out where user_id = v_uid;
  if not found then raise exception 'no_profile'; end if;
end $$;

create or replace function public.friends_list() returns table (
  friendship_id uuid, friend_id uuid, login text, avatar_url text, status text, xp int, level int, next_xp int,
  since timestamptz, waved_today boolean, they_waved_today boolean, species_id text, pet_xp int, companion_hours int
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return query
    select f.id,
           o.user_id,
           o.github_login,
           o.avatar_url,
           case when f.status = 'accepted' then 'friend' when f.requested_by = v_uid then 'outgoing' else 'incoming' end,
           f.xp,
           public.friend_level(f.xp),
           public.friend_next_xp(f.xp),
           coalesce(f.accepted_at, f.created_at),
           coalesce((case when v_uid = f.user_lo then f.last_wave_lo else f.last_wave_hi end) = v_today, false),
           coalesce((case when v_uid = f.user_lo then f.last_wave_hi else f.last_wave_lo end) = v_today, false),
           pet.species_id,
           pet.xp,
           f.companion_ticks
      from public.friendships f
      join public.profiles o on o.user_id = case when f.user_lo = v_uid then f.user_hi else f.user_lo end
      left join lateral (
        select t.species_id, t.xp from public.pets t where t.owner_id = o.user_id
         order by (t.id = o.equipped_pet_id) desc, t.xp desc, t.created_at limit 1
      ) pet on f.status = 'accepted'
     where v_uid in (f.user_lo, f.user_hi)
     order by (f.status = 'accepted') desc, f.xp desc, o.github_login;
end $$;

create or replace function public.mission_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := (now() at time zone 'Asia/Seoul')::date;
  m        public.daily_missions;
  v_streak int;
  v_last   date;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into m from public.daily_missions where user_id = v_uid and day = v_today;
  if not found then m := (v_uid, v_today, 0, 0, 0, 0, false); end if;
  select mission_streak, mission_last into v_streak, v_last from public.profiles where user_id = v_uid;
  -- 어제도 못 채웠으면 연속이 끊긴 것으로 보여 준다
  if v_last is null or v_last < v_today - 1 then v_streak := 0; end if;
  return public._mission_json(m, v_streak, 0);
end $$;

create or replace function public.companion_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_friend uuid;
  v_fs     uuid;
  v_bucket bigint := floor(extract(epoch from now()) / 3600)::bigint;
  v_day    timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_today  int;
  v_rows   int;
  v_has    boolean;
  v_mult   int;
  v_xp     int;
  r        jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select companion_friend into v_friend from public.profiles where user_id = v_uid;
  if v_friend is null then return jsonb_build_object('granted', false, 'pet_xp', 0); end if;

  select f.id into v_fs from public.friendships f
   where f.status = 'accepted' and f.user_lo = least(v_uid, v_friend) and f.user_hi = greatest(v_uid, v_friend);
  select exists (select 1 from public.pets where owner_id = v_friend) into v_has;
  if v_fs is null or not v_has then return jsonb_build_object('granted', false, 'pet_xp', 0); end if;

  select count(*) into v_today from public.companion_ticks where viewer_id = v_uid and created_at >= v_day;
  if v_today >= 6 then return jsonb_build_object('granted', false, 'pet_xp', 0, 'reason', 'daily_limit'); end if;

  insert into public.companion_ticks (viewer_id, bucket) values (v_uid, v_bucket) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return jsonb_build_object('granted', false, 'pet_xp', 0, 'reason', 'already'); end if;

  select coalesce(max(companion_mult), 1)::int into v_mult from public.active_events();
  v_xp := 6 * v_mult;
  r := public._friend_add_xp(v_fs, 'companion', v_uid::text || ':' || v_bucket::text, 3);
  update public.friendships set companion_ticks = companion_ticks + 1 where id = v_fs;
  insert into public.companion_pending (user_id, xp) values (v_friend, v_xp)
    on conflict (user_id) do update set xp = public.companion_pending.xp + v_xp;
  return jsonb_build_object('granted', true, 'pet_xp', v_xp, 'friendship_xp', coalesce((r ->> 'granted')::int, 0), 'level', r -> 'level', 'leveled_up', coalesce((r ->> 'leveled_up')::boolean, false));
end $$;

create or replace function public.mission_report(p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := (now() at time zone 'Asia/Seoul')::date;
  m        public.daily_missions;
  v_streak int;
  v_last   date;
  v_reward int := 0;
  v_bonus  int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_kind not in ('pet', 'care', 'learn', 'social') then raise exception 'invalid_kind'; end if;

  insert into public.daily_missions (user_id, day) values (v_uid, v_today) on conflict do nothing;
  select * into m from public.daily_missions where user_id = v_uid and day = v_today for update;

  update public.daily_missions set
    pet    = case when p_kind = 'pet'    then least(3, pet + 1)    else pet end,
    care   = case when p_kind = 'care'   then least(5, care + 1)   else care end,
    learn  = case when p_kind = 'learn'  then least(1, learn + 1)  else learn end,
    social = case when p_kind = 'social' then least(1, social + 1) else social end
   where user_id = v_uid and day = v_today
   returning * into m;

  select mission_streak, mission_last into v_streak, v_last from public.profiles where user_id = v_uid for update;
  if v_last is null or v_last < v_today - 1 then v_streak := 0; end if;

  if not m.completed and m.pet >= 3 and m.care >= 5 and m.learn >= 1 and m.social >= 1 then
    v_streak := v_streak + 1;
    v_reward := 1 + case when v_streak = 3 then 1 when v_streak = 7 then 2 when v_streak >= 14 and v_streak % 7 = 0 then 3 else 0 end;
    select coalesce(sum(mission_bonus), 0)::int into v_bonus from public.active_events();
    v_reward := v_reward + v_bonus;
    update public.daily_missions set completed = true where user_id = v_uid and day = v_today returning * into m;
    update public.profiles set tickets = tickets + v_reward, mission_streak = v_streak, mission_last = v_today where user_id = v_uid;
    insert into public.ledger (user_id, delta, reason, currency) values (v_uid, v_reward, 'mission', 'ticket');
  end if;
  return public._mission_json(m, v_streak, v_reward);
end $$;

create or replace function public._sitting_pay_reward(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s       public.pet_sittings;
  v_end   timestamptz;
  v_today int;
  v_day   timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
begin
  select * into s from public.pet_sittings where id = p_id for update;
  if not found or s.reward_paid or s.status not in ('active', 'ended') or s.started_at is null then return false; end if;
  v_end := coalesce(s.ended_at, now());
  if v_end - s.started_at < interval '6 hours' or s.care_count < 3 then return false; end if;
  if exists (select 1 from public.pet_sittings o where o.owner_id = s.owner_id and o.sitter_id = s.sitter_id and o.id <> s.id
                and o.reward_paid and o.reward_at > now() - interval '7 days') then return false; end if;
  select count(*) into v_today from public.ledger where user_id = s.sitter_id and reason = 'sitting_reward' and delta > 0 and created_at >= v_day;
  if v_today >= 2 then return false; end if;
  update public.profiles set tickets = tickets + 1 where user_id = s.sitter_id;
  insert into public.ledger (user_id, delta, reason, currency) values (s.sitter_id, 1, 'sitting_reward', 'ticket');
  update public.pet_sittings set reward_paid = true, reward_at = now() where id = s.id;
  perform public._sitting_event(s.id, s.sitter_id, 'reward');
  return true;
end $$;

create or replace function public.sitting_care(p_id uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_day   timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  s       public.pet_sittings;
  st      jsonb;
  v_h     numeric; v_p numeric; v_c numeric;
  v_xp    int;
  v_last  timestamptz;
  v_today int;
  v_used  int;
  v_grant int;
  v_care  bigint;
  v_fr    jsonb := '{}'::jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_kind not in ('touch', 'feed', 'play', 'wash') then raise exception 'bad_kind'; end if;
  select * into s from public.pet_sittings where id = p_id and sitter_id = v_uid for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> 'active' then raise exception 'not_active'; end if;
  if not exists (select 1 from public.friendships where id = s.friendship_id and status = 'accepted') then raise exception 'not_friends'; end if;

  select max(created_at) into v_last from public.pet_sitting_cares where sitting_id = s.id and kind = p_kind;
  if p_kind = 'touch' and v_last is not null and now() - v_last < interval '30 seconds' then raise exception 'care_too_fast'; end if;
  if v_last is not null and now() - v_last < interval '20 seconds' then raise exception 'care_too_fast'; end if;
  select count(*) into v_today from public.pet_sitting_cares where sitting_id = s.id and created_at >= v_day;
  if v_today >= 60 then raise exception 'daily_care_limit'; end if;

  st := public._sitting_decay(s.state, s.as_of);
  v_h := (st ->> 'hunger')::numeric;
  v_p := (st ->> 'happiness')::numeric;
  v_c := (st ->> 'clean')::numeric;

  if p_kind = 'touch' then
    v_p := least(100, v_p + 3); v_xp := 1;
  elsif p_kind = 'feed' then
    if v_h >= 90 then raise exception 'already_full'; end if;
    v_h := least(100, v_h + 30); v_xp := 5;
  elsif p_kind = 'play' then
    if v_h < 15 then raise exception 'too_hungry'; end if;
    v_p := least(100, v_p + 25); v_h := greatest(0, v_h - 5); v_xp := 8;
  else
    if v_c >= 90 then raise exception 'already_clean'; end if;
    v_c := 100; v_p := least(100, v_p + 5); v_xp := 4;
  end if;

  update public.pet_sittings
     set state = st || jsonb_build_object('hunger', round(v_h, 2), 'happiness', round(v_p, 2), 'clean', round(v_c, 2),
                                          'xp_gained', (st ->> 'xp_gained')::int + v_xp),
         as_of = now(), care_count = care_count + 1
   where id = s.id returning * into s;

  -- 돌보미 보상: 펫 경험치(하루 40까지)와 친구 친밀도
  select coalesce(sum(sitter_xp), 0) into v_used from public.pet_sitting_cares where sitter_id = v_uid and created_at >= v_day;
  v_grant := greatest(0, least(3, 40 - v_used));
  insert into public.pet_sitting_cares (sitting_id, sitter_id, kind, sitter_xp) values (s.id, v_uid, p_kind, v_grant) returning id into v_care;
  if s.friendship_id is not null then
    v_fr := public._friend_add_xp(s.friendship_id, 'sitting', 'sitting:' || v_care::text, 2);
  end if;
  perform public._sitting_event(s.id, s.owner_id, 'care');
  return jsonb_build_object('ok', true, 'sitting', public._sitting_view(s, v_uid), 'sitter_xp', v_grant, 'friend', v_fr);
end $$;
