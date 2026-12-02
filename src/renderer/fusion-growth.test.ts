// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CollectionView, PetEntry } from '../shared/collection.js';
import type { FeedOutcome, FuseOutcome, FusionData } from '../shared/fusion.js';

const pageBody = (name: string): string => /<body>([\s\S]*)<\/body>/.exec(fs.readFileSync(path.join(process.cwd(), 'static', name), 'utf8'))?.[1]?.replace(/<script[\s\S]*?<\/script>/g, '') ?? '';

const el = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const flush = async (ms = 0): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, ms));
};
/** 조건이 될 때까지 짧게 기다린다(연출은 "동작 줄이기"로 거의 0 초) */
const until = async (cond: () => boolean): Promise<void> => {
  for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 10));
};

const pet = (petId: string, over: Partial<PetEntry> = {}): PetEntry => ({
  petId,
  id: 'cat',
  speciesName: '고양이',
  hidden: false,
  rarity: 'common',
  name: '',
  level: 1,
  stage: 'baby',
  xp: 20,
  active: false,
  locked: false,
  obtainedAt: 1,
  ...over,
});
const view = (pets: PetEntry[]): CollectionView =>
  ({ tickets: 0, cost: { species: 3, cosmetic: 2 }, pulls: 0, untilPity: 50, active: 'cat', activePetId: pets.find((p) => p.active)?.petId ?? '', entries: [], pets, ownedCount: 0, total: 31, cosmeticLeft: 0, chances: [] }) as CollectionView;

const attached: [string, EventListenerOrEventListenerObject][] = [];
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ clearRect: vi.fn(), fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' })) as never);
  const original = document.addEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation((type: string, listener: EventListenerOrEventListenerObject) => {
    attached.push([type, listener]);
    original(type, listener);
  });
  // "동작 줄이기": 연출을 거의 건너뛴다
  (window as unknown as { matchMedia: unknown }).matchMedia = () => ({ matches: true });
});
afterEach(async () => {
  await new Promise((r) => setTimeout(r, 80)); // 앞 시험의 남은 연출이 다음 시험 화면을 건드리지 않게 마저 끝낸다
  for (const [type, listener] of attached.splice(0)) document.removeEventListener(type, listener);
  vi.restoreAllMocks();
});

const state: FusionData['state'] = [
  { kind: 'pet', tier: 'rare', chance: 0.4, fails: 2 },
  { kind: 'pet', tier: 'common', chance: 0.8, fails: 4 },
  { kind: 'cosmetic', tier: 'common', chance: 0.8, fails: 0 },
];

