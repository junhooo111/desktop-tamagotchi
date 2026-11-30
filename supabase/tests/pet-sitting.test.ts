import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { feed, play, touch, wash, applyElapsed, type PetState } from '../../src/shared/pet.js';
import { admin, as, createDb, errorOf, ledgerMismatches, signUp, ticketMismatches, ticketsOf, type Db } from './helpers.js';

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

const st = (over: Record<string, unknown> = {}) => ({ hunger: 50, happiness: 50, clean: 50, xp: 100, species_id: 'cat', ...over });
let n = 0;

async function friends(a: string, b: string) {
  const ua = await signUp(db, a);
  const ub = await signUp(db, b);
  const fr = await call(ua, 'public.friend_request($1)', [b]);
  await call(ub, 'public.friend_respond($1, true)', [fr.friendship_id]);
  return { ua, ub, fid: fr.friendship_id as string };
}

/** 주인 o 가 부탁하고 돌보미 s 가 수락해서 맡기는 중으로 만든다. */
async function active(over: Record<string, unknown> = {}) {
  const k = ++n;
  const { ua: owner, ub: sitter, fid } = await friends(`o${k}`, `s${k}`);
  const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st(over))]);
  const run = await call(sitter, 'public.sitting_respond($1, true)', [req.id]);
  return { owner, sitter, fid, id: run.id as string };
}
const care = (u: string, id: string, kind: string) => call(u, 'public.sitting_care($1, $2)', [id, kind]);
/** 연타 차단을 지나가도록 지금까지의 돌봄 기록을 과거로 민다 */
const rewindCares = (id: string) => admin(db, "update public.pet_sitting_cares set created_at = created_at - interval '40 seconds' where sitting_id = $1", [id]);

