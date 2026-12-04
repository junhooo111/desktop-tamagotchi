/** 펫 화면: 캔버스에 픽셀 스프라이트를 그리고 마우스 입력을 메인으로 넘긴다. */
import { resolvePose } from '../shared/animation.js';
import { canFly } from '../shared/traits.js';
import { BUBBLE_GAP, WINDOW, drawScale, hangRoom, petPixelSize } from '../shared/layout.js';
import { boundsOf, orientRows } from '../shared/pixel.js';
import { SIGN_PALETTE, signRows } from '../shared/art/sign.js';
import type { Lang } from '../shared/i18n.js';
import { spriteSet, type FrameName, type SpriteSet } from '../shared/species.js';
import type { StatusBubble } from '../shared/status.js';
import type { NoticeBubble, NoticeMessage, PetView, TipBubble } from '../shared/view.js';
import { localize, setUiLang, startUiLocalization } from './dom-i18n.js';
import { PROP_MOTION } from '../shared/art/props.js';
import { drawProp, drawPropHalf, propSize } from './prop-draw.js';
import { SPECIAL_MS } from '../shared/motion.js';
import { drawSpecial } from './special-fx.js';
import { WATER_ALPHA, WATER_RGB, waveHeight, type WaterOverlay } from '../shared/water.js';
import { BUBBLE_PAD_CELLS, drawBubble } from './water-bubble.js';

interface PetApi {
  getView(): Promise<PetView>;
  act(type: 'touch' | 'feed' | 'play'): Promise<boolean>;
  setInteractive(value: boolean): void;
  drag(phase: 'start' | 'end'): void;
  contextMenu(): void;
  tipConfirm(): void;
  openNotice(): void;
  onNotice(callback: (message: NoticeMessage) => void): void;
  onView(callback: (view: PetView) => void): void;
  onSay(callback: (text: string) => void): void;
  onStatus(callback: (status: StatusBubble) => void): void;
  onTip(callback: (tip: TipBubble | null) => void): void;
  lang?(): Promise<Lang>;
  onLang?(callback: (lang: Lang) => void): void;
}

declare global {
  interface Window {
    petApi: PetApi;
    __petReady?: boolean;
  }
}

const CLICK_MOVE_LIMIT = 4;
const HIT_PADDING = 5;
const BUBBLE_MS = 4_000;
/** 상태 보기 말풍선이 떠 있는 시간(막대를 읽을 시간이 필요하다) */
const STATUS_MS = 7_000;
/** 문제를 찾았을 때 말풍선이 떠 있는 시간 */
const NOTICE_MS = 12_000;
/** 펫에서 마우스가 벗어난 뒤 말풍선을 거두기까지의 시간 */
const NOTICE_LEAVE_MS = 500;
const ZZZ_COLOR = '#5b6bbf';
const ALERT_COLOR = '#e5484d';
/** 'Z' 모양 4x4 도트 */
const Z_GLYPH = ['###.', '..#.', '.#..', '###.'];

const canvas = document.getElementById('pet') as HTMLCanvasElement;
const bubble = document.getElementById('bubble') as HTMLDivElement;
const tipEl = document.getElementById('tip') as HTMLElement;
const noticeEl = document.getElementById('notice') as HTMLElement;
canvas.width = WINDOW.width;
canvas.height = WINDOW.height;
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
ctx.imageSmoothingEnabled = false;

let view: PetView | null = null;
let bubbleTimer: number | undefined;

/** 효과(눈송이·반짝이 등)가 한 단계에서 다음 단계로 바뀌는 간격(ms) */
const EFFECT_STEP_MS = 450;
const effectPhaseAt = (now: number): 0 | 1 => (Math.floor(now / EFFECT_STEP_MS) % 2 === 0 ? 0 : 1);

function sheetOf(v: PetView, phase: 0 | 1 = 0): SpriteSet {
  return spriteSet(v.speciesId, v.stage, { variant: v.variant ?? 'default', accessory: v.accessory ?? 'none', neck: v.neck ?? 'none', effect: v.effect ?? 'none', effectPhase: phase });
}

/** 펫이 서 있는 자리(창의 아래쪽 가운데). 그림이 돌아가도 같은 칸을 쓴다. */
function petRect(v: PetView): { x: number; y: number; size: number } {
  const size = petPixelSize(v.stage, v.scale);
  return { x: Math.round((WINDOW.width - size) / 2), y: WINDOW.height - size, size };
}

/** 서 있는 모습의 머리 꼭대기 화면 좌표. 말풍선·느낌표의 기준이라 프레임이 바뀌어도 흔들리지 않는다. */
function figureTop(v: PetView): number {
  const rows = sheetOf(v).frames.idleA;
  const b = boundsOf(rows);
  return petRect(v).y + (b ? b.y0 : 0) * drawScale(v.stage, v.scale);
}

// 같은 자세는 매번 다시 뒤집고 돌리지 않도록 저장해 둔다.
const rowCache = new Map<string, string[]>();
function rowsFor(v: PetView, frame: FrameName, eyesClosed: boolean, flip: boolean, quarter: number, phase: 0 | 1 = 0): string[] {
  const key = `${v.stage === 'egg' ? 'egg' : `${v.speciesId}|${v.variant ?? 'default'}|${v.accessory ?? 'none'}|${v.neck ?? 'none'}|${v.effect ?? 'none'}`}|${v.stage}|${frame}|${eyesClosed}|${flip}|${quarter}|${phase}`;
  const cached = rowCache.get(key);
  if (cached) return cached;
  const sheet = sheetOf(v, phase);
  let rows = sheet.frames[frame];
  // 눈 깜빡임: 눈동자와 눈 하이라이트를 몸 색으로 덮는다.
  if (eyesClosed && sheet.skin) rows = rows.map((r) => r.replaceAll('e', sheet.skin).replaceAll('w', sheet.skin));
  const oriented = orientRows(rows, flip, quarter);
  rowCache.set(key, oriented);
  return oriented;
}

