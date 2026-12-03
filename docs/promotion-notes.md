# 홍보 진행 메모 (2026-12-02 기준)

집 PC에서 이어서 하려고 남긴 메모입니다. 개인 연락처·비밀번호는 적지 않습니다.

## 지금까지 한 것 / 기다리는 것

| 곳 | 상태 | 다음 |
|---|---|---|
| Hacker News | 계정 있음. 댓글 활동 중(Theo Notes, Tachlon 글에 댓글 작성) | 하루 1~2개씩 댓글. 신규 계정은 Show HN이 덜 보일 수 있어 댓글을 먼저 쌓는 중 |
| GeekNews | 2026-12-01 가입. **가입 후 약 7일이 지나야 글 등록 가능**(화면 안내) | 12-08 이후 등록 가능 여부 확인 |
| Reddit / Product Hunt | 가입은 선택 | 서브레딧마다 계정 나이·규칙이 다르니 올릴 곳의 규칙을 먼저 읽기 |
| dev.to | 아직 안 올림 | 아래 "dev.to 글" 참고. **이미지 업로드가 되는 집 PC에서** 올리기 |

일주일쯤 뒤 GeekNews · Show HN · Reddit을 같은 날 함께 올리는 계획입니다. **글에 "macOS 빌드는 실제 Mac에서 검증하지 못했다"는 문구를 꼭 넣을 것.**

## HN 댓글 규칙(스스로 정한 것)

- 내 앱 링크는 댓글에 넣지 않는다(프로필 about에 한 줄만).
- 직접 읽거나 써 본 글에만 쓴다. 써 본 척하지 않는다(README만 읽었으면 "README를 읽고 궁금했다"로 쓴다).
- 하루 1~2개, 구체적인 질문이나 경험 하나를 담는다. 업보트 부탁·다중 계정 금지.
- 댓글 후보는 `https://news.ycombinator.com/show` 와 `newest`에서 점수·댓글이 적은 글.

## dev.to 글

### 올리는 순서
1. dev.to에 GitHub로 로그인 → **Create Post**
2. 제목, 대표 이미지(Add a cover image), 태그 최대 4개(`showdev`, `electron`, `typescript`, `opensource` 등)
3. 본문 Markdown 붙여 넣기, 이미지는 끌어다 놓기
4. **Save draft** → 미리보기 → **Publish**
5. 글 끝에 저장소 링크: https://github.com/junhooo111/dotchi-pet
6. AI 도움을 받았다면 본문 끝에 한 줄로 밝히고, 올리기 전에 dev.to의 AI 관련 가이드라인을 한 번 읽을 것

### 쓸 이미지(저장소에 이미 있음)
`docs/images/gif/` 의 `gacha.gif`, `growth.gif`, `inspect.gif`, `wardrobe.gif`, `zoo.gif`, 그리고 `docs/images/hero.svg`.
GitHub raw 주소로 링크해도 보입니다: `https://raw.githubusercontent.com/junhooo111/dotchi-pet/main/docs/images/gif/zoo.gif`

### 글 주제 후보
1. **이미지 파일 없이 문자 격자만으로 그린 픽셀아트 엔진**(추천, 아래 초안)
2. Supabase RLS·RPC로 뽑기·경매·친구 기능을 만들고 SQL을 PGlite로 테스트한 방법
3. 의존성 없이 만든 GIF 인코더로 README GIF 만들기
4. 코드 서명이 없어서 겪는 설치 경고와 SignPath 무료 서명 준비 과정
5. 1인 개발에서 AI 에이전트와 릴리스 절차를 자동화한 경험

### 초안: 픽셀아트 엔진 (DRAFT — 사실 확인 후 다듬어서 사용)

> 제목 후보: *I drew 39 pixel pets without a single image file*
>
> 아래는 코드에서 확인한 사실 기준의 뼈대입니다. 숫자(종 수, 꾸미기 수)는 올리기 전에 최신 README와 맞추세요.

```markdown
Dotchi Pet is a free, open-source desktop pet (Electron + TypeScript): a pixel animal that lives on your desktop, reacts to what you do, and can be collected, dressed up and shared with friends.

One decision shaped the whole project: **there are no image files for the pets.** Every animal, outfit and animation is generated from code.

## Sprites are just strings

Each frame is an array of strings. A `.` is transparent, and every other character is a palette key:

(여기에 짧은 격자 예시 코드 블록을 넣기: 실제 프레임 몇 줄을 `spriteSet('cat', 'adult')` 결과에서 뽑아 붙이기)

A species is a small spec (body shape, ears, tail, colors), not a drawing. The engine renders the spec into dozens of frames: standing, sitting, walking, running, sleeping, eating, jumping, climbing and more.

## Dressing up is a layer, not a new drawing

Hats, neck items, effects and props are placed on top of the generated frames, so every outfit works on every animal and every pose. Color variants are palette tints.

Headwear is drawn relative to each animal's head size and then snapped to the same 2x2-pixel grid as the body, so a cap, a chef hat or a pair of wings keeps the animals' pixel size instead of looking sharper than the pet wearing it. Legendary items go one step further: they animate when worn (wings flap, flame crowns flicker, necklaces glint) by post-processing the finished frames in two phases.

(여기에 `docs/images/gif/wardrobe.gif` 또는 `zoo.gif`)

## Why this was worth it

- Adding an animal means writing a spec, not drawing a sprite sheet.
- Tests can check the art: a snapshot of image hashes catches accidental changes.
- The same code draws the pets on the desktop, in the web app, and on shareable profile cards.

Code: https://github.com/junhooo111/dotchi-pet
```

(본문 영어 문장은 올리기 전에 직접 읽고 어색한 부분을 고칠 것. 코드 예시와 숫자는 저장소 코드에서 확인해서 채우기.)

## 개발 쪽 현황(참고)
- v0.30.0: 종별 이동속도·활동성, 새 종류는 날아다님.
- v0.31.0: 종마다 고유 행동(펭귄은 배로 미끄러지기, 앵무새는 노래 등 39종 모두), 거북이·현무 그림 다듬기, FE 지식 확인 보상. 홍보 글에 "동물마다 습성에 맞는 행동이 있다"를 넣을 수 있음.
- v0.32.0(2026-12-03): 머리·목 장식을 동물과 같은 도트 크기로 다시 그림, 전설 꾸미기 고유 애니메이션(날개 파닥·불꽃 왕관 일렁임 등), 크리스마스 소품 보강, 친구 펫도 벽타기·매달리기. 영상·GIF 에 전설 꾸미기를 입은 모습을 쓰면 눈에 잘 띔(docs/images/gif/wardrobe.gif 는 아직 옛 그림이라 다시 만들지 확인).
- v0.29.0: 크리스마스 이벤트(2026-12-02 12:00 ~ 12-27 0시 KST). 하루 1개씩 한정 꾸미기 6종.
- v0.29.1: 내 펫 목록 초상화가 꾸미기를 입고 움직임.
- 이벤트 선물이 실제 계정에 잘 오는지는 12시 이후 확인 필요(SQL 테스트로만 검증함).
