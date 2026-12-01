import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
const rarityOfPet = async (id: string): Promise<string> => (await db.query<{ r: string }>('select s.rarity as r from public.pets p join public.species s on s.id = p.species_id where p.id = $1', [id])).rows[0]!.r;
const exists = async (id: string): Promise<boolean> => (await db.query('select 1 from public.pets where id = $1', [id])).rows.length === 1;
const xpOf = async (id: string): Promise<number> => (await db.query<{ xp: number }>('select xp from public.pets where id = $1', [id])).rows[0]!.xp;
const pityOf = async (u: string, kind: string, tier: string): Promise<number> =>
  (await db.query<{ fails: number }>('select fails from public.fusion_pity where user_id = $1 and kind = $2 and tier = $3', [u, kind, tier])).rows[0]?.fails ?? 0;
const setPity = (u: string, kind: string, tier: string, fails: number) =>
  admin(db, 'insert into public.fusion_pity (user_id, kind, tier, fails) values ($1, $2, $3, $4) on conflict (user_id, kind, tier) do update set fails = $4', [u, kind, tier, fails]);

/** 같은 등급의 동물 n 마리를 주고(키우는 동물은 따로 하나 둔다) id 목록을 돌려준다 */
async function givePets(u: string, rarity: string, n: number, xp = 0): Promise<string[]> {
  const sp = await speciesOf(rarity);
  const ids: string[] = [];
  for (let i = 0; i < n; i++) ids.push(await givePet(db, u, sp[i % sp.length]!, xp));
  return ids;
}
/** 키우는 동물을 하나 만들어 장착한다(재료로 못 쓰는 동물) */
async function equipSpare(u: string): Promise<string> {
  const sp = (await speciesOf('common'))[0]!;
  const id = await givePet(db, u, sp);
  await admin(db, 'update public.profiles set equipped_pet_id = $1 where user_id = $2', [id, u]);
  return id;
}

const tradable = async (rarity: string): Promise<Array<{ kind: string; item_id: string }>> =>
  (await db.query<{ kind: string; item_id: string }>('select kind, item_id from public.cosmetic_items where tradable and rarity = $1 order by kind, item_id', [rarity])).rows;
const giveCosmetics = async (u: string, items: Array<{ kind: string; item_id: string }>) => {
  for (const it of items) await admin(db, 'insert into public.cosmetics (user_id, kind, item_id) values ($1, $2, $3) on conflict do nothing', [u, it.kind, it.item_id]);
};
const owns = async (u: string, kind: string, item: string): Promise<boolean> => (await db.query('select 1 from public.cosmetics where user_id = $1 and kind = $2 and item_id = $3', [u, kind, item])).rows.length === 1;

