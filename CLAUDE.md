# Dotchi Pet — 작업 지침(하네스)

개발은 Claude Code 에게 지시하는 방식으로 진행한다. 새 세션은 이 문서부터 읽는다.
**개발하다가 이슈·개선점·배운 점이 생기면 이 문서에 계속 추가한다**(같은 변경에서 함께 커밋). 지침이 낡았으면 고친다.

## 구성
- 데스크톱 앱: Electron + TypeScript, 테스트 Vitest. 구조·명령은 [docs/development.md](docs/development.md).
- 서버: Supabase(Postgres + Auth + RLS + RPC). 설계 [docs/platform-design.md](docs/platform-design.md), 순서 [docs/server-roadmap.md](docs/server-roadmap.md), 설정 [docs/backend-setup.md](docs/backend-setup.md), 펫 맡아주기 설계(미구현) [docs/pet-sitting-design.md](docs/pet-sitting-design.md), 작업 기록 [docs/worklog.md](docs/worklog.md).
- 규칙 코드(`src/shared`, `src/main/*-sync·store·auth` 의 순수 함수)는 화면과 분리해서 테스트로 고정한다.

## 매번 하는 일
1. 코드를 바꾸면 `npm run typecheck` → `npm test` → (앱 실행에 닿으면) `npm run smoke`.
2. DB 를 바꾸면 `supabase/migrations/000N_*.sql` 을 **새 파일로** 추가하고(이미 적용한 파일은 고치지 않는다), SQL 시험(`npx vitest run supabase`)을 먼저 통과시킨 뒤 `npx supabase db push --linked --yes` 로 운영 DB 에 적용한다. 앱을 바꿔서 DB 가 필요하면 사용자에게 묻지 않고 같이 한다(사용자 지시, 2026-11-27).
3. `docs/worklog.md` 에 무엇을 했는지·한계를 적고, 새로 배운 점은 아래 "배운 점"에 추가한다.
4. 커밋은 한국어 한 줄 제목 + 본문, 마지막에 `Co-Authored-By` 줄. **작성자 이메일은 가림 주소**(`26132746+junhooo111@users.noreply.github.com`, name `junhooo111`)만 쓴다. 푸시는 main 에 바로 한다(사용자 허락됨).
5. 사용자에게 알릴 때는 확인한 것과 **확인하지 못한 것**을 나눠서 쓴다.

## 지켜야 할 것
- **기존 사용자의 진행을 잃지 않는다.** 로컬 저장 파일을 덮어쓰기 전에 항상 백업(`account-sync.ts` 의 `backupLocal`), 서로 다른 진행이 있으면 자동 덮어쓰기 대신 묻는다.
- 비밀키(Supabase service/secret 키, GitHub 클라이언트 시크릿, DB 비밀번호)는 레포·대화·로그에 두지 않는다. 앱에 들어가는 값은 주소와 publishable 키뿐이다(`src/shared/backend.ts`).
- 클라이언트는 테이블을 직접 고치지 못하고 서버 함수(RPC)만 부른다. 새 테이블은 RLS 를 켜고 권한을 회수한 뒤 필요한 것만 연다(0001·0004 참고).
- (2026-11-27) 경매장은 수수료가 없다. 중복 동물은 경험치가 아니라 **별개의 펫(개체)** 으로 남긴다. (2026-11-30, v0.21.0) 앱도 이제 **개체 단위**로 저장한다: `collection.pets[개체id]`(종당 한 마리였던 `owned` 는 옛 모양). 마리마다 경험치·레벨·이름·잠금이 따로이고, 레벨 보상 뽑기권도 마리마다 한 번씩이다. 서버 `pets` 행과 id 가 같다(`report_pets_progress` 가 id 별 경험치, `pet_set_name`·`pet_set_locked`).
- **개체 전환의 안전장치**: 옛 파일을 읽을 때 `sanitizeCollection` 이 종마다 첫 마리(`legacy:<종>:1`)에 기존 경험치·이름·상태를 넘기고 중복 `count` 만큼 갓 뽑은 개체(`legacy:<종>:2…`)를 만든다(같은 파일은 언제나 같은 id). 서버 계정은 `mirrorCollection` 의 `reconcilePets` 가 같은 종의 로컬 개체를 서버 id 와 짝지어 id 를 이어받게 한다. 처음 읽을 때 옛 파일을 `collection.json.before-individual-pets.json` 으로 복사하고, 저장 파일에는 옛 앱이 읽을 수 있게 `owned`(종별 대표) 도 함께 적는다. 서버 마이그레이션 0041 은 같은 종 여러 마리 중 대표 1마리(키우는 동물, 없으면 가장 먼저 얻은 것)만 종 경험치를 두고 나머지는 20 으로 되돌리며 원래 값은 `pets.legacy_xp` 에 남긴다. 옛 `report_pet_progress`(종 단위)는 no-op 이다 — 옛 앱이 마리별 경험치를 덮어쓰지 못하게.
- 재화는 둘이다: **뽑기권(tickets)** 은 뽑기용, **게임머니(coins)** 는 돌봄·업적·GitHub 커밋으로 얻어 경매장에서만 쓴다(수수료 없음). 원장(ledger)은 재화별로 "잔액 = 원장 합계".
- 현금화 수단을 만들지 않는다.