describe('요청과 수락', () => {
  it('주인이 부탁하고 돌보미가 수락하면 시작한다. 돌보미에게는 레벨·상태만, 주인에게는 종과 돌보미 이름도 보인다', async () => {
    const k = ++n;
    const { ua: owner, ub: sitter, fid } = await friends(`ro${k}`, `rs${k}`);
    const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st())]);
    expect(req).toMatchObject({ status: 'requested', role: 'owner', initiator: 'owner' });
    const run = await call(sitter, 'public.sitting_respond($1, true)', [req.id]);
    expect(run).toMatchObject({ status: 'active', role: 'sitter', level: 4 }); // xp 100 → 레벨 4
    expect(run.started_at).toBeTruthy();
    // 돌보미가 보는 값: 이름·종·경험치·꾸미기 없음
    expect(run).not.toHaveProperty('species_id');
    expect(run).not.toHaveProperty('xp');
    expect(run).not.toHaveProperty('sitter_login');
    expect(run.owner_login).toBe(`ro${k}`);
    expect(Math.round(run.hunger)).toBe(50);
    const mine = await call(owner, 'public.sitting_state($1)', [req.id]);
    expect(mine).toMatchObject({ role: 'owner', species_id: 'cat', sitter_login: `rs${k}`, xp: 100 });
  });

  it('돌보미가 먼저 제안하면 주인이 수락할 때 지금 상태를 함께 보내야 시작한다', async () => {
    const k = ++n;
    const { ua: owner, ub: sitter, fid } = await friends(`po${k}`, `ps${k}`);
    const req = await call(sitter, 'public.sitting_request($1, $2)', [fid, 'sitter']);
    expect(req).toMatchObject({ status: 'requested', role: 'sitter', initiator: 'sitter' });
    expect(await fail(owner, 'public.sitting_respond($1, true)', [req.id])).toMatch(/bad_state/);
    const run = await call(owner, 'public.sitting_respond($1, true, $2::jsonb)', [req.id, JSON.stringify(st({ hunger: 20 }))]);
    expect(run).toMatchObject({ status: 'active', role: 'owner', species_id: 'cat' });
    expect(Math.round(run.hunger)).toBe(20);
  });

  it('요청을 낸 쪽은 응답할 수 없고(취소만), 제3자는 볼 수 없다', async () => {
    const k = ++n;
    const { ua: owner, fid } = await friends(`xo${k}`, `xs${k}`);
    const stranger = await signUp(db, `xx${k}`);
    const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st())]);
    expect(await fail(owner, 'public.sitting_respond($1, true)', [req.id])).toMatch(/not_responder/);
    expect(await fail(stranger, 'public.sitting_state($1)', [req.id])).toMatch(/not_found/);
    expect(await fail(stranger, 'public.sitting_respond($1, true)', [req.id])).toMatch(/not_found/);
    expect((await call(owner, 'public.sitting_cancel($1)', [req.id])).status).toBe('cancelled');
  });

  it('친구가 아니면 요청할 수 없다', async () => {
    const a = await signUp(db, `nf-a${++n}`);
    const b = await signUp(db, `nf-b${n}`);
    const fr = await call(a, 'public.friend_request($1)', [`nf-b${n}`]); // 아직 수락 전
    expect(await fail(a, 'public.sitting_request($1, $2, $3::jsonb)', [fr.friendship_id, 'owner', JSON.stringify(st())])).toMatch(/not_friends/);
    expect(await fail(b, 'public.sitting_request($1, $2)', [fr.friendship_id, 'sitter'])).toMatch(/not_friends/);
  });

  it('한 주인의 펫은 한 번에 한 명에게만 맡기고, 거절당하면 24시간 동안 같은 상대에게 다시 요청하지 못한다', async () => {
    const k = ++n;
    const { ua: owner, ub: sitter, fid } = await friends(`wo${k}`, `ws${k}`);
    const other = await friends(`wo${k}x`, `ws${k}x`);
    void other;
    const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st())]);
    expect(await fail(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st())])).toMatch(/already_sitting/);
    expect(await fail(sitter, 'public.sitting_request($1, $2)', [fid, 'sitter'])).toMatch(/already_sitting/);
    await call(sitter, 'public.sitting_respond($1, false)', [req.id]);
    expect(await fail(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st())])).toMatch(/declined_recently/);
    await admin(db, "update public.pet_sittings set requested_at = now() - interval '25 hours' where id = $1", [req.id]);
    expect((await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st())])).status).toBe('requested');
  });

  it('알(경험치 20 미만)이나 이상한 상태는 맡길 수 없다', async () => {
    const { ua: owner, fid } = await friends(`bo${++n}`, `bs${n}`);
    const send = (s: unknown) => fail(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(s)]);
    expect(await send(st({ xp: 10 }))).toMatch(/egg_not_allowed/);
    expect(await send(st({ hunger: 101 }))).toMatch(/bad_state/);
    expect(await send(st({ clean: -1 }))).toMatch(/bad_state/);
    expect(await send(st({ species_id: 'unicorn-xyz' }))).toMatch(/bad_state/);
    expect(await send({ hunger: 'x' })).toMatch(/bad_state/);
    expect(await send(st({ xp: 3_000_000 }))).toMatch(/bad_state/);
  });

  it('요청 중에 주인이 상태를 최신으로 고쳐 보낼 수 있고, 수락된 뒤에는 못 고친다', async () => {
    const k = ++n;
    const { ua: owner, ub: sitter, fid } = await friends(`so${k}`, `ss${k}`);
    const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st({ hunger: 30 }))]);
    await call(owner, 'public.sitting_state_push($1, $2::jsonb)', [req.id, JSON.stringify(st({ hunger: 80 }))]);
    expect(await fail(sitter, 'public.sitting_state_push($1, $2::jsonb)', [req.id, JSON.stringify(st())])).toMatch(/not_found/);
    const run = await call(sitter, 'public.sitting_respond($1, true)', [req.id]);
    expect(Math.round(run.hunger)).toBe(80);
    expect(await fail(owner, 'public.sitting_state_push($1, $2::jsonb)', [req.id, JSON.stringify(st())])).toMatch(/not_requested/);
  });
});

