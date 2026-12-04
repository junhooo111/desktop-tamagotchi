/**
 * 손으로 찍은 16x16 도트 한 장에서 36프레임을 만든다.
 *
 * 기존 동물은 파라미터로 그리는 뼈대(quadruped/bird)에서 나오지만, 게·소라게처럼 뼈대에 안 맞는 몸은
 * 실루엣이 뭉개져서 구분이 안 됐다. 그래서 "서 있는 모습" 한 장을 손으로 찍고, 나머지 동작은 이 파일이
 * 몸통을 내리고(숨쉬기·웅크리기) 올리고(점프) 발 줄을 옆으로 밀어(걷기) 만든다.
 * 16x16 한 칸을 2x2 로 키워 32x32 로 만들기 때문에 chunky() 를 거쳐도 모양이 그대로다.
 *
 * 그림 규칙: 오른쪽을 본다. 맨 아래 `feet` 줄은 발(걸을 때 따로 움직인다). 그림 바닥이 땅이다.
 */
import { blank, type Grid } from '../pixel.js';
import { drawBackWings, drawHeadAccessory, wingKind, type Accessory } from './accessory.js';
import { drawNeckAccessory, type Neck } from './extras.js';
import { FRAME_NAMES, type FrameName, type Frames } from './frames.js';

const N = 16;
/** 16칸 격자에서 발이 닿는 줄(0부터). 위에 4줄 여유를 둬 점프로 올려도 안 잘린다. */
const GROUND = 15;
/** 머리 위에 장식이 들어갈 최소 칸 수(32칸 격자) */
const MIN_HAT_ROOM = 8;
/** 목 장식 기준 머리 중심의 가장 낮은 자리(32칸 격자). 이보다 아래면 장식이 격자 밖으로 잘린다 */
const MAX_NECK_CY = 20;

type Cells = string[][];

function parse(art: readonly string[]): Cells {
  const rows = art.map((r) => r.padEnd(N, '.').slice(0, N).split(''));
  while (rows.length > 0 && rows[rows.length - 1]!.every((c) => c === '.')) rows.pop();
  const out: Cells = [];
  for (let i = 0; i < N; i++) out.push(Array<string>(N).fill('.'));
  const top = GROUND + 1 - rows.length;
  rows.forEach((r, i) => {
    const y = top + i;
    if (y >= 0) out[y] = r;
  });
  return out;
}

/** 몸통을 아래(+)·위(-)로 옮긴다. 칸 밖으로 나간 줄은 버린다. */
function shift(cells: Cells, dx: number, dy: number): Cells {
  const out: Cells = [];
  for (let y = 0; y < N; y++) {
    const row = Array<string>(N).fill('.');
    const src = cells[y - dy];
    if (src) for (let x = 0; x < N; x++) if (x - dx >= 0 && x - dx < N) row[x] = src[x - dx]!;
    out.push(row);
  }
  return out;
}

/** 눈 감기: 눈동자와 그 옆 하이라이트를 눈 색 가로 줄로 바꾼다(눈 뜬 그림은 'we' 한 쌍이다). */
function closeEyes(cells: Cells): Cells {
  return cells.map((row) =>
    row.map((c, x) => {
      if (c === 'w' && (row[x - 1] === 'e' || row[x + 1] === 'e')) return 'e';
      return c;
    }),
  );
}

/** 날개 글자 칸만 위(-)·아래(+)로 옮긴다. 몸 칸이 있는 자리는 몸이 이긴다. */
function flapWing(cells: Cells, wing: string, dy: number): Cells {
  const out = cells.map((r) => r.map((c) => (c === wing ? '.' : c)));
  cells.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c !== wing) return;
      const ny = y + dy;
      if (ny >= 0 && ny < N && out[ny]![x] === '.') out[ny]![x] = c;
      else if (out[y]![x] === '.') out[y]![x] = c;
    }),
  );
  return out;
}

interface Pose {
  /** 몸통(발 줄 위)을 내리는 칸 수 */
  sink?: number;
  /** 발 줄을 옆으로 미는 칸 수 */
  step?: number;
  /** 그림 전체를 올리는 칸 수(점프) */
  up?: number;
  closed?: boolean;
  /** 날개 칸을 올리는 칸 수(날갯짓). 날개 글자는 handFrames 의 wing 인자 */
  flap?: number;
}

