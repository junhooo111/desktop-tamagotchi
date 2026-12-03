/**
 * 꾸미기의 새 종류 둘: 목 장식(neck)과 효과(effect).
 *
 * - 목 장식: 방울 목줄·스카프·나비넥타이·목걸이. 머리 아래쪽(턱 밑)에 걸리고, 머리가 몸에 가려지지 않게 머리보다 먼저 그린다.
 *   팔레트 글자: N = 주색, M = 보조색.
 * - 효과: 펫 둘레에 떠 있는 반짝이·하트·음표·눈송이, 몸 둘레를 감싸는 불꽃 오라. 완성된(뭉친) 그림 위에 마지막에 얹고,
 *   이미 그려진 칸은 건드리지 않는다. 팔레트 글자: U = 주색, V = 보조색.
 * 모두 2칸 단위(짝수 좌표)로 그린다(마지막에 16칸 굵기로 뭉치는 그림과 어긋나지 않게).
 */
import { part, rect, type Grid } from '../pixel.js';
import { fineDetail } from './detail.js';
import { drawFineNeck } from './accessory-fine.js';

export type Neck = 'none' | 'bell' | 'scarf' | 'bowtie' | 'pearl' | 'starpendant' | 'goldchain' | 'daisychain' | 'necktie' | 'medal' | 'rainbowscarf' | 'diamond' | 'candycane';

export const NECKS: readonly Neck[] = ['none', 'bell', 'scarf', 'bowtie', 'pearl', 'starpendant', 'goldchain', 'daisychain', 'necktie', 'medal', 'rainbowscarf', 'diamond', 'candycane'];

export const NECK_COLORS: Record<Neck, { N: string; M: string }> = {
  none: { N: '#ffffff', M: '#ffffff' },
  bell: { N: '#e5484d', M: '#ffd34a' },
  scarf: { N: '#4a9bff', M: '#ffffff' },
  bowtie: { N: '#e5484d', M: '#7a1f2a' },
  pearl: { N: '#ffffff', M: '#cfd6e6' },
  starpendant: { N: '#ffe14a', M: '#8a6b1c' },
  goldchain: { N: '#ffd34a', M: '#c98a1a' },
  daisychain: { N: '#ffffff', M: '#ffd34a' },
  necktie: { N: '#3a5fc8', M: '#1f3a8a' },
  medal: { N: '#e5484d', M: '#ffd34a' },
  rainbowscarf: { N: '#ff6b8b', M: '#4a9bff' },
  diamond: { N: '#9be8ff', M: '#4a9bff' },
  candycane: { N: '#d63a3f', M: '#fff6ee' },
};

export type Effect = 'none' | 'sparkles' | 'hearts' | 'notes' | 'snow' | 'flameaura' | 'bubbles' | 'petals' | 'electric' | 'starlight';

export const EFFECTS: readonly Effect[] = ['none', 'sparkles', 'hearts', 'notes', 'snow', 'flameaura', 'bubbles', 'petals', 'electric', 'starlight'];

export const EFFECT_COLORS: Record<Effect, { U: string; V: string }> = {
  none: { U: '#ffffff', V: '#ffffff' },
  sparkles: { U: '#ffe14a', V: '#ffffff' },
  hearts: { U: '#ff6b8b', V: '#ffb3c8' },
  notes: { U: '#7a5cff', V: '#b8a8ff' },
  snow: { U: '#bfe3f7', V: '#ffffff' },
  flameaura: { U: '#ff9b2e', V: '#ffd34a' },
  bubbles: { U: '#8fd8ff', V: '#ffffff' },
  petals: { U: '#ffb3c8', V: '#ff6b8b' },
  electric: { U: '#ffe14a', V: '#ffffff' },
  starlight: { U: '#8a7bff', V: '#efe9ff' },
};

export const isNeck = (v: unknown): v is Neck => typeof v === 'string' && (NECKS as readonly string[]).includes(v);
export const isEffect = (v: unknown): v is Effect => typeof v === 'string' && (EFFECTS as readonly string[]).includes(v);

const even = (n: number): number => Math.round(n / 2) * 2;

/** 문자 그림(한 글자 = 2x2 픽셀)을 (x, y)에 그린다. '.' 은 비운다. */
function cells(t: Grid, x: number, y: number, rows: readonly string[]): void {
  rows.forEach((row, ry) => {
    [...row].forEach((ch, rx) => {
      if (ch !== '.' && ch !== ' ') rect(t, x + rx * 2, y + ry * 2, 2, 2, ch);
    });
  });
}

