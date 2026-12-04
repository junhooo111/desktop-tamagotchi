-- 0066: 바다 팩을 연다(v0.39.0 릴리스를 올린 직후 적용한다).
--   (적용하면 뽑기 풀에서 거북이·펭귄이 바다 팩으로 옮겨 가고 기본 팩 확률이 바뀐다.)
-- 하는 일:
--   1) 거북이(일반)·펭귄(특별)을 기본 팩에서 바다 팩으로 옮긴다(0054 가 미리 쥐·염소·호랑이로 자리를 채워 뒀다).
--   2) 두 팩의 가중치를 등급별 종 수에 맞춰 다시 쓴다. 등급 합계(50·24·15·7·3·1 %)는 그대로이고 같은 등급 안에서는 종이 똑같이 나눈다.
--      두 팩 모두 일반 7 · 고급 8 · 희귀 8 · 특별 8 · 전설 4 · 히든 5 종이라 값이 같다(합 2800000 = 1400000+672000+420000+196000+84000+28000 — 종 수 7·8·8·8·4·5 로 나눠 떨어지는 값이라 앱 계산과 어긋나지 않는다).
--   3) 바다 팩을 연다(active · open_at · min_client_version).
-- 이미 가진 동물·개체는 그대로다.

update public.species set pack_id = 'ocean' where id in ('turtle', 'penguin');

update public.species set gacha_weight = case rarity
    when 'common' then 200000 when 'uncommon' then 84000 when 'rare' then 52500
    when 'special' then 24500 when 'legend' then 21000 else 5600 end
 where pack_id in ('base', 'ocean');

-- 열기: min_client_version 에 출시 앱 버전을 적는다. open_at 을 비우면 바로 열린다.
update public.packs set active = true, open_at = null, min_client_version = '0.39.0' where id = 'ocean';

-- 확인용(실행 결과가 두 팩 모두 7 / 8 / 8 / 8 / 4 / 5 여야 한다)
-- select pack_id, rarity, count(*), sum(gacha_weight) from public.species group by 1, 2 order by 1, 2;
