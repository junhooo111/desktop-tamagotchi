/** 네발 동물 4종의 생김새(색·귀·꼬리·무늬). */
import { tone } from './color.js';
import type { QuadSpec } from './quadruped.js';
import { makeLook } from './types.js';

export const CAT: QuadSpec = {
  look: makeLook({
    fur: '#f0a04b',
    outline: '#3b2f2f',
    belly: tone('#fbe3c0'),
    accent: tone('#c97a2b'),
    inner: tone('#f4a6b8'),
    nose: '#f4a6b8',
    eye: '#3b2f2f',
  }),
  ears: 'cat',
  tail: 'cat',
  snout: false,
  whiskers: false, // 수염은 작은 얼굴을 어수선하게 만들어서 뺐다
  stripes: false, // 줄무늬·양말 같은 잔무늬는 "대충 생겨야 귀엽다"는 의견에 따라 뺐다(코드는 남겨 둠)
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  // 더 귀엽게: 머리는 크고 둥글게, 몸은 짧고 작게(2등신에 가깝게), 눈은 뒤로 옮겨 입가에 여유를 준다
  head: { cx: 20.6, cy: 13.4, rx: 7.6, ry: 6.8 },
  eyeAt: 0.1,
  bodyScale: { rx: 0.9, ry: 0.94 },
};

export const DOG: QuadSpec = {
  look: makeLook({
    fur: '#d2a679',
    outline: '#3b2f2f',
    belly: tone('#f5e1c0'),
    accent: tone('#8a5a2b'),
    inner: tone('#f4a6b8'),
    nose: '#3b2f2f',
    eye: '#3b2f2f',
  }),
  ears: 'dog',
  tail: 'dog',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: true,
  shell: false,
  haunch: false,
  socks: false,
};

export const RABBIT: QuadSpec = {
  look: makeLook({
    fur: '#f4f4f4',
    outline: '#3b2f2f',
    belly: tone('#ffffff'),
    accent: tone('#dcdcdc'),
    inner: tone('#f4a6b8'),
    nose: '#f4a6b8',
    eye: '#3b2f2f',
  }),
  ears: 'rabbit',
  tail: 'rabbit',
  snout: false,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: true,
  socks: false,
  head: { cx: 21.2, cy: 15, rx: 6.4, ry: 5.8 },
  // 깡충 걷는 토끼는 뛰어도 몸이 늘어나지 않아 줄이지 않는다(앉아서 숨쉬는 1칸 차이가 줄이면 사라진다)
  fit: { size: 1, shift: 0 },
};

export const TURTLE: QuadSpec = {
  look: makeLook({
    fur: '#9bd37a',
    outline: '#3b2f2f',
    belly: tone('#f4e6aa'),
    accent: tone('#4e9f50'),
    inner: tone('#f4a6b8'),
    nose: '#3b2f2f',
    eye: '#3b2f2f',
  }),
  ears: 'none',
  tail: 'turtle',
  snout: false,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: true,
  haunch: false,
  socks: false,
  head: { cx: 25.4, cy: 19.8, rx: 4.2, ry: 3.8 },
  bodyScale: { rx: 1.06, ry: 1.12 },
};

/** 여우: 뾰족한 귀와 긴 주둥이, 풍성한 꼬리 */
export const FOX: QuadSpec = {
  look: makeLook({
    fur: '#e8743b',
    outline: '#3b2f2f',
    belly: tone('#fff4e6'),
    accent: tone('#5a3426'),
    inner: tone('#f4a6b8'),
    nose: '#3b2f2f',
    eye: '#3b2f2f',
  }),
  ears: 'cat',
  tail: 'cat',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 20.6, cy: 13.6, rx: 7, ry: 6.2 },
  bodyScale: { rx: 0.95, ry: 0.92 },
};

