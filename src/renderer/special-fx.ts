/**
 * 전설·히든 종의 특수 행동 효과(signatures.ts 의 'special').
 * 종마다 다른 기술을 펫 몸 밖의 넓은 곳(창 460x460 안)에 그린다: 불 뿜기, 불덩이, 무지개, 여우불, 돌풍, 번개, 포효, 물 방벽, 서광.
 * 순수하게 (종, 진행도, 위치)만 받아 그리고 상태를 갖지 않는다(같은 입력이면 같은 그림).
 */
import { SPECIAL_WIND } from '../shared/motion.js';

export type Layer = 'back' | 'front';

export interface SpecialInput {
  speciesId: string;
  /** 행동 진행도 0~1(SPECIAL_MS 기준) */
  p: number;
  /** 지난 시간(ms) */
  age: number;
  /** 펫이 그려진 자리(칸 크기=화면 px) */
  rect: { x: number; y: number; size: number };
  /** 그림 한 칸의 화면 px */
  unit: number;
  /** 몸이 실제로 그려진 범위(없으면 rect 로 대신한다) */
  figure: { x0: number; y0: number; x1: number; y1: number } | null;
  /** 왼쪽을 보고 있는가 */
  flip: boolean;
}

/** 이 종에 특수 효과가 있는가 */
export const SPECIAL_SPECIES = ['dragon', 'unicorn', 'kumiho', 'griffin', 'azure', 'whitetiger', 'tortoise', 'phoenix', 'qilin', 'whale', 'kraken', 'seadragon', 'orca', 'leviathan', 'hippocampus', 'aspidochelon', 'megalodon', 'ammonite'] as const;

/** 효과를 몸 뒤(true)·앞(false)에 그리는 종 */
const BACK: Record<string, boolean> = { unicorn: true, qilin: true, tortoise: true };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
/** 같은 번호면 늘 같은 0~1 값(떨림 없는 흩뿌림) */
const rnd = (i: number): number => {
  const v = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
};

interface Frame {
  c: CanvasRenderingContext2D;
  u: number;
  /** 기술을 펼치는 구간의 진행도 0~1(기 모으는 동안은 0) */
  q: number;
  /** 기를 모으는 구간의 진행도 0~1 */
  w: number;
  /** 서서히 켜지고 꺼지는 정도 */
  env: number;
  dir: 1 | -1;
  /** 입(앞) 위치 */
  mx: number;
  my: number;
  /** 몸 가운데·발 위치 */
  cx: number;
  cy: number;
  gy: number;
  size: number;
  age: number;
}

function block(f: Frame, x: number, y: number, s: number, color: string, alpha = 1): void {
  f.c.globalAlpha = Math.max(0, Math.min(1, alpha)) * f.env;
  f.c.fillStyle = color;
  const r = Math.max(1, Math.round(s));
  f.c.fillRect(Math.round(x - r / 2), Math.round(y - r / 2), r, r);
}

const lerpColor = (stops: readonly string[], t: number): string => stops[Math.min(stops.length - 1, Math.floor(clamp01(t) * stops.length))] as string;

const FLAME = ['#fff7c2', '#ffe066', '#ffb02e', '#ff7a2a', '#e0432a', '#a22a24'];
const FOXFIRE = ['#f3e9ff', '#b9a3ff', '#7d6bff', '#5a4bd0'];

/** 입에서 앞으로 길게 뿜어 나가는 불줄기 */
function fireBreath(f: Frame): void {
  const len = f.size * 1.2;
  for (let i = 0; i < 70; i++) {
    const a = (((f.age / 650 + i / 70) % 1) + 1) % 1;
    const spread = (rnd(i) - 0.5) * a * f.size * 0.8;
    const x = f.mx + f.dir * (a * len + 4);
    const y = f.my + spread - a * f.size * 0.08;
    block(f, x, y, f.u * (1.6 + a * 3.4), lerpColor(FLAME, a), (1 - a * 0.55) * (0.75 + 0.25 * rnd(i + 9)));
  }
  // 입 앞에서 가장 센 불꽃
  const pulse = 1 + 0.15 * Math.sin(f.age / 60);
  block(f, f.mx + f.dir * f.u * 2, f.my, f.u * 5 * pulse, FLAME[1] as string);
  block(f, f.mx + f.dir * f.u * 2, f.my, f.u * 3 * pulse, FLAME[0] as string);
}

