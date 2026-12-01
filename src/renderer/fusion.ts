/**
 * 조합 창: 같은 등급 3개(펫 또는 꾸미기)를 조합대에 올리고, 합치는 연출과 함께 결과를 본다.
 * 확률·확정·재료 검사는 서버가 하고(supabase/migrations/0043_fusion_feed.sql) 여기는 고르기·안내·연출만 맡는다.
 * 규칙 값(확률·확정 횟수)은 shared/fusion.ts 에 있다.
 */
import type { Lang } from '../shared/i18n.js';
import type { CollectionView, PetEntry } from '../shared/collection.js';
import { COSMETIC_FUSION_TIERS, FUSION_CHANCE, FUSION_COUNT, FUSION_SURE_AFTER, nextRarity, triesUntilSure, type FuseOutcome, type FusionData } from '../shared/fusion.js';
import { RARITIES, RARITY_NAME, RARITY_NAME_EN, isRarity, type Rarity } from '../shared/rarity.js';
import type { SpeciesId } from '../shared/species.js';
import { currentUiLang, startUiLocalization } from './dom-i18n.js';
import { drawCosmetic, drawPet, drawStageOf, makeCanvas, reducedMotion, sleep } from './pet-art.js';

type PetReply = { ok: boolean; message: string; result?: FuseOutcome; view: CollectionView };
type CosReply = { ok: boolean; message: string; result?: FuseOutcome; view: FusionData };

interface FusionApi {
  get(): Promise<CollectionView>;
  lang?(): Promise<Lang>;
  fusionGet(): Promise<FusionData>;
  fusePets(ids: string[]): Promise<PetReply>;
  fuseCosmetics(items: Array<{ kind: string; itemId: string }>): Promise<CosReply>;
  onRefresh(callback: () => void): void;
  close(): void;
}

/** 이 창은 뽑기·내 펫 창과 같은 통로(collectionApi)를 쓴다(미리 로드 파일 static/collection-preload.cjs) */
const api = (): FusionApi => (window as unknown as { collectionApi: FusionApi }).collectionApi;