## 새 동물 종을 추가할 때 (체크리스트)
새 종을 추가해 달라는 요청에는 **요청에 적혀 있지 않아도 아래 항목(움직임 특성·날 수 있는지·고유 행동 포함)을 함께 정해서 넣는다.** 그림만 만들고 끝내지 않는다. 아래를 한 번에 챙긴다(빠뜨리면 테스트가 대부분 알려 준다).
1. **그림·목록**: `src/shared/species.ts` 의 `SpeciesId`·`DESIGNS`·`SPECIES`(이름·등급). 새 프레임 이름을 더하면 `art/frames.ts`·`bird-plan.ts`·`quad-plan.ts` 모두에 넣는다.
2. **움직임 특성** — `src/shared/traits.ts` 의 `BASE_TRAITS` 에 **걷기·뛰기 속도 배율과 활동성**을 정한다(타입이 `Record<SpeciesId, …>` 라 빠뜨리면 타입 오류가 난다). 실제 동물을 기준으로 잡는다: 거북이·코알라처럼 느긋한 동물은 속도·활동성 모두 낮게, 말·사슴·토끼는 빠르게, 다람쥐·햄스터·수달은 활동성을 높게. 1 이 평균이다. 값은 `traits.test.ts` 가 범위와 상대 순서를 검사한다.
3. **날 수 있는가** — 실제로 나는 새이거나 날개가 달린 동물이면 `traits.ts` 의 `FLYERS` 에 넣는다(날기 속도 배율은 `fly`). **공작·펭귄·병아리처럼 못 나는 새는 넣지 않는다.** 전설·히든 등급은 전설 단계에서 금빛 날개가 돋아서 자동으로 난다(`canFly`). 알·새끼는 어떤 종이든 못 난다. 날 수 있는 새는 `flyA/B` 에서 날개를 퍼덕이는 그림이 따로 나온다.
4. **고유 행동** — `src/shared/signatures.ts` 의 `SIGNATURES` 에 이 종만의 행동을 한두 개 정한다(타입이 `Record<SpeciesId, …>` 라 빠뜨리면 타입 오류가 난다). 펭귄 미끄러지기·앵무새 노래처럼 실제 동물의 습성을 따른다. 종류(`call`·`slide`·`pounce`·`bound` …)는 기존 프레임과 효과로 그려지고, 새 종류가 필요하면 `motion.ts` PlayKind · `animation.ts` playPose · `behavior.ts` PLAY_MS/stepPlay · `renderer.ts` 효과를 함께 더한다. `signatures.test.ts` 가 모든 종이 채워졌는지 검사한다.
5. **서버**: `species` 행·뽑기 가중치·`set_card_extras` 허용 목록을 새 마이그레이션으로(0045 참고), 프로필 카드 Edge Function 번들(`card`)도 다시 배포.
5-0. **서식지**: 물에서 살거나 물과 뭍을 오가는 종은 `src/shared/water.ts` 의 `HABITAT` 에 `water`(연못에서 살고 벽타기·매달리기 때만 물방울)/`both`(연못 오감) 로 적는다(안 적으면 뭍 동물). 연못·잠김 표현은 docs/theme-packs-design.md 7-1.
5-1. **팩 소속**: 종·꾸미기는 팩 하나에 속한다(`species.pack_id`·`cosmetic_items.pack_id`, 기본 `base`). 기본 팩이 아니면 새 마이그레이션에서 `pack_id` 를 지정하고 `src/shared/packs.ts` 의 `PACK_OF_SPECIES`/`PACK_OF_COSMETIC` 에도 적는다. 새 팩 종은 `packs.min_client_version` 으로 옛 앱에 풀리지 않게 한다(docs/theme-packs-design.md).
6. **문서·숫자**: README 한/영의 종 수, `readme-release.test.ts`·`species.test.ts` 의 개수, `news.json`.
7. **검수(2026-12-03 사용자 요청)**: 새 동물·꾸미기를 추가하면 **그림 시트(PNG)를 사용자에게 보여 주고 확인을 받은 뒤** 릴리스한다. 동물은 새끼·성체·앉기·걷기·뛰기·자기 프레임을 비슷한 동물과 나란히 렌더링하고, 종별 **고유 행동·걷기/뛰기 속도 배율·활동성·날기 여부**를 표로 함께 알려 준다. 꾸미기는 고양이·오리·햄스터에 입힌 시트를 보여 준다.