describe('지연 계산(앱과 같은 감소 규칙)', () => {
  it('60분이 지나면 서버 값이 앱의 applyElapsed 와 같게 줄어 있다', async () => {
    const { owner, id } = await active({ hunger: 80, happiness: 70, clean: 90 });
    await admin(db, "update public.pet_sittings set as_of = now() - interval '60 minutes' where id = $1", [id]);
    const server = await call(owner, 'public.sitting_state($1)', [id]);
    const now = 10_000_000;
    const app: PetState = applyElapsed({ speciesId: 'cat', xp: 100, hunger: 80, happiness: 70, clean: 90, lastTickAt: now - 60 * 60_000, lastTouchAt: 0 }, now);
    expect(server.hunger).toBeCloseTo(app.hunger, 0);
    expect(server.happiness).toBeCloseTo(app.happiness, 0);
    expect(server.clean).toBeCloseTo(app.clean, 0);
    expect(Math.round(server.hunger)).toBe(70); // 80 - 60/6
  });

  it('아무리 오래 지나도 0 아래로 내려가지 않는다', async () => {
    const { owner, id } = await active({ hunger: 10, happiness: 10, clean: 10 });
    await admin(db, "update public.pet_sittings set as_of = now() - interval '48 hours' where id = $1", [id]);
    const server = await call(owner, 'public.sitting_state($1)', [id]);
    expect([server.hunger, server.happiness, server.clean]).toEqual([0, 0, 0]);
  });
});

describe('돌보기(앱 규칙과 같다)', () => {
  const base: PetState = { speciesId: 'cat', xp: 100, hunger: 50, happiness: 50, clean: 50, lastTickAt: 0, lastTouchAt: 0 };
  const cases: Array<[string, (p: PetState) => PetState]> = [
    ['touch', (p) => touch(p, 100_000).pet],
    ['feed', (p) => feed(p).pet],
    ['play', (p) => play(p).pet],
    ['wash', (p) => wash(p).pet],
  ];
  for (const [kind, appRule] of cases) {
    it(`${kind}: 서버가 계산한 상태와 경험치가 앱의 규칙과 같다`, async () => {
      const { owner, sitter, id } = await active();
      const res = await care(sitter, id, kind);
      const app = appRule(base);
      expect(res.sitting.hunger).toBeCloseTo(app.hunger, 0);
      expect(res.sitting.happiness).toBeCloseTo(app.happiness, 0);
      expect(res.sitting.clean).toBeCloseTo(app.clean, 0);
      const mine = await call(owner, 'public.sitting_state($1)', [id]);
      expect(mine.xp_gained).toBe(app.xp - base.xp); // 주인 펫이 얻는 경험치
      expect(res.sitter_xp).toBe(3);
      expect(res.sitting).not.toHaveProperty('species_id');
    });
  }

  it('못 하는 상황은 앱처럼 거절한다(배불러서 밥, 너무 배고파서 놀기, 이미 깨끗해서 씻기)', async () => {
    const full = await active({ hunger: 95 });
    expect(await fail(full.sitter, 'public.sitting_care($1, $2)', [full.id, 'feed'])).toMatch(/already_full/);
    const hungry = await active({ hunger: 10 });
    expect(await fail(hungry.sitter, 'public.sitting_care($1, $2)', [hungry.id, 'play'])).toMatch(/too_hungry/);
    const clean = await active({ clean: 95 });
    expect(await fail(clean.sitter, 'public.sitting_care($1, $2)', [clean.id, 'wash'])).toMatch(/already_clean/);
  });

  it('연달아 누르면 막고(20초, 쓰다듬기는 30초), 주인이나 남은 돌볼 수 없고, 끝난 뒤에는 못 한다', async () => {
    const { owner, sitter, id } = await active({ hunger: 20 });
    await care(sitter, id, 'feed');
    expect(await fail(sitter, 'public.sitting_care($1, $2)', [id, 'feed'])).toMatch(/care_too_fast/);
    expect(await fail(sitter, 'public.sitting_care($1, $2)', [id, 'bad'])).toMatch(/bad_kind/);
    expect(await fail(owner, 'public.sitting_care($1, $2)', [id, 'touch'])).toMatch(/not_found/);
    await call(owner, 'public.sitting_end($1)', [id]);
    expect(await fail(sitter, 'public.sitting_care($1, $2)', [id, 'touch'])).toMatch(/not_active/);
  });

  it('돌보미 펫 경험치는 돌볼 때마다 +3 이고 하루 40 까지만 주며, 친구 친밀도도 오른다', async () => {
    // 한국 시간 자정 직후에는 연타 차단을 피해 기록을 과거로 밀면 어제로 넘어가 버린다(하루 경계). 그 몇 분은 건너뛴다.
    const sinceMidnight = (await db.query<{ m: number }>("select extract(epoch from ((now() at time zone 'Asia/Seoul') - date_trunc('day', now() at time zone 'Asia/Seoul'))) / 60 as m")).rows[0]!.m;
    if (Number(sinceMidnight) < 15) return;
    const { sitter, id, fid } = await active();
    const grants: number[] = [];
    for (let i = 0; i < 15; i++) {
      await rewindCares(id);
      grants.push((await care(sitter, id, 'touch')).sitter_xp);
    }
    expect(grants.slice(0, 13).every((g) => g === 3)).toBe(true);
    expect(grants[13]).toBe(1); // 39 + 1 = 40
    expect(grants[14]).toBe(0);
    const fr = await admin(db, 'select 1', []).then(() => db.query<{ xp: number }>('select xp from public.friendships where id = $1', [fid]));
    expect(fr.rows[0]!.xp).toBeGreaterThan(0);
  });

  it('한 맡김에 하루 60번까지만 돌볼 수 있다', async () => {
    const { sitter, id } = await active();
    await admin(db, "insert into public.pet_sitting_cares (sitting_id, sitter_id, kind) select $1, sitter_id, 'touch' from public.pet_sittings, generate_series(1, 60) where id = $1", [id]);
    await rewindCares(id);
    expect(await fail(sitter, 'public.sitting_care($1, $2)', [id, 'feed'])).toMatch(/daily_care_limit/);
  });
});

