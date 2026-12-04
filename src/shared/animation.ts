/**
 * 지금 동작과 시각에 맞는 그림 프레임·방향·미세 이동을 정한다(순수 로직).
 * 렌더러는 이 결과대로 그리기만 한다. 몸의 움직임(웅크림·다리·꼬리·귀)은 프레임 그림 안에 들어 있고,
 * 여기서는 어떤 프레임을 얼마나 빠르게 돌려 쓸지와 화면 위치 보정만 정한다.
 */
import { BOUND_MS, orientationOf, POUNCE_MS, POUNCE_WIND, SPECIAL_MS, SPECIAL_WIND, type Dir, type Mode, type Orientation, type PlayKind, type Surface } from './motion.js';
import type { FrameName } from './art/frames.js';

export interface MotionView {
  mode: Mode;
  surface: Surface;
  dir: Dir;
  play: PlayKind;
  /** 이 동작이 시작된 시각(ms) */
  since: number;
  /** 날 수 있는 모습인가(날개 달린 종). 떨어질 때 허둥대지 않고 날개를 펴서 내려온다. */
  flies?: boolean;
  /** 몸이 물에 잠겨 있다(연못). 땅에 서 있는 대신 수면에서 둥실둥실 떠다닌다. */
  wet?: boolean;
}

/** 몸 밖에 덧그리는 효과: 음표(소리) · 반짝임(뽐내기) · 빙판과 얼음 조각(미끄러지기) · 잎사귀(먹기) */
export type PoseFx = 'none' | 'notes' | 'sparkle' | 'ice' | 'leaf' | 'special';

export interface Pose {
  frame: FrameName;
  orientation: Orientation;
  /** 그림 픽셀 단위 가로·세로 이동(위로 뛰면 dy 가 음수) */
  dx: number;
  dy: number;
  /** 눈을 깜빡이는 순간이라 눈을 지운다 */
  eyesClosed: boolean;
  /** 졸거나 자는 중이라 'z' 를 띄운다 */
  zzz: boolean;
  /** 문제를 찾았다는 느낌표를 머리 위에 띄운다 */
  alert: boolean;
  /** 좋아서 하트를 띄운다 */
  hearts: boolean;
  /** 먹는 중이라 앞에 먹이를 놓는다 */
  food: boolean;
  /** 기절해서 머리 위로 별이 돈다 */
  dizzy: boolean;
  /** 씻는 중이라 거품이 떠오른다 */
  bubbles: boolean;
  /** 종 고유 행동의 효과 */
  fx: PoseFx;
}

const WALK: readonly FrameName[] = ['walk1', 'walk2', 'walk3', 'walk4'];
const RUN: readonly FrameName[] = ['run1', 'run2', 'run3', 'run4'];
const IDLE: readonly FrameName[] = ['idleA', 'idleB'];
const SIT: readonly FrameName[] = ['sitA', 'sitB'];
const DOZE: readonly FrameName[] = ['dozeA', 'dozeB'];
const SLEEP: readonly FrameName[] = ['sleepA', 'sleepB'];
const CLIMB: readonly FrameName[] = ['climbA', 'climbB'];
const SLIP: readonly FrameName[] = ['slipA', 'slipB'];
const HANG: readonly FrameName[] = ['hangA', 'hangB'];
const STRUGGLE: readonly FrameName[] = ['hangB', 'hangA'];
const ALERT: readonly FrameName[] = ['alertA', 'alertB'];
const HAPPY: readonly FrameName[] = ['happyA', 'happyB'];
const EAT: readonly FrameName[] = ['eatA', 'eatB'];
const FLY: readonly FrameName[] = ['flyA', 'flyB'];

/** 점프 한 번에 걸리는 시간과, 정점까지 올라가는 그림 픽셀 높이 */
export const HOP_MS = 1_000;
export const HOP_HEIGHT = 7;
const ROLL_QUARTER_MS = 200;
const LOOK_MS = 600;

const FRONT: Orientation = { flip: false, quarter: 0 };

const pick = <T>(cycle: readonly T[], now: number, stepMs: number): T =>
  cycle[Math.floor(now / stepMs) % cycle.length] as T;

const opposite = (d: Dir): Dir => (d === 'left' ? 'right' : d === 'right' ? 'left' : d === 'up' ? 'down' : 'up');

/** 물에 잠겨 있을 때 둥실둥실 떠다니는 자세(걷기·뛰기는 헤엄, 가만히·앉기·졸기·자기는 물 위에 떠 있기) */
const FLOATING: readonly Mode[] = ['idle', 'sit', 'walk', 'run', 'doze', 'sleep', 'happy', 'eat', 'wash'];