/** 조합 재료 후보 한 개(펫 한 마리 또는 꾸미기 한 개) */
interface Item {
  key: string;
  rarity: Rarity;
  name: string;
  sub: string;
  /** 못 쓰는 이유(없으면 쓸 수 있다) */
  blocked: string;
  draw: (canvas: HTMLCanvasElement) => void;
  /** 조합 요청에 실을 값 */
  ref: { petId?: string; kind?: string; itemId?: string };
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const en = (): boolean => currentUiLang() === 'en';
const t = (ko: string, e: string): string => (en() ? e : ko);
const gradeName = (r: Rarity): string => (en() ? RARITY_NAME_EN[r] : RARITY_NAME[r]);
const pct = (n: number): string => `${Math.round(n * 100)}%`;

let view: CollectionView | null = null;
let fusion: FusionData = { ok: false, message: '', state: [], cosmetics: [] };
let mode: 'pet' | 'cosmetic' = 'pet';
let tierFilter: Rarity | 'all' = 'all';
let picked: string[] = [];
let busy = false;
/** 결과를 보여 주는 동안은 목록을 새로 그려도 결과 카드를 지우지 않는다 */
let showingResult = false;
/** 서버가 거절했을 때 같은 안내를 새로 그려도 지우지 않는다(고르기를 바꾸면 지운다) */
let notice = '';

function items(): Item[] {
  if (mode === 'pet') {
    return (view?.pets ?? []).map((p: PetEntry) => ({
      key: p.petId,
      rarity: p.rarity,
      name: p.name || (p.hidden ? '???' : p.speciesName),
      sub: `Lv.${p.level}`,
      blocked: p.hidden ? t('더 올릴 수 없어요', 'Cannot go higher') : p.locked ? t('잠김', 'Locked') : '',
      draw: (c) => drawPet(c, p.id, drawStageOf(p.stage)),
      ref: { petId: p.petId },
    }));
  }
  const base = view?.pets.find((p) => p.active) ?? view?.pets[0];
  return fusion.cosmetics
    .filter((c) => (COSMETIC_FUSION_TIERS as readonly string[]).includes(c.rarity) && isRarity(c.rarity))
    .map((c) => ({
      key: `${c.kind}:${c.itemId}`,
      rarity: c.rarity as Rarity,
      name: c.name,
      sub: '',
      blocked: c.worn ? t('입는 중', 'Worn') : '',
      draw: (cv) => drawCosmetic(cv, { speciesId: (base?.id ?? 'cat') as SpeciesId, stage: drawStageOf(base?.stage ?? 'baby') }, c.kind, c.itemId),
      ref: { kind: c.kind, itemId: c.itemId },
    }));
}

const pickedItems = (): Item[] => {
  const all = items();
  return picked.map((k) => all.find((i) => i.key === k)).filter((i): i is Item => i !== undefined);
};
const tierOfPicked = (): Rarity | null => pickedItems()[0]?.rarity ?? null;
/** 지금 이 등급의 성공 확률: 서버가 내려 준 값(키우는 펫 레벨 패시브가 더해져 있다). 아직 못 받았으면 기본 표 값. */
const chanceOf = (tier: Rarity): number => fusion.state.find((s) => s.kind === mode && s.tier === tier)?.chance ?? FUSION_CHANCE[tier] ?? 0;
/** 패시브로 더해진 %p(없으면 0) */
const bonusPoints = (tier: Rarity): number => Math.round((chanceOf(tier) - (FUSION_CHANCE[tier] ?? 0)) * 100);
const failsOf = (tier: Rarity): number => fusion.state.find((s) => s.kind === mode && s.tier === tier)?.fails ?? 0;

// ---------------- 그리기 ----------------

function renderSlots(): void {
  const box = $('slots');
  box.textContent = '';
  const chosen = pickedItems();
  for (let i = 0; i < FUSION_COUNT; i++) {
    const it = chosen[i];
    const slot = document.createElement('div');
    slot.className = 'slot' + (it ? ` filled r-${it.rarity}` : '');
    slot.dataset['slot'] = String(i);
    if (it) {
      const cv = makeCanvas(64);
      it.draw(cv);
      const nm = document.createElement('div');
      nm.className = 'nm';
      nm.setAttribute('data-no-translate', '');
      nm.textContent = it.name;
      const sub = document.createElement('div');
      sub.className = 'sub';
      sub.textContent = it.sub || gradeName(it.rarity);
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'rm';
      rm.textContent = '✕';
      rm.setAttribute('aria-label', t('빼기', 'Remove'));
      rm.disabled = busy;
      rm.addEventListener('click', () => toggle(it.key));
      slot.append(rm, cv, nm, sub);
    } else {
      const plus = document.createElement('div');
      plus.className = 'plus';
      plus.textContent = '＋';
      const sub = document.createElement('div');
      sub.className = 'sub';
      sub.textContent = t('비어 있어요', 'Empty');
      slot.append(plus, sub);
    }
    box.append(slot);
  }
}

/** 조합대 아래의 "이렇게 돼요" 카드(고른 등급에 따라 바뀐다). 결과를 보여 주는 중에는 건드리지 않는다. */
function renderCore(): void {
  if (showingResult) return;
  const core = $('core');
  core.className = 'core';
  core.textContent = '';
  const tier = tierOfPicked();
  const next = tier ? nextRarity(tier) : null;
  if (!tier || !next || !isRarity(next)) {
    const q = document.createElement('div');
    q.className = 'q';
    q.textContent = '？';
    const line = document.createElement('div');
    line.className = 'line';
    line.textContent = mode === 'pet' ? t('같은 등급 펫 3마리를 올려 주세요', 'Put 3 pets of the same grade here') : t('같은 등급 꾸미기 3개를 올려 주세요', 'Put 3 cosmetics of the same grade here');
    core.append(q, line);
    return;
  }
  core.classList.add(`r-${next}`);
  const q = document.createElement('div');
  q.className = 'q';
  q.textContent = '？';
  const grade = document.createElement('div');
  grade.className = 'line';
  const name = document.createElement('span');
  name.className = 'grade-name';
  name.textContent = gradeName(next);
  grade.append(`${t('다음 등급', 'Next grade')}: `, name);
  const chance = document.createElement('div');
  chance.className = 'line';
  chance.textContent = `${t('성공 확률', 'Success chance')} ${pct(chanceOf(tier))}${bonusPoints(tier) > 0 ? t(` (패시브 +${bonusPoints(tier)}%p)`, ` (passive +${bonusPoints(tier)}%p)`) : ''}`;
  const fails = failsOf(tier);
  const dots = document.createElement('div');
  dots.className = 'dots';
  dots.setAttribute('aria-label', t(`연속 실패 ${fails}번`, `${fails} failure(s) in a row`));
  for (let i = 0; i < FUSION_SURE_AFTER; i++) {
    const d = document.createElement('i');
    if (i < fails) d.className = 'on';
    dots.append(d);
  }
  const sure = document.createElement('i');
  sure.className = 'sure' + (fails >= FUSION_SURE_AFTER ? ' on' : '');
  dots.append(sure);
  const note = document.createElement('div');
  note.className = 'line hint';
  const left = triesUntilSure(fails);
  note.textContent = left === 1 ? t('이번엔 확정으로 성공해요!', 'This one is guaranteed!') : t(`연속 ${fails}번 실패 · ${left}번째 안에 확정`, `${fails} in a row · guaranteed within ${left}`);
  core.append(q, grade, chance, dots, note);
}

function renderChips(): void {
  const box = $('chips');
  box.textContent = '';
  const list = items();
  const present = RARITIES.filter((r) => list.some((i) => i.rarity === r));
  const mk = (value: Rarity | 'all', label: string): void => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('aria-pressed', String(tierFilter === value));
    b.addEventListener('click', () => {
      tierFilter = value;
      renderPick();
    });
    box.append(b);
  };
  mk('all', t('전체', 'All'));
  for (const r of present) mk(r, gradeName(r));
}