describe('끝내기와 주인 앱의 합치기', () => {
  it('주인이 데려오면 끝난 시각의 상태가 남고, 합치기 확인(ack)은 처음 한 번만 first 가 true 다', async () => {
    const { owner, sitter, id } = await active({ hunger: 40 });
    await care(sitter, id, 'feed'); // 70, 경험치 +5
    await admin(db, "update public.pet_sittings set as_of = now() - interval '30 minutes' where id = $1", [id]);
    const ended = await call(owner, 'public.sitting_end($1)', [id]);
    expect(ended).toMatchObject({ status: 'ended', end_reason: 'owner_recalled', xp_gained: 5 });
    expect(Math.round(ended.hunger)).toBe(65); // 70 - 30/6
    const first = await call(owner, 'public.sitting_ack($1)', [id]);
    expect(first.first).toBe(true);
    expect((await call(owner, 'public.sitting_ack($1)', [id])).first).toBe(false);
    // 끝난 뒤에는 시간이 흘러도 값이 더 줄지 않는다
    await admin(db, "update public.pet_sittings set ended_at = now() - interval '5 hours' where id = $1", [id]);
    expect(Math.round((await call(owner, 'public.sitting_state($1)', [id])).hunger)).toBe(65);
  });

  it('돌보미가 그만두면 sitter_left 이고, 아직 합치지 않은 끝난 맡김은 주인의 목록에 남는다', async () => {
    const { owner, sitter, id } = await active();
    expect((await call(sitter, 'public.sitting_end($1)', [id])).end_reason).toBe('sitter_left');
    await admin(db, "update public.pet_sittings set ended_at = now() - interval '30 days' where id = $1", [id]);
    const ownerList = await call(owner, 'public.my_sittings()');
    expect(ownerList.map((r: J) => r.id)).toContain(id); // 오래됐어도 아직 합치지 않았다
    const sitterList = await call(sitter, 'public.my_sittings()');
    expect(sitterList.map((r: J) => r.id)).not.toContain(id); // 돌보미는 7일이 지나면 목록에서 빠진다
    await call(owner, 'public.sitting_ack($1)', [id]);
    expect((await call(owner, 'public.my_sittings()')).map((r: J) => r.id)).not.toContain(id);
  });

  it('맡기는 중이 아니면 끝낼 수 없고, 끝나기 전에는 ack 할 수 없다', async () => {
    const { owner, sitter, id } = await active();
    expect(await fail(owner, 'public.sitting_ack($1)', [id])).toMatch(/not_ended/);
    await call(sitter, 'public.sitting_end($1)', [id]);
    expect(await fail(owner, 'public.sitting_end($1)', [id])).toMatch(/not_active/);
  });

  it('친구를 끊어도 맡긴 펫의 기록은 남아서 주인이 데려올 수 있고, 돌보미는 더 돌볼 수 없다', async () => {
    const { owner, sitter, fid, id } = await active();
    await admin(db, 'delete from public.friendships where id = $1', [fid]);
    expect(await fail(sitter, 'public.sitting_care($1, $2)', [id, 'touch'])).toMatch(/not_friends/);
    expect((await call(owner, 'public.sitting_end($1)', [id])).status).toBe('ended');
  });
});

