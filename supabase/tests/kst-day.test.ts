import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, createDb, signUp, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
}, 60_000);
afterAll(async () => {
  await db.close();
});

const kstDate = async (): Promise<string> => (await db.query<{ d: string }>("select ((now() at time zone 'Asia/Seoul')::date)::text as d")).rows[0]!.d;

describe('하루 단위 초기화는 한국 시간 자정이다(0042)', () => {
  it('일일 미션의 "오늘"은 한국 날짜다(UTC 날짜가 아니다)', async () => {
    const u = await signUp(db, 'kst-a');
    await as(db, u, () => db.query("select public.mission_report('pet')"));
    const day = (await db.query<{ d: string }>('select day::text as d from public.daily_missions where user_id = $1', [u])).rows[0]!.d;
    expect(day).toBe(await kstDate());
  });

  it('날짜를 자르는 서버 함수에는 UTC 기준이 남아 있지 않다', async () => {
    const rows = (await db.query<{ proname: string; src: string }>(
      `select p.proname, pg_get_functiondef(p.oid) as src from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`,
    )).rows;
    // 오류 집계(report_errors)는 운영자용 통계라 UTC 날짜를 그대로 둔다
    const left = rows.filter((r) => r.proname !== 'report_errors' && /at time zone 'utc'\)::date|date_trunc\('day', now\(\) at time zone 'utc'\)/i.test(r.src)).map((r) => r.proname);
    expect(left).toEqual([]);
    const seoul = rows.filter((r) => /Asia\/Seoul/.test(r.src)).map((r) => r.proname);
    for (const name of ['mission_report', 'mission_state', 'claim_daily_ticket', 'grant_tickets', 'grant_coins', 'friend_wave', 'friend_gift_ticket', 'companion_tick', 'sitting_care']) {
      expect(seoul, name).toContain(name);
    }
  });

  it('출석 뽑기권은 하루에 한 번만 나간다(한국 날짜 기준)', async () => {
    const u = await signUp(db, 'kst-b');
    const first = await as(db, u, async () => (await db.query<{ r: { granted: number } }>('select public.claim_daily_ticket() as r')).rows[0]!.r);
    const second = await as(db, u, async () => (await db.query<{ r: { granted: number } }>('select public.claim_daily_ticket() as r')).rows[0]!.r);
    expect(first.granted).toBeGreaterThan(0);
    expect(second.granted).toBe(0);
  });
});
