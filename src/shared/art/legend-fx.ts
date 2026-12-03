/**
 * 전설 등급 꾸미기의 고유 애니메이션.
 *
 * 전설 꾸미기(날개·불꽃 왕관·햇살 왕관·황금/다이아 목걸이·황금빛 색)는 입고 있으면 자기만의 움직임이 따라온다.
 * 효과(눈송이 등)처럼 두 단계(phase 0/1)를 번갈아 그리며, 완성된(2x2 로 뭉친) 프레임 위에 얹는다.
 * 이미 그려진 칸은 건드리지 않고(황금빛 색만 몸 색을 반짝이는 색으로 바꾼다) 빈 칸만 채운다.
 *
 * - 날개: 파닥인다(위쪽 깃이 한 칸 올라갔다 내려온다)
 * - 불꽃 왕관: 불똥이 한 칸씩 솟아오른다
 * - 햇살 왕관: 양옆으로 빛줄기 반짝임이 번갈아 튄다
 * - 황금 목걸이·다이아 목걸이: 장식에서 십자 반짝임이 번갈아 터진다
 * - 황금빛 색: 몸을 가로지르는 빛 줄이 번갈아 지나간다
 */
import type { Accessory } from './accessory.js';
import type { Neck } from './extras.js';
import type { Variant } from './style.js';

export interface LegendStyle {
  variant: Variant;
  accessory: Accessory;
  neck?: Neck | undefined;
}

/** 전설 꾸미기를 입고 있으면 true(그림이 두 단계로 달라진다) */
export function hasLegendFx(style: LegendStyle): boolean {
  return style.accessory === 'wings' || style.accessory === 'flamecrown' || style.accessory === 'sunburst' || style.neck === 'goldchain' || style.neck === 'diamond' || style.variant === 'gold';
}

/** 몸 색(반짝이는 줄이 지나갈 수 있는 칸) */
const BODY = 'fFhbB';

export function applyLegendFx(rows: readonly string[], style: LegendStyle, phase: 0 | 1): string[] {
  if (!hasLegendFx(style)) return [...rows];
  const grid = rows.map((r) => [...r]);
  const ch = (bx: number, by: number): string => rows[by * 2]?.[bx * 2] ?? '.';
  const free = (bx: number, by: number): boolean => bx >= 0 && bx < 16 && by >= 0 && by < 16 && ch(bx, by) === '.' && grid[by * 2]![bx * 2] === '.';
  const set = (bx: number, by: number, c: string): void => {
    if (!free(bx, by)) return;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) grid[by * 2 + dy]![bx * 2 + dx] = c;
  };
  const blocks = (chars: string): { bx: number; by: number }[] => {
    const out: { bx: number; by: number }[] = [];
    for (let by = 0; by < 16; by++) for (let bx = 0; bx < 16; bx++) if (chars.includes(ch(bx, by)) && ch(bx, by) !== '.') out.push({ bx, by });
    return out;
  };
  const DIGITS = '123456789';

  /** 이미 그려진 칸의 글자를 바꾼다(2x2 한 블록) */
  const recolor = (bx: number, by: number, c: string): void => {
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) grid[by * 2 + dy]![bx * 2 + dx] = c;
  };
  /** 빈 칸이거나 윤곽선(k)이면 덮어쓴다(날개가 윤곽을 밀어내고 커진다) */
  const grow = (bx: number, by: number, c: string): void => {
    if (bx < 0 || bx >= 16 || by < 0 || by >= 16) return;
    const cur = grid[by * 2]![bx * 2]!;
    if (cur === '.' || cur === 'k') recolor(bx, by, c);
  };

  if (style.accessory === 'wings') {
    // 파닥임: 1 단계에서 날개의 위쪽 절반이 한 칸 위로 늘어난다(날개를 활짝 들어 올린 모습)
    const w = blocks(DIGITS);
    if (w.length > 0) {
      const ys = w.map((b) => b.by);
      const mid = (Math.min(...ys) + Math.max(...ys)) / 2;
      if (phase === 1) for (const b of w) if (b.by <= mid && !'123456789'.includes(ch(b.bx, b.by - 1))) grow(b.bx, b.by - 1, ch(b.bx, b.by));
    }
  }
  if (style.accessory === 'flamecrown') {
    // 일렁임: 1 단계에서 불꽃의 주황·금빛이 서로 바뀌고, 위로 여유가 있으면 불똥이 튄다
    const a = blocks(DIGITS);
    const top = new Map<number, number>();
    for (const b of a) {
      top.set(b.bx, Math.min(top.get(b.bx) ?? 99, b.by));
      if (phase === 1 && (ch(b.bx, b.by) === '1' || ch(b.bx, b.by) === '4')) recolor(b.bx, b.by, ch(b.bx, b.by) === '1' ? '4' : '1');
    }
    for (const [bx, by] of top) if ((bx + phase) % 2 === 0) set(bx, by - 1 - phase, '7');
  }
  if (style.accessory === 'sunburst') {
    // 반짝임: 광선 색이 번갈아 바뀌고 양옆으로 빛이 튄다
    const a = blocks(DIGITS);
    if (a.length > 0) {
      for (const b of a) if ((b.bx + phase) % 2 === 0 && (ch(b.bx, b.by) === '1' || ch(b.bx, b.by) === '4')) recolor(b.bx, b.by, ch(b.bx, b.by) === '1' ? '7' : '2');
      const minX = Math.min(...a.map((b) => b.bx));
      const maxX = Math.max(...a.map((b) => b.bx));
      const minY = Math.min(...a.map((b) => b.by));
      if (phase === 0) {
        set(minX - 1, minY, '7');
        set(maxX + 1, minY + 1, '7');
      } else {
        set(minX - 1, minY + 1, '7');
        set(maxX + 1, minY, '7');
      }
    }
  }
  if (style.neck === 'goldchain' || style.neck === 'diamond') {
    // 장식이 번쩍인다: 아래쪽 장식 칸의 밝은색·진한색이 1 단계에서 서로 바뀐다
    const swap: Record<string, string> = style.neck === 'goldchain' ? { u: 'v', v: 'u', x: 'u' } : { c: 'd', d: 'c', j: 'c' };
    const n = blocks(Object.keys(swap).join(''));
    if (n.length > 0 && phase === 1) {
      const lowest = Math.max(...n.map((b) => b.by));
      for (const b of n) if (b.by >= lowest - 2) recolor(b.bx, b.by, swap[ch(b.bx, b.by)]!);
    }
  }
  if (style.variant === 'gold') {
    // 빛 줄: 몸 위를 비스듬히 가로지르는 줄이 한 번씩 위치를 옮긴다
    for (let by = 0; by < 16; by++) {
      for (let bx = 0; bx < 16; bx++) {
        if (!BODY.includes(ch(bx, by)) || ch(bx, by) === '.') continue;
        if ((bx + by + phase * 4) % 8 === 0) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) grid[by * 2 + dy]![bx * 2 + dx] = 'W';
      }
    }
  }
  return grid.map((r) => r.join(''));
}

/** 반짝이는 줄 색(황금빛 색일 때만 팔레트에 더한다) */
export const GOLD_SHEEN = '#fff6c0';
