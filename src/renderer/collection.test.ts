// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCollectionView, pullSpecies, startCollection, type Collection, type CollectionView } from '../shared/collection.js';
import { createPet } from '../shared/pet.js';

// 뽑기 창과 내 펫 창은 같은 스크립트를 쓴다. 시험에서는 두 화면을 함께 올려 놓고 본다.
const pageBody = (name: string): string => /<body>([\s\S]*)<\/body>/.exec(fs.readFileSync(path.join(process.cwd(), 'static', name), 'utf8'))?.[1]?.replace(/<script[\s\S]*?<\/script>/g, '') ?? '';
const body = pageBody('collection.html') + pageBody('pets.html');

const el = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const flush = async (ms = 0): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, ms));
};

/** 뽑기 연출(룰렛)이 끝날 때까지 기다린다. 컴퓨터가 바쁠 때도 흔들리지 않게 시간을 고정하지 않고 상태를 본다. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 250; i++) {
    await new Promise((r) => setTimeout(r, 20));
    if (el('reel').hidden && el('result-text').textContent !== '뽑는 중…' && !el('result').classList.contains('shaking') && el('result-text').textContent !== '') return;
  }
};
const base = (tickets: number): Collection => ({ ...startCollection({ ...createPet('cat', 1), xp: 300 }, 1), tickets });
const view = (c: Collection, left = 5): CollectionView => buildCollectionView(c, left);
const pets = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#grid .pet')];
const pet = (id: string): HTMLElement => pets().find((p) => p.dataset['id'] === id)!;

const fillRect = vi.fn();
const attached: [string, EventListenerOrEventListenerObject][] = [];
beforeEach(() => {
  fillRect.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ clearRect: vi.fn(), fillRect, fillStyle: '' })) as never);
  const original = document.addEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation((type: string, listener: EventListenerOrEventListenerObject) => {
    attached.push([type, listener]);
    original(type, listener);
  });
  document.body.innerHTML = body;
  // "동작 줄이기"로 룰렛을 짧게 돌려, 시험이 오래 기다리지 않게 한다
  (window as unknown as { matchMedia: unknown }).matchMedia = () => ({ matches: true });
});
afterEach(() => {
  for (const [type, listener] of attached.splice(0)) document.removeEventListener(type, listener);
  vi.restoreAllMocks();
});

let refreshCosFusionForTest: () => void = () => {};
async function open(initial: CollectionView) {
  let current = initial;
  let refresh: () => void = () => {};
  const api = {
    get: vi.fn(async () => current),
    pullSpecies: vi.fn(),
    pullCosmetic: vi.fn(),
    switchTo: vi.fn(),
    onRefresh: (cb: () => void) => (refresh = cb),
    close: vi.fn(),
  };
  (window as unknown as { collectionApi: typeof api }).collectionApi = api;
  vi.resetModules();
  await import('./collection.js');
  await flush();
  refreshCosFusionForTest = () => refresh();
  return { api, refresh: () => refresh(), set: (v: CollectionView) => (current = v) };
}

describe('뽑기·컬렉션 창', () => {
  it('뽑기권, 가진 동물 수, 비용, 확률, 천장을 보여 준다', async () => {
    await open(view(base(5)));
    expect(el('tickets').textContent).toContain('5장');
    expect(el('owned-count').textContent).toContain('1/31');
    expect(el('pull-species').textContent).toContain('3장');
    expect(el('pull-cosmetic').textContent).toContain('2장');
    expect(el('chances').textContent).toContain('일반 7종 각 7.1%');
    expect(el('chances').textContent).toContain('고급 3종 각 8%');
    expect(el('chances').textContent).toContain('히든 5종 각 0.20%');
    expect(el('chances').querySelectorAll('.grade')).toHaveLength(6);
    expect(el('pity').textContent).toContain('전설');
    expect(el('pity').textContent).toContain('50번');
  });

  it('내 펫 목록에는 가진 동물만 보여 주고, 키우는 동물이 정보와 함께 나온다(못 만난 동물은 도감에서 본다)', async () => {
    await open(view(base(0)));
    expect(pets()).toHaveLength(1);
    expect(pets()[0]!.dataset['id']).toBe('cat');
    const cat = pet('cat');
    expect(cat.textContent).toContain('고양이');
    expect(cat.textContent).toContain('Lv.6');
    expect(cat.textContent).toContain('성체');
    expect(cat.classList.contains('active')).toBe(true);
    expect(cat.querySelector('button')!.disabled).toBe(true); // 키우는 중
    expect(cat.querySelector('button')!.textContent).toBe('키우는 중');
    expect(pets().some((p) => p.dataset['id'] === 'dog')).toBe(false);
  });

  it('뽑기권이 모자라면 뽑기 버튼이 막힌다', async () => {
    await open(view(base(1)));
    expect(el<HTMLButtonElement>('pull-species').disabled).toBe(true);
    expect(el<HTMLButtonElement>('pull-cosmetic').disabled).toBe(true);
    const { api } = await open(view(base(2)));
    expect(el<HTMLButtonElement>('pull-species').disabled).toBe(true);
    expect(el<HTMLButtonElement>('pull-cosmetic').disabled).toBe(false);
    el('pull-species').click();
    expect(api.pullSpecies).not.toHaveBeenCalled();
  });

  it('꾸미기를 다 모았으면 꾸미기 뽑기가 막힌다', async () => {
    await open(view(base(9), 0));
    expect(el<HTMLButtonElement>('pull-cosmetic').disabled).toBe(true);
    expect(el('pull-cosmetic').textContent).toContain('모두');
  });

  it('동물 뽑기: 누르면 연출을 하고, 결과(새 동물)와 늘어난 목록을 보여 준다', async () => {
    const after = pullSpecies(base(3), 2, () => 0.75).collection;
    const { api } = await open(view(base(3)));
    // 서버 응답이 오기 전까지는 알이 흔들리며 "뽑는 중"이 보인다
    api.pullSpecies.mockImplementation(() => new Promise((r) => setTimeout(() => r({ ok: true, message: '부엉이(이)가 새로 왔어요!', id: 'owl', isNew: true, hidden: false, count: 1, view: view(after) }), 600)));
    el('pull-species').click();
    await flush();
    expect(el('result').hidden).toBe(false);
    expect(el('result').classList.contains('shaking')).toBe(true);
    expect(el('result-text').textContent).toBe('뽑는 중…');
    await settle();
    expect(el('result').classList.contains('shaking')).toBe(false);
    expect(el('result-text').textContent).toContain('부엉이');
    expect(el('tickets').textContent).toContain('0장');
    expect(pet('owl').classList.contains('empty')).toBe(false);
    expect(pet('owl').querySelector('button')!.textContent).toBe('꺼내기');
    expect(fillRect).toHaveBeenCalled();
  });

  it('뽑고 나면 뽑기권·가진 수·천장·뽑은 횟수 문구가 새 값으로 바뀐다', async () => {
    const before = base(7);
    const after = pullSpecies(before, 2, () => 0.75).collection; // 부엉이
    const { api } = await open(view(before));
    expect(el('pity').textContent).toContain('50번 안에');
    expect(el('pity').textContent).toContain('지금까지 0번');
    expect(el('tickets').textContent).toContain('7장');
    expect(el('owned-count').textContent).toContain('1/31');
    api.pullSpecies.mockResolvedValue({ ok: true, message: '부엉이(이)가 새로 왔어요!', id: 'owl', isNew: true, hidden: false, count: 1, view: view(after) });
    el('pull-species').click();
    await settle();
    expect(el('pity').textContent).toContain('49번 안에');
    expect(el('pity').textContent).toContain('지금까지 1번');
    expect(el('tickets').textContent).toContain('4장');
    expect(el('owned-count').textContent).toContain('2/31');
  });

  it('뽑는 중에 새로고침 신호가 와도 연출이 끝난 뒤 최신 값으로 다시 맞춘다', async () => {
    const before = base(7);
    const after = pullSpecies(before, 2, () => 0.75).collection;
    const newer: Collection = { ...after, tickets: after.tickets + 2 }; // 뽑는 사이에 레벨 보상으로 뽑기권이 늘었다
    const { api, refresh, set } = await open(view(before));
    api.pullSpecies.mockResolvedValue({ ok: true, message: '부엉이(이)가 새로 왔어요!', id: 'owl', isNew: true, hidden: false, count: 1, view: view(after) });
    el('pull-species').click();
    await flush();
    set(view(newer));
    refresh(); // 연출 중이라 바로 반영하지 못한다
    await settle();
    expect(api.get).toHaveBeenCalledTimes(2); // 처음 한 번 + 연출이 끝난 뒤 한 번
    expect(el('tickets').textContent).toContain('6장');
  });

  it('히든이 나오면 특별한 모습으로 보여 주고, 등급 이름이 무지개로 흐른다', async () => {
    const after = pullSpecies(base(3), 2, () => 0.995).collection; // 현무
    const { api } = await open(view(base(3)));
    api.pullSpecies.mockResolvedValue({ ok: true, message: '', id: 'tortoise', rarity: 'hidden', isNew: true, hidden: true, count: 1, view: view(after) });
    el('pull-species').click();
    await settle();
    expect(el('result').classList.contains('win-hidden')).toBe(true);
    expect(pet('tortoise').textContent).toContain('현무');
    expect(el('result-text').textContent).toBe('현무가 나왔어요! (히든) ✨ 새로 왔어요!');
    expect(el('result-text').querySelector('.grade-hidden')!.textContent).toBe('히든');
  });

  it('결과 문구는 "~가 나왔어요! (등급)" 이고 등급마다 색 클래스가 붙으며, 받침에 따라 이/가가 바뀐다', async () => {
    const cases: Array<[string, string, string, string]> = [['rabbit', 'common', '토끼가', 'common'], ['bear', 'uncommon', '곰이', 'uncommon'], ['owl', 'rare', '부엉이가', 'rare'], ['panda', 'special', '판다가', 'special'], ['dragon', 'legend', '용이', 'legend']];
    // 한 화면에서 여러 번 뽑으면 앞 결과가 남아 있으니, 케이스마다 새로 연다
    for (const [id, rarity, who, cls] of cases) {
      document.body.innerHTML = body;
      const after = base(3);
      const { api } = await open(view(base(3)));
      api.pullSpecies.mockResolvedValue({ ok: true, message: '', id, rarity, isNew: false, hidden: false, count: 2, view: view(after) });
      el('pull-species').click();
      await settle();
      expect(el('result-text').textContent, id).toContain(`${who} 나왔어요!`);
      expect(el('result-text').querySelector(`.grade-${cls}`), id).not.toBeNull();
      expect(el('result-text').textContent, id).toContain('2마리째');
    }
    expect(el('result').classList.contains('win-legend')).toBe(true);
  });

  it('실패하면(예: 뽑기권 부족) 이유만 보여 주고 목록은 그대로다', async () => {
    const { api } = await open(view(base(9)));
    api.pullCosmetic.mockResolvedValue({ ok: false, message: '꾸미기를 모두 모았어요!', view: view(base(9), 0) });
    el('pull-cosmetic').click();
    await settle();
    expect(el('result-text').textContent).toContain('모두 모았어요');
  });

  it('꺼내기를 누르면 그 동물만 메인에 보내고, 돌려받은 상태(키우는 중 표시)로 다시 그린다', async () => {
    const two = pullSpecies(base(3), 2, () => 0.75).collection;
    const { api } = await open(view(two));
    const owlId = Object.values(two.pets).find((o) => o.pet.speciesId === 'owl')!.id;
    const switched: Collection = { ...two, active: owlId };
    api.switchTo.mockResolvedValue({ ok: true, message: '펭귄(을)를 꺼냈어요', view: view(switched) });
    pet('owl').querySelector('button')!.click();
    await flush();
    expect(api.switchTo).toHaveBeenCalledWith(owlId);
    expect(pet('owl').classList.contains('active')).toBe(true);
    expect(pet('cat').classList.contains('active')).toBe(false);
    expect(pet('cat').querySelector('button')!.textContent).toBe('꺼내기');
    expect(el('result-text').textContent).toContain('꺼냈어요');
  });

  describe('내 펫 목록: 마리마다·필터·정렬·잠금·이름', () => {
    /** 고양이(키우는 중) + 부엉이 두 마리(하나는 경험치가 높다) */
    const herd = (): Collection => {
      const c = base(9);
      const withOwls = pullSpecies(pullSpecies(c, 2, () => 0.75, () => 'o1').collection, 2, () => 0.75, () => 'o2').collection;
      return { ...withOwls, pets: { ...withOwls.pets, o2: { ...withOwls.pets['o2']!, name: '큰부엉이', obtainedAt: 99, pet: { ...withOwls.pets['o2']!.pet, xp: 900 } } } };
    };
    const cards = (): string[] => [...document.querySelectorAll<HTMLElement>('#grid .pet')].map((p) => p.dataset['pet']!);

    it('같은 종도 마리마다 한 줄로 나오고, 키우는 동물이 맨 앞, 나머지는 레벨 높은 순이다', async () => {
      const c = herd();
      await open(view(c));
      expect(cards()).toHaveLength(3);
      expect(cards()[0]).toBe(c.active);
      expect(cards().slice(1)).toEqual(['o2', 'o1']);
      expect(el('owned-count').textContent).toContain('3마리');
      expect(el('owned-count').textContent).toContain('도감 2/31종');
    });

    it('등급·잠금·검색으로 거르고 정렬을 바꾼다', async () => {
      const h = herd();
      const locked = { ...h, pets: { ...h.pets, o1: { ...h.pets['o1']!, locked: true } } };
      await open(view(locked));
      const select = (id: string, value: string) => {
        const e = el<HTMLSelectElement>(id);
        e.value = value;
        e.dispatchEvent(new Event('change'));
      };
      select('list-rarity', 'rare');
      expect(cards().sort()).toEqual(['o1', 'o2']);
      select('list-lock', 'locked');
      expect(cards()).toEqual(['o1']);
      select('list-lock', 'all');
      const search = el<HTMLInputElement>('list-search');
      search.value = '큰부엉';
      search.dispatchEvent(new Event('input'));
      expect(cards()).toEqual(['o2']);
      search.value = '없는이름';
      search.dispatchEvent(new Event('input'));
      expect(cards()).toEqual([]);
      expect(el('list-empty').hidden).toBe(false);
      search.value = '';
      search.dispatchEvent(new Event('input'));
      select('list-rarity', 'all');
      select('list-sort', 'obtained'); // 얻은 순은 처음에 최근 것이 앞
      expect(cards().slice(1)).toEqual(['o2', 'o1']);
      el('list-dir').click();
      expect(cards().slice(1)).toEqual(['o1', 'o2']);
    });

    it('잠그기를 누르면 그 마리만 메인에 알리고, 돌려받은 목록으로 다시 그린다', async () => {
      const c = herd();
      const { api } = await open(view(c));
      const after = { ...c, pets: { ...c.pets, o1: { ...c.pets['o1']!, locked: true } } };
      Object.assign(api, { setLocked: vi.fn(async () => ({ ok: true, message: '잠갔어요', view: view(after) })) });
      document.querySelector<HTMLElement>('#grid .pet[data-pet="o1"] button.lock')!.click();
      await flush();
      expect((api as unknown as { setLocked: ReturnType<typeof vi.fn> }).setLocked).toHaveBeenCalledWith('o1', true);
      expect(document.querySelector('#grid .pet[data-pet="o1"]')!.classList.contains('locked')).toBe(true);
      expect(document.querySelector('#grid .pet[data-pet="o1"] button.lock')!.textContent).toContain('잠김');
    });

    it('이름 버튼은 카드 안에 입력칸을 열고, 저장하면 그 마리의 이름만 바꾼다(Esc 는 취소)', async () => {
      const c = herd();
      const { api } = await open(view(c));
      const after = { ...c, pets: { ...c.pets, o1: { ...c.pets['o1']!, name: '아기부엉이' } } };
      const rename = vi.fn(async () => ({ ok: true, message: "이름을 '아기부엉이'(으)로 바꿨어요", view: view(after) }));
      Object.assign(api, { rename });
      const card = () => document.querySelector<HTMLElement>('#grid .pet[data-pet="o1"]')!;
      card().querySelector<HTMLButtonElement>('button.rename')!.click();
      const input = card().querySelector<HTMLInputElement>('.name-edit input')!;
      expect(input.maxLength).toBe(12);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(card().querySelector('.name-edit')).toBeNull();
      expect(rename).not.toHaveBeenCalled();
      card().querySelector<HTMLButtonElement>('button.rename')!.click();
      const again = card().querySelector<HTMLInputElement>('.name-edit input')!;
      again.value = '아기부엉이';
      again.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await flush();
      expect(rename).toHaveBeenCalledWith('o1', '아기부엉이');
      expect(card().textContent).toContain('아기부엉이');
      expect(el('switch-note').textContent).toContain('아기부엉이');
    });
  });

  describe('골라서 조합·먹이기', () => {
    /** 키우는 고양이 + 부엉이(희귀) 세 마리(o1~o3, 경험치 200 · 400 · 600) */
    const owls = (): Collection => {
      let c = base(12);
      for (const id of ['o1', 'o2', 'o3']) c = pullSpecies(c, 2, () => 0.75, () => id).collection;
      const xp = { o1: 200, o2: 400, o3: 600 } as const;
      return { ...c, pets: Object.fromEntries(Object.entries(c.pets).map(([id, o]) => [id, id in xp ? { ...o, pet: { ...o.pet, xp: xp[id as keyof typeof xp] } } : o])) };
    };
    const state = [
      { kind: 'pet', tier: 'rare', chance: 0.4, fails: 2 },
      { kind: 'cosmetic', tier: 'common', chance: 0.8, fails: 0 },
    ];
    const loggedIn = { ok: true, message: '', state, cosmetics: [] };
    const cards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#grid .pet')];
    const checkbox = (id: string) => document.querySelector<HTMLInputElement>(`#grid .pet[data-pet="${id}"] .pick input`)!;
    const pick = (id: string) => {
      const box = checkbox(id);
      box.checked = true;
      box.dispatchEvent(new Event('change'));
    };

    it('고르기 모드를 켜면 카드마다 체크칸이 생기고, 키우는 동물과 잠근 동물은 고를 수 없다', async () => {
      const c = owls();
      const locked = { ...c, pets: { ...c.pets, o1: { ...c.pets['o1']!, locked: true } } };
      const { api } = await open(view(locked));
      Object.assign(api, { fusionGet: vi.fn(async () => loggedIn) });
      expect(el('select-bar').hidden).toBe(true);
      expect(cards().some((p) => p.querySelector('.pick'))).toBe(false);
      el('select-toggle').click();
      await flush();
      expect(el('select-bar').hidden).toBe(false);
      expect(checkbox(locked.active).disabled).toBe(true); // 키우는 동물
      expect(checkbox('o1').disabled).toBe(true); // 잠근 동물
      expect(checkbox('o2').disabled).toBe(false);
      el('select-toggle').click(); // 끝내기
      expect(el('select-bar').hidden).toBe(true);
      expect(cards().some((p) => p.querySelector('.pick'))).toBe(false);
    });

    it('같은 등급 3마리를 고르면 조합 단추가 켜지고 확률과 연속 실패가 보이며, 누르면 확인 뒤 그 3마리를 보낸다', async () => {
      const c = owls();
      const { api } = await open(view(c));
      const after = { ...c, pets: Object.fromEntries(Object.entries(c.pets).filter(([id]) => !['o1', 'o2', 'o3'].includes(id))) } as Collection;
      const fusePets = vi.fn(async () => ({ ok: true, message: '조합 성공! 용(이)가 나왔어요', view: view(after) }));
      Object.assign(api, { fusionGet: vi.fn(async () => loggedIn), fusePets });
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
      el('select-toggle').click();
      await flush();
      expect(el<HTMLButtonElement>('do-fuse').disabled).toBe(true);
      pick('o1');
      pick('o2');
      expect(el<HTMLButtonElement>('do-fuse').disabled).toBe(true);
      pick('o3');
      expect(el<HTMLButtonElement>('do-fuse').disabled).toBe(false);
      expect(el('select-info').textContent).toContain('희귀 3마리 → 특별 1마리');
      expect(el('select-info').textContent).toContain('성공 40%');
      expect(el('select-info').textContent).toContain('연속 실패 2번');
      expect(el('select-info').textContent).toContain('3번째 안에 확정'); // 실패 2번이면 최대 3번 더
      el('do-fuse').click();
      await flush();
      expect(confirm).toHaveBeenCalledOnce();
      expect(confirm.mock.calls[0]![0]).toContain('희귀 3마리를 조합할까요');
      expect(fusePets).toHaveBeenCalledWith(expect.arrayContaining(['o1', 'o2', 'o3']));
      expect((fusePets.mock.calls[0] as unknown as [string[]])[0]).toHaveLength(3);
      expect(el('select-note').textContent).toContain('조합 성공');
      expect(cards().some((p) => p.dataset['pet'] === 'o1')).toBe(false);
    });

    it('확인 창에서 취소하면 서버에 보내지 않는다', async () => {
      const c = owls();
      const { api } = await open(view(c));
      const fusePets = vi.fn();
      Object.assign(api, { fusionGet: vi.fn(async () => loggedIn), fusePets });
      vi.spyOn(window, 'confirm').mockReturnValue(false);
      el('select-toggle').click();
      await flush();
      for (const id of ['o1', 'o2', 'o3']) pick(id);
      el('do-fuse').click();
      await flush();
      expect(fusePets).not.toHaveBeenCalled();
    });

    it('등급이 섞이면 조합할 수 없다고 알려 준다', async () => {
      const c = owls();
      const mixed = { ...c, pets: { ...c.pets, o3: { ...c.pets['o3']!, pet: { ...c.pets['o3']!.pet, speciesId: 'cat' as const } } } };
      const { api } = await open(view(mixed));
      Object.assign(api, { fusionGet: vi.fn(async () => loggedIn) });
      el('select-toggle').click();
      await flush();
      for (const id of ['o1', 'o2', 'o3']) pick(id);
      expect(el<HTMLButtonElement>('do-fuse').disabled).toBe(true);
      expect(el('select-info').textContent).toContain('같은 등급');
    });

    it('먹이기: 대상을 고르면 받을 경험치(60% + 등급 기본값)와 레벨 변화를 미리 보여 주고, 누르면 대상과 먹이를 보낸다', async () => {
      const c = owls();
      const { api } = await open(view(c));
      const feed = vi.fn(async () => ({ ok: true, message: '먹였어요! 경험치 +260', view: view(c) }));
      Object.assign(api, { fusionGet: vi.fn(async () => loggedIn), feed });
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      el('select-toggle').click();
      await flush();
      pick('o1'); // 경험치 200 희귀: floor(120) + 40 = 160
      pick('o2'); // 400: 240 + 40 = 280
      const select = el<HTMLSelectElement>('feed-target');
      expect([...select.options].map((o) => o.value)).not.toContain('o1'); // 먹이는 동물은 대상 목록에 없다
      select.value = 'o3';
      select.dispatchEvent(new Event('change'));
      expect(el('select-info').textContent).toContain('먹이기: 2마리');
      expect(el('select-info').textContent).toContain('+440');
      expect(el<HTMLButtonElement>('do-feed').disabled).toBe(false);
      el('do-feed').click();
      await flush();
      expect(feed).toHaveBeenCalledWith('o3', expect.arrayContaining(['o1', 'o2']));
      expect(el('select-note').textContent).toContain('먹였어요');
    });

    it('로그인하지 않았으면 조합·먹이기 단추가 막힌다', async () => {
      const c = owls();
      const { api } = await open(view(c));
      Object.assign(api, { fusionGet: vi.fn(async () => ({ ok: false, message: '로그인하면 쓸 수 있어요', state: [], cosmetics: [] })) });
      el('select-toggle').click();
      await flush();
      for (const id of ['o1', 'o2', 'o3']) pick(id);
      expect(el<HTMLButtonElement>('do-fuse').disabled).toBe(true);
      expect(el<HTMLButtonElement>('do-feed').disabled).toBe(true);
      expect(el('select-info').textContent).toContain('로그인');
    });

    it('꾸미기 조합(뽑기 창): 같은 등급 3개를 고르면 단추가 켜지고, 입고 있는 꾸미기는 고를 수 없으며, 누르면 보낸다', async () => {
      const cosmetics = [
        { kind: 'accessory', itemId: 'ribbon', rarity: 'common', name: '리본', worn: false },
        { kind: 'accessory', itemId: 'sprout', rarity: 'common', name: '새싹', worn: false },
        { kind: 'accessory', itemId: 'cap', rarity: 'common', name: '모자', worn: false },
        { kind: 'accessory', itemId: 'crown', rarity: 'common', name: '왕관', worn: true },
        { kind: 'accessory', itemId: 'halo', rarity: 'uncommon', name: '천사 링', worn: false },
      ];
      const { api } = await open(view(base(0)));
      const fuseCosmetics = vi.fn(async () => ({ ok: true, message: '조합 성공! 안경을 얻었어요', view: { ok: true, message: '', state, cosmetics: [] } }));
      Object.assign(api, { fusionGet: vi.fn(async () => ({ ...loggedIn, cosmetics })), fuseCosmetics });
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      // 창이 열릴 때 한 번 읽는 것을 다시 부른다(이 시험은 api 를 열고 나서 채웠다)
      refreshCosFusionForTest();
      await flush();
      const boxes = [...document.querySelectorAll<HTMLInputElement>('#cos-list input')];
      expect(boxes).toHaveLength(5);
      expect(boxes.filter((b) => b.disabled)).toHaveLength(1); // 입고 있는 왕관
      expect(el<HTMLButtonElement>('cos-fuse').disabled).toBe(true);
      for (const b of boxes.slice(0, 3)) {
        b.checked = true;
        b.dispatchEvent(new Event('change'));
      }
      expect(el<HTMLButtonElement>('cos-fuse').disabled).toBe(false);
      expect(el('cos-info').textContent).toContain('일반 3개 → 고급 1개');
      expect(el('cos-info').textContent).toContain('성공 80%');
      el('cos-fuse').click();
      await flush();
      expect(fuseCosmetics).toHaveBeenCalledWith([
        { kind: 'accessory', itemId: 'ribbon' },
        { kind: 'accessory', itemId: 'sprout' },
        { kind: 'accessory', itemId: 'cap' },
      ]);
      expect(el('result-text').textContent).toContain('조합 성공');
    });
  });

  it('메인이 새로고침 신호를 보내면 다시 가져와 그린다(중복으로 쌓이지 않는다)', async () => {
    const { api, refresh, set } = await open(view(base(0)));
    set(view(base(7)));
    refresh();
    await flush();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(el('tickets').textContent).toContain('7장');
    expect(pets()).toHaveLength(1);
  });

  it('닫기 버튼과 Esc 로 닫는다', async () => {
    const { api } = await open(view(base(0)));
    el('close').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(api.close).toHaveBeenCalledTimes(2);
  });
});

