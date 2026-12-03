-- 0054: 기본 팩 동물 3종 추가 — 일반 쥐 · 고급 염소 · 특별 호랑이
--
-- 테마 팩 도입 준비(docs/theme-packs-design.md): 바다 팩이 열릴 때 거북이(일반)·펭귄(특별)이 기본 팩을 떠나므로 그 자리를 미리 채운다.
-- 바다 팩이 열리기 전까지 기본 팩은 잠깐 42종이다: 일반 8 · 고급 8 · 희귀 8 · 특별 9 · 전설 4 · 히든 5.
-- 등급 합계(50·24·15·7·3·1 %)는 그대로이고 같은 등급 안에서 종이 똑같이 나눈다. 가중치를 정수로 맞추려면 종 수(8·8·8·9·4·5)의 최소공배수 360 이 필요해서
-- 모든 가중치를 새 값으로 다시 쓴다: 일반 8 × 2250 · 고급 8 × 1080 · 희귀 8 × 675 · 특별 9 × 280 · 전설 4 × 270 · 히든 5 × 72 = 36000.
-- 프로필 카드에 보여 줄 동물로도 고를 수 있게 set_card_extras 의 허용 목록에 3종을 넣는다(나머지는 0052 와 같다).
-- 이미 가진 동물·개체는 그대로다. 새 동물은 뽑기와 경매장에서만 나온다.

insert into public.species (id, name, rarity, gacha_weight) values
  ('mouse', '쥐',     'common',   2250),
  ('goat',  '염소',   'uncommon', 1080),
  ('tiger', '호랑이', 'special',  280);

update public.species set gacha_weight = case rarity
    when 'common' then 2250 when 'uncommon' then 1080 when 'rare' then 675
    when 'special' then 280 when 'legend' then 270 else 72 end;

-- 프로필 카드가 새 동물을 그리도록 set_card_extras 의 허용 목록에 넣는다(함수 본문은 0052 까지 그대로, 목록만 늘린다)
do $$
declare
  d text := pg_get_functiondef('public.set_card_extras(jsonb)'::regprocedure);
  n text;
begin
  n := replace(d, '''koala'', ''kangaroo'')', '''koala'', ''kangaroo'', ''mouse'', ''goat'', ''tiger'')');
  if n = d then raise exception 'set_card_extras: species list not found'; end if;
  execute n;
end $$;
