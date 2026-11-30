-- 0037: 펫 맡아주기(1단계: 서버). 설계는 docs/pet-sitting-design.md.
--
-- 친구가 오래 펫을 못 돌볼 때 다른 친구가 대신 돌본다. 맡긴 동안만 펫 상태의 원본이 서버에 있고,
-- 상태는 읽을 때마다 흐른 시간만큼 줄여서 계산한다(지연 계산. 앱의 shared/pet.ts 와 같은 상수).
--   주인(owner): 펫을 맡긴 사람 / 돌보미(sitter): 대신 돌보는 사람. 누가 먼저 요청해도 되고 상대가 수락하면 시작한다.
--   기간은 정하지 않는다. 주인이 데려오거나 돌보미가 그만두면 끝난다(30일이 넘으면 정리용으로 자동 종료).
--   돌보미에게는 레벨과 상태만 보인다(이름·종·꾸미기는 보이지 않는다).
--   돌보미 이득: 돌볼 때마다 돌보미 펫 경험치(하루 40까지)·친구 친밀도, 6시간 이상 이어 가면 뽑기권 1장.
--
-- 이 파일이 새로 만드는 것
--   표 pet_sittings · pet_sitting_cares · sitting_events(실시간 알림용, 민감한 값 없음)
--   함수 sitting_request / sitting_state_push / sitting_respond / sitting_cancel / sitting_state / sitting_care /
--        sitting_reward_claim / sitting_end / sitting_ack / my_sittings
-- 기존 표에 더하는 것: ledger 이유 'sitting_reward', friend_events 종류 'sitting'

alter table public.ledger drop constraint ledger_reason_check;
alter table public.ledger add constraint ledger_reason_check
  check (reason in ('welcome', 'learn', 'gacha', 'gacha_cosmetic', 'trade_buy', 'trade_sell', 'evolve', 'daily', 'import',
                    'uptime', 'care', 'level', 'gift', 'update', 'care_coin', 'achievement', 'github', 'friend_reward', 'friend_gift', 'mission',
                    'sitting_reward'));

alter table public.friend_events drop constraint friend_events_kind_check;
alter table public.friend_events add constraint friend_events_kind_check check (kind in ('wave', 'trade', 'gift', 'gift_cosmetic', 'companion', 'sitting'));

-- ---------------------------------------------------------------
-- 맡김
-- ---------------------------------------------------------------
create table public.pet_sittings (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles (user_id) on delete cascade,
  sitter_id     uuid not null references public.profiles (user_id) on delete cascade,
  -- 친구를 끊어도 맡긴 펫의 상태는 잃지 않는다(주인이 데려올 수 있어야 한다). 끊긴 뒤에는 돌보미가 돌볼 수 없다.
  friendship_id uuid references public.friendships (id) on delete set null,
  initiator     text not null check (initiator in ('owner', 'sitter')),
  status        text not null default 'requested' check (status in ('requested', 'active', 'ended', 'declined', 'cancelled', 'expired')),
  -- { hunger, happiness, clean, species_id, xp, xp_gained, last_touch_ms }: as_of 시각의 값. 읽을 때 흐른 시간만큼 줄인다.
  state         jsonb,
  as_of         timestamptz,
  requested_at  timestamptz not null default now(),
  started_at    timestamptz,
  ended_at      timestamptz,
  end_reason    text check (end_reason in ('owner_recalled', 'sitter_left', 'cleanup')),
  care_count    int not null default 0 check (care_count >= 0),
  reward_paid   boolean not null default false,
  reward_at     timestamptz,
  -- 주인 앱이 끝난 맡김의 결과를 로컬 펫에 합쳤는지(여러 PC 가 있어도 한 번만 합친다)
  owner_applied boolean not null default false,
  check (owner_id <> sitter_id)
);
-- 한 주인의 펫은 한 번에 한 명에게만(요청 중이거나 맡기는 중인 건 하나)
create unique index pet_sittings_one_open_per_owner on public.pet_sittings (owner_id) where status in ('requested', 'active');
create index pet_sittings_sitter_idx on public.pet_sittings (sitter_id, status);
create index pet_sittings_pair_idx on public.pet_sittings (owner_id, sitter_id, requested_at desc);
alter table public.pet_sittings enable row level security;
revoke all on public.pet_sittings from public, anon, authenticated;

