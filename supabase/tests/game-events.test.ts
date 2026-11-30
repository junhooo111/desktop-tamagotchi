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

const addEvent = (id: string, startOffset: string, endOffset: string, bonus: number, mult: number) =>
  admin(
    db,
    `insert into public.game_events (id, title_ko, title_en, starts_at, ends_at, mission_bonus, companion_mult)
     values ($1, '눈 오는 주간', 'Snow week', now() + $2::interval, now() + $3::interval, $4, $5)`,
    [id, startOffset, endOffset, bonus, mult],
  );
const events = (u: string) => as(db, u, async () => (await db.query<{ id: string; mission_bonus: number; companion_mult: number }>('select * from public.active_events()')).rows);
const report = (u: string, kind: string) => as(db, u, async () => (await db.query<{ r: { reward: number } }>('select public.mission_report($1) as r', [kind])).rows[0]!.r);
async function doAll(u: string) {
  let last!: { reward: number };
  for (const [kind, n] of [['pet', 3], ['care', 5], ['learn', 1], ['social', 1]] as const) for (let i = 0; i < n; i++) last = await report(u, kind);
  return last;
}

describe('기간 한정 이벤트', () => {
  it('열려 있는 이벤트만 나온다(지난 것·아직 안 열린 것은 안 나온다)', async () => {
    const u = await signUp(db, 'ev-a');
    await addEvent('ev-open', '-1 hour', '1 day', 1, 2);
    await addEvent('ev-past', '-2 days', '-1 day', 5, 4);
    await addEvent('ev-future', '1 day', '2 days', 5, 4);
    expect((await events(u)).map((e) => e.id)).toEqual(['ev-open']);
  });

  it('이벤트 중에는 미션 보상에 보너스가 붙는다', async () => {
    const u = await signUp(db, 'ev-b');
    // 앞 시험에서 연 ev-open(+1)이 아직 열려 있다
    expect((await doAll(u)).reward).toBe(2);
  });

  it('이벤트 중에는 동행 보너스가 배가 된다', async () => {
    const ua = await signUp(db, 'ev-c');
    const ub = await signUp(db, 'ev-d');
    const fr = await as(db, ua, async () => (await db.query<{ r: { friendship_id: string } }>('select public.friend_request($1) as r', ['ev-d'])).rows[0]!.r);
    await as(db, ub, () => db.query('select public.friend_respond($1, true)', [fr.friendship_id]));
    await givePet(db, ub, 'cat');
    await as(db, ua, () => db.query('select public.set_companion($1)', [fr.friendship_id]));
    const t = await as(db, ua, async () => (await db.query<{ r: { pet_xp: number } }>('select public.companion_tick() as r')).rows[0]!.r);
    expect(t.pet_xp).toBe(12); // 6 x 2
    const claimed = await as(db, ub, async () => (await db.query<{ r: number }>('select public.companion_claim() as r')).rows[0]!.r);
    expect(claimed).toBe(12);
  });

  it('해마다 되풀이되는 이벤트는 지난해 기간이 올해 다시 열린다', async () => {
    const u = await signUp(db, 'ev-y1');
    const addYearly = (id: string, start: string, end: string, yearly: boolean) =>
      admin(
        db,
        `insert into public.game_events (id, title_ko, title_en, starts_at, ends_at, mission_bonus, companion_mult, yearly)
         values ($1, '눈송이 달', 'Snow month', now() + $2::interval, now() + $3::interval, 0, 2, $4)`,
        [id, start, end, yearly],
      );
    // 2년 전에 시작해 지금이 그 기간 한가운데에 해당하는 이벤트(되풀이)와, 같은 모양이지만 되풀이가 아닌 것
    await addYearly('ev-yearly', "-2 years -1 hour", "-2 years +1 day", true);
    await addYearly('ev-once', "-2 years -1 hour", "-2 years +1 day", false);
    // 되풀이지만 올해는 아직 안 열린 것(지난해 같은 때 + 한 달 뒤)
    await addYearly('ev-yearly-later', "-1 year +30 days", "-1 year +40 days", true);
    const ids = (await events(u)).map((e) => e.id);
    expect(ids).toContain('ev-yearly');
    expect(ids).not.toContain('ev-once');
    expect(ids).not.toContain('ev-yearly-later');
    const open = (await events(u)).find((e) => e.id === 'ev-yearly')!;
    expect(open.companion_mult).toBe(2);
  });

  it('해가 바뀌는 되풀이 기간도 열린다', async () => {
    const u = await signUp(db, 'ev-y2');
    // 지난해 12-31 쯤 시작해 올해 1-2 쯤 끝나는 모양을 지금 기준으로 흉내 낸다: 시작이 지금보다 1시간 전, 끝이 3일 뒤인 기간을 3년 앞으로 밀어 둔다
    await admin(
      db,
      `insert into public.game_events (id, title_ko, title_en, starts_at, ends_at, mission_bonus, companion_mult, yearly)
       values ('ev-cross', '새해 달', 'New year', date_trunc('year', now()) - interval '3 years' - interval '1 day', date_trunc('year', now()) - interval '3 years' + interval '3 days', 0, 2, true)`,
    );
    // 올해 1월 1일 직후라면 열려 있어야 하고, 그 밖의 날이면 닫혀 있어야 한다(날짜에 따라 기대가 바뀐다)
    const inWindow = (await db.query<{ ok: boolean }>(`select (now() >= date_trunc('year', now()) - interval '1 day' and now() < date_trunc('year', now()) + interval '3 days') or now() >= date_trunc('year', now()) + interval '1 year' - interval '1 day' as ok`)).rows[0]!.ok;
    const ids = (await events(u)).map((e) => e.id);
    expect(ids.includes('ev-cross')).toBe(inWindow);
  });

  it('로그인하지 않으면 못 부르고 표를 직접 읽을 수 없다', async () => {
    expect(await errorOf(() => as(db, null, () => db.query('select * from public.active_events()')))).toMatch(/permission denied/);
    const u = await signUp(db, 'ev-e');
    expect(await errorOf(() => as(db, u, () => db.query('select * from public.game_events')))).toMatch(/permission denied/);
  });
});
