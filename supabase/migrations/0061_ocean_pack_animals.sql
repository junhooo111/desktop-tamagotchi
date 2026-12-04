-- 0061: 바다 팩 1탄 동물 9종 — 일반 갈매기·게·소라게 · 고급 바다표범·펠리컨 · 희귀 바다사자·바다이구아나·앨버트로스 · 특별 바다코끼리
--
-- 바다 팩(ocean)은 active=false 로 만들어 둔다: 팩 선택 목록(pack_state)과 뽑기(_pack_check)에서 빠지므로 사용자에게 달라지는 것이 없다.
-- 바다 팩을 열 때 할 일(그때까지 이 파일은 "자리 잡기"다):
--   · 나머지 종·꾸미기를 같은 방식으로 채우고(거북이·펭귄은 기본 팩에서 옮긴다), 등급별 종 수에 맞춰 gacha_weight 를 다시 쓴다.
--     아래 가중치는 기본 팩과 같은 종당 값이라 등급 비율은 종 수에 따라 달라진다(기본 팩 0054 주석 참고).
--   · packs.min_client_version 을 이 종을 그릴 수 있는 앱 버전으로 올리고, active=true · open_at 을 정한다.
--   · 프로필 카드 Edge Function 번들(build:function)을 다시 배포한다(새 종 그림이 번들에 들어 있다).

insert into public.packs (id, name, kind, sort, active, min_client_version)
values ('ocean', '바다 팩', 'theme', 1, false, '0.38.0');

insert into public.species (id, name, rarity, gacha_weight, pack_id) values
  ('gull',         '갈매기',       'common',   2250, 'ocean'),
  ('crab',         '게',           'common',   2250, 'ocean'),
  ('hermitcrab',   '소라게',       'common',   2250, 'ocean'),
  ('seal',         '바다표범',     'uncommon', 1080, 'ocean'),
  ('pelican',      '펠리컨',       'uncommon', 1080, 'ocean'),
  ('sealion',      '바다사자',     'rare',      675, 'ocean'),
  ('marineiguana', '바다이구아나', 'rare',      675, 'ocean'),
  ('albatross',    '앨버트로스',   'rare',      675, 'ocean'),
  ('walrus',       '바다코끼리',   'special',   280, 'ocean');

-- 프로필 카드가 새 동물을 그리도록 set_card_extras 의 허용 목록에 넣는다(함수 본문은 그대로, 목록만 늘린다)
do $$
declare
  d text := pg_get_functiondef('public.set_card_extras(jsonb)'::regprocedure);
  n text;
begin
  n := replace(d, '''mouse'', ''goat'', ''tiger'')',
    '''mouse'', ''goat'', ''tiger'', ''gull'', ''crab'', ''hermitcrab'', ''seal'', ''pelican'', ''sealion'', ''marineiguana'', ''albatross'', ''walrus'')');
  if n = d then raise exception 'set_card_extras: species list not found'; end if;
  execute n;
end $$;
