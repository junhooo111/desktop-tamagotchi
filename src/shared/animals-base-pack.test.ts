import { describe, expect, it } from 'vitest';
import { SPECIES, rarityOf, spriteSet } from './species.js';
import { SIGNATURES } from './signatures.js';
import { canFly, traitsOf } from './traits.js';

/** 거북이·펭귄이 바다 팩으로 옮겨 가는 자리를 채우는 기본 팩 동물 3종(2026-12) */
const NEW = ['mouse', 'goat', 'tiger'] as const;

describe('기본 팩 보충 동물 3종(쥐·염소·호랑이)', () => {
  it('등급은 일반·고급·특별이고 목록에 한 번씩만 있다', () => {
    expect(rarityOf('mouse')).toBe('common');
    expect(rarityOf('goat')).toBe('uncommon');
    expect(rarityOf('tiger')).toBe('special');
    for (const id of NEW) expect(SPECIES.filter((s) => s.id === id)).toHaveLength(1);
  });

  it('그림이 있고, 서로·비슷한 동물(햄스터·사슴·백호)과 모습이 다르다', () => {
    const look = (id: string): string => spriteSet(id as never, 'adult').frames.idleA.join('\n') + JSON.stringify(spriteSet(id as never, 'adult').palette);
    const all = [...NEW, 'hamster', 'deer', 'whitetiger', 'cat'].map(look);
    expect(new Set(all).size).toBe(all.length);
  });

  it('움직임: 쥐는 부산하고 호랑이는 느긋하다가 뛰면 빠르며, 셋 다 날지 못한다', () => {
    expect(traitsOf('mouse', 'adult').energy).toBeGreaterThan(1.3);
    expect(traitsOf('tiger', 'adult').energy).toBeLessThan(1);
    expect(traitsOf('tiger', 'adult').run).toBeGreaterThan(traitsOf('goat', 'adult').run);
    for (const id of NEW) expect(canFly(id, 'adult'), id).toBe(false);
  });

  it('고유 행동이 정해져 있다', () => {
    expect(SIGNATURES.mouse).toEqual(['munch', 'hide']);
    expect(SIGNATURES.goat).toEqual(['bound', 'leaf']);
    expect(SIGNATURES.tiger).toEqual(['pounce', 'call']);
  });
});
