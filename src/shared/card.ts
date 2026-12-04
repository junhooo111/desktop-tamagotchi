/**
 * 프로필 카드: 내가 키운 펫이 작은 장면(마을·도시·크리스마스·숲)을 돌아다니는 움직이는 SVG.
 * GitHub 프로필 README 에 <img> 로 걸면 CSS 애니메이션이 그대로 재생된다(자바스크립트는 쓰지 않는다).
 *
 * 펫은 앱에서와 같은 크기(32px)다. 장면마다 하루가 다르다(card-scenes.ts): 계단 오르기·신호등 기다리기·눈사람 곁에 앉기·통나무 넘기 등을 하고,
 * 그 사이에 이 동물만의 고유 행동(card-signature.ts: 토끼는 통통 뛰고 고양이는 덮치고 펭귄은 배로 미끄러진다…)도 한다.
 * 카드 아래에는 레벨·경험치와 도감·업적 같은 기록이 한 줄로 붙는다.
 * 그림은 앱과 같은 프레임이고, 내 색 변형과 장식(리본·왕관 등)이 그대로 들어간다.
 * 카드는 서버에 저장된 모습이다(앱이 올릴 때마다 바뀐다).
 *
 * 순수 함수라서 시계·파일·화면 없이 테스트한다. 파일 저장은 main(메뉴)과 scripts/export-card.mjs 가 맡는다.
 * 글자는 영문 대문자·숫자만 쓴다(<img> 로 불러온 SVG 는 웹폰트를 못 쓰고, 한글 글꼴은 보는 사람 PC 에 달려 있다).
 */
import { buildCodex, emptyGrowth, type CodexView } from './growth.js';
import { levelOf, levelTier, stageOf, xpForLevel, type Stage } from './pet.js';
import type { PetState } from './pet.js';
import { spriteSet, type PetStyle, type SpeciesId } from './species.js';
import { PROP_COLORS, PROP_MOTION, propFrames, type Prop } from './art/props.js';
import type { FrameName } from './art/frames.js';
import { signaturesOf } from './signatures.js';
import { signaturePlan, type Beat, type SigFx } from './card-signature.js';
import { CELL, DEFAULT_BACKGROUND, GROUND, H, MARGIN, START_X, STRIP_Y, W, rect, sceneOf, spriteRects, type CardBackground, type Pt, type Step } from './card-scenes.js';

export interface CardInput {
  pet: PetState;
  style: PetStyle;
  /** 도감·업적 같은 기록. 없으면 기록 없는 상태로 그린다. */
  codex?: CodexView;
  /** 펫 이름. 있으면 종 이름 대신 크게 보여 준다. */
  name?: string;
  /** 보여 줄 단계(꾸미기에서 지나온 단계로 되돌렸을 때). 없으면 지금 단계. */
  stage?: Stage;
  /** 펫 곁을 따라다니는 소품 */
  prop?: Prop;
  /** 카드 배경(없으면 기본 밤 마을) */
  background?: CardBackground;
}

/** 지금 레벨 안에서의 경험치 진행: into/need. 레벨 곡선은 pet.ts 의 levelOf·xpForLevel 을 따른다. */
export function xpProgress(xp: number): {
  level: number;
  into: number;
  need: number;
} {
  const level = levelOf(xp);
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, into: Math.max(0, xp - base), need: next - base };
}

const SPEED = 45; // 걷는 속도(px/초)

const COLORS = {
  bg: '#232640',
  line: '#6d28d9',
  accent: '#ffd166',
  violet: '#a78bfa',
  mute: '#9aa0c8',
  chip: '#2b2f55',
  white: '#e8eaff',
};

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 글자 폭 어림값(px): 영문·숫자는 폭 0.62em, 한글 등 넓은 글자는 1em */
const textWidth = (s: string, size: number): number => Array.from(s).reduce((sum, ch) => sum + ((ch.codePointAt(0) ?? 0) > 0x2e80 ? size : size * 0.62), 0);

const pct = (n: number): string => `${Math.round(n * 100) / 100}%`;

/** 구간 [from, to](한 바퀴의 %)에서만 보이게 하는 keyframes */
function visibleBetween(name: string, from: number, to: number): string {
  const frames = [`0%{opacity:${from === 0 ? 1 : 0}}`];
  if (from > 0) frames.push(`${pct(from - 0.01)}{opacity:0}`, `${pct(from)}{opacity:1}`);
  if (to < 100) frames.push(`${pct(to)}{opacity:1}`, `${pct(to + 0.01)}{opacity:0}`, '100%{opacity:0}');
  else frames.push('100%{opacity:1}');
  return `@keyframes ${name}{${frames.join('')}}`;
}

