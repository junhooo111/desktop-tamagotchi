-- 0040: 연말 선물 주간(12-20 ~ 12-27)을 매년 열리게 한다(0038 의 yearly). 설 연휴는 음력이라 한 번씩 따로 넣는다.
update public.game_events set yearly = true where id = 'year-end-2026';
