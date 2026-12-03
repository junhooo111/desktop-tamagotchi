import { describe, expect, it } from 'vitest';
import { spriteSet } from '../species.js';
import { applyLegendFx, hasLegendFx } from './legend-fx.js';

const BASE = { variant: 'default' as const, accessory: 'none' as const };

describe('전설 꾸미기 고유 애니메이션', () => {
  it('전설 꾸미기를 입었을 때만 켜진다', () => {
    expect(hasLegendFx({ ...BASE })).toBe(false);
    expect(hasLegendFx({ ...BASE, accessory: 'crown' })).toBe(false);
    for (const accessory of ['wings', 'flamecrown', 'sunburst'] as const) expect(hasLegendFx({ ...BASE, accessory }), accessory).toBe(true);
    for (const neck of ['goldchain', 'diamond'] as const) expect(hasLegendFx({ ...BASE, neck }), neck).toBe(true);
    expect(hasLegendFx({ ...BASE, variant: 'gold' })).toBe(true);
  });

  it.each([
    ['wings', { accessory: 'wings' }],
    ['flamecrown', { accessory: 'flamecrown' }],
    ['sunburst', { accessory: 'sunburst' }],
    ['goldchain', { neck: 'goldchain' }],
    ['diamond', { neck: 'diamond' }],
    ['gold', { variant: 'gold' }],
  ] as const)('%s: 두 단계 그림이 서로 다르다(움직인다)', (_n, extra) => {
    const style = { ...BASE, ...extra } as Parameters<typeof spriteSet>[2];
    const a = spriteSet('cat', 'adult', { ...style, effectPhase: 0 }).frames.idleA.join('');
    const b = spriteSet('cat', 'adult', { ...style, effectPhase: 1 }).frames.idleA.join('');
    expect(a).not.toBe(b);
  });

  it('전설이 아닌 꾸미기는 단계가 바뀌어도 그림이 같다', () => {
    const a = spriteSet('cat', 'adult', { ...BASE, accessory: 'crown', effectPhase: 0 }).frames.idleA.join('');
    const b = spriteSet('cat', 'adult', { ...BASE, accessory: 'crown', effectPhase: 1 }).frames.idleA.join('');
    expect(a).toBe(b);
  });

  it('몸(동물 그림)은 건드리지 않는다(장식 칸만 바뀐다)', () => {
    const rows = spriteSet('cat', 'adult', { ...BASE, accessory: 'flamecrown' }).frames.idleA;
    const out = applyLegendFx(rows, { ...BASE, accessory: 'flamecrown' }, 1);
    rows.forEach((r, y) => [...r].forEach((c, x) => /[a-zA-Z]/.test(c) && expect(out[y]![x]).toBe(c)));
  });

  it('황금빛 색은 반짝이는 줄 색(W)을 팔레트에 가진다', () => {
    expect(spriteSet('cat', 'adult', { ...BASE, variant: 'gold' }).palette['W']).toBeDefined();
  });
});