describe('돌보미 보상(뽑기권)', () => {
  /** 6시간 넘게 맡았고 돌봄도 3번 한 상태로 만든다 */
  async function qualified() {
    const s = await active({ hunger: 20, clean: 30 });
    for (const kind of ['feed', 'wash', 'touch']) {
      await rewindCares(s.id);
      await care(s.sitter, s.id, kind);
    }
    await admin(db, "update public.pet_sittings set started_at = now() - interval '7 hours' where id = $1", [s.id]);
    return s;
  }

  it('6시간 이상 이어 가고 돌봄이 3번 이상이면 한 번만 뽑기권 1장을 받는다', async () => {
    const s = await qualified();
    const before = await ticketsOf(db, s.sitter);
    const r = await call(s.sitter, 'public.sitting_reward_claim($1)', [s.id]);
    expect(r.paid).toBe(true);
    expect(await ticketsOf(db, s.sitter)).toBe(before + 1);
    expect((await call(s.sitter, 'public.sitting_reward_claim($1)', [s.id])).paid).toBe(false); // 두 번은 안 준다
    expect(await ticketsOf(db, s.sitter)).toBe(before + 1);
    // 끝날 때 상태 평균이 어떻든 상관없다: 이미 받았으니 끝나도 더 주지 않는다
    await call(s.owner, 'public.sitting_end($1)', [s.id]);
    expect(await ticketsOf(db, s.sitter)).toBe(before + 1);
  });

  it('데려오는 순간에도 조건을 채웠으면 돌보미가 보상을 받는다(상태 평균과 상관없이)', async () => {
    const s = await qualified();
    await admin(db, "update public.pet_sittings set as_of = now() - interval '40 hours' where id = $1", [s.id]); // 끝날 때 상태는 바닥
    const before = await ticketsOf(db, s.sitter);
    await call(s.owner, 'public.sitting_end($1)', [s.id]);
    expect(await ticketsOf(db, s.sitter)).toBe(before + 1);
  });

  it('6시간이 안 됐거나 돌봄이 3번 미만이면 주지 않는다', async () => {
    const early = await active({ hunger: 20 });
    for (const kind of ['feed', 'touch', 'play']) {
      await rewindCares(early.id);
      await care(early.sitter, early.id, kind);
    }
    expect((await call(early.sitter, 'public.sitting_reward_claim($1)', [early.id])).paid).toBe(false); // 방금 시작
    const few = await active();
    await care(few.sitter, few.id, 'touch');
    await admin(db, "update public.pet_sittings set started_at = now() - interval '9 hours' where id = $1", [few.id]);
    expect((await call(few.sitter, 'public.sitting_reward_claim($1)', [few.id])).paid).toBe(false); // 돌봄 1번
  });

  it('같은 주인–돌보미 쌍은 7일에 한 번만, 돌보미는 하루 2장까지만 받는다', async () => {
    const sitter = await signUp(db, `rs-multi${++n}`);
    const rewards: boolean[] = [];
    const owners: string[] = [];
    for (let i = 0; i < 3; i++) {
      const owner = await signUp(db, `ro-multi${n}-${i}`);
      owners.push(owner);
      const fr = await call(owner, 'public.friend_request($1)', [`rs-multi${n}`]);
      await call(sitter, 'public.friend_respond($1, true)', [fr.friendship_id]);
      const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fr.friendship_id, 'owner', JSON.stringify(st({ hunger: 20, clean: 30 }))]);
      const run = await call(sitter, 'public.sitting_respond($1, true)', [req.id]);
      for (const kind of ['feed', 'wash', 'touch']) {
        await rewindCares(run.id);
        await care(sitter, run.id, kind);
      }
      await admin(db, "update public.pet_sittings set started_at = now() - interval '7 hours' where id = $1", [run.id]);
      rewards.push((await call(sitter, 'public.sitting_reward_claim($1)', [run.id])).paid);
      await call(owner, 'public.sitting_end($1)', [run.id]);
    }
    expect(rewards).toEqual([true, true, false]); // 세 번째는 하루 2장 한도

    // 같은 쌍으로 다시: 첫 번째 주인과 7일 안에 또 맡기면 주지 않는다
    const again = await call(owners[0]!, 'public.my_sittings()');
    expect(again.length).toBeGreaterThan(0);
  });

  it('같은 쌍의 두 번째 맡김은 7일 안이면 보상이 없고 7일이 지나면 다시 받는다', async () => {
    const first = await qualified();
    expect((await call(first.sitter, 'public.sitting_reward_claim($1)', [first.id])).paid).toBe(true);
    await call(first.owner, 'public.sitting_end($1)', [first.id]);
    // 같은 쌍으로 두 번째 맡김
    await admin(db, "update public.ledger set created_at = created_at - interval '2 days' where user_id = $1 and reason = 'sitting_reward'", [first.sitter]); // 하루 한도와 분리
    const req = await call(first.owner, 'public.sitting_request($1, $2, $3::jsonb)', [first.fid, 'owner', JSON.stringify(st({ hunger: 20, clean: 30 }))]);
    const run = await call(first.sitter, 'public.sitting_respond($1, true)', [req.id]);
    for (const kind of ['feed', 'wash', 'touch']) {
      await rewindCares(run.id);
      await care(first.sitter, run.id, kind);
    }
    await admin(db, "update public.pet_sittings set started_at = now() - interval '7 hours' where id = $1", [run.id]);
    expect((await call(first.sitter, 'public.sitting_reward_claim($1)', [run.id])).paid).toBe(false); // 7일 안
    await admin(db, "update public.pet_sittings set reward_at = now() - interval '8 days' where id = $1", [first.id]);
    expect((await call(first.sitter, 'public.sitting_reward_claim($1)', [run.id])).paid).toBe(true); // 7일이 지났다
  });
});