function renderGrid(): void {
  const grid = $('grid');
  grid.textContent = '';
  const tier = tierOfPicked();
  const list = items().filter((i) => tierFilter === 'all' || i.rarity === tierFilter);
  for (const it of list) {
    const isPicked = picked.includes(it.key);
    const wrongTier = tier !== null && it.rarity !== tier && !isPicked;
    const full = picked.length >= FUSION_COUNT && !isPicked;
    const disabled = busy || it.blocked !== '' || wrongTier || full;
    const card = document.createElement('div');
    card.className = `card r-${it.rarity}`;
    card.tabIndex = disabled && !isPicked ? -1 : 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', String(isPicked));
    card.setAttribute('aria-disabled', String(disabled && !isPicked));
    card.dataset['key'] = it.key;
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = gradeName(it.rarity);
    const cv = makeCanvas(64);
    it.draw(cv);
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.setAttribute('data-no-translate', '');
    nm.textContent = it.name;
    card.append(tag, cv, nm);
    if (it.blocked) {
      const why = document.createElement('div');
      why.className = 'why';
      why.textContent = it.blocked;
      card.append(why);
    } else if (it.sub) {
      const sub = document.createElement('div');
      sub.className = 'sub';
      sub.textContent = it.sub;
      card.append(sub);
    }
    const activate = (): void => {
      if (disabled && !isPicked) return;
      toggle(it.key);
    };
    card.addEventListener('click', activate);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
    grid.append(card);
  }
  const empty = $('empty');
  empty.hidden = list.length > 0;
  empty.textContent = !fusion.ok && mode === 'cosmetic' ? fusion.message || t('로그인하면 쓸 수 있어요', 'Log in to use this') : mode === 'pet' ? t('조합할 펫이 없어요', 'No pets to fuse') : t('조합할 수 있는 꾸미기가 아직 없어요 (뽑기로 얻은 특별 등급 이하)', 'No cosmetics to fuse yet (from gacha, Special or lower)');
}

