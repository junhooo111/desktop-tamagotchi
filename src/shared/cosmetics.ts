/**
 * 꾸미기 목록과 등급.
 *
 * 꾸미기도 동물처럼 일반 < 고급 < 희귀 < 특별 < 전설 < 히든 등급이 있다(확률표는 동물과 같은 GRADE_PERCENT).
 * 뽑기는 "안 가진 것만" 나온다: 먼저 등급을 정하고(안 가진 것이 남은 등급끼리 확률대로), 그 등급의 안 가진 것 중 하나를 고른다.
 * 서버(supabase 0019)의 cosmetic_items 표와 이 목록이 같아야 하고, 시험이 둘을 비교한다.
 */
import { PITY_RESETS_ON, type Rarity } from './rarity.js';

export type CosmeticKind = 'accessory' | 'variant' | 'neck' | 'effect' | 'prop';

export interface CosmeticItem {
  kind: CosmeticKind;
  id: string;
  rarity: Rarity;
  /** false 면 업적으로만 얻고 꾸미기 뽑기에는 나오지 않는다 */
  gacha: boolean;
}

const A = (id: string, rarity: Rarity, gacha = true): CosmeticItem => ({ kind: 'accessory', id, rarity, gacha });
const V = (id: string, rarity: Rarity): CosmeticItem => ({ kind: 'variant', id, rarity, gacha: true });
const N = (id: string, rarity: Rarity): CosmeticItem => ({ kind: 'neck', id, rarity, gacha: true });
const E = (id: string, rarity: Rarity): CosmeticItem => ({ kind: 'effect', id, rarity, gacha: true });

const P = (id: string, rarity: Rarity): CosmeticItem => ({ kind: 'prop', id, rarity, gacha: true });

export const COSMETIC_ITEMS: readonly CosmeticItem[] = [
  // 일반
  A('ribbon', 'common'),
  A('sprout', 'common'),
  A('flower', 'common'),
  A('cap', 'common'),
  // 고급
  A('partyhat', 'uncommon'),
  A('glasses', 'uncommon'),
  A('chef', 'uncommon'),
  A('santa', 'uncommon'),
  V('pastel', 'uncommon'),
  // 희귀
  A('witch', 'rare'),
  A('halo', 'rare'),
  V('deep', 'rare'),
  // 특별
  A('crown', 'special'),
  V('mono', 'special'),
  // 전설
  A('wings', 'legend'),
  // 새 머리 장식(2단계)
  A('beret', 'common'),
  A('beanie', 'common'),
  A('bandana', 'common'),
  A('cowboy', 'uncommon'),
  A('headphones', 'uncommon'),
  A('pirate', 'rare'),
  A('knight', 'rare'),
  A('devil', 'special'),
  A('unicornhorn', 'special'),
  A('flamecrown', 'legend'),
  // 새 종류(3단계): 목 장식과 효과(모두 꾸미기 뽑기 전용)
  N('bell', 'common'),
  N('scarf', 'common'),
  N('bowtie', 'uncommon'),
  E('sparkles', 'uncommon'),
  E('hearts', 'uncommon'),
  N('pearl', 'rare'),
  E('notes', 'rare'),
  E('snow', 'rare'),
  N('starpendant', 'special'),
  N('goldchain', 'legend'),
  E('flameaura', 'legend'),
  // 소품(4단계): 펫 곁을 따라다니는 물건(모두 꾸미기 뽑기 전용)
  // 움직이는 물건이라 장식보다 한 단계 높은 등급이다(일반 소품은 없다)
  P('ball', 'uncommon'),
  P('bone', 'uncommon'),
  P('fish', 'rare'),
  P('balloon', 'rare'),
  P('pot', 'special'),
  P('butterfly', 'special'),
  P('lantern', 'legend'),
  P('dragonegg', 'legend'),
  P('yarn', 'uncommon'),
  P('kite', 'rare'),
  P('snowman', 'special'),
  P('cloud', 'legend'),
  // 2026-12 추가 27종(모두 뽑기 전용·거래 가능)
  A('strawhat', 'common'),
  A('nightcap', 'common'),
  A('sailor', 'uncommon'),
  A('graduation', 'uncommon'),
  A('tophat', 'rare'),
  A('viking', 'rare'),
  A('tiara', 'special'),
  A('laurel', 'special'),
  A('sunburst', 'legend'),
  N('daisychain', 'common'),
  N('necktie', 'uncommon'),
  N('medal', 'rare'),
  N('rainbowscarf', 'special'),
  N('diamond', 'legend'),
  E('bubbles', 'uncommon'),
  E('petals', 'rare'),
  E('electric', 'special'),
  E('starlight', 'legend'),
  P('lollipop', 'uncommon'),
  P('umbrella', 'rare'),
  P('mushroom', 'rare'),
  P('trophy', 'special'),
  P('crystalball', 'legend'),
  V('sepia', 'uncommon'),
  { kind: 'variant', id: 'sakura', rarity: 'rare', gacha: false }, // 벚꽃빛은 누구나 처음부터 쓰는 기본 제공 색이다(뽑기·거래 없음)
  V('ocean', 'special'),
  V('gold', 'legend'),
  // 기간 한정 이벤트 전용(2026 크리스마스): 뽑기·거래에 나오지 않고 이벤트 기간에 접속하면 받는다
  { kind: 'prop', id: 'xmastree', rarity: 'special', gacha: false },
  { kind: 'prop', id: 'giftbox', rarity: 'special', gacha: false },
  { kind: 'neck', id: 'candycane', rarity: 'special', gacha: false },
  { kind: 'prop', id: 'rudolf', rarity: 'special', gacha: false },
  { kind: 'prop', id: 'santaclaus', rarity: 'special', gacha: false },
  { kind: 'prop', id: 'xmassnowman', rarity: 'special', gacha: false },
  // 업적 전용(뽑기에는 나오지 않는다)
  A('headband', 'rare', false),
  A('antenna', 'rare', false),
  A('bunnyears', 'rare', false),
  A('eyepatch', 'rare', false),
  A('monocle', 'rare', false),
  A('star', 'special', false),
];

/** 전설이 안 나온 채 이만큼 꾸미기를 뽑으면 다음은 전설이 나온다(전설이 남아 있을 때) */
export const COSMETIC_PITY = 25;

/** 업적으로도 열 수 있는 꾸미기(장식 8종 + 색 3종): 업적으로 열어 둔 사람이 팔고도 계속 쓸 수 있어서 거래·선물을 막는다(서버 cosmetic_items.tradable 과 같다) */
const ACHIEVEMENT_UNLOCKABLE: ReadonlySet<string> = new Set(['ribbon', 'glasses', 'crown', 'wings', 'sprout', 'flower', 'partyhat', 'halo', 'pastel', 'deep', 'mono']);

/** 팔거나 선물할 수 있는 꾸미기: 뽑기로만 얻는 37종 */
export const cosmeticTradable = (kind: CosmeticKind, id: string): boolean => COSMETIC_ITEMS.some((i) => i.kind === kind && i.id === id && i.gacha) && !ACHIEVEMENT_UNLOCKABLE.has(id);

export const cosmeticItem = (kind: CosmeticKind, id: string): CosmeticItem | undefined => COSMETIC_ITEMS.find((i) => i.kind === kind && i.id === id);
export const cosmeticRarity = (kind: CosmeticKind, id: string): Rarity => cosmeticItem(kind, id)?.rarity ?? 'common';
export const resetsCosmeticPity = (r: Rarity): boolean => PITY_RESETS_ON.includes(r);
