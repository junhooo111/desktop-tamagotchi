import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, as, coinsOf, createDb, errorOf, ledgerMismatches, signUp, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
}, 60_000);
afterAll(async () => {
  expect(await ledgerMismatches(db)).toEqual([]);
  await db.close();
});

/** 게임머니를 원장과 함께 정확히 맞춘다(테스트 준비용) */
async function setCoins(user: string, coins: number): Promise<void> {
  const cur = await coinsOf(db, user);
  await admin(db, 'update public.profiles set coins = $2 where user_id = $1', [user, coins]);
  await admin(db, "insert into public.ledger (user_id, delta, reason, currency) values ($1, $2, 'welcome', 'coin')", [user, coins - cur]);
}
const buy = (user: string | null, bg: unknown) =>
  as(db, user, async () => (await db.query<{ r: { bg: string; price: number; coins: number } }>('select public.buy_card_background($1) as r', [bg])).rows[0]!.r);
const pick = (user: string | null, bg: unknown) => as(db, user, async () => void (await db.query('select public.set_card_background($1)', [bg])));
const mine = (user: string) => as(db, user, async () => (await db.query<{ r: { owned: string[]; selected: string; price: number } }>('select public.my_card_backgrounds() as r')).rows[0]!.r);

describe('프로필 카드 배경 사기', () => {
  it('500 게임머니로 사면 게임머니가 줄고 원장에 적히며 내 배경에 들어간다', async () => {
    const u = await signUp(db, 'bg1');
    await setCoins(u, 1200);
    expect(await buy(u, 'city')).toEqual({ bg: 'city', price: 500, coins: 700 });
    expect(await coinsOf(db, u)).toBe(700);
    const rows = (await db.query<{ delta: number }>("select delta from public.ledger where user_id = $1 and reason = 'background_buy'", [u])).rows;
    expect(rows).toEqual([{ delta: -500 }]);
    expect(await mine(u)).toEqual({ owned: ['city'], selected: 'night', price: 500 });
  });

  it('같은 배경을 두 번 사지 못하고, 모자라면 거절하며, 없는 배경과 비로그인은 안 된다', async () => {
    const u = await signUp(db, 'bg2');
    await setCoins(u, 700);
    await buy(u, 'forest');
    expect(await errorOf(() => buy(u, 'forest'))).toMatch(/already_owned/);
    expect(await errorOf(() => buy(u, 'christmas'))).toMatch(/insufficient_coins/);
    expect(await coinsOf(db, u)).toBe(200);
    for (const bad of ['night', 'space', '', null]) expect(await errorOf(() => buy(u, bad)), String(bad)).toMatch(/unknown_background/);
    expect(await errorOf(() => buy(null, 'city'))).toMatch(/permission denied/);
  });

  it('산 배경과 기본 배경만 고를 수 있다', async () => {
    const u = await signUp(db, 'bg3');
    await setCoins(u, 500);
    expect(await errorOf(() => pick(u, 'city'))).toMatch(/not_owned/);
    expect(await errorOf(() => pick(u, 'space'))).toMatch(/unknown_background/);
    await buy(u, 'christmas');
    await pick(u, 'christmas');
    expect((await mine(u)).selected).toBe('christmas');
    await pick(u, 'night');
    expect((await mine(u)).selected).toBe('night');
  });

  it('앱이 꾸민 모습을 다시 올려도 고른 배경이 지워지지 않는다', async () => {
    const u = await signUp(db, 'bg4');
    await setCoins(u, 500);
    await buy(u, 'forest');
    await pick(u, 'forest');
    await as(db, u, async () => void (await db.query("select public.set_card_extras('{\"variant\":\"default\",\"streak\":3}'::jsonb)")));
    const row = (await db.query<{ e: { background?: string; streak?: number } }>('select card_extras as e from public.profiles where user_id = $1', [u])).rows[0]!;
    expect(row.e.background).toBe('forest');
    expect(row.e.streak).toBe(3);
  });

  it('앱이 보낸 background 값으로는 산 적 없는 배경을 입을 수 없다', async () => {
    const u = await signUp(db, 'bg5');
    await as(db, u, async () => void (await db.query("select public.set_card_extras('{\"background\":\"city\"}'::jsonb)")));
    const row = (await db.query<{ e: { background?: string } }>('select card_extras as e from public.profiles where user_id = $1', [u])).rows[0]!;
    expect(row.e.background).toBeUndefined();
  });
});
