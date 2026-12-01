-- 0048: 벚꽃빛 색은 누구나 처음부터 쓰는 기본 제공 색으로 바꾼다
--
-- 0047 에서 뽑기 전용(희귀·거래 가능)으로 넣었던 'sakura' 를 뽑기·거래에서 뺀다. 이미 뽑은 사람의 기록(cosmetics)은 그대로 둔다.
-- 판매 중이던 벚꽃빛 매물은 내린다(거래할 수 없는 꾸미기가 되므로).

update public.cosmetic_items set gacha = false, tradable = false where kind = 'variant' and item_id = 'sakura';
update public.cosmetic_listings set status = 'cancelled' where kind = 'variant' and item_id = 'sakura' and status = 'active';