function renderControls(): void {
  const chosen = pickedItems();
  const tier = tierOfPicked();
  const next = tier ? nextRarity(tier) : null;
  const ready = !busy && fusion.ok && chosen.length === FUSION_COUNT && next !== null;
  $<HTMLButtonElement>('go').disabled = !ready;
  $<HTMLButtonElement>('clear').disabled = busy || picked.length === 0;
  $<HTMLButtonElement>('tab-pet').disabled = busy;
  $<HTMLButtonElement>('tab-cosmetic').disabled = busy;
  $('tab-pet').setAttribute('aria-selected', String(mode === 'pet'));
  $('tab-cosmetic').setAttribute('aria-selected', String(mode === 'cosmetic'));
  $('intro').textContent =
    mode === 'pet'
      ? t('같은 등급 펫 3마리를 합쳐 다음 등급 펫을 노려요. 재료 3마리는 사라지고, 실패하면 같은 등급의 무작위 펫 1마리가 대신 나와요(결국 2마리를 잃는 셈). 같은 등급에서 4번 연속 실패하면 다음은 반드시 성공해요.', 'Fuse 3 pets of the same grade for a chance at the next grade. The 3 pets are gone, but if it fails a random pet of the same grade comes out instead (you effectively lose 2). After 4 failures in a row on a grade the next try always succeeds.')
      : t('뽑기로 얻은 같은 등급 꾸미기 3개를 합쳐 다음 등급 꾸미기를 노려요. 실패하면 같은 등급의 꾸미기 1개가 대신 나와요. 입고 있는 꾸미기와 업적으로 받은 꾸미기는 쓸 수 없어요.', 'Fuse 3 cosmetics of the same grade (from gacha) for a chance at the next grade; if it fails you get another cosmetic of the same grade. Cosmetics you are wearing and ones from achievements cannot be used.');
  if (notice && !busy && !showingResult) $('status').textContent = notice;
  else if (!fusion.ok && !busy && !showingResult) $('status').textContent = fusion.message || t('로그인하면 쓸 수 있어요', 'Log in to use this');
  else if (!busy && !showingResult) $('status').textContent = chosen.length === 0 ? '' : t(`${chosen.length}/${FUSION_COUNT}개 올렸어요`, `${chosen.length}/${FUSION_COUNT} placed`);
}

function renderPick(): void {
  renderChips();
  renderGrid();
}

function render(): void {
  renderSlots();
  renderCore();
  renderPick();
  renderControls();
}

// ---------------- 고르기 ----------------

function toggle(key: string): void {
  if (busy) return;
  notice = '';
  clearResult();
  picked = picked.includes(key) ? picked.filter((k) => k !== key) : picked.length < FUSION_COUNT ? [...picked, key] : picked;
  $('confirm').hidden = true;
  render();
}

function clearResult(): void {
  if (!showingResult) return;
  showingResult = false;
  $('status').textContent = '';
  $('burst').textContent = '';
}

function setMode(next: 'pet' | 'cosmetic'): void {
  if (busy || next === mode) return;
  mode = next;
  picked = [];
  tierFilter = 'all';
  notice = '';
  clearResult();
  $('confirm').hidden = true;
  render();
}

// ---------------- 합치기 ----------------

/** 합치는 연출: 올려 둔 3개가 가운데로 빨려 들어가며 돌고, 조합대가 달아오른다. */
async function playMerge(): Promise<void> {
  const altar = $('altar');
  const core = $('core').getBoundingClientRect();
  document.querySelectorAll<HTMLElement>('#slots .slot.filled').forEach((slot) => {
    const r = slot.getBoundingClientRect();
    slot.style.setProperty('--dx', `${Math.round(core.left + core.width / 2 - (r.left + r.width / 2))}px`);
    slot.style.setProperty('--dy', `${Math.round(core.top + core.height / 2 - (r.top + r.height / 2))}px`);
  });
  altar.classList.add('merging');
  await sleep(1400);
}