/** 지금 화면에 그려진 펫의 몸 영역(캔버스 좌표). 클릭 판정에 쓴다. */
let figure: { x0: number; y0: number; x1: number; y1: number } | null = null;

function drawZzz(rect: { x: number; y: number; size: number }, now: number): void {
  ctx.fillStyle = ZZZ_COLOR;
  [0, 0.5].forEach((offset, i) => {
    const t = ((now / 1600 + offset) % 1 + 1) % 1;
    const unit = i === 0 ? 1 : 2; // 작은 z 와 큰 z
    const left = rect.x + rect.size - 4 * unit + Math.round(t * 6);
    const top = rect.y - 4 * unit - Math.round(t * 14);
    Z_GLYPH.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === '#') ctx.fillRect(left + x * unit, top + y * unit, unit, unit);
      });
    });
  });
}

/** 머리 위에 빨간 느낌표를 띄운다. top 은 서 있는 펫의 머리 꼭대기 화면 좌표다. */
function drawAlert(centerX: number, top: number, bounce: number): void {
  ctx.fillStyle = ALERT_COLOR;
  const unit = 2;
  const left = Math.round(centerX - unit / 2);
  const y = top - 8 * unit + bounce;
  ctx.fillRect(left, y, unit, 4 * unit);
  ctx.fillRect(left, y + 5 * unit, unit, unit);
}

/** 도트로 그린 작은 그림(문자 '#' 은 color, 'G' 는 잎 색)을 (x, y)에 그린다. */
function drawGlyph(rows: readonly string[], x: number, y: number, unit: number, color: string, alpha = 1): void {
  ctx.globalAlpha = alpha;
  rows.forEach((row, ry) => {
    [...row].forEach((ch, rx) => {
      if (ch === '.') return;
      ctx.fillStyle = ch === 'G' ? '#4fae5a' : color;
      ctx.fillRect(x + rx * unit, y + ry * unit, unit, unit);
    });
  });
  ctx.globalAlpha = 1;
}

const NOTE = ['..##', '..#.', '..#.', '##..', '##..'];
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const BERRY = ['..G..', '.###.', '#####', '#####', '.###.'];
const LEAF = ['...##', '..###', '.###.', '###..', '#.#..'];

/** 좋아서 하트 두 개가 머리 위로 떠오르며 사라진다. */
function drawHearts(centerX: number, top: number, now: number, unit: number): void {
  [0, 0.5].forEach((offset, i) => {
    const t = ((now / 1000 + offset) % 1 + 1) % 1;
    drawGlyph(HEART, Math.round(centerX - 10 + i * 11 + Math.sin(t * 6) * 2), Math.round(top - 8 * unit - t * 10), unit, '#ff6b8b', 1 - t * 0.8);
  });
}

const STAR = ['.#.', '###', '.#.'];

/** 소리를 낼 때 음표 세 개가 머리 위로 떠오르며 사라진다. */
function drawNotes(centerX: number, top: number, now: number, unit: number): void {
  const colors = ['#7a5cff', '#ff6b8b', '#2fa8ff'];
  colors.forEach((color, i) => {
    const t = ((now / 1_100 + i / 3) % 1 + 1) % 1;
    drawGlyph(NOTE, Math.round(centerX + (i - 1) * 9 * unit + Math.sin(t * 6 + i) * 2 * unit - 2 * unit), Math.round(top - 4 * unit - t * 12 * unit), unit, color, 1 - t * 0.7);
  });
}

/** 미끄러질 때 바닥에 깔린 빙판과, 뒤로 흩날리는 얼음 조각. */
function drawIce(fig: { x0: number; x1: number }, groundY: number, flip: boolean, now: number, unit: number): void {
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = '#cfefff';
  ctx.fillRect(Math.round(fig.x0 - 6 * unit), Math.round(groundY - 2 * unit), Math.round(fig.x1 - fig.x0 + 12 * unit), Math.round(2 * unit));
  ctx.globalAlpha = 1;
  for (let i = 0; i < 3; i++) {
    const phase = ((now / 260 + i / 3) % 1 + 1) % 1;
    const x = flip ? fig.x1 + (2 + i * 5) * unit : fig.x0 - (2 + i * 5) * unit - 3 * unit;
    drawGlyph(STAR, Math.round(x), Math.round(groundY - (4 + (i % 2) * 4) * unit - phase * 3 * unit), unit, '#aeeaff', 1 - phase * 0.8);
  }
}

/** 전설 단계의 오라: 몸 둘레에서 금빛 반짝임이 깜빡인다. */
function drawAura(rect: { x: number; y: number; size: number }, now: number): void {
  for (let i = 0; i < 6; i++) {
    const phase = ((now / 900 + i / 6) % 1 + 1) % 1;
    const a = i * 1.05 + now / 2400;
    const x = rect.x + rect.size / 2 + Math.cos(a) * rect.size * 0.62;
    const y = rect.y + rect.size * 0.55 + Math.sin(a) * rect.size * 0.5;
    ctx.globalAlpha = Math.sin(phase * Math.PI);
    drawGlyph(STAR, Math.round(x), Math.round(y), 2, '#ffe27a');
  }
  ctx.globalAlpha = 1;
}

