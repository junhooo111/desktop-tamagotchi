import { describe, expect, it } from 'vitest';
import { spriteSet } from '../species.js';

const first = (rows: string[]): number => rows.findIndex((r) => /[^.]/.test(r));

describe('거북이 계열 그림(거북이·현무)', () => {
  for (const id of ['turtle', 'tortoise'] as const) {
    it(`${id}: 등딱지가 위로 솟은 돔이고 이음선·빛·배딱지 띠가 있다`, () => {
      const rows = spriteSet(id, 'adult').frames.idleA;
      expect(first(rows)).toBeLessThanOrEqual(14); // 납작한 타원이 아니라 높이가 있는 돔
      const all = rows.join('');
      for (const c of ['A', 'h', 'b']) expect(all, `${id} ${c}`).toContain(c);
    });

    it(`${id}: 서 있을 때 앞뒤 다리가 떨어져 따로 보이고, 걸으면 다리가 움직인다`, () => {
      const stand = spriteSet(id, 'adult').frames.idleA;
      const legs = (stand[29] as string).split(/k+/).filter((s) => s.length >= 2);
      expect(legs.length).toBeGreaterThanOrEqual(2);
      const set = spriteSet(id, 'adult').frames;
      expect(set.walkA).not.toEqual(set.idleA);
    });

    it(`${id}: 새끼도 같은 모양이고 머리가 그림 밖으로 잘리지 않는다`, () => {
      for (const stage of ['adult', 'baby'] as const) {
        const rows = spriteSet(id, stage).frames.idleA;
        const last = rows.map((r) => r.lastIndexOf('k')).filter((n) => n >= 0);
        expect(Math.max(...last), `${id} ${stage}`).toBeLessThanOrEqual(31);
        expect(rows.join('')).toContain('a');
        // 머리 오른쪽 끝에도 윤곽선이 둘러져 있다(잘렸다면 윤곽선 없이 색이 가장자리 칸까지 간다)
        for (const r of rows) expect(/[fgeCn]$/.test(r), `${id} ${stage} ${r}`).toBe(false);
      }
    });
  }
});