/** 햄스터: 공처럼 동그란 몸에 짧은 다리, 빵빵한 볼, 큰 동그란 귀, 등의 갈색 무늬, 꼬리는 거의 없다 */
export const HAMSTER: QuadSpec = {
  look: makeLook({
    fur: '#eac690',
    outline: '#3b2f2f',
    belly: tone('#fff5e0'),
    accent: tone('#c98a4b'),
    inner: tone('#f4a6b8'),
    nose: '#f08aa0',
    eye: '#3b2f2f',
  }),
  ears: 'round',
  tail: 'none',
  snout: false,
  whiskers: false,
  stripes: false,
  patch: true,
  shell: false,
  haunch: false,
  socks: false,
  cheeks: true,
  legScale: 0.42,
  head: { cx: 18.8, cy: 16.2, rx: 7.8, ry: 6.6 },
  eyeAt: 0.1,
  bodyScale: { rx: 0.98, ry: 1.3 },
};

// ---- 일반 동물 추가 5종 중 네발 4종(부엉이는 bird-species.ts) ----

/** 판다: 하얀 몸, 까만 귀·눈 무늬·다리 */
export const PANDA: QuadSpec = {
  look: makeLook({
    fur: '#f6f6f2',
    outline: '#5a5a6a',
    belly: tone('#ffffff'),
    accent: tone('#1c1c24'),
    inner: tone('#9a9aa8'),
    nose: '#2b2b33',
    eye: '#ffffff',
  }),
  ears: 'round',
  tail: 'rabbit',
  snout: false,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  markings: 'panda',
  darkLegs: true,
  head: { cx: 20.4, cy: 14.4, rx: 7.4, ry: 6.4 },
  eyeAt: 0.12,
  bodyScale: { rx: 1.02, ry: 1.08 },
};

/** 곰: 갈색 몸, 동글동글 귀, 도톰한 주둥이 */
export const BEAR: QuadSpec = {
  look: makeLook({
    fur: '#a9703b',
    outline: '#3b2f2f',
    belly: tone('#e2bd8c'),
    accent: tone('#7a4a24'),
    inner: tone('#e2bd8c'),
    nose: '#3b2f2f',
    eye: '#3b2f2f',
  }),
  ears: 'round',
  tail: 'rabbit',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 20.4, cy: 14.4, rx: 7.2, ry: 6.4 },
  bodyScale: { rx: 1.08, ry: 1.1 },
};

/** 돼지: 분홍 몸, 뾰족 귀, 큼직한 코, 동그란 꼬리 */
export const PIG: QuadSpec = {
  look: makeLook({
    fur: '#ffb3c4',
    outline: '#5a3040',
    belly: tone('#ffd6df'),
    accent: tone('#ff8fa8'),
    inner: tone('#ff8fa8'),
    nose: '#d9627f',
    eye: '#3b2f2f',
  }),
  ears: 'cat',
  tail: 'rabbit',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 20.6, cy: 14.6, rx: 7.4, ry: 6.4 },
  eyeAt: 0.12,
  bodyScale: { rx: 1.06, ry: 1.06 },
};

/** 양: 뭉게뭉게 하얀 털, 까만 얼굴·다리, 늘어진 귀 */
export const SHEEP: QuadSpec = {
  look: makeLook({
    fur: '#f7f4ea',
    outline: '#5a5a6e',
    belly: tone('#ffffff'),
    accent: tone('#24242c'),
    inner: tone('#9a9aa8'),
    nose: '#ff9db0',
    eye: '#ffffff',
  }),
  ears: 'dog',
  tail: 'rabbit',
  snout: false,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  mane: 'ruff',
  darkFace: true,
  darkLegs: true,
  head: { cx: 20.8, cy: 14.4, rx: 6.6, ry: 6 },
  bodyScale: { rx: 1.14, ry: 1.16 },
};

// ---- 히든 동물(뽑기에서만 나온다) ----

