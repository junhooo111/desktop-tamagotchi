import { describe, expect, it } from 'vitest';
import { nameEn } from './en-text.js';
import { BASE_PACK, packOfSpecies } from './packs.js';
import { SIGNATURES } from './signatures.js';
import { DEFAULT_STYLE, SPECIES, rarityOf, spriteSet, type SpeciesId } from './species.js';
import { canFly, traitsOf } from './traits.js';
import { habitatOf } from './water.js';
import { SPECIAL_FX } from './card-signature.js';
import { SPECIAL_SPECIES } from '../renderer/special-fx.js';
import * as H from './art/ocean-hand.js';

/** 바다 팩 1탄(손그림 몸) 9종 */
const OCEAN: readonly [SpeciesId, string, string, 'common' | 'uncommon' | 'rare' | 'special'][] = [
  ['gull', '갈매기', 'Seagull', 'common'],
  ['crab', '게', 'Crab', 'common'],
  ['hermitcrab', '소라게', 'Hermit crab', 'common'],
  ['seal', '바다표범', 'Seal', 'uncommon'],
  ['pelican', '펠리컨', 'Pelican', 'uncommon'],
  ['sealion', '바다사자', 'Sea lion', 'rare'],
  ['marineiguana', '바다이구아나', 'Marine iguana', 'rare'],
  ['albatross', '앨버트로스', 'Albatross', 'rare'],
  ['walrus', '바다코끼리', 'Walrus', 'special'],
];
const IDS = OCEAN.map((o) => o[0]);

/** 바다 팩 2탄(헤엄치는 몸) 14종 */
const SWIM: readonly [SpeciesId, string, string, 'common' | 'uncommon' | 'rare'][] = [
  ['smallfish', '꼬마물고기', 'Small fish', 'common'],
  ['starfish', '불가사리', 'Starfish', 'common'],
  ['seahorse', '해마', 'Seahorse', 'common'],
  ['squid', '오징어', 'Squid', 'uncommon'],
  ['pufferfish', '복어', 'Pufferfish', 'uncommon'],
  ['clownfish', '흰동가리', 'Clownfish', 'uncommon'],
  ['shrimp', '새우', 'Shrimp', 'uncommon'],
  ['urchin', '성게', 'Sea urchin', 'uncommon'],
  ['stingray', '가오리', 'Stingray', 'uncommon'],
  ['dumbo', '우무문어', 'Dumbo octopus', 'rare'],
  ['jellyfish', '해파리', 'Jellyfish', 'rare'],
  ['crayfish', '가재', 'Crayfish', 'rare'],
  ['lionfish', '쏠배감펭', 'Lionfish', 'rare'],
  ['anglerfish', '아귀', 'Anglerfish', 'rare'],
];
const SWIM_IDS = SWIM.map((o) => o[0]);

describe('바다 팩 2탄 헤엄치는 동물 14종', () => {
  it('이름·등급·영어 이름이 맞고 바다 팩에 속한다', () => {
    for (const [id, ko, en, rarity] of SWIM) {
      expect(SPECIES.find((x) => x.id === id)?.name, id).toBe(ko);
      expect(rarityOf(id), id).toBe(rarity);
      expect(nameEn(ko), id).toBe(en);
      expect(packOfSpecies(id), id).toBe('ocean');
    }
  });
  it('모두 물에서 살고 날지 못하며 고유 행동이 있다', () => {
    for (const id of SWIM_IDS) {
      expect(habitatOf(id), id).toBe('water');
      expect(canFly(id, 'adult'), id).toBe(false);
      expect(SIGNATURES[id].length, id).toBeGreaterThan(0);
    }
  });
  it('서로(그리고 1탄과) 모습이 다르다', () => {
    const ids = [...IDS, ...SWIM_IDS];
    const looks = ids.map((id) => spriteSet(id, 'adult').frames.idleA.join('|') + JSON.stringify(spriteSet(id, 'adult').palette));
    expect(new Set(looks).size).toBe(ids.length);
  });
  it('걸을 때 몸 전체가 좌우로 흔들린다(발이 없다)', () => {
    const f = spriteSet('smallfish', 'adult').frames;
    expect(f.walk1).not.toEqual(f.walk3);
    expect(f.walk1).not.toEqual(f.idleA);
  });
  it('움직임: 불가사리·성게는 거의 안 움직이고 꼬마물고기는 빠르다', () => {
    expect(traitsOf('starfish', 'adult').walk).toBeLessThan(0.5);
    expect(traitsOf('urchin', 'adult').energy).toBeLessThan(0.5);
    expect(traitsOf('smallfish', 'adult').run).toBeGreaterThan(traitsOf('jellyfish', 'adult').run);
  });
});

