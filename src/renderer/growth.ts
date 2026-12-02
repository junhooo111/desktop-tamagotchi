/**
 * 성장 창: 키울 펫(대상)을 고르고, 먹일 펫을 여러 마리 골라서 받을 경험치와 레벨 변화를 미리 보고, 먹이는 연출을 본다.
 * 판정(경험치 계산·재료 검사)은 서버가 하고(supabase/migrations/0043_fusion_feed.sql) 여기는 고르기·미리보기·연출만 맡는다.
 * 계산식은 shared/fusion.ts 의 feedGain/feedPreview 이고 서버와 같다.
 */
import type { Lang } from '../shared/i18n.js';
import type { CollectionView, PetEntry } from '../shared/collection.js';
import { COMMITS_PER_COUPON, COUPON_MAX_USE, COUPON_XP, FEED_MAX, canFeed, couponPreview, feedGain, feedPreview, xpBar, type CouponOutcome, type FeedOutcome } from '../shared/fusion.js';
import { describeStep, passiveOf } from '../shared/passive.js';
import { RARITIES, RARITY_NAME, RARITY_NAME_EN, type Rarity } from '../shared/rarity.js';
import { levelTier } from '../shared/pet.js';
import { currentUiLang, startUiLocalization } from './dom-i18n.js';
import { drawPet, drawStageOf, makeCanvas, reducedMotion, sleep } from './pet-art.js';

interface GrowthApi {
  get(): Promise<CollectionView>;
  lang?(): Promise<Lang>;
  feed(target: string, foods: string[]): Promise<{ ok: boolean; message: string; result?: FeedOutcome; view: CollectionView }>;
  useCoupon?(target: string, count: number): Promise<{ ok: boolean; message: string; result?: CouponOutcome; view: CollectionView }>;
  onRefresh(callback: () => void): void;
  close(): void;
}

/** 이 창은 뽑기·내 펫 창과 같은 통로(collectionApi)를 쓴다(미리 로드 파일 static/collection-preload.cjs) */
const api = (): GrowthApi => (window as unknown as { collectionApi: GrowthApi }).collectionApi;

type SortKey = 'gain' | 'level-asc' | 'level-desc' | 'rarity';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const en = (): boolean => currentUiLang() === 'en';
const t = (ko: string, e: string): string => (en() ? e : ko);
const gradeName = (r: Rarity): string => (en() ? RARITY_NAME_EN[r] : RARITY_NAME[r]);
const num = (n: number): string => n.toLocaleString(en() ? 'en-US' : 'ko-KR');
const label = (p: PetEntry): string => p.name || (p.hidden ? '???' : p.speciesName);

let view: CollectionView | null = null;
let mainId = '';
let foods = new Set<string>();
let tierFilter: Rarity | 'all' = 'all';
let sort: SortKey = 'gain';
let busy = false;
/** 먹인 결과·서버 거절 안내(고르기를 바꾸면 지운다. 새로 그려도 유지된다) */
let notice = '';

const pets = (): PetEntry[] => view?.pets ?? [];
const main = (): PetEntry | undefined => pets().find((p) => p.petId === mainId);
const foodEntries = (): PetEntry[] => pets().filter((p) => foods.has(p.petId));
const coupons = (): number => view?.coupons ?? 0;
/** 입력칸의 장수(1 이상 100 이하, 가진 수 이하로 맞춘다) */
const couponCount = (): number => {
  const raw = Math.floor(Number($<HTMLInputElement>('coupon-n').value));
  return Math.max(1, Math.min(Number.isFinite(raw) ? raw : 1, COUPON_MAX_USE, Math.max(1, coupons())));
};

/** 키우는 펫의 레벨 패시브로 정해지는 먹이기 효율(%): 서버가 같은 표로 계산한다 */
const feedPct = (): number => passiveOf(pets().find((p) => p.active)?.level ?? 0).feedPct;

