import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
const xpOf = async (id: string) => (await db.query<{ xp: number }>('select xp from public.pets where id = $1', [id])).rows[0]!.xp;

describe('기존 계정 이전: 같은 종 여러 마리는 대표 1마리만 경험치를 둔다', () => {
  // 마이그레이션 0041 의 이전 구문을 그대로 꺼내서 시험한다(빈 DB 에 마이그레이션을 깔 때는 데이터가 없어서 직접 돌려 볼 수 없다)
  const sql = readFileSync(join(process.cwd(), 'supabase', 'migrations', '0041_individual_pets.sql'), 'utf8');
  const start = sql.indexOf('with ranked as');
  const end = sql.indexOf(';', start) + 1;
  const split = sql.slice(start, end);

  it('이전 구문을 찾았다', () => {
    expect(split).toMatch(/^with ranked as[\s\S]*update public\.pets p set legacy_xp = case when p\.xp > 20 then p\.xp end, xp = least\(p\.xp, 20\)/);
  });

  it('키우는 동물이 있으면 그것이, 없으면 가장 먼저 얻은 것이 대표가 되고 나머지는 20으로 돌아간다', async () => {
    const u = await signUp(db, 'mig-a');
    const first = await givePet(db, u, 'cat', 500);
    const second = await givePet(db, u, 'cat', 500);
    const third = await givePet(db, u, 'cat', 500);
    const dog = await givePet(db, u, 'dog', 800);
    await admin(db, "update public.pets set created_at = now() - interval '3 days' where id = $1", [first]);
    await admin(db, "update public.pets set created_at = now() - interval '2 days' where id = $1", [second]);
    await admin(db, 'update public.profiles set equipped_pet_id = $1 where user_id = $2', [third, u]);
    await db.exec(split);
    expect(await xpOf(third)).toBe(500); // 키우는 동물이 대표
    expect((await db.query<{ legacy_xp: number | null }>('select legacy_xp from public.pets where id = $1', [first])).rows[0]!.legacy_xp).toBe(500); // 원래 경험치는 남겨 둔다
    expect(await xpOf(first)).toBe(20);
    expect(await xpOf(second)).toBe(20);
    expect(await xpOf(dog)).toBe(800); // 한 마리뿐인 종은 그대로

    const v = await signUp(db, 'mig-b');
    const a = await givePet(db, v, 'cat', 300);
    const b = await givePet(db, v, 'cat', 300);
    await admin(db, "update public.pets set created_at = now() - interval '2 days' where id = $1", [a]);
    await admin(db, 'update public.profiles set equipped_pet_id = null where user_id = $1', [v]);
    await db.exec(split);
    expect(await xpOf(a)).toBe(300); // 키우는 동물이 없으면 가장 먼저 얻은 것
    expect(await xpOf(b)).toBe(20);
  });

  it('이미 20 이하인 마리는 더 깎지 않는다', async () => {
    const u = await signUp(db, 'mig-c');
    await givePet(db, u, 'cat', 100);
    const low = await givePet(db, u, 'cat', 5);
    await db.exec(split);
    expect(await xpOf(low)).toBe(5);
  });
});

describe('잠금', () => {
  it('내 동물만 잠그고 풀 수 있다. 잠근 동물은 경매장에 올릴 수 없고, 풀면 올릴 수 있다', async () => {
    const u = await signUp(db, 'lock-a');
    const keep = await givePet(db, u, 'cat');
    const sell = await givePet(db, u, 'dog');
    await call(u, 'public.equip_pet($1)', [keep]);
    await call(u, 'public.pet_set_locked($1, true)', [sell]);
    expect(await fail(u, 'public.create_listing($1, 100)', [sell])).toMatch(/pet_locked/);
    await call(u, 'public.pet_set_locked($1, false)', [sell]);
    expect(await call(u, 'public.create_listing($1, 100)', [sell])).toBeTruthy();
  });

  it('남의 동물은 못 잠그고, 로그인하지 않으면 부를 수 없다', async () => {
    const a = await signUp(db, 'lock-b');
    const b = await signUp(db, 'lock-c');
    const pet = await givePet(db, a, 'cat');
    expect(await fail(b, 'public.pet_set_locked($1, true)', [pet])).toMatch(/not_your_pet/);
    expect(await fail(null, 'public.pet_set_locked($1, true)', [pet])).toMatch(/permission denied/);
  });

  it('내 동물 목록에 잠금 여부가 나온다', async () => {
    const u = await signUp(db, 'lock-d');
    const pet = await givePet(db, u, 'cat');
    await call(u, 'public.pet_set_locked($1, true)', [pet]);
    const rows = await as(db, u, async () => (await db.query<{ pet_id: string; locked: boolean }>('select pet_id, locked from public.my_pets()')).rows);
    expect(rows).toEqual([{ pet_id: pet, locked: true }]);
  });
});

