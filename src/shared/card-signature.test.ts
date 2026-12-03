import { describe, expect, it } from 'vitest';
import { FRAME_NAMES } from './art/frames.js';
import { framesOf, signaturePlan } from './card-signature.js';
import { SIGNATURE_KINDS } from './signatures.js';

describe('카드 속 고유 행동 계획', () => {
  it.each(SIGNATURE_KINDS)('%s: 쓰는 프레임이 실제 프레임이고 장면 구간이 0~1 안에서 이어진다', (kind) => {
    const plan = signaturePlan(kind);
    expect(plan.kind).toBe(kind);
    expect(plan.sec).toBeGreaterThan(0);
    expect(plan.beats.length).toBeGreaterThan(0);
    for (const f of framesOf(plan)) expect(FRAME_NAMES as readonly string[]).toContain(f);
    let end = 0;
    for (const b of plan.beats) {
      expect(b.from).toBeGreaterThanOrEqual(end - 1e-9);
      expect(b.to).toBeGreaterThan(b.from);
      expect(b.to).toBeLessThanOrEqual(1);
      end = b.to;
    }
    expect(plan.beats[0]!.from).toBe(0);
    expect(end).toBe(1);
  });

  it('땅에서 시작해 땅에서 끝난다(공중에 떠서 끝나지 않는다)', () => {
    for (const kind of SIGNATURE_KINDS) {
      const moving = signaturePlan(kind).beats.filter((b) => b.move);
      if (moving.length > 0) expect(moving[moving.length - 1]!.move!.dy1, kind).toBe(0);
    }
  });

  it('앞으로 나아가는 행동(뛰기·덮치기·미끄러지기)은 가로로 움직이고 제자리 행동은 움직이지 않는다', () => {
    const reach = (k: (typeof SIGNATURE_KINDS)[number]): number => Math.max(...signaturePlan(k).beats.map((b) => Math.abs(b.move?.dx1 ?? 0)));
    for (const k of ['bound', 'pounce', 'slide'] as const) expect(reach(k), k).toBeGreaterThan(10);
    for (const k of ['call', 'spin', 'shake', 'munch', 'leaf', 'display', 'hide', 'wallow', 'float'] as const) expect(reach(k), k).toBe(0);
  });
});