/** 패시브 줄: 키우는 펫의 레벨 단계와 지금 받는 효과, 다음 단계 */
function renderPassive(): void {
  const a = pets().find((p) => p.active);
  const box = $('passive');
  box.textContent = '';
  if (!a) return;
  const eff = passiveOf(a.level);
  const lead = document.createElement('b');
  lead.textContent = eff.tierName ? t(`패시브 · ${eff.tierName}`, `Passive · ${eff.tierName}`) : t('패시브', 'Passive');
  const parts: string[] = [];
  parts.push(t(`키우는 펫 Lv.${a.level}`, `Raising pet Lv.${a.level}`));
  parts.push(t(`먹이기 효율 ${eff.feedPct}%`, `Feeding efficiency ${eff.feedPct}%`));
  if (eff.fusePoints) parts.push(t(`조합 성공 +${eff.fusePoints}%p`, `Fusion success +${eff.fusePoints}%p`));
  if (eff.giftPoints) parts.push(t(`선물 상자 뽑기권 +${eff.giftPoints}%p`, `Gift box tickets +${eff.giftPoints}%p`));
  if (eff.next) parts.push(t(`다음: Lv.${eff.next.level} ${eff.next.name} (${describeStep(eff.next)})`, `Next: Lv.${eff.next.level} ${eff.next.name} (${describeStep(eff.next, 'en')})`));
  else parts.push(t('모든 단계가 열렸어요', 'All steps unlocked'));
  box.append(lead, ` · ${parts.join(' · ')}`);
}

/** 먹일 수 있는 후보: 대상 자신과 잠근 동물은 안 된다(키우는 동물은 먹일 수 있다) */
const blockedReason = (p: PetEntry): string => (p.petId === mainId ? t('키울 펫', 'Target') : p.locked ? t('잠김', 'Locked') : '');

// ---------------- 대상 카드 ----------------

function setBar(before: number, after: number): void {
  const a = xpBar(before);
  const b = xpBar(after);
  const basePct = (a.into / a.need) * 100;
  const sameLevel = a.level === b.level;
  const endPct = sameLevel ? (b.into / b.need) * 100 : 100;
  $('fill-base').style.width = `${basePct}%`;
  const gain = $('fill-gain');
  gain.style.left = `${basePct}%`;
  gain.style.width = `${Math.max(0, endPct - basePct)}%`;
  $('bar').setAttribute('aria-valuenow', String(Math.round(basePct)));
}

function renderMain(): void {
  const m = main();
  const card = $('main-card');
  card.className = 'main-card' + (m ? ` r-${m.rarity}` : '');
  if (!m) {
    $('main-name').textContent = t('키울 펫이 없어요', 'No pet to grow');
    $('main-lv').textContent = '';
    $('main-xp').textContent = '';
    $('result').textContent = '';
    return;
  }
  drawPet($<HTMLCanvasElement>('main-sprite'), m.id, drawStageOf(m.stage));
  $('main-name').textContent = label(m);
  $('main-name').setAttribute('data-no-translate', '');
  const tag = $('main-grade');
  tag.textContent = gradeName(m.rarity);
  const pv = feedPreview(m.xp, foodEntries(), feedPct());
  const before = xpBar(m.xp);
  const after = xpBar(pv.after);
  const tier = levelTier(before.level);
  $('main-lv').textContent = `Lv.${before.level} · ${tier.name}`;
  $('main-lv').style.setProperty('color', tier.color);
  setBar(m.xp, pv.after);
  $('main-xp').textContent = t(`경험치 ${num(m.xp)} · 다음 레벨까지 ${num(before.need - before.into)}`, `XP ${num(m.xp)} · ${num(before.need - before.into)} to next level`);
  const picks = foodEntries();
  if (notice) $('result').textContent = notice;
  else if (picks.length === 0) $('result').textContent = '';
  else if (after.level > before.level) $('result').textContent = t(`예상: Lv.${before.level} → Lv.${after.level} ✨ (경험치 +${num(pv.gain)})`, `Preview: Lv.${before.level} → Lv.${after.level} ✨ (XP +${num(pv.gain)})`);
  else $('result').textContent = t(`예상: 경험치 +${num(pv.gain)} (다음 레벨까지 ${num(after.need - after.into)})`, `Preview: XP +${num(pv.gain)} (${num(after.need - after.into)} to next level)`);
}