const NECK_ROWS: Record<Exclude<Neck, 'none'>, readonly string[]> = {
  // 빨간 목줄에 금빛 방울
  bell: ['NNNNNN', '..MM..'],
  // 줄무늬 스카프와 늘어진 끝
  scarf: ['NNNNNN', 'MNMNMN', '..NM..'],
  // 나비넥타이
  bowtie: ['NN.NN', 'NNMNN', 'NN.NN'],
  // 진주 목걸이
  pearl: ['MMMMMM', '.NNNN.', '..NN..'],
  // 별 펜던트
  starpendant: ['MMMMMM', '..NN..', '.NNNN.', '..NN..'],
  // 굵은 황금 목걸이
  goldchain: ['NNNNNNN', 'MNMNMNM', '.MNNNM.', '..MNM..'],
  // 데이지 꽃목걸이: 하얀 꽃과 노란 꽃술이 번갈아
  daisychain: ['NMNMNM', '.NMNM.'],
  // 넥타이: 매듭과 늘어진 끝
  necktie: ['.MM.', '.NN.', '.NN.', '..N.'],
  // 메달: 빨간 끈이 V 자로 모이고 금메달이 달린다
  medal: ['N....N', '.N..N.', '..NN..', '.MMMM.', '.MMMM.'],
  // 무지개 스카프: 분홍과 파랑 줄무늬
  rainbowscarf: ['NNNNNNN', 'MMMMMMM', 'NNNMMMM', '..NM...'],
  // 다이아 목걸이: 큰 보석 펜던트
  diamond: ['MMMMMMM', '.MNNNM.', '..NNN..', '...N...'],
  // 크리스마스 목도리: 하얀 털 칼라에 빨간 망토 (크리스마스 한정)
  candycane: ['MMMMMMM', 'NNNNNNN', '..NN...'],
};

/** 목 장식. 머리 윗선이 아니라 턱 밑에 걸고, 머리를 그리기 전에 불러서 머리가 위를 덮게 한다. */
export function drawNeckAccessory(g: Grid, neck: Neck | undefined, head: { cx: number; cy: number; rx: number; ry: number }): void {
  if (!neck || neck === 'none') return;
  if (drawFineNeck(g, neck, head)) return;
  const rows = NECK_ROWS[neck];
  const width = (rows[0]?.length ?? 0) * 2;
  const x = even(head.cx - head.rx * 0.2) - Math.round(width / 2);
  const y = even(head.cy + head.ry * 0.72);
  part(g, (t) => cells(t, x, y, rows), { outline: 'k' });
  // 특별·전설 목걸이는 1칸 도트로 반짝이는 면을 더한다
  if (neck === 'starpendant' || neck === 'goldchain' || neck === 'rainbowscarf' || neck === 'diamond') fineDetail(g, x, y, rows, { hi: 'Q', sh: 'R' }, 'N', 'M');
}

// ---- 효과 ----

type Put = (x: number, y: number, rows: readonly string[]) => void;

/**
 * 완성된 프레임(32줄, 2x2 로 뭉친 그림)에 효과를 얹는다. 이미 그려진 칸은 그대로 두고 빈 칸만 채운다.
 * 반짝이·하트·음표·눈송이는 캔버스 가장자리 쪽 정해진 자리에, 불꽃 오라는 그림 모양을 따라 둘레에 그린다.
 * phase(0/1)는 두 단계 움직임이다. 화면이 시간에 따라 0·1 을 번갈아 그리면 반짝이는 깜빡이고,
 * 하트·음표는 한 칸 떠오르고, 눈송이는 한 칸 내려오고, 불꽃은 타오르는 칸이 서로 바뀐다.
 * phase 를 안 주면 0(움직이기 전 모습)이라 정지 그림(카드·이미지)은 그대로다.
 */
