import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, as, createDb, errorOf, signUp, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
}, 60_000);
afterAll(async () => {
  await db.close();
});

const report = (who: string | null, version: string, platform: string, items: unknown) =>
  as(db, who, async () => (await db.query<{ n: number }>('select public.report_errors($1, $2, $3::jsonb) as n', [version, platform, JSON.stringify(items)])).rows[0]!.n);
const rows = async () => (await db.query<{ version: string; platform: string; kind: string; count: number }>('select version, platform, kind, count from public.error_counts order by kind')).rows;

describe('익명 오류 수집', () => {
  it('로그인하지 않아도 보낼 수 있고, 같은 종류는 횟수가 합쳐진다', async () => {
    expect(await report(null, '0.19.1', 'win32', [{ kind: 'crash_main', count: 2 }, { kind: 'rpc_network:gacha_pull', count: 1 }])).toBe(2);
    expect(await report(null, '0.19.1', 'win32', [{ kind: 'crash_main', count: 3 }])).toBe(1);
    const r = await rows();
    expect(r.find((x) => x.kind === 'crash_main')?.count).toBe(5);
    expect(r).toHaveLength(2);
  });

  it('로그인한 사용자가 보내도 누구인지 남지 않는다(표에 사용자 열이 없다)', async () => {
    const u = await signUp(db, 'er-a');
    await report(u, '0.19.1', 'darwin', [{ kind: 'renderer_gone', count: 1 }]);
    const cols = (await db.query<{ column_name: string }>("select column_name from information_schema.columns where table_schema = 'public' and table_name = 'error_counts'")).rows.map((c) => c.column_name);
    expect(cols.sort()).toEqual(['count', 'day', 'kind', 'platform', 'version']);
  });

  it('형식이 이상한 값은 버리거나 다듬는다', async () => {
    const before = (await rows()).length;
    const n = await report(null, 'bad version', 'plan9', [
      { kind: 'Has Space', count: 1 },
      { kind: 'x'.repeat(60), count: 1 },
      { kind: 'ok_kind', count: 99999 },
      { kind: 'also.ok-kind:1', count: -5 },
      { kind: 123, count: 1 },
      'string',
      { kind: 'no_count' },
    ]);
    expect(n).toBe(2);
    const added = (await rows()).filter((r) => r.version === 'unknown' && r.platform === 'other');
    expect(added.map((r) => [r.kind, r.count]).sort()).toEqual([['also.ok-kind:1', 1], ['ok_kind', 500]]);
    expect((await rows()).length).toBe(before + 2);
  });

  it('한 번에 20개까지만 받고, 배열이 아니면 0 을 돌려준다', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ kind: `bulk_${i}`, count: 1 }));
    expect(await report(null, '0.19.1', 'linux', many)).toBe(20);
    expect(await report(null, '0.19.1', 'linux', { kind: 'x', count: 1 })).toBe(0);
  });

  it('표를 직접 읽거나 고칠 수 없다', async () => {
    expect(await errorOf(() => as(db, null, () => db.query('select * from public.error_counts')))).toMatch(/permission denied/);
    const u = await signUp(db, 'er-b');
    expect(await errorOf(() => as(db, u, () => db.query('select * from public.error_counts')))).toMatch(/permission denied/);
    expect(await errorOf(() => as(db, u, () => db.query('delete from public.error_counts')))).toMatch(/permission denied/);
    await admin(db, 'select 1'); // 관리자 경로는 열려 있다
  });
});
