import { useEffect, useRef } from 'react';
import { hasLegendForm, spriteSet, type SpeciesId } from '@shared/species';

/**
 * 크리스마스 시즌 홈 배경: 눈 내리는 마을 — 트리, 굴뚝 있는 집 지붕 위의 산타, 루돌프, 그리고 뛰어노는 펫들.
 * 320x140 의 작은 도트 화면에 그리고 CSS 로 크게 늘린다(image-rendering: pixelated). 펫은 앱과 같은 그림 코드를 쓴다.
 */
/** 가로 칸 수는 화면 비율에 맞춰 달라진다(넓은 화면이면 더 넓은 마을). 세로는 고정. */
let W = 440;
const H = 300;
const GROUND = 226;
const MIN_W = 340;

interface Walker {
  id: SpeciesId;
  x: number;
  y: number;
  dir: 1 | -1;
  /** 위아래(앞뒤)로 천천히 돌아다니는 방향 */
  vy: number;
  speed: number;
  pause: number;
  hop: number;
  hat: boolean;
}

/** 등급별로 골고루: 일반 · 고급 · 특별 · 전설(전설은 큰 모습). 산타 모자를 쓴 아이도 섞는다. */
const CAST: Array<{ id: SpeciesId; hat: boolean }> = [
  { id: 'cat', hat: true }, // 일반
  { id: 'rabbit', hat: false }, // 일반
  { id: 'bear', hat: true }, // 고급
  { id: 'hamster', hat: false }, // 고급
  { id: 'panda', hat: true }, // 특별
  { id: 'redpanda', hat: false }, // 특별
  { id: 'lion', hat: false }, // 특별
  { id: 'unicorn', hat: false }, // 전설
  { id: 'dragon', hat: true }, // 전설
  { id: 'griffin', hat: false }, // 전설
  { id: 'dog', hat: true }, // 일반
];

type Ctx = CanvasRenderingContext2D;
const px = (c: Ctx, color: string, x: number, y: number, w = 1, h = 1): void => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
};

function drawSky(c: Ctx, t: number): void {
  const bands = ['#16193a', '#1b1f47', '#232857', '#2e3068', '#3b3a78', '#4b4686', '#5e5594'];
  bands.forEach((col, i) => px(c, col, 0, (i * GROUND) / bands.length, W, GROUND / bands.length + 1));
  // 별
  for (let i = 0; i < 90; i++) {
    const x = (i * 53 + 11 + Math.floor(i / 7) * 31) % W;
    const y = (i * 29 + 5) % 150;
    const tw = Math.sin(t / 500 + i) > 0.2;
    px(c, tw ? '#fff6c8' : '#8d90c8', x, y);
  }
  // 달
  px(c, '#fff3b0', W - 68, 26, 12, 12);
  px(c, '#fff3b0', W - 70, 28, 16, 8);
  px(c, '#16193a', W - 62, 26, 6, 5);
  // 먼 언덕(눈 덮인 파란 실루엣)
  for (let x = 0; x < W; x++) {
    const h1 = 8 + Math.sin(x / 23) * 5 + Math.sin(x / 9) * 1.5;
    px(c, '#46528f', x, GROUND - 12 - h1, 1, h1 + 12);
  }
  for (let x = 0; x < W; x++) {
    const h2 = 5 + Math.sin(x / 17 + 2) * 4;
    px(c, '#6a78b3', x, GROUND - 4 - h2, 1, h2 + 4);
  }
}

/** 먼 숲: 언덕 위의 작은 전나무 실루엣(깊이감) */
function drawFarTrees(c: Ctx): void {
  for (let x = 6; x < W; x += 41) {
    const h = 14 + ((x * 7) % 9);
    const base = GROUND - 8 - ((x * 3) % 6);
    for (let i = 0; i < h; i++) px(c, i % 5 === 0 ? '#f4f8ff' : '#2d4a6b', x - Math.round(i / 3.2), base - h + i, Math.round(i / 3.2) * 2 + 1, 1);
    px(c, '#4a3a33', x, base, 1, 3);
  }
}