describe('동물 조합: 재료 규칙', () => {
  it('정확히 서로 다른 3마리여야 한다', async () => {
    const u = await signUp(db, 'fz-a');
    await equipSpare(u);
    const [a, b, c] = await givePets(u, 'common', 3);
    expect(await fail(u, 'public.pet_fuse($1::uuid[])', [[a, b]])).toMatch(/need_three/);
    expect(await fail(u, 'public.pet_fuse($1::uuid[])', [[a, a, b]])).toMatch(/need_three/);
    expect(await fail(u, 'public.pet_fuse($1::uuid[])', [[a, b, c, c]])).toMatch(/need_three/);
    expect(await fail(u, 'public.pet_fuse($1::uuid[])', [null])).toMatch(/need_three/);
    for (const id of [a, b, c]) expect(await exists(id)).toBe(true); // 거절되면 재료는 그대로다
  });

  it('내 동물만, 같은 등급만, 가장 높은 등급(히든)은 못 쓴다', async () => {
    const u = await signUp(db, 'fz-b');
    const other = await signUp(db, 'fz-b2');
    await equipSpare(u);
    const mine = await givePets(u, 'common', 2);
    const theirs = await givePets(other, 'common', 1);
    expect(await fail(u, 'public.pet_fuse($1::uuid[])', [[mine[0], mine[1], theirs[0]]])).toMatch(/not_your_pet/);
    const [unc] = await givePets(u, 'uncommon', 1);
    expect(await fail(u, 'public.pet_fuse($1::uuid[])', [[mine[0], mine[1], unc]])).toMatch(/mixed_rarity/);
    const hidden = await givePets(u, 'hidden', 3);
    expect(await fail(u, 'public.pet_fuse($1::uuid[])', [hidden])).toMatch(/max_rarity/);
    expect(await fail(null, 'public.pet_fuse($1::uuid[])', [mine])).toMatch(/permission denied/);
  });

  it('키우는 동물이 재료에 들어가도 되고(0046), 그러면 새로 얻은 동물이 키우는 동물을 이어받는다', async () => {
    const u = await signUp(db, 'fz-eq');
    const eq = await equipSpare(u);
    const [a, b] = await givePets(u, 'common', 2);
    const r = await call(u, 'public.pet_fuse($1::uuid[])', [[eq, a, b]]);
    expect(await exists(eq)).toBe(false);
    const equipped = (await db.query<{ equipped_pet_id: string | null }>('select equipped_pet_id from public.profiles where user_id = $1', [u])).rows[0]!.equipped_pet_id;
    expect(equipped).toBe(r.pet_id);
  });

  it('마지막 세 마리를 모두 조합에 써도 새로 한 마리가 남는다', async () => {
    const u = await signUp(db, 'fz-last3');
    await db.exec(`delete from public.pets where owner_id = '${u}'`);
    const ids = await givePets(u, 'common', 3);
    await admin(db, 'update public.profiles set equipped_pet_id = $2 where user_id = $1', [u, ids[0]]);
    const r = await call(u, 'public.pet_fuse($1::uuid[])', [ids]);
    expect((await db.query('select 1 from public.pets where owner_id = $1', [u])).rows).toHaveLength(1);
    expect(r.pet_id).toBeTruthy();
  });

  it('잠근 동물·경매장에 올린 동물은 재료가 될 수 없다', async () => {
    const u = await signUp(db, 'fz-c');
    const [a, b, c, d] = await givePets(u, 'common', 4);
    await call(u, 'public.pet_set_locked($1, true)', [a]);
    expect(await fail(u, 'public.pet_fuse($1::uuid[])', [[a, b, c]])).toMatch(/pet_locked/);
    await call(u, 'public.pet_set_locked($1, false)', [a]);
    await call(u, 'public.create_listing($1, 100)', [d]);
    expect(await fail(u, 'public.pet_fuse($1::uuid[])', [[b, c, d]])).toMatch(/pet_is_listed/);
    for (const id of [a, b, c, d]) expect(await exists(id)).toBe(true);
  });
});