// ---------------------------------------------------------------- 조합 창
describe('조합 창', () => {
  const owls = (): PetEntry[] => [
    pet('me', { active: true, name: '나비' }),
    pet('o1', { id: 'owl', speciesName: '부엉이', rarity: 'rare', level: 5 }),
    pet('o2', { id: 'owl', speciesName: '부엉이', rarity: 'rare', level: 2 }),
    pet('o3', { id: 'owl', speciesName: '부엉이', rarity: 'rare', level: 8 }),
    pet('c1'),
    pet('c2'),
    pet('c3', { locked: true }),
    pet('h1', { id: 'tortoise', speciesName: '비밀', rarity: 'hidden', hidden: true }),
  ];

  async function open(pets: PetEntry[], fusion: Partial<FusionData> = {}) {
    document.body.innerHTML = pageBody('fusion.html');
    let current = view(pets);
    const api = {
      get: vi.fn(async () => current),
      fusionGet: vi.fn(async () => ({ ok: true, message: '', state, cosmetics: [], ...fusion }) as FusionData),
      fusePets: vi.fn(),
      fuseCosmetics: vi.fn(),
      onRefresh: vi.fn(),
      close: vi.fn(),
    };
    (window as unknown as { collectionApi: typeof api }).collectionApi = api;
    vi.resetModules();
    await import('./fusion.js');
    await flush();
    return { api, set: (p: PetEntry[]) => (current = view(p)) };
  }
  const card = (key: string): HTMLElement => document.querySelector<HTMLElement>(`#grid .card[data-key="${key}"]`)!;
  const slots = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#slots .slot')];

  it('조합대에는 빈 칸 3개가 있고, 잠근 펫·히든은 고를 수 없다고 이유와 함께 보이며 키우는 펫은 고를 수 있다(0046)', async () => {
    await open(owls());
    expect(slots()).toHaveLength(3);
    expect(slots().every((s) => !s.classList.contains('filled'))).toBe(true);
    expect(card('me').getAttribute('aria-disabled')).toBe('false'); // 키우는 펫(마지막 한 마리 포함)도 재료가 된다
    expect(card('c3').textContent).toContain('잠김');
    expect(card('h1').getAttribute('aria-disabled')).toBe('true');
    expect(card('o1').getAttribute('aria-disabled')).toBe('false');
    expect(el<HTMLButtonElement>('go').disabled).toBe(true);
  });

  it('재료를 올리면 칸이 채워지고, 다른 등급은 막히고, 3개면 다음 등급·확률·연속 실패가 보이며 합치기가 켜진다', async () => {
    await open(owls());
    card('o1').click();
    expect(slots()[0]!.classList.contains('filled')).toBe(true);
    expect(card('c1').getAttribute('aria-disabled')).toBe('true'); // 희귀를 올렸으니 일반은 못 올린다
    card('o2').click();
    expect(el<HTMLButtonElement>('go').disabled).toBe(true);
    card('o3').click();
    expect(slots().every((s) => s.classList.contains('filled'))).toBe(true);
    expect(el<HTMLButtonElement>('go').disabled).toBe(false);
    expect(el('core').textContent).toContain('특별');
    expect(el('core').textContent).toContain('40%');
    expect(el('core').textContent).toContain('연속 2번 실패');
    expect(el('core').querySelectorAll('.dots i')).toHaveLength(5);
    expect(el('core').querySelectorAll('.dots i.on')).toHaveLength(2);
  });

  it('4번 연속 실패한 등급은 "이번엔 확정"이라고 알려 준다', async () => {
    await open([pet('me', { active: true }), pet('c1'), pet('c2'), pet('c4')]);
    for (const k of ['c1', 'c2', 'c4']) card(k).click();
    expect(el('core').textContent).toContain('이번엔 확정');
    expect(el('core').querySelector('.dots i.sure.on')).not.toBeNull();
  });

  it('칸의 ✕ 나 같은 카드를 다시 누르면 뺀다. 비우기는 전부 뺀다', async () => {
    await open(owls());
    card('o1').click();
    card('o2').click();
    slots()[0]!.querySelector<HTMLButtonElement>('.rm')!.click();
    expect(slots().filter((s) => s.classList.contains('filled'))).toHaveLength(1);
    card('o2').click();
    expect(slots().filter((s) => s.classList.contains('filled'))).toHaveLength(0);
    card('o1').click();
    el('clear').click();
    expect(slots().filter((s) => s.classList.contains('filled'))).toHaveLength(0);
  });

  it('합치기는 먼저 확인을 묻고, 취소하면 서버에 보내지 않는다. 확인하면 그 3마리를 보내고 결과를 보여 준다', async () => {
    const { api } = await open(owls());
    const outcome: FuseOutcome = { success: true, tier: 'rare', next: 'special', chance: 0.4, fails: 0, pet_id: 'n1', species_id: 'panda', speciesName: '판다', rarity: 'special' };
    api.fusePets.mockResolvedValue({ ok: true, message: '조합 성공! 판다(이)가 나왔어요', result: outcome, view: view([pet('me', { active: true }), pet('c1')]) });
    for (const k of ['o1', 'o2', 'o3']) card(k).click();
    el('go').click();
    expect(el('confirm').hidden).toBe(false);
    expect(el('confirm-text').textContent).toContain('실패하면 같은 등급');
    el('confirm-no').click();
    expect(el('confirm').hidden).toBe(true);
    expect(api.fusePets).not.toHaveBeenCalled();
    el('go').click();
    el('confirm-yes').click();
    await until(() => el('core').classList.contains('win'));
    expect(api.fusePets).toHaveBeenCalledOnce();
    expect((api.fusePets.mock.calls[0] as unknown as [string[]])[0].sort()).toEqual(['o1', 'o2', 'o3']);
    expect(el('core').classList.contains('win')).toBe(true);
    expect(el('core').textContent).toContain('판다');
    expect(el('core').textContent).toContain('조합 성공');
    await until(() => el('status').textContent.includes('판다'));
    expect(el('status').textContent).toContain('판다');
  });

  it('실패하면 재료가 사라졌다고 알리고 연속 실패와 확정까지 남은 횟수를 보여 준다', async () => {
    const { api } = await open(owls());
    api.fusePets.mockResolvedValue({
      ok: true,
      message: '조합 실패…',
      result: { success: false, tier: 'rare', next: 'special', chance: 0.4, fails: 3, pet_id: 'r1', species_id: 'owl', speciesName: '부엉이', rarity: 'rare' } as FuseOutcome,
      view: view([pet('me', { active: true })]),
    });
    for (const k of ['o1', 'o2', 'o3']) card(k).click();
    el('go').click();
    el('confirm-yes').click();
    await until(() => el('core').classList.contains('lose'));
    expect(el('core').classList.contains('lose')).toBe(true);
    expect(el('core').textContent).toContain('재료 3개는 사라졌어요');
    expect(el('core').textContent).toContain('대신 같은 등급의 부엉이'); // 실패해도 같은 등급의 한 마리가 나온다
    expect(el('core').querySelector('canvas')).not.toBeNull();
    expect(el('core').textContent).toContain('연속 3번 실패');
  });

  it('서버가 거절하면 이유를 보여 주고 올려 둔 재료는 그대로다', async () => {
    const { api } = await open(owls());
    api.fusePets.mockResolvedValue({ ok: false, message: '경매장에 올린 동물이에요. 내리고 다시 해 주세요', view: view(owls()) });
    for (const k of ['o1', 'o2', 'o3']) card(k).click();
    el('go').click();
    el('confirm-yes').click();
    await until(() => el('status').textContent.includes('경매장'));
    expect(el('status').textContent).toContain('경매장');
    expect(slots().filter((s) => s.classList.contains('filled'))).toHaveLength(3);
  });

  it('로그인하지 않았으면 합치기가 막히고 안내가 나온다', async () => {
    await open(owls(), { ok: false, message: '로그인하면 쓸 수 있어요' });
    for (const k of ['o1', 'o2', 'o3']) card(k).click();
    expect(el<HTMLButtonElement>('go').disabled).toBe(true);
  });

  it('꾸미기 조합 탭: 입고 있는 꾸미기는 못 고르고, 같은 등급 3개를 합쳐 보낸다', async () => {
    const cosmetics = [
      { kind: 'accessory', itemId: 'ribbon', rarity: 'common', name: '리본', worn: false },
      { kind: 'accessory', itemId: 'sprout', rarity: 'common', name: '새싹', worn: false },
      { kind: 'accessory', itemId: 'cap', rarity: 'common', name: '모자', worn: false },
      { kind: 'accessory', itemId: 'crown', rarity: 'common', name: '왕관', worn: true },
      { kind: 'accessory', itemId: 'halo', rarity: 'legend', name: '후광', worn: false },
    ];
    const { api } = await open(owls(), { cosmetics });
    api.fuseCosmetics.mockResolvedValue({
      ok: true,
      message: '조합 성공! 안경을 얻었어요',
      result: { success: true, tier: 'common', next: 'uncommon', chance: 0.8, fails: 0, kind: 'accessory', item_id: 'glasses', itemName: '안경', rarity: 'uncommon' } as FuseOutcome,
      view: { ok: true, message: '', state, cosmetics: [] },
    });
    el('tab-cosmetic').click();
    expect(document.querySelectorAll('#grid .card')).toHaveLength(4); // 전설은 재료가 될 수 없다
    expect(card('accessory:crown').getAttribute('aria-disabled')).toBe('true');
    for (const k of ['accessory:ribbon', 'accessory:sprout', 'accessory:cap']) card(k).click();
    expect(el<HTMLButtonElement>('go').disabled).toBe(false);
    el('go').click();
    el('confirm-yes').click();
    await until(() => el('core').classList.contains('win'));
    expect(api.fuseCosmetics).toHaveBeenCalledWith([
      { kind: 'accessory', itemId: 'ribbon' },
      { kind: 'accessory', itemId: 'sprout' },
      { kind: 'accessory', itemId: 'cap' },
    ]);
    expect(el('core').textContent).toContain('안경');
  });
});

