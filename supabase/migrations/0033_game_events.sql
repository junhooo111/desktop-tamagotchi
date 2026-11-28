-- 0033: 기간 한정 이벤트. game_events 표에 기간·효과를 적어 두면(서비스 관리자가 SQL 로 넣는다) 앱 업데이트 없이 열 수 있다.
--   mission_bonus  이벤트 중 일일 미션을 모두 채울 때 뽑기권 +N장
--   companion_mult 이벤트 중 동행 보너스(펫 경험치) N배
-- active_events() 는 지금 열려 있는 이벤트를 앱에 알려 준다(앱은 제목만 보여 준다. 효과는 서버가 적용한다).

create table public.game_events (
  id             text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  title_ko       text not null check (char_length(title_ko) between 1 and 40),
  title_en       text not null check (char_length(title_en) between 1 and 60),
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  mission_bonus  int not null default 0 check (mission_bonus between 0 and 5),
  companion_mult int not null default 1 check (companion_mult between 1 and 4),
  check (ends_at > starts_at)
);
alter table public.game_events enable row level security;
revoke all on public.game_events from public, anon, authenticated;

create function public.active_events() returns table (
  id text, title_ko text, title_en text, ends_at timestamptz, mission_bonus int, companion_mult int
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.title_ko, e.title_en, e.ends_at, e.mission_bonus, e.companion_mult
    from public.game_events e where now() >= e.starts_at and now() < e.ends_at order by e.ends_at
$$;
revoke all on function public.active_events() from public, anon, authenticated;
grant execute on function public.active_events() to authenticated;

create or replace function public.mission_report(p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := (now() at time zone 'utc')::date;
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


create or replace function public.companion_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_friend uuid;
  v_fs     uuid;
  v_bucket bigint := floor(extract(epoch from now()) / 3600)::bigint;
  v_day    timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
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



revoke all on function public.mission_report(text) from public, anon, authenticated;
grant execute on function public.mission_report(text) to authenticated;
revoke all on function public.companion_tick() from public, anon, authenticated;
grant execute on function public.companion_tick() to authenticated;