function drawGround(c: Ctx): void {
  px(c, '#e9f1ff', 0, GROUND, W, H - GROUND);
  px(c, '#cfdcf5', 0, GROUND + 8, W, H - GROUND - 8);
  for (let x = 0; x < W; x += 7) px(c, '#ffffff', x, GROUND - (x % 3 === 0 ? 1 : 0), 4, 1);
  for (let x = 3; x < W; x += 17) px(c, '#b7c8ec', x, GROUND + 14 + (x % 5), 5, 1);
}

function drawTree(c: Ctx, x: number, t: number): void {
  const green = ['#1f6b3a', '#26844a', '#2f9a57'];
  // 줄기
  px(c, '#6b4423', x - 2, GROUND - 8, 5, 8);
  // 세 단 잎(아래가 넓다)
  const layers: Array<[number, number, number]> = [[GROUND - 8, 22, 2], [GROUND - 24, 17, 1], [GROUND - 38, 12, 0]];
  for (const [yy, half, shade] of layers) {
    for (let i = 0; i < 16; i++) px(c, green[shade]!, x - Math.round((half * (i + 1)) / 16), yy - 16 + i, Math.round((half * (i + 1)) / 16) * 2 + 1, 1);
    // 가지 끝 눈
    px(c, '#ffffff', x - half, yy - 1, 5, 1);
    px(c, '#ffffff', x + half - 4, yy - 1, 5, 1);
  }
  // 별
  const glow = Math.sin(t / 300) > 0 ? '#fff27a' : '#ffd34a';
  px(c, glow, x - 1, GROUND - 56, 3, 3);
  px(c, glow, x - 3, GROUND - 55, 7, 1);
  px(c, glow, x, GROUND - 58, 1, 7);
  // 전구(깜빡인다)
  const lights = ['#ff4d4d', '#ffd34a', '#4da6ff', '#ff8bd0', '#8bff8b'];
  for (let i = 0; i < 14; i++) {
    const ly = GROUND - 46 + Math.floor(i * 2.8);
    const side = i % 2 === 0 ? -1 : 1;
    const lx = x + side * Math.round(1 + (i * 1.4) % 14);
    const on = Math.sin(t / 260 + i * 1.7) > -0.2;
    px(c, on ? lights[i % lights.length]! : '#3a3a3a', lx, ly, 2, 2);
  }
  // 선물 상자
  px(c, '#e5484d', x + 14, GROUND - 6, 8, 6);
  px(c, '#ffd34a', x + 17, GROUND - 6, 2, 6);
  px(c, '#4a9bff', x - 25, GROUND - 5, 7, 5);
  px(c, '#ffffff', x - 22, GROUND - 5, 1, 5);
  px(c, '#2fa86a', x - 18, GROUND - 4, 5, 4);
}

function drawHouse(c: Ctx, x: number, t: number): void {
  // 벽과 문, 불 켜진 창
  px(c, '#7a4a3a', x, GROUND - 34, 58, 34);
  px(c, '#5e372b', x + 4, GROUND - 22, 12, 22);
  px(c, '#ffd34a', x + 13, GROUND - 12, 1, 1);
  const warm = Math.sin(t / 700) > -0.5 ? '#ffe28a' : '#ffd34a';
  px(c, warm, x + 26, GROUND - 26, 12, 11);
  px(c, '#5e372b', x + 31, GROUND - 26, 2, 11);
  px(c, '#5e372b', x + 26, GROUND - 21, 12, 2);
  px(c, '#ffffff', x + 25, GROUND - 15, 14, 2);
  // 지붕(위가 좁고 아래가 넓은 삼각형, 눈이 소복이 쌓였다)
  for (let i = 0; i < 18; i++) {
    const w = 8 + i * 3.5;
    px(c, '#8b3a4a', x + 29 - w / 2, GROUND - 52 + i, w, 1);
    px(c, '#f4f8ff', x + 29 - w / 2, GROUND - 53 + i, w, 1);
  }
  px(c, '#f4f8ff', x - 6, GROUND - 36, 70, 2);
  // 굴뚝과 연기
  px(c, '#9c5a46', x + 40, GROUND - 66, 9, 22);
  px(c, '#f4f8ff', x + 39, GROUND - 67, 11, 2);
  for (let i = 0; i < 4; i++) {
    const age = ((t / 1300 + i / 4) % 1);
    px(c, `rgba(235,240,255,${0.7 - age * 0.7})`, x + 43 + Math.sin(age * 5 + i) * 3, GROUND - 70 - age * 26, 4 + age * 3, 4 + age * 3);
  }
}