function renderMainPicker(): void {
  const grid = $('main-grid');
  grid.textContent = '';
  const list = [...pets()].sort((a, b) => Number(b.active) - Number(a.active) || b.level - a.level || b.xp - a.xp);
  for (const p of list) {
    const card = document.createElement('div');
    card.className = `card r-${p.rarity}`;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', String(p.petId === mainId));
    card.dataset['key'] = p.petId;
    const cv = makeCanvas(64);
    drawPet(cv, p.id, drawStageOf(p.stage));
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.setAttribute('data-no-translate', '');
    nm.textContent = label(p);
    const sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = `Lv.${p.level}${p.active ? ` · ${t('키우는 중', 'Raising')}` : ''}`;
    card.append(cv, nm, sub);
    const choose = (): void => {
      if (busy) return;
      mainId = p.petId;
      notice = '';
      foods.delete(p.petId);
      $('main-picker').hidden = true;
      render();
    };
    card.addEventListener('click', choose);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        choose();
      }
    });
    grid.append(card);
  }
}

// ---------------- 경험치 쿠폰 ----------------

function renderCoupons(): void {
  const have = coupons();
  const m = main();
  $('coupon-label').textContent = t(`🍖 경험치 먹이 ${num(have)}개 (1개 = 경험치 ${COUPON_XP})`, `🍖 XP treats: ${num(have)} (1 treat = ${COUPON_XP} XP)`);
  $('coupon-n-label').textContent = t('줄 개수', 'How many');
  $('coupon-all').textContent = t('모두', 'All');
  $('coupon-use').textContent = t('먹이 주기', 'Give treats');
  const input = $<HTMLInputElement>('coupon-n');
  input.max = String(Math.max(1, Math.min(COUPON_MAX_USE, have)));
  input.disabled = busy || have === 0;
  $<HTMLButtonElement>('coupon-all').disabled = busy || have === 0;
  $<HTMLButtonElement>('coupon-use').disabled = busy || have === 0 || !m;
  const box = $('coupon-preview');
  if (have === 0) {
    box.textContent = t(`경험치 먹이는 GitHub 기여 ${COMMITS_PER_COUPON}건마다 1개씩 받아요 (하루 10개까지, GitHub 로그인 필요)`, `You get 1 treat per ${COMMITS_PER_COUPON} GitHub contributions (up to 10 a day, GitHub login needed)`);
  } else if (m) {
    const pv = couponPreview(m.xp, couponCount());
    const after = xpBar(pv.after);
    const before = xpBar(m.xp);
    box.textContent = pv.used === 0
      ? t('이 펫은 경험치가 가득 찼어요', 'This pet already has the maximum XP')
      : after.level > before.level
        ? t(`예상: Lv.${before.level} → Lv.${after.level} ✨ (경험치 +${num(pv.gain)})`, `Preview: Lv.${before.level} → Lv.${after.level} ✨ (XP +${num(pv.gain)})`)
        : t(`예상: 경험치 +${num(pv.gain)} (다음 레벨까지 ${num(after.need - after.into)})`, `Preview: XP +${num(pv.gain)} (${num(after.need - after.into)} to next level)`);
  } else box.textContent = '';
}

async function useCoupons(): Promise<void> {
  const m = main();
  const use = api().useCoupon;
  if (busy || !m || !use) return;
  const n = couponCount();
  if (coupons() < n) return;
  busy = true;
  $('confirm').hidden = true;
  $('result').textContent = t('먹이는 중…', 'Feeding…');
  renderActions();
  renderCoupons();
  const before = m.xp;
  const r = await use.call(api(), m.petId, n);
  if (!r.ok || !r.result) {
    busy = false;
    notice = r.message || t('먹이를 주지 못했어요', 'Could not give the treats');
    if (r.view) view = r.view;
    render();
    return;
  }
  await playGain(before, r.result);
  view = r.view;
  busy = false;
  notice = r.message;
  render();
}

// ---------------- 먹일 펫 ----------------

