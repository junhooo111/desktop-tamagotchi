import { describe, expect, it } from 'vitest';
import { SIGNATURES } from '../shared/signatures.js';
import { SPECIAL_SPECIES } from './special-fx.js';

describe('특수 행동 효과', () => {
  it('효과가 있는 종은 모두 시그니처에 special 이 있고, 반대도 같다', () => {
    const withSpecial = Object.entries(SIGNATURES).filter(([, k]) => k.includes('special')).map(([id]) => id).sort();
    expect(withSpecial).toEqual([...SPECIAL_SPECIES].sort());
  });
});