function compose(cells: Cells, feet: number, pose: Pose, wing?: string, swim = false): Cells {
  if (wing !== undefined && pose.flap !== undefined) cells = flapWing(cells, wing, pose.flap);
  const split = GROUND + 1 - feet;
  const upper: Cells = cells.map((r, y) => (y < split ? r.slice() : Array<string>(N).fill('.')));
  const lower: Cells = cells.map((r, y) => (y >= split ? r.slice() : Array<string>(N).fill('.')));
  const body = shift(upper, 0, pose.sink ?? 0);
  const legs = shift(lower, swim ? 0 : (pose.step ?? 0), 0);
  // 발 위에 몸통이 덮이게 겹친다
  const merged: Cells = legs.map((r, y) => r.map((c, x) => (body[y]![x] !== '.' ? body[y]![x]! : c)));
  const lifted = shift(merged, swim ? (pose.step ?? 0) : 0, -(pose.up ?? 0));
  return pose.closed ? closeEyes(lifted) : lifted;
}

function toRows(cells: Cells): string[] {
  const out: string[] = [];
  for (const row of cells) {
    const wide = row.map((c) => c + c).join('');
    out.push(wide, wide);
  }
  return out;
}

const POSES: Record<FrameName, Pose> = {
  idleA: {},
  idleB: { sink: 1 },
  sitA: { sink: 1 },
  sitB: {},
  walk1: { step: 1 },
  walk2: { step: 1, up: 1 },
  walk3: { step: -1 },
  walk4: { step: -1, up: 1 },
  run1: { step: 1, up: 2 },
  run2: { sink: 1 },
  run3: { step: -1, up: 2 },
  run4: { sink: 2 },
  dozeA: { sink: 1, closed: true },
  dozeB: { sink: 2, closed: true },
  sleepA: { sink: 2, closed: true },
  sleepB: { sink: 1, closed: true },
  jumpCrouch: { sink: 2 },
  jumpUp: { up: 2 },
  jumpPeak: { up: 3 },
  jumpDown: { up: 1 },
  curl: { sink: 2, closed: true },
  climbA: { step: 1 },
  climbB: { step: -1, up: 1 },
  slipA: { step: 1, up: 1 },
  slipB: { step: -1, up: 1 },
  hangA: { step: 1, up: 2 },
  hangB: { step: -1, up: 3 },
  fall: { up: 2 },
  alertA: { up: 1 },
  alertB: {},
  happyA: { up: 1, closed: true },
  happyB: { closed: true },
  eatA: { sink: 1 },
  eatB: {},
  flyA: { step: 1, up: 3, flap: -3 },
  flyB: { step: -1, up: 4, flap: 1 },
};

/** 꾸미기가 얹힐 머리 자리(32칸 격자 좌표) */
export interface HandHead {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  eyes: { x: number; y: number }[];
}

export interface HandOptions {
  /** 날갯짓할 때 올라가는 날개 칸의 글자 */
  wing?: string;
  accessory?: Accessory;
  neck?: Neck;
  /** 헤엄치는 몸: 발이 없어서 걸을 때 발 줄 대신 몸 전체가 좌우로 흔들린다 */
  swim?: boolean;
}

/**
 * 머리 자리는 눈('e')에서 짐작한다. 눈이 멀리 떨어진 둘이면 정면(게·바다코끼리)이라 가운데,
 * 아니면 옆모습이라 눈 왼쪽에 머리 중심이 있다.
 */
export function headOf(art: readonly string[]): HandHead {
  const cells = parse(art);
  const eyes: { x: number; y: number }[] = [];
  cells.forEach((row, y) => row.forEach((c, x) => c === 'e' && eyes.push({ x: x * 2 + 1, y: y * 2 + 1 })));
  if (eyes.length === 0) return { cx: 16, cy: 14, rx: 6, ry: 5, eyes: [] };
  const xs = eyes.map((e) => e.x);
  const front = Math.max(...xs) - Math.min(...xs) >= 4;
  const cx = front ? (Math.max(...xs) + Math.min(...xs)) / 2 : eyes[0]!.x - 2;
  return { cx, cy: eyes[0]!.y + 2, rx: front ? 8 : 6, ry: 5, eyes };
}

