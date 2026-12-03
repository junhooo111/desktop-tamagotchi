/**
 * 프로필 카드의 배경(장면) 정의.
 *
 * 배경은 그림(art)과 펫의 하루(steps)로 이뤄진다. 그림은 정적인 SVG 조각이고, 하루는 "걷기·앉기·졸기·숨기·고유 행동" 단계의 나열이다.
 * 카드 그리기(card.ts)가 단계에 시간을 매기고, 단계 이름(tag)으로 걸어 둔 효과(overlays: 창문 불·자동차·신호등 등)를 그 시간에 맞춰 켠다.
 * 새 배경을 늘릴 때는 여기에 장면 하나와 목록 항목만 더하면 된다(가격은 서버가 정한다. 값은 BACKGROUND_PRICE 와 0055 마이그레이션이 같아야 한다).
 *
 * 좌표: 가로 420 × 세로 120(아래 정보줄 위). 펫 그림은 32px 정사각이고, 점은 [그림 왼쪽 x, 땅에서 올라간 높이]다.
 */

import { PROP_COLORS, propFrames, type Prop } from './art/props.js';

export const W = 420;
export const H = 190;
export const CELL = 32;
export const GROUND = 100; // 발이 닿는 줄
export const STRIP_Y = 120; // 아래 정보줄이 시작하는 곳
export const MARGIN = 14;
export const START_X = MARGIN;

export const CARD_BACKGROUNDS = ['night', 'city', 'christmas', 'forest'] as const;
export type CardBackground = (typeof CARD_BACKGROUNDS)[number];
export const DEFAULT_BACKGROUND: CardBackground = 'night';
/** 산 배경 하나의 값(게임머니). 서버 0055 와 같아야 한다 */
export const BACKGROUND_PRICE = 500;
export const BACKGROUND_NAMES: Record<CardBackground, string> = { night: '밤 마을', city: '도시', christmas: '크리스마스', forest: '숲' };
export const BACKGROUND_NAMES_EN: Record<CardBackground, string> = { night: 'Night village', city: 'City', christmas: 'Christmas', forest: 'Forest' };

/** 꾸미기 창이 보여 주는 카드 배경 상태(서버가 알려 준 값) */
export interface BackgroundsView {
  ok: boolean;
  message: string;
  loggedIn: boolean;
  coins: number;
  price: number;
  owned: CardBackground[];
  selected: CardBackground;
}

export function isCardBackground(v: unknown): v is CardBackground {
  return typeof v === 'string' && (CARD_BACKGROUNDS as readonly string[]).includes(v);
}

export type Pt = readonly [number, number];

export type Step =
  | { k: 'walk'; pts: readonly Pt[]; tag?: string }
  | { k: 'sit' | 'sleep' | 'idle'; at: Pt; sec: number; flip?: boolean; tag?: string }
  /** 건물 안에 들어가 보이지 않는 동안 */
  | { k: 'hide'; at: Pt; sec: number; tag?: string }
  /** 이 동물만의 행동. i 번째 고유 행동을 한다(하나뿐이면 같은 것). dir 은 보는 방향(1 오른쪽, -1 왼쪽) */
  | { k: 'sig'; i: number; at: Pt; dir?: 1 | -1; tag?: string };

/** 단계 이름 from 이 시작될 때부터 to 가 끝날 때까지만 보이는 그림. slide 는 그 동안 [x0,y0]→[x1,y1] 로 움직인다 */
export interface Overlay {
  from: string;
  to: string;
  svg: string;
  slide?: readonly [number, number, number, number];
}

export interface Scene {
  id: CardBackground;
  /** 하늘색(정보줄 위쪽 바탕) */
  bg: string;
  /** 읽어 주는 설명(접근성) */
  label: string;
  art: string;
  /** 장면 안에서 늘 도는 움직임(눈·반딧불 등)의 CSS */
  css: string;
  steps: readonly Step[];
  overlays: readonly Overlay[];
}