/** 기를 모아 불덩이를 만들어 쏘고, 맞은 자리에서 터진다 */
function fireball(f: Frame, wind: number): void {
  const pulse = 1 + 0.12 * Math.sin(f.age / 50);
  if (wind > 0) {
    // 입 앞에 불씨가 모여든다
    const r = f.u * (2 + wind * 5) * pulse;
    block(f, f.mx + f.dir * f.u * 3, f.my, r * 2, FLAME[4] as string, 0.8);
    block(f, f.mx + f.dir * f.u * 3, f.my, r * 1.4, FLAME[2] as string);
    block(f, f.mx + f.dir * f.u * 3, f.my, r * 0.7, FLAME[0] as string);
    return;
  }
  const travel = f.size * 1.2;
  const t = clamp01(f.q / 0.55);
  const bx = f.mx + f.dir * (f.u * 3 + t * travel);
  const by = f.my + Math.sin(t * Math.PI) * -f.size * 0.12 + t * f.size * 0.16;
  if (f.q < 0.55) {
    for (let i = 0; i < 14; i++) {
      const k = i / 14;
      block(f, bx - f.dir * k * f.size * 0.5, by + (rnd(i) - 0.5) * k * f.u * 5, f.u * (4.5 - k * 3), lerpColor(FLAME, 0.2 + k * 0.8), 1 - k);
    }
    block(f, bx, by, f.u * 9 * pulse, FLAME[4] as string);
    block(f, bx, by, f.u * 6.5 * pulse, FLAME[2] as string);
    block(f, bx, by, f.u * 3.5 * pulse, FLAME[0] as string);
    return;
  }
  // 폭발: 사방으로 흩어지는 불씨
  const e = clamp01((f.q - 0.55) / 0.45);
  const hx = f.mx + f.dir * (f.u * 3 + travel);
  const hy = f.my + f.size * 0.16;
  for (let i = 0; i < 28; i++) {
    const ang = rnd(i) * Math.PI * 2;
    const d = e * f.size * (0.25 + 0.5 * rnd(i + 3));
    block(f, hx + Math.cos(ang) * d, hy + Math.sin(ang) * d * 0.8 - e * f.u * 4, f.u * (4 - e * 2.6), lerpColor(FLAME, 0.1 + e * 0.9), 1 - e);
  }
  block(f, hx, hy, f.u * 12 * (1 - e), FLAME[1] as string, 0.9);
}

const RAINBOW = ['#ff5d6c', '#ff9f43', '#ffe066', '#6bd36b', '#4fc3f7', '#6c7bff', '#b57cf5'];

/** 몸 위로 무지개가 활짝 펼쳐지고 반짝이가 흩날린다 */
function rainbow(f: Frame): void {
  const grow = clamp01(f.q * 2.2);
  const r0 = f.size * 0.95;
  const band = f.u * 2.4;
  RAINBOW.forEach((color, i) => {
    const r = r0 - i * band;
    const steps = Math.round(60 * grow);
    for (let k = 0; k <= steps; k++) {
      const ang = Math.PI + (k / 60) * Math.PI;
      block(f, f.cx + Math.cos(ang) * r, f.gy - f.size * 0.08 + Math.sin(ang) * r * 0.95, band + 1, color, 0.92);
    }
  });
  for (let i = 0; i < 18; i++) {
    const a = (((f.age / 1000 + i / 18) % 1) + 1) % 1;
    const ang = Math.PI + rnd(i) * Math.PI;
    const r = r0 * (0.5 + 0.55 * rnd(i + 5));
    const tw = Math.sin(a * Math.PI);
    block(f, f.cx + Math.cos(ang) * r, f.gy + Math.sin(ang) * r - a * f.u * 6, f.u * (1.4 + tw * 1.8), i % 2 ? '#ffffff' : '#fff3b0', tw);
  }
}

