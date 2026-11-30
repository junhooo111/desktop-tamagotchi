import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, createDb, errorOf, givePet, ledgerMismatches, setTickets, signUp, ticketMismatches, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
}, 60_000);
afterAll(async () => {
  expect(await ledgerMismatches(db)).toEqual([]);
  expect(await ticketMismatches(db)).toEqual([]);
  await db.close();
});

async function friends(a: string, b: string) {
  const ua = await signUp(db, a);
  const ub = await signUp(db, b);
  const fr = await as(db, ua, async () => (await db.query<{ r: { friendship_id: string } }>('select public.friend_request($1) as r', [b])).rows[0]!.r);
  await as(db, ub, () => db.query('select public.friend_respond($1, true)', [fr.friendship_id]));
  return { ua, ub, id: fr.friendship_id };
}
const since = '2000-01-01T00:00:00Z';
const received = (u: string, from = since) => as(db, u, async () => (await db.query<{ from_login: string; created_at: string }>('select * from public.ticket_gifts_received($1)', [from])).rows);

describe('받은 뽑기권 선물 목록', () => {
  it('선물을 받은 사람에게만 보낸 사람 이름이 나오고, 보낸 사람 본인에게는 나오지 않는다', async () => {
    const { ua, ub, id } = await friends('tg-a', 'tg-b');
    await setTickets(db, ua, 5);
    await as(db, ua, () => db.query('select public.friend_gift_ticket($1)', [id]));
    expect((await received(ub)).map((r) => r.from_login)).toEqual(['tg-a']);
    expect(await received(ua)).toEqual([]);
  });

  it('p_since 이후만 나오고, 친구가 아닌 사람의 선물 기록은 보이지 않는다', async () => {
    const { ua, ub, id } = await friends('tg-c', 'tg-d');
    const other = await friends('tg-e', 'tg-f');
    await setTickets(db, ua, 5);
    await setTickets(db, other.ua, 5);
    await as(db, ua, () => db.query('select public.friend_gift_ticket($1)', [id]));
    await as(db, other.ua, () => db.query('select public.friend_gift_ticket($1)', [other.id]));
    expect((await received(ub)).map((r) => r.from_login)).toEqual(['tg-c']);
    expect(await received(ub, '2100-01-01T00:00:00Z')).toEqual([]);
  });

  it('로그인하지 않으면 부를 수 없다', async () => {
    expect(await errorOf(() => as(db, null, () => db.query('select * from public.ticket_gifts_received(now())')))).toMatch(/permission denied/);
  });
});

describe('동물 경험치 맞추기', () => {
  const report = (u: string, items: unknown) => as(db, u, async () => (await db.query<{ n: number }>('select public.report_pets_progress($1::jsonb) as n', [JSON.stringify(items)])).rows[0]!.n);
  const xpOf = async (id: string) => (await db.query<{ xp: number; level: number }>('select xp, level from public.pets where id = $1', [id])).rows[0];

  it('마리별로 더 높은 경험치만 올리고(레벨도 따라 오른다), 낮은 값은 무시하며, 같은 종의 다른 마리는 건드리지 않는다', async () => {
    const u = await signUp(db, 'pp-a');
    const a = await givePet(db, u, 'cat');
    const b = await givePet(db, u, 'cat');
    expect(await report(u, { [a]: 1000 })).toBe(1);
    expect(await xpOf(a)).toMatchObject({ xp: 1000, level: 11 });
    expect(await xpOf(b)).toMatchObject({ xp: 0, level: 1 });
    await report(u, { [a]: 10 });
    expect((await xpOf(a))?.xp).toBe(1000); // 내려가지 않는다
  });

  it('이상한 값(문자·음수·너무 큰 수·배열·uuid 아닌 키)은 안전하게 처리한다', async () => {
    const u = await signUp(db, 'pp-b');
    const a = await givePet(db, u, 'cat');
    await report(u, { [a]: 'x' });
    await report(u, [1, 2]);
    await report(u, { [a]: -5 });
    await report(u, { cat: 500, 'not-a-uuid': 5 });
    expect((await xpOf(a))?.xp).toBe(0);
    await report(u, { [a]: 1e12 });
    expect((await xpOf(a))?.xp).toBe(2_000_000);
  });

  it('다른 사람의 동물은 올리지 못하고, 로그인하지 않으면 부를 수 없다', async () => {
    const a = await signUp(db, 'pp-c');
    const b = await signUp(db, 'pp-d');
    const pet = await givePet(db, a, 'cat');
    await report(b, { [pet]: 999 });
    expect((await xpOf(pet))?.xp).toBe(0);
    expect(await errorOf(() => as(db, null, () => db.query("select public.report_pets_progress('{}'::jsonb)")))).toMatch(/permission denied/);
  });

  it('옛 종 단위 함수는 아무 일도 하지 않는다(옛 앱이 불러도 마리별 경험치를 덮어쓰지 않는다)', async () => {
    const u = await signUp(db, 'pp-e');
    const a = await givePet(db, u, 'cat');
    const b = await givePet(db, u, 'cat');
    await report(u, { [a]: 500 });
    const n = await as(db, u, async () => (await db.query<{ n: number }>("select public.report_pet_progress('{\"cat\": 9000}'::jsonb) as n")).rows[0]!.n);
    expect(n).toBe(0);
    expect((await xpOf(a))?.xp).toBe(500);
    expect((await xpOf(b))?.xp).toBe(0);
  });
});
