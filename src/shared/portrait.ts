/**
 * 내 펫 목록의 초상화 움직임. 카드마다 "지금 무엇을 하는지"를 정해 두고 시간에 따라 바꾼다:
 * 가만히 서 있기 · 앉아 쉬기 · 자기 · 밥 먹기 · 놀기. 화면 없이 테스트할 수 있게 규칙만 여기에 둔다.
 */
import type { FrameName } from './art/frames.js';

export type PortraitState = 'idle' | 'sit' | 'sleep' | 'eat' | 'play';

export const PORTRAIT_STATES: readonly PortraitState[] = ['idle', 'sit', 'sleep', 'eat', 'play'];

/** 상태를 고를 때의 무게(가만히 있는 모습이 가장 많고, 노는 모습이 가장 적다) */
const WEIGHT: Record<PortraitState, number> = { idle: 3, sit: 2, sleep: 2, eat: 2, play: 2 };

/** 한 상태에서 머무는 시간(틱 수). 한 틱은 화면이 정한 간격(약 0.5초)이다. */
export const MIN_HOLD = 8;
export const MAX_HOLD = 20;

/** rand 는 0 이상 1 미만의 수를 돌려주는 함수(시험에서는 값을 정해서 넣는다) */
export function pickState(rand: () => number, not?: PortraitState): PortraitState {
  const pool = PORTRAIT_STATES.filter((s) => s !== not);
  const total = pool.reduce((n, s) => n + WEIGHT[s], 0);
  let roll = rand() * total;
  for (const s of pool) {
    roll -= WEIGHT[s];
    if (roll < 0) return s;
  }
  return pool[pool.length - 1]!;
}

export const pickHold = (rand: () => number): number => MIN_HOLD + Math.floor(rand() * (MAX_HOLD - MIN_HOLD + 1));

/** 상태와 틱에 맞는 프레임 이름. 자는 모습은 숨을 천천히 쉬도록 두 틱마다 바뀐다. */
export function portraitFrame(state: PortraitState, tick: number): FrameName {
  const b = tick % 2 === 0;
  switch (state) {
    case 'idle':
      return b ? 'idleA' : 'idleB';
    case 'sit':
      return b ? 'sitA' : 'sitB';
    case 'sleep':
      return Math.floor(tick / 2) % 2 === 0 ? 'sleepA' : 'sleepB';
    case 'eat':
      return b ? 'eatA' : 'eatB';
    case 'play':
      return b ? 'happyA' : 'happyB';
  }
}

/** 놀 때 위아래로 통통 뛰는 칸 수(그림 칸 단위, 위가 음수) */
export const bounceOffset = (state: PortraitState, tick: number): number => (state === 'play' && tick % 2 === 1 ? -1 : 0);

/** 알 단계는 움직임 없이 가만히 있다 */
export const statesFor = (stage: string): readonly PortraitState[] => (stage === 'egg' ? ['idle'] : PORTRAIT_STATES);