/** 바다 팩 3탄 특별 등급 6종 */
const SPECIAL: readonly [SpeciesId, string, string][] = [
  ['dolphin', '돌고래', 'Dolphin'],
  ['shark', '상어', 'Shark'],
  ['manta', '만타가오리', 'Manta ray'],
  ['narwhal', '일각고래', 'Narwhal'],
  ['bluering', '푸른고리문어', 'Blue-ringed octopus'],
  ['axolotl', '우파루파', 'Axolotl'],
];

describe('바다 팩 3탄 특별 동물 6종', () => {
  it('이름·등급·영어 이름이 맞고 바다 팩에 속하며 물에서 산다', () => {
    for (const [id, ko, en] of SPECIAL) {
      expect(SPECIES.find((x) => x.id === id)?.name, id).toBe(ko);
      expect(rarityOf(id), id).toBe('special');
      expect(nameEn(ko), id).toBe(en);
      expect(packOfSpecies(id), id).toBe('ocean');
      expect(habitatOf(id), id).toBe('water');
      expect(canFly(id, 'adult'), id).toBe(false);
      expect(SIGNATURES[id].length, id).toBeGreaterThan(0);
    }
  });
  it('서로(그리고 앞선 바다 동물과) 모습이 다르다', () => {
    const ids = [...IDS, ...SWIM_IDS, ...SPECIAL.map((o) => o[0])];
    const looks = ids.map((id) => spriteSet(id, 'adult').frames.idleA.join('|') + JSON.stringify(spriteSet(id, 'adult').palette));
    expect(new Set(looks).size).toBe(ids.length);
  });
  it('우파루파는 다리로 걷고 나머지는 몸 전체로 헤엄친다', () => {
    const ax = spriteSet('axolotl', 'adult').frames;
    expect(ax.walk1).not.toEqual(ax.walk3);
    const dol = spriteSet('dolphin', 'adult').frames;
    expect(dol.walk1).not.toEqual(dol.walk3);
  });
});

/** 바다 팩 전설·히든 9종: 전설 단계 모습·오라·특수 행동까지 갖춘다 */
const TOP: readonly [SpeciesId, string, string, 'legend' | 'hidden'][] = [
  ['whale', '흰수염고래', 'Blue whale', 'legend'],
  ['kraken', '크라켄', 'Kraken', 'legend'],
  ['seadragon', '해룡', 'Sea dragon', 'legend'],
  ['orca', '범고래', 'Orca', 'legend'],
  ['leviathan', '리바이어던', 'Leviathan', 'hidden'],
  ['hippocampus', '히포캄푸스', 'Hippocampus', 'hidden'],
  ['aspidochelon', '아스피도켈론', 'Aspidochelon', 'hidden'],
  ['megalodon', '메갈로돈', 'Megalodon', 'hidden'],
  ['ammonite', '암모나이트', 'Ammonite', 'hidden'],
];

describe('바다 팩 전설·히든 9종', () => {
  it('이름·등급·영어 이름이 맞고 바다 팩에 속하며 물에서 산다', () => {
    for (const [id, ko, en, rarity] of TOP) {
      expect(SPECIES.find((x) => x.id === id)?.name, id).toBe(ko);
      expect(rarityOf(id), id).toBe(rarity);
      expect(nameEn(ko), id).toBe(en);
      expect(packOfSpecies(id), id).toBe('ocean');
      expect(habitatOf(id), id).toBe('water');
    }
  });
  it('전설 단계 모습은 성체와 다르다(진화 한 단계 더)', () => {
    for (const [id] of TOP) {
      const adult = spriteSet(id, 'adult');
      const legend = spriteSet(id, 'legend');
      expect(legend.frames.idleA.join('|') + JSON.stringify(legend.palette), id).not.toBe(adult.frames.idleA.join('|') + JSON.stringify(adult.palette));
    }
  });
  it('기본 팩 전설·히든처럼 특수 행동을 포함해 고유 행동이 셋이다', () => {
    for (const [id] of TOP) {
      expect(SIGNATURES[id], id).toContain('special');
      expect(SIGNATURES[id].length, id).toBe(3);
      expect(SPECIAL_FX[id], id).toBeDefined();
      expect((SPECIAL_SPECIES as readonly string[]).includes(id), id).toBe(true);
    }
  });
  it('서로 모습이 다르다', () => {
    const ids = [...IDS, ...SWIM_IDS, ...SPECIAL.map((o) => o[0]), ...TOP.map((o) => o[0])];
    const looks = ids.map((id) => spriteSet(id, 'adult').frames.idleA.join('|') + JSON.stringify(spriteSet(id, 'adult').palette));
    expect(new Set(looks).size).toBe(ids.length);
  });
});

