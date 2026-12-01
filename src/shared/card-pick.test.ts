import { describe, expect, it } from 'vitest';
import { pickCardPet } from './card-pick.js';
import { newOwned, startCollection, type Collection } from './collection.js';
import { createPet } from './pet.js';

const NOW = 1_000_000;
/** 고양이 두 마리(cat-1 은 경험치 300, cat-2 는 50)와 오리 한 마리(경험치 500), 지금 키우는 건 cat-2 */
const col = (): Collection => {
  const base = startCollection({ ...createPet('cat', NOW), xp: 300 }, NOW, '', 'cat-1');
  const cat2 = newOwned('cat', NOW + 1, 50, 'cat-2');
  const duck = newOwned('duck', NOW + 2, 500, 'duck-1');
  return { ...base, active: 'cat-2', pets: { ...base.pets, 'cat-2': cat2, 'duck-1': duck } };
};

describe('프로필 카드에 그릴 개체 고르기', () => {
  it('카드 동물을 안 골랐으면(current) 지금 키우는 개체다', () => {
    const r = pickCardPet(col(), 'current');
    expect(r.owned?.id).toBe('cat-2');
    expect(r.isActive).toBe(true);
  });

  it('다른 종을 골랐으면 그 종의 개체이고, 지금 키우는 개체가 아니라서 설정(장식·이름)을 쓰지 않는다', () => {
    const r = pickCardPet(col(), 'duck');
    expect(r.owned?.id).toBe('duck-1');
    expect(r.isActive).toBe(false);
  });

  it('지금 키우는 종을 골라도 서버처럼 경험치가 가장 높은 개체를 고른다(지금 키우는 개체와 다르면 설정을 쓰지 않는다)', () => {
    const r = pickCardPet(col(), 'cat');
    expect(r.owned?.id).toBe('cat-1');
    expect(r.isActive).toBe(false);
  });

  it('고른 종의 가장 센 개체가 지금 키우는 개체면 설정을 쓴다', () => {
    const c = { ...col(), active: 'cat-1' };
    const r = pickCardPet(c, 'cat');
    expect(r.owned?.id).toBe('cat-1');
    expect(r.isActive).toBe(true);
  });

  it('가지고 있지 않은 종을 골랐으면 지금 키우는 개체로 돌아간다', () => {
    const r = pickCardPet(col(), 'penguin');
    expect(r.owned?.id).toBe('cat-2');
    expect(r.isActive).toBe(true);
  });
});
