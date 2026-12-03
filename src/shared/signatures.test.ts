import { describe, expect, it } from 'vitest';
import { SPECIES } from './species.js';
import { SIGNATURES, SIGNATURE_KINDS, signaturesOf } from './signatures.js';

describe('종 고유 행동', () => {
  it('모든 종에 고유 행동이 하나 이상 있고, 정의된 종류만 쓴다(새 종을 추가하면 여기도 채워야 한다)', () => {
    expect(Object.keys(SIGNATURES).sort()).toEqual(SPECIES.map((s) => s.id).sort());
    for (const s of SPECIES) {
      const list = SIGNATURES[s.id];
      expect(list.length, s.id).toBeGreaterThan(0);
      for (const k of list) expect(SIGNATURE_KINDS as readonly string[], `${s.id} ${k}`).toContain(k);
      expect(new Set(list).size, s.id).toBe(list.length);
    }
  });

  it('예시처럼: 펭귄은 미끄러지고 앵무새는 노래하며 거북이는 등딱지에 숨는다', () => {
    expect(SIGNATURES.penguin).toContain('slide');
    expect(SIGNATURES.parrot).toContain('call');
    expect(SIGNATURES.turtle).toContain('hide');
    expect(SIGNATURES.horse).toContain('bound');
    expect(SIGNATURES.cat).toContain('pounce');
  });

  it('알은 고유 행동을 하지 않는다', () => {
    expect(signaturesOf('penguin', 'egg')).toEqual([]);
    expect(signaturesOf('penguin', 'baby')).toEqual(SIGNATURES.penguin);
    expect(signaturesOf('penguin', 'legend')).toEqual(SIGNATURES.penguin);
  });
});