interface Key {
  t: number;
  x: number;
  y: number;
}

/** 구간 동안만 보이고 시각마다 위치(translate)가 정해진 keyframes */
function trackKeyframes(name: string, keys: readonly Key[], loopSec: number): string {
  const frames = keys.map((k) => ({ at: (k.t / loopSec) * 100, x: k.x, y: k.y }));
  const first = frames[0] as { at: number };
  const last = frames[frames.length - 1] as { at: number };
  const out: string[] = [];
  if (first.at > 0) out.push('0%{opacity:0}', `${pct(first.at - 0.01)}{opacity:0}`);
  for (const f of frames) out.push(`${pct(f.at)}{opacity:1;transform:translate(${Math.round(f.x * 100) / 100}px,${Math.round(f.y * 100) / 100}px)}`);
  if (last.at < 100) out.push(`${pct(last.at + 0.01)}{opacity:0}`, '100%{opacity:0}');
  return `@keyframes ${name}{${out.join('')}}`;
}

const length = (pts: readonly Pt[]): number => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - (pts[i] as Pt)[0], p[1] - (pts[i] as Pt)[1]), 0);

// ---- 곁에 붙는 작은 효과(앞을 보는 그림 칸 기준 좌표. 몸이 뒤집히면 같이 뒤집힌다) ----

const note = (x: number, y: number, c: string): string => rect(x + 2, y, 1, 6, c) + rect(x, y + 5, 3, 2, c) + rect(x + 2, y, 3, 1, c);
const spark = (x: number, y: number, c: string, cls: string): string => `<g class="${cls}">${rect(x, y - 2, 1, 5, c)}${rect(x - 2, y, 5, 1, c)}</g>`;

