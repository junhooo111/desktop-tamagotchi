/** 펫의 동작·자세를 나타내는 공통 타입과, 붙어 있는 면에 따른 그림 방향 규칙. */

/** 펫이 딛고 있는 면: 바닥, 왼쪽 벽, 오른쪽 벽 */
export type Surface = 'floor' | 'wallL' | 'wallR';
/** 바닥에서는 left/right, 벽에서는 up/down 을 쓴다. */
export type Dir = 'left' | 'right' | 'up' | 'down';
export type Mode =
  | 'idle'
  | 'walk'
  | 'run'
  | 'doze'
  | 'sleep'
  | 'climb'
  | 'slip'
  | 'play'
  | 'hang'
  | 'fall'
  /** 날다가 실수로 떨어진다(날개를 못 펴고 그냥 떨어져 바닥에서 기절한다) */
  | 'tumble'
  | 'carried'
  /** 검사에서 문제를 찾아 그 자리에서 사용자를 기다린다 */
  | 'alert'
  /** 앉아서 쉰다(꼬리를 흔든다) */
  | 'sit'
  /** 쓰다듬어 줘서 좋아한다(하트가 떠오른다) */
  | 'happy'
  /** 밥을 먹는다(오물오물) */
  | 'eat'
  /** 높은 데서 떨어져 헤롱헤롱 기절한다(머리 위로 별이 돈다) */
  | 'dizzy'
  /** 씻는다(거품이 떠오른다) */
  | 'wash'
  /** 응가를 한다(웅크려서 끙끙) */
  | 'poop'
  /** 날아서 움직인다(날 수 있는 종만) */
  | 'fly';
/**
 * 놀이의 종류. hop·roll·look 은 모든 종이 하고, 나머지는 종마다 고유한 행동이다(signatures.ts).
 * call 소리 내기 · slide 배로 미끄러지기 · pounce 덮치기 · bound 크게 뛰며 나아가기 · spin 빙글빙글 · shake 몸 털기 ·
 * munch 열매 먹기 · leaf 잎사귀 먹기 · float 물에 둥둥 · display 반짝이며 뽐내기 · hide 몸 말기 · wallow 뒹굴기 ·
 * special 전설·히든 종만의 특수 행동(불 뿜기·무지개·번개 등, 효과는 종마다 다르고 몸 밖 넓은 곳까지 그린다)
 */
export type PlayKind =
  | 'hop'
  | 'roll'
  | 'look'
  | 'call'
  | 'slide'
  | 'pounce'
  | 'bound'
  | 'spin'
  | 'shake'
  | 'munch'
  | 'leaf'
  | 'float'
  | 'display'
  | 'hide'
  | 'wallow'
  | 'special';

/** 덮치기: 한 번에 걸리는 시간, 그중 웅크려 노리는 비율(나머지는 도약). 모습(animation)과 이동(behavior)이 함께 쓴다. */
export const POUNCE_MS = 1_400;
export const POUNCE_WIND = 0.6;
/** 특수 행동: 한 번에 걸리는 시간, 그중 기를 모으는 앞부분 비율(나머지는 기술을 펼친다) */
export const SPECIAL_MS = 3_800;
export const SPECIAL_WIND = 0.2;
/** 크게 뛰며 나아가기: 한 번 뛰는 시간 */
export const BOUND_MS = 700;

/** 원본 그림(오른쪽을 보고 서 있음)을 먼저 좌우로 뒤집고, 시계 방향으로 quarter 번 돌린다. */
export interface Orientation {
  flip: boolean;
  quarter: 0 | 1 | 2 | 3;
}

export function orientationOf(surface: Surface, dir: Dir): Orientation {
  switch (surface) {
    case 'wallL': // 발이 왼쪽 벽에 닿는다
      return dir === 'down' ? { flip: false, quarter: 1 } : { flip: true, quarter: 1 };
    case 'wallR': // 발이 오른쪽 벽에 닿는다
      return dir === 'down' ? { flip: true, quarter: 3 } : { flip: false, quarter: 3 };
    default:
      return { flip: dir === 'left', quarter: 0 };
  }
}
