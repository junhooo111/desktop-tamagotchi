import { describe, expect, it, vi } from 'vitest';
import { createMissions } from './missions.js';
import type { MissionState, ServerGame } from './server-game.js';

const base: MissionState = { pet: 1, care: 5, learn: 1, social: 0, goals: { pet: 3, care: 5, learn: 1, social: 1 }, completed: false, streak: 0, reward: 0 };

function setup(game: Partial<ServerGame>, on = true) {
  const said: string[] = [];
  const applied = vi.fn();
  const m = createMissions({ game: () => game as ServerGame, serverOn: () => on, say: (t) => said.push(t), L: (ko) => ko, applyServerState: applied });
  return { m, said, applied };
}

describe('missions', () => {
  it('불러오기 전에는 안내 한 줄만, 불러온 뒤에는 진행과 채운 수를 보여 준다', async () => {
    const { m } = setup({ missionState: vi.fn().mockResolvedValue(base) } as never);
    expect(m.doneCount()).toBeNull();
    expect(m.menuItems()).toHaveLength(1);
    await m.load();
    expect(m.doneCount()).toBe(2); // 돌봄·지식
    const items = m.menuItems();
    expect(items.find((i) => i.id === 'mission:pet')?.hint).toBe('1/3');
    expect(items.find((i) => i.id === 'mission:care')?.hint).toBe('✓');
  });

  it('보상이 있으면 서버 상태를 반영하고 말해 주며, 없으면 조용하다', async () => {
    const missionReport = vi.fn().mockResolvedValueOnce({ ...base, reward: 0 }).mockResolvedValueOnce({ ...base, completed: true, reward: 2, streak: 3 });
    const { m, said, applied } = setup({ missionReport, refresh: vi.fn().mockResolvedValue({ ok: true }) } as never);
    await m.report('pet');
    expect(said).toEqual([]);
    await m.report('social');
    expect(applied).toHaveBeenCalledTimes(1);
    expect(said[0]).toContain('+2장');
    expect(said[0]).toContain('연속 3일');
  });

  it('서버를 안 쓰거나 서버가 실패하면 아무 일도 없다', async () => {
    const off = setup({ missionReport: vi.fn() } as never, false);
    await off.m.report('pet');
    expect(off.said).toEqual([]);
    const bad = setup({ missionReport: vi.fn().mockResolvedValue(null), missionState: vi.fn().mockResolvedValue(null) } as never);
    await bad.m.report('pet');
    await bad.m.load();
    expect(bad.m.doneCount()).toBeNull();
  });
});