/** 용: 붉은 몸, 등의 가시, 곧은 금빛 뿔과 금빛 날개 */
export const DRAGON: QuadSpec = {
  look: makeLook({
    fur: '#d9423e',
    outline: '#3b2f2f',
    belly: tone('#ffd58a'),
    accent: tone('#7a1626'),
    inner: tone('#ff8a3c'),
    beak: tone('#f5b83a'),
    nose: '#3b2f2f',
    eye: '#3b2f2f',
  }),
  ears: 'none',
  tail: 'cat',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  horns: 'pair',
  crest: 'spikes',
  bodyWings: true,
  head: { cx: 20.8, cy: 14, rx: 7, ry: 6.2 },
  bodyScale: { rx: 1, ry: 1 },
};

/** 청룡: 푸른 몸, 갈라진 뿔, 코 옆으로 흐르는 긴 수염, 등의 지느러미(날개는 없다) */
export const AZURE: QuadSpec = {
  look: makeLook({
    fur: '#3a9fd6',
    outline: '#22324e',
    belly: tone('#d8f4ff'),
    accent: tone('#1c5f94'),
    inner: tone('#9fe6ff'),
    beak: tone('#ffe9a0'),
    nose: '#22324e',
    eye: '#22324e',
  }),
  ears: 'none',
  tail: 'cat',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  horns: 'antler',
  crest: 'fin',
  streamers: true,
  head: { cx: 20.8, cy: 14, rx: 7, ry: 6.2 },
  bodyScale: { rx: 1.04, ry: 0.9 },
  tailScale: 1.5,
  ringTail: 'tip',
  tailBend: { angle: 10, curl: 8 },
};

/** 백호: 따뜻한 흰 털에 굵은 검은 줄무늬, 이마의 왕(王)자, 풍성한 볼 털, 파란 눈 */
export const WHITETIGER: QuadSpec = {
  look: makeLook({
    fur: '#f8f3e8',
    outline: '#2b2b3a',
    belly: tone('#ffffff'),
    accent: tone('#46506b'), // 줄무늬는 먹색 대신 부드러운 청회색
    inner: tone('#ffa3b5'),
    nose: '#ff8fa3',
    eye: '#2f6fe0',
  }),
  ears: 'cat',
  tail: 'cat',
  snout: false,
  whiskers: false,
  stripes: true,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  markings: 'tiger',
  mane: 'ruff',
  head: { cx: 20.6, cy: 13.4, rx: 7.8, ry: 6.8 },
  eyeAt: 0.1,
  bodyScale: { rx: 1, ry: 1.04 },
  ringTail: true,
};
/** 현무: 검푸른 등딱지를 짊어진 거북 */
export const TORTOISE: QuadSpec = {
  look: makeLook({
    fur: '#5f8c96',
    outline: '#1f2a3a',
    belly: tone('#d6e4e4'),
    accent: tone('#233a5e'),
    inner: tone('#9fc3cc'),
    nose: '#1f2a3a',
    eye: '#d83a3a',
  }),
  ears: 'none',
  tail: 'snake',
  snout: false,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: true,
  haunch: false,
  socks: false,
  head: { cx: 25.4, cy: 19.8, rx: 4.2, ry: 3.8 },
  bodyScale: { rx: 1.06, ry: 1.12 },
};

/** 기린(麒麟): 황금빛 몸, 곧은 외뿔, 불꽃 갈기, 등의 갈색 무늬 */
export const QILIN: QuadSpec = {
  look: makeLook({
    fur: '#f2c14e',
    outline: '#3b2f2f',
    belly: tone('#fff3c8'),
    accent: tone('#b4701f'),
    inner: tone('#ff6a2c'),
    beak: tone('#fff0a8'),
    nose: '#3b2f2f',
    eye: '#3b2f2f',
  }),
  ears: 'round',
  tail: 'dog',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  horns: 'single',
  mane: 'flame',
  hooves: true,
  ringTail: 'tip',
  tailScale: 1.2,
  legScale: 1.1,
};