describe('동물 조합: 확률과 확정', () => {
  it('성공하면 재료 3마리가 사라지고 다음 등급의 새 동물(경험치 20)이 생기며 실패 횟수가 0 으로 돌아간다(5번째는 확정)', async () => {
    const u = await signUp(db, 'fz-d');
    await equipSpare(u);
    const mats = await givePets(u, 'rare', 3, 500);
    await setPity(u, 'pet', 'rare', 4); // 4번 연속 실패한 뒤라 확정
    const r = await call(u, 'public.pet_fuse($1::uuid[])', [mats]);
    expect(r).toMatchObject({ success: true, tier: 'rare', next: 'special', rarity: 'special', fails: 0 });
    for (const id of mats) expect(await exists(id)).toBe(false);
    expect(await exists(r.pet_id)).toBe(true);
    expect(await rarityOfPet(r.pet_id)).toBe('special');
    expect(await xpOf(r.pet_id)).toBe(20);
    expect((await speciesOf('special'))).toContain(r.species_id);
    expect(await pityOf(u, 'pet', 'rare')).toBe(0);
  });

  it('실패하면 재료 3마리는 사라지지만 같은 등급의 무작위 동물 한 마리가 나오고, 실패 횟수가 1 늘며, 4번 연속 실패 뒤에는 반드시 성공한다', async () => {
    const u = await signUp(db, 'fz-e');
    await equipSpare(u);
    const count = async (): Promise<number> => Number((await db.query<{ n: number }>('select count(*)::int as n from public.pets where owner_id = $1', [u])).rows[0]!.n);
    // 전설 → 히든은 10% 라서 금방 실패를 만난다(최대 60번)
    let failed: J = null;
    for (let i = 0; i < 60 && !failed; i++) {
      const mats = await givePets(u, 'legend', 3);
      const before = await count();
      const r = await call(u, 'public.pet_fuse($1::uuid[])', [mats]);
      for (const id of mats) expect(await exists(id)).toBe(false);
      expect(await count()).toBe(before - 3 + 1); // 재료 3마리가 사라지고 한 마리가 생긴다
      if (r.success) {
        await setPity(u, 'pet', 'legend', 0); // 우연히 성공했으면 처음부터 다시
        await admin(db, 'delete from public.pets where id = $1', [r.pet_id]);
      } else failed = r;
    }
    expect(failed).toMatchObject({ success: false, tier: 'legend', next: 'hidden', fails: 1, rarity: 'legend' });
    expect(await exists(failed.pet_id)).toBe(true);
    expect(await rarityOfPet(failed.pet_id)).toBe('legend'); // 같은 등급
    expect(await xpOf(failed.pet_id)).toBe(20);
    expect(await pityOf(u, 'pet', 'legend')).toBe(1);
    await setPity(u, 'pet', 'legend', 4);
    const sure = await call(u, 'public.pet_fuse($1::uuid[])', [await givePets(u, 'legend', 3)]);
    expect(sure).toMatchObject({ success: true, rarity: 'hidden', fails: 0 });
  });

  it('성공 확률은 등급마다 정해진 값에 가깝다(일반 → 고급 80%)', async () => {
    const u = await signUp(db, 'fz-f');
    await equipSpare(u);
    let wins = 0;
    const N = 160;
    for (let i = 0; i < N; i++) {
      await admin(db, 'delete from public.fusion_pity where user_id = $1', [u]); // 확정이 섞이지 않게 매번 처음부터
      const r = await call(u, 'public.pet_fuse($1::uuid[])', [await givePets(u, 'common', 3)]);
      if (r.success) wins++;
      await admin(db, 'delete from public.pets where id = $1', [r.pet_id]); // 성공이든 실패든 나온 한 마리는 치워서 다음 시도를 깨끗하게 한다
    }
    expect(wins / N).toBeGreaterThan(0.66);
    expect(wins / N).toBeLessThan(0.93);
  });

  it('조합 현황은 종류·등급마다 확률과 실패 횟수를 알려 준다(꾸미기에는 전설 단계가 없다)', async () => {
    const u = await signUp(db, 'fz-g');
    await setPity(u, 'pet', 'rare', 3);
    const st = await call(u, 'public.fusion_state()');
    expect(st.filter((x: J) => x.kind === 'pet').map((x: J) => [x.tier, x.chance, x.fails])).toEqual([
      ['common', 0.8, 0],
      ['uncommon', 0.6, 0],
      ['rare', 0.4, 3],
      ['special', 0.2, 0],
      ['legend', 0.1, 0],
    ]);
    expect(st.filter((x: J) => x.kind === 'cosmetic').map((x: J) => x.tier)).toEqual(['common', 'uncommon', 'rare', 'special']);
    expect(await fail(null, 'public.fusion_state()')).toMatch(/permission denied/);
  });
});

