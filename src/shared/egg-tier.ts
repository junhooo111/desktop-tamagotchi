/**
 * 뽑기 알의 광채(등급 예고).
 *
 * 뽑기를 하면 알이 먼저 나오고, 사용자가 알을 눌러야 깨지면서 룰렛이 돈다.
 * 알의 빛깔은 결과 등급의 "이상"을 알려 준다: 일반 알(일반·고급 이상) < 푸른 광채(희귀 이상) < 보라 광채(특별 이상)
 * < 주황 광채(전설 이상) < 무지개 광채(히든 확정).
 * 광채는 결과보다 높게 나오지 않는다. 대신 결과보다 한두 단계 낮게 보일 수 있어서, 푸른 알에서 전설이 나오기도 한다.
 */
import type { Rarity } from './rarity.js';

export type EggTier = 'plain' | 'blue' | 'purple' | 'orange' | 'rainbow';

export const EGG_TIERS: readonly EggTier[] = ['plain', 'blue', 'purple', 'orange', 'rainbow'];

/** 결과 등급이 보여 줄 수 있는 가장 높은 광채 */
const TIER_OF: Record<Rarity, EggTier> = {
  common: 'plain',
  uncommon: 'plain',
  rare: 'blue',
  special: 'purple',
  legend: 'orange',
  hidden: 'rainbow',
};

/** 광채가 결과보다 한 단계 낮게 보일 확률(연달아 적용된다) */
export const UNDERSTATE_CHANCE = 0.25;

/** 이 광채의 알이 "최소 이 등급 이상"을 뜻하는 등급(일반 알은 일반) */
export const EGG_FLOOR: Record<EggTier, Rarity> = { plain: 'common', blue: 'rare', purple: 'special', orange: 'legend', rainbow: 'hidden' };

/** 알의 광채: 결과 등급에서 정한다. 히든은 항상 무지개다(확정). */
export function eggTierOf(rarity: Rarity, rand: () => number = Math.random): EggTier {
  let i = EGG_TIERS.indexOf(TIER_OF[rarity]);
  if (rarity === 'hidden') return 'rainbow';
  while (i > 0 && rand() < UNDERSTATE_CHANCE) i -= 1;
  return EGG_TIERS[i] ?? 'plain';
}
