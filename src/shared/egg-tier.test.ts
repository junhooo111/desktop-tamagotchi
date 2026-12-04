import { describe, expect, it } from 'vitest';
import { EGG_FLOOR, UNDERSTATE_CHANCE, eggTierOf } from './egg-tier.js';
import { RARITIES } from './rarity.js';

const rarityRank = (r: (typeof RARITIES)[number]): number => RARITIES.indexOf(r);

/** rand 가 항상 같은 값을 주게 한다 */
const always = (v: number) => () => v;

describe('알 광채(등급 예고)', () => {
  it('낮게 보이는 일이 없으면 등급대로 보인다: 일반·고급=평범, 희귀=파랑, 특별=보라, 전설=주황, 히든=무지개', () => {
    const none = always(0.99); // 한 번도 낮춰지지 않는다
    expect(eggTierOf('common', none)).toBe('plain');
    expect(eggTierOf('uncommon', none)).toBe('plain');
    expect(eggTierOf('rare', none)).toBe('blue');
    expect(eggTierOf('special', none)).toBe('purple');
    expect(eggTierOf('legend', none)).toBe('orange');
    expect(eggTierOf('hidden', none)).toBe('rainbow');
  });

  it('광채는 결과보다 높지 않다: 어떤 값이 나와도 광채의 최소 등급이 결과 등급 이하다', () => {
    for (const r of RARITIES) {
      for (let k = 0; k < 40; k++) {
        const tier = eggTierOf(r, always(k / 40));
        expect(rarityRank(EGG_FLOOR[tier]), `${r}/${k}`).toBeLessThanOrEqual(rarityRank(r));
      }
    }
  });

  it('낮게 보이는 일: 전설이 보라·파랑·평범 알로 나올 수 있다(연달아 낮춰진다)', () => {
    const seq = (...v: number[]) => {
      let i = 0;
      return () => v[i++] ?? 0.99;
    };
    expect(eggTierOf('legend', seq(0.1))).toBe('purple');
    expect(eggTierOf('legend', seq(0.1, 0.1))).toBe('blue');
    expect(eggTierOf('legend', seq(0.1, 0.1, 0.1))).toBe('plain');
    expect(eggTierOf('legend', seq(0.1, 0.1, 0.1, 0.1))).toBe('plain'); // 더 내려가지 않는다
  });

  it('히든은 무지개로만 보인다(확정): 낮게 보이지 않는다', () => {
    for (let k = 0; k < 20; k++) expect(eggTierOf('hidden', always(k / 20))).toBe('rainbow');
  });

  it('보이는 쪽 분포: 전설은 대부분 주황이고 일부만 낮게 보인다', () => {
    let orange = 0;
    let n = 0;
    for (let i = 0; i < 1000; i++) {
      n += 1;
      if (eggTierOf('legend', () => (i % 1000) / 1000 + (n % 7) / 7000) === 'orange') orange += 1;
    }
    expect(orange / n).toBeGreaterThan(1 - UNDERSTATE_CHANCE - 0.05);
    expect(orange / n).toBeLessThan(1);
  });
});