/** 전설 단계 오라 색(기본 금빛, 백호는 푸른 영기) */
const AURA_COLORS: Partial<Record<string, [string, string]>> = {
  whitetiger: ['#8fd4ff', '#e6f6ff'],
  whale: ['#8fd4ff', '#e6f6ff'],
  kraken: ['#b46ad0', '#f0b0e0'],
  seadragon: ['#3ac8c0', '#b8ece4'],
  leviathan: ['#e85a5a', '#ffd0d0'],
  hippocampus: ['#6fe0d8', '#ffffff'],
  aspidochelon: ['#8fd870', '#f0dfa0'],
  megalodon: ['#e85a5a', '#ffffff'],
  ammonite: ['#ffb040', '#ffe9b0'],
};

/**
 * 전설 단계의 오라: 몸 뒤에서 숨 쉬듯 커졌다 작아지는 빛무리와, 몸 둘레에서 불꽃처럼 피어올라 흩어지는 불씨.
 * 펫보다 먼저(뒤에) 그린다.
 */
function drawLegendAura(rect: { x: number; y: number; size: number }, speciesId: string, now: number): void {
  const [glow, spark] = AURA_COLORS[speciesId] ?? ['#ffc94a', '#fff3b0'];
  const cx = rect.x + rect.size / 2;
  const cy = rect.y + rect.size * 0.58;
  const pulse = 0.5 + 0.5 * Math.sin(now / 520);
  const radius = rect.size * (0.62 + 0.06 * pulse);
  const grad = ctx.createRadialGradient(cx, cy, rect.size * 0.12, cx, cy, radius);
  grad.addColorStop(0, `${glow}00`);
  grad.addColorStop(0.55, `${glow}${Math.round(64 + 34 * pulse).toString(16).padStart(2, '0')}`);
  grad.addColorStop(1, `${glow}00`);
  ctx.fillStyle = grad;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  // 땅에서 피어오르는 불씨(몸 둘레 양옆에서 위로 흩어진다)
  const dot = Math.max(2, Math.round(rect.size / 24));
  for (let i = 0; i < 16; i++) {
    const t = ((now / 1700 + i / 16) % 1 + 1) % 1;
    const side = i % 2 === 0 ? -1 : 1;
    const x = cx + side * (rect.size * 0.34 + ((i * 53) % 7) * (rect.size / 40)) + Math.sin(t * 7 + i) * rect.size * 0.05;
    const y = rect.y + rect.size * 0.95 - t * rect.size * 0.95;
    ctx.globalAlpha = Math.sin(t * Math.PI);
    ctx.fillStyle = i % 3 === 0 ? spark : glow;
    const d = t > 0.7 ? Math.max(1, dot - 1) : dot;
    ctx.fillRect(Math.round(x), Math.round(y), d, d);
  }
  ctx.globalAlpha = 1;
}

/** 기절해서 머리 위로 별 셋이 빙글빙글 돈다. */
function drawDizzy(centerX: number, top: number, now: number, unit: number): void {
  for (let i = 0; i < 3; i++) {
    const a = now / 260 + (i * Math.PI * 2) / 3;
    drawGlyph(STAR, Math.round(centerX - 4 + Math.cos(a) * 16), Math.round(top - 6 * unit + Math.sin(a) * 4), 2, '#ffd34a');
  }
}

/** 씻는 동안 거품이 몸 둘레에서 떠오른다. */
const BUBBLE_SMALL = ['.#.', '#.#', '.#.'];
const BUBBLE_LARGE = ['.###.', '#...#', '#..##', '#...#', '.###.'];
const FOAM = ['..###...###..', '.#####.#####.', '#############', '.###########.'];

/** 씻는 동안: 머리 위에 비누 거품이 수북하고, 몸 둘레에서 비누방울이 올라가며 터진다. */
function drawBubbles(rect: { x: number; y: number; size: number }, now: number, centerX: number, top: number, unit: number): void {
  const u = Math.max(1, unit); // 거품 더미
  const ub = Math.max(2, unit * 2); // 비누방울은 작은 화면에서도 보이게 크게
  for (let i = 0; i < 14; i++) {
    const t = ((now / 1300 + i / 14) % 1 + 1) % 1;
    const large = i % 3 === 0;
    const x = rect.x - rect.size * 0.25 + rect.size * 1.5 * (((i * 37) % 14) / 14) + Math.sin(t * 8 + i) * 3 * ub;
    const y = rect.y + rect.size - t * rect.size * 1.3;
    drawGlyph(large ? BUBBLE_LARGE : BUBBLE_SMALL, Math.round(x), Math.round(y), ub, '#4aa8e8', Math.sin(t * Math.PI));
  }
  // 머리 위 거품 더미(그림자 한 줄을 깔고 그 위에 하얀 거품)
  const fx = Math.round(centerX - (FOAM[0]!.length * u) / 2);
  const fy = Math.round(top - 3 * u + Math.sin(now / 160) * u);
  drawGlyph(FOAM, fx, fy + u, u, '#7cbfee');
  drawGlyph(FOAM, fx, fy, u, '#ffffff');
}