describe('바다 팩 1탄 동물 9종', () => {
  it('이름·등급·영어 이름이 맞고 바다 팩에 속한다', () => {
    for (const [id, ko, en, rarity] of OCEAN) {
      expect(SPECIES.find((s) => s.id === id)?.name, id).toBe(ko);
      expect(rarityOf(id), id).toBe(rarity);
      expect(nameEn(ko), id).toBe(en);
      expect(packOfSpecies(id), id).toBe('ocean');
    }
    expect(packOfSpecies('cat')).toBe(BASE_PACK);
  });

  it('서로 모습이 다르다(새끼·성체)', () => {
    for (const stage of ['baby', 'adult'] as const) {
      const looks = IDS.map((id) => spriteSet(id, stage).frames.idleA.join('\n') + JSON.stringify(spriteSet(id, stage).palette));
      expect(new Set(looks).size, stage).toBe(IDS.length);
    }
  });

  it('날 수 있는 것은 갈매기·펠리컨·앨버트로스뿐이고, 새끼는 날지 못한다', () => {
    for (const id of IDS) expect(canFly(id, 'adult'), id).toBe(['gull', 'pelican', 'albatross'].includes(id));
    for (const id of IDS) expect(canFly(id, 'baby'), id).toBe(false);
  });

  it('움직임: 소라게·바다코끼리는 느리고 앨버트로스는 하늘에서 가장 빠르다', () => {
    expect(traitsOf('hermitcrab', 'adult').walk).toBeLessThan(0.6);
    expect(traitsOf('walrus', 'adult').energy).toBeLessThan(0.5);
    expect(traitsOf('albatross', 'adult').fly).toBeGreaterThan(traitsOf('gull', 'adult').fly);
  });

  it('서식지: 소라게는 뭍이고 나머지는 연못과 뭍을 오간다', () => {
    expect(habitatOf('hermitcrab')).toBe('land');
    for (const id of IDS.filter((i) => i !== 'hermitcrab')) expect(habitatOf(id), id).toBe('both');
  });

  it('고유 행동이 정해져 있다', () => {
    for (const id of IDS) expect(SIGNATURES[id].length, id).toBeGreaterThan(0);
    expect(SIGNATURES.seal).toContain('slide');
    expect(SIGNATURES.hermitcrab).toEqual(['hide']);
  });

  it('머리 꾸미기·목 꾸미기가 그림에 얹힌다', () => {
    const style = { ...DEFAULT_STYLE, accessory: 'crown', neck: 'bell' } as never;
    for (const id of IDS) {
      const plain = spriteSet(id, 'adult').frames.idleA;
      const dressed = spriteSet(id, 'adult', style).frames.idleA;
      expect(dressed, id).not.toEqual(plain);
    }
  });
});

describe('바다 팩 새끼 손그림 38종', () => {
  const specs = Object.entries(H).filter(([, v]) => typeof v === 'object' && v !== null && 'look' in v && 'art' in v) as [string, H.HandSpec][];

  it('바다 팩 몸 38종이 모두 새끼 그림을 직접 갖고 있다(12칸 이하, 한 줄 폭이 같다)', () => {
    expect(specs.length).toBe(38);
    for (const [name, spec] of specs) {
      expect(spec.baby, name).toBeDefined();
      const rows = spec.baby ?? [];
      expect(rows.length, name).toBeGreaterThan(5);
      const w = rows[0]?.length ?? 0;
      expect(w, name).toBeLessThanOrEqual(12);
      for (const r of rows) expect(r.length, name).toBe(w);
      expect(spec.babyFeet ?? 0, name).toBeLessThan(rows.length);
    }
  });

  it('새끼는 성체와 다른 그림이고, 모자·목 꾸미기를 달아도 그려진다', () => {
    for (const [name, spec] of specs) {
      const a = H.handSpriteFrames(spec, 'adult');
      const b = H.handSpriteFrames(spec, 'baby');
      expect(b.idleA.join('\n'), name).not.toBe(a.idleA.join('\n'));
      const dressed = H.handSpriteFrames(spec, 'baby', { accessory: 'crown', neck: 'bell' } as never);
      expect(dressed.idleA.join('\n'), name).not.toBe(b.idleA.join('\n'));
    }
  });
});