describe('꾸미기 조합', () => {
  it('뽑기로 얻은(거래 가능한) 같은 등급 3개만 쓸 수 있다', async () => {
    const u = await signUp(db, 'fc-a');
    const commons = await tradable('common');
    const unc = await tradable('uncommon');
    await giveCosmetics(u, [...commons.slice(0, 3), unc[0]!]);
    const one = (x: { kind: string; item_id: string }) => ({ kind: x.kind, item_id: x.item_id });
    const f = (items: unknown) => fail(u, 'public.cosmetic_fuse($1::jsonb)', [JSON.stringify(items)]);
    expect(await f(commons.slice(0, 2).map(one))).toMatch(/need_three/);
    expect(await f([one(commons[0]!), one(commons[0]!), one(commons[1]!)])).toMatch(/need_three/);
    expect(await f([one(commons[0]!), one(commons[1]!), one(unc[0]!)])).toMatch(/mixed_rarity/);
    expect(await f([one(commons[0]!), one(commons[1]!), one(commons[4]!)])).toMatch(/not_owned/);
    expect(await f([{ kind: 'accessory' }, 1, 'x'])).toMatch(/bad_state/);
    const nonTradable = (await db.query<{ kind: string; item_id: string }>('select kind, item_id from public.cosmetic_items where not tradable limit 1')).rows[0]!;
    await giveCosmetics(u, [nonTradable]);
    expect(await f([one(commons[0]!), one(commons[1]!), one(nonTradable)])).toMatch(/not_tradable/);
    expect(await fail(null, 'public.cosmetic_fuse($1::jsonb)', ['[]'])).toMatch(/permission denied/);
  });

  it('경매장에 올린 꾸미기는 재료가 될 수 없고, 전설은 더 올릴 곳이 없다', async () => {
    const u = await signUp(db, 'fc-b');
    const commons = await tradable('common');
    await giveCosmetics(u, commons.slice(0, 3));
    await call(u, 'public.create_cosmetic_listing($1, $2, 100)', [commons[0]!.kind, commons[0]!.item_id]);
    const items = commons.slice(0, 3).map((x) => ({ kind: x.kind, item_id: x.item_id }));
    expect(await fail(u, 'public.cosmetic_fuse($1::jsonb)', [JSON.stringify(items)])).toMatch(/listed/);
    const legends = await tradable('legend');
    await giveCosmetics(u, legends.slice(0, 3));
    expect(await fail(u, 'public.cosmetic_fuse($1::jsonb)', [JSON.stringify(legends.slice(0, 3).map((x) => ({ kind: x.kind, item_id: x.item_id })))])).toMatch(/max_rarity/);
  });

  it('성공(5번째 확정)하면 재료가 사라지고 아직 안 가진 다음 등급 꾸미기가 생긴다', async () => {
    const u = await signUp(db, 'fc-c');
    const mats = (await tradable('uncommon')).slice(0, 3);
    await giveCosmetics(u, mats);
    await setPity(u, 'cosmetic', 'uncommon', 4);
    const r = await call(u, 'public.cosmetic_fuse($1::jsonb)', [JSON.stringify(mats.map((x) => ({ kind: x.kind, item_id: x.item_id })))]);
    expect(r).toMatchObject({ success: true, tier: 'uncommon', next: 'rare', rarity: 'rare', fails: 0 });
    for (const m of mats) expect(await owns(u, m.kind, m.item_id)).toBe(false);
    expect(await owns(u, r.kind, r.item_id)).toBe(true);
    const rarity = (await db.query<{ rarity: string }>('select rarity from public.cosmetic_items where kind = $1 and item_id = $2', [r.kind, r.item_id])).rows[0]!.rarity;
    expect(rarity).toBe('rare');
  });

  it('다음 등급을 이미 다 모았으면 재료를 쓰기 전에 거절한다(재료는 그대로)', async () => {
    const u = await signUp(db, 'fc-d');
    const all = (await db.query<{ kind: string; item_id: string }>("select kind, item_id from public.cosmetic_items where gacha and rarity = 'uncommon'")).rows;
    await giveCosmetics(u, all);
    const mats = (await tradable('common')).slice(0, 3);
    await giveCosmetics(u, mats);
    expect(await fail(u, 'public.cosmetic_fuse($1::jsonb)', [JSON.stringify(mats.map((x) => ({ kind: x.kind, item_id: x.item_id })))])).toMatch(/tier_complete/);
    for (const m of mats) expect(await owns(u, m.kind, m.item_id)).toBe(true);
    expect(await pityOf(u, 'cosmetic', 'common')).toBe(0);
  });

  it('실패하면 재료 3개는 사라지지만 같은 등급의 꾸미기 하나가 나온다(실패 횟수는 는다)', async () => {
    const u = await signUp(db, 'fc-e');
    const commons = await tradable('common');
    let failed: J = null;
    for (let i = 0; i < 40 && !failed; i++) {
      await admin(db, 'delete from public.fusion_pity where user_id = $1', [u]);
      await admin(db, 'delete from public.cosmetics where user_id = $1', [u]);
      const mats = commons.slice(0, 3);
      await giveCosmetics(u, mats);
      const r = await call(u, 'public.cosmetic_fuse($1::jsonb)', [JSON.stringify(mats.map((x) => ({ kind: x.kind, item_id: x.item_id })))]);
      const owned = (await db.query<{ kind: string; item_id: string }>('select kind, item_id from public.cosmetics where user_id = $1', [u])).rows;
      expect(owned).toHaveLength(1); // 재료 3개가 사라지고 하나가 생긴다
      expect(owned[0]).toEqual({ kind: r.kind, item_id: r.item_id });
      if (!r.success) failed = r;
    }
    expect(failed).toMatchObject({ success: false, tier: 'common', fails: 1, rarity: 'common' });
    const rarity = (await db.query<{ rarity: string }>('select rarity from public.cosmetic_items where kind = $1 and item_id = $2', [failed.kind, failed.item_id])).rows[0]!.rarity;
    expect(rarity).toBe('common'); // 같은 등급
    expect(await pityOf(u, 'cosmetic', 'common')).toBe(1);
  });
});