// ---------------------------------------------------------------- 성장 창
describe('성장 창', () => {
  const herd = (): PetEntry[] => [
    pet('main', { active: true, name: '나비', xp: 160, level: 5, rarity: 'common' }),
    pet('a', { xp: 200, level: 5 }), // 130
    pet('b', { id: 'owl', speciesName: '부엉이', rarity: 'rare', xp: 400, level: 7 }), // 280
    pet('c', { id: 'dragon', speciesName: '용', rarity: 'legend', xp: 0, level: 1 }), // 160
    pet('lock', { locked: true }),
  ];

  async function open(pets: PetEntry[]) {
    document.body.innerHTML = pageBody('growth.html');
    let current = view(pets);
    const api = {
      get: vi.fn(async () => current),
      feed: vi.fn(),
      onRefresh: vi.fn(),
      close: vi.fn(),
    };
    (window as unknown as { collectionApi: typeof api }).collectionApi = api;
    vi.resetModules();
    await import('./growth.js');
    await flush();
    return { api, set: (p: PetEntry[]) => (current = view(p)) };
  }
  const card = (key: string): HTMLElement => document.querySelector<HTMLElement>(`#grid .card[data-key="${key}"]`)!;

  it('처음에는 키우는 펫이 대상이고, 대상·잠근 펫은 먹일 수 없다(키우는 펫은 먹일 수 있다). 카드마다 받을 경험치가 보인다', async () => {
    await open(herd());
    expect(el('main-name').textContent).toBe('나비');
    expect(el('main-lv').textContent).toContain('Lv.5');
    expect(card('main').getAttribute('aria-disabled')).toBe('true');
    expect(card('lock').getAttribute('aria-disabled')).toBe('true');
    expect(card('a').textContent).toContain('+130 XP');
    expect(card('b').textContent).toContain('+280 XP');
    expect(card('c').textContent).toContain('+160 XP');
    expect(el<HTMLButtonElement>('feed').disabled).toBe(true);
  });

  it('먹일 펫을 고르면 쟁반에 모이고, 합계 경험치와 레벨 변화를 미리 보여 주며, 막대에 예상 구간이 생긴다', async () => {
    await open(herd());
    card('a').click();
    card('b').click();
    expect(document.querySelectorAll('#tray .mini')).toHaveLength(2);
    // 160 + 130 + 280 = 570 → 레벨 8
    expect(el('result').textContent).toContain('Lv.5 → Lv.8');
    expect(el('result').textContent).toContain('+410');
    expect(el('count').textContent).toContain('2/20');
    expect(parseFloat(el('fill-gain').style.width)).toBeGreaterThan(0);
    expect(el<HTMLButtonElement>('feed').disabled).toBe(false);
    card('b').click(); // 다시 누르면 뺀다
    expect(document.querySelectorAll('#tray .mini')).toHaveLength(1);
    expect(el('result').textContent).toContain('+130');
    el('clear').click();
    expect(document.querySelectorAll('#tray .mini')).toHaveLength(0);
    expect(el<HTMLButtonElement>('feed').disabled).toBe(true);
  });

  it('대상을 바꾸면 그 펫이 대상이 되고, 먹이로 골라 둔 것은 빠진다', async () => {
    await open(herd());
    card('b').click();
    el('change-main').click();
    expect(el('main-picker').hidden).toBe(false);
    document.querySelector<HTMLElement>('#main-grid .card[data-key="b"]')!.click();
    expect(el('main-picker').hidden).toBe(true);
    expect(el('main-name').textContent).toBe('부엉이');
    expect(document.querySelectorAll('#tray .mini')).toHaveLength(0);
    expect(card('b').getAttribute('aria-disabled')).toBe('true'); // 이제 부엉이가 대상이라 먹일 수 없다
  });

  it('등급 필터와 "이 등급 모두 고르기", 정렬이 동작한다', async () => {
    await open(herd());
    [...document.querySelectorAll<HTMLButtonElement>('#chips button')].find((b) => b.textContent === '일반')!.click();
    expect(document.querySelectorAll('#grid .card')).toHaveLength(3); // main · a · lock
    el('pick-tier').click();
    expect(document.querySelectorAll('#tray .mini')).toHaveLength(1); // a 만(대상·잠금은 제외)
    const sort = el<HTMLSelectElement>('sort');
    [...document.querySelectorAll<HTMLButtonElement>('#chips button')].find((b) => b.textContent === '전체')!.click();
    sort.value = 'level-asc';
    sort.dispatchEvent(new Event('change'));
    const order = [...document.querySelectorAll<HTMLElement>('#grid .card')].map((c) => c.dataset['key']);
    expect(order.indexOf('c')).toBeLessThan(order.indexOf('b')); // 레벨 낮은 순
  });

  it('먹이기는 확인을 묻고, 확인하면 대상과 먹이를 보내고 결과(레벨 업)를 보여 준다', async () => {
    const { api } = await open(herd());
    const outcome: FeedOutcome = { target_xp: 570, gained: 410, eaten: 2, level_before: 5, level_after: 8 };
    api.feed.mockResolvedValue({ ok: true, message: '나비에게 2마리를 먹였어요! 경험치 +410', result: outcome, view: view([pet('main', { active: true, name: '나비', xp: 570, level: 8 }), pet('c', { id: 'dragon', speciesName: '용', rarity: 'legend' })]) });
    card('a').click();
    card('b').click();
    el('feed').click();
    expect(el('confirm').hidden).toBe(false);
    expect(el('confirm-text').textContent).toContain('먹인 펫은 사라지고');
    el('confirm-no').click();
    expect(api.feed).not.toHaveBeenCalled();
    el('feed').click();
    el('confirm-yes').click();
    await until(() => el('levelup').textContent.includes('LEVEL UP'));
    expect(api.feed).toHaveBeenCalledOnce();
    const [target, foods] = api.feed.mock.calls[0] as unknown as [string, string[]];
    expect(target).toBe('main');
    expect([...foods].sort()).toEqual(['a', 'b']);
    expect(el('levelup').textContent).toContain('Lv.5 → Lv.8');
    await until(() => el('main-lv').textContent.includes('Lv.8'));
    expect(el('main-lv').textContent).toContain('Lv.8');
    expect(el('result').textContent).toContain('먹였어요');
    expect(document.querySelectorAll('#tray .mini')).toHaveLength(0);
    expect(document.querySelector('#grid .card[data-key="a"]')).toBeNull(); // 먹인 펫은 목록에서 사라진다
  });

  it('서버가 거절하면 이유를 보여 주고 고른 것은 그대로다', async () => {
    const { api } = await open(herd());
    api.feed.mockResolvedValue({ ok: false, message: '잠근 동물이에요. 잠금을 풀고 다시 해 주세요', view: view(herd()) });
    card('a').click();
    el('feed').click();
    el('confirm-yes').click();
    await until(() => el('result').textContent.includes('잠근'));
    expect(el('result').textContent).toContain('잠근');
    expect(document.querySelectorAll('#tray .mini')).toHaveLength(1);
  });

  it('패시브 줄이 키우는 펫의 레벨 단계와 다음 단계를 알려 주고, 먹이기 효율이 카드의 받는 경험치에 반영된다', async () => {
    const pets = [pet('main', { active: true, name: '나비', xp: 3000, level: 21 }), pet('a', { xp: 200, level: 5 }), pet('t', { id: 'owl', speciesName: '부엉이', rarity: 'rare', xp: 160, level: 5 })];
    await open(pets);
    expect(el('passive').textContent).toContain('베테랑');
    expect(el('passive').textContent).toContain('키우는 펫 Lv.21');
    expect(el('passive').textContent).toContain('먹이기 효율 62%'); // 숙련 +2%p
    expect(el('passive').textContent).toContain('조합 성공 +2%p'); // 베테랑
    expect(el('passive').textContent).toContain('다음: Lv.30 달인');
    expect(card('a').textContent).toContain('+134 XP'); // 200 × 62% + 10
    expect(card('t').textContent).toContain('+139 XP'); // 160 × 62% = 99 + 40
  });

  it('패시브가 아직 없으면 기본 60% 이고 첫 단계를 안내한다', async () => {
    await open(herd());
    expect(el('passive').textContent).toContain('먹이기 효율 60%');
    expect(el('passive').textContent).toContain('다음: Lv.10 숙련');
  });

  it('한 번에 20마리까지만 고를 수 있다', async () => {
    const many = [pet('main', { active: true }), ...Array.from({ length: 22 }, (_, i) => pet(`f${i}`))];
    await open(many);
    for (let i = 0; i < 22; i++) document.querySelector<HTMLElement>(`#grid .card[data-key="f${i}"]`)!.click();
    expect(document.querySelectorAll('#tray .mini')).toHaveLength(20);
    expect(el('count').textContent).toContain('20/20');
  });
});

