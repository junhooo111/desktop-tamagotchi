/**
 * 조합과 경험치 먹이기의 규칙 값과, 화면에서 "지금 할 수 있나"를 알려 주는 순수 함수.
 * 진짜 판정(확률·확정·재료 검사)은 서버가 한다(supabase/migrations/0043_fusion_feed.sql). 이 값들은 서버와 같아야 하고,
 * 화면 안내(확률·예상 경험치)와 단추를 켜고 끄는 데에만 쓴다. 서버 쪽 값은 SQL 시험에서, 이 값은 fusion.test.ts 에서 고정한다.
 */
import { RARITIES, RARITY_NAME, type Rarity } from './rarity.js';
import type { PetEntry } from './collection.js';
import { levelOf, xpForLevel } from './pet.js';

/** 조합: 같은 등급 이만큼을 합친다 */
export const FUSION_COUNT = 3;
/** 이만큼 연속으로 실패하면 다음 시도는 반드시 성공한다(= 5번째 시도가 확정) */
export const FUSION_SURE_AFTER = 4;
/** 5번째 시도에서 확정이라서 한 등급에서 많아야 이만큼 시도한다 */
export const FUSION_MAX_TRIES = FUSION_SURE_AFTER + 1;

/** 재료 등급 → 다음 등급이 될 확률(0~1). 히든은 더 올릴 곳이 없다. */
export const FUSION_CHANCE: Readonly<Partial<Record<Rarity, number>>> = { common: 0.8, uncommon: 0.6, rare: 0.4, special: 0.2, legend: 0.1 };

/** 꾸미기에는 히든이 없어서 전설까지만 만든다(재료로는 특별 이하) */
export const COSMETIC_FUSION_TIERS: readonly Rarity[] = ['common', 'uncommon', 'rare', 'special'];

/** 먹이기: 먹이는 동물 경험치의 이 비율 + 등급 기본값을 대상이 받는다(나머지는 사라진다) */
export const FEED_RATIO = 0.6;
/** 먹이기 효율(%)의 기본값. 키우는 펫 레벨 패시브가 더해진다(shared/passive.ts). 정수 % 로 계산해서 서버와 오차가 없다. */
export const FEED_PCT = 60;
export const FEED_BASE: Readonly<Record<Rarity, number>> = { common: 10, uncommon: 20, rare: 40, special: 80, legend: 160, hidden: 320 };
/** 한 번에 먹일 수 있는 최대 마리 수 */
export const FEED_MAX = 20;
/** 경험치 상한(서버와 같다) */
export const XP_CAP = 2_000_000;

/** 경험치 쿠폰 1장이 올려 주는 경험치(서버 use_xp_coupon 과 같다) */
export const COUPON_XP = 100;
/** 쿠폰을 한 번에 쓸 수 있는 최대 장수 */
export const COUPON_MAX_USE = 100;
/** GitHub 기여 보상(서버 grant_commit_coins 와 같다): 기여 1건당 게임머니와 하루 상한, 쿠폰 1장에 필요한 기여 수와 하루 상한 */
export const COMMIT_COINS_EACH = 5;
export const COMMIT_COINS_DAY_CAP = 100;
export const COMMITS_PER_COUPON = 3;
export const COUPON_DAY_CAP = 10;

export const nextRarity = (r: Rarity): Rarity | null => {
  const i = RARITIES.indexOf(r);
  return i >= 0 && i < RARITIES.length - 1 ? RARITIES[i + 1]! : null;
};

/** 한 마리를 먹였을 때 대상이 받는 경험치 */
export const feedGain = (xp: number, rarity: Rarity, pct: number = FEED_PCT): number => Math.floor((Math.max(0, Math.floor(xp)) * pct) / 100) + FEED_BASE[rarity];

/** 여러 마리를 먹였을 때의 합계와, 대상이 받은 뒤 경험치(상한 적용) */
export function feedPreview(targetXp: number, foods: readonly Pick<PetEntry, 'xp' | 'rarity'>[], pct: number = FEED_PCT): { gain: number; after: number } {
  const gain = foods.reduce((n, f) => n + feedGain(f.xp, f.rarity, pct), 0);
  const after = Math.min(XP_CAP, targetXp + gain);
  return { gain: after - targetXp, after };
}

