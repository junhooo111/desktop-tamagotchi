import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, as, createDb, ledgerMismatches, signUp, ticketMismatches, type Db } from './helpers.js';

let db: Db;
beforeAll(async () => {
  db = await createDb();
}, 60_000);
afterAll(async () => {
  expect(await ledgerMismatches(db)).toEqual([]);
  expect(await ticketMismatches(db)).toEqual([]);
  await db.close();
});

type Gift = { granted: boolean; kind?: string; item_id?: string; reason?: string };
const claim = (user: string) => as(db, user, async () => (await db.query<{ r: Gift }>('select public.claim_event_gift() as r')).rows[0]!.r);
const owned = async (user: string) => (await db.query<{ item_id: string }>("select item_id from public.cosmetics where user_id = $1 and item_id in ('xmastree', 'giftbox', 'candycane', 'rudolf', 'santaclaus', 'xmassnowman') order by item_id", [user])).rows.map((r) => r.item_id);
const openEvent = () => admin(db, "insert into public.game_events (id, title_ko, title_en, starts_at, ends_at, mission_bonus, companion_mult, yearly) values ('christmas-2026', '크리스마스', 'Christmas', now() - interval '1 hour', now() + interval '3 days', 0, 1, false) on conflict (id) do update set starts_at = excluded.starts_at, ends_at = excluded.ends_at");

describe('크리스마스 이벤트 선물 (claim_event_gift)', () => {
  it('이벤트가 열려 있지 않으면 받을 수 없다', async () => {
    const u = await signUp(db, 'xm-a');
    expect(await claim(u)).toEqual({ granted: false, reason: 'no_event' });
    expect(await owned(u)).toEqual([]);
  });

  it('열려 있으면 하루에 하나, 안 가진 크리스마스 꾸미기를 받고 같은 날 또 받을 수 없다', async () => {
    await openEvent();
    const u = await signUp(db, 'xm-b');
    const first = await claim(u);
    expect(first.granted).toBe(true);
    expect(['xmastree', 'giftbox', 'candycane', 'rudolf', 'santaclaus', 'xmassnowman']).toContain(first.item_id);
    expect(await owned(u)).toEqual([first.item_id]);
    expect(await claim(u)).toEqual({ granted: false, reason: 'already_today' });
    expect(await owned(u)).toHaveLength(1);
  });

  it('날이 바뀌면 다음 것을 받고, 셋을 다 받으면 더는 받지 않는다(중복 없음)', async () => {
    await openEvent();
    const u = await signUp(db, 'xm-c');
    const got: string[] = [];
    for (let day = 0; day < 6; day++) {
      const r = await claim(u);
      expect(r.granted, `day ${day}`).toBe(true);
      got.push(r.item_id!);
      await admin(db, "update public.event_gift_claims set day = day - 1 where user_id = $1", [u]); // 하루가 지난 것으로 한다
    }
    expect(new Set(got).size).toBe(6);
    expect(await owned(u)).toEqual(['candycane', 'giftbox', 'rudolf', 'santaclaus', 'xmassnowman', 'xmastree']);
    expect(await claim(u)).toEqual({ granted: false, reason: 'all_collected' });
  });

  it('이벤트가 끝나면 받을 수 없고, 로그인 없이는 부를 수 없다', async () => {
    await openEvent();
    await admin(db, "update public.game_events set starts_at = now() - interval '5 days', ends_at = now() - interval '1 day' where id = 'christmas-2026'");
    const u = await signUp(db, 'xm-d');
    expect(await claim(u)).toEqual({ granted: false, reason: 'no_event' });
    await expect(as(db, null, () => db.query('select public.claim_event_gift()'))).rejects.toThrow();
  });

  it('이 꾸미기들은 뽑기에 나오지 않고 사고팔 수 없다', async () => {
    const rows = (await db.query<{ item_id: string; gacha: boolean; tradable: boolean }>("select item_id, gacha, tradable from public.cosmetic_items where item_id in ('xmastree', 'giftbox', 'candycane', 'rudolf', 'santaclaus', 'xmassnowman') order by item_id")).rows;
    expect(rows).toEqual([
      { item_id: 'candycane', gacha: false, tradable: false },
      { item_id: 'giftbox', gacha: false, tradable: false },
      { item_id: 'rudolf', gacha: false, tradable: false },
      { item_id: 'santaclaus', gacha: false, tradable: false },
      { item_id: 'xmassnowman', gacha: false, tradable: false },
      { item_id: 'xmastree', gacha: false, tradable: false },
    ]);
  });

  it('프로필 카드 허용 목록에 새 꾸미기가 들어 있다', async () => {
    const u = await signUp(db, 'xm-e');
    await as(db, u, () => db.query("select public.set_card_extras('{\"prop\":\"xmastree\",\"neck\":\"candycane\"}'::jsonb)"));
    const row = (await db.query<{ card_extras: { prop?: string; neck?: string } }>('select card_extras from public.profiles where user_id = $1', [u])).rows[0]!;
    expect(row.card_extras.prop).toBe('xmastree');
    expect(row.card_extras.neck).toBe('candycane');
  });
});
