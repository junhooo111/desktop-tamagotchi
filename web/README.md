# 웹사이트 (1단계: 읽기 전용)

앱의 컬렉션·친구·랭킹을 웹에서 보고, 공개 프로필(`#/u/<GitHub 이름>`)을 공유하는 사이트. 계획은 [docs/web-plan.md](../docs/web-plan.md).

Vite + React + TypeScript. 앱의 그림·규칙 코드(`../src/shared`)를 `@shared` 별칭으로 그대로 가져다 쓴다.

## 실행

```powershell
cd web
npm install
npm run dev        # http://localhost:5173
npm run build      # dist/ 에 정적 파일을 만든다
```

- **로그인 없이 보기**: 홈의 "친구의 펫 구경하기"나 `#/u/<GitHub 이름>`(공개 프로필)은 로그인 없이 된다.
- **로그인 화면 미리보기**: 개발 서버에서 주소에 `?demo=1` 을 붙이면(`http://localhost:5173/?demo=1#/me`) 로그인한 것처럼 예시 데이터로 모든 화면을 볼 수 있다(서버·GitHub 로그인 불필요, 배포본에서는 꺼져 있다).

## GitHub 로그인을 쓰려면

Supabase 대시보드 → Authentication → URL Configuration → **Redirect URLs** 에 사이트 주소를 추가한다(개발: `http://localhost:5173`, 배포: 실제 주소). 앱이 쓰는 GitHub OAuth 설정은 그대로 쓴다(콜백 주소는 Supabase 의 것).

## 환경 변수(선택)

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 로 서버 주소·공개 키를 덮어쓸 수 있다(기본값은 앱과 같은 프로젝트). 비밀 키는 절대 넣지 않는다.

## 배포

Vercel 에 올려 두었다: **https://dotchi-pet.vercel.app** (프로젝트 `dotchi-pet`, 계정 junhooo111). 공유하는 그림 코드가 상위 폴더(`src/shared`)에 있어서 저장소 **루트**에서 올린다. 루트의 `vercel.json` 이 빌드(`cd web && npm ci && npm run build`)와 출력 폴더(`web/dist`)를 정하고, `.vercelignore` 가 웹에 필요 없는 폴더를 뺀다.

```powershell
npx vercel deploy --prod --yes     # 저장소 루트에서
```

- 해시 라우팅(`#/...`)이라 따로 리다이렉트 설정이 필요 없다.
- **자동 배포**: GitHub 저장소 `junhooo111/dotchi-pet` 이 Vercel 프로젝트에 연결돼 있다(`vercel git connect`). `main` 에 푸시하면 production(`dotchi-pet.vercel.app`)에 자동으로 배포되고, 다른 브랜치·PR 은 미리보기 주소로 배포된다. `vercel.json` 의 `ignoreCommand` 가 `web/`·`src/shared`·배포 설정이 바뀐 푸시만 빌드한다(앱만 바뀐 푸시는 건너뛴다).
- 사용자 지정 도메인은 Vercel 대시보드 → Domains 에서 붙인다.
- **로그인을 쓰려면** Supabase Authentication → URL Configuration 의 **Redirect URLs** 에 `https://dotchi-pet.vercel.app/**` 를 추가해야 한다(Site URL 은 그대로 둬도 된다).
