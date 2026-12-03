/**
 * 꾸미기 창: 친구(동물)·색·장식을 고르고 미리 본다.
 * 업적으로 아직 안 열린 것은 점선으로 보이고, 눌러도 바뀌지 않고 여는 방법을 알려 준다.
 * 실제로 적용할 수 있는지는 메인이 다시 검증한다.
 */
import type { Lang } from '../shared/i18n.js';
import { startUiLocalization } from './dom-i18n.js';
import type { DisplayStage } from '../shared/pet.js';
import { spriteSet, type Accessory, type Effect, type Neck, type Prop, type SpeciesId, type Variant } from '../shared/species.js';
import { drawProp, drawPropHalf, paintProp, propSize } from './prop-draw.js';
import { PROP_MOTION } from '../shared/art/props.js';
import type { FrameName } from '../shared/species.js';
import type { WardrobeEntry, WardrobePatch, WardrobeView } from '../shared/wardrobe.js';
import { cosmeticItem } from '../shared/cosmetics.js';
import { BACKGROUND_NAMES, CARD_BACKGROUNDS, DEFAULT_BACKGROUND, type BackgroundsView, type CardBackground } from '../shared/card-scenes.js';

/** 메인이 stage(미리보기에 쓸 단계)를 덧붙여 준다. 알이면 새끼 모습으로 보여 준다. */
export interface WardrobeData extends WardrobeView {
  stage: 'baby' | 'adult' | 'legend';
}

interface WardrobeApi {
  get(): Promise<WardrobeData>;
  lang?(): Promise<Lang>;
  set(patch: WardrobePatch): Promise<WardrobeData>;
  backgrounds?(): Promise<BackgroundsView>;
  buyBackground?(bg: CardBackground): Promise<BackgroundsView>;
  setBackground?(bg: CardBackground): Promise<BackgroundsView>;
  onRefresh(callback: () => void): void;
  close(): void;
}

declare global {
  interface Window {
    wardrobeApi: WardrobeApi;
  }
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

let data: WardrobeData;

/** 캔버스에 펫을 그린다. 칸 크기에 맞게 배율을 정한다. */
interface Outfit {
  variant: Variant;
  accessory: Accessory;
  neck: Neck;
  effect: Effect;
  prop?: Prop;
}

/** 지금 입고 있는 것. 칸 그림은 여기서 한 칸만 바꿔서 그린다(전체 차림새를 보면서 고르게). */
const current = (): Outfit => ({ variant: data.current.variant, accessory: data.current.accessory, neck: data.current.neck ?? 'none', effect: data.current.effect ?? 'none', prop: data.current.prop ?? 'none' });

function paint(canvas: HTMLCanvasElement, outfit: Outfit): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.width / 32;
  const set = spriteSet(data.current.speciesId, data.stage, outfit);
  set.frames.idleA.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = ch === '.' ? undefined : set.palette[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    });
  });
  // 소품은 펫 오른쪽 아래 구석에 절반 크기로 겹쳐 그린다(펫을 가리지 않게)
  if (outfit.prop && outfit.prop !== 'none') {
    const { w, h } = propSize(outfit.prop);
    drawPropHalf(ctx, outfit.prop, canvas.width - (Math.ceil(w / 2) + 1) * scale, canvas.height - (Math.ceil(h / 2) + 1) * scale, scale);
  }
}

/** 미리보기가 쓰는 움직임: 3초는 숨 쉬듯 서 있고, 2초는 제자리에서 걷는다(꾸미기가 걸을 때 어떻게 보이는지도 보인다). */
const PREVIEW_STEP_MS = 450;
const PREVIEW_CYCLE: readonly FrameName[] = ['idleA', 'idleB', 'idleA', 'idleB', 'idleA', 'idleB', 'walk1', 'walk2', 'walk3', 'walk4'];
let previewStep = 0;

/**
 * 미리보기: 동물과 꾸미기가 실제 펫 창처럼 움직인다(효과·전설 꾸미기·소품은 두 장면을 번갈아 그린다).
 * 가로를 넓혀서 소품(루돌프·풍선 …)이 펫 옆에 원래 크기로 함께 보인다.
 */
