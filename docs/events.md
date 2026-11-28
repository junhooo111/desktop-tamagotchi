# 기간 한정 이벤트 운영

이벤트는 `public.game_events` 표에 한 줄을 넣으면 열리고, 앱 업데이트 없이 반영된다(앱은 10분마다 `active_events()` 를 읽는다).
효과는 서버가 적용한다: 앱은 제목과 마감일을 보여 주기만 한다.

| 열 | 뜻 |
|---|---|
| `id` | 영문 소문자·숫자·하이픈(예: `snow-week`) |
| `title_ko` / `title_en` | 앱에 나올 제목(40자·60자 이내) |
| `starts_at` / `ends_at` | 기간(UTC) |
| `mission_bonus` | 이벤트 중 일일 미션을 모두 채우면 뽑기권 +N장(0~5) |
| `companion_mult` | 이벤트 중 동행 보너스(펫 경험치) N배(1~4) |

## 여는 법

Supabase SQL 편집기(또는 `npx supabase db query`)에서:

```sql
insert into public.game_events (id, title_ko, title_en, starts_at, ends_at, mission_bonus, companion_mult)
values ('snow-week', '눈 오는 주간', 'Snow week', '2026-12-20T00:00:00Z', '2026-12-27T00:00:00Z', 1, 2);
```

닫는 법: `ends_at` 을 지금으로 바꾸거나 행을 지운다. 새 효과 종류가 필요하면 새 마이그레이션으로 열을 추가하고 해당 서버 함수(`mission_report`, `companion_tick` 처럼)에서 적용한다.
