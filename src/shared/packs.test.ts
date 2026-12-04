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

describe('sanitizePacks', () => {
  it('서버 줄을 걸러서 정리하고 기본 팩이 없으면 앞에 채운다', async () => {
    const { sanitizePacks } = await import('./packs.js');
    expect(sanitizePacks(null)).toEqual([{ id: 'base', name: '기본 팩', pity: 0, cosmeticPity: 0 }]);
    const out = sanitizePacks([{ id: 'ocean', name: '바다 팩', pity: 7, cosmetic_pity: 2 }, { id: 'ocean', name: '중복' }, { id: 1 }, null, { id: 'bad', name: 'x', pity: -3 }]);
    expect(out.map((p) => p.id)).toEqual(['base', 'ocean', 'bad']);
    expect(out[1]).toEqual({ id: 'ocean', name: '바다 팩', pity: 7, cosmeticPity: 2 });
    expect(out[2]!.pity).toBe(0);
  });
});