function drawPreview(): void {
  const canvas = $<HTMLCanvasElement>('preview');
  const ctx = canvas.getContext('2d');
  if (!ctx || !data) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const outfit = current();
  const phase: 0 | 1 = previewStep % 2 === 0 ? 0 : 1;
  const frame = PREVIEW_CYCLE[previewStep % PREVIEW_CYCLE.length] ?? 'idleA';
  const set = spriteSet(data.current.speciesId, data.stage, { ...outfit, effectPhase: phase });
  const scale = canvas.height / 32;
  const petX = 24;
  (set.frames[frame] ?? set.frames.idleA).forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = ch === '.' ? undefined : set.palette[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(petX + x * scale, y * scale, scale, scale);
    });
  });
  // 소품은 펫 앞(오른쪽)에 원래 크기로: 바닥에 놓이는 것은 바닥에서 통통, 떠 있는 것은 머리 높이에서 둥실
  if (outfit.prop && outfit.prop !== 'none') {
    const { h } = propSize(outfit.prop);
    const unit = scale / 1.5;
    const px = petX + 32 * scale + 8;
    const bob = Math.abs(Math.sin((previewStep * Math.PI) / 2)) * unit * 2;
    const py = PROP_MOTION[outfit.prop] === 'float' ? canvas.height * 0.25 - bob : canvas.height - h * unit - bob;
    drawProp(ctx, outfit.prop, px, py, unit, phase);
  }
}

window.setInterval(() => {
  previewStep += 1;
  drawPreview();
}, PREVIEW_STEP_MS);

/** thumb 이 있으면 그 칸을 입었을 때의 모습을 작은 그림으로 함께 보여 준다(옷장처럼). */
function group<T extends string>(boxId: string, entries: readonly WardrobeEntry<T>[], selected: T, patchOf: (id: T) => WardrobePatch, thumb?: (id: T) => Outfit, kind?: 'accessory' | 'variant' | 'neck' | 'effect' | 'prop'): void {
  const box = $(boxId);
  box.textContent = '';
  for (const e of entries) {
    const b = document.createElement('button');
    b.type = 'button';
    const label = e.unlocked ? e.name : `🔒 ${e.name}`;
    if (thumb) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      c.setAttribute('aria-hidden', 'true');
      const t = thumb(e.id);
      if (kind === 'prop') paintProp(c, e.id as Prop);
      else paint(c, t);
      const span = document.createElement('span');
      span.className = 'label';
      span.textContent = label;
      b.append(c, span);
    } else {
      b.textContent = label;
    }
    b.dataset['id'] = e.id;
    // 꾸미기 칸 아래쪽에 등급 색 줄(일반 흰색 … 전설 주황)을 그어 한눈에 구분되게 한다
    const grade = kind ? cosmeticItem(kind, e.id)?.rarity : undefined;
    if (grade) b.classList.add(`r-${grade}`);
    b.setAttribute('aria-pressed', String(e.unlocked && e.id === selected));
    if (e.unlocked) {
      b.addEventListener('click', () => void change(patchOf(e.id)));
    } else {
      // disabled 대신 aria-disabled 로 두어야 눌렀을 때 여는 방법을 보여 줄 수 있다.
      b.setAttribute('aria-disabled', 'true');
      b.title = e.hint;
      b.addEventListener('click', () => ($('lock-hint').textContent = `${e.name}: ${e.hint}`));
    }
    box.append(b);
  }
}

// ---- 프로필 카드 배경: 기본은 무료, 나머지는 게임머니로 사고 계속 쓴다 ----

let bgView: BackgroundsView | null = null;
/** 사려고 눌러서 확인을 기다리는 배경 */
let bgPending: CardBackground | null = null;

function renderBackgrounds(): void {
  const box = $('card-bg');
  box.textContent = '';
  const v = bgView;
  const owned = new Set<CardBackground>([DEFAULT_BACKGROUND, ...(v?.owned ?? [])]);
  for (const id of CARD_BACKGROUNDS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset['id'] = id;
    const name = document.createElement('span');
    name.className = 'label';
    name.textContent = BACKGROUND_NAMES[id];
    const note = document.createElement('span');
    note.className = 'label';
    note.textContent = id === DEFAULT_BACKGROUND ? '기본' : owned.has(id) ? '내 배경' : `🪙 ${v?.price ?? 500}`;
    b.append(name, note);
    const isOwned = owned.has(id);
    b.setAttribute('aria-pressed', String(isOwned && (v?.selected ?? DEFAULT_BACKGROUND) === id));
    if (!isOwned) b.setAttribute('aria-disabled', 'true');
    b.addEventListener('click', () => void pickBackground(id, isOwned));
    box.append(b);
  }
  $('bg-coins').textContent = v?.loggedIn ? `🪙 ${v.coins.toLocaleString()}` : '';
  $('bg-msg').textContent = v?.message ?? '';
  const confirm = $('bg-confirm');
  confirm.hidden = bgPending === null;
  $('bg-confirm-text').textContent = bgPending ? `${BACKGROUND_NAMES[bgPending]} · 🪙 ${v?.price ?? 500}` : '';
}

