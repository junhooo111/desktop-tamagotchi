import { describe, expect, it } from 'vitest';
import type { PetEntry } from './collection.js';
import {
  COSMETIC_FUSION_TIERS,
  FEED_BASE,
  FEED_MAX,
  FUSION_CHANCE,
  FUSION_MAX_TRIES,
  FUSION_SURE_AFTER,
  COUPON_XP,
  XP_CAP,
  canFeed,
  checkPetFusion,
  couponPreview,
  feedGain,
  feedPreview,
  nextRarity,
  triesUntilSure,
} from './fusion.js';
import { RARITIES } from './rarity.js';

const pet = (id: string, over: Partial<PetEntry> = {}): PetEntry => ({
  petId: id,
  id: 'cat',
  speciesName: '고양이',
  hidden: false,
  rarity: 'common',
  name: '',
  level: 1,
  stage: 'baby',
  xp: 20,
  active: false,
  locked: false,
  obtainedAt: 1,
  ...over,
});

describe('규칙 값(서버 0043 과 같아야 한다)', () => {
  it('조합 확률: 일반 80 · 고급 60 · 희귀 40 · 특별 20 · 전설 10 %, 히든은 없다', () => {
    expect(FUSION_CHANCE).toEqual({ common: 0.8, uncommon: 0.6, rare: 0.4, special: 0.2, legend: 0.1 });
    expect(FUSION_CHANCE.hidden).toBeUndefined();
  });

  it('5번째 시도는 확정이다(4번 연속 실패 뒤)', () => {
    expect(FUSION_SURE_AFTER).toBe(4);
    expect(FUSION_MAX_TRIES).toBe(5);
    expect([0, 1, 2, 3, 4].map(triesUntilSure)).toEqual([5, 4, 3, 2, 1]);
    expect(triesUntilSure(9)).toBe(1);
  });

  it('먹이기 기본값은 등급마다 두 배씩이고, 한 번에 20마리·경험치 상한 200만이다', () => {
    expect(FEED_BASE).toEqual({ common: 10, uncommon: 20, rare: 40, special: 80, legend: 160, hidden: 320 });
    expect(FEED_MAX).toBe(20);
    expect(XP_CAP).toBe(2_000_000);
  });

  it('꾸미기 조합은 특별 이하를 재료로 전설까지 만든다', () => {
    expect(COSMETIC_FUSION_TIERS).toEqual(['common', 'uncommon', 'rare', 'special']);
  });

  it('다음 등급은 일반 → 고급 → 희귀 → 특별 → 전설 → 히든이고 히든 다음은 없다', () => {
    expect(RARITIES.slice(0, -1).map((r) => nextRarity(r))).toEqual(['uncommon', 'rare', 'special', 'legend', 'hidden']);
    expect(nextRarity('hidden')).toBeNull();
  });
});

describe('먹이기 경험치', () => {
  it('먹이는 동물 경험치의 60%(내림) + 등급 기본값이다', () => {
    expect(feedGain(200, 'common')).toBe(130);
    expect(feedGain(1000, 'special')).toBe(680);
    expect(feedGain(0, 'legend')).toBe(160);
    expect(feedGain(7, 'common')).toBe(4 + 10);
    expect(feedGain(-5, 'rare')).toBe(40); // 이상한 값은 0 으로
  });

  it('여러 마리 합계와 대상의 먹은 뒤 경험치, 200만 상한', () => {
    const r = feedPreview(100, [{ xp: 200, rarity: 'common' }, { xp: 200, rarity: 'common' }, { xp: 1000, rarity: 'special' }]);
    expect(r).toEqual({ gain: 940, after: 1040 });
    expect(feedPreview(1_999_990, [{ xp: 100, rarity: 'legend' }])).toEqual({ gain: 10, after: 2_000_000 });
  });
});

describe('조합 확인(화면 안내용)', () => {
  const three = (rarity: PetEntry['rarity'] = 'uncommon') => [pet('a', { rarity }), pet('b', { rarity }), pet('c', { rarity })];

  it('같은 등급 3마리면 다음 등급과 확률을 알려 준다', () => {
    expect(checkPetFusion(three('uncommon'))).toEqual({ ok: true, tier: 'uncommon', next: 'rare', chance: 0.6 });
    expect(checkPetFusion(three('legend'))).toEqual({ ok: true, tier: 'legend', next: 'hidden', chance: 0.1 });
  });

  it('3마리가 아니거나 등급이 섞였거나 히든이면 이유를 알려 준다', () => {
    expect(checkPetFusion(three().slice(0, 2))).toMatchObject({ ok: false, reason: expect.stringContaining('2/3') });
    expect(checkPetFusion([pet('a'), pet('b'), pet('c', { rarity: 'rare' })])).toMatchObject({ ok: false, reason: expect.stringContaining('같은 등급') });
    expect(checkPetFusion(three('hidden'))).toMatchObject({ ok: false, reason: expect.stringContaining('더 올릴 수 없') });
  });

  it('키우는 동물이나 잠근 동물이 섞이면 안 된다', () => {
    expect(checkPetFusion([pet('a', { active: true }), pet('b'), pet('c')])).toMatchObject({ ok: true }); // 키우는 동물도 재료가 된다(0046)
    expect(checkPetFusion([pet('a'), pet('b', { locked: true }), pet('c')])).toMatchObject({ ok: false, reason: expect.stringContaining('잠근') });
    expect(canFeed(pet('a'))).toBe(true);
    expect(canFeed(pet('a', { active: true }))).toBe(true); // 키우는 동물도 먹이가 된다(0046)
    expect(canFeed(pet('a', { locked: true }))).toBe(false);
  });
});

describe('경험치 먹이(쿠폰)', () => {
  it('1개에 경험치 100, 개수만큼 더한다', () => {
    expect(COUPON_XP).toBe(100);
    expect(couponPreview(30, 3)).toEqual({ used: 3, gain: 300, after: 330 });
    expect(couponPreview(0, 0)).toEqual({ used: 0, gain: 0, after: 0 });
  });

  it('상한(2,000,000)을 넘기지 않고 필요한 개수만 쓴다', () => {
    expect(couponPreview(XP_CAP - 50, 4)).toEqual({ used: 1, gain: 50, after: XP_CAP });
    expect(couponPreview(XP_CAP, 5)).toEqual({ used: 0, gain: 0, after: XP_CAP });
  });

  it('한 번에 100개까지만 센다', () => {
    expect(couponPreview(0, 500).used).toBe(100);
  });
});