/** 쿠폰 count 장을 썼을 때 실제로 쓰는 장수와 받는 경험치, 쓴 뒤 경험치(상한을 넘기지 않는 만큼만 쓴다) */
export function couponPreview(targetXp: number, count: number): { used: number; gain: number; after: number } {
  const xp = Math.max(0, Math.floor(targetXp));
  const room = Math.ceil((XP_CAP - xp) / COUPON_XP);
  const used = Math.max(0, Math.min(Math.floor(count), COUPON_MAX_USE, room));
  const after = Math.min(XP_CAP, xp + used * COUPON_XP);
  return { used, gain: after - xp, after };
}

/** 한 등급이 연속으로 몇 번 더 실패해도 되는가(확정까지 남은 실패 횟수). fails 는 지금까지 연속 실패한 횟수. */
export const triesUntilSure = (fails: number): number => Math.max(0, FUSION_SURE_AFTER - fails) + 1;

export type FusionCheck =
  | { ok: true; tier: Rarity; next: Rarity; chance: number }
  | { ok: false; reason: string };

/** 고른 동물로 지금 조합할 수 있는가(서버가 다시 검사한다) */
export function checkPetFusion(selected: readonly PetEntry[]): FusionCheck {
  if (selected.length !== FUSION_COUNT) return { ok: false, reason: `${FUSION_COUNT}마리를 골라 주세요 (${selected.length}/${FUSION_COUNT})` };
  const tier = selected[0]!.rarity;
  if (selected.some((p) => p.rarity !== tier)) return { ok: false, reason: '같은 등급끼리만 조합할 수 있어요' };
  const next = nextRarity(tier);
  const chance = FUSION_CHANCE[tier];
  if (!next || chance === undefined) return { ok: false, reason: `${RARITY_NAME[tier]} 등급은 더 올릴 수 없어요` };
  if (selected.some((p) => p.locked)) return { ok: false, reason: '잠근 동물은 재료로 쓸 수 없어요' };
  return { ok: true, tier, next, chance };
}

/** 먹이로 쓸 수 있는가: 잠근 동물만 안 된다. 키우는 동물(마지막 한 마리 포함)도 쓸 수 있다(서버 0046). */
export function canFeed(p: Pick<PetEntry, 'locked'>): boolean {
  return !p.locked;
}

/** 재료로 쓸 수 있는가(조합) */
export const canFuse = canFeed;

// ---- 화면과 메인이 주고받는 모양 ----

/** 조합 창에 필요한 값(메인이 서버에서 읽어 온다): 조합 현황(확률·연속 실패)과 재료로 쓸 수 있는 꾸미기 */
export interface FusionData {
  ok: boolean;
  message: string;
  state: Array<{ kind: 'pet' | 'cosmetic'; tier: string; chance: number; fails: number }>;
  cosmetics: Array<{ kind: string; itemId: string; rarity: string; name: string; worn: boolean }>;
}

/** 조합 결과(서버가 판정한 값). pet_id·species_id(꾸미기는 kind·item_id)·rarity 는 "이번에 얻은 것"이다: 성공하면 다음 등급, 실패해도 같은 등급의 무작위 한 개가 나온다. */
export interface FuseOutcome {
  success: boolean;
  tier: string;
  next: string;
  chance: number;
  /** 이 등급에서 연속으로 실패한 횟수(성공하면 0) */
  fails: number;
  pet_id?: string | null;
  species_id?: string | null;
  speciesName?: string | null;
  kind?: string | null;
  item_id?: string | null;
  itemName?: string | null;
  rarity?: string | null;
}

/** 경험치 쿠폰 쓰기 결과 */
export interface CouponOutcome {
  /** 대상이 쓴 뒤 가진 경험치(서버가 정한 값) */
  target_xp: number;
  gained: number;
  used: number;
  /** 쓰고 남은 쿠폰 */
  xp_coupons: number;
  level_before: number;
  level_after: number;
}

/** 경험치 먹이기 결과 */
export interface FeedOutcome {
  /** 대상이 먹은 뒤 가진 경험치(서버가 정한 값) */
  target_xp: number;
  gained: number;
  eaten: number;
  level_before: number;
  level_after: number;
}

/** 레벨 구간의 진행: 지금 레벨, 이 레벨 안에서 쌓은 경험치(into)와 다음 레벨까지 필요한 양(need) */
export function xpBar(xp: number): { level: number; into: number; need: number } {
  const x = Math.max(0, xp);
  const level = levelOf(x);
  const start = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, into: Math.floor(x - start), need: next - start };
}
