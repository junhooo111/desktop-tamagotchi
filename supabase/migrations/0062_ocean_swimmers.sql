-- 0062: 바다 팩 2탄 — 물속에서 헤엄치는 동물 14종
-- 일반 꼬마물고기·불가사리·해마 · 고급 오징어·복어·흰동가리·새우·성게·가오리 · 희귀 우무문어·해파리·가재·쏠배감펭·아귀
-- 바다 팩은 아직 닫혀 있다(0061, active=false). 가중치는 기본 팩과 같은 종당 값이며 열기 전에 등급별 종 수에 맞춰 다시 쓴다.
insert into public.species (id, name, rarity, gacha_weight, pack_id) values
  ('smallfish', '꼬마물고기', 'common', 2250, 'ocean'),
  ('starfish', '불가사리', 'common', 2250, 'ocean'),
  ('seahorse', '해마', 'common', 2250, 'ocean'),
  ('squid', '오징어', 'uncommon', 1080, 'ocean'),
  ('pufferfish', '복어', 'uncommon', 1080, 'ocean'),
  ('clownfish', '흰동가리', 'uncommon', 1080, 'ocean'),
  ('shrimp', '새우', 'uncommon', 1080, 'ocean'),
  ('urchin', '성게', 'uncommon', 1080, 'ocean'),
  ('stingray', '가오리', 'uncommon', 1080, 'ocean'),
  ('dumbo', '우무문어', 'rare', 675, 'ocean'),
  ('jellyfish', '해파리', 'rare', 675, 'ocean'),
  ('crayfish', '가재', 'rare', 675, 'ocean'),
  ('lionfish', '쏠배감펭', 'rare', 675, 'ocean'),
  ('anglerfish', '아귀', 'rare', 675, 'ocean');

-- 프로필 카드가 새 동물을 그리도록 set_card_extras 의 허용 목록에 넣는다(함수 본문은 그대로, 목록만 늘린다)
do $$
declare
  d text := pg_get_functiondef('public.set_card_extras(jsonb)'::regprocedure);
  n text;
begin
  n := replace(d, '''walrus'')', '''walrus'', ''smallfish'', ''starfish'', ''seahorse'', ''squid'', ''pufferfish'', ''clownfish'', ''shrimp'', ''urchin'', ''stingray'', ''dumbo'', ''jellyfish'', ''crayfish'', ''lionfish'', ''anglerfish'')');
  if n = d then raise exception 'set_card_extras: species list not found'; end if;
  execute n;
end $$;