function drawSanta(c: Ctx, x: number, y: number, t: number): void {
  const bob = Math.round(Math.sin(t / 420));
  y += bob;
  px(c, '#2a2a2a', x + 1, y + 14, 3, 2); // 장화
  px(c, '#2a2a2a', x + 6, y + 14, 3, 2);
  px(c, '#d63a3a', x + 1, y + 7, 8, 8); // 몸
  px(c, '#1a1a1a', x + 1, y + 11, 8, 1); // 허리띠
  px(c, '#ffd34a', x + 4, y + 11, 2, 1);
  px(c, '#fff', x + 1, y + 7, 8, 1);
  px(c, '#f2c8a0', x + 3, y + 3, 4, 3); // 얼굴
  px(c, '#ffffff', x + 2, y + 5, 6, 3); // 수염
  px(c, '#d63a3a', x + 2, y, 6, 3); // 모자
  px(c, '#ffffff', x + 2, y + 2, 6, 1);
  px(c, '#ffffff', x + 7, y - 1, 2, 2);
  px(c, '#9a6a3a', x + 10, y + 6, 6, 7); // 선물 자루
  px(c, '#7a5128', x + 10, y + 6, 6, 1);
  // 손 흔들기
  px(c, '#d63a3a', x - 1, y + 7 + (Math.sin(t / 220) > 0 ? -2 : 0), 2, 4);
}

function drawRudolph(c: Ctx, x: number, y: number, dir: 1 | -1, t: number, step: number): void {
  const f = dir === 1 ? 0 : 1;
  const X = (dx: number, w = 1): number => (f ? x + 20 - dx - w : x + dx);
  const body = '#8b5a2b';
  px(c, body, X(5, 12), y + 5, 12, 6); // 몸통
  px(c, '#f0d6a8', X(6, 8), y + 9, 8, 2); // 배
  px(c, body, X(15, 5), y + 1, 5, 6); // 목
  px(c, body, X(16, 6), y - 1, 6, 5); // 머리
  px(c, '#d9c08a', X(15, 1), y - 5, 1, 4); // 뿔
  px(c, '#d9c08a', X(14, 1), y - 4, 3, 1);
  px(c, '#d9c08a', X(19, 1), y - 5, 1, 4);
  px(c, '#d9c08a', X(19, 3), y - 4, 1, 1);
  px(c, '#1a1a1a', X(19, 1), y, 1, 1); // 눈
  const glow = Math.sin(t / 240) > 0;
  px(c, glow ? '#ff3b3b' : '#c62828', X(22, 2), y + 2, 2, 2); // 빨간 코
  if (glow) px(c, 'rgba(255,80,80,0.35)', X(21, 4), y + 1, 4, 4);
  const leg = Math.floor(step / 6) % 2;
  px(c, body, X(6, 2), y + 11, 2, 5 - leg);
  px(c, body, X(14, 2), y + 11, 2, 4 + leg);
  px(c, body, X(9, 2), y + 11, 2, 4 + leg);
  px(c, body, X(11, 2), y + 11, 2, 5 - leg);
  px(c, body, X(3, 3), y + 5, 3, 2); // 꼬리
}