/** 수달: 길고 낮은 몸, 작고 둥근 귀, 통통한 꼬리, 볼의 수염 */
export const OTTER: QuadSpec = {
  look: makeLook({
    fur: '#8a5a3b',
    outline: '#3a271c',
    belly: tone('#ead2a8'),
    accent: tone('#5e3b25'),
    inner: tone('#d9a98a'),
    nose: '#2b1d17',
    eye: '#2b1d17',
  }),
  ears: 'none',
  tail: 'turtle',
  snout: false,
  whiskers: true,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 21, cy: 14.6, rx: 6.6, ry: 5.6 },
  bodyScale: { rx: 1.14, ry: 0.84 },
  legScale: 0.78,
};

/** 알파카: 긴 목처럼 높이 얹힌 얼굴, 뾰족한 귀, 복슬복슬한 털, 긴 다리 */
export const ALPACA: QuadSpec = {
  look: makeLook({
    fur: '#e4cba3',
    outline: '#4a3a2a',
    belly: tone('#fff4df'),
    accent: tone('#9a7a55'),
    inner: tone('#f2b9a8'),
    nose: '#6b4a38',
    eye: '#2b1d17',
  }),
  ears: 'cat',
  tail: 'rabbit',
  snout: false,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 21, cy: 11.9, rx: 5.9, ry: 6.5 },
  bodyScale: { rx: 0.96, ry: 0.98 },
  legScale: 1.18,
  mane: 'ruff',
};

/** 너구리: 회색 털, 눈을 가로지르는 가면 무늬, 고리무늬 꼬리 */
export const RACCOON: QuadSpec = {
  look: makeLook({
    fur: '#9aa1ab',
    outline: '#2f3238',
    belly: tone('#e9ecef'),
    accent: tone('#3d4048'),
    inner: tone('#d9a9b3'),
    nose: '#25272b',
    eye: '#f4f4f4',
  }),
  ears: 'round',
  tail: 'cat',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 20.8, cy: 14, rx: 6.9, ry: 6 },
  bodyScale: { rx: 1, ry: 0.96 },
  markings: 'mask',
  ringTail: true,
};

// ---- 특별 등급: 고해상도(32x32 그대로 + 음영, art/fine.ts) ----

/** 사자: 황금빛 털, 얼굴을 빙 두른 큼직한 갈기, 끝이 술 같은 꼬리 */
export const LION: QuadSpec = {
  look: makeLook({
    fur: '#e2a847',
    outline: '#3a2616',
    belly: tone('#f7deaa'),
    accent: tone('#7a4a1f'),
    inner: tone('#93501f'),
    nose: '#6b3a2a',
    eye: '#2b1a10',
  }),
  ears: 'round',
  tail: 'dog',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 21, cy: 13.8, rx: 6.2, ry: 5.8 },
  bodyScale: { rx: 1, ry: 0.98 },
  mane: 'lion',
  ringTail: 'tip',
};

/** 레서판다: 붉은 털, 하얀 볼과 눈썹, 검은 다리와 배, 고리무늬 꼬리 */
export const REDPANDA: QuadSpec = {
  look: makeLook({
    fur: '#c9532b',
    outline: '#3b1c14',
    belly: tone('#4d2a22'),
    accent: tone('#3a1f19'),
    inner: tone('#f6efe4'),
    nose: '#1f1411',
    eye: '#1f1411',
  }),
  ears: 'round',
  tail: 'cat',
  snout: false,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 20.8, cy: 14, rx: 7.1, ry: 6.2 },
  bodyScale: { rx: 1, ry: 0.94 },
  markings: 'cheeks',
  ringTail: true,
  tailScale: 1.4,
  darkLegs: true,
};