/** 파란 여우불이 몸 둘레를 돌다가 앞으로 날아간다 */
function foxFire(f: Frame): void {
  const n = 5;
  for (let i = 0; i < n; i++) {
    const ang = f.age / 420 + (i / n) * Math.PI * 2;
    const launch = clamp01((f.q - 0.45 - i * 0.07) / 0.4);
    const orbitR = f.size * 0.62;
    let x = f.cx + Math.cos(ang) * orbitR;
    let y = f.cy - f.size * 0.04 + Math.sin(ang) * orbitR * 0.55;
    x += f.dir * launch * f.size * 1.4;
    y -= launch * f.size * 0.1;
    const s = f.u * (4 + 1.2 * Math.sin(f.age / 90 + i));
    // 꼬리(뒤로 늘어지는 불꽃)
    for (let k = 1; k <= 4; k++) block(f, x - Math.cos(ang) * k * f.u * 1.6 * (1 - launch), y + k * f.u * 1.2, s * (1 - k * 0.18), lerpColor(FOXFIRE, k / 5), 0.7 - k * 0.12);
    block(f, x, y, s * 1.5, FOXFIRE[3] as string, 0.8);
    block(f, x, y, s, FOXFIRE[2] as string);
    block(f, x, y, s * 0.5, FOXFIRE[0] as string);
  }
}

/** 앞으로 몰아치는 돌풍: 바람줄기와 날리는 깃털 */
function gale(f: Frame): void {
  const reach = f.size * 1.2;
  for (let i = 0; i < 16; i++) {
    const a = (((f.age / 700 + i * 0.137) % 1) + 1) % 1;
    const y = f.cy - f.size * 0.4 + rnd(i) * f.size * 0.85;
    const len = f.u * (6 + rnd(i + 2) * 10);
    const x = f.mx - f.dir * f.size * 0.2 + f.dir * a * reach;
    f.c.globalAlpha = Math.sin(a * Math.PI) * 0.8 * f.env;
    f.c.fillStyle = i % 3 === 0 ? '#ffffff' : '#cfe9ff';
    const th = Math.max(1, Math.round(f.u * (rnd(i + 4) > 0.5 ? 1.2 : 0.8)));
    f.c.fillRect(Math.round(f.dir === 1 ? x : x - len), Math.round(y), Math.round(len), th);
  }
  for (let i = 0; i < 9; i++) {
    const a = (((f.age / 1100 + i / 9) % 1) + 1) % 1;
    const x = f.mx + f.dir * a * reach;
    const y = f.cy - f.size * 0.2 + Math.sin(a * 9 + i) * f.size * 0.18 + (rnd(i) - 0.5) * f.size * 0.3;
    block(f, x, y, f.u * 2.2, i % 2 ? '#f5efe0' : '#c9a15a', 1 - a * 0.5);
    block(f, x + f.dir * f.u * 2, y - f.u, f.u * 1.4, i % 2 ? '#e3d9bf' : '#a67f3a', 1 - a * 0.5);
  }
}

