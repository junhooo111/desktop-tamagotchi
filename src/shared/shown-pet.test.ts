import { describe, expect, it } from 'vitest';
import { newOwned, startCollection, type Collection } from './collection.js';
import { createPet } from './pet.js';
import { planShownPet } from './shown-pet.js';

const NOW = 1_000_000;
const two = (): Collection => {
  const base = startCollection({ ...createPet('cat', NOW), xp: 300 }, NOW, '', 'cat-1');
  return { ...base, pets: { ...base.pets, 'duck-1': newOwned('duck', NOW, 40, 'duck-1') } };
};
const live = (xp: number, id: 'cat' | 'duck' = 'cat') => ({ ...createPet(id, NOW), xp });

describe('화면 펫과 키우는 동물 맞추기(planShownPet)', () => {
  it('화면의 펫이 이미 키우는 동물이면 그대로 둔다', () => {
    expect(planShownPet(two(), 'cat-1', live(300))).toEqual({ kind: 'keep' });
  });

  it('키우던 동물이 팔려서 다른 동물이 키우는 동물이 되면 그 동물로 바꾼다', () => {
    const { 'cat-1': _gone, ...rest } = two().pets;
    const c: Collection = { ...two(), pets: rest, active: 'duck-1' };
    const plan = planShownPet(c, 'cat-1', live(300));
    expect(plan).toMatchObject({ kind: 'adopt', shownId: 'duck-1' });
    expect(plan.kind === 'adopt' && plan.owned.pet.speciesId).toBe('duck');
  });

  it('같은 종 다른 개체가 이어받아도(경험치가 다르면) 바꾼다', () => {
    const base = two();
    const { 'cat-1': _gone, ...rest } = base.pets;
    const c: Collection = { ...base, pets: { ...rest, 'cat-2': newOwned('cat', NOW, 20, 'cat-2') }, active: 'cat-2' };
    expect(planShownPet(c, 'cat-1', live(300))).toMatchObject({ kind: 'adopt', shownId: 'cat-2' });
  });

  it('서버가 같은 동물에 id 만 새로 붙인 경우는 화면 상태를 그대로 두고 개체만 바꾼다', () => {
    const base = two();
    const { 'cat-1': old, ...rest } = base.pets;
    const c: Collection = { ...base, pets: { ...rest, 'srv-9': { ...old!, id: 'srv-9' } }, active: 'srv-9' };
    expect(planShownPet(c, 'cat-1', live(300))).toEqual({ kind: 'rename', shownId: 'srv-9' });
  });

  it('가진 동물이 하나도 없어지면 알 자리표시자로 바꾸고, 이미 자리표시자면 그대로 둔다', () => {
    const empty: Collection = { ...two(), pets: {}, active: '' };
    expect(planShownPet(empty, 'cat-1', live(300))).toEqual({ kind: 'egg' });
    expect(planShownPet(empty, '', live(0))).toEqual({ kind: 'keep' });
    expect(planShownPet(empty, '', live(5))).toEqual({ kind: 'egg' }); // 자리표시자가 경험치를 받았으면 되돌린다
  });

  it('가진 동물이 없다가 새로 생기면 그 동물로 바꾼다', () => {
    const c: Collection = { ...two(), pets: { 'duck-1': newOwned('duck', NOW, 40, 'duck-1') }, active: 'duck-1' };
    expect(planShownPet(c, '', live(0))).toMatchObject({ kind: 'adopt', shownId: 'duck-1' });
  });
});
