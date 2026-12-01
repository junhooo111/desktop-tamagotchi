import { describe, expect, it } from 'vitest';
import { buildCollectionView, newOwned, recordSeen, sanitizeCollection, seenIds, startCollection, type Collection } from './collection.js';
import { createPet } from './pet.js';
import { ACCESSORIES, VARIANTS } from './species.js';

const NOW = 1_000_000;
const base = (): Collection => startCollection({ ...createPet('cat', NOW), xp: 300 }, NOW, '', 'cat-1');
const noPets = (c: Collection): Collection => ({ ...c, pets: {}, active: '' });

describe('도감 기록(recordSeen)', () => {
  it('지금 가진 동물과 서버가 알려 준 기록을 더하고, 경험치는 높은 쪽을 남긴다', () => {
    const c = recordSeen({ ...base(), pets: { ...base().pets, 'duck-1': newOwned('duck', NOW, 40, 'duck-1') } }, { dragon: 900, cat: 100 });
    expect(c.seen).toEqual({ cat: 300, duck: 40, dragon: 900 });
  });

  it('기록은 줄어들지 않는다(동물이 사라지거나 경험치가 낮아져도)', () => {
    const c1 = recordSeen(base(), { dragon: 900 });
    const c2 = recordSeen({ ...c1, pets: {}, active: '' }, { cat: 5 });
    expect(c2.seen).toEqual({ cat: 300, dragon: 900 });
  });

  it('바뀐 것이 없으면 같은 객체를 돌려주고, 이상한 종 이름은 무시한다', () => {
    const c = recordSeen(base());
    expect(recordSeen(c)).toBe(c);
    expect(recordSeen(c, { chimera: 5 })).toBe(c);
  });

  it('seenIds: 기록과 지금 가진 동물의 합을 도감 순서로 돌려준다', () => {
    const c = noPets({ ...base(), seen: { dragon: 5, cat: 5 } });
    expect(seenIds(c)).toEqual(['cat', 'dragon']);
  });
});

describe('도감 화면 값', () => {
  it('팔아서 가진 동물이 없어도 도감에는 남고(seen), 가진 것(owned)은 아니다', () => {
    const v = buildCollectionView(noPets({ ...base(), seen: { cat: 300 } }), 0);
    const cat = v.entries.find((e) => e.id === 'cat')!;
    expect(cat).toMatchObject({ owned: false, seen: true, count: 0 });
    expect(v.ownedCount).toBe(1);
    expect(v.pets).toEqual([]);
    expect(v.activePetId).toBe('');
  });

  it('가진 동물은 기록이 없어도 도감에 들어간다', () => {
    const v = buildCollectionView(base(), 0);
    expect(v.entries.find((e) => e.id === 'cat')).toMatchObject({ owned: true, seen: true });
    expect(v.entries.find((e) => e.id === 'dog')).toMatchObject({ owned: false, seen: false });
    expect(v.ownedCount).toBe(1);
  });
});

describe('저장 파일 읽기: 도감과 펫 0마리', () => {
  it('seen 을 읽고, 이상한 값은 걸러 낸다', () => {
    const raw = JSON.parse(JSON.stringify({ ...base(), seen: { cat: 300, chimera: 5, dog: 'x', fox: -4, dragon: 99_999_999 } }));
    const c = sanitizeCollection(raw, ACCESSORIES, VARIANTS)!;
    expect(c.seen).toEqual({ cat: 300, fox: 0, dragon: 2_000_000 });
  });

  it('펫이 하나도 없는 저장은 noPets 표시가 있을 때만 읽는다(키우는 동물은 빈 문자열)', () => {
    const empty = JSON.parse(JSON.stringify({ ...noPets(base()), seen: { cat: 300 } }));
    expect(sanitizeCollection(empty, ACCESSORIES, VARIANTS)).toBeNull(); // 표시 없는 빈 저장은 깨진 파일로 본다(옛 동작)
    const c = sanitizeCollection({ ...empty, noPets: true }, ACCESSORIES, VARIANTS)!;
    expect(c.pets).toEqual({});
    expect(c.active).toBe('');
    expect(c.seen).toEqual({ cat: 300 });
  });
});