/** 더러운 펫 위로 냄새 줄이 피어오른다. */
function drawStink(centerX: number, top: number, now: number): void {
  for (let i = 0; i < 3; i++) {
    const t = ((now / 1300 + i / 3) % 1 + 1) % 1;
    const baseX = Math.round(centerX - 10 + i * 9);
    ctx.globalAlpha = 0.9 - t * 0.9;
    ctx.fillStyle = '#8fbf4a';
    for (let k = 0; k < 5; k++) ctx.fillRect(baseX + (k % 2 === 0 ? 0 : 2), Math.round(top - 4 - t * 12 - k * 2), 2, 2);
  }
  ctx.globalAlpha = 1;
}

/** 친구에게 맡겨져 여행 중: 펫이 있던 자리에 팻말이 서고, 비행기 뒤의 점선이 번갈아 켜진다. */
function drawAway(v: PetView, now: number): void {
  const scale = drawScale(v.stage, v.scale);
  const rect = petRect(v);
  const rows = signRows(effectPhaseAt(now));
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = SIGN_PALETTE[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(rect.x + x * scale, rect.y + y * scale, scale, scale);
    });
  });
  const b = boundsOf(rows);
  figure = b ? { x0: rect.x + b.x0 * scale, y0: rect.y + b.y0 * scale, x1: rect.x + (b.x1 + 1) * scale, y1: rect.y + (b.y1 + 1) * scale } : null;
}

/** 물에 잠긴 몸: 수면 아래 부분에만(이미 그려진 펫 픽셀 위에만) 물색을 덧칠한다. 투명한 곳은 그대로 두어 아래 물 창이 보인다. */
function tintSubmerged(w: WaterOverlay, now: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const left = Math.max(0, Math.floor(w.x0));
  const right = Math.min(canvas.width, Math.ceil(w.x1));
  for (let x = left; x < right; x += 4) {
    const top = w.line + waveHeight(x - w.x0, now);
    const depth = Math.max(1, w.bottom - w.line);
    // 깊을수록 진하게: 물 창의 몸통(수면 → 바닥 투명도)과 같은 값
    const grad = ctx.createLinearGradient(0, top, 0, top + depth);
    grad.addColorStop(0, `rgba(${WATER_RGB}, ${WATER_ALPHA.top})`);
    grad.addColorStop(1, `rgba(${WATER_RGB}, ${WATER_ALPHA.bottom})`);
    ctx.fillStyle = grad;
    ctx.fillRect(x, top, 4, Math.max(0, canvas.height - top));
  }
  ctx.restore();
}

/** 수면에 걸친 몸 둘레의 물결 무늬: 밝은 수면선과 퍼져 나가는 파문 */
function drawRipples(w: WaterOverlay, fig: { x0: number; x1: number; y0: number; y1: number }, now: number): void {
  if (fig.y1 <= w.line + 2 || fig.y0 >= w.bottom) return; // 물에 닿지 않았다
  const left = Math.max(Math.floor(fig.x0) - 14, Math.floor(w.x0));
  const right = Math.min(Math.ceil(fig.x1) + 14, Math.ceil(w.x1));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  for (let x = left; x < right; x += 4) {
    const y = Math.round(w.line + waveHeight(x - w.x0, now));
    ctx.fillRect(x, y - 1, 4, 2);
  }
  // 몸 양옆으로 번지는 파문(두 겹이 시간차를 두고 퍼진다)
  const cx = (fig.x0 + fig.x1) / 2;
  const half = (fig.x1 - fig.x0) / 2;
  for (const offset of [0, 0.5]) {
    const t = ((now / 1600 + offset) % 1 + 1) % 1;
    const rx = half + 4 + t * 16;
    ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - t) * 0.55})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, w.line + 1, rx, 3 + t * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function draw(now: number): void {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!view) return;
  if (view.away) {
    drawAway(view, now);
    return;
  }
  const scale = drawScale(view.stage, view.scale);
  const rect = petRect(view);
  const pose = resolvePose({ ...view, flies: canFly(view.speciesId, view.stage) }, now);
  const phase = effectPhaseAt(now);
  const rows = rowsFor(view, pose.frame, pose.eyesClosed, pose.orientation.flip, pose.orientation.quarter, phase);
  const sheet = sheetOf(view, phase);
  if (view.stage === 'legend') drawLegendAura(rect, view.speciesId, now);
  const cur = view;
  const specialIn = (layer: 'back' | 'front'): void => {
    if (pose.fx !== 'special') return;
    const age = Math.max(0, now - cur.since);
    drawSpecial(ctx, { speciesId: cur.speciesId, p: Math.min(1, age / SPECIAL_MS), age, rect, unit: scale, figure, flip: pose.orientation.flip }, layer);
  };
  specialIn('back');

  // 알은 걷는 대신 통통 튄다.
  const eggHop = view.stage === 'egg' && view.mode === 'walk' ? -Math.abs(Math.round(Math.sin(now / 120) * 2)) : 0;
  const offsetX = rect.x + pose.dx * scale;
  // 친구 펫이 다리에 매달리면 그 자리를 만들려고 펫을 위로 올린다(창은 같은 만큼 내려가 손 위치는 그대로다)
  const hangUp = view.mode === 'hang' && view.companion && view.surface !== 'wallL' && view.surface !== 'wallR' ? hangRoom(rect.size) : 0;
  // 물방울을 두르면 물방울 아래쪽이 창 밖으로 잘리지 않게 펫을 물방울 여백만큼 올린다
  const bubbleLift = view.waterBody === 'bubble' ? BUBBLE_PAD_CELLS * scale : 0;
  const offsetY = rect.y + (pose.dy + eggHop) * scale - hangUp - bubbleLift;

  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = sheet.palette[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(offsetX + x * scale, offsetY + y * scale, scale, scale);
    });
  });
  if (view.water) tintSubmerged(view.water, now);

  const b = boundsOf(rows);
  figure = b
    ? { x0: offsetX + b.x0 * scale, y0: offsetY + b.y0 * scale, x1: offsetX + (b.x1 + 1) * scale, y1: offsetY + (b.y1 + 1) * scale }
    : null;
  if (figure && view.waterBody === 'bubble') drawBubble(ctx, figure, BUBBLE_PAD_CELLS * scale, now);

  const centerX = rect.x + rect.size / 2 + pose.dx * scale;
  const top = figureTop(view) - bubbleLift;
  if (pose.zzz) drawZzz({ x: rect.x, y: top, size: rect.size }, now);
  if (pose.alert) drawAlert(centerX, top, Math.floor(now / 300) % 2 === 0 ? 0 : -2);
  if (pose.hearts) drawHearts(centerX, top, now, scale);
  if (pose.fx === 'notes') drawNotes(centerX, top, now, scale);
  specialIn('front');
  if (pose.fx === 'sparkle' && view.stage !== 'legend') drawAura({ x: offsetX, y: offsetY, size: rect.size }, now);
  if (pose.fx === 'ice' && figure) drawIce(figure, rect.y + rect.size, pose.orientation.flip, now, scale);
  if (pose.fx === 'leaf' && figure) {
    const front = pose.orientation.flip ? figure.x0 - 5 * scale - 1 : figure.x1 + 1;
    drawGlyph(LEAF, Math.round(front), Math.round(rect.y + rect.size - 5 * scale - 1), scale, '#4fae5a');
  }
  if (view.water && figure) drawRipples(view.water, figure, now);
  if (pose.dizzy) drawDizzy(centerX, top, now, scale);
  drawCompanion(view, pose, rect, scale, now);
  drawPropNear(view, pose, rect, scale, now);
  if (pose.bubbles) drawBubbles({ x: offsetX, y: offsetY, size: rect.size }, now, centerX, top, scale);
  if (view.dirty && !pose.bubbles) drawStink(centerX, top, now);
  if (pose.food && figure) {
    // 먹이는 바라보는 쪽(앞) 바닥에 놓는다.
    const front = pose.orientation.flip ? figure.x0 - 5 * scale - 1 : figure.x1 + 1;
    drawGlyph(BERRY, Math.round(front), Math.round(rect.y + rect.size - 5 * scale - 1), scale, '#e8504a');
  }
}

