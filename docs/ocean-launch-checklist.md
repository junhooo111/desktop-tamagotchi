# 바다 팩 열기 체크리스트 (내부용)

> 2026-12-04: 사용자 결정으로 v0.39.0 에 바다 팩을 열었다. 클라이언트 이동(packs.ts)·README·공지·선물 10장은 반영 완료, DB 는 `0066`(팩 이동·가중치·열기)·`0067`(선물 상한 10장)을 릴리스 직후 `supabase db push` 한다.

바다 팩은 정식 출시 전까지 README·뉴스·릴리스 노트 등 사용자 대상 문구에 언급하지 않는다.

## 1. 거북이·펭귄 이동 (열기 당일에만)

로스터상 바다 팩에 거북이·펭귄이 들어가지만, 지금 옮기면 기본 팩 사용자의 컬렉션이 깨지므로 열기 당일에 한꺼번에 옮긴다.

- DB: `supabase/pending/0066_ocean_open.sql` 을 `supabase/migrations/` 로 옮겨 적용 (거북이·펭귄 pack_id 이동 + 팩 가중치 재계산 + 팩 활성화).
- 클라이언트: `src/shared/packs.ts` 의 `PACK_OF_SPECIES` 에 `turtle: 'ocean'`, `penguin: 'ocean'` 추가.
- 시험(옮기면 깨지는 것 12건, 모두 "기본 42종 → 40종" 기대값):
  - `src/renderer/collection.test.ts` 3건
  - `src/shared/additions.test.ts` 1건
  - `src/shared/animals-202612.test.ts` 1건 (특별 9 → 8, 전체 42 → 40)
  - `src/shared/collection.test.ts` 4건 (등급 합계·rollSpecies 구간·옮겨 오기·화면 값)
  - `src/shared/readme-release.test.ts` 2건 (README 의 동물 수)
  - `supabase/tests/learning-gacha.test.ts` 1건 (서버 42종)
- 기본 팩 시작 동물(main.ts)에 거북이·펭귄이 들어 있는지 확인.

## 2. 열기 전 작업

- [ ] `0062`~`0065` 적용 (사용자가 `npx supabase db push --linked --yes`)
- [ ] 가중치 재계산(0066) — 팩별 등급 합계가 50/24/15/7/3/1 이 되는지 검증 select 확인
- [ ] `packs` 행: `active = true`, `open_at`, `min_client_version` 설정
- [ ] 카드 Edge Function 재배포 (`npm run build:function` + CLAUDE.md 의 배포 명령)
- [ ] 합성(fusion) 결과 팩 선택(`p_pack`) 동작 확인
- [x] 카드 꾸미기 화면의 동물 목록은 모든 동물을 보여 준다(바다 팩이 열리므로 필터 없음)
- [ ] 실제 Electron 앱에서 물 연못·거품·special 연출 확인
- [ ] README(ko/en)·뉴스·릴리스 노트에 바다 팩 문구 추가 (열기 당일에만)