describe('뽑기 룰렛', () => {
  it('결과 칸이 정해진 자리에 놓이고, 지나가는 칸은 동물 모습(히든도 ???가 아님)이며 희귀도 표시가 있다', async () => {
    const { buildReel } = await import('./collection.js');
    const entries = view(base(0)).entries;
    const owl = entries.find((e) => e.id === 'owl')!;
    const result = { ok: true as const, message: '', view: view(base(0)), id: 'owl' as const, isNew: true, hidden: false, count: 1 };
    const { items, final } = buildReel(result, entries);
    expect(items.length).toBeGreaterThan(final + 2);
    expect(items[final]!.rarity).toBe(owl.hidden ? 'hidden' : 'common');
    expect(items.every((i) => i.rows.length > 0)).toBe(true);
    const dragon = buildReel({ ...result, id: 'dragon' as const, hidden: true }, entries);
    expect(dragon.items[dragon.final]!.rarity).toBe('hidden');
  });

  it('동물 뽑기를 하면 룰렛이 칸을 만들고 끝나면 결과 그림이 다시 보인다', async () => {
    const after = pullSpecies(base(3), 2, () => 0.75).collection;
    const { api } = await open(view(base(3)));
    api.pullSpecies.mockResolvedValue({ ok: true, message: '부엉이(이)가 새로 왔어요!', id: 'owl', isNew: true, hidden: false, count: 1, view: view(after) });
    el('pull-species').click();
    await flush(100);
    expect(el('strip').children.length).toBeGreaterThan(10);
    expect(el('strip').querySelector('.final')).not.toBeNull();
    await settle();
    expect(el('reel').hidden).toBe(true);
    expect(el<HTMLCanvasElement>('result-canvas').hidden).toBe(false);
  });
});

