-- 0038: 해마다 되풀이되는 이벤트. game_events 에 yearly 열을 더하면, starts_at~ends_at 기간이 매년 같은 달·날에 다시 열린다.
--   yearly = false(기본): 지금까지처럼 한 번만 열린다.
--   yearly = true:        starts_at·ends_at 을 처음 연 해의 기준으로 삼고, 해마다 기간을 1년씩 옮겨서 본다(해가 바뀌는 기간도 처리한다).
-- 기간은 UTC 로 계산한다. active_events() 는 지금 열린 기간의 끝(올해 것)을 돌려준다.

alter table public.game_events add column yearly boolean not null default false;

create or replace function public.active_events() returns table (
  id text, title_ko text, title_en text, ends_at timestamptz, mission_bonus int, companion_mult int
)
language sql stable security definer set search_path = '' set timezone = 'UTC' as $$
  select e.id, e.title_ko, e.title_en, e.ends_at + make_interval(years => w.y) as ends_at, e.mission_bonus, e.companion_mult
    from public.game_events e
   cross join lateral (
     select y from generate_series(
       case when e.yearly then greatest(0, extract(year from now())::int - extract(year from e.starts_at)::int - 1) else 0 end,
       case when e.yearly then greatest(0, extract(year from now())::int - extract(year from e.starts_at)::int) else 0 end
     ) as y
   ) w
   where now() >= e.starts_at + make_interval(years => w.y)
     and now() <  e.ends_at   + make_interval(years => w.y)
   order by 4
$$;
revoke all on function public.active_events() from public, anon, authenticated;
grant execute on function public.active_events() to authenticated;

-- 12월의 눈송이 달: 매년 12월 한 달(한국 시간 12-01 00:00 ~ 01-01 00:00). 동행 보너스 2배, 뽑기권 보너스는 없다(연말 선물 주간에만 준다).
insert into public.game_events (id, title_ko, title_en, starts_at, ends_at, mission_bonus, companion_mult, yearly) values
  ('december-snow', '12월의 눈송이 달', 'December snow month', '2026-11-30T15:00:00Z', '2026-12-31T15:00:00Z', 0, 2, true)
on conflict (id) do nothing;
