-- 0063: 바다 팩 3탄 — 특별 등급 6종
-- 돌고래·상어·만타가오리·일각고래·푸른고리문어·우파루파
-- 바다 팩은 아직 닫혀 있다(0061, active=false). 가중치는 기본 팩의 특별과 같은 종당 값이며 열기 전에 등급별 종 수에 맞춰 다시 쓴다.
insert into public.species (id, name, rarity, gacha_weight, pack_id) values
  ('dolphin', '돌고래', 'special', 280, 'ocean'),
  ('shark', '상어', 'special', 280, 'ocean'),
  ('manta', '만타가오리', 'special', 280, 'ocean'),
  ('narwhal', '일각고래', 'special', 280, 'ocean'),
  ('bluering', '푸른고리문어', 'special', 280, 'ocean'),
  ('axolotl', '우파루파', 'special', 280, 'ocean');

-- 프로필 카드가 새 동물을 그리도록 set_card_extras 의 허용 목록에 넣는다(0062 가 마지막에 넣은 아귀 뒤에 잇는다)
do $$
declare
  d text := pg_get_functiondef('public.set_card_extras(jsonb)'::regprocedure);
  n text;
begin
  n := replace(d, '''anglerfish'')', '''anglerfish'', ''dolphin'', ''shark'', ''manta'', ''narwhal'', ''bluering'', ''axolotl'')');
  if n = d then raise exception 'set_card_extras: species list not found'; end if;
  execute n;
end $$;
