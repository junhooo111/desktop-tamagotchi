import { describe, expect, it } from 'vitest';
import { blank, toRows } from '../pixel.js';
import { ACCESSORIES } from './accessory.js';
import { drawFineHeadwear, drawFineNeck, drawFineWings } from './accessory-fine.js';
import { NECKS } from './extras.js';
import { accessoryPalette, neckPalette } from './style.js';

const HEAD = { cx: 18, cy: 14, rx: 6, ry: 5.5 };
const EYES = [{ x: 20, y: 12 }];
const used = (g: string[][]): Set<string> => new Set(toRows(g).join('').replace(/\./g, ''));

describe('1칸 도트 머리 장식', () => {
  it.each(ACCESSORIES.filter((a) => a !== 'none' && a !== 'wings'))('%s: 그려지고 팔레트에 없는 글자를 쓰지 않는다', (acc) => {
    const g = blank();
    expect(drawFineHeadwear(g, acc, HEAD, EYES), acc).toBe(true);
    const chars = used(g);
    expect(chars.size, acc).toBeGreaterThan(1);
    const pal = accessoryPalette(acc);
    for (const c of [...chars].filter((x) => x !== 'k')) expect(pal[c], `${acc} 글자 ${c}`).toBeDefined();
  });

  it('요리사 모자·야구모자·별 머리띠 같은 요청 항목은 서로 다른 그림이다', () => {
    const draw = (a: string): string => {
      const g = blank();
      drawFineHeadwear(g, a, HEAD, EYES);
      return toRows(g).join('/');
    };
    const rows = ['cap', 'chef', 'headband', 'antenna', 'monocle'].map(draw);
    expect(new Set(rows).size).toBe(rows.length);
  });

  it('야구모자는 앞(오른쪽)으로 나온 챙이 머리 오른쪽 끝보다 더 나간다', () => {
    const g = blank();
    drawFineHeadwear(g, 'cap', HEAD, EYES);
    const xs = toRows(g).flatMap((r) => [...r].map((c, x) => (c === '.' ? -1 : x)).filter((x) => x >= 0));
    expect(Math.max(...xs)).toBeGreaterThan(Math.round(HEAD.cx + HEAD.rx * 0.9));
  });

  it('눈이 없으면 안경류는 그리지 않고도 끝난다', () => {
    const g = blank();
    expect(drawFineHeadwear(g, 'monocle', HEAD, [])).toBe(true);
    expect(used(g).size).toBe(0);
  });

  it('모르는 장식은 그리지 않고 false', () => {
    expect(drawFineHeadwear(blank(), 'none', HEAD, EYES)).toBe(false);
  });
});

describe('1칸 도트 날개', () => {
  it('넓게 펼쳐서 가로 10칸 이상이다', () => {
    const g = blank();
    drawFineWings(g, 20, 20, 1);
    const xs = toRows(g).flatMap((r) => [...r].map((c, x) => (c === '.' ? -1 : x)).filter((x) => x >= 0));
    expect(Math.max(...xs) - Math.min(...xs) + 1).toBeGreaterThanOrEqual(10);
  });
});

describe('1칸 도트 목 장식', () => {
  it.each(NECKS.filter((n) => n !== 'none'))('%s: 그려지고 팔레트에 있는 글자만 쓴다', (neck) => {
    const g = blank();
    expect(drawFineNeck(g, neck, HEAD), neck).toBe(true);
    const pal = neckPalette(neck);
    for (const c of [...used(g)].filter((x) => x !== 'k')) {
      expect(pal[c], `${neck} 글자 ${c}`).toBeDefined();
    }
  });

  it('none 은 그리지 않는다', () => {
    expect(drawFineNeck(blank(), 'none', HEAD)).toBe(false);
  });
});