-- 돌봄 기록(하루 한도·연타 차단·보상 조건에 쓴다)
create table public.pet_sitting_cares (
  id         bigint generated always as identity primary key,
  sitting_id uuid not null references public.pet_sittings (id) on delete cascade,
  sitter_id  uuid not null references public.profiles (user_id) on delete cascade,
  kind       text not null check (kind in ('touch', 'feed', 'play', 'wash')),
  sitter_xp  int not null default 0 check (sitter_xp >= 0),
  created_at timestamptz not null default now()
);
create index pet_sitting_cares_sitting_idx on public.pet_sitting_cares (sitting_id, kind, created_at desc);
create index pet_sitting_cares_sitter_idx on public.pet_sitting_cares (sitter_id, created_at);
alter table public.pet_sitting_cares enable row level security;
revoke all on public.pet_sitting_cares from public, anon, authenticated;

-- 실시간 알림용 사건: 받는 사람만 자기 것을 읽는다. 상태·종 같은 값은 담지 않고 "무슨 일이 있었는지"만 담는다.
-- 앱은 이 사건을 받으면 sitting_state / my_sittings 를 불러 새 값을 읽는다(실시간 구독은 4단계에서 붙인다).
create table public.sitting_events (
  id         bigint generated always as identity primary key,
  sitting_id uuid not null references public.pet_sittings (id) on delete cascade,
  to_user    uuid not null references public.profiles (user_id) on delete cascade,
  kind       text not null check (kind in ('requested', 'accepted', 'declined', 'cancelled', 'care', 'ended', 'reward')),
  created_at timestamptz not null default now()
);
create index sitting_events_to_idx on public.sitting_events (to_user, id desc);
alter table public.sitting_events enable row level security;
revoke all on public.sitting_events from public, anon, authenticated;
grant select on public.sitting_events to authenticated;
create policy sitting_events_read_own on public.sitting_events for select to authenticated using (to_user = auth.uid());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.sitting_events;
  end if;
end $$;

-- ---------------------------------------------------------------
-- 안쪽 도우미(밖에서는 못 부른다)
-- ---------------------------------------------------------------

-- 앱(shared/pet.ts)과 같은 값: 배부름 6분·기분 10분·청결 12분에 1씩 줄어든다. 알(경험치 20 미만)은 맡길 수 없다.
create function public._sitting_decay(p_state jsonb, p_as_of timestamptz) returns jsonb
language sql stable set search_path = '' as $$
  with m as (select greatest(0, extract(epoch from (now() - p_as_of)) / 60.0) as minutes)
  select p_state || jsonb_build_object(
    'hunger',    round(greatest(0, (p_state ->> 'hunger')::numeric    - m.minutes / 6.0), 2),
    'happiness', round(greatest(0, (p_state ->> 'happiness')::numeric - m.minutes / 10.0), 2),
    'clean',     round(greatest(0, (p_state ->> 'clean')::numeric     - m.minutes / 12.0), 2)
  ) from m
$$;

