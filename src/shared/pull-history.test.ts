import { describe, expect, it } from 'vitest';
import { MAX_HISTORY, addPull, historyRows, sanitizeHistory, type PullRecord } from './pull-history.js';

const rec = (over: Partial<PullRecord> = {}): PullRecord => ({ at: 1_000, kind: 'species', id: 'cat', rarity: 'common', isNew: true, ...over });

describe('뽑기 기록', () => {
  it('가장 최근 뽑기가 맨 앞에 오고, 기록이 없던 저장 파일(undefined)도 받는다', () => {
    expect(addPull(undefined, rec({ at: 1 }))).toEqual([rec({ at: 1 })]);
    expect(addPull([rec({ at: 1 })], rec({ at: 2 })).map((r) => r.at)).toEqual([2, 1]);
  });

  it(`${MAX_HISTORY}개를 넘으면 오래된 것부터 버린다`, () => {
    let h: PullRecord[] = [];
    for (let i = 1; i <= MAX_HISTORY + 5; i++) h = addPull(h, rec({ at: i }));
    expect(h).toHaveLength(MAX_HISTORY);
    expect(h[0]!.at).toBe(MAX_HISTORY + 5);
    expect(h.at(-1)!.at).toBe(6);
  });

  it('저장 파일에서 읽을 때 모양이 이상한 줄은 버리고 올바른 줄만 남긴다', () => {
    const raw = [
      rec({ at: 5 }),
      { at: 'x', kind: 'species', id: 'cat', rarity: 'common' },
      { at: 3, kind: 'gift', id: 'cat', rarity: 'common' },
      { at: 4, kind: 'cosmetic', id: 'effect:snow', rarity: 'rare', isNew: true },
      { at: 2, kind: 'species', id: '<script>', rarity: 'common' },
      { at: 1, kind: 'species', id: 'cat', rarity: 'x'.repeat(30) },
      null,
      7,
    ];
    expect(sanitizeHistory(raw).map((r) => r.at)).toEqual([5, 4]);
    expect(sanitizeHistory('nope')).toEqual([]);
    expect(sanitizeHistory(undefined)).toEqual([]);
  });

  it('처음 얻은 것만 isNew 가 true 로 남는다', () => {
    expect(sanitizeHistory([{ at: 1, kind: 'species', id: 'cat', rarity: 'common', isNew: 'yes' }])[0]!.isNew).toBe(false);
  });
});

describe('화면용 기록 줄', () => {
  it('이름을 채우고 최근 것부터 limit 개만 돌려준다', () => {
    const h = [rec({ at: 3, id: 'cat' }), rec({ at: 2, id: 'dog' }), rec({ at: 1, id: 'cow' })];
    const rows = historyRows(h, (r) => r.id.toUpperCase(), 2);
    expect(rows.map((r) => r.name)).toEqual(['CAT', 'DOG']);
    expect(rows[0]).toMatchObject({ at: 3, kind: 'species', rarity: 'common', isNew: true });
  });

  it('이름을 못 찾는 줄(없어진 종·항목)은 빼고, 기록이 없으면 빈 목록이다', () => {
    const rows = historyRows([rec({ id: 'gone' }), rec({ id: 'cat' })], (r) => (r.id === 'gone' ? null : r.id));
    expect(rows.map((r) => r.name)).toEqual(['cat']);
    expect(historyRows(undefined, () => 'x')).toEqual([]);
  });
});
