/**
 * 조합·성장 창에서 동물과 꾸미기를 그리는 도구.
 * 꾸미기는 "지금 키우는 동물이 그것만 입은 모습"으로 보여 준다(옷장 칸과 같은 방식). 소품은 소품만 그린다.
 */
import { spriteSet, type Accessory, type SpeciesId, type Variant } from '../shared/species.js';
import type { Effect, Neck } from '../shared/art/extras.js';
import type { Prop } from '../shared/art/props.js';
import { paintProp } from './prop-draw.js';

export type DrawStage = 'baby' | 'adult' | 'legend';

/** 알(egg)은 새끼 모습으로 보여 준다 */
export const drawStageOf = (stage: string): DrawStage => (stage === 'adult' || stage === 'legend' ? stage : 'baby');

/** 칸 크기에 맞게 배율을 정해 동물을 그린다(32×32 그림을 캔버스 크기로 키운다). */
export function drawPet(canvas: HTMLCanvasElement, speciesId: SpeciesId, stage: DrawStage, outfit?: { variant?: Variant; accessory?: Accessory; neck?: Neck; effect?: Effect }): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.width / 32;
  const set = spriteSet(speciesId, stage, { variant: outfit?.variant ?? 'default', accessory: outfit?.accessory ?? 'none', neck: outfit?.neck ?? 'none', effect: outfit?.effect ?? 'none' });
  set.frames.idleA.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = ch === '.' ? undefined : set.palette[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    });
  });
}

export type CosmeticKindName = 'accessory' | 'variant' | 'neck' | 'effect' | 'prop';

/** 꾸미기 한 개를 그린다: 동물(기본 모습)에 그것만 입혀서. 소품은 소품만. */
export function drawCosmetic(canvas: HTMLCanvasElement, base: { speciesId: SpeciesId; stage: DrawStage }, kind: string, itemId: string): void {
  if (kind === 'prop') {
    paintProp(canvas, itemId as Prop);
    return;
  }
  const outfit: { variant?: Variant; accessory?: Accessory; neck?: Neck; effect?: Effect } = {};
  if (kind === 'variant') outfit.variant = itemId as Variant;
  else if (kind === 'accessory') outfit.accessory = itemId as Accessory;
  else if (kind === 'neck') outfit.neck = itemId as Neck;
  else if (kind === 'effect') outfit.effect = itemId as Effect;
  drawPet(canvas, base.speciesId, base.stage, outfit);
}

/** 크기를 정한 새 캔버스(그림 확대는 CSS 의 image-rendering: pixelated 가 맡는다) */
export function makeCanvas(size: number, label = ''): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  c.className = 'sprite';
  if (label) c.setAttribute('aria-label', label);
  else c.setAttribute('aria-hidden', 'true');
  return c;
}

/** 움직임 줄이기 설정이면 연출을 거의 없앤다 */
export const reducedMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, reducedMotion() ? Math.min(ms, 20) : ms));