export function applyEffect(rows: readonly string[], effect: Effect | undefined, phase: 0 | 1 = 0): string[] {
  if (!effect || effect === 'none') return [...rows];
  const grid = rows.map((r) => [...r]);
  const free = (x: number, y: number): boolean => grid[y]?.[x] === '.';
  const put: Put = (x, y, art) => {
    art.forEach((line, ry) => {
      [...line].forEach((ch, rx) => {
        if (ch === '.') return;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const px = x + rx * 2 + dx;
            const py = y + ry * 2 + dy;
            if (free(px, py)) grid[py]![px] = ch;
          }
        }
      });
    });
  };

  // 두 단계 움직임: 떠오르는 것은 위로, 내려오는 것은 아래로 한 칸(2px)
  const rise = phase === 1 ? -2 : 0;
  const fall = phase === 1 ? 2 : 0;
  if (effect === 'sparkles') {
    // 0 단계는 원래 모습. 1 단계에서는 두 개가 점으로 줄어들어 깜빡이고, 작은 하나는 십자로 커진다
    const plus = ['.U.', 'UVU', '.U.'];
    const dot = ['...', '.U.', '...'];
    put(2, 2, phase === 0 ? plus : dot);
    put(24, 0, plus);
    put(26, 14, phase === 0 ? ['.U.', 'UUU', '.U.'] : dot);
    put(0, 12, phase === 1 ? ['.V.', 'VVV', '.V.'] : ['.V.']);
  } else if (effect === 'hearts') {
    const heart = ['U.U', 'UUU', '.U.'];
    put(2, 2 + rise, heart);
    put(24, 4 + rise, ['V.V', 'VVV', '.V.']);
    put(26, 18 + rise, heart);
  } else if (effect === 'notes') {
    put(2, 2 + rise, ['.UU', '.U.', 'UV.']);
    put(24, 2 + rise, ['.VV', '.V.', 'UU.']);
    put(26, 16 + rise, ['.UU', '.U.', 'UV.']);
  } else if (effect === 'snow') {
    const flake = ['U.U', '.V.', 'U.U'];
    const star = ['.U.', 'UVU', '.U.'];
    // 눈송이가 한 칸 내려오고, 모양도 ×와 +로 번갈아 반짝인다
    put(2, 2 + fall, phase === 0 ? flake : star);
    put(24, 0 + fall, phase === 0 ? flake : star);
    put(0, 14 + fall, phase === 0 ? star : flake);
    put(26, 14 + fall, phase === 0 ? flake : star);
  } else if (effect === 'bubbles') {
    // 비눗방울: 속이 빈 동그라미가 한 칸씩 떠오른다(위로 올라가며 크기가 번갈아 달라진다)
    const big = ['UUU', 'U.U', 'UUU'];
    const small = ['VV', 'VV'];
    put(2, 4 + rise, big);
    put(24, 2 + rise, ['VVV', 'V.V', 'VVV']);
    put(26, 16 + rise, phase === 0 ? big : small);
    put(0, 16 + rise, phase === 0 ? small : big);
  } else if (effect === 'petals') {
    // 꽃잎: 벚꽃잎이 한 칸씩 흩날리며 내려온다
    const petal = ['UU', 'UV', '.U'];
    put(2, 2 + fall, petal);
    put(24, 0 + fall, ['VU', 'UU', 'U.']);
    put(0, 14 + fall, ['U.', 'UU', 'VU']);
    put(26, 12 + fall, petal);
  } else if (effect === 'electric') {
    // 전기: 번개 모양 불꽃이 두 곳씩 번갈아 깜빡인다
    const bolt = ['.UU', '.U.', 'UU.'];
    const bolt2 = ['UU.', '.U.', '.UU'];
    if (phase === 0) {
      put(2, 2, bolt);
      put(26, 14, bolt2);
      put(0, 12, ['.V']);
    } else {
      put(24, 0, bolt2);
      put(0, 12, bolt);
      put(2, 2, ['V.']);
    }
  } else if (effect === 'flameaura' || effect === 'starlight') {
    // 그림 둘레 한 칸(2x2 블록 하나)을 주황·금빛으로 번갈아 두른다
    const filled = (bx: number, by: number): boolean => {
      const ch = rows[by * 2]?.[bx * 2];
      return ch !== undefined && ch !== '.';
    };
    for (let by = 0; by < 16; by++) {
      for (let bx = 0; bx < 16; bx++) {
        if (filled(bx, by)) continue;
        let near = false;
        for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && filled(bx + dx, by + dy)) near = true;
        if (!near) continue;
        const ch = (bx + by + phase) % 2 === 0 ? 'U' : 'V'; // 두 단계마다 주황·금빛 칸이 서로 바뀌어 타오른다
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) grid[by * 2 + dy]![bx * 2 + dx] = ch;
      }
    }
    // 전설 효과: 오라 바깥으로 1칸짜리 불똥(별빛 오라는 별가루)이 튄다(뭉치지 않은 점이라 오라보다 가늘고 또렷하다)
    for (let by = 0; by < 16; by++) {
      for (let bx = 0; bx < 16; bx++) {
        if (grid[by * 2]?.[bx * 2] !== '.' || (bx * 7 + by * 13 + phase * 5) % 6 !== 0) continue;
        let ring = false;
        for (let dy = -1; dy <= 1 && !ring; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && 'UV'.includes(grid[(by + dy) * 2]?.[(bx + dx) * 2] ?? '.')) ring = true;
        if (ring) grid[by * 2]![bx * 2] = 'V';
      }
    }
  }
  return grid.map((r) => r.join(''));
}
