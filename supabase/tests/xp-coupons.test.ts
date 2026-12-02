import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, as, couponMismatches, createDb, errorOf, givePet, ledgerMismatches, signUp, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
}, 60_000);
afterAll(async () => {
  expect(await couponMismatches(db)).toEqual([]);
  expect(await ledgerMismatches(db)).toEqual([]);
  await db.close();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;
const call = (u: string | null, sql: string, params: unknown[] = []): Promise<J> => as(db, u, async () => (await db.query<{ r: J }>(`select ${sql} as r`, params)).rows[0]!.r);
const fail = (u: string | null, sql: string, params: unknown[] = []) => errorOf(() => call(u, sql, params));
const use = (u: string, pet: string, n: number) => call(u, 'public.use_xp_coupon($1, $2)', [pet, n]);

const speciesId = async (): Promise<string> => (await db.query<{ id: string }>("select id from public.species where rarity = 'common' order by id limit 1")).rows[0]!.id;
const xpOf = async (id: string): Promise<number> => (await db.query<{ xp: number }>('select xp from public.pets where id = $1', [id])).rows[0]!.xp;
const couponsOf = async (u: string): Promise<number> => (await db.query<{ n: number }>('select xp_coupons as n from public.profiles where user_id = $1', [u])).rows[0]!.n;
/** 원장에 적으면서 쿠폰을 준다(기여 보상과 같은 모양) */
const giveCoupons = async (u: string, n: number) => {
  await admin(db, 'update public.profiles set xp_coupons = xp_coupons + $2 where user_id = $1', [u, n]);
  await admin(db, "insert into public.ledger (user_id, delta, reason, currency) values ($1, $2, 'github_coupon', 'coupon')", [u, n]);
};

describe('경험치 쿠폰 쓰기 (use_xp_coupon)', () => {
  it('한 장에 경험치 100, 쓴 만큼 쿠폰이 줄고 원장에 적힌다', async () => {
    const u = await signUp(db, 'cp-a');
    const pet = await givePet(db, u, await speciesId(), 30);
    await giveCoupons(u, 5);
    expect(await use(u, pet, 3)).toEqual({ target_xp: 330, gained: 300, used: 3, xp_coupons: 2 });
    expect(await xpOf(pet)).toBe(330);
    expect(await couponsOf(u)).toBe(2);
  });

  it('쿠폰이 모자라거나 장수가 틀리면 아무것도 바꾸지 않는다', async () => {
    const u = await signUp(db, 'cp-b');
    const pet = await givePet(db, u, await speciesId(), 0);
    await giveCoupons(u, 2);
    expect(await fail(u, 'public.use_xp_coupon($1, $2)', [pet, 3])).toMatch(/insufficient_coupons/);
    for (const n of [0, -1, 101]) expect(await fail(u, 'public.use_xp_coupon($1, $2)', [pet, n])).toMatch(/invalid_count/);
    expect(await fail(u, 'public.use_xp_coupon($1, $2)', [pet, null])).toMatch(/invalid_count/);
    expect(await xpOf(pet)).toBe(0);
    expect(await couponsOf(u)).toBe(2);
  });

  it('내 동물에게만 쓸 수 있고, 로그인 없이는 쓸 수 없다', async () => {
    const u = await signUp(db, 'cp-c');
    const other = await signUp(db, 'cp-c2');
    const theirs = await givePet(db, other, await speciesId(), 0);
    await giveCoupons(u, 1);
    expect(await fail(u, 'public.use_xp_coupon($1, $2)', [theirs, 1])).toMatch(/not_your_pet/);
    expect(await fail(u, 'public.use_xp_coupon($1, $2)', ['00000000-0000-0000-0000-000000000000', 1])).toMatch(/not_your_pet/);
    expect(await fail(null, 'public.use_xp_coupon($1, $2)', [theirs, 1])).toBeTruthy();
    expect(await couponsOf(u)).toBe(1);
    expect(await xpOf(theirs)).toBe(0);
  });

  it('경험치 상한을 넘기지 않고, 필요한 장수만 쓴다', async () => {
    const u = await signUp(db, 'cp-d');
    const pet = await givePet(db, u, await speciesId(), 1_999_950);
    await giveCoupons(u, 4);
    expect(await use(u, pet, 4)).toEqual({ target_xp: 2_000_000, gained: 50, used: 1, xp_coupons: 3 });
    expect(await fail(u, 'public.use_xp_coupon($1, $2)', [pet, 1])).toMatch(/xp_full/);
    expect(await couponsOf(u)).toBe(3);
  });

  it('남의 쿠폰을 쓰거나 잔액을 직접 고칠 수 없다', async () => {
    const u = await signUp(db, 'cp-e');
    const pet = await givePet(db, u, await speciesId(), 0);
    expect(await errorOf(() => as(db, u, () => db.query('update public.profiles set xp_coupons = 99 where user_id = $1', [u])))).toBeTruthy();
    expect(await fail(u, 'public.use_xp_coupon($1, $2)', [pet, 1])).toMatch(/insufficient_coupons/);
  });
});
