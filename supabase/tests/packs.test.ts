import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, as, createDb, errorOf, ledgerMismatches, setTickets, signUp, ticketMismatches, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
  // 시험용 팩: 열려 있고, 동물 3종(일반·전설·히든 없음)과 꾸미기 2종(일반·전설)이 있다
  await admin(db, "update public.packs set active = false where id = 'ocean'"); // 실제 바다 팩은 이 시험의 팩 목록에서 뺀다
  await admin(db, "insert into public.packs (id, name, kind, sort) values ('sea', '바다 팩', 'theme', 1)");
  await admin(db, "insert into public.species (id, name, rarity, gacha_weight, pack_id) values ('sea_a', '시험 일반', 'common', 10, 'sea'), ('sea_b', '시험 전설', 'legend', 1, 'sea')");
  await admin(db, "insert into public.cosmetic_items (kind, item_id, rarity, gacha, pack_id) values ('accessory', 'sea_hat', 'common', true, 'sea'), ('accessory', 'sea_crown', 'legend', true, 'sea')");
}, 60_000);
afterAll(async () => {
  expect(await ledgerMismatches(db)).toEqual([]);
  expect(await ticketMismatches(db)).toEqual([]);
  await db.close();
});

type Pulled = { species_id: string; rarity: string; tickets: number; pack: string };
const pull = (user: string, pack?: string, version: string | null = null) =>
  as(db, user, async () => (await db.query<{ r: Pulled }>(pack === undefined ? 'select public.gacha_pull($1) as r' : 'select public.gacha_pull($1, $2) as r', pack === undefined ? [version] : [version, pack])).rows[0]!.r);
const cosPull = (user: string, pack?: string, version: string | null = null) =>
  as(db, user, async () => (await db.query<{ r: { item_id: string; rarity: string; pack: string } }>(pack === undefined ? 'select public.gacha_cosmetic($1) as r' : 'select public.gacha_cosmetic($1, $2) as r', pack === undefined ? [version] : [version, pack])).rows[0]!.r);
const profilePity = async (u: string): Promise<{ pity: number; cosmetic_pity: number }> => (await db.query<{ pity: number; cosmetic_pity: number }>('select pity, cosmetic_pity from public.profiles where user_id = $1', [u])).rows[0]!;
const packPity = async (u: string, pack: string, kind: string): Promise<number | null> => (await db.query<{ n: number }>('select n from public.pack_pity where user_id = $1 and pack_id = $2 and kind = $3', [u, pack, kind])).rows[0]?.n ?? null;

