# 새 PC에서 이어서 작업하기 (체크리스트)

다른 PC(또는 새 PC)에서 이 저장소를 받아 Claude Code 로 이어서 작업할 때 따라 한다. 코드·문서·서버 변경 이력은 저장소에 있어서 받으면 따라오고, **로그인 정보와 Claude 의 기억만** 그 PC에서 새로 준비한다.

## 0. 먼저 알아 둘 것

| 저장소에 있어서 따라오는 것 | 그 PC에서 새로 해야 하는 것 |
|---|---|
| 앱·웹(`web/`)·서버 SQL·카드 함수 코드 | GitHub·Supabase 로그인(PC마다 따로) |
| `CLAUDE.md`(작업 규칙), `docs/`(결정·이유) | Node 24 이상, Git, GitHub CLI 설치 |
| 서버 변경 이력 `supabase/migrations/` | 맥용 zip 을 만들 때만: 진짜 Python 3 |
| 웹 자동 배포(Vercel 이 저장소에 연결됨), CI | Claude 의 개인 기억(메모리)은 따라오지 않음 |

서버(DB)는 Supabase 클라우드에 있어서 **로컬에 서버를 띄울 필요가 없다.** SQL 시험(`npx vitest run supabase`)은 PC 안에서 돈다.

## 1. 도구 설치

- Git, [GitHub CLI](https://cli.github.com/)(`gh`), **Node 24 이상**(22.13 이하에서는 화면 시험이 시작도 못 한다)
- (맥용 zip 을 만들 때만) 진짜 Python 3 — Windows 의 "Microsoft Store 안내용 python" 은 안 된다. 실제 설치 후 `PYTHON=<경로> npm run pack:mac`

## 2. 저장소 받기

```powershell
gh auth login                                   # GitHub 로그인(브라우저 승인)
git clone https://github.com/junhooo111/dotchi-pet.git
cd dotchi-pet
npm install
cd web; npm install; cd ..
```

- 커밋 작성자: 이 저장소는 공개라서 GitHub 가 알려 주는 noreply 주소를 쓴다 → `git config --local user.name junhooo111`, `git config --local user.email 26132746+junhooo111@users.noreply.github.com`. (회사 PC 라면 회사 계정으로 커밋하지 않게 꼭 확인한다.)
- 로컬 폴더 이름은 아무거나 괜찮다(옛 `desktop-tamagotchi` 일 필요 없음).
- 작업을 시작하기 전에 항상 `git pull`. 두 PC에서 같은 브랜치를 동시에 고치면 충돌한다.

## 3. 동작 확인

```powershell
npm run typecheck
npx vitest run                  # 전체 시험(SQL 시험 포함, 1900개 이상)
npm run smoke                   # 앱 창을 잠깐 띄워 오류가 없는지 확인
cd web; npm run build           # 웹 빌드
```

시험이 통과하면 준비된 것이다.

## 4. 필요할 때만 하는 로그인

| 하려는 일 | 필요한 것 |
|---|---|
| 코드만 고치고 푸시 | `gh` 로그인만. 웹은 `main` 푸시로 **자동 배포**(Vercel 로그인 불필요) |
| 서버 DB 변경 적용 | `npx supabase login` → `npx supabase link --project-ref bqsidhjdxoxtrmmymwej`. 그다음 SQL 시험 통과 후 `npx supabase db push --linked --yes` |
| 카드 함수(Edge Function) 배포 | 같은 Supabase 로그인 + `npm run build:function` + `npx supabase functions deploy card --no-verify-jwt --use-api --remote=bqsidhjdxoxtrmmymwej --yes` |
| 앱 릴리스 | `gh` 로그인. 절차는 `CLAUDE.md` 의 "릴리스 절차" |
| 웹을 손으로 배포 | `npx vercel login` 후 저장소 **루트**에서 `npx vercel deploy --prod --yes` (보통은 자동 배포라 필요 없다) |

**비밀 값은 저장소에 없다.** GitHub OAuth 클라이언트 시크릿 같은 값은 Supabase 대시보드에만 있다(원래 그래야 한다). 앱·웹이 쓰는 주소와 공개 키는 `src/shared/backend.ts` 에 이미 들어 있다.

## 5. Claude Code 로 이어서 할 때

1. 저장소 폴더에서 Claude Code 를 연다. `CLAUDE.md` 를 읽는다 — 마이그레이션 절차, 릴리스 절차, **바꾸면 안 되는 옛 식별자**(데이터 폴더 `desktop-tamagotchi`, 로그인 딥링크 `desktop-tamagotchi://`, 앱 id, 맥 zip 이름 등)가 적혀 있다.
2. 지금까지의 결정과 이유는 `docs/worklog.md`(시간순), `docs/web-plan.md`(웹 계획과 3b 설계), `docs/events.md`(이벤트 여는 법), `docs/error-reporting.md`(익명 오류 수집)에 있다.
3. **Claude 의 개인 기억은 PC마다 따로다.** 사용자 선호나 다른 저장소(이력서·포트폴리오·프로필)와 얽힌 약속은 이 저장소에 없다. 필요하면 처음에 말로 알려 준다. 중요한 규칙은 `CLAUDE.md` 에 적어 두면 어느 PC 에서든 따라온다.

## 6. 막히면

| 증상 | 원인·해결 |
|---|---|
| `npx vitest run` 에서 "Failed to start forks worker" | Node 가 낮다 → Node 24 이상 |
| `gh`/`git push` 가 거절됨 | `gh auth status` 확인, 작성자 이메일이 noreply 주소인지 확인 |
| `supabase db push` 가 인증 오류 | `npx supabase login` 을 이 PC에서 안 했다 |
| 웹이 안 올라감 | Vercel 은 `main` 푸시만 배포한다. 앱만 바뀐 푸시는 일부러 건너뛴다(`vercel.json` 의 `ignoreCommand`) |
| `pack:mac` 이 파이썬 오류 | 진짜 Python 3 를 `PYTHON` 환경 변수로 넘긴다 |

## 7. 이 저장소와 이어지는 다른 저장소(선택)

앱 변경이 이력서·포트폴리오·프로필에도 반영되는 구조다(`private-resume-portfolio` → 포트폴리오 사이트, 프로필 README). 이 저장소들은 같은 부모 폴더 아래 형제 폴더로 받으면 동기화 스크립트가 경로를 알아서 찾는다. 이 문서의 범위는 아니며, 해당 저장소의 `CLAUDE.md` 를 따른다.