export const rect = (x: number, y: number, w: number, h: number, fill: string, extra = ''): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}/>`;
const circle = (cx: number, cy: number, r: number, fill: string, extra = ''): string => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${extra}/>`;
const zText = (x: number, y: number, color: string): string =>
  `<g><text class="zz" x="${x}" y="${y}" font-size="11" font-weight="700" fill="${color}">Z</text><text class="zz zz2" x="${x + 8}" y="${y - 8}" font-size="9" font-weight="700" fill="${color}">z</text></g>`;

/** 도트 그림을 색마다 path 한 줄(가로 줄 단위 사각형들)로 바꾼다(SVG 크기를 줄인다). */
export function spriteRects(rows: readonly string[], palette: Readonly<Record<string, string>>): string {
  const byColor = new Map<string, string[]>();
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x] as string;
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      const color = ch === '.' ? undefined : palette[ch];
      if (color) {
        const list = byColor.get(color) ?? [];
        list.push(`M${x} ${y}h${end - x}v1h-${end - x}z`);
        byColor.set(color, list);
      }
      x = end;
    }
  });
  return [...byColor].map(([color, d]) => `<path fill="${color}" d="${d.join('')}"/>`).join('');
}

/** 이벤트 소품(트리·산타·루돌프…)을 장면에 놓는다: x 는 왼쪽, base 는 발 줄. 두 장을 번갈아 움직인다. */
function propArt(prop: Exclude<Prop, 'none'>, x: number, base: number, scale: number): string {
  const frames = propFrames(prop);
  const h = frames[0]?.length ?? 0;
  const pal = PROP_COLORS[prop];
  return `<g transform="translate(${x},${base - h * scale}) scale(${scale})"><g class="pa0">${spriteRects(frames[0] ?? [], pal)}</g><g class="pa1" opacity="0">${spriteRects(frames[1] ?? frames[0] ?? [], pal)}</g></g>`;
}

/** 문 앞에 서는 그림 x: 문 가운데에 펫 가운데가 오게 한다 */
const doorX = (doorCenter: number): number => doorCenter - CELL / 2;

// ---------------------------------------------------------------------------------------------------------------------
// 밤 마을(기본): 계단을 올라 쉬고 집에 들어가 잔다
// ---------------------------------------------------------------------------------------------------------------------
const N = { violet: '#a78bfa', accent: '#ffd166', ground: '#2a2e52', grass: '#3b4a7a', stone: '#3a3f6e', stoneTop: '#5a66b0', wall: '#4a4f86', roof: '#8b3a4a', roofTop: '#b0505f', door: '#2a1f3d', windowOff: '#2e3256', windowOn: '#ffd166', bg: '#232640' };

