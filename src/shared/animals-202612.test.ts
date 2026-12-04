import { describe, expect, it } from 'vitest';
import { nameEn } from './en-text.js';
import { GRADE_PERCENT } from './rarity.js';
import { SPECIES as ALL_SPECIES, rarityOf, spriteSet, speciesOf as allSpeciesOf, type SpeciesId } from './species.js';
import { BASE_PACK, packOfSpecies } from './packs.js';

/** 이 파일의 개수 검사는 지금 뽑을 수 있는 기본 팩 기준이다(바다 팩 종은 닫혀 있다). */
const SPECIES = ALL_SPECIES.filter((s) => packOfSpecies(s.id) === BASE_PACK);
const speciesOf = (r: Parameters<typeof allSpeciesOf>[0]) => allSpeciesOf(r).filter((s) => packOfSpecies(s.id) === BASE_PACK);

/** 2026-12 에 더한 동물 8종: 고급 4·희귀 2·특별 2 */
const ADDED: readonly [SpeciesId, string, string, 'uncommon' | 'rare' | 'special'][] = [
  ['squirrel', '다람쥐', 'Squirrel', 'uncommon'],
  ['hedgehog', '고슴도치', 'Hedgehog', 'uncommon'],
  ['deer', '사슴', 'Deer', 'uncommon'],
  ['cow', '젖소', 'Cow', 'uncommon'],
  ['wolf', '늑대', 'Wolf', 'rare'],
  ['horse', '말', 'Horse', 'rare'],
  ['koala', '코알라', 'Koala', 'special'],
  ['kangaroo', '캥거루', 'Kangaroo', 'special'],
];

describe('동물 8종 추가(고급 4·희귀 2·특별 2)', () => {
  it('이름과 등급이 맞고, 영어 이름이 있다', () => {
    for (const [id, ko, en, rarity] of ADDED) {
      expect(SPECIES.find((s) => s.id === id)?.name, id).toBe(ko);
      expect(rarityOf(id), id).toBe(rarity);
      expect(nameEn(ko), id).toBe(en);
    }
  });

  it('등급별 종 수는 일반 7·고급 8·희귀 8·특별 8·전설 4·히든 5(기본 팩 40종, 바다 팩도 같다)이고, 고급 종당 확률이 일반보다 낮다', () => {
    expect(['common', 'uncommon', 'rare', 'special', 'legend', 'hidden'].map((r) => speciesOf(r as 'common').length)).toEqual([7, 8, 8, 8, 4, 5]);
    expect(SPECIES).toHaveLength(40);
    expect(GRADE_PERCENT.uncommon / speciesOf('uncommon').length).toBeLessThan(GRADE_PERCENT.common / speciesOf('common').length);
  });

  it('새 동물은 새끼·성체 모두 그림이 있고, 전설 단계 그림은 따로 없다(성체와 같다)', () => {
    for (const [id] of ADDED) {
      expect(spriteSet(id, 'baby').frames.idleA.join(''), `${id} baby`).toContain('k');
      expect(spriteSet(id, 'adult').frames.idleA.join(''), `${id} adult`).toContain('k');
      expect(spriteSet(id, 'legend'), id).toBe(spriteSet(id, 'adult'));
    }
  });
});