-- 앱이 보낸 펫 상태를 검사해서 서버가 쓰는 모양으로 만든다.
create function public._sitting_clean_state(p_state jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_h numeric; v_p numeric; v_c numeric; v_xp numeric; v_sp text;
begin
  if jsonb_typeof(p_state) is distinct from 'object' then raise exception 'bad_state'; end if;
  if jsonb_typeof(p_state -> 'hunger') is distinct from 'number' or jsonb_typeof(p_state -> 'happiness') is distinct from 'number'
     or jsonb_typeof(p_state -> 'clean') is distinct from 'number' or jsonb_typeof(p_state -> 'xp') is distinct from 'number'
     or jsonb_typeof(p_state -> 'species_id') is distinct from 'string' then
    raise exception 'bad_state';
  end if;
  v_h := (p_state ->> 'hunger')::numeric;
  v_p := (p_state ->> 'happiness')::numeric;
  v_c := (p_state ->> 'clean')::numeric;
  v_xp := (p_state ->> 'xp')::numeric;
  v_sp := p_state ->> 'species_id';
  if v_h not between 0 and 100 or v_p not between 0 and 100 or v_c not between 0 and 100 or v_xp not between 0 and 2000000 then
    raise exception 'bad_state';
  end if;
  if not exists (select 1 from public.species where id = v_sp) then raise exception 'bad_state'; end if;
  if floor(v_xp) < 20 then raise exception 'egg_not_allowed'; end if;
  return jsonb_build_object('hunger', round(v_h, 2), 'happiness', round(v_p, 2), 'clean', round(v_c, 2),
                            'species_id', v_sp, 'xp', floor(v_xp)::int, 'xp_gained', 0, 'last_touch_ms', 0);
end $$;

-- 보는 사람에 맞춘 모양. 돌보미에게는 레벨과 상태만(이름·종·꾸미기 없음), 주인에게는 종과 돌보미 이름도 준다.
create function public._sitting_view(s public.pet_sittings, p_viewer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_role  text := case when s.owner_id = p_viewer then 'owner' else 'sitter' end;
  v_state jsonb;
  v_xp    int;
  r       jsonb;
begin
  r := jsonb_build_object(
    'id', s.id, 'status', s.status, 'role', v_role, 'initiator', s.initiator,
    'requested_at', s.requested_at, 'started_at', s.started_at, 'ended_at', s.ended_at,
    'care_count', s.care_count, 'reward_paid', s.reward_paid, 'end_reason', s.end_reason
  );
  if s.state is not null then
    -- 맡기는 중이면 지금 시각까지 줄여서, 끝났으면 끝난 시각의 값 그대로
    v_state := case when s.status = 'active' then public._sitting_decay(s.state, s.as_of) else s.state end;
    v_xp := (v_state ->> 'xp')::int + (v_state ->> 'xp_gained')::int;
    r := r || jsonb_build_object('hunger', v_state -> 'hunger', 'happiness', v_state -> 'happiness', 'clean', v_state -> 'clean',
                                 'level', 1 + floor(sqrt(v_xp / 10.0))::int);
  end if;
  if v_role = 'owner' then
    r := r || jsonb_build_object('sitter_login', (select github_login from public.profiles where user_id = s.sitter_id),
                                 'owner_applied', s.owner_applied);
    if v_state is not null then
      r := r || jsonb_build_object('species_id', v_state -> 'species_id', 'xp', v_xp, 'xp_gained', v_state -> 'xp_gained');
    end if;
  else
    r := r || jsonb_build_object('owner_login', (select github_login from public.profiles where user_id = s.owner_id));
  end if;
  return r;
end $$;

create function public._sitting_event(p_sitting uuid, p_to uuid, p_kind text) returns void
language sql security definer set search_path = '' as $$
  insert into public.sitting_events (sitting_id, to_user, kind) values (p_sitting, p_to, p_kind)
$$;

-- 오래된 요청은 만료로, 30일이 넘은 맡김은 정리용으로 끝낸다(읽는 함수들이 먼저 부른다).
create function public._sitting_housekeeping() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.pet_sittings set status = 'expired' where status = 'requested' and requested_at < now() - interval '24 hours';
  update public.pet_sittings
     set status = 'ended', ended_at = now(), end_reason = 'cleanup', state = public._sitting_decay(state, as_of), as_of = now()
   where status = 'active' and started_at < now() - interval '30 days';
end $$;

-- 보상 조건을 채웠으면 돌보미에게 뽑기권 1장을 준다(맡김마다 한 번). 지급했으면 true.
--   6시간 이상 이어 갔고, 그동안 돌봄이 3번 이상 / 같은 주인–돌보미 쌍은 7일에 한 번 / 돌보미 하루 2장까지
create function public._sitting_pay_reward(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s       public.pet_sittings;
  v_end   timestamptz;
  v_today int;
  v_day   timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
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

-- ---------------------------------------------------------------
-- 요청: p_as = 내가 주인('owner')으로서 부탁하는지, 돌보미('sitter')로서 제안하는지.
-- 주인이 요청할 때는 지금 펫 상태(p_state)를 함께 보낸다.
-- ---------------------------------------------------------------
create function public.sitting_request(p_friendship uuid, p_as text, p_state jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  f       public.friendships;
  v_other uuid;
  s       public.pet_sittings;
  v_owner uuid;
  v_sitter uuid;
  v_state jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_as not in ('owner', 'sitter') then raise exception 'bad_role'; end if;
  perform public._sitting_housekeeping();
  select * into f from public.friendships where id = p_friendship and v_uid in (user_lo, user_hi);
  if not found or f.status <> 'accepted' then raise exception 'not_friends'; end if;
  v_other := case when f.user_lo = v_uid then f.user_hi else f.user_lo end;
  v_owner := case when p_as = 'owner' then v_uid else v_other end;
  v_sitter := case when p_as = 'owner' then v_other else v_uid end;

  if p_as = 'owner' then
    v_state := public._sitting_clean_state(p_state);
  end if;
  if exists (select 1 from public.pet_sittings where owner_id = v_owner and status in ('requested', 'active')) then
    raise exception 'already_sitting';
  end if;
  -- 거절당한 지 24시간이 안 지났으면 같은 상대에게 다시 요청하지 못한다
  if exists (select 1 from public.pet_sittings where owner_id = v_owner and sitter_id = v_sitter and status = 'declined' and requested_at > now() - interval '24 hours') then
    raise exception 'declined_recently';
  end if;

  insert into public.pet_sittings (owner_id, sitter_id, friendship_id, initiator, state, as_of)
  values (v_owner, v_sitter, f.id, p_as, v_state, case when v_state is null then null else now() end)
  returning * into s;
  perform public._sitting_event(s.id, v_other, 'requested');
  return public._sitting_view(s, v_uid);
end $$;

-- 요청이 수락되기 전에 주인이 최신 상태로 고쳐 보낸다(그사이 밥을 줬을 수 있어서). 요청 중일 때만, 주인만.
create function public.sitting_state_push(p_id uuid, p_state jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s     public.pet_sittings;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into s from public.pet_sittings where id = p_id and owner_id = v_uid for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> 'requested' then raise exception 'not_requested'; end if;
  update public.pet_sittings set state = public._sitting_clean_state(p_state), as_of = now() where id = s.id returning * into s;
  return public._sitting_view(s, v_uid);
end $$;

-- 수락 또는 거절: 요청을 낸 사람의 상대만. 주인이 수락할 때는 지금 펫 상태(p_state)를 함께 보낸다(돌보미가 제안한 요청일 때 필수).
create function public.sitting_respond(p_id uuid, p_accept boolean, p_state jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s     public.pet_sittings;
  v_other uuid;
  v_active int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public._sitting_housekeeping();
  select * into s from public.pet_sittings where id = p_id and v_uid in (owner_id, sitter_id) for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> 'requested' then raise exception 'not_requested'; end if;
  -- 요청을 낸 쪽은 응답할 수 없다(취소는 sitting_cancel)
  if (s.initiator = 'owner' and v_uid = s.owner_id) or (s.initiator = 'sitter' and v_uid = s.sitter_id) then raise exception 'not_responder'; end if;
  v_other := case when v_uid = s.owner_id then s.sitter_id else s.owner_id end;

  if not p_accept then
    update public.pet_sittings set status = 'declined' where id = s.id returning * into s;
    perform public._sitting_event(s.id, v_other, 'declined');
    return public._sitting_view(s, v_uid);
  end if;

  if not exists (select 1 from public.friendships where id = s.friendship_id and status = 'accepted') then raise exception 'not_friends'; end if;
  select count(*) into v_active from public.pet_sittings where sitter_id = s.sitter_id and status = 'active';
  if v_active >= 3 then raise exception 'sitter_limit'; end if;
  -- 돌보미가 제안한 요청을 주인이 수락하면 그 순간의 상태를 받는다. 주인이 부탁한 요청은 보내 둔 상태에서 시작한다.
  if s.initiator = 'sitter' then
    update public.pet_sittings set state = public._sitting_clean_state(p_state), as_of = now() where id = s.id returning * into s;
  end if; -- 주인이 부탁한 요청에서 돌보미가 보낸 p_state 는 무시한다(돌보미는 상태를 바꿀 수 없다)
  update public.pet_sittings set status = 'active', started_at = now(), as_of = coalesce(as_of, now()) where id = s.id returning * into s;
  perform public._sitting_event(s.id, v_other, 'accepted');
  return public._sitting_view(s, v_uid);
end $$;

-- 요청을 낸 쪽이 응답 전에 거둔다.
create function public.sitting_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s     public.pet_sittings;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into s from public.pet_sittings where id = p_id and v_uid in (owner_id, sitter_id) for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> 'requested' then raise exception 'not_requested'; end if;
  if not ((s.initiator = 'owner' and v_uid = s.owner_id) or (s.initiator = 'sitter' and v_uid = s.sitter_id)) then raise exception 'not_initiator'; end if;
  update public.pet_sittings set status = 'cancelled' where id = s.id returning * into s;
  perform public._sitting_event(s.id, case when v_uid = s.owner_id then s.sitter_id else s.owner_id end, 'cancelled');
  return public._sitting_view(s, v_uid);
end $$;

-- 지금 상태(당사자만). 돌보미에게는 레벨·상태만 보인다.
create function public.sitting_state(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s     public.pet_sittings;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public._sitting_housekeeping();
  select * into s from public.pet_sittings where id = p_id and v_uid in (owner_id, sitter_id);
  if not found then raise exception 'not_found'; end if;
  return public._sitting_view(s, v_uid);
end $$;

-- ---------------------------------------------------------------
-- 돌보기(돌보미만, 맡기는 중일 때): 쓰다듬기·밥·놀기·씻기. 규칙은 앱(shared/pet.ts)과 같다.
--   쓰다듬기: 30초에 한 번, 기분 +3, 경험치 +1 / 밥: 배부름 90 미만일 때 +30, 경험치 +5
--   놀기: 배부름 15 이상일 때 기분 +25·배부름 -5, 경험치 +8 / 씻기: 청결 90 미만일 때 100, 기분 +5, 경험치 +4
-- 같은 종류를 20초 안에 다시 못 하고, 한 맡김에 하루 60번까지. 돌볼 때마다 돌보미 펫 경험치 +3(하루 40까지)과 친밀도 +2.
-- ---------------------------------------------------------------
create function public.sitting_care(p_id uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_day   timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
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

-- 돌보미가 6시간 이상 이어 가는 중에 뽑기권을 받아 간다(조건은 _sitting_pay_reward). 받았으면 paid = true.
create function public.sitting_reward_claim(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_paid boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.pet_sittings where id = p_id and sitter_id = v_uid) then raise exception 'not_found'; end if;
  v_paid := public._sitting_pay_reward(p_id);
  return jsonb_build_object('paid', v_paid, 'tickets', (select tickets from public.profiles where user_id = v_uid));
end $$;

-- 끝낸다: 주인은 데려오기, 돌보미는 그만두기. 조건을 채운 맡김이면 돌보미 보상이 함께 지급된다.
create function public.sitting_end(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s     public.pet_sittings;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into s from public.pet_sittings where id = p_id and v_uid in (owner_id, sitter_id) for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> 'active' then raise exception 'not_active'; end if;
  update public.pet_sittings
     set status = 'ended', ended_at = now(), state = public._sitting_decay(state, as_of), as_of = now(),
         end_reason = case when v_uid = owner_id then 'owner_recalled' else 'sitter_left' end
   where id = s.id returning * into s;
  perform public._sitting_pay_reward(s.id);
  perform public._sitting_event(s.id, case when v_uid = s.owner_id then s.sitter_id else s.owner_id end, 'ended');
  select * into s from public.pet_sittings where id = s.id;
  return public._sitting_view(s, v_uid);
end $$;

-- 주인 앱이 끝난 맡김의 결과를 로컬 펫에 합친 뒤 알린다. 처음 한 번만 first = true (여러 PC 가 있어도 한 번만 합치게).
create function public.sitting_ack(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  s       public.pet_sittings;
  v_first boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into s from public.pet_sittings where id = p_id and owner_id = v_uid for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> 'ended' then raise exception 'not_ended'; end if;
  v_first := not s.owner_applied;
  if v_first then update public.pet_sittings set owner_applied = true where id = s.id returning * into s; end if;
  return jsonb_build_object('first', v_first, 'sitting', public._sitting_view(s, v_uid));
end $$;

-- 내 맡김 목록: 요청 중·맡기는 중, 아직 합치지 않은 끝난 맡김(주인), 최근 7일 안에 끝난 것.
create function public.my_sittings() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r     jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public._sitting_housekeeping();
  select coalesce(jsonb_agg(public._sitting_view(s, v_uid) order by s.requested_at desc), '[]'::jsonb) into r
    from public.pet_sittings s
   where v_uid in (s.owner_id, s.sitter_id)
     and (s.status in ('requested', 'active')
          or (s.status = 'ended' and (s.ended_at > now() - interval '7 days' or (s.owner_id = v_uid and not s.owner_applied))));
  return r;
end $$;

-- ---------------------------------------------------------------
-- 권한: 안쪽 도우미는 아무도 못 부르고, 바깥 함수는 로그인한 사용자만 부른다.
-- ---------------------------------------------------------------
revoke all on function public._sitting_decay(jsonb, timestamptz)         from public, anon, authenticated;
revoke all on function public._sitting_clean_state(jsonb)                from public, anon, authenticated;
revoke all on function public._sitting_view(public.pet_sittings, uuid)   from public, anon, authenticated;
revoke all on function public._sitting_event(uuid, uuid, text)           from public, anon, authenticated;
revoke all on function public._sitting_housekeeping()                    from public, anon, authenticated;
revoke all on function public._sitting_pay_reward(uuid)                  from public, anon, authenticated;
revoke all on function public.sitting_request(uuid, text, jsonb)         from public, anon, authenticated;
revoke all on function public.sitting_state_push(uuid, jsonb)            from public, anon, authenticated;
revoke all on function public.sitting_respond(uuid, boolean, jsonb)      from public, anon, authenticated;
revoke all on function public.sitting_cancel(uuid)                       from public, anon, authenticated;
revoke all on function public.sitting_state(uuid)                        from public, anon, authenticated;
revoke all on function public.sitting_care(uuid, text)                   from public, anon, authenticated;
revoke all on function public.sitting_reward_claim(uuid)                 from public, anon, authenticated;
revoke all on function public.sitting_end(uuid)                          from public, anon, authenticated;
revoke all on function public.sitting_ack(uuid)                          from public, anon, authenticated;
revoke all on function public.my_sittings()                              from public, anon, authenticated;
grant execute on function public.sitting_request(uuid, text, jsonb)      to authenticated;
grant execute on function public.sitting_state_push(uuid, jsonb)         to authenticated;
grant execute on function public.sitting_respond(uuid, boolean, jsonb)   to authenticated;
grant execute on function public.sitting_cancel(uuid)                    to authenticated;
grant execute on function public.sitting_state(uuid)                     to authenticated;
grant execute on function public.sitting_care(uuid, text)                to authenticated;
grant execute on function public.sitting_reward_claim(uuid)              to authenticated;
grant execute on function public.sitting_end(uuid)                       to authenticated;
grant execute on function public.sitting_ack(uuid)                       to authenticated;
grant execute on function public.my_sittings()                           to authenticated;
