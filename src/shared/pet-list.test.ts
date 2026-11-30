import { describe, expect, it } from 'vitest';
import type { PetEntry } from './collection.js';
import { DEFAULT_PET_LIST, defaultDescFor, filterPets, listPets, sortPets, type PetListOptions } from './pet-list.js';

const pet = (over: Partial<PetEntry> & { petId: string }): PetEntry => ({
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

const list: PetEntry[] = [
  pet({ petId: 'a', name: '나비', level: 5, xp: 160, obtainedAt: 3 }),
  pet({ petId: 'b', speciesName: '강아지', id: 'dog', level: 9, xp: 640, rarity: 'uncommon', obtainedAt: 1, locked: true }),
  pet({ petId: 'c', speciesName: '용', id: 'dragon', level: 2, xp: 30, rarity: 'legend', obtainedAt: 2, active: true }),
  pet({ petId: 'd', speciesName: '비밀', id: 'dog', hidden: true, rarity: 'hidden', level: 2, xp: 30, obtainedAt: 4 }),
];
const opts = (o: Partial<PetListOptions>): PetListOptions => ({ ...DEFAULT_PET_LIST, ...o });
const ids = (l: PetEntry[]) => l.map((p) => p.petId);

describe('내 펫 목록 정렬', () => {
  it('키우는 동물은 어떤 정렬이든 맨 앞이다', () => {
    for (const sort of ['level', 'xp', 'rarity', 'obtained', 'name', 'species'] as const) {
      expect(sortPets(list, { sort, desc: true })[0]!.petId).toBe('c');
      expect(sortPets(list, { sort, desc: false })[0]!.petId).toBe('c');
    }
  });

  it('레벨·경험치·등급·얻은 순으로 정렬하고 방향을 뒤집을 수 있다', () => {
    expect(ids(sortPets(list, { sort: 'level', desc: true }))).toEqual(['c', 'b', 'a', 'd']);
    expect(ids(sortPets(list, { sort: 'level', desc: false }))).toEqual(['c', 'd', 'a', 'b']);
    expect(ids(sortPets(list, { sort: 'xp', desc: true }))).toEqual(['c', 'b', 'a', 'd']);
    expect(ids(sortPets(list, { sort: 'rarity', desc: true }))).toEqual(['c', 'd', 'b', 'a']); // 히든 > 고급 > 일반
    expect(ids(sortPets(list, { sort: 'obtained', desc: false }))).toEqual(['c', 'b', 'a', 'd']);
  });

  it('이름순은 지어 준 이름을, 없으면 종 이름을 쓰고 히든은 종 정렬에서 맨 끝이다', () => {
    expect(ids(sortPets(list, { sort: 'name', desc: false }))).toEqual(['c', 'b', 'a', 'd']); // 강아지 < 나비 < 비밀
    expect(ids(sortPets(list, { sort: 'species', desc: false })).slice(-1)).toEqual(['d']);
  });

  it('값이 같으면 레벨 → 경험치 → 먼저 얻은 순 → id 순으로 정해서 순서가 흔들리지 않는다', () => {
    const same = [pet({ petId: 'z', obtainedAt: 5 }), pet({ petId: 'y', obtainedAt: 5 }), pet({ petId: 'x', obtainedAt: 1 })];
    expect(ids(sortPets(same, { sort: 'rarity', desc: true }))).toEqual(['x', 'y', 'z']);
    expect(ids(sortPets([...same].reverse(), { sort: 'rarity', desc: true }))).toEqual(['x', 'y', 'z']);
  });

  it('원래 목록을 바꾸지 않는다', () => {
    const copy = [...list];
    sortPets(list, { sort: 'level', desc: true });
    expect(list).toEqual(copy);
  });

  it('정렬 기준마다 기본 방향이 있다(이름·종은 가나다순)', () => {
    expect(defaultDescFor('level')).toBe(true);
    expect(defaultDescFor('name')).toBe(false);
    expect(defaultDescFor('species')).toBe(false);
  });
});

describe('내 펫 목록 필터', () => {
  it('등급으로 거른다', () => {
    expect(ids(filterPets(list, opts({ rarity: 'legend' })))).toEqual(['c']);
    expect(filterPets(list, opts({ rarity: 'rare' }))).toEqual([]);
    expect(filterPets(list, opts({ rarity: 'all' }))).toHaveLength(4);
  });

  it('잠금 여부로 거른다', () => {
    expect(ids(filterPets(list, opts({ lock: 'locked' })))).toEqual(['b']);
    expect(ids(filterPets(list, opts({ lock: 'unlocked' })))).toEqual(['a', 'c', 'd']);
  });

  it('이름과 종 이름으로 검색하고 대소문자·앞뒤 공백을 무시한다', () => {
    expect(ids(filterPets(list, opts({ search: '  나비 ' })))).toEqual(['a']);
    expect(ids(filterPets(list, opts({ search: '강아' })))).toEqual(['b']);
    expect(ids(filterPets(list, opts({ search: '고양이' })))).toEqual(['a']);
  });

  it('히든 동물은 종 이름(비밀)으로 검색되지 않는다', () => {
    expect(filterPets(list, opts({ search: '비밀' }))).toEqual([]);
    expect(ids(filterPets([...list, pet({ petId: 'e', hidden: true, rarity: 'hidden', speciesName: '비밀', name: '별이' })], opts({ search: '별이' })))).toEqual(['e']);
  });

  it('필터와 정렬을 함께 쓴다', () => {
    expect(ids(listPets(list, opts({ rarity: 'all', lock: 'unlocked', sort: 'level', desc: true })))).toEqual(['c', 'a', 'd']);
  });
});