// ---- 친구 펫: 내 펫 뒤를 절반 크기로 따라다닌다 ----
/** 친구 펫의 가로 위치(내 펫 가운데에서 얼마나 떨어졌는지). 목표를 향해 천천히 따라온다. */
let companionX = 0;
let companionKey = '';

/** 2x2 로 뭉친 그림이라 절반 크기는 칸을 건너뛰어 그리면 된다(2x2 블록에서 먼저 보이는 색을 쓴다). */
function drawCompanion(v: PetView, pose: ReturnType<typeof resolvePose>, rect: { x: number; y: number; size: number }, scale: number, now: number): void {
  const c = v.companion;
  if (!c) return;
  // 바닥에서는 내 펫 뒤를 따라다니고, 벽을 타면 같은 벽에 붙어 같이 기어오르고, 마우스에 매달리면 옆에서 같이 매달린다.
  const onWall = v.surface === 'wallL' || v.surface === 'wallR';
  const hanging = v.mode === 'hang' && !onWall;
  const floor = !onWall && !hanging;
  const sheet = spriteSet(c.speciesId, c.stage, { variant: c.variant ?? 'default', accessory: c.accessory ?? 'none', neck: c.neck ?? 'none', effect: c.effect ?? 'none', effectPhase: effectPhaseAt(now) });
  const size = rect.size / 2;
  // 내 펫이 바라보는 쪽의 반대편(뒤)에 선다. 처음 나타날 때는 바로 그 자리에서 시작한다.
  const behind = pose.orientation.flip ? 1 : -1;
  const target = behind * (rect.size * 0.5 + size * 0.45);
  const key = `${c.speciesId}|${c.stage}`; // 모습이 바뀌어도 위치는 그대로 이어진다
  if (key !== companionKey) {
    companionKey = key;
    companionX = target;
  }
  companionX += (target - companionX) * 0.18;
  // 내 펫이 쓰다듬어 좋아하면 친구 펫도 같이 좋아서 통통 뛰고 하트를 띄운다
  const happy = pose.hearts;
  // 25초마다 3초 동안 친구 펫이 신나서 통통 뛰며 음표를 띄운다("안녕!")
  const greeting = now % 25_000 < 3_000 && v.mode === 'idle';
  const hop = v.mode === 'walk' ? -Math.abs(Math.round(Math.sin(now / 130 + 1) * 2)) : happy || greeting ? -Math.abs(Math.round(Math.sin(now / 110) * 3)) : 0;
  const cell = Math.max(1, scale);
  // 바닥: 내 펫 뒤 / 벽: 내 펫 등에 올라탄다(등은 벽 반대쪽을 향한다) / 매달리기: 내 펫의 뒷다리를 붙잡고 대롱대롱
  // (캔버스 아래가 잘리지 않게 몸이 캔버스 바닥에 닿도록 손 높이를 정한다)
  const body = figure ?? { x0: rect.x, y0: rect.y, x1: rect.x + rect.size, y1: rect.y + rect.size };
  const x0 = onWall
    ? Math.round(v.surface === 'wallL' ? body.x1 - 2 * cell : body.x0 - size + 2 * cell)
    : hanging
      ? Math.round((body.x0 + body.x1) / 2 - size / 2 + Math.sin(now / 520 + 1.3) * cell)
      : Math.round(rect.x + rect.size / 2 + companionX - size / 2);
  const y0 = onWall
    ? Math.round((body.y0 + body.y1) / 2 - size / 2)
    : hanging
      ? Math.round(Math.min(body.y1 - 3 * cell, WINDOW.height - size) + Math.abs(Math.sin(now / 520 + 1.3)) * cell)
      : WINDOW.height - size + hop * scale;
  // 걸을 때는 내 펫과 같은 방향을 보고, 가만히 있을 때는 내 펫 쪽을 마주 본다. 벽에서는 내 펫과 같은 자세로 돌려서 그린다.
  const faceFlip = floor && v.mode === 'idle' ? !pose.orientation.flip : pose.orientation.flip;
  const rows = orientRows(sheet.frames[pose.frame] ?? sheet.frames.idleA, faceFlip, pose.orientation.quarter);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      let ch = '.';
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const got = rows[y * 2 + dy]?.[x * 2 + dx];
        if (got && got !== '.') {
          ch = got;
          break;
        }
      }
      const color = ch === '.' ? undefined : sheet.palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x0 + x * cell, y0 + y * cell, cell, cell);
    }
  }
  if (!floor) return;
  // 친구가 낀 소품도 절반 크기로 친구 펫 곁에 둔다(친구 펫 뒤쪽 바닥, 떠 있는 소품은 머리 옆)
  if (c.prop && c.prop !== 'none') {
    const { w, h } = propSize(c.prop);
    const pw = Math.ceil(w / 2) * cell;
    const ph = Math.ceil(h / 2) * cell;
    const px0 = x0 + (behind > 0 ? size + 2 * cell : -pw - 2 * cell);
    const py0 = PROP_MOTION[c.prop] === 'float' ? y0 - ph * 0.4 + Math.sin(now / 450) * cell : WINDOW.height - ph;
    drawPropHalf(ctx, c.prop, px0, py0, cell, Math.floor(now / 420) % 2 === 0 ? 0 : 1);
  }
  // 내 펫이 졸면 친구 펫도 같이 존다
  if (pose.zzz) drawZzz({ x: x0, y: y0, size }, now);
  if (greeting && !happy) drawGlyph(NOTE, Math.round(x0 + size / 2 - 3 * cell), Math.round(y0 - 8 * cell - ((now / 300) % 1) * 4), cell, '#7a5cff');
  if (happy) drawHearts(x0 + size / 2, y0 + 2 * cell, now, Math.max(1, Math.floor(scale / 2) || 1));
}

