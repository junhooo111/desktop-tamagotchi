-- 0034: 첫 이벤트 두 개(기간은 UTC). 효과는 0033 의 규칙대로 서버가 적용한다.
--   연말 선물 주간   2026-12-20 ~ 12-27  미션 보상 +1장, 동행 보너스 2배
--   설 연휴 주간     2027-02-04 ~ 02-09  미션 보상 +1장, 동행 보너스 2배
insert into public.game_events (id, title_ko, title_en, starts_at, ends_at, mission_bonus, companion_mult) values
  ('year-end-2026', '연말 선물 주간', 'Year-end gift week', '2026-12-20T00:00:00Z', '2026-12-27T00:00:00Z', 1, 2),
  ('seollal-2027',  '설 연휴 주간',   'Lunar New Year week', '2027-02-04T00:00:00Z', '2027-02-09T00:00:00Z', 1, 2)
on conflict (id) do nothing;