/** 결과 카드를 보여 준다. 성공하면 등급 색 빛과 반짝이, 실패하면 연기와 흔들림. */
async function playReveal(o: FuseOutcome): Promise<void> {
  const altar = $('altar');
  altar.classList.remove('merging');
  altar.classList.add('flashing');
  showingResult = true;
  const core = $('core');
  core.className = 'core';
  core.textContent = '';
  const box = document.createElement('div');
  box.className = 'result';
  if (o.success && isRarity(o.rarity ?? '')) {
    const grade = o.rarity as Rarity;
    core.classList.add('win', `r-${grade}`);
    core.style.setProperty('--won', getComputedStyle(core).getPropertyValue('--grade') || '#ffd24a');
    const cv = makeCanvas(96);
    if (mode === 'pet' && o.species_id) {
      cv.setAttribute('aria-label', o.speciesName ?? '');
      drawPet(cv, o.species_id as SpeciesId, 'baby');
    } else if (o.kind && o.item_id) {
      const base = view?.pets.find((p) => p.active) ?? view?.pets[0];
      drawCosmetic(cv, { speciesId: (base?.id ?? 'cat') as SpeciesId, stage: drawStageOf(base?.stage ?? 'baby') }, o.kind, o.item_id);
    }
    const nm = document.createElement('div');
    nm.className = 'grade-name';
    nm.setAttribute('data-no-translate', '');
    nm.textContent = (mode === 'pet' ? o.speciesName : o.itemName) ?? '';
    const g = document.createElement('div');
    g.className = 'line';
    g.textContent = `${gradeName(grade)} · ${t('조합 성공!', 'Fusion succeeded!')}`;
    box.append(cv, nm, g);
    burst(grade);
  } else {
    core.classList.add('lose');
    const smoke = document.createElement('div');
    smoke.className = 'smoke';
    smoke.textContent = '💨';
    const g = document.createElement('div');
    g.className = 'line';
    g.textContent = t('조합 실패… 재료 3개는 사라졌어요', 'Fusion failed… the 3 materials are gone');
    box.append(smoke, g);
    // 실패해도 같은 등급의 한 개가 나온다(결국 재료 두 개를 잃는 셈)
    const gotName = (mode === 'pet' ? o.speciesName : o.itemName) ?? '';
    if (gotName) {
      const cv = makeCanvas(64);
      if (mode === 'pet' && o.species_id) drawPet(cv, o.species_id as SpeciesId, 'baby');
      else if (o.kind && o.item_id) {
        const base = view?.pets.find((p) => p.active) ?? view?.pets[0];
        drawCosmetic(cv, { speciesId: (base?.id ?? 'cat') as SpeciesId, stage: drawStageOf(base?.stage ?? 'baby') }, o.kind, o.item_id);
      }
      const got = document.createElement('div');
      got.className = 'line consolation';
      got.setAttribute('data-no-translate', '');
      got.textContent = t(`대신 같은 등급의 ${gotName}(이)가 나왔어요`, `A ${gotName} of the same grade came out instead`);
      box.append(cv, got);
    }
    const left = triesUntilSure(o.fails);
    const h = document.createElement('div');
    h.className = 'line hint';
    h.textContent = left === 1 ? t(`연속 ${o.fails}번 실패 · 다음엔 반드시 성공해요!`, `${o.fails} in a row · the next one is guaranteed!`) : t(`연속 ${o.fails}번 실패 · ${left}번째 안에 확정`, `${o.fails} in a row · guaranteed within ${left}`);
    box.append(h);
  }
  core.append(box);
  await sleep(500);
  altar.classList.remove('flashing');
}

