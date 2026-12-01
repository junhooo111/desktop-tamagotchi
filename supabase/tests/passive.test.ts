import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { passiveOf } from '../../src/shared/passive.js';
import { xpForLevel } from '../../src/shared/pet.js';
import { admin, as, createDb, errorOf, givePet, ledgerMismatches, signUp, ticketMismatches, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
}, 60_000);
afterAll(async () => {
  expect(await ledgerMismatches(db)).toEqual([]);
  expect(await ticketMismatches(db)).toEqual([]);
  await db.close();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;
const call = (u: string | null, sql: string, params: unknown[] = []): Promise<J> => as(db, u, async () => (await db.query<{ r: J }>(`select ${sql} as r`, params)).rows[0]!.r);
const fail = (u: string | null, sql: string, params: unknown[] = []) => errorOf(() => call(u, sql, params));

const speciesOf = async (rarity: string): Promise<string[]> => (await db.query<{ id: string }>('select id from public.species where rarity = $1 order by id', [rarity])).rows.map((r) => r.id);
/** 키우는 펫을 그 레벨로 만들어 장착한다 */
async function raisingAt(u: string, level: number): Promise<string> {
  const id = await givePet(db, u, (await speciesOf('common'))[0]!, xpForLevel(level));
  await admin(db, 'update public.profiles set equipped_pet_id = $1 where user_id = $2', [id, u]);
  return id;
}
const xpOf = async (id: string): Promise<number> => (await db.query<{ xp: number }>('select xp from public.pets where id = $1', [id])).rows[0]!.xp;

describe('패시브 표: 서버와 앱(passive.ts)이 같다', () => {
  it.each([1, 5, 9, 10, 11, 19, 20, 29, 30, 39, 40, 49, 50, 51, 132])('레벨 %i', async (level) => {
    const r = (await db.query<{ feed_pct: number; fuse: string; gift_pct: number }>('select * from public._passive_of($1)', [level])).rows[0]!;
    const app = passiveOf(level);
    expect(r.feed_pct + 60).toBe(app.feedPct);
    expect(Math.round(Number(r.fuse) * 100)).toBe(app.fusePoints);
    expect(r.gift_pct).toBe(app.giftPoints);
  });
});

describe('passive_state', () => {
  it('키우는 펫의 레벨과 지금 받는 효과를 알려 준다. 키우는 펫이 없으면 효과가 없다', async () => {
    const u = await signUp(db, 'ps-a');
    expect(await call(u, 'public.passive_state()')).toEqual({ level: 0, feed_pct: 60, fuse_bonus: 0, gift_bonus_pct: 0 });
    await raisingAt(u, 30);
    expect(await call(u, 'public.passive_state()')).toMatchObject({ level: 30, feed_pct: 62, gift_bonus_pct: 3 });
    expect(Number((await call(u, 'public.passive_state()')).fuse_bonus)).toBeCloseTo(0.02);
    expect(await fail(null, 'public.passive_state()')).toMatch(/permission denied/);
  });
});

describe('먹이기 효율', () => {
  it('키우는 펫의 레벨에 따라 먹이는 동물 경험치의 60% / 62% / 64% 를 받는다', async () => {
    for (const [level, pct] of [[1, 60], [10, 62], [40, 64]] as const) {
      const u = await signUp(db, `ps-f${level}`);
      await raisingAt(u, level);
      const target = await givePet(db, u, (await speciesOf('common'))[1]!, 100);
      const food = await givePet(db, u, (await speciesOf('common'))[2]!, 1000);
      const r = await call(u, 'public.pet_feed($1, $2::uuid[])', [target, [food]]);
      expect(r.gained).toBe(Math.floor((1000 * pct) / 100) + 10);
      expect(await xpOf(target)).toBe(100 + r.gained);
    }
  });
});

describe('조합 성공 확률', () => {
  const chanceOfPet = async (u: string, tier: string) =>
    Number(((await call(u, 'public.fusion_state()')) as J[]).find((x) => x.kind === 'pet' && x.tier === tier).chance);

  it('조합 현황과 조합 결과의 확률에 패시브가 더해진다(Lv.20 +2%p, Lv.40 +4%p)', async () => {
    const u = await signUp(db, 'ps-c1');
    expect(await chanceOfPet(u, 'rare')).toBeCloseTo(0.4);
    await raisingAt(u, 20);
    expect(await chanceOfPet(u, 'rare')).toBeCloseTo(0.42);
    const v = await signUp(db, 'ps-c2');
    await raisingAt(v, 40);
    expect(await chanceOfPet(v, 'common')).toBeCloseTo(0.84);
    expect(await chanceOfPet(v, 'legend')).toBeCloseTo(0.14);
    // 결과에도 실제 쓴 확률이 나온다
    const sp = await speciesOf('rare');
    const mats: string[] = [];
    for (let i = 0; i < 3; i++) mats.push(await givePet(db, v, sp[i % sp.length]!, 0));
    const r = await call(v, 'public.pet_fuse($1::uuid[])', [mats]);
    expect(Number(r.chance)).toBeCloseTo(0.44);
  });

  it('확률은 1 을 넘지 않는다', async () => {
    const u = await signUp(db, 'ps-c3');
    await raisingAt(u, 60);
    const all = ((await call(u, 'public.fusion_state()')) as J[]).map((x) => Number(x.chance));
    expect(Math.max(...all)).toBeLessThanOrEqual(1);
  });
});