async function pickBackground(id: CardBackground, isOwned: boolean): Promise<void> {
  const api = window.wardrobeApi;
  if (!isOwned) {
    // 사는 것은 한 번 더 확인한다(게임머니가 줄어든다)
    bgPending = id;
    if (bgView) bgView = { ...bgView, message: bgView.loggedIn ? '' : bgView.message };
    renderBackgrounds();
    return;
  }
  bgPending = null;
  if (api.setBackground) bgView = await api.setBackground(id);
  renderBackgrounds();
}

async function confirmBuy(): Promise<void> {
  const id = bgPending;
  bgPending = null;
  if (id && window.wardrobeApi.buyBackground) bgView = await window.wardrobeApi.buyBackground(id);
  renderBackgrounds();
}

async function refreshBackgrounds(): Promise<void> {
  if (!window.wardrobeApi.backgrounds) return;
  bgView = await window.wardrobeApi.backgrounds();
  renderBackgrounds();
}

function render(): void {
  group<DisplayStage>('stages', data.stages, data.current.displayStage, (id) => ({ displayStage: id }));
  group<Variant>('variants', data.variants, data.current.variant, (id) => ({ variant: id }), (id) => ({ ...current(), variant: id }), 'variant');
  group<Accessory>('accessories', data.accessories, data.current.accessory, (id) => ({ accessory: id }), (id) => ({ ...current(), accessory: id }), 'accessory');
  group<Neck>('necks', data.necks ?? [], data.current.neck ?? 'none', (id) => ({ neck: id }), (id) => ({ ...current(), neck: id }), 'neck');
  group<Effect>('effects', data.effects ?? [], data.current.effect ?? 'none', (id) => ({ effect: id }), (id) => ({ ...current(), effect: id }), 'effect');
  group<Prop>('props', data.props ?? [], data.current.prop ?? 'none', (id) => ({ prop: id }), (id) => ({ ...current(), prop: id }), 'prop');
  const cardEntries: WardrobeEntry<SpeciesId | 'current'>[] = [{ id: 'current', name: '지금 키우는 펫', unlocked: true, hint: '' }, ...data.species];
  group<SpeciesId | 'current'>('card-species', cardEntries, data.current.cardSpecies, (id) => ({ cardSpecies: id }));
  // 입력 중인 글자를 새로고침이 덮어쓰지 않게, 입력칸에 포커스가 없을 때만 값을 맞춘다.
  const input = $<HTMLInputElement>('pet-name');
  if (document.activeElement !== input) input.value = data.current.name;
  drawPreview();
}

async function change(patch: WardrobePatch): Promise<void> {
  $('lock-hint').textContent = '';
  data = await window.wardrobeApi.set(patch);
  render();
}

async function refresh(): Promise<void> {
  data = await window.wardrobeApi.get();
  render();
}

async function saveName(): Promise<void> {
  $('lock-hint').textContent = '';
  data = await window.wardrobeApi.set({ name: $<HTMLInputElement>('pet-name').value });
  render();
  // 저장했다는 걸 알 수 있게 창을 닫는다(펫이 바뀐 이름을 말풍선으로 알려 준다).
  window.wardrobeApi.close();
}

$('name-save').addEventListener('click', () => void saveName());
$('pet-name').addEventListener('keydown', (e) => {
  if ((e as KeyboardEvent).key === 'Enter') void saveName();
});
$('bg-buy').addEventListener('click', () => void confirmBuy());
$('bg-cancel').addEventListener('click', () => {
  bgPending = null;
  renderBackgrounds();
});
$('close').addEventListener('click', () => window.wardrobeApi.close());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.wardrobeApi.close();
});
window.wardrobeApi.onRefresh(() => {
  void refresh();
  void refreshBackgrounds();
});
void startUiLocalization(window.wardrobeApi.lang?.bind(window.wardrobeApi));
void refresh();
void refreshBackgrounds();