export function resolvePose(v: MotionView, now: number): Pose {
  const pose = landPose(v, now);
  if (!v.wet || !FLOATING.includes(v.mode)) return pose;
  const swimming = v.mode === 'walk' || v.mode === 'run';
  // 파도에 맞춰 위아래로 흔들린다(헤엄칠 때는 조금 더 빠르게)
  const bob = Math.round(Math.sin(now / (swimming ? 260 : 520)));
  return { ...pose, dy: pose.dy + bob };
}

function landPose(v: MotionView, now: number): Pose {
  const age = Math.max(0, now - v.since);
  const base = orientationOf(v.surface, v.dir);
  const make = (frame: FrameName, extra: Partial<Pose> = {}): Pose => ({
    frame,
    orientation: base,
    dx: 0,
    dy: 0,
    eyesClosed: false,
    zzz: false,
    alert: false,
    hearts: false,
    food: false,
    dizzy: false,
    bubbles: false,
    fx: 'none',
    ...extra,
  });
  const blink = now % 3600 < 140;

  switch (v.mode) {
    case 'idle':
      return make(pick(IDLE, now, 650), { eyesClosed: blink });
    case 'sit':
      return make(pick(SIT, now, 500), { eyesClosed: blink });
    case 'walk':
      return make(pick(WALK, now, 120));
    case 'run':
      return make(pick(RUN, now, 70));
    case 'doze':
      return make(pick(DOZE, now, 900), { zzz: true });
    case 'sleep':
      return make(pick(SLEEP, now, 1_100), { zzz: true });
    case 'climb':
      return make(pick(CLIMB, now, 180));
    case 'slip':
      return make(pick(SLIP, now, 70), { dx: Math.floor(now / 70) % 2 === 0 ? 1 : -1 });
    case 'play':
      return playPose(v, age, base, make);
    case 'hang':
      return make(pick(HANG, now, 380), { orientation: FRONT, dx: Math.round(Math.sin(now / 600)) });
    case 'carried':
      return make(pick(STRUGGLE, now, 120), { orientation: FRONT });
    case 'fall':
      // 날 수 있는 동물은 날개를 퍼덕이며 내려온다
      return v.flies ? make(pick(FLY, now, 90), { dy: -1 }) : make('fall');
    case 'tumble':
      // 날개를 못 펴고 버둥거리며 떨어진다
      return make('fall', { dx: Math.round(Math.sin(now / 90) * 1.5) });
    case 'fly':
      // 날개를 퍼덕이며 위아래로 살짝 출렁인다
      return make(pick(FLY, now, 110), { dy: Math.round(Math.sin(now / 230) * 1.5) - 1 });
    case 'alert':
      return make(pick(ALERT, now, 300), { alert: true });
    case 'happy':
      return make(pick(HAPPY, now, 180), { hearts: true });
    case 'eat':
      return make(pick(EAT, now, 240), { food: true });
    case 'dizzy':
      // 앉아서 눈을 감고 휘청휘청 흔들린다
      return make(pick(SIT, now, 700), { eyesClosed: true, dizzy: true, dx: Math.round(Math.sin(now / 170) * 1.5) });
    case 'wash':
      return make(pick(IDLE, now, 650), { bubbles: true, dx: Math.floor(now / 90) % 2 === 0 ? 1 : -1 });
    case 'poop':
      // 웅크려서 끙끙
      return make('jumpCrouch', { dx: Math.floor(now / 110) % 2 === 0 ? 1 : 0 });
  }
}