// ---- 소품: 펫 앞에서 통통 튀거나(공·뼈다귀…) 머리 높이에서 둥실 떠 있다(풍선·나비…) ----
function drawPropNear(v: PetView, pose: ReturnType<typeof resolvePose>, rect: { x: number; size: number }, scale: number, now: number): void {
  const prop = v.prop;
  if (!prop || prop === 'none' || v.surface !== 'floor' || v.mode === 'hang') return;
  const { w, h } = propSize(prop);
  const frontSign = pose.orientation.flip ? -1 : 1;
  const centerX = rect.x + rect.size / 2;
  const motion = PROP_MOTION[prop];
  let x: number;
  let y: number;
  // 9초마다 3초 동안 "굴러가고 돌아온다"(펫이 툭 건드린 듯): 앞으로 나갔다 되돌아오며 통통 튄다. 쓰다듬어 좋아할 때는 크게 뛴다.
  const t = (now % 9000) - 6000;
  const kick = t > 0 ? Math.sin((t / 3000) * Math.PI) : 0;
  const joy = pose.hearts ? Math.abs(Math.sin(now / 120)) * 6 * scale : 0;
  if (motion === 'ground') {
    const bounce = v.mode === 'walk' ? Math.abs(Math.sin(now / 160)) * 4 * scale : Math.abs(Math.sin(now / 700)) * 2 * scale + kick * Math.abs(Math.sin(t / 3000 * Math.PI * 3)) * 6 * scale;
    x = centerX + frontSign * (rect.size * 0.5 + 2 * scale + kick * 20 * scale) - (frontSign < 0 ? w * scale : 0);
    y = WINDOW.height - h * scale - bounce - joy;
  } else {
    // 머리와 겹치지 않게 펫 옆(앞쪽 위)에 띄운다. 걸을 때는 바람에 뒤로 기울고, 좋아할 때는 높이 뜬다.
    const drift = v.mode === 'walk' ? -frontSign * 4 * scale : 0;
    x = centerX + frontSign * (rect.size * 0.62) + drift - (w * scale) / 2;
    y = figureTop(v) + rect.size * 0.1 - h * scale * 0.5 + Math.sin(now / 450) * 3 * scale - joy * 1.5;
  }
  // 소품은 조금씩 움직인다: 두 장을 번갈아(나비는 빠르게 팔랑)
  const period = prop === 'butterfly' ? 180 : prop === 'lantern' ? 260 : 420;
  drawProp(ctx, prop, x, y, scale, Math.floor(now / period) % 2 === 0 ? 0 : 1);
}

