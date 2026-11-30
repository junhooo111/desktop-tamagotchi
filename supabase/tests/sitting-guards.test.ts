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
const setMin = (v: string) => admin(db, "update public.app_config set value = $1 where key = 'min_client_version'", [v]);
const st = { hunger: 50, happiness: 50, clean: 50, xp: 100, species_id: 'cat' };
let n = 0;

async function friends() {
  const k = ++n;
  const ua = await signUp(db, `go${k}`);
  const ub = await signUp(db, `gs${k}`);
  const fr = await call(ua, 'public.friend_request($1)', [`gs${k}`]);
  await call(ub, 'public.friend_respond($1, true)', [fr.friendship_id]);
  return { owner: ua, sitter: ub, fid: fr.friendship_id as string };
}

describe('맡아주기 요청·수락의 앱 버전 검사', () => {
  it('기본(0.0.0)은 검사하지 않고, 최소 버전을 올리면 낮은 버전·버전 없음은 요청도 수락도 거절된다', async () => {
    const { owner, sitter, fid } = await friends();
    await setMin('0.20.11');
    try {
      for (const v of [null, '', '0.20.10', '0.19.9']) {
        expect(await fail(owner, 'public.sitting_request($1, $2, $3::jsonb, $4::text)', [fid, 'owner', JSON.stringify(st), v]), String(v)).toMatch(/client_outdated/);
      }
      const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb, $4::text)', [fid, 'owner', JSON.stringify(st), '0.20.11']);
      expect(req.status).toBe('requested');
      expect(await fail(sitter, 'public.sitting_respond($1, true, null, $2::text)', [req.id, '0.20.10'])).toMatch(/client_outdated/);
      expect(await fail(sitter, 'public.sitting_respond($1, true)', [req.id])).toMatch(/client_outdated/); // 버전을 안 보내는 옛 앱
      const run = await call(sitter, 'public.sitting_respond($1, true, null, $2::text)', [req.id, '0.20.11']);
      expect(run.status).toBe('active');
    } finally {
      await setMin('0.0.0');
    }
  });

  it('최소 버전이 0.0.0 이면 버전을 안 보내도 된다(예전 호출 모양 그대로)', async () => {
    const { owner, sitter, fid } = await friends();
    const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st)]);
    const run = await call(sitter, 'public.sitting_respond($1, true)', [req.id]);
    expect(run.status).toBe('active');
  });
});

describe('맡기는 중인 주인의 펫을 서버가 지킨다', () => {
  async function awayOwner() {
    const { owner, sitter, fid } = await friends();
    const a = await givePet(db, owner, 'cat', 100);
    const b = await givePet(db, owner, 'dog');
    await call(owner, 'public.equip_pet($1)', [a]);
    const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st)]);
    return { owner, sitter, a, b, id: req.id as string };
  }

  it('요청 단계에서는 막지 않는다(아직 떠나지 않았다)', async () => {
    const { owner, b } = await awayOwner();
    await call(owner, 'public.equip_pet($1)', [b]);
  });

  it('맡기는 중에는 키우는 펫을 팔거나 바꾸거나 진화시킬 수 없다', async () => {
    const { owner, sitter, a, b, id } = await awayOwner();
    await call(sitter, 'public.sitting_respond($1, true)', [id]);
    expect(await fail(owner, 'public.create_listing($1, 100)', [a])).toMatch(/pet_away/);
    expect(await fail(owner, 'public.equip_pet($1)', [b])).toMatch(/pet_away/);
    expect(await fail(owner, 'public.evolve_pet($1)', [a])).toMatch(/pet_away/);
  });

  it('키우지 않는 다른 펫은 맡기는 중에도 판매 등록할 수 있다', async () => {
    const { owner, sitter, b, id } = await awayOwner();
    await call(sitter, 'public.sitting_respond($1, true)', [id]);
    const listing = await call(owner, 'public.create_listing($1, 100)', [b]);
    expect(listing).toBeTruthy();
  });

  it('데려오면(끝나면) 다시 팔고 바꿀 수 있다', async () => {
    const { owner, sitter, a, b, id } = await awayOwner();
    await call(sitter, 'public.sitting_respond($1, true)', [id]);
    await call(owner, 'public.sitting_end($1)', [id]);
    await call(owner, 'public.equip_pet($1)', [b]);
    await call(owner, 'public.equip_pet($1)', [a]);
    expect(await call(owner, 'public.create_listing($1, 100)', [a])).toBeTruthy();
  });

  it('남의 맡김은 내 펫 동작에 영향이 없다', async () => {
    const { sitter, id } = await awayOwner();
    const other = await signUp(db, `free${++n}`);
    const p = await givePet(db, other, 'cat');
    await givePet(db, other, 'dog');
    await call(sitter, 'public.sitting_respond($1, true)', [id]);
    await call(other, 'public.equip_pet($1)', [p]);
    expect(await call(other, 'public.create_listing($1, 100)', [p])).toBeTruthy();
  });
});