function playPose(
  v: MotionView,
  age: number,
  base: Orientation,
  make: (frame: FrameName, extra?: Partial<Pose>) => Pose,
): Pose {
  switch (v.play) {
    case 'hop': {
      // 웅크림 → 도약 → 정점 → 하강 → 착지(웅크림)를 한 번 뛸 때마다 되풀이한다.
      const p = (age % HOP_MS) / HOP_MS;
      const frame: FrameName = p < 0.2 ? 'jumpCrouch' : p < 0.4 ? 'jumpUp' : p < 0.6 ? 'jumpPeak' : p < 0.8 ? 'jumpDown' : 'jumpCrouch';
      const arc = p >= 0.2 && p < 0.8 ? Math.sin((Math.PI * (p - 0.2)) / 0.6) : 0;
      return make(frame, { dy: 0 - Math.round(HOP_HEIGHT * arc) });
    }
    case 'roll': {
      // 공처럼 만 몸이 90도씩 돌며 구른다.
      const turns = Math.floor(age / ROLL_QUARTER_MS) % 4;
      return make('curl', { orientation: { flip: base.flip, quarter: ((base.quarter + turns) % 4) as Orientation['quarter'] } });
    }
    case 'look': {
      const dir = Math.floor(age / LOOK_MS) % 2 === 0 ? v.dir : opposite(v.dir);
      return make(pick(IDLE, age, 650), { orientation: orientationOf(v.surface, dir) });
    }
    // ---- 종 고유 행동: 새 그림 없이 기존 프레임·움직임·효과로 보여 준다 ----
    case 'call': {
      // 부리·입을 열었다 닫으며 음표를 날린다
      const open = Math.floor(age / 240) % 2 === 0;
      return make(open ? 'happyA' : 'idleA', { dy: open ? -1 : 0, fx: 'notes' });
    }
    case 'slide':
      // 배를 깔고 빙판 위를 쭉 미끄러진다(이동은 behavior)
      return make('sleepA', { dy: 1, fx: 'ice' });
    case 'pounce': {
      const p = (age % POUNCE_MS) / POUNCE_MS;
      if (p < POUNCE_WIND) return make('jumpCrouch', { dx: Math.floor(age / 90) % 2 === 0 ? 1 : -1 }); // 엉덩이를 씰룩
      const q = (p - POUNCE_WIND) / (1 - POUNCE_WIND);
      return make(q < 0.3 ? 'jumpUp' : q < 0.7 ? 'jumpPeak' : 'jumpDown', { dy: 0 - Math.round(6 * Math.sin(Math.PI * q)) });
    }
    case 'bound': {
      // 일반 점프보다 빠르고 높게, 앞으로 나아가며 통통 뛴다
      const p = (age % BOUND_MS) / BOUND_MS;
      const frame: FrameName = p < 0.15 ? 'jumpCrouch' : p < 0.4 ? 'jumpUp' : p < 0.65 ? 'jumpPeak' : p < 0.9 ? 'jumpDown' : 'jumpCrouch';
      const arc = p >= 0.15 && p < 0.9 ? Math.sin((Math.PI * (p - 0.15)) / 0.75) : 0;
      return make(frame, { dy: 0 - Math.round(9 * arc) });
    }
    case 'spin': {
      // 제자리에서 뛰며 자꾸 방향을 바꾼다(꼬리를 잡으려는 듯)
      const flipped = Math.floor(age / 260) % 2 === 1;
      return make(pick(RUN, age, 80), { orientation: { flip: base.flip !== flipped, quarter: base.quarter } });
    }
    case 'shake': {
      // 부르르 털다가 멈춘다
      const shaking = age % 1_600 < 1_100;
      return make(pick(IDLE, age, 650), { dx: shaking ? (Math.floor(age / 45) % 2 === 0 ? 1 : -1) : 0 });
    }
    case 'munch':
      return make(pick(EAT, age, 240), { food: true });
    case 'leaf':
      return make(pick(EAT, age, 300), { fx: 'leaf' });
    case 'float':
      // 물에 누워 거품 속에서 둥실둥실
      return make('sleepA', { bubbles: true, dy: Math.round(Math.sin(age / 450)) });
    case 'display':
      return make(pick(HAPPY, age, 200), { fx: 'sparkle', dy: Math.floor(age / 200) % 2 === 0 ? -1 : 0, dx: Math.round(Math.sin(age / 120)) });
    case 'special': {
      // 웅크려 기를 모았다가, 가슴을 펴고 기술을 펼친다(효과는 renderer 의 special-fx.ts 가 몸 밖 넓은 곳에 그린다)
      const p = Math.min(1, age / SPECIAL_MS);
      if (p < SPECIAL_WIND) return make('jumpCrouch', { dx: Math.floor(age / 70) % 2 === 0 ? 1 : 0, fx: 'special' });
      if (p > 0.92) return make('idleA', { fx: 'special' });
      return make(pick(HAPPY, age, 260), { dy: -1, dx: Math.floor(age / 55) % 2 === 0 ? 1 : 0, fx: 'special' });
    }
    case 'hide':
      // 몸을 말아 숨었다가 빼꼼 내다본다
      return age % 3_000 < 1_900 ? make('curl', { dx: Math.floor(age / 500) % 2 === 0 ? 0 : 1 }) : make(pick(IDLE, age, 650));
    case 'wallow':
      return make(pick(SLEEP, age, 400), { dx: Math.floor(age / 140) % 2 === 0 ? 1 : -1 });
  }
}