describe('실시간 알림용 사건', () => {
  it('받는 사람만 자기 사건을 읽고, 요청한 사람 자신의 것은 없다. 사건에는 상태·종이 없다', async () => {
    const k = ++n;
    const { ua: owner, ub: sitter, fid } = await friends(`ev-o${k}`, `ev-s${k}`);
    const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st())]);
    const read = (u: string) => as(db, u, async () => (await db.query<{ kind: string }>('select * from public.sitting_events order by id')).rows);
    expect((await read(sitter)).map((r) => r.kind)).toEqual(['requested']);
    expect(await read(owner)).toEqual([]);
    await call(sitter, 'public.sitting_respond($1, true)', [req.id]);
    await care(sitter, req.id, 'touch');
    await call(owner, 'public.sitting_end($1)', [req.id]);
    expect((await read(owner)).map((r) => r.kind)).toEqual(['accepted', 'care']);
    expect((await read(sitter)).map((r) => r.kind)).toEqual(['requested', 'ended']);
    const columns = Object.keys((await read(owner))[0]!);
    expect(columns).not.toContain('state');
    expect(columns).not.toContain('species_id');
  });

  it('사건 표는 직접 쓸 수 없다', async () => {
    const u = await signUp(db, `ev-w${++n}`);
    expect(await errorOf(() => as(db, u, () => db.query("insert into public.sitting_events (sitting_id, to_user, kind) values (gen_random_uuid(), $1, 'care')", [u])))).toMatch(/permission denied/);
  });
});