/** 북극여우: 눈처럼 흰 털에 푸른 그늘, 짧고 둥근 귀, 풍성한 꼬리 */
export const ARCTICFOX: QuadSpec = {
  look: makeLook({
    fur: '#f1f6fb',
    outline: '#33445a',
    belly: tone('#ffffff'),
    accent: tone('#9db8d6'),
    inner: tone('#efc3cd'),
    nose: '#26303d',
    eye: '#26303d',
  }),
  ears: 'round',
  tail: 'cat',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 20.6, cy: 13.8, rx: 6.8, ry: 6 },
  bodyScale: { rx: 0.96, ry: 0.94 },
  ringTail: 'tip',
  tailScale: 0.9,
};

// ---- 전설 등급 ----

/** 유니콘: 하얀 몸, 금빛 외뿔, 보랏빛 불꽃 갈기, 발굽 */
export const UNICORN: QuadSpec = {
  look: makeLook({
    fur: '#f8f4ff',
    outline: '#4a3a66',
    belly: tone('#ffffff'),
    accent: tone('#c9a8f0'),
    inner: tone('#b07cf0'),
    beak: tone('#ffd34a'),
    nose: '#c07aa8',
    eye: '#3a2a55',
  }),
  ears: 'cat',
  tail: 'cat',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 21, cy: 12.6, rx: 6.2, ry: 6 },
  bodyScale: { rx: 1, ry: 0.96 },
  legScale: 1.12,
  horns: 'single',
  mane: 'flame',
  hooves: true,
  tailScale: 1.15,
};

/** 구미호: 크림빛 여우에 꼬리가 여러 갈래로 펼쳐지고, 끝은 불꽃빛 */
export const KUMIHO: QuadSpec = {
  look: makeLook({
    fur: '#f6e3c6',
    outline: '#5a3420',
    belly: tone('#fffaf0'),
    accent: tone('#ee7a35'),
    inner: tone('#f2a5a0'),
    nose: '#3a2418',
    eye: '#3a2418',
  }),
  ears: 'cat',
  tail: 'cat',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 20.6, cy: 13.6, rx: 6.8, ry: 6 },
  bodyScale: { rx: 0.92, ry: 0.92 },
  ringTail: 'tip',
  tails: 3,
  tailScale: 1.3,
};

// ---- 2026-12 추가 동물 8종: 고급(다람쥐·고슴도치·사슴·젖소), 희귀(늑대·말), 특별(코알라·캥거루) ----

/** 다람쥐: 작고 동그란 몸, 크고 풍성한 꼬리, 볼록한 볼 */
export const SQUIRREL: QuadSpec = {
  look: makeLook({
    fur: '#b9783f',
    outline: '#3b2a1e',
    belly: tone('#f4dcb4'),
    accent: tone('#8e5226'),
    inner: tone('#f4a6b8'),
    nose: '#3b2a1e',
    eye: '#2b1d17',
  }),
  ears: 'cat',
  tail: 'cat',
  tailColor: 'a', // 몸보다 짙은 꼬리가 등 위로 말려 올라간다(다람쥐의 가장 큰 특징)
  tailScale: 1.5,
  tailBend: { angle: 35, curl: 22 },
  snout: false,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: true,
  socks: false,
  cheeks: true,
  head: { cx: 20.8, cy: 14, rx: 6.6, ry: 6 },
  bodyScale: { rx: 0.9, ry: 0.96 },
};

/** 고슴도치: 등을 덮은 짙은 가시, 뾰족한 작은 얼굴, 짧은 다리 */
export const HEDGEHOG: QuadSpec = {
  look: makeLook({
    fur: '#8a6b52',
    outline: '#2e2118',
    belly: tone('#f0d9b8'),
    accent: tone('#4a3626'),
    head: tone('#e6c9a2'),
    inner: tone('#f4a6b8'),
    nose: '#2b1d17',
    eye: '#2b1d17',
  }),
  ears: 'round',
  tail: 'none',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: true,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 22, cy: 16, rx: 6.2, ry: 5.6 },
  bodyScale: { rx: 1.1, ry: 1.1 },
  legScale: 0.7,
  darkLegs: false,
};

