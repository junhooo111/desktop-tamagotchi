import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ownedIds, sanitizeCollection, speciesCount, startCollection } from '../shared/collection.js';
import { ACCESSORIES, VARIANTS } from '../shared/species.js';
import { createPet } from '../shared/pet.js';
import type { RpcResult } from './account-sync.js';
import { ServerGame, applyServerPull, friendlyError, mirrorCollection, sittingError, type ServerPet, type ServerRpc, type ServerState } from './server-game.js';

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pet-server-'));
const ok = <T,>(data: T): RpcResult<T> => ({ data, error: null });
const fail = <T,>(message: string): RpcResult<T> => ({ data: null, error: { message } });

/** 서버를 흉내 낸다: 함수 이름별로 응답을 정하고, 부른 기록을 남긴다. */
function fakeRpc(handlers: Record<string, (args?: Record<string, unknown>) => RpcResult<unknown>>, tables: Record<string, unknown[]> = {}) {
  const calls: Array<{ fn: string; args?: Record<string, unknown> }> = [];
  const rpc: ServerRpc = {
    call: async <T,>(fn: string, args?: Record<string, unknown>) => {
      calls.push({ fn, args });
      const h = handlers[fn];
      return (h ? h(args) : fail('unknown_function')) as RpcResult<T>;
    },
    select: async <T,>(table: string) => ok((tables[table] ?? []) as T[]),
  };
  return { rpc, calls };
}

const profileTables = {
  profiles: [{ user_id: 'u1', tickets: 15, coins: 230, pity: 7, equipped_pet_id: 'p2' }],
  pets: [
    { id: 'p1', owner_id: 'u1', species_id: 'cat', xp: 250 },
    { id: 'p2', owner_id: 'u1', species_id: 'dragon', xp: 40 },
    { id: 'p3', owner_id: 'u1', species_id: 'cat', xp: 30 },
  ],
  cosmetics: [{ kind: 'accessory', item_id: 'crown' }, { kind: 'variant', item_id: 'pastel' }],
  account_imports: [{ user_id: 'u1' }],
};

describe('ServerGame.refresh: 남의 펫 거르기', () => {
  it('서버의 읽기 규칙이 보여 주는 경매장의 남의 펫은 내 컬렉션에 넣지 않는다', async () => {
    const tables = { ...profileTables, pets: [...profileTables.pets, { id: 'x1', owner_id: 'someone-else', species_id: 'duck', xp: 1900 }] };
    const { rpc } = fakeRpc({}, tables);
    const game = new ServerGame(rpc, tmpDir());
    await game.refresh();
    expect(game.state?.species).toEqual({ cat: 250, dragon: 40 }); // 오리(남의 것)가 없다
    expect(game.state?.species).not.toHaveProperty('duck');
  });

  it('내 프로필의 user_id 를 모르면 어느 펫도 내 것으로 치지 않는다(안전한 쪽)', async () => {
    const { rpc } = fakeRpc({}, { ...profileTables, profiles: [{ tickets: 1, coins: 0, pity: 0, equipped_pet_id: null }] });
    const game = new ServerGame(rpc, tmpDir());
    await game.refresh();
    expect(game.state?.species).toEqual({});
  });

  it('남의 펫이 장착 펫으로 잘못 잡히지 않는다', async () => {
    const tables = { ...profileTables, profiles: [{ ...profileTables.profiles[0]!, equipped_pet_id: 'x1' }], pets: [...profileTables.pets, { id: 'x1', owner_id: 'someone-else', species_id: 'duck', xp: 1900 }] };
    const { rpc } = fakeRpc({}, tables);
    const game = new ServerGame(rpc, tmpDir());
    await game.refresh();
    expect(game.state?.equippedSpecies).toBeNull();
  });
});

