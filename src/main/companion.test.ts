import { describe, expect, it, vi } from 'vitest';
import { companionLook, createCompanion } from './companion.js';
import type { CompanionInfo, ServerGame } from './server-game.js';

const info: CompanionInfo = { friendship_id: 'f1', friend_id: 'u2', login: 'kim', species_id: 'cat', pet_xp: 200, friend_level: 2, extras: { variant: 'pastel', neck: 'scarf', prop: 'ball', accessory: 'bogus' } };

function setup(game: Partial<ServerGame>, opts: { on?: boolean; enabled?: boolean } = {}) {
  const said: string[] = [];
  const sendView = vi.fn();
  const gainPetXp = vi.fn().mockReturnValue('');
  const onTogether = vi.fn();
  const c = createCompanion({
    game: () => game as ServerGame,
    serverOn: () => opts.on ?? true,
    enabled: () => opts.enabled ?? true,
    sendView,
    gainPetXp,
    onTogether,
    say: (t) => said.push(t),
    L: (ko) => ko,
  });
  return { c, said, sendView, gainPetXp, onTogether };
}

describe('companionLook', () => {
  it('허용되는 값만 통과시키고 모르는 값은 버린다', () => {
    expect(companionLook(info.extras)).toEqual({ variant: 'pastel', neck: 'scarf', prop: 'ball' });
    expect(companionLook(null)).toEqual({});
    expect(companionLook({ prop: 'none', effect: 'zzz' })).toEqual({});
  });
});

describe('createCompanion', () => {
  it('읽어 오면 모습(종·단계·꾸밈)을 만들고, 바뀌면 화면을 다시 보낸다', async () => {
    const { c, sendView } = setup({ companionCurrent: vi.fn().mockResolvedValue(info) } as never);
    expect(c.view()).toBeUndefined();
    await c.refresh();
    expect(c.view()).toMatchObject({ speciesId: 'cat', stage: 'adult', variant: 'pastel', neck: 'scarf', prop: 'ball' });
    expect(c.friendshipId()).toBe('f1');
    expect(sendView).toHaveBeenCalledTimes(1);
    await c.refresh();
    expect(sendView).toHaveBeenCalledTimes(1); // 그대로면 다시 보내지 않는다
  });

  it('설정을 끄거나 서버를 안 쓰면 보이지 않는다', async () => {
    const off = setup({ companionCurrent: vi.fn().mockResolvedValue(info) } as never, { enabled: false });
    await off.c.refresh();
    expect(off.c.view()).toBeUndefined();
    expect(off.c.friendshipId()).toBeNull();
  });

  it('한 시간 보너스를 받으면 내 펫 경험치·미션이 오르고, 친구가 쌓아 준 몫도 합쳐 말해 준다', async () => {
    const game = { companionCurrent: vi.fn().mockResolvedValue(info), companionTick: vi.fn().mockResolvedValue({ granted: true, pet_xp: 6 }), companionClaim: vi.fn().mockResolvedValue(12) };
    const { c, said, gainPetXp, onTogether } = setup(game as never);
    await c.loop();
    expect(gainPetXp).toHaveBeenCalledWith(18);
    expect(onTogether).toHaveBeenCalledTimes(1);
    expect(said[0]).toContain('+18');
  });

  it('설정을 꺼도 친구가 쌓아 준 몫은 받고, 받을 게 없으면 조용하다', async () => {
    const game = { companionCurrent: vi.fn(), companionTick: vi.fn(), companionClaim: vi.fn().mockResolvedValue(6) };
    const a = setup(game as never, { enabled: false });
    await a.c.loop();
    expect(game.companionTick).not.toHaveBeenCalled();
    expect(a.gainPetXp).toHaveBeenCalledWith(6);
    const b = setup({ companionCurrent: vi.fn().mockResolvedValue(info), companionTick: vi.fn().mockResolvedValue({ granted: false, pet_xp: 0 }), companionClaim: vi.fn().mockResolvedValue(0) } as never);
    await b.c.loop();
    expect(b.said).toEqual([]);
    expect(b.gainPetXp).not.toHaveBeenCalled();
  });
});