/** 사슴: 긴 다리와 가는 몸, 갈라진 뿔, 하얀 배와 작은 꼬리 */
export const DEER: QuadSpec = {
  look: makeLook({
    fur: '#c98b4f',
    outline: '#3b2a1e',
    belly: tone('#f8ead2'),
    accent: tone('#7a4a22'),
    inner: tone('#f4b9a8'),
    beak: tone('#8a5a2b'),
    nose: '#2b1d17',
    eye: '#2b1d17',
  }),
  ears: 'cat',
  tail: 'rabbit',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 21.4, cy: 12.8, rx: 5.6, ry: 6.3 },
  bodyScale: { rx: 0.96, ry: 0.94 },
  legScale: 1.25,
  horns: 'antler',
  hooves: true,
};

/** 젖소: 흰 몸에 검은 얼룩, 짧은 뿔, 늘어진 귀와 분홍 코 */
export const COW: QuadSpec = {
  look: makeLook({
    fur: '#f6f4ee',
    outline: '#2f2a2a',
    belly: tone('#ffffff'),
    accent: tone('#2d2a2d'),
    inner: tone('#f4b6c2'),
    beak: tone('#f1e2b8'),
    nose: '#f2a0b0',
    eye: '#2b1d17',
  }),
  ears: 'dog',
  tail: 'dog',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: true,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 21, cy: 13.8, rx: 6.8, ry: 6.2 },
  bodyScale: { rx: 1.08, ry: 1.02 },
  hooves: true,
};

/** 늑대: 회색 털, 뾰족한 귀와 긴 주둥이, 풍성한 목 털과 꼬리, 호박색 눈 */
export const WOLF: QuadSpec = {
  look: makeLook({
    fur: '#8d96a3',
    outline: '#24282e',
    belly: tone('#e6e9ee'),
    accent: tone('#4a5058'),
    inner: tone('#c9a3ad'),
    nose: '#1f2226',
    eye: '#d99a2b',
  }),
  ears: 'cat',
  tail: 'dog',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: true,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 21, cy: 13.4, rx: 6.8, ry: 5.9 },
  bodyScale: { rx: 1.02, ry: 0.98 },
  mane: 'ruff',
  tailScale: 1.25,
};

/** 말: 길쭉한 얼굴과 긴 다리, 목을 따라 흐르는 짙은 갈기, 발굽 */
export const HORSE: QuadSpec = {
  look: makeLook({
    fur: '#a8683a',
    outline: '#2f2016',
    belly: tone('#c98a55'),
    accent: tone('#3a2416'),
    inner: tone('#2f1d12', { shadow: '#150c06' }),
    nose: '#2b1d17',
    eye: '#2b1d17',
  }),
  ears: 'cat',
  tail: 'dog',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: true,
  head: { cx: 22.4, cy: 11.4, rx: 5, ry: 6.2 },
  bodyScale: { rx: 1.16, ry: 0.9 },
  legScale: 1.4,
  mane: 'flame', // 불꽃 갈기를 짙은 갈색(inner)으로 칠하면 말갈기가 된다
  tailScale: 1.7,
  ringTail: 'tip',
  hooves: true,
};

/** 코알라: 커다란 동그란 귀, 크고 둥근 검은 코, 회색 털, 꼬리는 없다 */
export const KOALA: QuadSpec = {
  look: makeLook({
    fur: '#9aa3ab',
    outline: '#2f343a',
    belly: tone('#e6eaee'),
    accent: tone('#5e656d'),
    inner: tone('#eac9cf'),
    nose: '#23262a',
    eye: '#23262a',
  }),
  ears: 'round',
  tail: 'none',
  snout: false,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 20.6, cy: 13.8, rx: 7.9, ry: 6.9 },
  bodyScale: { rx: 1, ry: 1 },
  legScale: 0.85,
};