/** 하늘에서 내리꽂는 번개 */
function lightning(f: Frame): void {
  const strikes = [0.12, 0.42, 0.7];
  strikes.forEach((t0, si) => {
    const t = (f.q - t0) / 0.14;
    if (t < 0 || t > 1) return;
    const bx = f.mx + f.dir * f.size * (0.5 + si * 0.45);
    const top = 0;
    const bottom = f.gy - f.u;
    const segs = 9;
    let x = bx + (rnd(si + 1) - 0.5) * f.size * 0.3;
    const pts: [number, number][] = [[x, top]];
    for (let i = 1; i <= segs; i++) {
      x += (rnd(si * 31 + i) - 0.5) * f.size * 0.26 + (bx - x) * 0.15;
      pts.push([x, top + ((bottom - top) * i) / segs]);
    }
    const a = 1 - t * 0.6;
    for (let pass = 0; pass < 2; pass++) {
      f.c.globalAlpha = a * f.env;
      f.c.strokeStyle = pass === 0 ? '#7fd0ff' : '#ffffff';
      f.c.lineWidth = pass === 0 ? f.u * 3.2 : f.u * 1.4;
      f.c.lineJoin = 'miter';
      f.c.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? f.c.moveTo(px, py) : f.c.lineTo(px, py)));
      f.c.stroke();
    }
    // 맞은 자리의 불꽃
    for (let i = 0; i < 8; i++) {
      const ang = rnd(si * 7 + i) * Math.PI;
      const d = t * f.size * 0.35;
      block(f, x + Math.cos(ang) * d * (i % 2 ? 1 : -1), bottom - Math.sin(ang) * d * 0.7, f.u * 2.4, '#cfeaff', 1 - t);
    }
    f.c.globalAlpha = 0.16 * (1 - t) * f.env;
    f.c.fillStyle = '#dff3ff';
    f.c.fillRect(0, 0, 460, 460);
  });
}

