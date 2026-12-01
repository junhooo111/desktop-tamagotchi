import { describe, expect, it } from 'vitest';
import { feedGain, feedPreview } from './fusion.js';
import { rollGift } from './gift.js';
import { BASE_FEED_PCT, PASSIVE_STEPS, describeStep, passiveOf } from './passive.js';

describe('패시브 표(서버 0051 과 같아야 한다)', () => {
  it('단계는 레벨 10·20·30·40·50 에서 열리고 등급 이름과 같다', () => {
    expect(PASSIVE_STEPS.map((s) => [s.level, s.name])).toEqual([[10, '숙련'], [20, '베테랑'], [30, '달인'], [40, '명인'], [50, '신화']]);
  });

  it('레벨마다 누적 효과: 먹이기 효율 · 조합 %p · 선물 상자 %p', () => {
    const at = (l: number) => {
      const p = passiveOf(l);
      return [p.feedPct, p.fusePoints, p.giftPoints, p.steps];
    };
    expect(at(1)).toEqual([60, 0, 0, 0]);
    expect(at(9)).toEqual([60, 0, 0, 0]);
    expect(at(10)).toEqual([62, 0, 0, 1]); // 숙련
    expect(at(19)).toEqual([62, 0, 0, 1]);
    expect(at(20)).toEqual([62, 2, 0, 2]); // 베테랑
    expect(at(30)).toEqual([62, 2, 3, 3]); // 달인
    expect(at(40)).toEqual([64, 4, 3, 4]); // 명인
    expect(at(50)).toEqual([64, 4, 6, 5]); // 신화
    expect(at(132)).toEqual([64, 4, 6, 5]); // 더 올라도 그대로
  });

  it('지금 단계 이름과 다음 단계를 알려 준다', () => {
    expect(passiveOf(5).tierName).toBeNull();
    expect(passiveOf(5).next?.level).toBe(10);
    expect(passiveOf(25).tierName).toBe('베테랑');
    expect(passiveOf(25).next?.level).toBe(30);
    expect(passiveOf(50).next).toBeNull();
    expect(BASE_FEED_PCT).toBe(60);
  });

  it('단계가 주는 효과를 말로 쓴다', () => {
    expect(describeStep(PASSIVE_STEPS[0]!)).toBe('먹이기 효율 +2%p');
    expect(describeStep(PASSIVE_STEPS[3]!)).toBe('먹이기 효율 +2%p · 조합 성공 확률 +2%p');
    expect(describeStep(PASSIVE_STEPS[2]!, 'en')).toBe('Gift box ticket chance +3%p');
  });
});

describe('패시브가 먹이기와 선물 상자에 닿는 방식', () => {
  it('먹이기 효율이 오르면 같은 먹이도 경험치를 더 준다(정수 % 로 계산한다)', () => {
    expect(feedGain(200, 'common')).toBe(130); // 60% + 10
    expect(feedGain(200, 'common', 62)).toBe(134); // 124 + 10
    expect(feedGain(200, 'common', 64)).toBe(138);
    expect(feedGain(100, 'rare', 62)).toBe(62 + 40);
    expect(feedGain(7, 'common', 64)).toBe(4 + 10); // 내림
    expect(feedPreview(100, [{ xp: 200, rarity: 'common' }, { xp: 1000, rarity: 'special' }], 64)).toEqual({ gain: 138 + 720, after: 100 + 858 });
  });

  it('선물 상자 뽑기권 확률에 %p 가 더해지고, 늘어난 만큼 꽝이 줄며 경험치 몫(50%)은 그대로다', () => {
    const count = (bonus: number, n = 2000) => {
      const r = { ticket: 0, xp: 0, dud: 0 };
      for (let i = 0; i < n; i++) r[rollGift(() => (i + 0.5) / n, bonus).kind]++; // 0~1 을 고르게 훑는다
      return r;
    };
    expect(count(0)).toEqual({ ticket: 300, xp: 1000, dud: 700 }); // 15% · 50% · 35%
    expect(count(3)).toEqual({ ticket: 360, xp: 1000, dud: 640 }); // 18%
    expect(count(6)).toEqual({ ticket: 420, xp: 1000, dud: 580 }); // 21%
    expect(count(-5)).toEqual({ ticket: 300, xp: 1000, dud: 700 }); // 음수는 무시
    expect(count(60).dud).toBe(0); // 뽑기권이 경험치 몫을 침범하지는 않는다
    expect(count(60).xp).toBe(1000);
  });
});
