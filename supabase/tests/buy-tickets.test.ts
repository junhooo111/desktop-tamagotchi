import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, as, coinsOf, createDb, errorOf, ledgerMismatches, signUp, ticketMismatches, ticketsOf, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
}, 60_000);
afterAll(async () => {
  expect(await ledgerMismatches(db)).toEqual([]);
  expect(await ticketMismatches(db)).toEqual([]);
  await db.close();
});

/** 게임머니를 원장과 함께 정확히 맞춘다(테스트 준비용) */
async function setCoins(user: string, coins: number): Promise<void> {
  const cur = await coinsOf(db, user);
  await admin(db, 'update public.profiles set coins = $2 where user_id = $1', [user, coins]);
  await admin(db, "insert into public.ledger (user_id, delta, reason, currency) values ($1, $2, 'welcome', 'coin')", [user, coins - cur]);
}
const buy = (user: string | null, n: unknown) =>
  as(db, user, async () => (await db.query<{ r: { count: number; cost: number; price: number; coins: number; tickets: number } }>('select public.buy_tickets($1) as r', [n])).rows[0]!.r);

describe('뽑기권 사기 (buy_tickets)', () => {
  it('뽑기권 1장은 100 게임머니이고, 게임머니가 줄고 뽑기권이 늘며 원장에 둘 다 적힌다', async () => {
    const u = await signUp(db, 'tk1');
    await setCoins(u, 1000);
    const t0 = await ticketsOf(db, u);
    expect(await buy(u, 3)).toEqual({ count: 3, cost: 300, price: 100, coins: 700, tickets: t0 + 3 });
    expect(await coinsOf(db, u)).toBe(700);
    expect(await ticketsOf(db, u)).toBe(t0 + 3);
    const rows = (await db.query<{ delta: number; currency: string }>("select delta, currency from public.ledger where user_id = $1 and reason = 'ticket_buy' order by currency", [u])).rows;
    expect(rows).toEqual([{ delta: -300, currency: 'coin' }, { delta: 3, currency: 'ticket' }]);
  });

  it('하루에 몇 번을 사도 제한이 없다', async () => {
    const u = await signUp(db, 'tk2');
    await setCoins(u, 5000);
    const t0 = await ticketsOf(db, u);
    for (let i = 0; i < 10; i++) await buy(u, 5);
    expect(await coinsOf(db, u)).toBe(0);
    expect(await ticketsOf(db, u)).toBe(t0 + 50);
  });

  it('게임머니가 모자라면 거절하고 아무것도 바뀌지 않는다', async () => {
    const u = await signUp(db, 'tk3');
    await setCoins(u, 250);
    const t0 = await ticketsOf(db, u);
    expect(await errorOf(() => buy(u, 3))).toMatch(/insufficient_coins/);
    expect(await coinsOf(db, u)).toBe(250);
    expect(await ticketsOf(db, u)).toBe(t0);
    expect(await buy(u, 2)).toMatchObject({ coins: 50 }); // 살 수 있는 만큼은 된다
  });

  it('수는 1~1,000 이고, 로그인하지 않으면 못 산다', async () => {
    const u = await signUp(db, 'tk4');
    await setCoins(u, 1_000_000);
    for (const bad of [0, -1, 1001, null]) expect(await errorOf(() => buy(u, bad)), String(bad)).toMatch(/invalid_count/);
    expect(await buy(u, 1000)).toMatchObject({ cost: 100_000 });
    expect(await errorOf(() => buy(null, 1))).toMatch(/permission denied/);
  });
});