function withAccessories(rows: string[], pose: Pose, head: HandHead, opts: HandOptions, bodyTop: number): string[] {
  const hasAcc = opts.accessory !== undefined && opts.accessory !== 'none';
  const hasNeck = opts.neck !== undefined && opts.neck !== 'none';
  if (!hasAcc && !hasNeck) return rows;
  const dy = ((pose.sink ?? 0) - (pose.up ?? 0)) * 2;
  // 머리가 그림 맨 위에 붙은 동물(해마 등)은 점프로 올라가면 장식 자리가 격자 밖이 된다. 장식이 들어갈 만큼은 남긴다.
  const geom = { cx: head.cx, cy: Math.max(head.cy + dy, head.ry + MIN_HAT_ROOM), rx: head.rx, ry: head.ry };
  const g: Grid = blank();
  // 등 뒤 날개는 몸 뒤에 먼저 그린다
  drawBackWings(g, wingKind({ accessory: opts.accessory }), 12, bodyTop * 2 + 4 - (pose.up ?? 0) * 2, 1);
  rows.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && (g[y]![x] = c)));
  // 머리가 그림 맨 아래에 붙은 동물(새끼 고래 등)은 목 장식이 격자 아래로 나가므로 몸 안쪽으로 올려 건다
  drawNeckAccessory(g, opts.neck, { ...geom, cy: Math.min(geom.cy, MAX_NECK_CY) });
  drawHeadAccessory(g, opts.accessory, geom, head.eyes.map((e) => ({ x: e.x, y: e.y + (geom.cy - head.cy) })));
  return g.map((r) => r.join(''));
}

export function handFrames(art: readonly string[], feet: number, opts: HandOptions = {}): Frames {
  const cells = parse(art);
  const head = headOf(art);
  const bodyTop = cells.findIndex((r) => r.some((c) => c !== '.'));
  return Object.fromEntries(
    FRAME_NAMES.map((name) => {
      const pose = POSES[name];
      const rows = toRows(compose(cells, feet, pose, opts.wing, opts.swim === true));
      const closed = pose.closed === true;
      const eyes = closed ? [] : head.eyes;
      return [name, withAccessories(rows, pose, { ...head, eyes }, opts, bodyTop)];
    }),
  ) as Frames;
}

/** 얼굴 부품은 줄여도 남긴다(눈·하이라이트·코·볼터치) */
const KEEP = ['e', 'w', 'n', 'r'];

/**
 * 새끼 그림: 성체 그림을 2/3 로 줄인다. 머리가 몸에 비해 커 보이게(새끼 비율) 위쪽 칸을 더 살린다.
 * 줄이는 규칙은 블록 안에서 얼굴 부품 → 가장 많은 색 순이다.
 */
export function babyArt(art: readonly string[], feet: number): { art: string[]; feet: number } {
  const cells = parse(art);
  const rows = cells.filter((r) => r.some((c) => c !== '.'));
  const h = rows.length;
  const nh = Math.max(4, Math.round(h * 0.7));
  const nw = Math.round(N * 0.7);
  const out: string[] = [];
  for (let y = 0; y < nh; y++) {
    let line = '';
    const y0 = Math.floor((y * h) / nh);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / nh));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor((x * N) / nw);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * N) / nw));
      const count = new Map<string, number>();
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const c = rows[yy]![xx]!;
        count.set(c, (count.get(c) ?? 0) + 1);
      }
      const face = KEEP.find((k) => (count.get(k) ?? 0) > 0);
      if (face !== undefined) { line += face; continue; }
      let best = '.';
      let bn = 0;
      for (const [c, n] of count) if (c !== '.' && c !== 'k' && n > bn) { best = c; bn = n; }
      const filled = [...count.entries()].filter(([c]) => c !== '.').reduce((a, [, n]) => a + n, 0);
      if (best === '.' && (count.get('k') ?? 0) > 0) best = 'k';
      line += filled * 2 >= (y1 - y0) * (x1 - x0) || best === 'k' ? best : '.';
    }
    out.push(line);
  }
  return { art: out, feet: Math.max(0, Math.round(feet * 0.7)) };
}