export function ChristmasScene() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const sets = CAST.map((m) => spriteSet(m.id, hasLegendForm(m.id) ? 'legend' : 'adult', { variant: 'default', accessory: m.hat ? 'santa' : 'none', neck: 'none', effect: 'none' }));
    const walkers: Walker[] = CAST.map((m, i) => ({ id: m.id, x: 12 + i * ((W - 60) / CAST.length), y: GROUND - 44 + ((i * 11) % 78), dir: i % 2 === 0 ? 1 : -1, vy: 0, speed: 0.18 + (i % 3) * 0.06, pause: 0, hop: 0, hat: m.hat }));
    const snow = Array.from({ length: 90 }, (_, i) => ({ x: (i * 37) % W, y: (i * 61) % H, v: 0.25 + (i % 5) * 0.08, s: i % 7 === 0 ? 2 : 1, p: i }));
    const rudolph = { x: 200, dir: 1 as 1 | -1 };
    const fit = (): void => {
      const cw = canvas.clientWidth || 800;
      const ch = canvas.clientHeight || 500;
      W = Math.max(MIN_W, Math.round((H * cw) / ch));
      if (canvas.width !== W) canvas.width = W; // 크기를 바꾸면 그림이 지워지므로 다음 프레임에 다시 그려진다
      ctx.imageSmoothingEnabled = false;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    let raf = 0;
    let last = performance.now();
    let frame = 0;

    const tick = (now: number): void => {
      // rAF 의 시각이 effect 시작 시각보다 이를 수 있어서 음수가 되지 않게 막는다(음수면 프레임 번호가 틀어져 그림이 사라진다)
      const dt = Math.max(0, Math.min(48, now - last)) / 16.7;
      last = now;
      frame += dt;
      const t = reduced ? 0 : now;

      drawSky(ctx, t);
      drawFarTrees(ctx);
      drawHouse(ctx, W - 118, t);
      drawSanta(ctx, W - 92, GROUND - 53 - 14, t);
      drawGround(ctx);
      drawTree(ctx, Math.round(W * 0.2), t);

      // 루돌프: 천천히 오가며 걷는다
      if (!reduced) {
        rudolph.x += rudolph.dir * 0.22 * dt;
        if (rudolph.x > W - 190) rudolph.dir = -1;
        if (rudolph.x < W * 0.3) rudolph.dir = 1;
      }
      drawRudolph(ctx, rudolph.x, GROUND - 17, rudolph.dir, t, frame);

      // 펫들: 걷다가 멈춰서 쉬고, 가끔 폴짝 뛴다
      // 뒤(위)에 있는 펫부터 그려서 앞에 있는 펫이 위에 보이게 한다
      const order = walkers.map((w, i) => i).sort((a, b) => walkers[a]!.y - walkers[b]!.y);
      order.forEach((i) => {
        const w = walkers[i]!;
        if (!reduced) {
          if (w.pause > 0) {
            w.pause -= dt;
          } else {
            w.x += w.dir * w.speed * dt;
            w.y = Math.max(GROUND - 50, Math.min(H - 34, w.y + w.vy * dt));
            if (Math.random() < 0.01) w.vy = (Math.random() - 0.5) * 0.12;
            if (w.x < 6 || w.x > W - 38 || Math.random() < 0.004) {
              w.dir = w.x < 6 ? 1 : w.x > W - 38 ? -1 : ((w.dir * -1) as 1 | -1);
              if (Math.random() < 0.5) w.pause = 40 + Math.random() * 80;
            }
            if (w.hop <= 0 && Math.random() < 0.004) w.hop = 1;
          }
          if (w.hop > 0) w.hop += 0.06 * dt;
          if (w.hop >= 2) w.hop = 0;
        }
        const set = sets[i]!;
        const rows = w.pause > 0 ? set.frames.idleA : set.frames[(['walk1', 'walk2', 'walk3', 'walk4'] as const)[(((Math.floor(frame / 8) % 4) + 4) % 4)]!];
        const jump = w.hop > 0 ? Math.round(Math.sin((w.hop - 1) * Math.PI) * 9) : 0;
        const oy = Math.round(w.y - jump);
        rows.forEach((row, ry) => {
          for (let rx = 0; rx < row.length; rx++) {
            const ch = row[rx];
            const color = ch === '.' || ch === undefined ? undefined : set.palette[ch];
            if (!color) continue;
            px(ctx, color, w.dir === 1 ? w.x + rx : w.x + (row.length - 1 - rx), oy + ry);
          }
        });
      });

      // 눈
      for (const s of snow) {
        if (!reduced) {
          s.y += s.v * dt;
          s.x += Math.sin((frame + s.p * 9) / 40) * 0.15 * dt;
          if (s.y > H) {
            s.y = -2;
            s.x = (s.p * 37 + frame) % W;
          }
        }
        px(ctx, s.s === 2 ? '#ffffff' : '#dfe8ff', s.x, s.y, s.s, s.s);
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="scene" width={440} height={H} role="img" aria-label="눈 내리는 마을에서 펫들이 뛰어노는 크리스마스 풍경" />;
}