describe('마리마다 닉네임', () => {
  it('내 동물에만 이름을 붙이고, 서버가 앱과 같은 규칙으로 다듬는다(꺾쇠·따옴표·& 와 제어문자 제거, 공백 정리, 12자)', async () => {
    const u = await signUp(db, 'name-a');
    const a = await givePet(db, u, 'cat');
    const b = await givePet(db, u, 'cat');
    expect(await call(u, 'public.pet_set_name($1, $2)', [a, '  <b>나비</b>   "야옹" & 친구  '])).toBe('b나비/b 야옹 친구');
    expect(await call(u, 'public.pet_set_name($1, $2)', [b, '가나다라마바사아자차카타파하'])).toBe('가나다라마바사아자차카타');
    const rows = (await db.query<{ id: string; name: string }>('select id, name from public.pets where owner_id = $1', [u])).rows;
    expect(rows.find((r) => r.id === a)!.name).toBe('b나비/b 야옹 친구');
    expect(rows.find((r) => r.id === b)!.name).toBe('가나다라마바사아자차카타'); // 같은 종이어도 마리마다 따로
    expect(await call(u, 'public.pet_set_name($1, $2)', [a, ''])).toBe(''); // 비우면 이름을 지운다
  });

  it('남의 동물에는 못 붙이고, 로그인하지 않으면 부를 수 없다', async () => {
    const a = await signUp(db, 'name-b');
    const b = await signUp(db, 'name-c');
    const pet = await givePet(db, a, 'cat');
    expect(await fail(b, 'public.pet_set_name($1, $2)', [pet, '내꺼'])).toMatch(/not_your_pet/);
    expect(await fail(null, 'public.pet_set_name($1, $2)', [pet, '내꺼'])).toMatch(/permission denied/);
  });

  it('내 동물 목록에 이름이 나온다', async () => {
    const u = await signUp(db, 'name-d');
    const pet = await givePet(db, u, 'cat');
    await call(u, 'public.pet_set_name($1, $2)', [pet, '콩이']);
    const rows = await as(db, u, async () => (await db.query<{ pet_id: string; name: string }>('select pet_id, name from public.my_pets()')).rows);
    expect(rows).toEqual([{ pet_id: pet, name: '콩이' }]);
  });
});

describe('가져오기: 새 모양(마리마다)', () => {
  it('pets 모양의 저장분은 마리마다 한 행으로 만들고, 키우던 동물을 장착한다', async () => {
    const u = await signUp(db, 'imp-v2');
    const col = {
      pets: {
        'aaa': { id: 'aaa', pet: { speciesId: 'cat', xp: 250 } },
        'bbb': { id: 'bbb', pet: { speciesId: 'cat', xp: 20 } },
        'ccc': { id: 'ccc', pet: { speciesId: 'dragon', xp: 40 } },
        'zzz': { id: 'zzz', pet: { speciesId: 'alien', xp: 40 } },
      },
      active: 'ccc',
      tickets: 5,
    };
    await admin(db, 'insert into public.account_saves (user_id, data) values ($1, $2::jsonb)', [u, JSON.stringify({ schema: 1, files: { 'collection.json': col } })]);
    const r = await call(u, 'public.import_local_collection()');
    expect(r).toMatchObject({ imported: true, pets: 3 });
    const rows = (await db.query<{ species_id: string; xp: number }>('select species_id, xp from public.pets where owner_id = $1 order by species_id, xp desc', [u])).rows;
    expect(rows).toEqual([{ species_id: 'cat', xp: 250 }, { species_id: 'cat', xp: 20 }, { species_id: 'dragon', xp: 40 }]);
    const eq = (await db.query<{ sp: string }>('select e.species_id as sp from public.profiles p join public.pets e on e.id = p.equipped_pet_id where p.user_id = $1', [u])).rows[0]!;
    expect(eq.sp).toBe('dragon');
  });
});
