/**
 * 프로필 카드 속 펫의 고유 행동(시그니처): 앱의 SIGNATURES(signatures.ts)를 카드의 SVG 로 옮긴다.
 *
 * 앱은 기존 프레임과 효과로 행동을 보여 주는데, 카드도 같다. 행동 하나는 "장면(beat)"의 나열이다:
 * 장면마다 어떤 프레임을 쓰는지(두 장이면 번갈아), 행동 시간(0~1) 중 언제 보이는지, 얼마나 움직이는지, 곁에 붙는 작은 효과가 정해진다.
 * 순수 데이터라서 SVG 를 만드는 쪽(card.ts)과 따로 시험할 수 있다.
 */
import type { PlayKind } from './motion.js';
import type { FrameName } from './art/frames.js';

export type SigFx = 'notes' | 'berry' | 'leaf' | 'sparkle' | 'waves' | 'dust' | 'fire' | 'fireball' | 'rainbow' | 'foxfire' | 'wind' | 'bolt' | 'roar' | 'shield' | 'light' | 'song' | 'vortex' | 'wave' | 'splash' | 'storm' | 'bubbles' | 'geyser' | 'chomp' | 'spiral';

/** 전설·히든 종의 특수 행동 효과(앱의 renderer/special-fx.ts 와 같은 기술) */
export const SPECIAL_FX: Readonly<Record<string, SigFx>> = {
  phoenix: 'fire',
  dragon: 'fireball',
  unicorn: 'rainbow',
  kumiho: 'foxfire',
  griffin: 'wind',
  azure: 'bolt',
  whitetiger: 'roar',
  tortoise: 'shield',
  qilin: 'light',
  whale: 'song',
  kraken: 'vortex',
  seadragon: 'wave',
  orca: 'splash',
  leviathan: 'storm',
  hippocampus: 'bubbles',
  aspidochelon: 'geyser',
  megalodon: 'chomp',
  ammonite: 'spiral',
};

export interface Beat {
  /** 쓰는 프레임. 두 장이면 0.4초마다 번갈아 보인다 */
  frames: readonly FrameName[];
  /** 행동 시간 중 보이는 구간(0~1) */
  from: number;
  to: number;
  /** 좌우를 뒤집어 그린다(빙글빙글 돌 때) */
  flip?: boolean;
  /** 구간 동안 움직이는 양(px, 위쪽이 음수) */
  move?: { dx0: number; dy0: number; dx1: number; dy1: number };
  /** 몸을 부르르 떤다 */
  shake?: boolean;
  /** 둥실 떠서 위아래로 흔들린다 */
  bob?: boolean;
  /** 장면 곁에 붙는 효과 */
  fx?: SigFx;
}

export interface SigPlan {
  kind: PlayKind;
  /** 행동 한 번의 시간(초) */
  sec: number;
  beats: readonly Beat[];
}

const B = (frames: readonly FrameName[], from: number, to: number, extra: Partial<Beat> = {}): Beat => ({ frames, from, to, ...extra });

