import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, as, coinsOf, createDb, errorOf, givePet, ledgerMismatches, signUp, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
}, 60_000);
afterAll(async () => {
  expect(await ledgerMismatches(db)).toEqual([]);
  await db.close();
});

const seen = (user: string) =>
  as(db, user, async () => (await db.query<{ species_id: string; best_xp: number }>('select species_id, best_xp from public.my_species_seen()')).rows);
const sell = (user: string, pet: string, price: number) =>
  as(db, user, async () => (await db.query<{ id: string }>('select public.create_listing($1, $2) as id', [pet, price])).rows[0]!.id);
const buy = (user: string, listing: string) => as(db, user, () => db.query('select public.buy_listing($1)', [listing]));
async function setCoins(user: string, coins: number): Promise<void> {
  const cur = await coinsOf(db, user);
  await admin(db, 'update public.profiles set coins = $2 where user_id = $1', [user, coins]);
  await admin(db, "insert into public.ledger (user_id, delta, reason) values ($1, $2, 'welcome')", [user, coins - cur]);
}

describe('도감 기록 (species_seen · my_species_seen)', () => {
  it('가진 동물이 생기면 자동으로 기록되고, 같은 종은 가장 높은 경험치만 남는다', async () => {
    const u = await signUp(db, 'dex1');
    await givePet(db, u, 'cat', 40);
    await givePet(db, u, 'cat', 300);
    await givePet(db, u, 'duck', 5);
    expect(await seen(u)).toEqual([{ species_id: 'cat', best_xp: 300 }, { species_id: 'duck', best_xp: 5 }]);
  });

  it('경험치가 오르면 기록도 오르고, 내려가도 기록은 내려가지 않는다', async () => {
    const u = await signUp(db, 'dex2');
    const p = await givePet(db, u, 'fox', 10);
    await admin(db, 'update public.pets set xp = 900 where id = $1', [p]);
    expect(await seen(u)).toEqual([{ species_id: 'fox', best_xp: 900 }]);
    await admin(db, 'update public.pets set xp = 100 where id = $1', [p]);
    expect(await seen(u)).toEqual([{ species_id: 'fox', best_xp: 900 }]);
  });

  it('동물을 팔아도 도감에 남고, 산 사람의 도감에도 생긴다', async () => {
    const seller = await signUp(db, 'dex-seller');
    const buyer = await signUp(db, 'dex-buyer');
    const pet = await givePet(db, seller, 'owl', 200);
    await setCoins(buyer, 100);
    await buy(buyer, await sell(seller, pet, 10));
    expect((await db.query<{ owner_id: string }>('select owner_id from public.pets where id = $1', [pet])).rows[0]!.owner_id).toBe(buyer);
    expect(await seen(seller)).toEqual([{ species_id: 'owl', best_xp: 200 }]); // 팔았지만 도감에 남는다
    expect(await seen(buyer)).toEqual([{ species_id: 'owl', best_xp: 200 }]);
  });

  it('마지막 한 마리를 팔면 펫이 0마리가 되어도 도감은 그대로다', async () => {
    const seller = await signUp(db, 'dex-last');
    const buyer = await signUp(db, 'dex-last-buyer');
    const only = await givePet(db, seller, 'sheep', 50);
    await setCoins(buyer, 100);
    await buy(buyer, await sell(seller, only, 10));
    expect((await db.query('select 1 from public.pets where owner_id = $1', [seller])).rows).toHaveLength(0);
    expect(await seen(seller)).toEqual([{ species_id: 'sheep', best_xp: 50 }]);
  });

  it('프로필 카드의 도감 수와 랭킹의 도감은 팔아서 가진 동물이 없어도 줄지 않는다', async () => {
    const seller = await signUp(db, 'dex-card');
    const buyer = await signUp(db, 'dex-card-buyer');
    const only = await givePet(db, seller, 'sheep', 50);
    await givePet(db, seller, 'owl', 5);
    await setCoins(buyer, 100);
    await buy(buyer, await sell(seller, only, 10));
    const card = await as(db, null, async () => (await db.query<{ r: { species_count: number } }>("select public.public_card_data('dex-card') as r")).rows[0]!.r);
    expect(card.species_count).toBe(2); // 양(판매)과 부엉이(보유)
    const rank = await as(db, seller, async () => (await db.query<{ github_login: string; value: number }>("select github_login, value from public.leaderboard('species', 50)")).rows);
    expect(rank.find((r) => r.github_login === 'dex-card')?.value).toBe(2);
  });

  it('내 것만 읽을 수 있고, 로그인하지 않으면 읽을 수 없다', async () => {
    const a = await signUp(db, 'dex-a');
    const b = await signUp(db, 'dex-b');
    await givePet(db, a, 'dog', 1);
    expect(await seen(b)).toEqual([]);
    expect(await errorOf(() => as(db, null, () => db.query('select * from public.my_species_seen()')))).toMatch(/permission denied/);
    expect(await errorOf(() => as(db, a, () => db.query('select * from public.species_seen')))).toMatch(/permission denied/);
  });
});