describe('성장 창: 경험치 먹이', () => {
  async function openWith(coupons: number, useCoupon = vi.fn()) {
    document.body.innerHTML = pageBody('growth.html');
    const current = { ...view([pet('main', { active: true, name: '나비', xp: 160, level: 5 })]), coupons } as CollectionView;
    const api = { get: vi.fn(async () => current), feed: vi.fn(), useCoupon, onRefresh: vi.fn(), close: vi.fn() };
    (window as unknown as { collectionApi: typeof api }).collectionApi = api;
    vi.resetModules();
    await import('./growth.js');
    await flush();
    return { api, current };
  }

  it('가진 개수와 예상 경험치를 보여 주고, 개수를 바꾸면 예상이 바뀐다', async () => {
    await openWith(5);
    expect(el('coupon-label').textContent).toContain('경험치 먹이 5개');
    expect(el('coupon-preview').textContent).toContain('+100');
    el<HTMLInputElement>('coupon-n').value = '5';
    el('coupon-n').dispatchEvent(new Event('input'));
    expect(el('coupon-preview').textContent).toContain('+500');
    expect(el<HTMLButtonElement>('coupon-use').disabled).toBe(false);
  });

  it('없으면 쓸 수 없고 받는 방법을 알려 준다', async () => {
    await openWith(0);
    expect(el<HTMLButtonElement>('coupon-use').disabled).toBe(true);
    expect(el('coupon-preview').textContent).toContain('GitHub');
  });

  it('쓰면 키우는 펫과 개수를 보내고 결과 안내를 보여 준다', async () => {
    const useCoupon = vi.fn(async () => ({ ok: true, message: '나비에게 경험치 먹이 2개를 줬어요! 경험치 +200', result: { target_xp: 360, gained: 200, used: 2, xp_coupons: 3, level_before: 5, level_after: 5 }, view: { ...view([pet('main', { active: true, name: '나비', xp: 360, level: 5 })]), coupons: 3 } }));
    await openWith(5, useCoupon);
    el<HTMLInputElement>('coupon-n').value = '2';
    el('coupon-use').click();
    await new Promise((r) => setTimeout(r, 200));
    expect(useCoupon).toHaveBeenCalledWith('main', 2);
    expect(el('result').textContent).toContain('경험치 +200');
    expect(el('coupon-label').textContent).toContain('3개');
  });
});
