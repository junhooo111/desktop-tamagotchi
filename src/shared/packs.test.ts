import { describe, expect, it } from 'vitest';
import { BASE_PACK, PACKS, packName, packOfCosmetic, packOfSpecies, packParam } from './packs.js';

describe('packs', () => {
  it('팩이 정해지지 않은 것은 기본 팩', () => {
    expect(packOfSpecies('cat')).toBe(BASE_PACK);
    expect(packOfCosmetic('crown')).toBe(BASE_PACK);
  });
  it('기본 팩이 첫 번째이고 이름이 있다', () => {
    expect(PACKS[0]?.id).toBe(BASE_PACK);
    expect(packName(BASE_PACK)).toBe('기본 팩');
    expect(packName(BASE_PACK, true)).toBe('Base pack');
    expect(packName('x')).toBe('x');
  });
  it('기본 팩은 서버 인자에서 생략', () => {
    expect(packParam()).toEqual({});
    expect(packParam('base')).toEqual({});
    expect(packParam('ocean')).toEqual({ p_pack: 'ocean' });
  });
});