/** 걷기 같은 보통 동작이 아니라 "그 종만의" 행동 계획. 모르는 종류면 기쁜 몸짓으로 대신한다. */
export function signaturePlan(kind: PlayKind, speciesId?: string): SigPlan {
  switch (kind) {
    case 'special': // 종마다 다른 특수 행동: 웅크려 기를 모았다가 기술을 펼친다
      return { kind, sec: 3, beats: [B(['jumpCrouch'], 0, 0.2, { shake: true }), B(['happyA', 'happyB'], 0.2, 0.92, { fx: SPECIAL_FX[speciesId ?? ''] ?? 'sparkle' }), B(['idleA'], 0.92, 1)] };
    case 'call': // 소리 내기(음표)
      return { kind, sec: 3, beats: [B(['sitA', 'sitB'], 0, 1, { fx: 'notes' })] };
    case 'slide': // 배로 미끄러지기: 서 있다가 엎드려 쭉 나아간다
      return { kind, sec: 3, beats: [B(['idleA'], 0, 0.2), B(['sleepA'], 0.2, 0.8, { move: { dx0: 0, dy0: 0, dx1: 60, dy1: 0 }, fx: 'dust' }), B(['idleA'], 0.8, 1, { move: { dx0: 60, dy0: 0, dx1: 60, dy1: 0 } })] };
    case 'pounce': // 웅크렸다 덮치기
      return {
        kind,
        sec: 3,
        beats: [
          B(['jumpCrouch'], 0, 0.45),
          B(['jumpPeak'], 0.45, 0.6, { move: { dx0: 0, dy0: 0, dx1: 12, dy1: -12 } }),
          B(['jumpPeak'], 0.6, 0.75, { move: { dx0: 12, dy0: -12, dx1: 24, dy1: 0 } }),
          B(['happyA', 'happyB'], 0.75, 1, { move: { dx0: 24, dy0: 0, dx1: 24, dy1: 0 } }),
        ],
      };
    case 'bound': // 통통 크게 뛰며 나아가기
      return {
        kind,
        sec: 3,
        beats: [
          B(['jumpPeak'], 0, 0.17, { move: { dx0: 0, dy0: 0, dx1: 9, dy1: -14 } }),
          B(['jumpPeak'], 0.17, 0.34, { move: { dx0: 9, dy0: -14, dx1: 18, dy1: 0 } }),
          B(['jumpPeak'], 0.34, 0.51, { move: { dx0: 18, dy0: 0, dx1: 27, dy1: -14 } }),
          B(['jumpPeak'], 0.51, 0.68, { move: { dx0: 27, dy0: -14, dx1: 36, dy1: 0 } }),
          B(['happyA', 'happyB'], 0.68, 1, { move: { dx0: 36, dy0: 0, dx1: 36, dy1: 0 } }),
        ],
      };
    case 'spin': // 제자리에서 빙글빙글
      return {
        kind,
        sec: 3,
        beats: [0, 1, 2, 3, 4, 5].map((i) => B(['happyA'], i / 6, (i + 1) / 6, { flip: i % 2 === 1 })),
      };
    case 'shake': // 몸 털기
      return { kind, sec: 3, beats: [B(['idleA'], 0, 0.3), B(['idleA'], 0.3, 0.8, { shake: true }), B(['happyB'], 0.8, 1)] };
    case 'munch': // 열매 먹기
      return { kind, sec: 3, beats: [B(['eatA', 'eatB'], 0, 1, { fx: 'berry' })] };
    case 'leaf': // 잎사귀 먹기
      return { kind, sec: 3, beats: [B(['eatA', 'eatB'], 0, 1, { fx: 'leaf' })] };
    case 'float': // 물에 둥둥
      return { kind, sec: 3, beats: [B(['sleepA', 'sleepB'], 0, 1, { bob: true, fx: 'waves' })] };
    case 'display': // 반짝이며 뽐내기
      return { kind, sec: 3, beats: [B(['happyA', 'happyB'], 0, 1, { fx: 'sparkle' })] };
    case 'hide': // 몸을 말고 숨기
      return { kind, sec: 3, beats: [B(['idleA'], 0, 0.2), B(['curl'], 0.2, 0.85), B(['idleA'], 0.85, 1)] };
    case 'wallow': // 뒹굴뒹굴
      return { kind, sec: 3, beats: [0, 1, 2, 3].map((i) => B(['sleepA', 'sleepB'], i / 4, (i + 1) / 4, { flip: i % 2 === 1 })) };
    default:
      return { kind, sec: 3, beats: [B(['happyA', 'happyB'], 0, 1, { fx: 'sparkle' })] };
  }
}

/** 이 행동 계획이 쓰는 프레임 이름들 */
export function framesOf(plan: SigPlan): FrameName[] {
  return [...new Set(plan.beats.flatMap((b) => b.frames))];
}