describe('ServerGame.refresh / activate', () => {
  it('서버의 뽑기권·천장·가진 동물(종마다 가장 높은 경험치)·꾸미기·장착을 읽는다', async () => {
    const { rpc } = fakeRpc({}, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    expect((await g.refresh()).ok).toBe(true);
    expect(g.state).toEqual({
      tickets: 15,
      coins: 230,
      xpCoupons: 0,
      imported: true,
      pity: 7,
      equippedSpecies: 'dragon',
      equippedPetId: 'p2',
      pets: [
        { id: 'p1', speciesId: 'cat', xp: 250, locked: false, name: '', createdAt: 0 },
        { id: 'p2', speciesId: 'dragon', xp: 40, locked: false, name: '', createdAt: 0 },
        { id: 'p3', speciesId: 'cat', xp: 30, locked: false, name: '', createdAt: 0 },
      ],
      species: { cat: 250, dragon: 40 },
      seen: {},
      accessories: ['crown'],
      variants: ['pastel'],
      necks: [],
      effects: [],
      props: [],
    });
  });

  it('equipPet 은 서버에 키우는 동물을 알리고, 성공하면 상태의 장착 동물을 바꾼다(친구가 보는 대표 펫이 따라가게)', async () => {
    const { rpc, calls } = fakeRpc({ equip_pet: () => ok(null) }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    await g.refresh();
    expect(g.state?.equippedPetId).toBe('p2');
    expect(await g.equipPet('p1')).toBe(true);
    expect(calls.find((c) => c.fn === 'equip_pet')?.args).toEqual({ p_pet_id: 'p1' });
    expect(g.state).toMatchObject({ equippedPetId: 'p1', equippedSpecies: 'cat' });
  });

  it('equipPet 을 서버가 거절하면(판매 중인 동물 등) false 이고 상태는 그대로다', async () => {
    const { rpc } = fakeRpc({ equip_pet: () => fail('pet_is_listed') }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    await g.refresh();
    expect(await g.equipPet('p1')).toBe(false);
    expect(g.state?.equippedPetId).toBe('p2');
  });

  it('activate 는 기존 진행 가져오기를 부른 뒤 서버 상태를 읽는다', async () => {
    const { rpc, calls } = fakeRpc({ import_local_collection: () => ok({ imported: true }) }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    expect((await g.activate()).ok).toBe(true);
    expect(calls[0]?.fn).toBe('import_local_collection');
    expect(g.ready).toBe(true);
  });

  it('연결이 안 되면 준비되지 않은 채로 안내 문구를 돌려준다', async () => {
    const { rpc } = fakeRpc({ import_local_collection: () => fail('TypeError: fetch failed') });
    const g = new ServerGame(rpc, tmpDir());
    const r = await g.activate();
    expect(r.ok).toBe(false);
    expect(r.message).toContain('서버에 연결하지 못했어요');
    expect(g.ready).toBe(false);
  });

  it('프로필이 없으면 준비되지 않는다', async () => {
    const { rpc } = fakeRpc({}, { profiles: [], pets: [], cosmetics: [] });
    expect((await new ServerGame(rpc, tmpDir()).refresh()).ok).toBe(false);
  });
});

describe('뽑기', () => {
  it('동물 뽑기: 서버 결과를 돌려주고 상태(뽑기권·천장)를 갱신한다', async () => {
    const { rpc } = fakeRpc({ gacha_pull: () => ok({ species_id: 'fox', rarity: 'common', tickets: 9, pet_id: 'x' }) }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    await g.refresh();
    expect(await g.pullSpecies()).toEqual({ ok: true, result: { speciesId: 'fox', rarity: 'common', tickets: 9, petId: 'x' } });
    expect(g.state?.tickets).toBe(9);
    expect(g.state?.pets.some((p) => p.id === 'x' && p.speciesId === 'fox')).toBe(true); // 새 개체가 상태에 들어온다
    expect(g.state?.pity).toBe(8);
  });

  it('히든이 나오면 천장이 0 으로 돌아간다', async () => {
    const { rpc } = fakeRpc({ gacha_pull: () => ok({ species_id: 'dragon', rarity: 'hidden', tickets: 3 }) }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    await g.refresh();
    await g.pullSpecies();
    expect(g.state?.pity).toBe(0);
  });

  it('뽑기권이 모자라면 읽기 쉬운 문구로 거절된다', async () => {
    const { rpc } = fakeRpc({ gacha_pull: () => fail('insufficient_tickets') }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    expect(await g.pullSpecies()).toEqual({ ok: false, message: '뽑기권이 모자라요' });
  });

  it('연결이 안 되면 뽑지 않고 안내한다(로컬로 대신 뽑지 않는다)', async () => {
    const { rpc } = fakeRpc({ gacha_pull: () => fail('fetch failed') });
    const r = await new ServerGame(rpc, tmpDir()).pullSpecies();
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain('인터넷');
  });

  it('꾸미기 뽑기 결과를 상태에 더한다', async () => {
    const { rpc } = fakeRpc({ gacha_cosmetic: () => ok({ kind: 'accessory', item_id: 'halo', tickets: 13 }) }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    await g.refresh();
    expect(await g.pullCosmetic()).toEqual({ ok: true, result: { kind: 'accessory', itemId: 'halo', tickets: 13 } });
    expect(g.state?.accessories).toEqual(['crown', 'halo']);
  });
});

describe('뽑기권 획득 대기열', () => {
  const grant = { kind: 'care', amount: 1, key: 'care:3' } as const;

  it('서버가 받아 주면 뽑기권을 갱신하고 대기열에 남기지 않는다', async () => {
    const { rpc } = fakeRpc({ grant_tickets: () => ok({ granted: 1, tickets: 16 }) }, profileTables);
    const dir = tmpDir();
    const g = new ServerGame(rpc, dir);
    await g.refresh();
    expect(await g.grant(grant)).toEqual({ granted: 1, tickets: 16 });
    expect(g.state?.tickets).toBe(16);
    expect(g.pendingCount).toBe(0);
  });

  it('연결이 안 되면 대기열에 두고(파일에도 저장), 같은 열쇠는 한 번만 둔다', async () => {
    const { rpc } = fakeRpc({ grant_tickets: () => fail('fetch failed') });
    const dir = tmpDir();
    const g = new ServerGame(rpc, dir);
    expect(await g.grant(grant)).toBeNull();
    expect(await g.grant(grant)).toBeNull();
    expect(g.pendingCount).toBe(1);
    expect(new ServerGame(rpc, dir).pendingCount).toBe(1); // 앱을 다시 켜도 남아 있다
  });

  it('서버가 거절(상한·잘못된 요청)하면 대기열에 두지 않는다', async () => {
    const { rpc } = fakeRpc({ grant_tickets: () => fail('invalid_grant') });
    const g = new ServerGame(rpc, tmpDir());
    expect(await g.grant(grant)).toBeNull();
    expect(g.pendingCount).toBe(0);
  });

  it('연결이 돌아오면 대기열을 보내고 합계를 알려 준다', async () => {
    let online = false;
    const { rpc } = fakeRpc({ grant_tickets: () => (online ? ok({ granted: 1, tickets: 20 }) : fail('fetch failed')) }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    await g.grant({ kind: 'care', amount: 1, key: 'care:1' });
    await g.grant({ kind: 'care', amount: 1, key: 'care:2' });
    expect(g.pendingCount).toBe(2);
    expect(await g.flushPending()).toEqual({ granted: 0, tickets: null }); // 아직 오프라인: 그대로 남김
    expect(g.pendingCount).toBe(2);
    online = true;
    expect(await g.flushPending()).toEqual({ granted: 2, tickets: 20 });
    expect(g.pendingCount).toBe(0);
  });

  it('출석은 서버가 정한 양을 돌려준다', async () => {
    const { rpc } = fakeRpc({ claim_daily_ticket: () => ok({ granted: 1, tickets: 4 }) });
    expect(await new ServerGame(rpc, tmpDir()).claimDaily()).toEqual({ granted: 1, tickets: 4 });
  });
});

describe('프로필 카드 값 올리기', () => {
  it('값을 set_card_extras 로 보내고 성공 여부를 돌려준다', async () => {
    const { rpc, calls } = fakeRpc({ set_card_extras: () => ok(null) });
    const extras = { variant: 'pastel', accessory: 'crown', streak: 3 };
    expect(await new ServerGame(rpc, tmpDir()).pushCardExtras(extras)).toBe(true);
    expect(calls).toEqual([{ fn: 'set_card_extras', args: { p_extras: extras } }]);
    expect(await new ServerGame(fakeRpc({ set_card_extras: () => fail('boom') }).rpc, tmpDir()).pushCardExtras(extras)).toBe(false);
  });
});

describe('내 판매 조회', () => {
  const sale = { listing_id: 'l1', price: 40, species_id: 'cat', species_name: '고양이', level: 3, buyer_login: 'kim', sold_at: '2026-11-27T10:00:00Z' };

  it('since 이후 팔린 건을 서버에 묻고 그대로 돌려준다', async () => {
    const { rpc, calls } = fakeRpc({ my_sales: () => ok([sale]) });
    expect(await new ServerGame(rpc, tmpDir()).mySales('2026-11-27T09:00:00Z')).toEqual([sale]);
    expect(calls).toEqual([{ fn: 'my_sales', args: { p_since: '2026-11-27T09:00:00Z' } }]);
  });

  it('서버 오류이거나 모양이 이상하면 null', async () => {
    expect(await new ServerGame(fakeRpc({ my_sales: () => fail('boom') }).rpc, tmpDir()).mySales('x')).toBeNull();
    expect(await new ServerGame(fakeRpc({ my_sales: () => ok({ not: 'array' }) }).rpc, tmpDir()).mySales('x')).toBeNull();
  });
});

describe('배움 보고(게임머니)', () => {
  it('이벤트를 서버에 보내고 서버가 인정한 만큼만 반영한다', async () => {
    const calls: unknown[] = [];
    const { rpc } = fakeRpc({ report_learning: (args) => { calls.push(args); return ok({ granted: 15, coins: 245 }); } }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    await g.refresh();
    const events = [{ id: 'a', kind: 'confirm' as const }, { id: 'b', kind: 'quiz_bonus' as const }];
    expect(await g.reportLearning(events)).toEqual({ granted: 15, coins: 245 });
    expect(calls).toEqual([{ p_events: events }]);
    expect(g.state?.coins).toBe(245);
  });

  it('보낼 것이 없거나 서버 오류면 아무것도 바꾸지 않고 null', async () => {
    const { rpc, calls } = fakeRpc({ report_learning: () => fail('invalid_events') }, profileTables);
    const g = new ServerGame(rpc, tmpDir());
    await g.refresh();
    expect(await g.reportLearning([])).toBeNull();
    expect(calls.some((c) => c.fn === 'report_learning')).toBe(false);
    expect(await g.reportLearning([{ id: 'a', kind: 'tip' }])).toBeNull();
    expect(g.state?.coins).toBe(230);
  });
});

describe('GitHub 기여 동기화', () => {
  it('서버가 알려 준 만큼만 반영하고, 준비되지 않았거나 닿지 않으면 null', async () => {
    const calls: string[] = [];
    const base = fakeRpc({}, profileTables).rpc;
    const g = new ServerGame({ ...base, invoke: async <T,>(n: string) => { calls.push(n); return ok({ granted: 12, coins: 342 }) as RpcResult<T>; } }, tmpDir());
    await g.refresh();
    expect(await g.syncCommits()).toEqual({ granted: 12, coins: 342 });
    expect(calls).toEqual(['commits']);
    expect(g.state?.coins).toBe(342);
    expect(await new ServerGame({ ...base, invoke: async <T,>() => fail('not_configured') as RpcResult<T> }, tmpDir()).syncCommits()).toBeNull();
    expect(await new ServerGame(base, tmpDir()).syncCommits()).toBeNull();
  });

  it('준비 안 된 서버 오류는 알아듣게 바꾼다', () => {
    expect(friendlyError('not_configured')).toMatch(/준비되지/);
  });
});

describe('컬렉션에 반영', () => {
  const now = 1_700_000_000_000;
  const local = () => startCollection(createPet('rabbit', now), now, '', 'r-1');
  const sp = (id: string, speciesId: string, xp: number, extra: Partial<ServerPet> = {}): ServerPet => ({ id, speciesId, xp, locked: false, name: '', createdAt: 0, ...extra });
  const state: ServerState = {
    tickets: 15,
    coins: 0,
    imported: false,
    pity: 7,
    equippedSpecies: 'dragon',
    equippedPetId: 'p2',
    pets: [sp('p1', 'cat', 250), sp('p2', 'dragon', 40)],
    species: { cat: 250, dragon: 40 },
    accessories: ['crown', 'laser'],
    variants: ['pastel'],
  };

  it('서버의 뽑기권·천장·동물·꾸미기를 덮어쓰되 로컬 동물과 지금 키우는 동물은 지우지 않는다', () => {
    const c = mirrorCollection(local(), state, now);
    expect(c.tickets).toBe(15);
    expect(c.sinceHidden).toBe(7);
    expect(ownedIds(c)).toEqual(['rabbit', 'cat', 'dragon']); // 도감 순서
    expect(c.pets['p1']?.pet.xp).toBe(250);
    expect(c.active).toBe('r-1');
    expect(c.accessories).toEqual(['crown']); // 모르는 꾸미기(laser)는 버린다
    expect(c.variants).toEqual(['pastel']);
  });

  it('이미 가져온 계정은 서버가 기준이다: 경매장에서 판 동물은 사라지고 키우던 동물이 없어지면 서버의 장착 동물로 바뀐다', () => {
    const c = mirrorCollection(local(), { ...state, imported: true }, now);
    expect(Object.keys(c.pets).sort()).toEqual(['p1', 'p2']);
    expect(c.active).toBe('p2');
  });

  it('아직 서버로 가져오지 않은 계정은 서버에 동물이 없어도 로컬 동물을 지우지 않는다', () => {
    const c = mirrorCollection(local(), { ...state, imported: false, pets: [], species: {} }, now);
    expect(Object.keys(c.pets)).toEqual(['r-1']);
  });

  it('가져온 계정은 서버에 동물이 하나도 없으면(마지막 한 마리까지 판 경우) 로컬 동물을 모두 지우고 키우는 동물은 비운다, 도감에는 남는다', () => {
    const c = mirrorCollection(local(), { ...state, imported: true, equippedPetId: null, equippedSpecies: null, pets: [], species: {} }, now);
    expect(c.pets).toEqual({});
    expect(c.active).toBe('');
    expect(c.seen).toEqual({ rabbit: expect.any(Number) });
  });

  it('도감: 동물이 사라져도 기록은 남고, 서버가 알려 준 기록(다른 PC 에서 판 동물)과 합쳐지며 경험치는 높은 쪽이다', () => {
    const c1 = mirrorCollection(local(), { ...state, imported: true, pets: [sp('p1', 'cat', 250)], species: { cat: 250 }, seen: { dragon: 900, cat: 100 } }, now);
    expect(Object.keys(c1.pets)).toEqual(['p1']); // 토끼는 서버에 없어서 지워진다
    expect(c1.seen).toMatchObject({ rabbit: expect.any(Number), cat: 250, dragon: 900 });
    const c2 = mirrorCollection(c1, { ...state, imported: true, pets: [sp('p1', 'cat', 250)], species: { cat: 250 }, seen: {} }, now);
    expect(c2.seen).toMatchObject({ rabbit: expect.any(Number), cat: 250, dragon: 900 }); // 서버 기록이 비어도 줄지 않는다
  });

  it('가진 동물이 하나도 없다가 새로 뽑으면 그 동물이 키우는 동물이 된다', () => {
    const empty = { ...mirrorCollection(local(), { ...state, imported: true, equippedPetId: null, equippedSpecies: null, pets: [], species: {} }, now), tickets: 3 };
    const r = applyServerPull(empty, { speciesId: 'cat', rarity: 'common', tickets: 0, petId: 'srv-1' }, now);
    expect(r?.collection.active).toBe('srv-1');
    expect(r?.isNew).toBe(true);
  });

  it('같은 id 의 동물은 서버 경험치가 더 높을 때만 올리고, 잠금은 서버 값을 따른다', () => {
    const c0 = mirrorCollection(local(), { ...state, pets: [sp('r-1', 'rabbit', 500, { locked: true })] }, now);
    expect(c0.pets['r-1']?.pet.xp).toBe(500);
    expect(c0.pets['r-1']?.locked).toBe(true);
    const again = mirrorCollection(c0, { ...state, pets: [sp('r-1', 'rabbit', 100)] }, now);
    expect(again.pets['r-1']?.pet.xp).toBe(500);
    expect(again.pets['r-1']?.locked).toBe(false);
  });

  it('닉네임: 이 PC 에 이름이 있으면 그것을 두고, 없으면 서버 이름을 받는다', () => {
    const named = { ...local(), pets: { 'r-1': { ...local().pets['r-1']!, name: '토순이' } } };
    expect(mirrorCollection(named, { ...state, pets: [sp('r-1', 'rabbit', 0, { name: '서버이름' })] }, now).pets['r-1']?.name).toBe('토순이');
    expect(mirrorCollection(local(), { ...state, pets: [sp('r-1', 'rabbit', 0, { name: '서버이름' })] }, now).pets['r-1']?.name).toBe('서버이름');
    // 서버에만 있는 동물도 이름을 가져온다
    expect(mirrorCollection(local(), { ...state, pets: [sp('p9', 'owl', 20, { name: '부엉' })] }, now).pets['p9']?.name).toBe('부엉');
  });

  it('옛 저장에서 풀어 낸 동물(legacy:…)은 같은 종의 서버 동물과 짝이 되어 서버 id 를 이어받고, 경험치 높은 쪽이 대표와 짝이다', () => {
    const old = sanitizeCollection(
      { owned: { cat: { pet: { speciesId: 'cat', xp: 640, hunger: 70, happiness: 60, lastTickAt: 5 }, name: '나비', count: 3, obtainedAt: 100, rewardedLevel: 8 } }, active: 'cat', tickets: 1 },
      ACCESSORIES,
      VARIANTS,
    )!;
    expect(Object.keys(old.pets).sort()).toEqual(['legacy:cat:1', 'legacy:cat:2', 'legacy:cat:3']);
    const server: ServerState = {
      ...state,
      imported: true,
      equippedPetId: 'c-main',
      equippedSpecies: 'cat',
      pets: [sp('c-b', 'cat', 20, { createdAt: 3 }), sp('c-main', 'cat', 250, { createdAt: 2 }), sp('c-c', 'cat', 20, { createdAt: 4 })],
      species: { cat: 250 },
    };
    const c = mirrorCollection(old, server, now);
    expect(Object.keys(c.pets).sort()).toEqual(['c-b', 'c-c', 'c-main']);
    expect(c.pets['c-main']!.name).toBe('나비'); // 대표(키우는 동물)가 옛 첫 마리의 이름·상태를 이어받는다
    expect(c.pets['c-main']!.pet.xp).toBe(640); // 로컬이 더 높으면 유지
    expect(c.pets['c-main']!.rewardedLevel).toBe(8);
    expect(c.active).toBe('c-main'); // 키우던 동물이 서버 id 로 바뀌어도 계속 키운다
    expect(c.pets['c-b']!.name).toBe('');
  });

  it('서버에 마리 수가 더 많으면 모자란 만큼 새로 만든다', () => {
    const c = mirrorCollection(local(), { ...state, imported: false, pets: [sp('p1', 'cat', 250), sp('p5', 'cat', 20), sp('p6', 'cat', 20)] }, now);
    expect(speciesCount(c, 'cat')).toBe(3);
    expect(c.pets['p5']!.pet.xp).toBe(20);
  });

  it('서버 뽑기: 서버가 알려 준 id 로 새 개체가 생기고, 같은 동물이 또 나와도 별개의 개체다(경험치 보너스 없음)', () => {
    const first = applyServerPull(local(), { speciesId: 'cat', rarity: 'common', tickets: 9, petId: 'n1' }, now)!;
    expect(first).toMatchObject({ isNew: true, count: 1, hidden: false, petId: 'n1' });
    expect(first.collection.tickets).toBe(9);
    expect(first.collection.pulls).toBe(1);
    expect(first.collection.sinceHidden).toBe(1);
    const dupe = applyServerPull(first.collection, { speciesId: 'cat', rarity: 'common', tickets: 6, petId: 'n2' }, now)!;
    expect(dupe).toMatchObject({ isNew: false, count: 2, petId: 'n2' });
    expect(dupe.collection.pets['n1']?.pet.xp).toBe(first.collection.pets['n1']?.pet.xp);
    expect(dupe.collection.pets['n2']?.pet.xp).toBe(first.collection.pets['n1']?.pet.xp);
  });

  it('히든이 나오면 천장이 0, 모르는 종은 무시한다', () => {
    const c = { ...local(), sinceHidden: 20 };
    expect(applyServerPull(c, { speciesId: 'dragon', rarity: 'hidden', tickets: 3, petId: 'h1' }, now)?.collection.sinceHidden).toBe(0);
    expect(applyServerPull(c, { speciesId: 'alien', rarity: 'common', tickets: 3, petId: 'a1' }, now)).toBeNull();
  });
});

describe('friendlyError', () => {
  it('서버 코드를 사용자 문구로 바꾼다', () => {
    expect(friendlyError('insufficient_tickets')).toBe('뽑기권이 모자라요');
    expect(friendlyError('all_collected')).toContain('모두 모았어요');
    expect(friendlyError('TypeError: fetch failed')).toContain('인터넷');
    expect(friendlyError('weird')).toContain('weird');
  });
});

describe('ServerGame 일일 미션·동행', () => {
  const state = { pet: 1, care: 0, learn: 0, social: 0, goals: { pet: 3, care: 5, learn: 1, social: 1 }, completed: false, streak: 0, reward: 0 };

  it('미션 현황과 진행 보고를 서버 함수로 부르고, 오류면 null 을 돌려준다', async () => {
    const { rpc, calls } = fakeRpc({ mission_state: () => ok(state), mission_report: () => ok({ ...state, pet: 2 }) });
    const g = new ServerGame(rpc, tmpDir());
    expect(await g.missionState()).toMatchObject({ pet: 1 });
    expect(await g.missionReport('pet')).toMatchObject({ pet: 2 });
    expect(calls.find((c) => c.fn === 'mission_report')?.args).toEqual({ p_kind: 'pet' });
    const bad = new ServerGame(fakeRpc({ mission_state: () => fail('x'), mission_report: () => fail('x') }).rpc, tmpDir());
    expect(await bad.missionState()).toBeNull();
    expect(await bad.missionReport('care')).toBeNull();
  });

  it('친구 소식: since 를 넘겨 부르고 오류면 null', async () => {
    const { rpc, calls } = fakeRpc({ friend_highlights: () => ok([{ login: 'kim', kind: 'pet', item_id: '', rarity: 'legend', at: '2026-01-01T00:00:00Z' }]) });
    expect(await new ServerGame(rpc, tmpDir()).friendHighlights('2025-01-01T00:00:00Z')).toHaveLength(1);
    expect(calls[0]?.args).toEqual({ p_since: '2025-01-01T00:00:00Z' });
    expect(await new ServerGame(fakeRpc({ friend_highlights: () => fail('x') }).rpc, tmpDir()).friendHighlights('x')).toBeNull();
  });

  it('동행: 고르기·현황·틱·몫 가져오기', async () => {
    const { rpc } = fakeRpc({
      set_companion: () => ok(null),
      companion_current: () => ok([{ friendship_id: 'f', friend_id: 'u', login: 'kim', species_id: 'cat', pet_xp: 10, friend_level: 2 }]),
      companion_tick: () => ok({ granted: true, pet_xp: 6 }),
      companion_claim: () => ok(12),
    });
    const g = new ServerGame(rpc, tmpDir());
    expect((await g.setCompanion('f')).ok).toBe(true);
    expect(await g.companionCurrent()).toMatchObject({ login: 'kim' });
    expect(await g.companionTick()).toMatchObject({ granted: true });
    expect(await g.companionClaim()).toBe(12);
    const bad = new ServerGame(fakeRpc({ set_companion: () => fail('not_found'), companion_claim: () => fail('x') }).rpc, tmpDir());
    expect((await bad.setCompanion('f')).ok).toBe(false);
    expect(await bad.companionClaim()).toBe(0);
  });
});

describe('조합과 먹이기 서버 호출', () => {
  const game = (handlers: Record<string, (args?: Record<string, unknown>) => RpcResult<unknown>>) => {
    const f = fakeRpc(handlers);
    return { g: new ServerGame(f.rpc, tmpDir(), '0.21.1'), calls: f.calls };
  };

  it('동물 조합은 3마리 id 를 보내고 결과를 그대로 돌려준다', async () => {
    const res = { success: true, tier: 'rare', next: 'special', chance: 0.4, fails: 0, pet_id: 'n1', species_id: 'panda', rarity: 'special' };
    const { g, calls } = game({ pet_fuse: () => ok(res) });
    expect(await g.fusePets(['a', 'b', 'c'])).toEqual({ ok: true, result: res });
    expect(calls[0]).toMatchObject({ fn: 'pet_fuse', args: { p_pets: ['a', 'b', 'c'] } });
  });

  it('꾸미기 조합은 kind·item_id 로 보낸다', async () => {
    const { g, calls } = game({ cosmetic_fuse: () => ok({ success: false, tier: 'common', next: 'uncommon', chance: 0.8, fails: 1 }) });
    const r = await g.fuseCosmetics([{ kind: 'accessory', item_id: 'ribbon' }, { kind: 'accessory', item_id: 'cap' }, { kind: 'variant', item_id: 'pastel' }]);
    expect(r).toMatchObject({ ok: true, result: { success: false, fails: 1 } });
    expect(calls[0]!.args).toMatchObject({ p_items: [{ kind: 'accessory', item_id: 'ribbon' }, { kind: 'accessory', item_id: 'cap' }, { kind: 'variant', item_id: 'pastel' }] });
    expect(calls[0]!.args).toHaveProperty('p_client_version'); // 서버가 앱 버전이 그릴 수 있는 팩만 결과로 쓴다
  });

  it('먹이기는 대상과 먹이 id 를 보내고 서버가 정한 경험치를 돌려준다', async () => {
    const { g, calls } = game({ pet_feed: () => ok({ target_xp: 1040, gained: 940, eaten: 3 }) });
    expect(await g.feedPet('t', ['a', 'b', 'c'])).toEqual({ ok: true, result: { target_xp: 1040, gained: 940, eaten: 3 } });
    expect(calls[0]).toMatchObject({ fn: 'pet_feed', args: { p_target: 't', p_food: ['a', 'b', 'c'] } });
  });

  it('쓰면 대상과 개수를 보내고 남은 수를 상태에 반영하며, 모자라면 안내한다', async () => {
    const { g, calls } = game({ use_xp_coupon: () => ok({ target_xp: 330, gained: 300, used: 3, xp_coupons: 2 }) });
    expect(await g.useXpCoupon('t', 3)).toEqual({ ok: true, result: { target_xp: 330, gained: 300, used: 3, xp_coupons: 2 } });
    expect(calls[0]).toMatchObject({ fn: 'use_xp_coupon', args: { p_target: 't', p_count: 3 } });
    const bad = game({ use_xp_coupon: () => fail('insufficient_coupons') });
    expect(await bad.g.useXpCoupon('t', 9)).toMatchObject({ ok: false, message: expect.stringContaining('모자라') });
  });

  it('조합 현황은 서버에 함수가 없으면 null 이다', async () => {
    expect(await game({}).g.fusionState()).toBeNull();
    const rows = [{ kind: 'pet', tier: 'common', chance: 0.8, fails: 0 }];
    expect(await game({ fusion_state: () => ok(rows) }).g.fusionState()).toEqual(rows);
  });

  it('서버가 거절하면 알아듣는 문구로 바꾼다', async () => {
    const cases: Array<[string, RegExp]> = [
      ['need_three', /3개/],
      ['mixed_rarity', /같은 등급/],
      ['max_rarity', /더 올릴 수 없/],
      ['tier_complete', /이미 다 모았/],
      ['pet_active', /키우는 동물/],
      ['pet_locked', /잠근/],
      ['pet_is_listed', /경매장/],
      ['not_tradable', /업적/],
      ['bad_food', /1~20마리/],
    ];
    for (const [code, re] of cases) expect(friendlyError(code), code).toMatch(re);
    const { g } = game({ pet_fuse: () => fail('mixed_rarity'), pet_feed: () => fail('pet_locked') });
    expect(await g.fusePets(['a', 'b', 'c'])).toMatchObject({ ok: false, message: expect.stringContaining('같은 등급') });
    expect(await g.feedPet('t', ['a'])).toMatchObject({ ok: false, message: expect.stringContaining('잠근') });
  });
});

describe('펫 맡아주기 서버 호출', () => {
  const game = (handlers: Record<string, (args?: Record<string, unknown>) => RpcResult<unknown>>) => {
    const f = fakeRpc(handlers);
    return { g: new ServerGame(f.rpc, tmpDir(), '0.20.11'), calls: f.calls };
  };

  it('내 맡김 목록을 읽고, 모양이 이상한 줄은 버리며, 서버에 함수가 없으면 null 이다', async () => {
    const { g } = game({ my_sittings: () => ok([{ id: 'a', status: 'active', role: 'sitter', initiator: 'owner', care_count: 2, owner_login: 'kim' }, { id: 'b', status: 'nope' }]) });
    expect((await g.sittings())?.map((s) => s.id)).toEqual(['a']);
    const none = game({});
    expect(await none.g.sittings()).toBeNull();
  });

  it('요청은 부탁(owner)일 때만 펫 상태를 보내고, 제안(sitter)일 때는 보내지 않는다', async () => {
    const { g, calls } = game({ sitting_request: () => ok({ id: 'x', status: 'requested' }) });
    const state = { hunger: 50, happiness: 50, clean: 50, xp: 100, species_id: 'cat' };
    expect((await g.sittingRequest('f1', 'owner', state)).ok).toBe(true);
    await g.sittingRequest('f1', 'sitter', state);
    expect(calls[0]!.args).toMatchObject({ p_friendship: 'f1', p_as: 'owner', p_state: state });
    expect(calls[1]!.args).toMatchObject({ p_as: 'sitter', p_state: null });
    // 서버가 옛 앱을 거르도록 앱 버전을 함께 보낸다
    expect(calls[0]!.args).toMatchObject({ p_client_version: '0.20.11' });
  });

  it('옛 앱 거절과 맡긴 펫 보호 오류는 알아볼 수 있는 문구로 바뀐다', async () => {
    expect(sittingError('client_outdated')).toMatch(/업데이트/);
    expect(sittingError('pet_away')).toMatch(/맡겨 둔/);
    expect(friendlyError('pet_away')).toMatch(/맡겨 둔/);
  });

  it('수락할 때 보낸 상태가 서버 호출에 실린다', async () => {
    const { g, calls } = game({ sitting_respond: () => ok({ id: 'x', status: 'active' }) });
    await g.sittingRespond('x', true, { hunger: 1 });
    await g.sittingRespond('x', false);
    expect(calls[0]!.args).toMatchObject({ p_id: 'x', p_accept: true, p_state: { hunger: 1 } });
    expect(calls[1]!.args).toMatchObject({ p_accept: false, p_state: null, p_client_version: '0.20.11' });
  });

  it('돌보기 결과(돌보미 경험치·친밀도)를 data 로 돌려준다', async () => {
    const { g } = game({ sitting_care: () => ok({ ok: true, sitter_xp: 3, friend: { granted: 2, level: 1 } }) });
    const r = await g.sittingCare('x', 'feed');
    expect(r.ok).toBe(true);
    expect((r.data as { sitter_xp: number }).sitter_xp).toBe(3);
  });

  it('보상을 받으면 뽑기권을 서버 기준으로 바꾸고 true, 못 받으면 false', async () => {
    const { g } = game({ sitting_reward_claim: () => ok({ paid: true, tickets: 9 }) });
    expect(await g.sittingRewardClaim('x')).toBe(true);
    expect(await game({ sitting_reward_claim: () => ok({ paid: false, tickets: 3 }) }).g.sittingRewardClaim('x')).toBe(false);
    expect(await game({ sitting_reward_claim: () => fail('boom') }).g.sittingRewardClaim('x')).toBe(false);
  });

  it('주인 앱이 받았다고 알리면 first 를 돌려주고(처음 한 번만 true), 서버에 닿지 않으면 null 이다', async () => {
    const { g } = game({ sitting_ack: () => ok({ first: true, sitting: {} }) });
    expect(await g.sittingAck('x')).toEqual({ first: true });
    expect(await game({ sitting_ack: () => ok({ first: false, sitting: {} }) }).g.sittingAck('x')).toEqual({ first: false });
    expect(await game({ sitting_ack: () => fail('fetch failed') }).g.sittingAck('x')).toBeNull();
  });

  it('요청 중인 펫 상태를 최신으로 고쳐 보내고, 실패하면 false 다', async () => {
    const { g, calls } = game({ sitting_state_push: () => ok({ id: 'x' }) });
    expect(await g.sittingStatePush('x', { hunger: 60 })).toBe(true);
    expect(calls[0]!.args).toMatchObject({ p_id: 'x', p_state: { hunger: 60 } });
    expect(await game({ sitting_state_push: () => fail('not_requested') }).g.sittingStatePush('x', {})).toBe(false);
  });

  it('서버 오류 코드를 친구 찾기와 헷갈리지 않는 쉬운 말로 바꾼다', () => {
    expect(sittingError('not_found')).toBe('맡김 기록을 찾지 못했어요'); // 친구 찾기의 not_found 문구가 아니다
    expect(sittingError('already_sitting')).toContain('이미 맡기는 중');
    expect(sittingError('care_too_fast')).toContain('조금 있다가');
    expect(sittingError('egg_not_allowed')).toContain('알');
    expect(sittingError('sitter_limit')).toContain('세 마리');
    expect(sittingError('function public.my_sittings() does not exist')).toContain('아직 맡아주기를 지원하지 않아요');
    expect(sittingError('fetch failed')).toBe(friendlyError('fetch failed'));
  });

  it('실패하면 오류 글과 함께 ok=false 다', async () => {
    const { g } = game({ sitting_cancel: () => fail('not_requested') });
    expect(await g.sittingCancel('x')).toMatchObject({ ok: false, message: '이미 답했거나 만료된 요청이에요' });
  });
});

describe('경험치 먹이(쿠폰)', () => {
  it('기여 동기화 결과의 쿠폰 수를 상태에 반영한다', async () => {
    const base = fakeRpc({}, profileTables).rpc;
    const g = new ServerGame({ ...base, invoke: async <T,>() => ok({ granted: 10, coins: 120, coupons: 1, xp_coupons: 4 }) as RpcResult<T> }, tmpDir());
    await g.refresh();
    expect((await g.syncCommits())?.coupons).toBe(1);
    expect(g.state?.xpCoupons).toBe(4);
  });

});
