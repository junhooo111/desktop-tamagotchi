import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, as, createDb, errorOf, givePet, ledgerMismatches, signUp, ticketMismatches, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
  await admin(db, "insert into public.packs (id, name, kind, sort, active) values ('sea', '바다 팩', 'theme', 1, false)");
  await admin(db, "insert into public.species (id, name, rarity, gacha_weight, pack_id) values ('sea_c', '시험 일반', 'common', 10, 'sea'), ('sea_u1', '시험 고급1', 'uncommon', 10, 'sea'), ('sea_u2', '시험 고급2', 'uncommon', 10, 'sea')");
  await admin(db, "insert into public.cosmetic_items (kind, item_id, rarity, gacha, pack_id) values ('accessory', 'sea_u1', 'uncommon', true, 'sea'), ('accessory', 'sea_u2', 'uncommon', true, 'sea')");
}, 60_000);
afterAll(async () => {
  expect(await ledgerMismatches(db)).toEqual([]);
  expect(await ticketMismatches(db)).toEqual([]);
  await db.close();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;
const call = (u: string, sql: string, params: unknown[] = []): Promise<J> => as(db, u, async () => (await db.query<{ r: J }>(`select ${sql} as r`, params)).rows[0]!.r);
const setPack = (sql: string) => admin(db, `update public.packs set ${sql} where id = 'sea'`);

/** 일반 동물 3마리를 만들고 조합한다(실패 4번 쌓아 두어 반드시 성공). 결과 종을 돌려준다 */
async function fuseOnce(u: string, version: string | null): Promise<string> {
  const base = (await db.query<{ id: string }>("select id from public.species where rarity = 'common' and pack_id = 'base' order by id")).rows.map((r) => r.id);
  const ids = [await givePet(db, u, base[0]!, 0), await givePet(db, u, base[1]!, 0), await givePet(db, u, base[2]!, 0)];
  await admin(db, "insert into public.fusion_pity (user_id, kind, tier, fails) values ($1, 'pet', 'common', 4) on conflict (user_id, kind, tier) do update set fails = 4", [u]);
  const r = await call(u, 'public.pet_fuse($1::uuid[], $2)', [ids, version]);
  return r.species_id as string;
}
const resultsOf = async (u: string, version: string | null, n: number): Promise<string[]> => {
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(await fuseOnce(u, version));
  return out;
};

describe('동물 조합: 팩', () => {
  it('비활성·출시 전·앱 버전이 낮은 팩의 종은 결과로 나오지 않는다', async () => {
    const u = await signUp(db, 'fp-a');
    await setPack('active = false');
    expect((await resultsOf(u, '99.0.0', 40)).some((s) => s.startsWith('sea_'))).toBe(false);
    await setPack("active = true, open_at = now() + interval '1 day'");
    expect((await resultsOf(u, '99.0.0', 40)).some((s) => s.startsWith('sea_'))).toBe(false);
    await setPack("open_at = null, min_client_version = '5.0.0'");
    expect((await resultsOf(u, null, 40)).some((s) => s.startsWith('sea_'))).toBe(false); // 버전을 안 주는 옛 앱
    expect((await resultsOf(u, '4.9.0', 40)).some((s) => s.startsWith('sea_'))).toBe(false);
  }, 120_000);

  it('열려 있고 앱 버전이 맞으면 그 팩의 종도 결과에 섞인다', async () => {
    const u = await signUp(db, 'fp-b');
    await setPack("active = true, open_at = null, min_client_version = '5.0.0'");
    const got = await resultsOf(u, '5.0.0', 150);
    expect(got.some((s) => s.startsWith('sea_u'))).toBe(true);
  }, 240_000);

  it('재료는 어느 팩의 것이든 쓸 수 있다', async () => {
    const u = await signUp(db, 'fp-c');
    await setPack('active = false');
    const ids = [await givePet(db, u, 'sea_c', 0), await givePet(db, u, 'sea_c', 0), await givePet(db, u, 'sea_c', 0)];
    const r = await call(u, 'public.pet_fuse($1::uuid[])', [ids]);
    expect(r.species_id).not.toMatch(/^sea_/); // 닫힌 팩은 결과로 안 나온다
  });
});

describe('꾸미기 조합: 팩', () => {
  const tradableCommon = async () => (await db.query<{ kind: string; item_id: string }>("select kind, item_id from public.cosmetic_items where tradable and rarity = 'common' and pack_id = 'base' order by kind, item_id")).rows;
  async function fuse(u: string, version: string | null) {
    const mats = (await tradableCommon()).slice(0, 3);
    for (const m of mats) await admin(db, 'insert into public.cosmetics (user_id, kind, item_id) values ($1, $2, $3) on conflict do nothing', [u, m.kind, m.item_id]);
    await admin(db, "insert into public.fusion_pity (user_id, kind, tier, fails) values ($1, 'cosmetic', 'common', 4) on conflict (user_id, kind, tier) do update set fails = 4", [u]);
    return call(u, 'public.cosmetic_fuse($1::jsonb, $2)', [JSON.stringify(mats), version]);
  }
  /** 기본 팩의 다음 등급 뽑기 꾸미기를 전부 가진 상태로 만든다 → 남는 후보는 다른 팩뿐 */
  const ownAllBaseUncommon = async (u: string) =>
    admin(db, "insert into public.cosmetics (user_id, kind, item_id) select $1, kind, item_id from public.cosmetic_items where gacha and rarity = 'uncommon' and pack_id = 'base' on conflict do nothing", [u]);

  it('닫힌 팩의 꾸미기만 남았으면 결과를 줄 수 없어 재료를 쓰기 전에 거절한다', async () => {
    const u = await signUp(db, 'fp-d');
    await setPack('active = false');
    await ownAllBaseUncommon(u);
    const before = (await db.query('select 1 from public.cosmetics where user_id = $1', [u])).rows.length;
    expect(await errorOf(() => fuse(u, '99.0.0'))).toMatch(/tier_complete/);
    expect(before).toBeGreaterThan(0);
  });

  it('팩이 열리면 그 팩의 꾸미기가 결과로 나온다', async () => {
    const u = await signUp(db, 'fp-e');
    await setPack("active = true, open_at = null, min_client_version = '5.0.0'");
    await ownAllBaseUncommon(u);
    expect(await errorOf(() => fuse(u, null))).toMatch(/tier_complete/); // 버전을 안 주는 옛 앱에는 닫혀 있다
    const r = await fuse(u, '5.0.0');
    expect(r.success).toBe(true);
    expect(r.item_id).toMatch(/^sea_u/);
  });
});
