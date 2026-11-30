import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createNotifier } from './notifier.js';
import { SeenStore } from './seen-store.js';
import type { ServerGame } from './server-game.js';

const seenFile = () => new SeenStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'notif-')), 's.json'));

function setup(game: Partial<ServerGame>, opts: { on?: boolean; onTicketGift?: (froms: string[]) => void } = {}) {
  const said: string[] = [];
  const applied: Array<{ cosmetics: boolean }> = [];
  const seen = seenFile();
  const n = createNotifier({
    game: () => game as ServerGame,
    userId: () => 'u1',
    serverOn: () => opts.on ?? true,
    say: (t) => said.push(t),
    L: (ko) => ko,
    seen,
    applyServerState: (o) => applied.push(o),
    ...(opts.onTicketGift ? { onTicketGift: opts.onTicketGift } : {}),
  });
  return { n, said, applied, seen };
}

describe('notifier', () => {
  it('로그인하지 않았거나 서버를 안 쓰면 아무것도 부르지 않는다', async () => {
    const mySales = vi.fn();
    const { n } = setup({ mySales } as never, { on: false });
    await n.checkSales();
    expect(mySales).not.toHaveBeenCalled();
  });

  it('처음에는 지금부터 시작하고(말하지 않음), 그다음 확인에서 새 판매를 알린다', async () => {
    const mySales = vi.fn().mockResolvedValue([{ buyer_login: 'kim', species_name: '고양이', level: 3, price: 50, sold_at: '2026-02-01T00:00:00Z' }]);
    const { n, said, applied, seen } = setup({ mySales, refresh: vi.fn().mockResolvedValue({ ok: true }) } as never);
    await n.checkSales();
    expect(mySales).not.toHaveBeenCalled();
    expect(said).toEqual([]);
    await n.checkSales();
    expect(said[0]).toContain('kim');
    expect(said[0]).toContain('50');
    expect(applied).toEqual([{ cosmetics: false }]);
    expect(seen.get('u1')).toBe('2026-02-01T00:00:00Z');
  });

  it('꾸미기 판매와 받은 선물을 알리고 꾸미기 상태를 반영한다', async () => {
    const cosmeticSales = vi.fn().mockResolvedValue([{ buyer_login: 'lee', kind: 'neck', item_id: 'goldchain', price: 90, sold_at: 't1' }]);
    const cosmeticGifts = vi.fn().mockResolvedValue([{ from_login: 'park', kind: 'effect', item_id: 'snow', created_at: 't2' }]);
    const { n, said, applied, seen } = setup({ cosmeticSales, cosmeticGifts, ticketGifts: vi.fn().mockResolvedValue([]), refresh: vi.fn().mockResolvedValue({ ok: true }) } as never);
    await n.checkCosmeticTrades(); // 시작
    await n.checkCosmeticTrades();
    expect(said).toHaveLength(2);
    expect(said[0]).toContain('황금 목걸이');
    expect(said[1]).toContain('park');
    expect(applied).toEqual([{ cosmetics: true }]);
    expect(seen.get('u1:cos')).toBe('t1');
    expect(seen.get('u1:gift')).toBe('t2');
  });

  it('받은 뽑기권 선물을 보낸 사람 이름과 함께 알리고, 뽑기권을 서버 기준으로 다시 읽는다', async () => {
    const ticketGifts = vi.fn().mockResolvedValue([{ from_login: 'park', created_at: 't3' }]);
    const refresh = vi.fn().mockResolvedValue({ ok: true });
    const { n, said, applied, seen } = setup({ ticketGifts, refresh, cosmeticSales: vi.fn().mockResolvedValue([]), cosmeticGifts: vi.fn().mockResolvedValue([]) } as never);
    await n.checkCosmeticTrades(); // 처음에는 지금부터 시작한다(말하지 않음)
    expect(said).toEqual([]);
    await n.checkCosmeticTrades();
    expect(said).toEqual(['🎟️ park 님이 뽑기권 1장을 선물했어요!']);
    expect(refresh).toHaveBeenCalled();
    expect(applied).toEqual([{ cosmetics: true }]);
    expect(seen.get('u1:tgift')).toBe('t3');
  });

  it('뽑기권 선물이 여러 건이면 장수로 알리고, 서버에 함수가 없어 null 이면 조용하다', async () => {
    const many = vi.fn().mockResolvedValue([{ from_login: 'a', created_at: 't1' }, { from_login: 'b', created_at: 't2' }]);
    const one = setup({ ticketGifts: many, refresh: vi.fn().mockResolvedValue({ ok: true }), cosmeticSales: vi.fn().mockResolvedValue([]), cosmeticGifts: vi.fn().mockResolvedValue([]) } as never);
    await one.n.checkCosmeticTrades();
    await one.n.checkCosmeticTrades();
    expect(one.said).toEqual(['🎟️ 친구들이 뽑기권 2장을 선물했어요!']);
    const none = setup({ ticketGifts: vi.fn().mockResolvedValue(null), cosmeticSales: vi.fn().mockResolvedValue([]), cosmeticGifts: vi.fn().mockResolvedValue([]) } as never);
    await none.n.checkCosmeticTrades();
    await none.n.checkCosmeticTrades();
    expect(none.said).toEqual([]);
  });

  it('뽑기권 선물을 받으면 말풍선 대신 선물 상자 연출에 보낸 사람들을 넘기고, 뽑기권은 서버 기준으로 다시 읽는다', async () => {
    const onTicketGift = vi.fn();
    const ticketGifts = vi.fn().mockResolvedValue([{ from_login: 'park', created_at: 't1' }, { from_login: 'kim', created_at: 't2' }]);
    const refresh = vi.fn().mockResolvedValue({ ok: true });
    const { n, said, applied } = setup({ ticketGifts, refresh, cosmeticSales: vi.fn().mockResolvedValue([]), cosmeticGifts: vi.fn().mockResolvedValue([]) } as never, { onTicketGift });
    await n.checkCosmeticTrades();
    await n.checkCosmeticTrades();
    expect(onTicketGift).toHaveBeenCalledWith(['park', 'kim']);
    expect(said).toEqual([]); // 말은 선물 상자가 한다
    expect(refresh).toHaveBeenCalled();
    expect(applied).toEqual([{ cosmetics: true }]);
  });

  it('이벤트: 처음 보는 이벤트는 한 번만 알리고 목록을 돌려준다', async () => {
    const ev = { id: 'snow', title_ko: '눈 오는 주간', title_en: 'Snow week', ends_at: '2030-01-01T00:00:00Z', mission_bonus: 1, companion_mult: 2 };
    const { n, said } = setup({ activeEvents: vi.fn().mockResolvedValue([ev]) } as never);
    expect(await n.checkEvents()).toEqual([ev]);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain('눈 오는 주간');
    expect(said[0]).toContain('2배');
    await n.checkEvents();
    expect(said).toHaveLength(1); // 두 번째는 조용하다
  });

  it('친구 소식: 동물은 등급만, 꾸미기는 이름을 알리고, 여러 건이면 외 N건을 붙인다', async () => {
    const friendHighlights = vi.fn().mockResolvedValue([
      { login: 'kim', kind: 'pet', item_id: '', rarity: 'hidden', at: 't2' },
      { login: 'kim', kind: 'neck', item_id: 'goldchain', rarity: 'legend', at: 't1' },
    ]);
    const { n, said } = setup({ friendHighlights } as never);
    await n.checkFriendHighlights();
    await n.checkFriendHighlights();
    expect(said[0]).toContain('히든 동물');
    expect(said[0]).toContain('외 1건');
  });
});