function nightScene(): Scene {
  const stars = [[40, 18], [88, 34], [150, 14], [212, 26], [268, 12], [310, 30], [366, 16], [400, 40]].map(([x, y]) => rect(x as number, y as number, 2, 2, N.violet)).join('');
  const moon = `<circle cx="${W - 44}" cy="26" r="9" fill="${N.accent}"/><circle cx="${W - 40}" cy="23" r="8" fill="${N.bg}"/>`;
  const ground = rect(0, GROUND + 1, W, STRIP_Y - GROUND - 1, N.ground);
  const grass = Array.from({ length: 22 }, (_, i) => rect(MARGIN + i * 19, GROUND + 6, 9, 3, N.grass)).join('');
  const blocks = [[130, 8], [146, 16], [162, 24], [178, 32], [242, 24], [258, 16], [274, 8]] as const;
  const stairs = blocks.map(([x, h]) => rect(x, GROUND - h + 1, x === 178 ? 64 : 16, h, N.stone) + rect(x, GROUND - h + 1, x === 178 ? 64 : 16, 2, N.stoneTop)).join('');
  const hx = 326;
  const hw = 72;
  const roofRows = Array.from({ length: 8 }, (_, i) => rect(hx - 6 + i * 5, GROUND - 40 - (i + 1) * 4 + 1, hw + 12 - i * 10, 4, i === 7 ? N.roofTop : N.roof)).join('');
  const house = [
    rect(hx + 46, GROUND - 66, 8, 20, N.wall),
    rect(hx, GROUND - 40 + 1, hw, 40, N.wall),
    roofRows,
    rect(339 + 8, GROUND - 26 + 1, 16, 26, N.door),
    rect(339 + 20, GROUND - 14, 2, 2, N.accent),
    rect(hx + 48, GROUND - 32, 14, 14, N.windowOff),
  ].join('');
  const lit = [rect(hx + 48, GROUND - 32, 14, 14, N.windowOn), rect(hx + 54, GROUND - 32, 2, 14, N.wall), rect(hx + 48, GROUND - 26, 14, 2, N.wall)].join('');
  return {
    id: 'night',
    bg: N.bg,
    label: 'walking around its house',
    art: [stars, moon, ground, grass, stairs, house].join(''),
    css: '',
    steps: [
      { k: 'sig', i: 0, at: [START_X, 0], dir: 1 },
      { k: 'walk', pts: [[START_X, 0], [106, 0], [170, 32], [194, 32]] },
      { k: 'sit', at: [194, 32], sec: 3 },
      { k: 'walk', pts: [[194, 32], [218, 32], [282, 0], [339, 0]] },
      { k: 'hide', at: [339, 0], sec: 4, tag: 'house' },
      { k: 'walk', pts: [[339, 0], [282, 0], [218, 32], [194, 32], [170, 32], [106, 0], [START_X, 0]] },
      { k: 'sig', i: 1, at: [START_X, 0], dir: 1 },
      { k: 'sleep', at: [START_X, 0], sec: 3, flip: true },
    ],
    overlays: [
      { from: 'house', to: 'house', svg: lit },
      { from: 'house', to: 'house', svg: zText(hx + 52, GROUND - 36, N.violet) },
    ],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// 도시: 신호등에서 기다리고, 벤치에서 쉬고, 가게에 들어갔다가 가로등 아래서 잔다
// ---------------------------------------------------------------------------------------------------------------------
const C = { bg: '#1c2340', far: '#262c52', win: '#323a66', winOn: '#ffd166', side: '#3a4170', road: '#22264a', stripe: '#8d93c4', pole: '#555b8c', wood: '#7a5a3a', shop: '#3b4272', door: '#2a1f3d' };

function cityScene(): Scene {
  const stars = [[24, 10], [120, 8], [200, 14], [300, 9], [380, 12]].map(([x, y]) => rect(x as number, y as number, 2, 2, '#8d93c4')).join('');
  const towers: readonly [number, number, number][] = [[0, 30, 48], [30, 26, 64], [56, 34, 40], [92, 28, 72], [120, 36, 52], [156, 30, 66], [186, 32, 44], [218, 28, 78], [246, 36, 56], [282, 30, 70], [312, 28, 46]];
  const skyline = towers
    .map(([x, w, h], i) => {
      const body = rect(x, GROUND - h, w, h, C.far);
      const wins: string[] = [];
      for (let r = 0; r < Math.floor((h - 10) / 10); r++) {
        for (let c = 0; c < Math.floor((w - 4) / 8); c++) {
          const on = (i * 5 + r * 3 + c * 7) % 4 < 2;
          const blink = on && (i + r + c) % 5 === 0 ? ` class="tw${(i + c) % 2 === 0 ? 1 : 2}"` : '';
          wins.push(rect(x + 4 + c * 8, GROUND - h + 6 + r * 10, 4, 5, on ? C.winOn : C.win, blink));
        }
      }
      return body + wins.join('');
    })
    .join('');
  const sidewalk = rect(0, GROUND + 1, W, 7, C.side) + rect(0, GROUND + 1, W, 1, '#5a6196');
  const road = rect(0, GROUND + 8, W, STRIP_Y - GROUND - 8, C.road) + Array.from({ length: 14 }, (_, i) => rect(6 + i * 30, GROUND + 14, 14, 2, '#6a70a0')).join('');
  const cross = Array.from({ length: 7 }, (_, i) => rect(124 + i * 11, GROUND + 8, 6, STRIP_Y - GROUND - 8, C.stripe)).join('');
  const lamp = [rect(44, 58, 3, 42, '#8088b8'), rect(36, 54, 19, 4, '#8088b8'), rect(38, 58, 15, 3, '#ffe9a8'), rect(40, 61, 11, 8, '#ffd166', ' class="glow"'), rect(36, 69, 19, 10, '#ffd166', ' class="glow"'), rect(32, 79, 27, 21, '#ffd166', ' class="glow"')].join('');
  const light = [rect(160, 56, 3, 44, C.pole), rect(155, 30, 13, 28, '#14172e'), circle(161, 37, 3, '#5a2430'), circle(161, 44, 3, '#5a4e24'), circle(161, 51, 3, '#245a3a')].join('');
  const bench = [rect(212, 84, 36, 3, C.wood), rect(212, 92, 36, 4, C.wood), rect(215, 96, 3, 5, '#5a4128'), rect(243, 96, 3, 5, '#5a4128')].join('');
  const awning = Array.from({ length: 6 }, (_, i) => rect(326 + i * 13, 44, 13, 10, i % 2 === 0 ? '#d94f5c' : '#e8eaff')).join('');
  const shop = [
    rect(326, 54, 78, 46, C.shop),
    awning,
    rect(341, 74, 16, 26, C.door),
    rect(352, 87, 2, 2, '#ffd166'),
    rect(366, 62, 28, 20, C.win),
    rect(336, 58, 26, 9, '#14172e'),
  ].join('');
  const shopLit = [rect(366, 62, 28, 20, '#ffd166'), rect(379, 62, 2, 20, C.shop), rect(366, 71, 28, 2, C.shop), rect(336, 58, 26, 9, '#ffb14d'), rect(341, 74, 16, 26, '#ffe9a8')].join('');
  const car = [rect(0, 107, 28, 8, '#d05a5a'), rect(6, 102, 15, 6, '#d05a5a'), rect(8, 103, 11, 4, '#9ad0ff'), rect(3, 113, 6, 4, '#14172e'), rect(19, 113, 6, 4, '#14172e'), rect(25, 109, 3, 2, '#ffe9a8')].join('');
  return {
    id: 'city',
    bg: C.bg,
    label: 'walking around the city',
    art: [stars, skyline, sidewalk, road, cross, lamp, light, bench, shop].join(''),
    css: '.glow{opacity:.07;animation:glow 3s ease-in-out infinite}@keyframes glow{0%,100%{opacity:.07}50%{opacity:.11}}',
    steps: [
      { k: 'sig', i: 0, at: [START_X, 0], dir: 1 },
      { k: 'walk', pts: [[START_X, 0], [118, 0]] },
      { k: 'idle', at: [118, 0], sec: 4, tag: 'wait' },
      { k: 'walk', pts: [[118, 0], [206, 0], [214, 8]], tag: 'cross' },
      { k: 'sit', at: [214, 8], sec: 3, tag: 'bench' },
      { k: 'walk', pts: [[214, 8], [226, 0], [258, 0]] },
      { k: 'sig', i: 1, at: [258, 0], dir: 1 },
      { k: 'walk', pts: [[258, 0], [doorX(349), 0]] },
      { k: 'hide', at: [doorX(349), 0], sec: 4, tag: 'shop' },
      { k: 'walk', pts: [[doorX(349), 0], [START_X, 0]] },
      { k: 'sleep', at: [START_X, 0], sec: 3, flip: true, tag: 'lamp' },
    ],
    overlays: [
      { from: 'wait', to: 'wait', svg: circle(161, 37, 3, '#ff4d5e') },
      { from: 'cross', to: 'bench', svg: circle(161, 51, 3, '#4dff8a') },
      { from: 'wait', to: 'wait', svg: car, slide: [-40, 0, 440, 0] },
      { from: 'shop', to: 'shop', svg: shopLit },
      { from: 'shop', to: 'shop', svg: zText(374, 58, '#ffd166') },
      { from: 'lamp', to: 'lamp', svg: zText(START_X + 24, 76, '#a78bfa') },
    ],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// 크리스마스: 눈 내리는 마을. 눈사람 곁에 앉고 트리 아래서 쉬고 이글루에 들어간다
// ---------------------------------------------------------------------------------------------------------------------
const X = { bg: '#141c3b', snow: '#c9d6f5', snowTop: '#f4f8ff', seam: '#b8c8ee', ice: '#e9f1ff', hill: '#26325e', hillLight: '#32407a', far: '#1c2548', pine: '#17402f' };

function christmasScene(): Scene {
  const stars = [[30, 10], [76, 26], [120, 8], [168, 20], [236, 10], [286, 24], [346, 8], [398, 20], [14, 40], [208, 40]].map(([x, y], i) => rect(x as number, y as number, 2, 2, '#e8eaff', ` class="tw${i % 2 === 0 ? 1 : 2}"`)).join('');
  const moon = circle(W - 40, 24, 10, '#fff6c0') + circle(W - 35, 21, 9, X.bg);
  // 먼 눈 언덕과 작은 전나무, 멀리 불 켜진 집
  const hills = rect(0, 78, 120, 23, X.hill) + rect(0, 72, 70, 8, X.hill) + rect(110, 84, 140, 17, X.hillLight) + rect(260, 76, 160, 25, X.hill) + rect(330, 70, 90, 8, X.hill);
  const pines = [8, 42, 300, 396]
    .map((x) => rect(x + 3, 70, 3, 30, '#10281f') + rect(x, 80, 9, 8, X.pine) + rect(x - 2, 88, 13, 8, X.pine) + rect(x + 1, 72, 5, 8, X.pine) + rect(x, 78, 9, 1, '#e9f1ff'))
    .join('');
  const farHouse = (x: number, y: number, w: number, i: number): string =>
    rect(x, y, w, 12, X.far) + rect(x - 2, y - 3, w + 4, 3, '#e9f1ff') + rect(x, y - 6, w, 3, '#e9f1ff') + rect(x + 4, y + 3, 4, 4, '#ffd166', ` class="tw${i % 2 === 0 ? 1 : 2}"`) + rect(x + w - 8, y + 3, 4, 4, '#ffd166');
  const farHouses = [farHouse(62, 88, 18, 0), farHouse(246, 88, 18, 1), farHouse(150, 90, 16, 1)].join('');
  const ground = rect(0, GROUND + 1, W, STRIP_Y - GROUND - 1, X.snow) + rect(0, GROUND + 1, W, 3, X.snowTop) + [30, 120, 210, 300, 380].map((x) => rect(x, GROUND + 9, 22, 2, X.snowTop)).join('') + [70, 170, 260, 340].map((x) => rect(x, GROUND + 14, 2, 2, '#ffffff', ' class="tw1"')).join('');
  const base = GROUND + 1;

  // 이번에 만든 이벤트 소품을 그대로 놓는다(눈사람·트리·루돌프·산타·선물)
  const snowman = propArt('xmassnowman', 84, base, 2);
  const tree = propArt('xmastree', 168, base, 3);
  const gifts = propArt('giftbox', 150, base, 1) + propArt('giftbox', 138, base, 1);
  const rudolf = propArt('rudolf', 262, base, 2);
  const santa = propArt('santaclaus', 298, base, 2);
  // 산타 썰매(땅에 세워 둔 것): 루돌프 뒤 선물 자루
  const sack = rect(326, base - 14, 12, 14, '#8a5a2b') + rect(328, base - 17, 8, 4, '#6b4226') + rect(329, base - 11, 6, 2, '#ffd34a');
  // 이글루: 줄마다 좁아지는 얼음 덩어리 + 문 위 화환
  const cx = 374;
  const dome = Array.from({ length: 6 }, (_, k) => {
    const hw = Math.round(Math.sqrt(36 * 36 - (6 * k + 3) ** 2));
    return rect(cx - hw, GROUND - 6 * (k + 1) + 1, hw * 2, 5, X.ice) + rect(cx - hw, GROUND - 6 * (k + 1) + 6, hw * 2, 1, X.seam);
  }).join('');
  const wreath = circle(cx, 76, 5, 'none', ' stroke="#2f9e4f" stroke-width="3"') + rect(cx - 1, 80, 3, 3, '#e5484d') + rect(cx - 6, 74, 2, 2, '#e5484d') + rect(cx + 4, 74, 2, 2, '#ffd34a', ' class="tw2"');
  const igloo = [dome, rect(cx - 8, 82, 16, 19, '#2a1f3d'), rect(cx - 10, 80, 20, 3, X.ice), wreath].join('');
  const iglooLit = rect(cx - 8, 82, 16, 19, '#ffb14d');
  // 지붕 위를 도는 줄조명(여러 색이 번갈아 깜빡인다)
  const garland = [[338, 90], [346, 80], [356, 72], [368, 67], [380, 67], [392, 72], [402, 80], [408, 90]].map(([x, y], i) => rect(x as number, y as number, 3, 3, ['#ff4d5e', '#ffd166', '#6fb7ff', '#6bd36b'][i % 4] as string, ` class="tw${i % 2 === 0 ? 1 : 2}"`)).join('');
  const flakes = Array.from({ length: 22 }, (_, i) => {
    const x = 6 + ((i * 53) % 408);
    const dur = 5 + (i % 4);
    const size = i % 5 === 0 ? 3 : 2;
    return `<rect class="sf" x="${x}" y="0" width="${size}" height="${size}" fill="#ffffff" style="animation-duration:${dur}s;animation-delay:-${(i * 1.7).toFixed(1)}s"/>`;
  }).join('');
  // 하늘을 가로지르는 산타 썰매: 루돌프 둘 + 썰매
  const flyingSleigh = [
    rect(0, 10, 7, 3, '#a0643a'), rect(-2, 6, 2, 5, '#6b4226'), rect(1, 13, 1, 2, '#6b4226'), rect(5, 13, 1, 2, '#6b4226'), rect(7, 9, 1, 1, '#ff3b3b'),
    rect(12, 10, 7, 3, '#a0643a'), rect(10, 6, 2, 5, '#6b4226'), rect(13, 13, 1, 2, '#6b4226'), rect(17, 13, 1, 2, '#6b4226'), rect(19, 9, 1, 1, '#ff3b3b'),
    rect(19, 11, 8, 1, '#ffd166'),
    rect(27, 8, 14, 6, '#d94f5c'), rect(27, 14, 15, 1, '#ffd166'), rect(40, 5, 2, 5, '#d94f5c'), rect(31, 3, 5, 5, '#e5484d'), rect(31, 5, 5, 1, '#ffffff'), rect(33, 6, 2, 2, '#ffd2a8'),
    rect(-14, 11, 10, 1, '#ffd166', ' opacity="0.5"'), rect(-24, 12, 8, 1, '#ffd166', ' opacity="0.3"'),
  ].join('');
  const hoho = rect(292, 38, 48, 14, '#ffffff') + rect(300, 52, 4, 3, '#ffffff') + `<text x="297" y="49" font-size="9" font-weight="700" fill="#d94f5c">HO HO</text>`;
  return {
    id: 'christmas',
    bg: X.bg,
    label: 'walking around a snowy christmas village',
    art: [stars, moon, hills, pines, farHouses, ground, gifts, snowman, tree, rudolf, santa, sack, igloo, garland, flakes].join(''),
    css: '.sf{animation:snowfall 6s linear infinite}@keyframes snowfall{0%{opacity:0;transform:translate(0,-4px)}10%{opacity:1}100%{opacity:.8;transform:translate(8px,102px)}}.pa0{animation:on2 0.8s step-end infinite}.pa1{animation:on2 0.8s step-end infinite;animation-delay:0.4s}',
    steps: [
      { k: 'sig', i: 0, at: [START_X, 0], dir: 1 },
      { k: 'walk', pts: [[START_X, 0], [46, 0]] },
      { k: 'sit', at: [46, 0], sec: 3, tag: 'snowman' },
      { k: 'walk', pts: [[46, 0], [118, 0]] },
      { k: 'sit', at: [118, 0], sec: 3, tag: 'tree' },
      { k: 'sig', i: 1, at: [118, 0], dir: 1 },
      { k: 'walk', pts: [[118, 0], [222, 0]] },
      { k: 'idle', at: [222, 0], sec: 3, tag: 'santa' },
      { k: 'walk', pts: [[222, 0], [doorX(cx), 0]] },
      { k: 'hide', at: [doorX(cx), 0], sec: 4, tag: 'igloo' },
      { k: 'walk', pts: [[doorX(cx), 0], [START_X, 0]] },
      { k: 'sleep', at: [START_X, 0], sec: 3, flip: true },
    ],
    overlays: [
      { from: 'snowman', to: 'tree', svg: flyingSleigh, slide: [-60, 18, 450, 18] },
      { from: 'santa', to: 'santa', svg: hoho },
      { from: 'igloo', to: 'igloo', svg: iglooLit },
      { from: 'igloo', to: 'igloo', svg: zText(cx + 12, 66, '#a78bfa') },
    ],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// 숲: 통나무를 넘고 연못가에서 쉬고 나무 구멍에 들어갔다가 큰 나무 아래서 잔다
// ---------------------------------------------------------------------------------------------------------------------
const F = { bg: '#10241f', far: '#173828', crown: '#1d4a32', crownLight: '#27613f', trunk: '#4a3524', ground: '#1f3a2a', grass: '#2d5a3c', log: '#6b4a2e', logEnd: '#8a6440', water: '#2c5f8f' };

function forestScene(): Scene {
  const stars = [[60, 10], [140, 18], [220, 8], [290, 20], [370, 10]].map(([x, y]) => rect(x as number, y as number, 2, 2, '#9fd8b4')).join('');
  const moon = circle(W - 70, 22, 9, '#f4f0c0') + circle(W - 66, 19, 8, F.bg);
  const far = [[70, 40], [120, 52], [170, 36], [230, 48], [280, 40], [320, 56]]
    .map(([x, h]) => [rect((x as number) - 3, GROUND - (h as number), 6, h as number, F.far), rect((x as number) - 12, GROUND - (h as number) + 10, 24, 14, F.far), rect((x as number) - 8, GROUND - (h as number) + 2, 16, 10, F.far)].join(''))
    .join('');
  const bigTree = [rect(18, 56, 12, 44, F.trunk), circle(24, 44, 26, F.crown), circle(14, 54, 16, F.crownLight), circle(36, 52, 16, F.crown)].join('');
  const ground = rect(0, GROUND + 1, W, STRIP_Y - GROUND - 1, F.ground) + Array.from({ length: 24 }, (_, i) => rect(6 + i * 17, GROUND + 5 + (i % 3) * 4, 8, 3, F.grass)).join('');
  const pond = [rect(188, GROUND + 3, 64, 14, F.water), rect(194, GROUND + 6, 14, 1, '#7fb4ff'), rect(226, GROUND + 11, 16, 1, '#7fb4ff')].join('');
  const pondRipple = [rect(198, GROUND + 7, 22, 1, '#d6ecff'), rect(214, GROUND + 12, 26, 1, '#d6ecff'), rect(204, GROUND + 5, 8, 1, '#d6ecff')].join('');
  const log = [rect(70, 90, 60, 10, F.log), rect(70, 90, 5, 10, F.logEnd), rect(125, 90, 5, 10, F.logEnd), rect(84, 94, 20, 1, '#523720'), rect(100, 97, 16, 1, '#523720')].join('');
  const tree2 = [rect(346, 40, 56, 60, F.trunk), circle(374, 34, 34, F.crown), circle(354, 42, 20, F.crownLight), circle(394, 40, 20, F.crown), rect(358, 70, 16, 31, '#14100a'), rect(360, 66, 12, 5, '#14100a')].join('');
  const hollowLit = [rect(358, 70, 16, 31, '#ffd166'), rect(360, 66, 12, 5, '#ffd166'), rect(364, 86, 4, 6, '#ff9a3c')].join('');
  const mush = [rect(150, 96, 3, 5, '#e8eaff'), rect(147, 93, 9, 4, '#d94f5c'), rect(149, 94, 2, 1, '#ffffff'), rect(286, 97, 3, 4, '#e8eaff'), rect(283, 94, 9, 4, '#d94f5c')].join('');
  const flies = Array.from({ length: 9 }, (_, i) => {
    const x = 30 + ((i * 47) % 360);
    const y = 30 + ((i * 29) % 56);
    return `<rect class="ff" x="${x}" y="${y}" width="2" height="2" fill="#e8f58a" style="animation-duration:${3 + (i % 3)}s;animation-delay:-${(i * 0.9).toFixed(1)}s"/>`;
  }).join('');
  const leaf = [rect(96, 44, 3, 2, '#6bd36b'), rect(97, 43, 1, 1, '#3fa05a')].join('');
  return {
    id: 'forest',
    bg: F.bg,
    label: 'walking around a quiet forest',
    art: [stars, moon, far, bigTree, ground, pond, log, mush, tree2, flies].join(''),
    css: '.ff{animation:ff 4s ease-in-out infinite}@keyframes ff{0%,100%{opacity:.15;transform:translate(0,0)}50%{opacity:1;transform:translate(8px,-6px)}}',
    steps: [
      { k: 'sig', i: 0, at: [START_X, 0], dir: 1 },
      { k: 'walk', pts: [[START_X, 0], [58, 0], [70, 10], [96, 10]] },
      { k: 'sit', at: [96, 10], sec: 3, tag: 'log' },
      { k: 'walk', pts: [[96, 10], [108, 10], [122, 0], [158, 0]] },
      { k: 'idle', at: [158, 0], sec: 3, tag: 'pond' },
      { k: 'walk', pts: [[158, 0], [262, 0]] },
      { k: 'sig', i: 1, at: [262, 0], dir: 1 },
      { k: 'walk', pts: [[262, 0], [doorX(366), 0]] },
      { k: 'hide', at: [doorX(366), 0], sec: 4, tag: 'hollow' },
      { k: 'walk', pts: [[doorX(366), 0], [START_X, 0]] },
      { k: 'sleep', at: [START_X, 0], sec: 3, flip: true },
    ],
    overlays: [
      { from: 'log', to: 'log', svg: leaf, slide: [0, 0, 16, 44] },
      { from: 'pond', to: 'pond', svg: pondRipple },
      { from: 'hollow', to: 'hollow', svg: hollowLit },
      { from: 'hollow', to: 'hollow', svg: zText(386, 56, '#e8f58a') },
    ],
  };
}

const BUILDERS: Record<CardBackground, () => Scene> = { night: nightScene, city: cityScene, christmas: christmasScene, forest: forestScene };

export function sceneOf(id: CardBackground): Scene {
  return BUILDERS[id]();
}