describe('경험치 먹이기', () => {
  it('먹이는 동물의 경험치 60% + 등급 기본값을 대상이 받고, 먹인 동물은 사라진다', async () => {
    const u = await signUp(db, 'fd-a');
    await equipSpare(u);
    const target = (await givePets(u, 'rare', 1, 100))[0]!;
    const [c1, c2] = await givePets(u, 'common', 2, 200); // 각각 floor(200*0.6)+10 = 130
    const [s1] = await givePets(u, 'special', 1, 1000); // floor(600)+80 = 680
    const r = await call(u, 'public.pet_feed($1, $2::uuid[])', [target, [c1, c2, s1]]);
    expect(r).toEqual({ target_xp: 100 + 130 + 130 + 680, gained: 940, eaten: 3 });
    expect(await xpOf(target)).toBe(1040);
    for (const id of [c1, c2, s1]) expect(await exists(id)).toBe(false);
    expect(await exists(target)).toBe(true);
  });

  it('경험치가 없는 새 동물도 등급 기본값은 준다(일반 10 · 고급 20 · 희귀 40 · 특별 80 · 전설 160 · 히든 320)', async () => {
    const u = await signUp(db, 'fd-b');
    await equipSpare(u);
    const target = (await givePets(u, 'common', 1))[0]!;
    let expected = 0;
    for (const [rarity, base] of [['common', 10], ['uncommon', 20], ['rare', 40], ['special', 80], ['legend', 160], ['hidden', 320]] as const) {
      const [food] = await givePets(u, rarity, 1, 0);
      const r = await call(u, 'public.pet_feed($1, $2::uuid[])', [target, [food]]);
      expected += base;
      expect(r.gained).toBe(base);
      expect(await xpOf(target)).toBe(expected);
    }
  });

  it('키우는 동물도 먹이로 쓸 수 있고(0046), 그러면 키우는 동물 지정이 비워진다', async () => {
    const u = await signUp(db, 'fd-eq');
    const eq = await equipSpare(u);
    const [target] = await givePets(u, 'common', 1);
    await call(u, 'public.pet_feed($1, $2::uuid[])', [target, [eq]]);
    expect(await exists(eq)).toBe(false);
    expect((await db.query<{ equipped_pet_id: string | null }>('select equipped_pet_id from public.profiles where user_id = $1', [u])).rows[0]!.equipped_pet_id).toBeNull();
  });

  it('잠근 동물·경매장에 올린 동물은 먹이로 못 쓰고, 대상 자신도 안 된다', async () => {
    const u = await signUp(db, 'fd-c');
    const [target, a, b, c] = await givePets(u, 'common', 4);
    await call(u, 'public.pet_set_locked($1, true)', [a]);
    expect(await fail(u, 'public.pet_feed($1, $2::uuid[])', [target, [a]])).toMatch(/pet_locked/);
    await call(u, 'public.create_listing($1, 100)', [b]);
    expect(await fail(u, 'public.pet_feed($1, $2::uuid[])', [target, [b]])).toMatch(/pet_is_listed/);
    expect(await fail(u, 'public.pet_feed($1, $2::uuid[])', [target, [target]])).toMatch(/bad_food/);
    expect(await fail(u, 'public.pet_feed($1, $2::uuid[])', [target, []])).toMatch(/bad_food/);
    expect(await fail(u, 'public.pet_feed($1, $2::uuid[])', [target, [c, c]])).toMatch(/bad_food/);
    for (const id of [a, b, c, target]) expect(await exists(id)).toBe(true);
  });

  it('내 동물끼리만 되고, 한 번에 20마리까지, 로그인하지 않으면 부를 수 없다', async () => {
    const u = await signUp(db, 'fd-d');
    const other = await signUp(db, 'fd-e');
    await equipSpare(u);
    const [target] = await givePets(u, 'common', 1);
    const [theirs] = await givePets(other, 'common', 1);
    expect(await fail(u, 'public.pet_feed($1, $2::uuid[])', [target, [theirs]])).toMatch(/not_your_pet/);
    expect(await fail(u, 'public.pet_feed($1, $2::uuid[])', [theirs, [target]])).toMatch(/not_your_pet/);
    const many = await givePets(u, 'common', 21);
    expect(await fail(u, 'public.pet_feed($1, $2::uuid[])', [target, many])).toMatch(/bad_food/);
    expect((await call(u, 'public.pet_feed($1, $2::uuid[])', [target, many.slice(0, 20)])).eaten).toBe(20);
    expect(await fail(null, 'public.pet_feed($1, $2::uuid[])', [target, [many[20]]])).toMatch(/permission denied/);
  });

  it('경험치는 200만에서 멈추고, 맡긴 동안에는 키우는 동물을 키울 수 없다', async () => {
    const u = await signUp(db, 'fd-f');
    await equipSpare(u);
    const target = (await givePets(u, 'common', 1, 1_999_990))[0]!;
    const [food] = await givePets(u, 'legend', 1, 100);
    const r = await call(u, 'public.pet_feed($1, $2::uuid[])', [target, [food]]);
    expect(r.target_xp).toBe(2_000_000);
    expect(r.gained).toBe(10);

    // 맡긴 동안: 키우는 동물이 대상이면 거절
    const owner = await signUp(db, 'fd-g');
    const sitter = await signUp(db, 'fd-h');
    const fr = await call(owner, 'public.friend_request($1)', ['fd-h']);
    await call(sitter, 'public.friend_respond($1, true)', [fr.friendship_id]);
    const eq = await equipSpare(owner);
    const [spare] = await givePets(owner, 'common', 1);
    const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fr.friendship_id, 'owner', JSON.stringify({ hunger: 50, happiness: 50, clean: 50, xp: 100, species_id: 'cat' })]);
    await call(sitter, 'public.sitting_respond($1, true)', [req.id]);
    expect(await fail(owner, 'public.pet_feed($1, $2::uuid[])', [eq, [spare]])).toMatch(/pet_away/);
    expect(await exists(spare)).toBe(true);
  });
});