describe('테마 팩 기반', () => {
  it('기존 동물·꾸미기는 모두 기본 팩이다', async () => {
    const r = await db.query<{ n: number }>("select count(*)::int as n from public.species where pack_id not in ('base', 'ocean') and id not like 'sea_%'");
    expect(r.rows[0]!.n).toBe(0);
    const c = await db.query<{ n: number }>("select count(*)::int as n from public.cosmetic_items where pack_id <> 'base' and item_id not like 'sea_%'");
    expect(c.rows[0]!.n).toBe(0);
  });

  it('인자를 안 주는 옛 호출은 기본 팩으로 뽑고, 기본 팩 천장은 profiles.pity 에 센다', async () => {
    const u = await signUp(db, 'oldapp');
    await setTickets(db, u, 30);
    const r = await pull(u);
    expect(r.pack).toBe('base');
    expect(r.species_id).not.toMatch(/^sea_/);
    expect((await profilePity(u)).pity).toBe(r.rarity === 'legend' || r.rarity === 'hidden' ? 0 : 1);
    expect(await packPity(u, 'base', 'pet')).toBeNull();
  });

  it('다른 팩을 고르면 그 팩의 동물만 나오고, 천장은 pack_pity 에 따로 센다(기본 팩 천장은 그대로)', async () => {
    const u = await signUp(db, 'seaer');
    await setTickets(db, u, 30);
    await admin(db, 'update public.profiles set pity = 7 where user_id = $1', [u]);
    for (let i = 0; i < 6; i++) {
      const r = await pull(u, 'sea');
      expect(['sea_a', 'sea_b']).toContain(r.species_id);
      expect(r.pack).toBe('sea');
    }
    expect((await profilePity(u)).pity).toBe(7);
    expect(await packPity(u, 'sea', 'pet')).not.toBeNull();
  });

  it('팩 천장에 닿으면 그 팩의 전설이 확정이고, 전설이 나오면 0 으로 돌아간다', async () => {
    const u = await signUp(db, 'seapity');
    await setTickets(db, u, 9);
    await admin(db, "insert into public.pack_pity (user_id, pack_id, kind, n) values ($1, 'sea', 'pet', 50)", [u]);
    const r = await pull(u, 'sea');
    expect(r.species_id).toBe('sea_b');
    expect(await packPity(u, 'sea', 'pet')).toBe(0);
  });

  it('없는 팩·꺼 둔 팩·출시 전 팩은 쓸 수 없다', async () => {
    const u = await signUp(db, 'nopack');
    await setTickets(db, u, 30);
    expect(await errorOf(() => pull(u, 'nope'))).toMatch(/pack_unavailable/);
    await admin(db, "insert into public.packs (id, name, kind, active) values ('off', '꺼짐', 'theme', false), ('soon', '곧', 'theme', true)");
    await admin(db, "update public.packs set open_at = now() + interval '1 day' where id = 'soon'");
    expect(await errorOf(() => pull(u, 'off'))).toMatch(/pack_unavailable/);
    expect(await errorOf(() => pull(u, 'soon'))).toMatch(/pack_unavailable/);
  });

  it('팩에 최소 앱 버전이 있으면 낮은 앱(또는 버전을 안 보낸 앱)은 막힌다', async () => {
    const u = await signUp(db, 'oldver');
    await setTickets(db, u, 30);
    await admin(db, "insert into public.packs (id, name, kind, min_client_version) values ('new', '새 팩', 'theme', '0.40.0')");
    await admin(db, "insert into public.species (id, name, rarity, gacha_weight, pack_id) values ('new_a', '새 일반', 'common', 1, 'new')");
    expect(await errorOf(() => pull(u, 'new', '0.39.0'))).toMatch(/client_outdated/);
    expect(await errorOf(() => pull(u, 'new', null))).toMatch(/client_outdated/);
    expect((await pull(u, 'new', '0.40.0')).species_id).toBe('new_a');
  });

  it('꾸미기 뽑기도 팩을 따르고, 팩별 천장을 따로 센다', async () => {
    const u = await signUp(db, 'cosseer');
    await setTickets(db, u, 10);
    const a = await cosPull(u, 'sea');
    expect(['sea_hat', 'sea_crown']).toContain(a.item_id);
    expect(a.pack).toBe('sea');
    expect((await profilePity(u)).cosmetic_pity).toBe(0);
    expect(await packPity(u, 'sea', 'cosmetic')).not.toBeNull();
    const b = await cosPull(u, 'sea'); // 남은 하나
    expect(new Set([a.item_id, b.item_id]).size).toBe(2);
    expect(await errorOf(() => cosPull(u, 'sea'))).toMatch(/all_collected/); // 이 팩은 다 모았다
    expect((await cosPull(u)).pack).toBe('base'); // 기본 팩은 아직 남아 있다
  });

  it('pack_state 는 이 앱이 쓸 수 있는 팩과 팩별 천장 횟수를 알려 준다', async () => {
    const u = await signUp(db, 'state');
    await admin(db, 'update public.profiles set pity = 5, cosmetic_pity = 2 where user_id = $1', [u]);
    await admin(db, "insert into public.pack_pity (user_id, pack_id, kind, n) values ($1, 'sea', 'pet', 11)", [u]);
    const ids = async (v: string | null): Promise<Array<{ id: string; pity: number; cosmetic_pity: number }>> =>
      as(db, u, async () => (await db.query<{ r: Array<{ id: string; pity: number; cosmetic_pity: number }> }>('select public.pack_state($1) as r', [v])).rows[0]!.r);
    const list = await ids('0.39.0');
    expect(list.map((p) => p.id)).toEqual(['base', 'sea']); // 꺼진 팩·출시 전 팩·버전이 높은 팩은 빠진다
    expect(list[0]).toMatchObject({ pity: 5, cosmetic_pity: 2 });
    expect(list[1]).toMatchObject({ pity: 11, cosmetic_pity: 0 });
    expect((await ids('0.40.0')).map((p) => p.id)).toEqual(['base', 'new', 'sea']);
  });

  it('로그인하지 않으면 팩 함수를 부를 수 없고, 팩 표는 직접 읽거나 고칠 수 없다', async () => {
    expect(await errorOf(() => as(db, null, () => db.query('select public.pack_state()')))).toBeTruthy();
    const u = await signUp(db, 'peek');
    expect(await errorOf(() => as(db, u, () => db.query('select * from public.packs')))).toBeTruthy();
    expect(await errorOf(() => as(db, u, () => db.query('select * from public.pack_pity')))).toBeTruthy();
    expect(await errorOf(() => as(db, u, () => db.query("update public.packs set active = false")))).toBeTruthy();
  });
});
