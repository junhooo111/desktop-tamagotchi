-- 0064: 바다 팩 4탄 — 전설 등급 4종
-- 흰수염고래·크라켄·해룡·범고래 (전설 단계 모습·오라·특수 행동은 앱 쪽)
-- 바다 팩은 아직 닫혀 있다(0061, active=false). 가중치는 기본 팩 전설과 같은 종당 값이며 열기 전에 등급별 종 수에 맞춰 다시 쓴다.
insert into public.species (id, name, rarity, gacha_weight, pack_id) values
  ('whale', '흰수염고래', 'legend', 450, 'ocean'),
  ('kraken', '크라켄', 'legend', 450, 'ocean'),
  ('seadragon', '해룡', 'legend', 450, 'ocean'),
  ('orca', '범고래', 'legend', 450, 'ocean');

-- 프로필 카드가 새 동물을 그리도록 set_card_extras 의 허용 목록에 넣는다(0063 이 마지막에 넣은 우파루파 뒤에 잇는다)
do $$
declare
  d text := pg_get_functiondef('public.set_card_extras(jsonb)'::regprocedure);
  n text;
begin
  n := replace(d, '''axolotl'')', '''axolotl'', ''whale'', ''kraken'', ''seadragon'', ''orca'')');
  if n = d then raise exception 'set_card_extras: species list not found'; end if;
  execute n;
end $$;