## 배운 점
- **Node**: jsdom 31 은 Node ≥ 22.22 / 24.15 / 26 이 필요하다. 22.13 에서는 화면(jsdom) 시험 파일이 "Failed to start forks worker" 로 시작도 못 한다. 이 PC 는 Node 26 으로 올렸다.
- **Windows 셸 따옴표**: `bash -c` 안에서 백슬래시·`\n`·템플릿 문자열을 한 번에 다루면 깨진다(`join('\n')` 이 실제 줄바꿈으로 들어간 적이 있다). 여러 줄 코드는 파일로 쓰고(Write/Edit), 치환 스크립트는 작은 단위로 한다.
- **`git add -A` 주의**: Supabase CLI 가 `supabase/.temp/` 를 만든다. `.gitignore` 에 있다. 새 도구가 임시 폴더를 만들면 커밋 전에 `git status` 로 확인한다.
- **딥링크 로그인은 브라우저가 조용히 막는다**(`desktop-tamagotchi://` 를 사용자 동작 없이 열면 흰 화면). 로그인 복귀는 `127.0.0.1:47832/auth/callback` 임시 서버로 받고, Supabase Redirect URLs 에 등록해 둔다.
- **저장 후 재시작**: 받아 온 저장분을 쓴 뒤 `app.exit(0)` 로 바로 끝낸다. `app.quit()` 는 `before-quit` 에서 메모리의 낡은 상태를 다시 파일에 써서 받아 온 진행을 덮어쓴다.
- **개발 실행과 설치본은 한 번에 하나만 뜬다**(단일 실행 잠금). 개발 실행 전에 설치본을 종료해야 한다.
- **마이그레이션은 순서가 중요하다**: 제약(check)을 바꿀 때는 기존 행을 먼저 지우거나 바꾼 뒤에 새 제약을 건다(0005 에서 겪음).
- **SQL 시험을 먼저 돌리는 이유**: `insert … select` 에서 열 수가 안 맞는 것 같은 오류는 PGlite 시험에서만 잡힌다(운영에 올린 뒤에는 늦다). 마이그레이션은 시험 통과 전에 `db push` 하지 않는다.
- **가져오기(0006)**: 서버는 앱이 보낸 값이 아니라 **0004 에 올라간 계정 저장분**을 읽어 변환한다. 한 계정에 한 번(`account_imports`), 서버에 펫이 이미 있으면 안 한다. 앱(C 단계)은 로그인 후 저장분 동기화가 끝난 다음에 부른다.
- **Supabase 무료 플랜은 한 주 동안 DB 활동이 거의 없으면 일시정지**된다. `.github/workflows/supabase-keepalive.yml` 이 이틀에 한 번 공개 테이블을 읽는다.
- **CLI 로 올리는 DB**: 0001~0003 은 SQL Editor 로 올렸고 `supabase migration repair --status applied 0001 0002 0003` 으로 기록했다. 새 PC 는 `npx supabase login` → `link --project-ref bqsidhjdxoxtrmmymwej`.
- 개발 실행 중 `safeStorage.isEncryptionAvailable` 등이 deprecated 경고를 낸다. 동작에는 문제없고, 나중에 비동기 API 로 바꾼다.
- **서버 기준 모드(C2)**: 로그인하면(`serverOn()`) 뽑기·꾸미기 뽑기·뽑기권 획득은 서버가 한다. 로컬 상수를 바꾸면 서버 함수(0005·0007)도 같이 바꾸고, SQL 시험이 앱 상수와 같은 값인지 비교한다. 뽑기권을 로컬에서 올리는 곳을 새로 만들면 `serverAward` 를 거치게 한다(안 그러면 로그인 사용자의 뽑기권이 서버와 어긋난다). 서버에 닿지 않을 때 로컬로 대신 뽑지 않는다(서버 기준이 갈라진다).
- **서버에 정말 저장됐는지 확인하기**: Docker 가 없어도 `npx supabase inspect db table-stats --remote` 로 표별 행 수(추정)를 읽을 수 있다. 사용자 데이터의 내용을 읽는 도구는 쓰지 않는다. 내용 확인이 필요하면 앱의 `my_summary()` 결과(랭킹 창)를 사용자에게 보여 달라고 한다.
- **다른 사람이 쓴 문자열(GitHub 이름 등)은 `textContent` 로만 그리고, 이미지 주소는 허용 목록(avatars.githubusercontent.com)만 쓴다.** 랭킹 창 CSP 도 같은 주소만 연다.
- **Edge Function 배포**: `npm run build:function`(tsc + esbuild 번들) 후 `npx supabase functions deploy card --no-verify-jwt --use-api --remote=bqsidhjdxoxtrmmymwej --yes`. `--yes` 없이는 에이전트 실행이 막힌다. 함수는 비밀키 없이 공개 키로 `public_card_data` 만 부른다(공개 함수는 권한이 좁은 SQL 함수로 설계한다). 카드 코드(`card.ts`·`card-endpoint.ts`)를 바꾸면 번들을 다시 만들어 다시 배포해야 반영된다.
- **서버 카드가 안 보이면**: 먼저 `curl <주소>/functions/v1/card?user=<이름>` 로 200·`image/svg+xml` 인지 본다. GitHub 이 그림을 잠시 기억하므로 몇 분 늦을 수 있다.
- **릴리스 = 공지도 함께**: 버전을 올릴 때마다 `news.json` 맨 앞에 새 소식을 한 개 추가한다(id 는 `v<버전>-<주제>`, 제목 40자·본문 200자 이내, 링크는 이 저장소 주소만, 쉬운 말로 사용자가 얻는 것 위주). 앱이 1시간마다 main 의 `news.json` 을 읽어 보여 주므로 **푸시하면 바로 기존 사용자에게 공지된다**. `src/shared/news-release.test.ts` 가 현재 버전의 공지가 없으면 시험을 실패시킨다.
- **릴리스 = README 도 함께(한·영)**: 버전을 올릴 때 `README.md` 와 `README.en.md` 를 **둘 다** 고친다. ① 맨 위 버전 배지(`🐣 **vX.Y.Z**`) ② 이번 버전에서 바뀐 기능 설명(새 창·규칙·개수·표). 동물·꾸미기 표와 개수는 데이터에서 만든다(`npm run readme-images` 로 그림, 꾸미기 등급표는 `COSMETIC_ITEMS` 에서 생성). `src/shared/readme-release.test.ts` 가 두 README 의 배지 버전과 한국어 README 의 동물·꾸미기 개수를 검사해서, 안 맞추면 시험이 실패한다. 영어 README 의 동물·꾸미기 개수도 같은 시험이 확인한다(2026-12-01 에 한국어 README 에 맞춰 통째로 갱신함). 기능을 더하면 영어도 같이 옮기고, 영어에 없는 새 섹션이 생기지 않게 한다.
- **릴리스 절차**: 버전 올리기(`npm version X --no-git-tag-version`, README 배지) → 전체 시험·스모크 → `npm run dist` → 패키지 앱 스모크(`release/win-unpacked/Dotchi Pet.exe --smoke`, 개발 앱을 먼저 종료) → 푸시 → `gh release create vX --target main --notes-file …` 에 `.exe`·`.exe.blockmap`·`latest.yml` 첨부(`release/notes-<버전>.md`). 맥(`npm run pack:mac`)은 **진짜 Python 3 가 필요**하다. 이 PC 의 `python` 은 Microsoft Store 안내용 껍데기라, 실제 Python(`%LOCALAPPDATA%/Programs/Python/Python312/python.exe`, 2026-11-27 설치)을 환경 변수 `PYTHON` 으로 넘겨야 한다: `PYTHON=<경로> npm run pack:mac`. 만든 zip·latest-mac.json 은 `release-mac/` 에 생기고 `gh release upload` 로 올린다(v0.10.0~v0.12.0 은 맥 파일이 없고 v0.12.1 부터 있다). 맥 사용자는 `latest-mac.json` 이 없으면 업데이트를 못 찾는다.
- **창을 닫는 저장 버튼은 결과를 말해 준다**: 꾸미기 창은 이름 저장 뒤 창을 닫고 펫이 '이제 내 이름은 …' 말풍선으로 알린다(저장이 됐는지 안 보인다는 사용자 피드백). 새 설정 창에도 같은 원칙을 쓴다.
- **서버가 기준인 계정은 컬렉션 반영이 '합집합'이 아니다**: 경매장에서 팔면 서버 쪽 펫이 사라지므로, 이미 가져온 계정(`imported`)은 서버가 가진 종만 남긴다. 서버에 동물이 하나도 없으면 지우지 않는 안전장치를 둔다.
- **Bash 에서 큰 heredoc 은 따옴표 때문에 깨진다**: 여러 파일은 Write 도구로 만든다.
- **정규식이 들어간 파일 수정**: `node -e`·패치 스크립트의 문자열 안에서 `\s`·`\b`·`\.` 같은 역슬래시 이스케이프가 사라지거나 `\b` 가 실제 백스페이스 문자(0x08)로 바뀐 적이 있다(업데이트 오류 메시지의 `s` 가 지워지던 것을 시험이 잡았다). 정규식이 든 수정은 Edit 도구로 하고, 끝나면 `grep -rlP "\x08" src` 와 시험으로 확인한다.
- **새 동물(특별·전설 등급)은 기존 동물과 같은 해상도로 그린다**: 뭉치지 않은 고해상도 + 음영은 어색하다는 의견으로 되돌렸다(2026-11-28). 히든은 지금 그대로 둔다. 신경 쓸 것은 해상도가 아니라 실루엣과 색의 구분이다(chunky 에서는 얇은 꼬리·작은 무늬가 뭉개지고 같은 계열 색이 합쳐진다). 그림은 PNG 로 렌더링해 눈으로 확인한다.
- **heredoc 은 끝맺음 줄(`EOF`)을 꼭 쓰고, 한 번에 너무 길게 쓰지 않는다**: 긴 패치 스크립트가 중간에 잘려 `Unexpected end of input` 이 난 적이 있다. 100줄이 넘으면 Edit/Write 도구로 나눠서 한다. 또 `ui-en.ts` 같은 사전에는 같은 한국어 키가 이미 있을 수 있어서(예: 랭킹의 `뽑기`) 새 글자를 넣고 `npm run typecheck` 로 중복 키를 확인한다.
- **검사 규칙을 늘리면 실제 사이트로 오탐을 점검한다**: 접근성이 좋은 사이트(gov.uk·W3C WAI·MDN 등)에 수집기를 넣어 돌렸을 때 지적이 거의 없어야 한다. 방법과 발견은 docs/worklog.md 의 "검사 오탐 점검" 항목.