/** 입에서 퍼져 나가는 포효 충격파와 푸른 불씨 */
function roar(f: Frame): void {
  for (let i = 0; i < 4; i++) {
    const a = (((f.age / 800 + i / 4) % 1) + 1) % 1;
    const r = f.u * 4 + a * f.size * 1.3;
    const half = 0.75;
    const steps = 22;
    for (let k = 0; k <= steps; k++) {
      const ang = -half + (k / steps) * half * 2;
      const x = f.mx + f.dir * Math.cos(ang) * r;
      const y = f.my + Math.sin(ang) * r;
      block(f, x, y, f.u * (3 - a * 1.6), k % 2 ? '#e6f6ff' : '#8fd4ff', 1 - a);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (((f.age / 600 + i / 12) % 1) + 1) % 1;
    block(f, f.mx + f.dir * a * f.size * 1.1, f.my + (rnd(i) - 0.5) * a * f.size * 0.7 - a * f.u * 3, f.u * 2.2, lerpColor(['#ffffff', '#8fd4ff', '#3d8fd1'], a), 1 - a);
  }
}

/** 몸을 감싸는 물 방벽: 돔과 물방울, 바닥의 물결 */
function waterShield(f: Frame): void {
  const grow = clamp01(f.q * 3);
  const rx = f.size * 0.7 * grow;
  const ry = f.size * 0.62 * grow;
  const x = f.cx;
  const y = f.gy - ry * 0.35;
  f.c.globalAlpha = 0.2 * f.env;
  f.c.fillStyle = '#7fd0ff';
  f.c.beginPath();
  f.c.ellipse(x, y, rx, ry, 0, Math.PI, Math.PI * 2);
  f.c.lineTo(x + rx, f.gy);
  f.c.lineTo(x - rx, f.gy);
  f.c.fill();
  f.c.globalAlpha = 0.75 * f.env;
  f.c.strokeStyle = '#bfe8ff';
  f.c.lineWidth = f.u * 1.6;
  f.c.beginPath();
  f.c.ellipse(x, y, rx, ry, 0, Math.PI, Math.PI * 2);
  f.c.stroke();
  for (let i = 0; i < 3; i++) {
    const a = (((f.age / 900 + i / 3) % 1) + 1) % 1;
    f.c.globalAlpha = (1 - a) * 0.6 * f.env;
    f.c.strokeStyle = '#e6f6ff';
    f.c.lineWidth = f.u;
    f.c.beginPath();
    f.c.ellipse(x, f.gy - f.u, rx * (0.5 + a * 0.55), f.u * (2 + a * 3), 0, 0, Math.PI * 2);
    f.c.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (((f.age / 1300 + i / 12) % 1) + 1) % 1;
    const ang = Math.PI + rnd(i) * Math.PI;
    block(f, x + Math.cos(ang) * rx * (0.55 + 0.4 * rnd(i + 2)), f.gy - a * ry * 1.3 * grow, f.u * (1.6 + rnd(i + 6) * 1.6), i % 2 ? '#e6f6ff' : '#7fd0ff', Math.sin(a * Math.PI));
  }
}

/** 하늘에서 내려오는 금빛 서광과 발밑의 서운(瑞雲) */
function auspicious(f: Frame): void {
  const half = f.size * 0.5 * clamp01(f.q * 3);
  const g = f.c.createLinearGradient(0, 0, 0, f.gy);
  g.addColorStop(0, 'rgba(255,243,176,0)');
  g.addColorStop(0.55, 'rgba(255,226,122,0.42)');
  g.addColorStop(1, 'rgba(255,255,255,0.55)');
  f.c.globalAlpha = f.env;
  f.c.fillStyle = g;
  f.c.fillRect(Math.round(f.cx - half), 0, Math.round(half * 2), Math.round(f.gy));
  for (let i = 0; i < 22; i++) {
    const a = (((f.age / 1500 + i / 22) % 1) + 1) % 1;
    const x = f.cx + (rnd(i) - 0.5) * half * 1.8;
    const y = f.gy - a * f.size * 1.3;
    block(f, x, y, f.u * (1.4 + rnd(i + 4) * 2), i % 3 === 0 ? '#ffffff' : '#ffd34a', Math.sin(a * Math.PI));
  }
  for (let i = 0; i < 5; i++) {
    const x = f.cx + (i - 2) * f.size * 0.28 + Math.sin(f.age / 700 + i) * f.u;
    const y = f.gy - f.u * (1 + (i % 2));
    f.c.globalAlpha = 0.85 * f.env;
    f.c.fillStyle = i % 2 ? '#fff3b0' : '#ffffff';
    f.c.beginPath();
    f.c.ellipse(x, y, f.size * 0.17, f.u * 2.6, 0, 0, Math.PI * 2);
    f.c.fill();
  }
}


const WATER = ['#ffffff', '#cdeeff', '#8fd4ff', '#4fa8e8', '#2f6fc0'];
const INK = ['#f0b0e0', '#b46ad0', '#8a3fa8', '#5a2278'];

/** 흰수염고래: 입에서 노래 파문이 번지고, 등에서 물기둥이 솟았다 떨어진다 */
function whaleSong(f: Frame): void {
  for (let i = 0; i < 4; i++) {
    const a = (((f.age / 900 + i / 4) % 1) + 1) % 1;
    const r = f.u * 3 + a * f.size * 1.1;
    const half = 0.9;
    for (let k = 0; k <= 20; k++) {
      const ang = -half + (k / 20) * half * 2;
      block(f, f.mx + f.dir * Math.cos(ang) * r, f.my + Math.sin(ang) * r, f.u * (2.6 - a * 1.4), k % 2 ? '#cdeeff' : '#ffd34a', 1 - a);
    }
  }
  const sx = f.cx - f.dir * f.size * 0.06;
  for (let i = 0; i < 18; i++) {
    const t = (((f.age / 1100 + i / 18) % 1) + 1) % 1;
    const x = sx + (rnd(i) - 0.5) * t * f.size * 0.5;
    const y = f.my - f.u * 2 - Math.sin(t * Math.PI) * f.size * 0.5 + t * t * f.size * 0.18;
    block(f, x, y, f.u * (2.2 + rnd(i + 5) * 1.4), lerpColor(WATER, 0.1 + t * 0.5), Math.sin(t * Math.PI) * 0.95 + 0.05);
  }
}

/** 크라켄: 발밑에서 먹물 소용돌이가 돌고 물방울이 빨려 올라간다 */
function krakenVortex(f: Frame): void {
  const grow = clamp01(f.q * 3);
  for (let i = 0; i < 46; i++) {
    const turn = f.age / 700 + i / 46;
    const ang = turn * Math.PI * 2;
    const k = (i % 12) / 12;
    const r = f.size * (0.12 + 0.5 * k) * grow;
    block(f, f.cx + Math.cos(ang * (1 + k)) * r, f.gy - f.u * 2 + Math.sin(ang * (1 + k)) * r * 0.2 - k * f.u * 3, f.u * (3.4 - k * 1.8), lerpColor(INK, 1 - k), 0.9 - k * 0.3);
  }
  for (let i = 0; i < 14; i++) {
    const a = (((f.age / 1200 + i / 14) % 1) + 1) % 1;
    const ang = rnd(i) * Math.PI * 2 + a * 5;
    const r = f.size * 0.32 * (1 - a * 0.7) * grow;
    block(f, f.cx + Math.cos(ang) * r, f.gy - a * f.size * 0.9, f.u * (1.6 + rnd(i + 2) * 1.6), i % 3 ? '#f0b0e0' : '#ffe84a', Math.sin(a * Math.PI));
  }
}

/** 해룡: 큰 파도가 솟아 몸 앞을 훑고 지나가며 물거품이 튄다 */
function tsunami(f: Frame): void {
  const grow = clamp01(f.q * 2.4);
  const half = f.size * 0.72;
  const step = f.u * 2;
  for (let x = -half; x <= half; x += step) {
    const crest = f.size * 0.5 * grow * (0.6 + 0.4 * Math.sin(x / (f.u * 7) + f.age / 220));
    for (let y = 0; y < crest; y += step) {
      const depth = y / Math.max(1, crest);
      block(f, f.cx + x, f.gy - y, step, lerpColor(WATER, 0.75 - depth * 0.6), 0.5 + 0.2 * (1 - depth));
    }
    if (crest > f.u * 3) block(f, f.cx + x, f.gy - crest, step * 1.2, '#ffffff', 0.95);
  }
  for (let i = 0; i < 16; i++) {
    const a = (((f.age / 800 + i / 16) % 1) + 1) % 1;
    block(f, f.cx + (rnd(i) - 0.5) * half * 2, f.gy - f.size * 0.5 * grow - a * f.size * 0.25, f.u * 1.8, i % 2 ? '#ffffff' : '#cdeeff', 1 - a);
  }
}

/** 범고래: 땅(물) 위로 힘차게 솟구쳐 물보라가 사방으로 튀고 파문이 번진다 */
function orcaSplash(f: Frame): void {
  for (let i = 0; i < 30; i++) {
    const t = (((f.age / 1000 + i / 30) % 1) + 1) % 1;
    const dir = (rnd(i) - 0.5) * 1.6;
    const v = f.size * (0.45 + 0.35 * rnd(i + 7));
    const x = f.cx + dir * t * f.size * 0.55;
    const y = f.gy - (v * t - t * t * v * 0.95);
    block(f, x, y, f.u * (2.4 + rnd(i + 3) * 1.6), lerpColor(WATER, 0.1 + t * 0.5), Math.min(1, (1 - t) * 1.6));
  }
  for (let i = 0; i < 3; i++) {
    const a = (((f.age / 900 + i / 3) % 1) + 1) % 1;
    f.c.globalAlpha = (1 - a) * 0.8 * f.env;
    f.c.strokeStyle = i % 2 ? '#8fd4ff' : '#ffffff';
    f.c.lineWidth = f.u * 1.4;
    f.c.beginPath();
    f.c.ellipse(f.cx, f.gy - f.u, f.size * (0.2 + a * 0.5), f.u * (2 + a * 4), 0, 0, Math.PI * 2);
    f.c.stroke();
  }
}

/** 리바이어던: 먹구름이 끼고 붉은 번개가 내리꽂히며 포효 파문이 번진다 */
function abyssStorm(f: Frame): void {
  const grow = clamp01(f.q * 3);
  for (let i = 0; i < 26; i++) {
    const x = f.cx + (rnd(i) - 0.5) * f.size * 1.2;
    block(f, x, f.gy - f.size * 1.05 + Math.sin(f.age / 400 + i) * f.u, f.u * (5 + rnd(i + 4) * 4), i % 2 ? '#3a3f5a' : '#2a2d44', 0.85 * grow);
  }
  for (let b = 0; b < 3; b++) {
    const on = Math.floor(f.age / 140 + b * 3) % 6 < 2;
    if (!on) continue;
    let x = f.cx + (b - 1) * f.size * 0.36;
    for (let k = 0; k < 14; k++) {
      x += (rnd(b * 20 + k) - 0.5) * f.u * 5;
      const y = f.gy - f.size * 1.0 + k * (f.size * 0.07);
      block(f, x, y, f.u * 2.6, '#ff6a6a');
      block(f, x, y, f.u * 1.2, '#ffffff');
    }
  }
}

/** 히포캄푸스: 무지갯빛 거품이 몰려 올라가고 물살 자국이 뒤로 흐른다 */
function bubbleRush(f: Frame): void {
  const COL = ['#ff9fd0', '#ffe9a0', '#b8ffd0', '#9fe8ff', '#d0b8ff'];
  for (let i = 0; i < 24; i++) {
    const a = (((f.age / 1300 + i / 24) % 1) + 1) % 1;
    const x = f.cx + (rnd(i) - 0.5) * f.size * 1.1 + Math.sin(a * 9 + i) * f.u * 2;
    const y = f.gy - a * f.size * 1.2;
    block(f, x, y, f.u * (2.4 + rnd(i + 3) * 2.8), COL[i % COL.length] as string, Math.sin(a * Math.PI) * 0.9);
  }
  for (let i = 0; i < 12; i++) {
    const a = (((f.age / 700 + i / 12) % 1) + 1) % 1;
    block(f, f.cx - f.dir * a * f.size * 0.9, f.cy + (rnd(i + 8) - 0.5) * f.size * 0.3, f.u * 2, '#e6f6ff', 1 - a);
  }
}

/** 아스피도켈론: 양옆에서 간헐천이 솟구치고 금빛 물방울이 흩날린다 */
function geyser(f: Frame): void {
  const grow = clamp01(f.q * 2.5);
  for (const side of [-1, 1]) {
    const x0 = f.cx + side * f.size * 0.42;
    for (let k = 0; k < 18; k++) {
      const a = k / 18;
      block(f, x0 + Math.sin(f.age / 120 + k) * f.u * 0.6, f.gy - a * f.size * 0.85 * grow, f.u * (3.2 - a * 1.6), lerpColor(WATER, a * 0.8), 0.9 - a * 0.3);
    }
    for (let i = 0; i < 10; i++) {
      const t = (((f.age / 900 + i / 10 + (side > 0 ? 0.3 : 0)) % 1) + 1) % 1;
      block(f, x0 + side * t * f.size * 0.25, f.gy - f.size * 0.85 * grow + Math.sin(t * Math.PI) * f.size * 0.2 - t * f.u * 2, f.u * 2, i % 2 ? '#ffd34a' : '#ffffff', 1 - t);
    }
  }
}

/** 메갈로돈: 입 앞에서 거대한 턱이 벌어졌다 덥석 닫힌다 */
function chomp(f: Frame): void {
  const open = 0.5 + 0.5 * Math.sin(f.age / 120);
  const gap = f.u * (3 + open * 9);
  const x0 = f.mx + f.dir * f.u * 3;
  // 입 속 어둠
  for (let k = 0; k < 6; k++) block(f, x0 + f.dir * k * f.u * 3, f.my, gap * 1.6, '#3a0f14', 0.75);
  // 위·아래 이빨(한 칸씩 띄워 뾰족한 톱니로 보이게)
  for (let k = 0; k < 6; k++) {
    const x = x0 + f.dir * k * f.u * 3;
    for (const s of [-1, 1]) {
      const y0 = f.my + s * gap * 0.8;
      block(f, x, y0, f.u * 2.6, '#ffffff');
      block(f, x, y0 - s * f.u * 2, f.u * 1.6, '#ffffff');
    }
  }
}

/** 암모나이트: 금빛 나선이 몸을 감고 돌며 빛가루가 퍼진다 */
function spiralLight(f: Frame): void {
  const grow = clamp01(f.q * 3);
  for (let i = 0; i < 34; i++) {
    const k = i / 34;
    const ang = k * Math.PI * 5 + f.age / 600;
    const r = f.size * (0.1 + 0.52 * k) * grow;
    block(f, f.cx + Math.cos(ang) * r, f.cy + Math.sin(ang) * r * 0.85, f.u * (1.2 + k * 1.4), i % 3 ? '#ffd34a' : '#fff3b0', 0.45 + 0.55 * k);
  }
}

/** 종별 특수 효과를 그린다. 특수 행동 중이 아니거나 효과가 없는 종이면 아무것도 하지 않는다. */
export function drawSpecial(c: CanvasRenderingContext2D, input: SpecialInput, layer: Layer): void {
  const { speciesId, p, rect, unit, figure, flip } = input;
  if (!(SPECIAL_SPECIES as readonly string[]).includes(speciesId)) return;
  if ((BACK[speciesId] ?? false) !== (layer === 'back')) return;
  const dir: 1 | -1 = flip ? -1 : 1;
  const fig = figure ?? { x0: rect.x, y0: rect.y, x1: rect.x + rect.size, y1: rect.y + rect.size };
  const w = clamp01(p / SPECIAL_WIND);
  const q = clamp01((p - SPECIAL_WIND) / (1 - SPECIAL_WIND));
  const f: Frame = {
    c,
    u: unit,
    q,
    w,
    env: Math.min(1, q * 8 + (p < SPECIAL_WIND ? 1 : 0), (1 - q) * 5),
    dir,
    mx: dir === 1 ? fig.x1 : fig.x0,
    my: fig.y0 + (fig.y1 - fig.y0) * 0.33,
    cx: (fig.x0 + fig.x1) / 2,
    cy: (fig.y0 + fig.y1) / 2,
    gy: rect.y + rect.size,
    size: rect.size,
    age: input.age,
  };
  c.save();
  c.imageSmoothingEnabled = false;
  const wind = p < SPECIAL_WIND ? w : 0;
  switch (speciesId) {
    case 'phoenix':
      if (p >= SPECIAL_WIND) fireBreath(f);
      else {
        f.env = 1;
        block(f, f.mx + dir * f.u * 3, f.my, f.u * (2 + w * 6), FLAME[2] as string, 0.9);
        block(f, f.mx + dir * f.u * 3, f.my, f.u * (1 + w * 3), FLAME[0] as string);
      }
      break;
    case 'dragon':
      f.env = p < SPECIAL_WIND ? 1 : f.env;
      fireball(f, wind);
      break;
    case 'unicorn':
      if (p >= SPECIAL_WIND) rainbow(f);
      break;
    case 'kumiho':
      if (p >= SPECIAL_WIND) foxFire(f);
      break;
    case 'griffin':
      if (p >= SPECIAL_WIND) gale(f);
      break;
    case 'azure':
      if (p >= SPECIAL_WIND) lightning(f);
      break;
    case 'whitetiger':
      if (p >= SPECIAL_WIND) roar(f);
      break;
    case 'tortoise':
      if (p >= SPECIAL_WIND) waterShield(f);
      break;
    case 'qilin':
      if (p >= SPECIAL_WIND) auspicious(f);
      break;
    case 'whale':
      if (p >= SPECIAL_WIND) whaleSong(f);
      break;
    case 'kraken':
      if (p >= SPECIAL_WIND) krakenVortex(f);
      break;
    case 'seadragon':
      if (p >= SPECIAL_WIND) tsunami(f);
      break;
    case 'orca':
      if (p >= SPECIAL_WIND) orcaSplash(f);
      break;
    case 'leviathan':
      if (p >= SPECIAL_WIND) abyssStorm(f);
      break;
    case 'hippocampus':
      if (p >= SPECIAL_WIND) bubbleRush(f);
      break;
    case 'aspidochelon':
      if (p >= SPECIAL_WIND) geyser(f);
      break;
    case 'megalodon':
      if (p >= SPECIAL_WIND) chomp(f);
      break;
    case 'ammonite':
      if (p >= SPECIAL_WIND) spiralLight(f);
      break;
  }
  c.restore();
  c.globalAlpha = 1;
}