function fxArt(fx: SigFx): string {
  switch (fx) {
    case 'notes':
      return `<g class="fxup">${note(22, -2, '#ffd166')}</g><g class="fxup2">${note(28, -9, '#a78bfa')}</g>`;
    case 'berry':
      return `<g class="fxb">${rect(27, 17, 3, 3, '#e05a6a')}${rect(28, 16, 1, 1, '#6bd36b')}</g>`;
    case 'leaf':
      return `<g class="fxb">${rect(27, 17, 4, 2, '#6bd36b')}${rect(28, 16, 2, 1, '#3fa05a')}</g>`;
    case 'sparkle':
      return spark(3, 6, '#ffd166', 'tw1') + spark(29, 3, '#fff6c0', 'tw2') + spark(16, -3, '#ffd166', 'tw1');
    case 'waves':
      return `<g class="wv">${rect(-6, 30, 44, 3, '#2c5f8f')}${rect(2, 30, 9, 1, '#9fd0ff')}${rect(17, 31, 11, 1, '#9fd0ff')}</g>`;
    case 'fire':
      return `<g class="fxf">${rect(30, 10, 5, 4, '#ffe066')}${rect(35, 9, 5, 5, '#ffb02e')}${rect(40, 8, 5, 6, '#ff7a2a')}${rect(45, 8, 4, 5, '#e0432a')}${rect(50, 9, 3, 3, '#a22a24')}</g>`;
    case 'fireball':
      return `<g class="fxshot">${rect(34, 8, 8, 8, '#e0432a')}${rect(35, 9, 6, 6, '#ffb02e')}${rect(37, 11, 3, 3, '#fff7c2')}${rect(30, 11, 4, 3, '#ff7a2a')}</g>`;
    case 'rainbow':
      return ['#ff5d6c', '#ff9f43', '#ffe066', '#6bd36b', '#4fc3f7', '#6c7bff', '#b57cf5'].map((c, i) => `<path d="M${-4 + i * 1.5} 30 A${20 - i * 1.5} ${19 - i * 1.5} 0 0 1 ${36 - i * 1.5} 30" fill="none" stroke="${c}" stroke-width="1.6"/>`).join('') + spark(6, 4, '#ffffff', 'tw1') + spark(28, 2, '#fff3b0', 'tw2');
    case 'foxfire':
      return `<g class="tw1">${rect(-4, 8, 4, 4, '#7d6bff')}${rect(-3, 9, 2, 2, '#f3e9ff')}</g><g class="tw2">${rect(34, 4, 4, 4, '#7d6bff')}${rect(35, 5, 2, 2, '#f3e9ff')}</g><g class="tw1">${rect(36, 20, 4, 4, '#7d6bff')}${rect(37, 21, 2, 2, '#f3e9ff')}</g>`;
    case 'wind':
      return `<g class="fxshot">${rect(30, 6, 12, 1, '#ffffff')}${rect(33, 12, 16, 1, '#cfe9ff')}${rect(30, 18, 10, 1, '#ffffff')}${rect(36, 15, 3, 2, '#c9a15a')}</g>`;
    case 'bolt':
      return `<g class="tw1"><path d="M34 -14 L30 -2 L36 -2 L31 14 L35 14 L28 30" fill="none" stroke="#7fd0ff" stroke-width="2.4"/><path d="M34 -14 L30 -2 L36 -2 L31 14 L35 14 L28 30" fill="none" stroke="#ffffff" stroke-width="1"/></g>`;
    case 'roar':
      return `<g class="fxshot">${['M31 4 Q35 12 31 20', 'M36 1 Q42 12 36 23', 'M41 -2 Q49 12 41 26'].map((d) => `<path d="${d}" fill="none" stroke="#bfe8ff" stroke-width="1.6"/>`).join('')}</g>`;
    case 'shield':
      return `<path d="M-4 31 A22 24 0 0 1 36 31 Z" fill="#7fd0ff" fill-opacity=".22" stroke="#bfe8ff" stroke-width="1.6"/>` + spark(30, 6, '#e6f6ff', 'tw1');
    case 'light':
      return `<g class="tw1">${rect(2, -14, 28, 45, '#ffe27a')}</g><g class="tw2">${rect(8, -14, 16, 45, '#fff6c0')}</g>`;
    case 'song':
      return `<g class="fxshot">${['M31 6 Q36 14 31 22', 'M36 3 Q43 14 36 25'].map((d, i) => `<path d="${d}" fill="none" stroke="${i ? '#ffd34a' : '#cdeeff'}" stroke-width="1.6"/>`).join('')}</g><g class="fxup">${rect(13, -3, 2, 3, '#cdeeff')}${rect(11, -7, 2, 2, '#8fd4ff')}${rect(16, -6, 2, 2, '#cdeeff')}</g>`;
    case 'vortex':
      return `<g class="wv"><ellipse cx="16" cy="30" rx="19" ry="4" fill="none" stroke="#b46ad0" stroke-width="1.6"/><ellipse cx="16" cy="30" rx="12" ry="2.6" fill="none" stroke="#f0b0e0" stroke-width="1.2"/></g>` + spark(4, 20, '#f0b0e0', 'tw1') + spark(29, 14, '#b46ad0', 'tw2');
    case 'wave':
      return `<g class="wv"><path d="M-8 33 Q0 19 8 25 T24 23 T40 20 V33 Z" fill="#4fa8e8" fill-opacity=".55"/>${rect(-2, 22, 4, 2, '#ffffff')}${rect(10, 22, 5, 2, '#e6f6ff')}${rect(24, 20, 5, 2, '#ffffff')}</g>`;
    case 'splash':
      return `<ellipse cx="16" cy="30" rx="17" ry="3" fill="none" stroke="#e6f6ff" stroke-width="1.4"/><g class="fxup">${rect(4, 22, 2, 3, '#cdeeff')}${rect(26, 20, 2, 3, '#8fd4ff')}${rect(15, 18, 2, 3, '#ffffff')}</g>` + spark(30, 8, '#ffffff', 'tw1');
    case 'storm':
      return `<g class="tw1"><path d="M30 -14 L26 -2 L32 -2 L27 14" fill="none" stroke="#ff6a6a" stroke-width="2.4"/><path d="M30 -14 L26 -2 L32 -2 L27 14" fill="none" stroke="#ffffff" stroke-width="1"/></g><g class="tw2"><path d="M6 -12 L3 0 L8 0 L4 12" fill="none" stroke="#ff6a6a" stroke-width="2"/></g>${rect(-2, -16, 36, 4, '#3a3f5a')}`;
    case 'bubbles':
      return `<g class="fxup">${[[4, 20, '#ff9fd0'], [27, 16, '#9fe8ff'], [14, 8, '#ffe9a0'], [22, 24, '#b8ffd0']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="none" stroke="${c}" stroke-width="1.2"/>`).join('')}</g>`;
    case 'geyser':
      return `<g class="fxup">${rect(-2, 8, 4, 22, '#8fd4ff')}${rect(-1, 6, 2, 3, '#ffffff')}${rect(30, 8, 4, 22, '#8fd4ff')}${rect(31, 6, 2, 3, '#ffffff')}</g>`;
    case 'chomp':
      return `<g class="fxshot">${[0, 1, 2].map((i) => `<path d="M${30 + i * 5} 6 l2.5 6 l2.5 -6 Z" fill="#ffffff"/><path d="M${30 + i * 5} 22 l2.5 -6 l2.5 6 Z" fill="#ffffff"/>`).join('')}</g>`;
    case 'spiral':
      return `<g class="tw1"><path d="M16 15 Q22 9 28 15 Q22 27 10 21 Q4 9 18 5" fill="none" stroke="#ffd34a" stroke-width="1.8"/></g>` + spark(30, 4, '#fff3b0', 'tw2');
    case 'dust':
      return `<g class="fxdust">${rect(-4, 29, 2, 2, '#9aa0c8')}${rect(-9, 27, 2, 2, '#9aa0c8')}${rect(-2, 25, 2, 2, '#9aa0c8')}</g>`;
  }
}

const SHARED_CSS = [
  // 걷기 프레임: 0.6초에 4장
  ...[0, 1, 2, 3].map((i) => `.wk${i}{animation:on4 0.6s step-end infinite;animation-delay:${(i * 0.15).toFixed(2)}s}`),
  '@keyframes on4{0%{opacity:1}25%{opacity:0}100%{opacity:0}}',
  '@keyframes on2{0%{opacity:1}50%{opacity:0}100%{opacity:0}}',
  '.pr0{animation:on2 0.8s step-end infinite}.pr1{animation:on2 0.8s step-end infinite;animation-delay:0.4s}',
  '.zz{animation:zfloat 2.4s ease-in-out infinite}.zz2{animation-delay:1.2s}',
  '@keyframes zfloat{0%{opacity:0;transform:translate(0,0)}30%{opacity:1}100%{opacity:0;transform:translate(7px,-14px)}}',
  // 반짝임·창문 깜빡임
  '.tw1{animation:tw 2.4s step-end infinite}.tw2{animation:tw 3.1s step-end infinite}@keyframes tw{0%{opacity:1}50%{opacity:.25}100%{opacity:1}}',
  // 고유 행동의 곁 효과
  '.fxup{animation:fxup 1.5s ease-out infinite}.fxup2{animation:fxup 1.5s ease-out infinite;animation-delay:.75s}',
  '@keyframes fxup{0%{opacity:0;transform:translate(0,6px)}30%{opacity:1}100%{opacity:0;transform:translate(0,-8px)}}',
  '.fxf{animation:on2 0.3s step-end infinite}.fxshot{animation:fxshot 0.9s ease-out infinite}@keyframes fxshot{0%{opacity:0;transform:translate(-6px,0)}30%{opacity:1}100%{opacity:0;transform:translate(10px,0)}}',
  '.fxb{animation:on2 0.4s step-end infinite}',
  '.fxdust{animation:fxdust 0.8s ease-out infinite}@keyframes fxdust{0%{opacity:1;transform:translate(0,0)}100%{opacity:0;transform:translate(-6px,-3px)}}',
  '.wv{animation:wv 1.2s step-end infinite}@keyframes wv{0%{transform:translate(0,0)}50%{transform:translate(2px,0)}}',
  '.shk{animation:shk .16s step-end infinite}@keyframes shk{0%{transform:translate(-1px,0)}50%{transform:translate(1px,0)}}',
  '.bob{animation:bob 1.2s ease-in-out infinite}@keyframes bob{0%,100%{transform:translate(0,0)}50%{transform:translate(0,-3px)}}',
  // 움직임을 줄이는 설정이면 멈춘 채 출발 자리에 서 있다
  '@media (prefers-reduced-motion:reduce){*{animation:none!important}.still{opacity:1!important}}',
].join('');

/** 한 단계가 한 바퀴 안에서 차지하는 시간(초) */
interface Slot {
  step: Step;
  start: number;
  dur: number;
}

export function renderProfileCard(input: CardInput): string {
  const { pet, style } = input;
  const codex = input.codex ?? buildCodex(emptyGrowth(), { tipsSeen: 0 }, 0);
  const stage = input.stage ?? stageOf(pet);
  const set = spriteSet(pet.speciesId as SpeciesId, stage, style);
  const level = levelOf(pet.xp);
  const prog = xpProgress(pet.xp);
  const tier = levelTier(level);
  const name = input.name?.trim() ?? '';
  const scene = sceneOf(input.background ?? DEFAULT_BACKGROUND);
  const label = `${name ? `${name}, ` : ''}${pet.speciesId} ${stage}, level ${level}, ${scene.label}`;
  const sigs = signaturesOf(pet.speciesId as SpeciesId, stage);

  // ---- 한 바퀴의 시간표: 고유 행동이 끝나면 제자리로 걸어 돌아오는 걸음을 끼워 넣는다 ----
  const slots: Slot[] = [];
  let t = 0;
  const push = (step: Step, dur: number): void => {
    slots.push({ step, start: t, dur });
    t += dur;
  };
  for (const step of scene.steps) {
    if (step.k === 'walk') push(step, length(step.pts) / SPEED);
    else if (step.k === 'sig') {
      if (sigs.length === 0) continue;
      const plan = signaturePlan(sigs[step.i % sigs.length] as (typeof sigs)[number], pet.speciesId);
      push(step, plan.sec);
      const dir = step.dir ?? 1;
      const off = Math.max(...plan.beats.map((b) => Math.abs(b.move?.dx1 ?? 0))) * dir;
      if (Math.abs(off) > 2) push({ k: 'walk', pts: [[step.at[0] + off, step.at[1]], step.at] }, Math.abs(off) / SPEED);
    } else push(step, step.sec);
  }
  const loop = Math.max(1, Math.round(t * 10) / 10);
  const p = (sec: number): number => (sec / loop) * 100;
  const tagRange = (tag: string): { from: number; to: number } | null => {
    const hit = slots.filter((s) => s.step.tag === tag);
    return hit.length === 0 ? null : { from: (hit[0] as Slot).start, to: (hit[hit.length - 1] as Slot).start + (hit[hit.length - 1] as Slot).dur };
  };

  // ---- 그림 정의: 쓰는 프레임만 한 번씩 ----
  const used = new Set<FrameName>(['idleA', 'idleB', 'walk1', 'walk2', 'walk3', 'walk4', 'sitA', 'sitB', 'sleepA', 'sleepB']);
  const plans = slots.flatMap((s) => (s.step.k === 'sig' ? [signaturePlan(sigs[s.step.i % sigs.length] as (typeof sigs)[number], pet.speciesId)] : []));
  for (const plan of plans) for (const b of plan.beats) for (const f of b.frames) used.add(f);
  const prop = input.prop && input.prop !== 'none' ? input.prop : null;
  const propSet = prop ? propFrames(prop) : [];
  const propH = propSet[0]?.length ?? 0;
  const propW = propSet[0]?.[0]?.length ?? 0;
  const defs = [
    ...propSet.map((rows, i) => `<g id="p${i + 1}">${spriteRects(rows, prop ? PROP_COLORS[prop as Exclude<Prop, 'none'>] : {})}</g>`),
    ...[...used].map((n) => `<g id="f_${n}">${spriteRects(set.frames[n], set.palette)}</g>`),
  ].join('');

  /** 소품(두 장을 번갈아 보여 준다). x 는 그림 칸 기준 가로 자리, 땅 소품은 발 높이, 뜨는 소품은 머리 옆 */
  const propAt = (flipped: boolean): string =>
    prop
      ? `<g transform="translate(${flipped ? 4 - propW : CELL - 4},${PROP_MOTION[prop] === 'float' ? 4 : CELL - propH})"><use class="pr0" href="#p1" opacity="0"/><use class="pr1" href="#p2" opacity="0"/></g>`
      : '';
  const flipAttr = (flipped: boolean): string => (flipped ? ` transform="translate(${CELL},0) scale(-1,1)"` : '');

  const css: string[] = [SHARED_CSS, scene.css];
  const alt = new Set<number>();
  /** 두 장이면 번갈아, 한 장이면 그대로 */
  const altFrames = (names: readonly FrameName[], period: number): string => {
    if (names.length === 1) return `<use href="#f_${names[0]}"/>`;
    const key = Math.round(period * 10);
    if (!alt.has(key)) {
      alt.add(key);
      css.push(`.a${key}_0{animation:on2 ${period}s step-end infinite}.a${key}_1{animation:on2 ${period}s step-end infinite;animation-delay:${(period / 2).toFixed(2)}s}`);
    }
    return names.map((n, i) => `<use class="a${key}_${i % 2}" href="#f_${n}" opacity="0"/>`).join('');
  };
  const walkFrames = (): string => [0, 1, 2, 3].map((i) => `<use class="wk${i}" href="#f_walk${i + 1}" opacity="0"/>`).join('');
  const standY = (at: Pt): number => GROUND - 31 - at[1];

  const petSvg: string[] = [];
  slots.forEach((s, i) => {
    const step = s.step;
    const cls = `p${i}`;
    css.push(`.${cls}{opacity:0;animation:${cls}k ${loop}s linear infinite}`);
    if (step.k === 'walk') {
      const flipped = (step.pts[step.pts.length - 1] as Pt)[0] < (step.pts[0] as Pt)[0];
      let at = s.start;
      const keys = step.pts.map((q, j) => {
        if (j > 0) at += Math.hypot(q[0] - (step.pts[j - 1] as Pt)[0], q[1] - (step.pts[j - 1] as Pt)[1]) / SPEED;
        return { t: at, x: q[0], y: -q[1] };
      });
      css.push(trackKeyframes(`${cls}k`, keys, loop));
      petSvg.push(`<g transform="translate(0,${GROUND - 31})"><g class="${cls}"><g${flipAttr(flipped)}>${walkFrames()}</g>${propAt(flipped)}</g></g>`);
    } else if (step.k === 'hide') {
      css.push(visibleBetween(`${cls}k`, p(s.start), p(s.start + s.dur)));
    } else if (step.k === 'sit' || step.k === 'sleep' || step.k === 'idle') {
      css.push(visibleBetween(`${cls}k`, p(s.start), p(s.start + s.dur)));
      const names: FrameName[] = step.k === 'sit' ? ['sitA', 'sitB'] : step.k === 'sleep' ? ['sleepA', 'sleepB'] : ['idleA', 'idleB'];
      const zs = step.k === 'sleep' ? `<text class="zz" x="${CELL - 6}" y="12" font-size="9" font-weight="700" fill="${COLORS.violet}">Z</text><text class="zz zz2" x="${CELL}" y="4" font-size="7" font-weight="700" fill="${COLORS.violet}">z</text>` : '';
      petSvg.push(`<g transform="translate(${step.at[0]},${standY(step.at)})"><g class="${cls}"><g${flipAttr(!!step.flip)}>${altFrames(names, step.k === 'sleep' ? 2.4 : 1.2)}</g>${propAt(!!step.flip)}${zs}</g></g>`);
    } else if (step.k === 'sig') {
      // 고유 행동: 장면(beat)마다 따로 보이고, 필요하면 움직인다
      const plan = signaturePlan(sigs[step.i % sigs.length] as (typeof sigs)[number], pet.speciesId);
      const dir = step.dir ?? 1;
      const beatSvg = plan.beats.map((b: Beat, k) => {
        const bc = `${cls}_${k}`;
        const b0 = s.start + b.from * s.dur;
        const b1 = s.start + b.to * s.dur;
        css.push(`.${bc}{opacity:0;animation:${bc}k ${loop}s linear infinite}`);
        if (b.move) css.push(trackKeyframes(`${bc}k`, [{ t: b0, x: b.move.dx0 * dir, y: b.move.dy0 }, { t: b1, x: b.move.dx1 * dir, y: b.move.dy1 }], loop));
        else css.push(visibleBetween(`${bc}k`, p(b0), p(b1)));
        const flipped = (dir === -1) !== !!b.flip;
        let body = `<g${flipAttr(flipped)}>${altFrames(b.frames, 0.8)}${b.fx ? fxArt(b.fx) : ''}</g>${propAt(flipped)}`;
        if (b.bob) body = `<g class="bob">${body}</g>`;
        if (b.shake) body = `<g class="shk">${body}</g>`;
        return `<g class="${bc}">${body}</g>`;
      });
      petSvg.push(`<g transform="translate(${step.at[0]},${standY(step.at)})">${beatSvg.join('')}</g>`);
    }
  });

  // ---- 장면 효과(창문 불·자동차·신호등…): 단계 이름의 시간에 맞춰 켠다 ----
  const overlaySvg = scene.overlays.flatMap((o, i) => {
    const a = tagRange(o.from);
    const b = tagRange(o.to);
    if (!a || !b) return [];
    const cls = `ov${i}`;
    css.push(`.${cls}{opacity:0;animation:${cls}k ${loop}s linear infinite}`);
    if (o.slide) {
      css.push(trackKeyframes(`${cls}k`, [{ t: a.from, x: o.slide[0], y: o.slide[1] }, { t: b.to, x: o.slide[2], y: o.slide[3] }], loop));
    } else css.push(visibleBetween(`${cls}k`, p(a.from), p(b.to)));
    return [`<g class="${cls}">${o.svg}</g>`];
  });

  // 움직임을 줄이는 설정일 때 보이는 한 컷
  const still = `<g class="still" opacity="0" transform="translate(${START_X},${standY([START_X, 0])})"><use href="#f_idleA"/>${propAt(false)}</g>`;

  // ---- 아래 정보줄 ----
  const chips: [string, string][] = [
    ['STREAK', `${codex.streak.current}D`],
    ['CODEX', `${codex.rulesLearned}/${codex.rulesTotal}`],
    ['BADGES', `${codex.achievements.filter((a) => a.unlocked).length}/${codex.achievements.length}`],
    ['FIXED', String(codex.counters.fixes)],
    ['QUIZ', String(codex.counters.quizCorrect)],
    ['TIPS', `${codex.tipsSeen}/${codex.tipsTotal}`],
  ];
  const chipW = 58;
  const chipGap = (W - 2 * MARGIN - chips.length * chipW) / (chips.length - 1);
  const chipY = STRIP_Y + 34;
  const chipsSvg = chips
    .map(([k, v], i) => {
      const x = MARGIN + i * (chipW + chipGap);
      return [
        rect(Math.round(x), chipY, chipW, 30, COLORS.chip),
        `<text x="${Math.round(x + chipW / 2)}" y="${chipY + 11}" text-anchor="middle" font-size="8" fill="${COLORS.mute}">${k}</text>`,
        `<text x="${Math.round(x + chipW / 2)}" y="${chipY + 25}" text-anchor="middle" font-size="13" font-weight="700" fill="${COLORS.white}">${esc(v)}</text>`,
      ].join('');
    })
    .join('');
  const barX = 236;
  const barW = W - MARGIN - barX - 52;
  const fill = Math.round((barW * Math.min(1, prog.into / prog.need)) / 2) * 2;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="img" aria-label="${esc(label)}" font-family="'Courier New', Consolas, 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', monospace">`,
    `<title>${esc(label)}</title>`,
    `<style>${css.join('')}</style>`,
    `<defs>${defs}</defs>`,
    rect(0, 0, W, H, COLORS.bg),
    rect(0, 0, W, STRIP_Y, scene.bg),
    scene.art,
    petSvg.join(''),
    overlaySvg.join(''),
    still,
    // 정보줄
    rect(0, STRIP_Y, W, 2, COLORS.line),
    rect(MARGIN, STRIP_Y + 12, 8, 8, COLORS.accent),
    `<text x="${MARGIN + 14}" y="${STRIP_Y + 20}" font-size="13" font-weight="700" fill="${COLORS.accent}">${esc(name || pet.speciesId.toUpperCase())}</text>`,
    `<text x="${MARGIN + 14 + textWidth(name || pet.speciesId.toUpperCase(), 13) + 8}" y="${STRIP_Y + 20}" font-size="11" fill="${COLORS.mute}">${esc((name ? `${pet.speciesId} ${stage}` : stage).toUpperCase())}</text>`,
    `<text x="${barX - 8}" y="${STRIP_Y + 20}" text-anchor="end" font-size="13" font-weight="700" fill="${tier.color}">LV ${level}</text>`,
    rect(barX, STRIP_Y + 12, barW, 8, COLORS.chip),
    rect(barX, STRIP_Y + 12, Math.max(2, fill), 8, tier.color),
    `<text x="${barX + barW + 6}" y="${STRIP_Y + 20}" font-size="9" fill="${COLORS.mute}">${prog.into}/${prog.need}</text>`,
    chipsSvg,
    `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" fill="none" stroke="${COLORS.line}" stroke-width="4"/>`,
    `</svg>`,
  ].join('\n');
}
