/**
 * 패시브: 키우는 펫의 레벨 단계가 계정에 붙는 작은 효과(설계: docs/adventure-design.md).
 * 서버 `_passive_of()`(supabase/migrations/0051_passives.sql)와 같은 표다. 바꿀 때는 두 곳을 함께 고친다
 * (supabase/tests/passive.test.ts 가 값을 나란히 비교한다).
 *
 * 서버가 판정하는 것: 먹이기 효율(pet_feed), 조합 성공 확률(pet_fuse·cosmetic_fuse). 선물 상자 확률은 앱이 굴려서 여기 표로 계산한다.
 * 정수 %p 로 다뤄서 부동소수점 오차가 서버와 어긋나지 않게 한다(조합은 소수 확률이라 서버가 내려 준 값을 그대로 보여 준다).
 */
import { LEVEL_TIERS, tierIndexOf } from './pet.js';

/** 한 단계가 새로 더해 주는 효과(%p). 단계는 레벨 10·20·30·40·50 에서 열린다(LEVEL_TIERS 의 등급과 같다). */
export interface PassiveStep {
  /** 이 단계가 열리는 레벨 */
  level: number;
  /** 등급 이름(숙련·베테랑·달인·명인·신화) */
  name: string;
  /** 새로 더해지는 효과(%p). 없으면 0 */
  add: { feed: number; fuse: number; gift: number };
}

export const PASSIVE_STEPS: readonly PassiveStep[] = [
  { level: 10, name: LEVEL_TIERS[1]!.name, add: { feed: 2, fuse: 0, gift: 0 } },
  { level: 20, name: LEVEL_TIERS[2]!.name, add: { feed: 0, fuse: 2, gift: 0 } },
  { level: 30, name: LEVEL_TIERS[3]!.name, add: { feed: 0, fuse: 0, gift: 3 } },
  { level: 40, name: LEVEL_TIERS[4]!.name, add: { feed: 2, fuse: 2, gift: 0 } },
  { level: 50, name: LEVEL_TIERS[5]!.name, add: { feed: 0, fuse: 0, gift: 3 } },
];

/** 기본 먹이기 효율(%) */
export const BASE_FEED_PCT = 60;

export interface PassiveEffects {
  /** 먹이기 효율(%): 기본 60 + 패시브 */
  feedPct: number;
  /** 조합 성공 확률에 더해지는 값(%p) */
  fusePoints: number;
  /** 선물 상자 뽑기권 확률에 더해지는 값(%p) */
  giftPoints: number;
  /** 지금까지 열린 단계 수(0~5) */
  steps: number;
  /** 지금 단계의 이름(열린 단계가 없으면 null) */
  tierName: string | null;
  /** 다음에 열리는 단계(없으면 null) */
  next: PassiveStep | null;
}

/** 키우는 펫의 레벨 → 받는 효과 */
export function passiveOf(level: number): PassiveEffects {
  const open = PASSIVE_STEPS.filter((s) => level >= s.level);
  const sum = (k: 'feed' | 'fuse' | 'gift'): number => open.reduce((n, s) => n + s.add[k], 0);
  return {
    feedPct: BASE_FEED_PCT + sum('feed'),
    fusePoints: sum('fuse'),
    giftPoints: sum('gift'),
    steps: open.length,
    tierName: open.length > 0 ? open[open.length - 1]!.name : null,
    next: PASSIVE_STEPS.find((s) => level < s.level) ?? null,
  };
}

/** 한 단계가 새로 주는 효과를 말로 쓴다 */
export function describeStep(step: PassiveStep, lang: 'ko' | 'en' = 'ko'): string {
  const parts: string[] = [];
  if (step.add.feed) parts.push(lang === 'en' ? `Feeding efficiency +${step.add.feed}%p` : `먹이기 효율 +${step.add.feed}%p`);
  if (step.add.fuse) parts.push(lang === 'en' ? `Fusion success +${step.add.fuse}%p` : `조합 성공 확률 +${step.add.fuse}%p`);
  if (step.add.gift) parts.push(lang === 'en' ? `Gift box ticket chance +${step.add.gift}%p` : `선물 상자 뽑기권 확률 +${step.add.gift}%p`);
  return parts.join(' · ');
}

/** 레벨이 어느 등급(LEVEL_TIERS)에 있는지 — 패시브 단계와 같은 10 단위 */
export const passiveTierIndex = (level: number): number => tierIndexOf(level);
