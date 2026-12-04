-- 0065: 바다 팩 5탄 — 히든 등급 5종
-- 리바이어던·히포캄푸스·아스피도켈론·메갈로돈·암모나이트 (전설 단계 모습·오라·특수 행동은 앱 쪽)
-- 바다 팩은 아직 닫혀 있다(0061, active=false). 가중치는 기본 팩 히든과 같은 종당 값이며 열기 전에 등급별 종 수에 맞춰 다시 쓴다.
insert into public.species (id, name, rarity, gacha_weight, pack_id) values
  ('leviathan', '리바이어던', 'hidden', 42, 'ocean'),
  ('hippocampus', '히포캄푸스', 'hidden', 42, 'ocean'),
  ('aspidochelon', '아스피도켈론', 'hidden', 42, 'ocean'),
  ('megalodon', '메갈로돈', 'hidden', 42, 'ocean'),
  ('ammonite', '암모나이트', 'hidden', 42, 'ocean');

-- 프로필 카드가 새 동물을 그리도록 set_card_extras 의 허용 목록에 넣는다(0064 가 마지막에 넣은 범고래 뒤에 잇는다)
do $$
declare
  d text := pg_get_functiondef('public.set_card_extras(jsonb)'::regprocedure);
  n text;
begin
  n := replace(d, '''orca'')', '''orca'', ''leviathan'', ''hippocampus'', ''aspidochelon'', ''megalodon'', ''ammonite'')');
  if n = d then raise exception 'set_card_extras: species list not found'; end if;
  execute n;
end $$;