const statusEl = document.getElementById('status') as HTMLElement;
let statusTimer: number | undefined;

/** 상태 보기: 이름·단계, 레벨 배지(등급 색), 경험치, 그리고 막대 세 줄. 글자는 textContent 로만 넣는다. */
function showStatus(s: StatusBubble): void {
  const stName = document.getElementById('st-name') as HTMLElement;
  stName.textContent = s.name;
  // 사용자가 지어 준 이름은 번역하지 않는다(종 이름일 때만 영어 모드에서 번역).
  if (s.named) stName.setAttribute('data-no-translate', '');
  else stName.removeAttribute('data-no-translate');
  (document.getElementById('st-sub') as HTMLElement).textContent = s.sub;
  const lv = document.getElementById('st-lv') as HTMLElement;
  lv.textContent = `Lv.${s.level} ${s.tier.name}`;
  lv.style.setProperty('background', s.tier.color);
  lv.style.setProperty('color', s.tier.onColor);
  const box = document.getElementById('st-bars') as HTMLElement;
  box.textContent = '';
  for (const b of s.bars) {
    const row = document.createElement('div');
    row.className = 'row';
    const label = document.createElement('span');
    label.textContent = b.label;
    const bar = document.createElement('div');
    bar.className = 'bar';
    const fill = document.createElement('div');
    fill.className = `fill ${b.level}`;
    fill.style.setProperty('width', `${b.value}%`);
    if (b.color) fill.style.setProperty('background', b.color);
    bar.append(fill);
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = b.text;
    row.append(label, bar, num);
    row.dataset['kind'] = b.kind;
    box.append(row);
  }
  statusEl.hidden = false;
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    statusEl.hidden = true;
    anchorBubbles();
  }, STATUS_MS);
  anchorBubbles();
}

function showBubble(text: string): void {
  bubble.textContent = text;
  bubble.hidden = false;
  window.clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => {
    bubble.hidden = true;
  }, BUBBLE_MS);
}

/**
 * 말풍선들을 펫 머리 위에 쌓는다. 지식 말풍선이 펫 바로 위에 서고,
 * 한마디 말풍선(쓰다듬기·알림 등)은 지식 말풍선이 있으면 그 위에, 없으면 펫 바로 위에 선다.
 */
function anchorBubbles(): void {
  if (!view) return;
  const petTop = figureTop(view);
  const base = WINDOW.height - petTop + BUBBLE_GAP;
  tipEl.style.bottom = `${base}px`;
  noticeEl.style.bottom = `${base}px`;
  statusEl.style.bottom = `${base}px`;
  const lower = !tipEl.hidden ? tipEl : !noticeEl.hidden ? noticeEl : !statusEl.hidden ? statusEl : null;
  const above = lower ? WINDOW.height - lower.getBoundingClientRect().top + 8 : base;
  bubble.style.bottom = `${above}px`;
  document.documentElement.style.setProperty('--shift', `${view.bubbleShift}px`);
}

// ---- 찾은 문제 말풍선: 알릴 때 떠 있다가 사라지고, 펫에 마우스를 올리면 다시 나온다 ----
let notice: NoticeBubble | null = null;
let noticeTimer: number | undefined;
let hovering = false;

function hideNotice(): void {
  window.clearTimeout(noticeTimer);
  noticeEl.hidden = true;
  anchorBubbles();
}

/** 기억하는 문제가 있으면 말풍선을 띄운다. ms 가 있으면 그 시간 뒤에 거둔다. FE 지식 말풍선이 떠 있으면 양보한다. */
function showNotice(ms?: number): void {
  window.clearTimeout(noticeTimer);
  if (!notice || !tipEl.hidden) return;
  noticeEl.hidden = false;
  anchorBubbles();
  if (ms !== undefined) noticeTimer = window.setTimeout(hideNotice, ms);
}

function onNotice(message: NoticeMessage): void {
  notice = message.notice;
  if (!notice) {
    hideNotice();
    return;
  }
  // 글자는 textContent 로만 넣는다(HTML 로 해석하지 않는다).
  (document.getElementById('notice-title') as HTMLElement).textContent = notice.title;
  (document.getElementById('notice-where') as HTMLElement).textContent = notice.where;
  (document.getElementById('notice-fix') as HTMLElement).textContent = notice.fix;
  if (message.show) showNotice(hovering ? undefined : NOTICE_MS);
}

function hoverPet(on: boolean): void {
  if (on === hovering) return;
  hovering = on;
  if (on) showNotice(); // 마우스가 올라가 있는 동안은 계속 보여 준다
  else if (!noticeEl.hidden) showNotice(NOTICE_LEAVE_MS);
}

function showTip(tip: TipBubble | null): void {
  if (tip) hideNotice(); // 지식 말풍선이 우선이다
  if (!tip) {
    tipEl.hidden = true;
  } else {
    // 글자는 textContent 로만 넣는다(HTML 로 해석하지 않는다).
    (document.getElementById('tip-title') as HTMLElement).textContent = tip.title;
    (document.getElementById('tip-body') as HTMLElement).textContent = tip.body;
    // 코드는 접어 두었다가 `코드 보기`를 누르면 펼친다(말풍선이 너무 커지지 않게).
    const code = document.getElementById('tip-code') as HTMLElement;
    code.textContent = tip.code;
    code.hidden = true;
    const toggle = document.getElementById('tip-toggle') as HTMLElement;
    toggle.textContent = '코드 보기';
    toggle.hidden = tip.code.trim() === '';
    (document.getElementById('tip-ok') as HTMLElement).textContent = tip.xp > 0 ? `확인 (+${tip.xp})` : '확인';
    tipEl.hidden = false;
  }
  anchorBubbles();
}