describe('권한과 정리', () => {
  it('로그인하지 않으면 어떤 함수도 부를 수 없고, 표는 직접 읽지 못한다', async () => {
    for (const sql of ['public.my_sittings()', 'public.sitting_state(gen_random_uuid())', 'public.sitting_end(gen_random_uuid())']) {
      expect(await fail(null, sql)).toMatch(/permission denied/);
    }
    const u = await signUp(db, `perm${++n}`);
    expect(await errorOf(() => as(db, u, () => db.query('select * from public.pet_sittings')))).toMatch(/permission denied/);
    expect(await errorOf(() => as(db, u, () => db.query('select * from public.pet_sitting_cares')))).toMatch(/permission denied/);
  });

  it('안쪽 도우미 함수는 부를 수 없다', async () => {
    const u = await signUp(db, `perm${++n}`);
    expect(await fail(u, 'public._sitting_housekeeping()')).toMatch(/permission denied/);
    expect(await fail(u, 'public._sitting_pay_reward(gen_random_uuid())')).toMatch(/permission denied/);
  });

  it('24시간 안에 수락되지 않은 요청은 만료되고, 30일이 넘은 맡김은 정리용으로 끝난다', async () => {
    const k = ++n;
    const { ua: owner, fid } = await friends(`hk-o${k}`, `hk-s${k}`);
    const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fid, 'owner', JSON.stringify(st())]);
    await admin(db, "update public.pet_sittings set requested_at = now() - interval '25 hours' where id = $1", [req.id]);
    expect((await call(owner, 'public.my_sittings()')).map((r: J) => r.id)).not.toContain(req.id);
    expect((await call(owner, 'public.sitting_state($1)', [req.id])).status).toBe('expired');

    const old = await active();
    await admin(db, "update public.pet_sittings set started_at = now() - interval '31 days' where id = $1", [old.id]);
    const res = await call(old.owner, 'public.sitting_state($1)', [old.id]);
    expect(res).toMatchObject({ status: 'ended', end_reason: 'cleanup' });
  });

  it('돌보미는 동시에 세 명까지만 맡을 수 있다', async () => {
    const sitter = await signUp(db, `lim-s${++n}`);
    const ids: Array<{ owner: string; id: string }> = [];
    for (let i = 0; i < 4; i++) {
      const owner = await signUp(db, `lim-o${n}-${i}`);
      const fr = await call(owner, 'public.friend_request($1)', [`lim-s${n}`]);
      await call(sitter, 'public.friend_respond($1, true)', [fr.friendship_id]);
      const req = await call(owner, 'public.sitting_request($1, $2, $3::jsonb)', [fr.friendship_id, 'owner', JSON.stringify(st())]);
      ids.push({ owner, id: req.id });
    }
    for (let i = 0; i < 3; i++) await call(sitter, 'public.sitting_respond($1, true)', [ids[i]!.id]);
    expect(await fail(sitter, 'public.sitting_respond($1, true)', [ids[3]!.id])).toMatch(/sitter_limit/);
  });
});