/** 캥거루: 긴 귀와 튼튼한 뒷다리, 굵고 긴 꼬리, 연한 배 */
export const KANGAROO: QuadSpec = {
  look: makeLook({
    fur: '#c4703c',
    outline: '#3a2616',
    belly: tone('#f6e0c4'),
    accent: tone('#6a3a1c'),
    inner: tone('#f0b3a0'),
    nose: '#3a2616',
    eye: '#2b1a10',
  }),
  ears: 'rabbit',
  tail: 'dog',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: true,
  socks: false,
  // 캥거루는 몸을 세우고 선다: 세로로 긴 몸통 위에 작은 머리, 뒤로 길게 늘어진 굵은 꼬리
  head: { cx: 17.8, cy: 9.6, rx: 4.8, ry: 5 },
  bodyScale: { rx: 0.75, ry: 1.45 },
  legScale: 1.1,
  tailScale: 2.2,
  tailBend: { angle: -35, curl: 0 },
  darkLegs: true, // 손발이 짙은 붉은캥거루
};

// ---- 2026-12 기본 팩 보충 3종(거북이·펭귄이 바다 팩으로 옮겨 가는 자리) ----

/** 쥐: 작고 둥근 몸, 얼굴에 비해 큰 동그란 귀, 가늘고 긴 회색 꼬리, 수염 */
export const MOUSE: QuadSpec = {
  look: makeLook({
    fur: '#b3adaa',
    outline: '#3d3436',
    belly: tone('#f1ebe6'),
    accent: tone('#eaa9b8'),
    inner: tone('#f4a6b8'),
    nose: '#f08aa0',
    eye: '#2b2326',
  }),
  ears: 'round',
  tail: 'dog',
  snout: false,
  whiskers: true,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 20.6, cy: 15.4, rx: 7.2, ry: 5.8 },
  eyeAt: 0.14,
  bodyScale: { rx: 0.92, ry: 0.92 },
  legScale: 0.6,
  tailScale: 0.5,
  tailColor: 'F',
  tailBend: { angle: -18, curl: 8 },
};

/** 호랑이: 주황 털에 검은 줄무늬, 동글한 귀, 볼 털, 줄무늬 꼬리 */
export const TIGER: QuadSpec = {
  look: makeLook({
    fur: '#f0a23c',
    outline: '#3a2414',
    belly: tone('#fff1d6'),
    accent: tone('#b5541a'), // 줄무늬는 까만색이 아니라 짙은 주황갈색: 머리가 시커멓게 뭉쳐 보이지 않게
    inner: tone('#ffe0bd'),
    nose: '#e8758c',
    eye: '#2b1d14',
  }),
  ears: 'round',
  tail: 'cat',
  snout: false,
  whiskers: false,
  stripes: true,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  markings: 'tiger',
  mane: 'ruff',
  ringTail: true,
  head: { cx: 20.8, cy: 14, rx: 8.2, ry: 6.8 },
  eyeAt: 0.1,
  bodyScale: { rx: 1.14, ry: 1.0 },
  legScale: 0.92,
  tailScale: 1.15,
};

/** 염소: 크림색 털, 뒤로 휜 한 쌍의 뿔, 옆으로 처진 귀, 발굽 */
export const GOAT: QuadSpec = {
  look: makeLook({
    fur: '#eee7d8',
    outline: '#4a3a2e',
    belly: tone('#fffaf0'),
    accent: tone('#8a7d70'),
    inner: tone('#f0c3b6'),
    beak: tone('#7d6a4f'),
    nose: '#6e5a52',
    eye: '#2f2620',
  }),
  ears: 'cat',
  tail: 'rabbit',
  snout: true,
  whiskers: false,
  stripes: false,
  patch: false,
  shell: false,
  haunch: false,
  socks: false,
  head: { cx: 21.4, cy: 13.2, rx: 6, ry: 6.2 },
  bodyScale: { rx: 1.02, ry: 0.96 },
  legScale: 1.15,
  horns: 'pair',
  hooves: true,
};