function sorted(list: PetEntry[]): PetEntry[] {
  const m = main();
  const gainOf = (p: PetEntry): number => feedGain(p.xp, p.rarity, feedPct());
  const out = [...list];
  if (sort === 'gain') out.sort((a, b) => gainOf(b) - gainOf(a) || a.level - b.level);
  else if (sort === 'level-asc') out.sort((a, b) => a.level - b.level || a.xp - b.xp);
  else if (sort === 'level-desc') out.sort((a, b) => b.level - a.level || b.xp - a.xp);
  else out.sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity) || a.level - b.level);
  void m;
  return out;
}

function renderTray(): void {
  const tray = $('tray');
  tray.textContent = '';
  tray.dataset['empty'] = t('아래에서 먹일 펫을 골라 주세요 (최대 20마리)', 'Pick pets to feed below (up to 20)');
  for (const p of foodEntries()) {
    const mini = document.createElement('div');
    mini.className = `mini r-${p.rarity}`;
    mini.title = `${label(p)} Lv.${p.level}`;
    const cv = makeCanvas(36);
    drawPet(cv, p.id, drawStageOf(p.stage));
    mini.append(cv);
    tray.append(mini);
  }
}

function renderChips(): void {
  const box = $('chips');
  box.textContent = '';
  const present = RARITIES.filter((r) => pets().some((p) => p.rarity === r));
  const mk = (value: Rarity | 'all', text: string): void => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.setAttribute('aria-pressed', String(tierFilter === value));
    b.addEventListener('click', () => {
      tierFilter = value;
      renderGrid();
      renderChips();
      renderTools();
    });
    box.append(b);
  };
  mk('all', t('전체', 'All'));
  for (const r of present) mk(r, gradeName(r));
}

function renderTools(): void {
  const b = $<HTMLButtonElement>('pick-tier');
  b.disabled = busy || tierFilter === 'all';
  b.textContent = tierFilter === 'all' ? t('이 등급 모두 고르기', 'Pick all of this grade') : t(`${gradeName(tierFilter)} 모두 고르기`, `Pick all ${gradeName(tierFilter)}`);
}

