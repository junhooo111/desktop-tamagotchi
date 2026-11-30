/**
 * 내 펫 목록의 필터·정렬(순수 함수). 같은 종도 마리마다 한 줄로 나온다.
 * 화면(renderer/collection.ts)과 시험이 같은 규칙을 쓰도록 따로 뒀다.
 */
import { RARITIES, type Rarity } from './rarity.js';
import type { PetEntry } from './collection.js';

export type PetSortKey = 'level' | 'xp' | 'rarity' | 'obtained' | 'name' | 'species';
export type LockFilter = 'all' | 'locked' | 'unlocked';

export interface PetListOptions {
  /** 이름·종 이름에 들어 있는 글(대소문자 무시). 비면 거르지 않는다. */
  search: string;
  rarity: Rarity | 'all';
  lock: LockFilter;
  sort: PetSortKey;
  /** true 면 큰 것·늦은 것·뒤쪽이 먼저 */
  desc: boolean;
}

export const DEFAULT_PET_LIST: PetListOptions = { search: '', rarity: 'all', lock: 'all', sort: 'level', desc: true };

/** 정렬 기준마다 처음에 어느 쪽이 자연스러운가(레벨·경험치·등급·최근은 큰 쪽, 이름·종은 가나다순) */
export const defaultDescFor = (sort: PetSortKey): boolean => sort !== 'name' && sort !== 'species';

const rarityIndex = (r: Rarity): number => RARITIES.indexOf(r);

/** 이름은 지어 준 이름이 있으면 그것, 없으면 종 이름으로 비교한다. 히든은 모습·이름이 비밀이라 종 이름을 검색에 쓰지 않는다. */
const displayName = (e: PetEntry): string => e.name || e.speciesName;

export function filterPets(pets: readonly PetEntry[], o: PetListOptions): PetEntry[] {
  const q = o.search.trim().toLowerCase();
  return pets.filter((e) => {
    if (o.rarity !== 'all' && e.rarity !== o.rarity) return false;
    if (o.lock === 'locked' && !e.locked) return false;
    if (o.lock === 'unlocked' && e.locked) return false;
    if (q === '') return true;
    const hay = `${e.name} ${e.hidden ? '' : e.speciesName}`.toLowerCase();
    return hay.includes(q);
  });
}

/**
 * 정렬한다. 키우는 동물은 어떤 정렬이든 맨 앞에 둔다(그 마리를 찾기 쉽도록).
 * 같은 값끼리는 레벨 높은 순 → 경험치 높은 순 → 먼저 얻은 순 → id 순으로 정해서, 열 때마다 순서가 달라지지 않는다.
 */
export function sortPets(pets: readonly PetEntry[], o: Pick<PetListOptions, 'sort' | 'desc'>): PetEntry[] {
  const dir = o.desc ? -1 : 1;
  const key = (e: PetEntry): number | string => {
    switch (o.sort) {
      case 'level':
        return e.level;
      case 'xp':
        return e.xp;
      case 'rarity':
        return rarityIndex(e.rarity);
      case 'obtained':
        return e.obtainedAt;
      case 'name':
        return displayName(e);
      case 'species':
        return e.hidden ? '￿' : e.speciesName; // 히든은 이름이 비밀이라 맨 끝
    }
  };
  return [...pets].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    const ka = key(a);
    const kb = key(b);
    if (ka !== kb) return (ka < kb ? -1 : 1) * dir;
    return b.level - a.level || b.xp - a.xp || a.obtainedAt - b.obtainedAt || (a.petId < b.petId ? -1 : 1);
  });
}

export function listPets(pets: readonly PetEntry[], o: PetListOptions): PetEntry[] {
  return sortPets(filterPets(pets, o), o);
}
