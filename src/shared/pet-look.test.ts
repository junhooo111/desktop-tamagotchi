import { describe, expect, it } from 'vitest';
import { newOwned, sanitizeCollection, setPetLook, startCollection, switchActive, syncActive, type Collection } from './collection.js';
import { NO_LOOK, lookFromSettings, sameLook, sanitizeLook, type PetLook } from './pet-look.js';
import { createPet } from './pet.js';
import { ACCESSORIES, VARIANTS } from './species.js';

const NOW = 1_000_000;
const crown: PetLook = { variant: 'pastel', accessory: 'crown', neck: 'scarf', effect: 'snow', prop: 'ball' };
const two = (): Collection => {
  const base = startCollection({ ...createPet('cat', NOW), xp: 300 }, NOW, '', 'cat-1');
  return { ...base, pets: { ...base.pets, 'duck-1': newOwned('duck', NOW, 40, 'duck-1') } };
};

describe('개체별 꾸미기(PetLook)', () => {
  it('설정에서 꾸미기 다섯 칸만 뽑는다', () => {
    expect(lookFromSettings({ ...crown, petName: 'x', petScale: 1 } as never)).toEqual(crown);
  });

  it('저장 파일에서 읽을 때 객체가 아니면 없는 것으로, 칸마다 이상한 값은 "없음"으로 바꾼다', () => {
    expect(sanitizeLook(undefined)).toBeUndefined();
    expect(sanitizeLook('x')).toBeUndefined();
    expect(sanitizeLook(crown)).toEqual(crown);
    expect(sanitizeLook({ variant: 'neon', accessory: 'crown', neck: 5, effect: null })).toEqual({ ...NO_LOOK, accessory: 'crown' });
  });

  it('sameLook: 같은 모습만 같다', () => {
    expect(sameLook(crown, { ...crown })).toBe(true);
    expect(sameLook(crown, { ...crown, prop: 'none' })).toBe(false);
    expect(sameLook(undefined, crown)).toBe(false);
  });
});

describe('개체에 꾸미기 기억시키기(setPetLook)', () => {
  it('그 개체에만 저장하고, 다른 개체는 건드리지 않는다', () => {
    const c = setPetLook(two(), 'cat-1', crown);
    expect(c.pets['cat-1']?.look).toEqual(crown);
    expect(c.pets['duck-1']?.look).toBeUndefined();
  });

  it('같은 모습이거나 없는 개체면 같은 객체를 돌려준다', () => {
    const c = setPetLook(two(), 'cat-1', crown);
    expect(setPetLook(c, 'cat-1', { ...crown })).toBe(c);
    expect(setPetLook(c, 'nobody', crown)).toBe(c);
  });

  it('동물을 바꿔도(switchActive·syncActive) 마리마다 저장한 꾸미기가 그대로 남는다', () => {
    let c = setPetLook(two(), 'cat-1', crown);
    c = setPetLook(c, 'duck-1', { ...NO_LOOK, accessory: 'cap' });
    const r = switchActive(c, 'duck-1', c.pets['cat-1']!.pet, '', NOW + 1)!;
    expect(r.collection.pets['cat-1']?.look).toEqual(crown);
    expect(r.collection.pets['duck-1']?.look).toEqual({ ...NO_LOOK, accessory: 'cap' });
    expect(syncActive(r.collection, r.pet, 'x').pets['cat-1']?.look).toEqual(crown);
  });
});

describe('저장 파일의 개체별 꾸미기', () => {
  it('저장했다가 읽으면 마리마다 꾸미기가 돌아오고, 꾸미지 않은 동물은 look 이 없다', () => {
    const c = setPetLook(two(), 'cat-1', crown);
    const back = sanitizeCollection(JSON.parse(JSON.stringify(c)), ACCESSORIES, VARIANTS)!;
    expect(back.pets['cat-1']?.look).toEqual(crown);
    expect(back.pets['duck-1']?.look).toBeUndefined();
  });

  it('옛 저장(look 없음)도 그대로 읽는다', () => {
    const back = sanitizeCollection(JSON.parse(JSON.stringify(two())), ACCESSORIES, VARIANTS)!;
    expect(Object.values(back.pets).every((p) => p.look === undefined)).toBe(true);
  });
});