function renderGrid(): void {
  const grid = $('grid');
  grid.textContent = '';
  const list = sorted(pets().filter((p) => tierFilter === 'all' || p.rarity === tierFilter));
  for (const p of list) {
    const isPicked = foods.has(p.petId);
    const why = blockedReason(p);
    const full = foods.size >= FEED_MAX && !isPicked;
    const disabled = busy || why !== '' || !canFeed(p) || full;
    const card = document.createElement('div');
    card.className = `card r-${p.rarity}`;
    card.tabIndex = disabled && !isPicked ? -1 : 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', String(isPicked));
    card.setAttribute('aria-disabled', String(disabled && !isPicked));
    card.dataset['key'] = p.petId;
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = gradeName(p.rarity);
    const cv = makeCanvas(64);
    drawPet(cv, p.id, drawStageOf(p.stage));
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.setAttribute('data-no-translate', '');
    nm.textContent = label(p);
    card.append(tag, cv, nm);
    if (why) {
      const w = document.createElement('div');
      w.className = 'why';
      w.textContent = why;
      card.append(w);
    } else {
      const sub = document.createElement('div');
      sub.className = 'sub';
      sub.textContent = `Lv.${p.level}`;
      const gain = document.createElement('div');
      gain.className = 'gainbadge';
      gain.textContent = `+${num(feedGain(p.xp, p.rarity, feedPct()))} XP`;
      card.append(sub, gain);
    }
    const activate = (): void => {
      if (disabled && !isPicked) return;
      toggleFood(p.petId);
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
  empty.textContent = t('이 조건의 펫이 없어요', 'No pets match');
}

function renderActions(): void {
  const picks = foodEntries();
  $<HTMLButtonElement>('feed').disabled = busy || picks.length === 0 || !main();
  $<HTMLButtonElement>('clear').disabled = busy || picks.length === 0;
  $<HTMLButtonElement>('change-main').disabled = busy;
  $('count').textContent = t(`${picks.length}/${FEED_MAX}마리 골랐어요`, `${picks.length}/${FEED_MAX} picked`);
}

function render(): void {
  renderPassive();
  renderMain();
  renderCoupons();
  renderMainPicker();
  renderTray();
  renderChips();
  renderTools();
  renderGrid();
  renderActions();
}

function toggleFood(id: string): void {
  if (busy) return;
  notice = '';
  if (foods.has(id)) foods.delete(id);
  else if (foods.size < FEED_MAX) foods.add(id);
  $('confirm').hidden = true;
  render();
}

// ---------------- 먹이기 연출 ----------------

const canAnimate = (el: Element): boolean => typeof (el as HTMLElement).animate === 'function' && !reducedMotion();

/** 고른 펫들이 대상 쪽으로 날아가 들어가고, 대상은 한 마리 받을 때마다 꿀꺽한다. */
async function playFly(): Promise<void> {
  const portrait = document.querySelector<HTMLElement>('.portrait');
  const target = $('main-sprite').getBoundingClientRect();
  const cx = target.left + target.width / 2;
  const cy = target.top + target.height / 2;
  const sources = [...foods].map((id) => document.querySelector<HTMLCanvasElement>(`#grid .card[data-key="${id}"] canvas`)).filter((c): c is HTMLCanvasElement => c !== null);
  if (!portrait || sources.length === 0) return;
  const per = Math.min(110, Math.round(900 / sources.length));
  const flights = sources.map((src, i) => {
    const r = src.getBoundingClientRect();
    const fly = makeCanvas(64);
    fly.className = 'flyer sprite';
    fly.getContext('2d')?.drawImage(src, 0, 0, 64, 64);
    fly.style.left = `${r.left}px`;
    fly.style.top = `${r.top}px`;
    fly.style.width = `${r.width}px`;
    fly.style.height = `${r.height}px`;
    document.body.append(fly);
    const dx = cx - (r.left + r.width / 2);
    const dy = cy - (r.top + r.height / 2);
    const done = async (): Promise<void> => {
      if (canAnimate(fly)) {
        const a = fly.animate(
          [
            { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
            { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 40}px) scale(0.8) rotate(160deg)`, opacity: 1, offset: 0.55 },
            { transform: `translate(${dx}px, ${dy}px) scale(0.15) rotate(360deg)`, opacity: 0.3 },
          ],
          { duration: 700, delay: i * per, easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)', fill: 'forwards' },
        );
        await a.finished.catch(() => undefined);
      } else await sleep(10);
      fly.remove();
      portrait.classList.remove('munch');
      void portrait.offsetWidth; // 연달아 받아도 다시 꿀꺽하게
      portrait.classList.add('munch');
    };
    return done();
  });
  await Promise.all(flights);
  await sleep(250);
  portrait.classList.remove('munch');
}

async function countUp(el: HTMLElement, from: number, to: number, fmt: (n: number) => string): Promise<void> {
  if (reducedMotion() || from === to) {
    el.textContent = fmt(to);
    return;
  }
  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    el.textContent = fmt(Math.round(from + ((to - from) * i) / steps));
    await new Promise((r) => setTimeout(r, 28));
  }
}

async function playGain(before: number, out: Pick<FeedOutcome, 'target_xp'>): Promise<void> {
  const portrait = document.querySelector<HTMLElement>('.portrait');
  portrait?.classList.add('glow');
  // 막대를 새 경험치까지 채운다(레벨이 오르면 가득 찼다가 새 레벨에서 시작해 채워진다)
  const a = xpBar(before);
  const b = xpBar(out.target_xp);
  const fillBase = $('fill-base');
  const fillGain = $('fill-gain');
  fillGain.style.width = '0%';
  if (b.level > a.level) {
    fillBase.style.width = '100%';
    await sleep(750);
    fillBase.style.transition = 'none';
    fillBase.style.width = '0%';
    void fillBase.offsetWidth;
    fillBase.style.transition = '';
  }
  fillBase.style.width = `${(b.into / b.need) * 100}%`;
  fillGain.style.left = `${(b.into / b.need) * 100}%`;
  const xpEl = $('main-xp');
  void countUp(xpEl, before, out.target_xp, (n) => t(`경험치 ${num(n)}`, `XP ${num(n)}`));
  if (b.level > a.level) {
    const up = $('levelup');
    up.textContent = `LEVEL UP!  Lv.${a.level} → Lv.${b.level}`;
    up.classList.remove('show');
    void up.offsetWidth;
    up.classList.add('show');
  }
  await sleep(b.level > a.level ? 1600 : 800);
  portrait?.classList.remove('glow');
}

async function run(): Promise<void> {
  const m = main();
  const picks = foodEntries();
  if (busy || !m || picks.length === 0) return;
  busy = true;
  $('confirm').hidden = true;
  $('result').textContent = t('먹이는 중…', 'Feeding…');
  renderActions();
  const before = m.xp;
  const reply = api().feed(m.petId, picks.map((p) => p.petId));
  const [r] = await Promise.all([reply, playFly()]);
  if (!r.ok || !r.result) {
    busy = false;
    notice = r.message || t('먹이지 못했어요', 'Could not feed');
    render();
    return;
  }
  await playGain(before, r.result);
  view = r.view;
  foods = new Set();
  busy = false;
  notice = r.message;
  render();
}

async function reload(): Promise<void> {
  view = await api().get();
  if (!pets().some((p) => p.petId === mainId)) mainId = pets().find((p) => p.active)?.petId ?? pets()[0]?.petId ?? '';
  for (const id of [...foods]) if (!pets().some((p) => p.petId === id)) foods.delete(id);
  render();
}

function bind(): void {
  $('change-main').addEventListener('click', () => {
    const p = $('main-picker');
    p.hidden = !p.hidden;
  });
  $('clear').addEventListener('click', () => {
    notice = '';
    foods = new Set();
    $('confirm').hidden = true;
    render();
  });
  $('sort').addEventListener('change', () => {
    sort = $<HTMLSelectElement>('sort').value as SortKey;
    renderGrid();
  });
  $('pick-tier').addEventListener('click', () => {
    if (busy || tierFilter === 'all') return;
    for (const p of sorted(pets().filter((x) => x.rarity === tierFilter))) {
      if (foods.size >= FEED_MAX) break;
      if (!blockedReason(p) && canFeed(p)) foods.add(p.petId);
    }
    render();
  });
  $('feed').addEventListener('click', () => {
    const m = main();
    const picks = foodEntries();
    if (!m || picks.length === 0) return;
    const pv = feedPreview(m.xp, picks, feedPct());
    const lvAfter = xpBar(pv.after).level;
    const names = picks.length <= 4 ? picks.map((p) => `Lv.${p.level} ${label(p)}`).join(', ') : t(`${picks.length}마리`, `${picks.length} pets`);
    $('confirm-text').textContent = t(
      `${names}을(를) ${label(m)}에게 먹일까요?\n먹인 펫은 사라지고, ${label(m)}은(는) 경험치 약 +${num(pv.gain)}${lvAfter > m.level ? ` (Lv.${m.level} → Lv.${lvAfter})` : ''}를 받아요.`,
      `Feed ${names} to ${label(m)}?\nThe fed pets are gone, and ${label(m)} gets about +${num(pv.gain)} XP${lvAfter > m.level ? ` (Lv.${m.level} → Lv.${lvAfter})` : ''}.`,
    );
    $('confirm').hidden = false;
    $<HTMLButtonElement>('confirm-yes').focus();
  });
  $('confirm-yes').addEventListener('click', () => void run());
  $('coupon-n').addEventListener('input', () => renderCoupons());
  $('coupon-all').addEventListener('click', () => {
    $<HTMLInputElement>('coupon-n').value = String(Math.min(COUPON_MAX_USE, Math.max(1, coupons())));
    renderCoupons();
  });
  $('coupon-use').addEventListener('click', () => void useCoupons());
  $('confirm-no').addEventListener('click', () => {
    $('confirm').hidden = true;
  });
  $('close').addEventListener('click', () => api().close());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('confirm').hidden) $('confirm').hidden = true;
      else if (!$('main-picker').hidden) $('main-picker').hidden = true;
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