function insideTip(x: number, y: number): boolean {
  if (tipEl.hidden) return false;
  const r = tipEl.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

/** 마우스에 매달려 있을 땐 클릭이 그대로 통과해야 하므로 펫이 입력을 받지 않는다. */
function acceptsInput(v: PetView): boolean {
  return v.mode !== 'hang';
}

function insidePet(x: number, y: number): boolean {
  if (!view || !acceptsInput(view)) return false;
  // 그려진 몸 영역(없으면 펫 칸 전체)을 기준으로 한다. 그래야 몸 둘레의 빈 곳은 클릭이 통과한다.
  const r = petRect(view);
  const box = figure ?? { x0: r.x, y0: r.y, x1: r.x + r.size, y1: r.y + r.size };
  return (
    x >= box.x0 - HIT_PADDING &&
    x <= box.x1 + HIT_PADDING &&
    y >= box.y0 - HIT_PADDING &&
    y <= box.y1 + HIT_PADDING
  );
}

// ---- 마우스: 펫 위에서만 클릭을 받고, 나머지는 아래 창으로 통과시킨다 ----
let interactive = false;
let pointer: { id: number; startX: number; startY: number; dragging: boolean } | null = null;

function setInteractive(value: boolean): void {
  if (value === interactive) return;
  interactive = value;
  window.petApi.setInteractive(value);
}

document.addEventListener('mousemove', (e) => {
  // 펫이나 지식 말풍선(확인 버튼) 위에서만 클릭을 받는다.
  const onPet = insidePet(e.clientX, e.clientY);
  hoverPet(onPet);
  if (!pointer) setInteractive(onPet || insideTip(e.clientX, e.clientY));
});

(document.getElementById('tip-toggle') as HTMLElement).addEventListener('click', (e) => {
  const code = document.getElementById('tip-code') as HTMLElement;
  code.hidden = !code.hidden;
  (e.currentTarget as HTMLElement).textContent = code.hidden ? '코드 보기' : '코드 접기';
  anchorBubbles(); // 말풍선이 커지거나 작아지면 한마디 말풍선 자리도 다시 잡는다
});

(document.getElementById('tip-ok') as HTMLElement).addEventListener('click', () => {
  window.petApi.tipConfirm();
  showTip(null);
  setInteractive(false);
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !insidePet(e.clientX, e.clientY)) return;
  // 누르기만 해서는 펫을 "잡은" 것으로 치지 않는다. 마우스가 실제로 움직여야 들어 올린다.
  // (눌렀다 떼는 순간 바로 들어 올렸다 놓으면, 공중이나 벽에 있던 펫이 클릭만으로 바닥에 떨어진다.)
  pointer = { id: e.pointerId, startX: e.screenX, startY: e.screenY, dragging: false };
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointer || pointer.id !== e.pointerId || pointer.dragging) return;
  if (Math.hypot(e.screenX - pointer.startX, e.screenY - pointer.startY) >= CLICK_MOVE_LIMIT) {
    pointer.dragging = true;
    window.petApi.drag('start');
  }
});

function endPointer(e: PointerEvent): void {
  if (!pointer || pointer.id !== e.pointerId) return;
  const moved = Math.hypot(e.screenX - pointer.startX, e.screenY - pointer.startY);
  const wasDragging = pointer.dragging;
  pointer = null;
  if (wasDragging) window.petApi.drag('end');
  if (!wasDragging && moved < CLICK_MOVE_LIMIT) {
    // 찾은 문제 말풍선이 떠 있을 때 펫을 누르면 쓰다듬기 대신 배움 카드가 열린다.
    if (!noticeEl.hidden) {
      window.petApi.openNotice();
      hideNotice();
    } else {
      void window.petApi.act('touch');
    }
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

document.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (insidePet(e.clientX, e.clientY)) window.petApi.contextMenu();
});

// ---- 시작 ----
window.petApi.onView((next) => {
  const moved = !view || view.stage !== next.stage || view.bubbleShift !== next.bubbleShift;
  view = next;
  if (moved) anchorBubbles();
  // 매달리기처럼 입력을 받지 않는 동작으로 바뀌면 바로 클릭 통과로 돌린다.
  if (interactive && !acceptsInput(next) && tipEl.hidden) setInteractive(false);
});
window.petApi.onSay((text) => {
  showBubble(text);
  anchorBubbles();
});
window.petApi.onTip(showTip);
window.petApi.onStatus(showStatus);
window.petApi.onNotice(onNotice);

void window.petApi.getView().then((initial) => {
  view = initial;
  anchorBubbles();
  draw(Date.now());
  window.__petReady = true;
});
window.setInterval(() => draw(Date.now()), 50);

// 한/영: 시작할 때 언어를 받아 말풍선 틀(제목·버튼)을 번역하고, 설정에서 바꾸면 바로 따라간다.
void startUiLocalization(window.petApi.lang?.bind(window.petApi));
window.petApi.onLang?.((lang) => {
  setUiLang(lang);
  localize();
});