- **그림 지문 시험**: `src/shared/visual-snapshot.test.ts` 가 모든 동물·꾸미기·소품·카드의 완성된 그림을 해시로 저장해 둔다. 그림이 바뀌면 이 시험이 실패한다. 일부러 바꿨다면 바뀐 그림을 눈으로 확인한 뒤 `npx vitest run src/shared/visual-snapshot.test.ts -u` 로 새로 저장한다(눈으로 보지 않고 -u 만 하지 않는다).
- **CI**: `.github/workflows/ci.yml` 이 푸시마다 Windows·macOS 에서 타입검사·시험·앱 스모크를 돌린다(스모크는 러너 환경에 따라 실패해도 넘어간다). 맥 문제는 여기서 먼저 잡는다.
- **이벤트 운영**: 기간 한정 이벤트(미션 보상·동행 보너스 배수)는 `game_events` 표에 한 줄을 넣으면 앱 업데이트 없이 열린다. 방법은 `docs/events.md`.
- **화면 테스트 사이트**: `npm run demo` 가 실제 렌더러 코드를 가짜 통로·예시 데이터로 브라우저에서 띄우는 페이지(`static/demo/`)를 만든다. 프로젝트 폴더를 정적 서버로 띄우고 `/static/demo/hub.html` 을 열면 펫 화면(소품·친구 펫 조작, 말풍선 시험)·경매장·친구·옷장·설정·우클릭 메뉴를 한 곳에서 볼 수 있다. 메인 프로세스·서버는 쓰지 않으므로 Electron 창 안의 투명도·클릭 통과는 여기서 확인할 수 없다.
- **이름(Dotchi Pet)과 옛 식별자**: 사용자에게 보이는 이름만 Dotchi Pet 로 바꿨다(앱 표시 이름·설치 파일·알림·웹·README). **바꾸지 않은 것**(바꾸면 기존 사용자가 끊긴다): 앱 id `com.desktop-tamagotchi.app`, 데이터 폴더 `desktop-tamagotchi`(`%APPDATA%`), 로그인 딥링크 `desktop-tamagotchi://`(Supabase·GitHub 설정에도 등록돼 있다), npm 패키지 이름(`desktop-tamagotchi`), 윈도 실행 파일 이름(`Desktop Tamagotchi.exe`: 로그인 시 자동 실행 등록이 이 경로를 가리킨다), **맥 zip 이름 `Desktop-Tamagotchi-<버전>-mac-*.zip` 과 그 안의 `Desktop Tamagotchi.app`**(옛 버전의 맥 자동 업데이트가 이 이름만 찾는다). 새 맥 업데이터는 `Dotchi Pet-…` 이름도 받아들인다. 대부분 사용자가 새 버전으로 넘어온 뒤 맥 zip·앱 이름도 Dotchi Pet 로 바꾼다.
- **서버 표를 읽을 때 소유자를 거른다**: `pets` 의 읽기 규칙은 경매장에 올라온 남의 펫도 보여 준다(마켓 화면용). "내 것"을 읽을 때는 항상 `owner_id` 가 내 `user_id` 인 것만 쓴다(2026-11-30 남의 오리가 내 컬렉션에 보인 사고). 새로 읽는 표가 있으면 그 표의 읽기 규칙(`supabase/migrations`)부터 확인한다.
- **저장소 이름**: 2026-11-28 에 GitHub 저장소를 `junhooo111/desktop-tamagotchi` → `junhooo111/dotchi-pet` 로 바꿨다. 옛 주소(raw 공지 파일·릴리스 다운로드·API)는 GitHub 가 넘겨 줘서(확인함) 이미 설치된 앱의 업데이트·공지는 그대로 동작한다. 앞으로 만드는 앱은 새 주소를 쓴다.
- **이름 정리(2026-11-28)**: 이름은 **Dotchi Pet** 하나로 통일했다(앱 표시 이름·설치 파일 `Dotchi-Pet-Setup-…`·웹·저장소). 저장소 `junhooo111/dotchi-pet`, 웹 `dotchi-pet.vercel.app`, Vercel 프로젝트 `dotchi-pet`. (아래 "앱 안의 짧은 이름 Dotchi" 는 이전 구분이며 지금은 쓰지 않는다)(저장소 `junhooo111/dotchi-pet`, 웹 `dotchi-pet.vercel.app`, Vercel 프로젝트 `dotchi-pet`), 앱 안의 짧은 이름은 **Dotchi Pet**. 저장소는 `desktop-tamagotchi` → `dotchi` → `dotchi-pet` 으로 바뀌었고 옛 이름 주소는 모두 GitHub 가 새 저장소로 넘겨 준다(확인함).
- **새 PC/다른 PC에서 이어서 작업**: 준비 순서와 로그인이 필요한 일은 `docs/new-pc-setup.md`. 코드·문서·서버 변경 이력은 저장소에 있고, 로그인 정보와 Claude 의 개인 기억은 PC마다 따로다.
- **하루의 기준은 한국 시간(KST) 자정**(2026-12-01 사용자 지시, 마이그레이션 0042): 서버의 "오늘"(일일 미션·친구 인사·뽑기권 선물·동행·출석·게임머니 한도 등)은 `(now() at time zone 'Asia/Seoul')::date`, 앱의 날짜 키는 `localDay`(KST). 새 하루 단위 규칙은 처음부터 KST 로 만든다. 날짜를 말할 때도 KST 가 기본이다. 이벤트 `starts_at` 은 UTC 로 적되 한국 자정(= UTC 전날 15:00)에 맞춘다.
- **조합·먹이기**(v0.21.1, 화면은 v0.22.0 에서 전용 창 `fusion.html`·`growth.html` 로 분리): 판정은 서버 함수(`pet_fuse`·`cosmetic_fuse`·`pet_feed`·`fusion_state`, 마이그레이션 0043)가 하고 앱은 요청만 한다(로그인 필요). 확률 일반 80·고급 60·희귀 40·특별 20·전설 10%, 같은 등급 4번 연속 실패 뒤 5번째 확정, 재료는 항상 사라진다. 먹이기 = 먹이는 동물 경험치의 60% + 등급 기본값(10·20·40·80·160·320). 값은 서버(SQL)와 `src/shared/fusion.ts` 두 곳에 있으니 바꿀 때 같이 고친다(SQL 시험·`fusion.test.ts` 가 고정). 설명은 docs/fusion-feed.md.
- **레벨 곡선**(2026-12-01 사용자 결정, 서버 0050): 레벨 10 까지는 레벨 L 이 경험치 10×(L-1)² 부터(레벨 10 = 810), **10레벨 이후는 한 레벨에 190 경험치**(= 9→10 레벨 때 필요한 양)로 일정하다. 앱은 `pet.ts` 의 `levelOf`·`xpForLevel`·`LEVEL_STEP_XP`, 서버는 `level_of()` 와 생성 열 `pets.level` 이고 **두 곳이 같아야 한다**(`supabase/tests/security.test.ts` 가 값을 나란히 비교한다). 경험치→레벨을 쓰는 곳은 이 함수만 쓰고 직접 `sqrt` 로 계산하지 않는다. 프로필 카드 서버 함수(Edge `card`)는 앱 코드를 묶어 쓰므로 곡선을 바꾸면 `npm run build:function` + 배포도 해야 한다.
- **패시브**(서버 0051, 앱 `src/shared/passive.ts`): 키우는 펫의 레벨 단계(10·20·30·40·50)가 먹이기 효율(%)·조합 성공 확률(%p)·선물 상자 뽑기권 확률(%p)에 더해진다. 표가 서버(`_passive_of`)와 앱 두 곳에 있어서 바꿀 때 함께 고친다(`supabase/tests/passive.test.ts` 가 나란히 비교). 먹이기·조합 직전에 앱이 키우는 펫의 경험치를 서버에 먼저 올린다(`flushActiveProgress`). 선물 상자 확률만 앱이 굴린다. 설계와 보류한 모험·진화는 docs/adventure-design.md.
- **개체 전환 이후 새 코드**: 종 id 로 동물을 찾던 곳은 `bestOf(collection, 종)`(경험치 높은 한 마리), 개체는 `collection.pets[id]`, 키우는 동물은 `activeOwned`·`activeSpecies`. 내 펫 목록의 필터·정렬은 순수 함수 `src/shared/pet-list.ts`(시험 포함). 조합·먹이기는 이 개체 모델 위에 얹을 예정(재료 규칙: 잠근·판매 중·맡긴 동물 제외. 키우는 동물과 마지막 한 마리는 2026-12-01 0046 부터 쓸 수 있다).