describe('꾸미기 뽑기 결과의 등급', () => {
  it('"마법사 모자를 얻었어요! (희귀)" 처럼 등급 이름에 색이 입혀지고, 룰렛 칸마다 등급이 있다', async () => {
    const { api } = await open(view(base(5)));
    api.pullCosmetic.mockResolvedValue({ ok: true, message: '', kind: 'accessory', itemId: 'witch', rarity: 'rare', view: view(base(3)) });
    el('pull-cosmetic').click();
    await flush(100);
    const grades = new Set([...el('strip').querySelectorAll('.cell')].map((c) => [...c.classList].find((k) => ['common', 'uncommon', 'rare', 'special', 'legend', 'hidden', 'plain'].includes(k))));
    expect(grades.has('plain')).toBe(false); // 꾸미기도 등급 색으로 빛난다
    expect(el('strip').querySelector('.final')!.classList.contains('rare')).toBe(true);
    await settle();
    expect(el('result-text').textContent).toBe('마법사 모자를 얻었어요! (희귀)');
    expect(el('result-text').querySelector('.grade-rare')).not.toBeNull();
  });

  it('전설 꾸미기는 결과 칸 배경이 전설색이다', async () => {
    const { api } = await open(view(base(5)));
    api.pullCosmetic.mockResolvedValue({ ok: true, message: '', kind: 'accessory', itemId: 'wings', rarity: 'legend', view: view(base(3)) });
    el('pull-cosmetic').click();
    await settle();
    expect(el('result').classList.contains('win-legend')).toBe(true);
    expect(el('result-text').textContent).toBe('날개를 얻었어요! (전설)');
  });
});
