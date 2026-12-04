import { describe, expect, it } from 'vitest';
import { FRAME_NAMES } from './art/frames.js';
import { SIGNATURE_KINDS, SIGNATURES } from './signatures.js';
import { PACK_SHOWCASE, SHOWCASE_CYCLE, SIGNATURE_LABEL, packSpeciesByRarity, showcaseKinds, showcaseMotion, showcaseOf } from './pack-showcase.js';
import { SPECIES } from './species.js';
import { packOfSpecies } from './packs.js';

describe('팩 소개(대표 동물·목록)', () => {
  it('팩마다 대표 동물이 있고, 모두 그 팩 소속이며 서로 다르다', () => {
    for (const packId of Object.keys(PACK_SHOWCASE)) {
      const ids = showcaseOf(packId);
      expect(ids.length, packId).toBeGreaterThanOrEqual(4);
      expect(new Set(ids).size, packId).toBe(ids.length);
      for (const id of ids) expect(packOfSpecies(id), `${packId}/${id}`).toBe(packId);
    }
  });

  it('대표 동물이 보여 줄 행동마다 이름(한·영)이 있다', () => {
    for (const k of SIGNATURE_KINDS) {
      expect(SIGNATURE_LABEL[k].ko.length, k).toBeGreaterThan(1);
      expect(SIGNATURE_LABEL[k].en.length, k).toBeGreaterThan(1);
    }
    for (const packId of Object.keys(PACK_SHOWCASE)) for (const id of showcaseOf(packId)) expect(showcaseKinds(id).length, id).toBeGreaterThan(0);
  });

  it('모든 시그니처 행동이 있는 프레임 이름과 작은 움직임만 쓰고, 한 바퀴 뒤에 처음으로 돌아온다', () => {
    const all = new Set<string>(FRAME_NAMES);
    for (const k of SIGNATURE_KINDS) {
      for (let t = 0; t < SHOWCASE_CYCLE * 2; t++) {
        const m = showcaseMotion(k, t);
        expect(all.has(m.frame), `${k}/${t}`).toBe(true);
        expect(Math.abs(m.dx), `${k}/${t}`).toBeLessThanOrEqual(5);
        expect(m.dy, `${k}/${t}`).toBeGreaterThanOrEqual(-6);
        expect(m.dy, `${k}/${t}`).toBeLessThanOrEqual(3);
      }
      expect(showcaseMotion(k, 1), k).toEqual(showcaseMotion(k, 1 + SHOWCASE_CYCLE));
    }
  });

  it('특수 행동만 반짝이는 점이 붙는다', () => {
    expect(showcaseMotion('special', 0).sparkle).toBe(true);
    expect(showcaseMotion('bound', 0).sparkle).toBeUndefined();
  });

  it('팩 동물 목록: 등급 순서대로 묶이고 모든 동물이 한 번씩 들어간다', () => {
    for (const packId of ['base', 'ocean']) {
      const groups = packSpeciesByRarity(packId);
      const flat = groups.flatMap((g) => g.species.map((s) => s.id));
      const expected = SPECIES.filter((s) => packOfSpecies(s.id) === packId).map((s) => s.id);
      expect([...flat].sort()).toEqual([...expected].sort());
      for (const g of groups) for (const s of g.species) expect(s.rarity).toBe(g.rarity);
    }
    expect(packSpeciesByRarity('ocean').map((g) => g.rarity)).toEqual(['common', 'uncommon', 'rare', 'special', 'legend', 'hidden']);
  });

  it('모든 동물에게 시그니처가 있다(대표 동물 행동의 바탕)', () => {
    for (const s of SPECIES) expect(SIGNATURES[s.id].length, s.id).toBeGreaterThan(0);
  });
});
