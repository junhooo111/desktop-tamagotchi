import { describe, expect, it } from 'vitest';
import { FRAME_NAMES } from './art/frames.js';
import { buildCollectionView, startCollection } from './collection.js';
import { createPet } from './pet.js';
import { MAX_HOLD, MIN_HOLD, PORTRAIT_STATES, bounceOffset, pickHold, pickState, portraitFrame, statesFor } from './portrait.js';

describe('목록 초상화 움직임', () => {
  it('모든 상태·틱의 프레임 이름이 실제 프레임 이름이다', () => {
    for (const s of PORTRAIT_STATES) for (let t = 0; t < 6; t++) expect(FRAME_NAMES).toContain(portraitFrame(s, t));
  });

  it('상태별로 알맞은 그림을 쓰고, 자는 모습은 두 틱마다 바뀐다', () => {
    expect([portraitFrame('eat', 0), portraitFrame('eat', 1)]).toEqual(['eatA', 'eatB']);
    expect([portraitFrame('idle', 0), portraitFrame('sit', 0), portraitFrame('play', 1)]).toEqual(['idleA', 'sitA', 'happyB']);
    expect([0, 1, 2, 3, 4].map((t) => portraitFrame('sleep', t))).toEqual(['sleepA', 'sleepA', 'sleepB', 'sleepB', 'sleepA']);
  });

  it('상태를 고르면 지금 상태는 빼고, 난수 구간마다 모든 상태가 나올 수 있다', () => {
    expect(pickState(() => 0)).toBe('idle');
    expect(pickState(() => 0, 'idle')).toBe('sit');
    expect(pickState(() => 0.999999)).toBe('play');
    const seen = new Set(Array.from({ length: 200 }, (_, i) => pickState(() => i / 200)));
    expect([...seen].sort()).toEqual([...PORTRAIT_STATES].sort());
    for (let i = 0; i < 50; i++) expect(pickState(() => i / 50, 'sleep')).not.toBe('sleep');
  });

  it('머무는 시간은 정해진 범위 안이다', () => {
    expect(pickHold(() => 0)).toBe(MIN_HOLD);
    expect(pickHold(() => 0.999999)).toBe(MAX_HOLD);
  });

  it('놀 때만 위아래로 통통 뛴다', () => {
    expect([0, 1, 2, 3].map((t) => bounceOffset('play', t))).toEqual([0, -1, 0, -1]);
    expect(bounceOffset('sleep', 1)).toBe(0);
  });

  it('알은 움직이지 않고, 나머지 단계는 모든 행동을 한다', () => {
    expect(statesFor('egg')).toEqual(['idle']);
    expect(statesFor('baby')).toEqual(PORTRAIT_STATES);
  });

  it('목록 보기에 개체의 꾸미기가 담긴다(없으면 아무것도 안 입은 모습)', () => {
    const c = startCollection({ ...createPet('cat', 1), xp: 300 }, 1);
    const id = c.active;
    const plain = buildCollectionView(c, 0).pets.find((p) => p.petId === id)!;
    expect(plain.look).toEqual({ variant: 'default', accessory: 'none', neck: 'none', effect: 'none', prop: 'none' });
    const dressed = { ...c, pets: { ...c.pets, [id]: { ...c.pets[id]!, look: { variant: 'pastel', accessory: 'crown', neck: 'bell', effect: 'snow', prop: 'xmastree' } } } } as typeof c;
    expect(buildCollectionView(dressed, 0).pets.find((p) => p.petId === id)!.look.accessory).toBe('crown');
  });
});
