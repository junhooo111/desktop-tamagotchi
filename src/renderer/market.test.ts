// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const html = fs.readFileSync(path.join(process.cwd(), 'static', 'market.html'), 'utf8');
const body = /<body>([\s\S]*)<\/body>/.exec(html)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');

const listing = { listing_id: 'l1', price: 120, species_id: 'dragon', species_name: '드래곤', rarity: 'hidden', level: 11, seller_login: '<b>hax</b>', is_mine: false };
const pet = (o: Partial<{ pet_id: string; listing_id: string | null; price: number | null }> = {}) => ({
  pet_id: 'p1', species_id: 'cat', species_name: '고양이', rarity: 'common', level: 3, equipped: true, listing_id: null, price: null, ...o,
});
const tick = () => new Promise((r) => setTimeout(r, 0));

async function mount(view: unknown, extra: Record<string, unknown> = {}) {
  vi.resetModules();
  document.body.innerHTML = body;
  const api = { get: vi.fn().mockResolvedValue(view), buy: vi.fn(), sell: vi.fn(), cancel: vi.fn(), close: vi.fn(), ...extra };
  (window as unknown as { marketApi: unknown }).marketApi = api;
  await import('./market.js');
  await tick();
  return api;
}

describe('경매장 화면', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('남이 쓴 이름은 글자로만 보여 준다', async () => {
    await mount({ ok: true, coins: 500, listings: [listing], pets: [] });
    expect(document.querySelector('#list')!.innerHTML).not.toContain('<b>');
    expect(document.querySelector('#list')!.textContent).toContain('<b>hax</b>');
    expect(document.querySelector('#wallet')!.textContent).toContain('500');
  });

  it('게임머니가 모자라면 사기 버튼이 꺼져 있고, 충분하면 눌러서 산다', async () => {
    await mount({ ok: true, coins: 100, listings: [listing], pets: [] });
    expect((document.querySelector('#list button') as HTMLButtonElement).disabled).toBe(true);
    const buy = vi.fn().mockResolvedValue({ ok: true, message: '샀어요', view: { ok: true, coins: 380, listings: [], pets: [] } });
    await mount({ ok: true, coins: 500, listings: [listing], pets: [] }, { buy });
    (document.querySelector('#list button') as HTMLButtonElement).click();
    await tick();
    expect(buy).toHaveBeenCalledWith('l1');
    expect(document.querySelector('#note')!.textContent).toBe('샀어요');
  });

  it('마지막 한 마리도 팔 수 있다: 한 번 더 묻고, 취소하면 팔지 않고 확인하면 판다(0046)', async () => {
    const sell = vi.fn().mockResolvedValue({ ok: true, message: '올렸어요', view: { ok: true, coins: 0, listings: [], pets: [pet()] } });
    await mount({ ok: true, coins: 0, listings: [], pets: [pet()] }, { sell });
    (document.querySelector('[data-mode="sell"]') as HTMLButtonElement).click();
    const sellBtn = document.querySelector('#list button') as HTMLButtonElement;
    expect(sellBtn.disabled).toBe(false);
    (document.querySelector('#list input') as HTMLInputElement).value = '90';
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    sellBtn.click();
    await tick();
    expect(sell).not.toHaveBeenCalled();
    sellBtn.click();
    await tick();
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(sell).toHaveBeenCalledWith('p1', 90);
    confirm.mockRestore();
  });

  describe('뽑기권 사기', () => {
    const open = async (coins: number, extra: Record<string, unknown> = {}) => {
      const api = await mount({ ok: true, coins, tickets: 4, listings: [], pets: [] }, extra);
      (document.querySelector('[data-cat="tickets"]') as HTMLButtonElement).click();
      return api;
    };
    const input = (): HTMLInputElement => document.querySelector('#list input') as HTMLInputElement;
    const buyBtn = (): HTMLButtonElement => [...document.querySelectorAll<HTMLButtonElement>('#list button')].find((b) => b.textContent === '사기')!;

    it('탭을 열면 1장 100 게임머니와 지금 가진 뽑기권이 보이고, 사기/팔기 탭은 숨는다', async () => {
      await open(500);
      expect(document.querySelector('#list')!.textContent).toContain('1장 = 100 게임머니');
      expect(document.querySelector('#list')!.textContent).toContain('4장');
      expect(document.querySelector('#wallet')!.textContent).toContain('뽑기권 4장');
      expect((document.querySelector('#modes') as HTMLElement).hidden).toBe(true);
    });

    it('장수를 적으면 값이 바로 바뀌고, 게임머니가 모자라면 사기 버튼이 꺼진다', async () => {
      await open(250);
      expect(document.querySelector('#list .price')!.textContent).toContain('100');
      expect(buyBtn().disabled).toBe(false);
      input().value = '3';
      input().dispatchEvent(new Event('input'));
      expect(document.querySelector('#list .price')!.textContent).toContain('300');
      expect(buyBtn().disabled).toBe(true);
    });

    it('사기를 누르면 적은 장수로 부른다(하루 제한 없이 여러 번 가능)', async () => {
      const buyTickets = vi.fn().mockResolvedValue({ ok: true, message: '샀어요', view: { ok: true, coins: 300, tickets: 9, listings: [], pets: [] } });
      await open(800, { buyTickets });
      input().value = '5';
      input().dispatchEvent(new Event('input'));
      buyBtn().click();
      await tick();
      expect(buyTickets).toHaveBeenCalledWith(5);
      expect(document.querySelector('#wallet')!.textContent).toContain('뽑기권 9장');
    });

    it('범위 밖 장수(0·1001)는 살 수 없다', async () => {
      const buyTickets = vi.fn();
      await open(1_000_000, { buyTickets });
      for (const bad of ['0', '1001']) {
        input().value = bad;
        input().dispatchEvent(new Event('input'));
        expect(buyBtn().disabled, bad).toBe(true);
      }
      expect(buyTickets).not.toHaveBeenCalled();
    });
  });

  it('펫이 둘이면 가격을 적어 판다', async () => {
    const both = [pet(), pet({ pet_id: 'p2' })];
    const sell = vi.fn().mockResolvedValue({ ok: true, message: '올렸어요', view: { ok: true, coins: 0, listings: [], pets: both } });
    await mount({ ok: true, coins: 0, listings: [], pets: both }, { sell });
    (document.querySelector('[data-mode="sell"]') as HTMLButtonElement).click();
    (document.querySelector('#list input') as HTMLInputElement).value = '250';
    (document.querySelector('#list button') as HTMLButtonElement).click();
    await tick();
    expect(sell).toHaveBeenCalledWith('p1', 250);
  });

  it('판매 중인 펫은 내리기 버튼으로 내린다', async () => {
    const cancel = vi.fn().mockResolvedValue({ ok: true, message: '내렸어요', view: { ok: true, coins: 0, listings: [], pets: [] } });
    await mount({ ok: true, coins: 0, listings: [], pets: [pet(), pet({ pet_id: 'p2', listing_id: 'l9', price: 77 })] }, { cancel });
    (document.querySelector('[data-mode="sell"]') as HTMLButtonElement).click();
    const buttons = [...document.querySelectorAll('#list button')] as HTMLButtonElement[];
    buttons.find((b) => b.textContent === '내리기')!.click();
    await tick();
    expect(cancel).toHaveBeenCalledWith('l9');
  });

  it('꾸미기 탭: 미리보기 그림과 등급표가 나오고, 이미 가진 꾸미기는 못 사며, 팔기는 가격과 함께 부른다', async () => {
    const cl = { listing_id: 'c1', kind: 'neck', item_id: 'goldchain', rarity: 'legend', price: 300, seller_login: 'kim', is_mine: false };
    const mine = [{ kind: 'effect', item_id: 'snow', rarity: 'rare', tradable: true, listing_id: null, price: null }];
    const sellCosmetic = vi.fn().mockResolvedValue({ ok: true, message: '올렸어요', view: { ok: true, coins: 500, listings: [], pets: [], cosmeticListings: [cl], myCosmetics: mine } });
    await mount({ ok: true, coins: 500, listings: [], pets: [], cosmeticListings: [cl], myCosmetics: mine, me: { speciesId: 'cat', stage: 'adult' } }, { sellCosmetic });
    (document.querySelector('[data-cat="cosmetics"]') as HTMLButtonElement).click();
    expect(document.querySelectorAll('#list canvas.preview')).toHaveLength(1);
    expect(document.querySelector('#list .grade-tag')!.textContent).toBe('전설');
    expect((document.querySelector('#list button') as HTMLButtonElement).disabled).toBe(false);
    (document.querySelector('[data-mode="sell"]') as HTMLButtonElement).click();
    (document.querySelector('#list input') as HTMLInputElement).value = '40';
    (document.querySelector('#list button') as HTMLButtonElement).click();
    await tick();
    expect(sellCosmetic).toHaveBeenCalledWith('effect', 'snow', 40);
  });

  it('서버에 닿지 않으면 안내만 보여 준다', async () => {
    await mount({ ok: false, message: '로그인하면 볼 수 있어요', coins: 0, listings: [], pets: [] });
    expect(document.querySelector('#note')!.textContent).toBe('로그인하면 볼 수 있어요');
  });
});

describe('경매장 정렬', () => {
  it('싼 순·비싼 순·등급 높은 순으로 줄 세운다', async () => {
    const { sortListings } = await import('./market.js');
    const items = [
      { price: 50, rarity: 'rare' },
      { price: 10, rarity: 'common' },
      { price: 30, rarity: 'legend' },
      { price: 20, rarity: 'rare' },
    ];
    expect(sortListings(items, 'cheap').map((i) => i.price)).toEqual([10, 20, 30, 50]);
    expect(sortListings(items, 'pricey').map((i) => i.price)).toEqual([50, 30, 20, 10]);
    expect(sortListings(items, 'grade').map((i) => i.price)).toEqual([30, 20, 50, 10]);
  });
});
