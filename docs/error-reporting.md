# 익명 오류 수집

앱에 생긴 문제를 알 수 있도록, **설정에서 켠 사람만** "어떤 종류의 오류가 몇 번 났는지"를 익명으로 서버에 보낸다. 기본은 **꺼짐**이다.

## 보내는 것 / 보내지 않는 것

| 보내는 것 | 보내지 않는 것 |
|---|---|
| 날짜(서버가 기록) | 사용자 id · 이메일 · GitHub 이름 |
| 앱 버전(`0.19.1` 형식만) | IP · 기기 이름 · 사용자 이름 |
| 운영체제 종류(`win32`·`darwin`·`linux`) | 오류 메시지 · 스택 · 파일 경로 |
| 오류 종류(아래 표) · 횟수 | 화면 내용 · 검사한 페이지 · 펫/컬렉션 정보 |

- 요청에 **로그인 정보를 싣지 않는다**(공개 키만 쓴다). 그래서 서버도 누가 보냈는지 알 수 없다. 표(`error_counts`)에 사용자 열이 아예 없다.
- 오류 종류 이름은 `소문자·숫자·_ : . -` 48자까지만 허용한다(`sanitizeKind`). 글을 넣을 수 없는 형식이고, 서버(`report_errors`)도 같은 형식만 받는다.
- 보내는 시점: 10분마다와 앱을 끝낼 때. 실패하면 다음에 다시 보낸다. 설정을 끄면 쌓인 것도 버린다.

## 오류 종류

| 종류 | 뜻 |
|---|---|
| `crash_main` | 메인 프로세스에서 잡히지 않은 예외(기본 오류 창 동작은 그대로다. 감시만 한다) |
| `unhandled_rejection` | 처리되지 않은 Promise 거절 |
| `renderer_gone:<이유>` | 창(렌더러)이 죽었다(`crashed`, `oom` 등) |
| `child_gone:<종류>:<이유>` | GPU·유틸리티 프로세스가 죽었다 |
| `rpc_network:<함수>` | 서버 호출이 네트워크 문제로 실패했다 |
| `rpc_reject:<함수>:<코드>` | 서버가 **앱과 서버의 약속이 어긋났다**고 거절했다. 코드는 `client_outdated`(낡은 앱), `bad_state`·`bad_role`·`bad_kind`(앱이 잘못된 값을 보냄), `pet_away`(맡긴 펫을 앱이 먼저 막지 못함). 맡아주기 규칙이 앱과 서버에서 어긋나는지 보는 용도다. 오류 글은 보내지 않고 이 코드 이름만 센다 |
| `rpc_server:<함수>` | 서버 호출이 "함수 없음·권한·형식·JWT" 같은 **앱/서버 쪽 문제**로 실패했다(`not_found` 같은 정상 거절은 세지 않는다) |

## 서버

`supabase/migrations/0035_error_counts.sql`: 표 `error_counts(day, version, platform, kind, count)`와 함수 `report_errors(p_version, p_platform, p_items)`. 로그인하지 않은 사용자도 보내야 해서 anon 에게도 실행을 허용하고, 대신 한 번에 20종류·종류당 500회까지만 받는다. 표는 누구도 직접 읽거나 고칠 수 없다.

## 보는 법(운영자)

Supabase SQL 편집기(또는 `npx supabase db query --linked`)에서:

```sql
-- 최근 7일, 버전·종류별 합계
select version, kind, sum(count) as n
  from public.error_counts
 where day >= (now() at time zone 'utc')::date - 7
 group by version, kind
 order by n desc;
```

맡아주기·버전 어긋남만 보려면 `where kind like 'rpc_reject:%' or kind like '%sitting%'` 를 더한다. `rpc_reject:*:client_outdated` 가 버전별로 얼마나 나오는지는 낡은 앱이 아직 남아 있다는 신호다(사용자 정보 없이 버전만 센다).

새 버전을 낸 직후에는 같은 종류가 이전 버전보다 늘었는지(`version` 별로 비교)를 본다.
