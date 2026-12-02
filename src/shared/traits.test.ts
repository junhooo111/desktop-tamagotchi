import { describe, expect, it } from 'vitest';
import { SPECIES, spriteSet, type SpeciesId } from './species.js';
import { BASE_TRAITS, DEFAULT_TRAITS, FLYERS, canFly, traitsOf } from './traits.js';

const ids = SPECIES.map((s) => s.id);

describe('종별 움직임 특성', () => {
  it('모든 종에 값이 있고 범위가 상식적이다(새 종을 추가하면 여기도 채워야 한다)', () => {
    for (const id of ids) {
      const b = BASE_TRAITS[id];
      expect(b, id).toBeDefined();
      expect(b.walk, id).toBeGreaterThan(0.2);
      expect(b.walk, id).toBeLessThanOrEqual(1.6);
      expect(b.run, id).toBeGreaterThanOrEqual(b.walk); // 뛰는 것이 걷는 것보다 느릴 수 없다
      expect(b.run, id).toBeLessThanOrEqual(2.2);
      expect(b.energy, id).toBeGreaterThan(0.2);
      expect(b.energy, id).toBeLessThanOrEqual(2);
    }
    expect(Object.keys(BASE_TRAITS).sort()).toEqual([...ids].sort());
  });

  it('실제 동물처럼: 거북이·코알라는 느리고 말·사슴·토끼는 빠르다', () => {
    const w = (id: SpeciesId) => BASE_TRAITS[id].walk;
    const r = (id: SpeciesId) => BASE_TRAITS[id].run;
    expect(w('turtle')).toBeLessThan(w('cat'));
    expect(w('turtle')).toBeLessThan(0.5);
    expect(r('horse')).toBeGreaterThan(r('dog'));
    expect(r('horse')).toBeGreaterThan(r('turtle') * 4);
    expect(r('deer')).toBeGreaterThan(r('pig'));
    expect(BASE_TRAITS.koala.energy).toBeLessThan(BASE_TRAITS.squirrel.energy);
    expect(BASE_TRAITS.turtle.energy).toBeLessThan(1);
    expect(BASE_TRAITS.hamster.energy).toBeGreaterThan(1);
  });

  it('알은 평균 움직임이다', () => {
    expect(traitsOf('turtle', 'egg')).toEqual(DEFAULT_TRAITS);
  });
});

describe('날 수 있는 종', () => {
  it('날 수 있는 새는 자라면 난다: 오리·부엉이·앵무새·주작·그리핀', () => {
    for (const id of ['duck', 'owl', 'parrot', 'phoenix', 'griffin'] as const) {
      expect(canFly(id, 'adult'), id).toBe(true);
      expect(canFly(id, 'legend'), id).toBe(true);
    }
  });

  it('공작·펭귄·병아리는 새여도 날지 못한다', () => {
    for (const id of ['peacock', 'penguin', 'chick'] as const) {
      expect(canFly(id, 'adult'), id).toBe(false);
      expect(FLYERS.has(id)).toBe(false);
    }
  });

  it('알과 새끼는 날지 못한다', () => {
    for (const id of FLYERS) {
      expect(canFly(id, 'egg'), id).toBe(false);
      expect(canFly(id, 'baby'), id).toBe(false);
    }
  });

  it('용은 자라면 날고, 날개가 없던 전설·히든 동물은 전설 단계에서 금빛 날개가 돋으며 난다', () => {
    expect(canFly('dragon', 'adult')).toBe(true);
    for (const id of ['azure', 'whitetiger', 'tortoise', 'qilin', 'unicorn', 'kumiho'] as const) {
      expect(canFly(id, 'adult'), `${id} adult`).toBe(false);
      expect(canFly(id, 'legend'), `${id} legend`).toBe(true);
    }
  });

  it('날개가 없는 평범한 동물은 날지 못한다', () => {
    for (const id of ['cat', 'dog', 'horse', 'turtle', 'rabbit', 'lion', 'panda'] as const) {
      expect(canFly(id, 'adult'), id).toBe(false);
      expect(canFly(id, 'legend'), id).toBe(false); // 전설 단계가 없어 성체 그림을 쓴다
    }
  });

  it('날 수 있으면 traitsOf 에도 반영된다', () => {
    expect(traitsOf('parrot', 'adult')).toMatchObject({ canFly: true, fly: 1.1 });
    expect(traitsOf('peacock', 'adult').canFly).toBe(false);
  });
});

describe('날기 그림', () => {
  it('날 수 있는 새의 날기 프레임은 날개를 퍼덕이므로 서 있는 프레임과 다르고 두 장이 서로 다르다', () => {
    for (const id of ['duck', 'owl', 'parrot', 'phoenix', 'griffin'] as const) {
      const f = spriteSet(id, 'adult').frames;
      expect(f.flyA, id).not.toEqual(f.idleA);
      expect(f.flyA, id).not.toEqual(f.flyB);
    }
  });

  it('날개 달린 몸(용·전설 단계)도 날기 프레임을 갖는다', () => {
    expect(spriteSet('dragon', 'adult').frames.flyA).not.toEqual(spriteSet('dragon', 'adult').frames.idleA);
    expect(spriteSet('qilin', 'legend').frames.flyB.length).toBe(spriteSet('qilin', 'legend').frames.idleA.length);
  });
});