/** 성공했을 때 터지는 반짝이들 */
function burst(grade: Rarity): void {
  const host = $('burst');
  host.textContent = '';
  if (reducedMotion()) return;
  const marks = grade === 'legend' || grade === 'hidden' ? ['✨', '🌟', '⭐', '💫'] : ['✨', '⭐'];
  for (let i = 0; i < 14; i++) {
    const s = document.createElement('span');
    const a = (Math.PI * 2 * i) / 14 + Math.random() * 0.4;
    const d = 70 + Math.random() * 90;
    s.textContent = marks[i % marks.length]!;
    s.style.setProperty('--x', `${Math.round(Math.cos(a) * d)}px`);
    s.style.setProperty('--y', `${Math.round(Math.sin(a) * d - 30)}px`);
    s.style.setProperty('--r', `${Math.round((Math.random() - 0.5) * 360)}deg`);
    s.style.animationDelay = `${Math.round(Math.random() * 120)}ms`;
    host.append(s);
  }
}

async function run(): Promise<void> {
  const chosen = pickedItems();
  const tier = tierOfPicked();
  if (busy || chosen.length !== FUSION_COUNT || !tier || !fusion.ok) return;
  busy = true;
  $('confirm').hidden = true;
  $('status').textContent = t('합치는 중…', 'Fusing…');
  render();
  const call =
    mode === 'pet'
      ? api().fusePets(chosen.map((i) => i.ref.petId!))
      : api().fuseCosmetics(chosen.map((i) => ({ kind: i.ref.kind!, itemId: i.ref.itemId! })));
  const [reply] = await Promise.all([call, playMerge()]);
  $('altar').classList.remove('merging');
  if (!reply.ok || !reply.result) {
    busy = false;
    notice = reply.message || t('합치지 못했어요', 'Could not fuse');
    render();
    return;
  }
  picked = [];
  // 서버가 바꾼 값(없어진 재료·새로 얻은 것·실패 횟수)을 새로 받는다
  if (mode === 'pet') view = (reply as PetReply).view;
  else fusion = (reply as CosReply).view;
  await playReveal(reply.result);
  $('status').textContent = reply.message;
  busy = false;
  await reload();
}

async function reload(): Promise<void> {
  [view, fusion] = await Promise.all([api().get(), api().fusionGet()]);
  picked = picked.filter((k) => items().some((i) => i.key === k && i.blocked === ''));
  render();
}

function bind(): void {
  $('tab-pet').addEventListener('click', () => setMode('pet'));
  $('tab-cosmetic').addEventListener('click', () => setMode('cosmetic'));
  $('clear').addEventListener('click', () => {
    notice = '';
    clearResult();
    picked = [];
    $('confirm').hidden = true;
    render();
  });
  $('go').addEventListener('click', () => {
    const tier = tierOfPicked();
    const next = tier ? nextRarity(tier) : null;
    if (!tier || !next) return;
    const names = pickedItems().map((i) => i.name).join(', ');
    $('confirm-text').textContent = t(`${names}\n이 3개는 사라져요. 성공 확률은 ${pct(chanceOf(tier))}이고, 실패하면 같은 등급의 무작위 1개가 대신 나와요. 합칠까요?`, `${names}\nThese 3 are gone. The chance is ${pct(chanceOf(tier))}, and if it fails a random one of the same grade comes out instead. Fuse them?`);
    $('confirm').hidden = false;
    $<HTMLButtonElement>('confirm-yes').focus();
  });
  $('confirm-yes').addEventListener('click', () => void run());
  $('confirm-no').addEventListener('click', () => {
    $('confirm').hidden = true;
  });
  $('close').addEventListener('click', () => api().close());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('confirm').hidden) $('confirm').hidden = true;
      else api().close();
    }
  });
  api().onRefresh(() => {
    if (!busy) void reload();
  });
}

bind();
void startUiLocalization(api().lang?.bind(api()));
void reload();
