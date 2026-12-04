import { describe, expect, it } from 'vitest';
import {
  ALERT_MS,
  DIZZY_MS,
  GRAVITY,
  HANG_AFTER_MS,
  SPEED,
  canInspect,
  carry,
  clampToAreas,
  createBehavior,
  drop,
  callToSpot,
  endAlert,
  goInspect,
  pickSpot,
  react,
  REACT_MS,
  resize,
  step,
  trigger,
  wake,
  type BehaviorState,
  type Rect,
  type StepContext,
} from './behavior.js';

const SIZE = 48;
const screenA: Rect = { x: 0, y: 0, width: 1000, height: 800 };
const screenB: Rect = { x: 1000, y: 0, width: 1920, height: 1040 };

/** 정해 둔 값을 차례로 돌려주는 난수(다 쓰면 마지막 값 반복) */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)] ?? 0;
};

const ctxOf = (over: Partial<StepContext> = {}): StepContext => ({
  now: 10_000,
  dtMs: 33,
  areas: [screenA],
  size: SIZE,
  rng: () => 0.5,
  cursor: { x: 500, y: 400 },
  cursorIdleMs: 0,
  stage: 'adult',
  ...over,
});

const base = (over: Partial<BehaviorState> = {}): BehaviorState => ({
  ...createBehavior(100, 200, 0),
  until: 0,
  ...over,
});

describe('pickSpot', () => {
  it('모니터 안에 펫이 통째로 들어가는 위치만 고른다(난수가 1이어도)', () => {
    for (const r of [0, 0.5, 0.999, 1]) {
      const t = pickSpot([screenA], SIZE, () => r)!;
      expect(t.x + SIZE).toBeLessThanOrEqual(1000);
      expect(t.y + SIZE).toBeLessThanOrEqual(800);
      expect(t.x).toBeGreaterThanOrEqual(0);
    }
  });

  it('여러 모니터 중 하나를 골라 그 안에서 위치를 정하고, 없으면 null', () => {
    expect(pickSpot([screenA, screenB], SIZE, seq(0.99, 0, 0))).toEqual({ x: 1000, y: 0 });
    expect(pickSpot([], SIZE, () => 0.5)).toBeNull();
  });
});

describe('가만히 → 다음 행동', () => {
  it('쉬는 시간이 남아 있으면 그대로다', () => {
    const s = base({ until: 20_000 });
    expect(step(s, ctxOf())).toBe(s);
  });

  it.each([
    [0.1, 'walk'],
    [0.35, 'run'],
    [0.45, 'sit'],
    [0.55, 'doze'],
    [0.65, 'play'],
    [0.8, 'walk'], // 벽까지 걸어간다
    [0.95, 'idle'],
  ])('난수 %s 이면 %s 를 시작한다', (r, mode) => {
    const next = step(base(), ctxOf({ rng: () => r }));
    expect(next.mode).toBe(mode);
  });

  it('알은 걷거나 뛰어오를 뿐, 졸거나 달리거나 벽을 타지 않는다', () => {
    const modes = [0.1, 0.5, 0.65, 0.8, 0.95].map((r) => step(base(), ctxOf({ rng: () => r, stage: 'egg' })));
    expect(modes.map((s) => s.mode)).toEqual(['walk', 'walk', 'play', 'idle', 'idle']);
    expect(modes[2]?.play).toBe('hop');
  });
});

describe('걷기·뛰기', () => {
  const travel = (mode: 'walk' | 'run', over: Partial<BehaviorState> = {}) =>
    base({ mode, targetX: 400, targetY: 200, x: 100, y: 200, dir: 'right', ...over });

  it('속도만큼 목표로 다가가고 진행 방향을 본다', () => {
    const r = step(travel('walk', { targetX: 0 }), ctxOf({ dtMs: 1000 }));
    expect(r.x).toBeCloseTo(100 - SPEED.walk);
    expect(r.dir).toBe('left');
    const run = step(travel('run'), ctxOf({ dtMs: 1000 }));
    expect(run.x).toBeCloseTo(100 + SPEED.run);
  });

  it('목표에 닿으면 가만히 서서 쉰다', () => {
    const r = step(travel('walk', { x: 399 }), ctxOf({ dtMs: 1000 }));
    expect(r).toMatchObject({ mode: 'idle', x: 400, y: 200 });
    expect(r.until).toBeGreaterThan(10_000);
  });
});

describe('앉기', () => {
  const sitting = base({ mode: 'sit', until: 30_000 });

  it('앉아 있는 동안은 그대로이고, 시간이 지나면 가끔 졸고 대개는 일어선다', () => {
    expect(step(sitting, ctxOf({ now: 29_999 }))).toBe(sitting);
    expect(step(sitting, ctxOf({ now: 30_000, rng: () => 0.1 })).mode).toBe('doze');
    expect(step(sitting, ctxOf({ now: 30_000, rng: () => 0.9 })).mode).toBe('idle');
  });

  it('앉은 채로도 마우스를 오래 두면 매달리러 가고, 문제를 알리러 갈 수도 있다', () => {
    expect(step(sitting, ctxOf({ cursorIdleMs: HANG_AFTER_MS })).then).toBe('hang');
    expect(canInspect(sitting, 'adult')).toBe(true);
  });
});

describe('반응: 쓰다듬으면 좋아하고 밥을 주면 먹는다', () => {
  it('react 는 좋아하기(happy)·먹기(eat) 동작을 일정 시간 한 뒤 가만히 서는 상태로 돌아온다', () => {
    const happy = react(base({ mode: 'walk' }), 'happy', 1_000);
    expect(happy).toMatchObject({ mode: 'happy', since: 1_000, until: 1_000 + REACT_MS.happy, then: 'none' });
    const eat = react(base(), 'eat', 1_000);
    expect(eat).toMatchObject({ mode: 'eat', until: 1_000 + REACT_MS.eat });

    expect(step(happy, ctxOf({ now: happy.until - 1 }))).toBe(happy);
    expect(step(happy, ctxOf({ now: happy.until })).mode).toBe('idle');
    expect(step(eat, ctxOf({ now: eat.until })).mode).toBe('idle');
  });

  it('자거나 조는 중이어도 반응하고(깨어난다), 앉아 있어도 반응한다', () => {
    expect(react(base({ mode: 'sleep' }), 'happy', 5).mode).toBe('happy');
    expect(react(base({ mode: 'doze' }), 'eat', 5).mode).toBe('eat');
    expect(react(base({ mode: 'sit' }), 'happy', 5).mode).toBe('happy');
  });

  it('벽을 타거나 매달리거나 떨어지는 중, 문제를 알리러 가는 중에는 끊지 않는다', () => {
    for (const s of [
      base({ mode: 'climb', surface: 'wallL' }),
      base({ mode: 'hang' }),
      base({ mode: 'fall' }),
      base({ mode: 'carried' }),
      base({ mode: 'alert' }),
      base({ mode: 'run', then: 'alert' }),
      base({ mode: 'run', then: 'hang' }),
    ]) {
      expect(react(s, 'happy', 5), `${s.mode}/${s.then}`).toBe(s);
    }
  });
});

describe('졸기·자기', () => {
  it('졸다가 시간이 되면 대개 잠들고, 가끔 깬다', () => {
    const dozing = base({ mode: 'doze', until: 10_000 });
    expect(step(dozing, ctxOf({ rng: () => 0.1 })).mode).toBe('sleep');
    expect(step(dozing, ctxOf({ rng: () => 0.9 })).mode).toBe('idle');
    expect(step({ ...dozing, until: 99_999 }, ctxOf())).toMatchObject({ mode: 'doze' });
  });

  it('자는 동안은 그대로이고 시간이 되면 일어난다', () => {
    const sleeping = base({ mode: 'sleep', until: 30_000 });
    expect(step(sleeping, ctxOf({ now: 29_999 }))).toBe(sleeping);
    expect(step(sleeping, ctxOf({ now: 30_000 })).mode).toBe('idle');
  });

  it('wake 는 자거나 조는 펫만 깨운다', () => {
    expect(wake(base({ mode: 'sleep' }), 5).mode).toBe('idle');
    expect(wake(base({ mode: 'doze' }), 5).mode).toBe('idle');
    const walking = base({ mode: 'walk' });
    expect(wake(walking, 5)).toBe(walking);
  });
});

describe('벽 타기', () => {
  it('벽 가장자리로 걸어가서 도착하면 벽에 붙어 기어오른다', () => {
    const toWall = step(base(), ctxOf({ rng: seq(0.8, 0, 0.3, 0.5) })); // 벽 타기 선택 → 영역0 → 왼쪽 → y
    expect(toWall).toMatchObject({ mode: 'walk', then: 'climb', side: 'left', targetX: 0 });

    const arrived = step({ ...toWall, x: 1, y: toWall.targetY }, ctxOf({ dtMs: 1000, rng: seq(0.1) }));
    expect(arrived).toMatchObject({ mode: 'climb', surface: 'wallL', x: 0 });
    expect(['up', 'down']).toContain(arrived.dir);
  });

  it('오른쪽 벽이면 펫이 화면 오른쪽 끝에 붙는다', () => {
    const toWall = step(base(), ctxOf({ rng: seq(0.8, 0, 0.9, 0.5) }));
    expect(toWall).toMatchObject({ then: 'climb', side: 'right', targetX: 1000 - SIZE });
    const arrived = step({ ...toWall, x: toWall.targetX - 1, y: toWall.targetY }, ctxOf({ dtMs: 1000, rng: seq(0.1) }));
    expect(arrived).toMatchObject({ mode: 'climb', surface: 'wallR', x: 1000 - SIZE });
  });

  const climbing = (over: Partial<BehaviorState> = {}) =>
    base({ mode: 'climb', surface: 'wallL', side: 'left', dir: 'up', x: 0, y: 400, targetY: 100, ...over });

  it('목표 높이까지 오르고 도착하면 바닥으로 돌아와 안쪽을 본다', () => {
    const moving = step(climbing(), ctxOf({ dtMs: 1000, rng: () => 0.99 }));
    expect(moving.y).toBeCloseTo(400 - SPEED.climb);
    expect(moving.surface).toBe('wallL');
    const done = step(climbing({ y: 101 }), ctxOf({ dtMs: 1000, rng: () => 0.99 }));
    expect(done).toMatchObject({ mode: 'idle', surface: 'floor', dir: 'right', y: 100 });
  });

  it('오르다가 가끔 미끄러져 내려가고, 시간이 지나면 다시 오른다', () => {
    const slipping = step(climbing(), ctxOf({ dtMs: 33, rng: () => 0 }));
    expect(slipping).toMatchObject({ mode: 'slip', dir: 'down' });

    const sliding = step({ ...slipping, until: 99_999 }, ctxOf({ dtMs: 1000 }));
    expect(sliding.y).toBeCloseTo(400 + SPEED.slip);

    const resumed = step({ ...slipping, until: 10_000 }, ctxOf());
    expect(resumed).toMatchObject({ mode: 'climb', dir: 'up' });
  });

  it('미끄러져 맨 아래까지 내려오면 멈추고 바닥에 선다', () => {
    const bottom = 800 - SIZE;
    const r = step(base({ mode: 'slip', surface: 'wallL', side: 'left', x: 0, y: bottom - 1, until: 99_999 }), ctxOf());
    expect(r).toMatchObject({ mode: 'idle', surface: 'floor', y: bottom });
  });
});

describe('혼자 놀기', () => {
  it('시간이 끝나면 놀기를 마치고 쉰다', () => {
    const playing = base({ mode: 'play', play: 'hop', until: 10_000 });
    expect(step(playing, ctxOf()).mode).toBe('idle');
    expect(step({ ...playing, until: 99_999 }, ctxOf())).toMatchObject({ mode: 'play' });
  });

  it('구르면 진행 방향으로 움직이되 화면 밖으로 나가지 않는다', () => {
    const rolling = base({ mode: 'play', play: 'roll', dir: 'right', x: 100, until: 99_999 });
    expect(step(rolling, ctxOf({ dtMs: 1000 })).x).toBeCloseTo(100 + SPEED.roll);
    expect(step({ ...rolling, x: 950 }, ctxOf({ dtMs: 1000 })).x).toBe(1000 - SIZE);
    expect(step({ ...rolling, dir: 'left', x: 10 }, ctxOf({ dtMs: 1000 })).x).toBe(0);
  });
});

describe('마우스 매달리기', () => {
  const idleCursor = ctxOf({ cursorIdleMs: HANG_AFTER_MS, cursor: { x: 600, y: 300 } });

  it('마우스를 10초 가만히 두면 마우스 쪽으로 뛰어간다', () => {
    const r = step(base(), idleCursor);
    expect(r).toMatchObject({ mode: 'run', then: 'hang', targetX: 600 - SIZE / 2, targetY: 300 });
    const notYet = step(base(), ctxOf({ cursorIdleMs: HANG_AFTER_MS - 1 }));
    expect(notYet.then).toBe('none'); // 9.999초면 아직 매달리러 가지 않는다
  });

  it('알·자는 펫·벽을 타는 펫은 매달리러 가지 않는다', () => {
    expect(step(base(), { ...idleCursor, stage: 'egg' }).then).toBe('none');
    const sleeping = base({ mode: 'sleep', until: 99_999 });
    expect(step(sleeping, idleCursor)).toBe(sleeping);
    expect(step(base({ mode: 'climb', surface: 'wallL', targetY: 100 }), idleCursor).mode).not.toBe('run');
  });

  it('도착하면 마우스에 매달리고, 마우스가 가만히 있는 동안은 그 자리를 따라간다', () => {
    const running = step(base(), idleCursor);
    const hanging = step({ ...running, x: 600 - SIZE / 2 - 1, y: 300 }, { ...idleCursor, dtMs: 1000 });
    expect(hanging).toMatchObject({ mode: 'hang', anchorX: 600, anchorY: 300 });
    const still = step(hanging, idleCursor);
    expect(still).toMatchObject({ mode: 'hang', x: 600 - SIZE / 2, y: 300 });
  });

  it('달려가는 도중 마우스가 움직이면 포기한다', () => {
    const running = step(base(), idleCursor);
    expect(step(running, { ...idleCursor, cursorIdleMs: 200 }).mode).toBe('idle');
  });

  it('매달린 뒤 마우스가 움직이면 놓치고 떨어져 바닥에 내려앉는다', () => {
    const hanging = base({ mode: 'hang', anchorX: 600, anchorY: 300, x: 576, y: 300 });
    const falling = step(hanging, ctxOf({ cursor: { x: 640, y: 300 } }));
    expect(falling).toMatchObject({ mode: 'fall', vy: 0 });

    const next = step(falling, ctxOf({ dtMs: 100 }));
    expect(next.vy).toBeCloseTo((GRAVITY * 100) / 1000);
    expect(next.y).toBeGreaterThan(300);

    // 높이가 낮은(300px 미만) 데서 떨어지면 기절하지 않고 그냥 내려앉는다.
    const short = step({ ...falling, fallFrom: 800 - SIZE - 100, y: 800 - SIZE - 1, vy: 2_000 }, ctxOf({ dtMs: 100 }));
    expect(short).toMatchObject({ mode: 'idle', y: 800 - SIZE, surface: 'floor' });
    // 높은 데서 떨어졌으면(여기서는 y=300 에서 시작) 바닥에서 기절한다.
    const landed = step({ ...falling, y: 800 - SIZE - 1, vy: 2_000 }, ctxOf({ dtMs: 100 }));
    expect(landed).toMatchObject({ mode: 'dizzy', y: 800 - SIZE, surface: 'floor' });
  });
});

describe('검사 알림', () => {
  it('canInspect: 알이거나 자거나 다른 일을 하러 가는 중이면 갈 수 없다', () => {
    expect(canInspect(base(), 'adult')).toBe(true);
    expect(canInspect(base({ mode: 'walk' }), 'baby')).toBe(true);
    expect(canInspect(base(), 'egg')).toBe(false);
    expect(canInspect(base({ mode: 'sleep' }), 'adult')).toBe(false);
    expect(canInspect(base({ mode: 'climb', surface: 'wallL' }), 'adult')).toBe(false);
    expect(canInspect(base({ mode: 'run', then: 'hang' }), 'adult')).toBe(false);
    expect(canInspect(base({ mode: 'run', then: 'alert' }), 'adult')).toBe(false);
  });

  it('goInspect: 문제 자리로 뛰어가고, 도착하면 알림 상태로 기다린다', () => {
    const going = goInspect(base({ x: 100, y: 200 }), ctxOf(), 400, 200);
    expect(going).toMatchObject({ mode: 'run', then: 'alert', targetX: 400, targetY: 200, dir: 'right' });

    const midway = step(going, ctxOf({ dtMs: 1000 }));
    expect(midway.mode).toBe('run');
    expect(midway.x).toBeCloseTo(100 + SPEED.run);

    const arrived = step({ ...going, x: 399 }, ctxOf({ dtMs: 1000, now: 50_000 }));
    expect(arrived).toMatchObject({ mode: 'alert', x: 400, then: 'none', since: 50_000, until: 50_000 + ALERT_MS });
  });

  it('callToSpot: 자고 있든 벽을 타든 하던 일을 멈추고 그 자리로 뛰어간다(들려 있는 중에는 그대로)', () => {
    for (const mode of ['sleep', 'climb', 'hang', 'doze', 'sit', 'play'] as const) {
      const called = callToSpot(base({ x: 100, y: 200, mode, surface: 'wallL', strollUntil: 9_999_999 }), ctxOf(), 700, 300);
      expect(called, mode).toMatchObject({ mode: 'run', then: 'alert', targetX: 700, targetY: 300, surface: 'floor', strollUntil: 0 });
    }
    const carried = base({ mode: 'carried' });
    expect(callToSpot(carried, ctxOf(), 700, 300)).toBe(carried);
  });

  it('알림 상태는 제자리에서 기다리다가 시간이 지나면 쉬는 상태로 돌아간다', () => {
    const alerting = base({ mode: 'alert', until: 60_000 });
    expect(step(alerting, ctxOf({ now: 59_999 }))).toBe(alerting);
    expect(step(alerting, ctxOf({ now: 60_000 })).mode).toBe('idle');
  });

  it('endAlert: 확인하거나 미루면 가만히 선다', () => {
    expect(endAlert(base({ mode: 'alert' }), 5)).toMatchObject({ mode: 'idle', then: 'none', since: 5 });
  });

  it('문제를 알리러 가는 중이거나 알리는 중이면, 마우스를 오래 두어도 매달리러 가지 않는다', () => {
    // 화면을 읽느라 마우스를 안 움직이는 동안에도 알림이 끊기지 않아야 한다.
    const idleCursor = ctxOf({ cursorIdleMs: HANG_AFTER_MS, cursor: { x: 600, y: 300 } });
    const alerting = base({ mode: 'alert', until: 99_999 });
    expect(step(alerting, idleCursor)).toBe(alerting);
    const going = step(base({ mode: 'run', then: 'alert', x: 100, y: 200, targetX: 900, targetY: 200 }), idleCursor);
    expect(going).toMatchObject({ mode: 'run', then: 'alert' });
  });

  it('clampToAreas: 가장 가까운 모니터 안으로 펫이 통째로 들어가게 옮긴다', () => {
    expect(clampToAreas(-30, 900, SIZE, [screenA])).toEqual({ x: 0, y: 800 - SIZE });
    expect(clampToAreas(1500, 100, SIZE, [screenA, screenB])).toEqual({ x: 1500, y: 100 });
    expect(clampToAreas(5, 5, SIZE, [])).toEqual({ x: 5, y: 5 });
  });
});

describe('집기·놓기·크기 변경·메뉴 실행', () => {
  it('집으면 행동을 멈추고 step 이 위치를 건드리지 않는다', () => {
    const held = carry(base({ mode: 'walk' }), 5);
    expect(held.mode).toBe('carried');
    expect(step(held, ctxOf())).toBe(held);
  });

  it('놓으면 떨어진다', () => {
    expect(drop(carry(base(), 5), 6)).toMatchObject({ mode: 'fall', vy: 0, surface: 'floor' });
  });

  it('크기가 커지면 발 위치(아래쪽 가운데)를 유지하도록 좌표를 옮긴다', () => {
    const r = resize(base({ x: 100, y: 200, targetX: 300, targetY: 400 }), 32, 48);
    expect(r).toMatchObject({ x: 92, y: 184, targetX: 292, targetY: 384 });
    const same = base();
    expect(resize(same, 48, 48)).toBe(same);
  });

  it('메뉴에서 시킨 동작이 바로 시작된다', () => {
    expect(trigger(base(), 'sleep', ctxOf()).mode).toBe('sleep');
    expect(trigger(base(), 'run', ctxOf()).mode).toBe('run');
    expect(trigger(base(), 'climb', ctxOf({ rng: seq(0, 0.2, 0.5) }))).toMatchObject({ mode: 'walk', then: 'climb' });
    expect(trigger(base(), 'play', ctxOf()).mode).toBe('play');
  });

  it('알은 메뉴로 시켜도 아무것도 하지 않는다', () => {
    const s = base();
    expect(trigger(s, 'sleep', ctxOf({ stage: 'egg' }))).toBe(s);
  });
});

describe('종별 움직임 특성', () => {
  const T = (over: Partial<NonNullable<StepContext['traits']>> = {}) => ({ walk: 1, run: 1, fly: 1, energy: 1, canFly: false, ...over });
  const travel = (traits: StepContext['traits'], mode: 'walk' | 'run') => {
    const s = base({ mode, x: 0, y: 100, targetX: 900, targetY: 100 });
    return step(s, ctxOf({ dtMs: 1000, ...(traits ? { traits } : {}) })).x;
  };

  it('걷기·뛰기 속도에 종의 배율을 곱한다', () => {
    expect(travel(undefined, 'walk')).toBeCloseTo(SPEED.walk, 5);
    expect(travel(T({ walk: 0.35 }), 'walk')).toBeCloseTo(SPEED.walk * 0.35, 5);
    expect(travel(T({ run: 2 }), 'run')).toBeCloseTo(SPEED.run * 2, 5);
    expect(travel(T({ walk: 0.35 }), 'walk')).toBeLessThan(travel(T({ walk: 1.4 }), 'walk'));
  });

  it('날 수 있는 동물은 멀리 뛰어가야 할 때 날아가고, 날개 없는 동물은 뛴다', () => {
    expect(goInspect(base({ x: 0, y: 0 }), ctxOf({ traits: T({ canFly: true }) }), 800, 600).mode).toBe('fly');
    expect(goInspect(base({ x: 0, y: 0 }), ctxOf({ traits: T() }), 800, 600).mode).toBe('run');
    expect(goInspect(base({ x: 0, y: 0 }), ctxOf({ traits: T({ canFly: true }) }), 50, 20).mode).toBe('run'); // 가까우면 뛴다
  });

  it('날아가는 속도는 기본 90px/s 에 종 배율을 곱하고, 도착하면 내려앉아 가만히 선다', () => {
    const s = base({ mode: 'fly', x: 0, y: 100, targetX: 900, targetY: 100 });
    expect(step(s, ctxOf({ dtMs: 1000, traits: T({ canFly: true, fly: 1.2 }) })).x).toBeCloseTo(SPEED.fly * 1.2, 5);
    const near = base({ mode: 'fly', x: 880, y: 100, targetX: 900, targetY: 100 });
    expect(step(near, ctxOf({ dtMs: 1000, traits: T({ canFly: true }) })).mode).toBe('idle');
  });

  it('쉬고 있을 때 날 수 있는 동물만 날기를 고른다', () => {
    const roll = (traits: StepContext['traits'], r: number) => step(base({ mode: 'idle', until: 0 }), ctxOf({ rng: seq(r, 0.1, 0.5, 0.5, 0.5, 0.5), ...(traits ? { traits } : {}) })).mode;
    let flew = 0;
    for (let i = 0; i < 100; i++) if (roll(T({ canFly: true }), i / 100) === 'fly') flew++;
    expect(flew).toBeGreaterThan(5);
    for (let i = 0; i < 100; i++) expect(roll(T(), i / 100)).not.toBe('fly');
  });

  it('활동성이 높으면 더 많이 움직이고, 낮으면 가만히 앉거나 존다', () => {
    const moves = (energy: number): number => {
      let n = 0;
      for (let i = 0; i < 200; i++) {
        const m = step(base({ mode: 'idle', until: 0 }), ctxOf({ rng: seq(i / 200, 0.5, 0.5, 0.5), traits: T({ energy }) })).mode;
        if (m === 'walk' || m === 'run' || m === 'play') n++;
      }
      return n;
    };
    expect(moves(1.6)).toBeGreaterThan(moves(1));
    expect(moves(1)).toBeGreaterThan(moves(0.4));
  });

  it('느긋한 동물은 쉬는 시간이 더 길다', () => {
    const idleFor = (energy: number) => {
      const r = step(base({ mode: 'walk', x: 99, y: 100, targetX: 100, targetY: 100 }), ctxOf({ rng: () => 0.5, traits: T({ energy }) }));
      return r.until - r.since;
    };
    expect(idleFor(0.5)).toBeGreaterThan(idleFor(1));
    expect(idleFor(2)).toBeLessThan(idleFor(1));
  });

  it('날 수 있는 동물은 높은 데서 떨어져도 천천히 내려와 기절하지 않는다', () => {
    let s = base({ mode: 'fall', x: 100, y: 0, vy: 0, fallFrom: 0 });
    const ctx = ctxOf({ dtMs: 33, traits: T({ canFly: true }) });
    let maxVy = 0;
    for (let i = 0; i < 400 && s.mode === 'fall'; i++) {
      s = step(s, ctx);
      maxVy = Math.max(maxVy, s.vy);
    }
    expect(maxVy).toBeLessThanOrEqual(140);
    expect(s.mode).toBe('idle');
    let t = base({ mode: 'fall', x: 100, y: 0, vy: 0, fallFrom: 0 });
    for (let i = 0; i < 400 && t.mode === 'fall'; i++) t = step(t, ctxOf({ dtMs: 33 }));
    expect(t.mode).toBe('dizzy');
  });
});

describe('날다가 실수로 떨어지기', () => {
  const flyer = (over: Partial<BehaviorState> = {}): BehaviorState => base({ mode: 'fly', x: 300, y: 200, targetX: 800, targetY: 200, dir: 'right', ...over });
  const flies = { traits: { walk: 1, run: 1, fly: 1, energy: 1, canFly: true } };

  it('높이 떠서 날다가 가끔 떨어진다(확률이 낮으면 계속 난다)', () => {
    expect(step(flyer(), ctxOf({ ...flies, rng: () => 0.001 })).mode).toBe('tumble');
    expect(step(flyer(), ctxOf({ ...flies, rng: () => 0.9 })).mode).toBe('fly');
  });

  it('땅 가까이 낮게 날 때는 떨어지지 않는다', () => {
    const low = flyer({ y: 800 - SIZE - 5 });
    expect(step(low, ctxOf({ ...flies, rng: () => 0.001 })).mode).toBe('fly');
  });

  it('마우스에 매달리러 가는 길에는 떨어지지 않는다', () => {
    expect(step(flyer({ then: 'hang' }), ctxOf({ ...flies, rng: () => 0.001, cursorIdleMs: 5_000 })).mode).toBe('fly');
  });

  it('떨어지는 동안 날개를 못 펴서 점점 빨라지고, 바닥에 닿으면 반드시 기절한다', () => {
    let s = flyer({ mode: 'tumble', vy: 0, fallFrom: 200 });
    const ctx = ctxOf({ ...flies });
    let maxVy = 0;
    for (let i = 0; i < 400 && s.mode === 'tumble'; i++) {
      s = step(s, ctx);
      maxVy = Math.max(maxVy, s.vy);
    }
    expect(maxVy).toBeGreaterThan(140); // 활강(140)과 달리 가속한다
    expect(s).toMatchObject({ mode: 'dizzy', surface: 'floor', y: 800 - SIZE });
    expect(s.x).toBeGreaterThan(300); // 날던 방향으로 조금 밀려간다
    expect(s.until - s.since).toBe(DIZZY_MS);
  });

  it('날 수 없는 동물은 날지 않으니 떨어지지도 않는다', () => {
    expect(step(base({ mode: 'run', x: 300, y: 200, targetX: 800, targetY: 200 }), ctxOf({ rng: () => 0.001 })).mode).toBe('run');
  });
});

describe('종 고유 행동', () => {
  const sigs = ['slide', 'call'] as const;

  it('쉬다가 고유 행동을 고르면 그 놀이를 시작한다(고유 행동이 없는 종은 고르지 않는다)', () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const r = step(base({ mode: 'idle', until: 0 }), ctxOf({ rng: seq(i / 200, ((i * 37) % 100) / 100, 0.5, 0.5, 0.5, 0.5), signatures: sigs }));
      if (r.mode === 'play') kinds.add(r.play);
    }
    expect(kinds.has('slide')).toBe(true);
    expect(kinds.has('call')).toBe(true);
    for (let i = 0; i < 200; i++) {
      const r = step(base({ mode: 'idle', until: 0 }), ctxOf({ rng: seq(i / 200, 0.5, 0.5, 0.5, 0.5, 0.5) }));
      if (r.mode === 'play') expect(['hop', 'roll', 'look']).toContain(r.play);
    }
  });

  it('놀아 주기(메뉴)는 고유 행동이 있는 종이면 주로 그것을 보여 준다', () => {
    expect(trigger(base(), 'play', ctxOf({ rng: seq(0.1, 0.1), signatures: ['slide'] })).play).toBe('slide');
    expect(trigger(base(), 'play', ctxOf({ rng: seq(0.9, 0.1), signatures: ['slide'] })).play).toBe('hop'); // 40% 는 공통 놀이
    expect(trigger(base(), 'play', ctxOf({ rng: seq(0.1, 0.1) })).play).toBe('hop');
  });

  it('미끄러지기는 빠르게 앞으로 나아가되 화면 밖으로 나가지 않는다', () => {
    const sliding = base({ mode: 'play', play: 'slide', dir: 'right', x: 100, since: 10_000, until: 99_999 });
    expect(step(sliding, ctxOf({ dtMs: 1000 })).x).toBeCloseTo(100 + SPEED.slide);
    expect(step({ ...sliding, x: 990 }, ctxOf({ dtMs: 1000 })).x).toBe(1000 - SIZE);
    expect(SPEED.slide).toBeGreaterThan(SPEED.run);
  });

  it('덮치기는 웅크려 노리는 동안 제자리이고 도약할 때만 앞으로 나간다', () => {
    const p = base({ mode: 'play', play: 'pounce', dir: 'right', x: 100, since: 10_000, until: 99_999 });
    expect(step(p, ctxOf({ now: 10_100, dtMs: 1000 })).x).toBe(100);
    expect(step(p, ctxOf({ now: 10_000 + 1_200, dtMs: 1000 })).x).toBeGreaterThan(100);
  });

  it('통통 뛰며 나아가기는 종의 뛰는 속도 배율을 따른다', () => {
    const b = base({ mode: 'play', play: 'bound', dir: 'right', x: 100, since: 10_000, until: 99_999 });
    const t = (run: number) => ({ walk: 1, run, fly: 1, energy: 1, canFly: false });
    expect(step(b, ctxOf({ dtMs: 1000, traits: t(2) })).x).toBeGreaterThan(step(b, ctxOf({ dtMs: 1000, traits: t(1) })).x);
  });

  it('제자리 놀이(소리·털기·먹기 …)는 움직이지 않는다', () => {
    for (const play of ['call', 'shake', 'munch', 'leaf', 'float', 'display', 'hide', 'wallow', 'spin'] as const) {
      expect(step(base({ mode: 'play', play, x: 100, since: 10_000, until: 99_999 }), ctxOf({ dtMs: 1000 })).x, play).toBe(100);
    }
  });
});

describe('물(연못)', () => {
  const pool = { x: 600, y: 700, width: 300, height: 100 }; // 화면 아래쪽(바닥은 800)
  const T = (habitat: 'land' | 'both' | 'water') => ({ walk: 1, run: 1, fly: 1, energy: 1, canFly: false, habitat });
  const water = (habitat: 'land' | 'both' | 'water', over: Partial<StepContext> = {}) => ctxOf({ pool, traits: T(habitat), ...over });
  const inside = (s: BehaviorState) => s.x + SIZE / 2 >= pool.x && s.x + SIZE / 2 <= pool.x + pool.width && s.y + SIZE > pool.y;

  it('물에서 사는 동물은 어떤 난수로 길을 골라도 평소엔 연못 안으로만 가고, 뭍에 있으면 연못으로 돌아간다', () => {
    for (const r of [0, 0.2, 0.5, 0.8, 0.999]) {
      const s = step(base({ x: 100, y: 100, mode: 'idle', until: 0 }), water('water', { rng: () => r }));
      expect(s.mode).toBe('run');
      expect(s.targetX + SIZE / 2).toBeGreaterThanOrEqual(pool.x);
      expect(s.targetX + SIZE / 2).toBeLessThanOrEqual(pool.x + pool.width);
      expect(s.targetY + SIZE).toBeGreaterThan(pool.y);
    }
  });

  it('연못 안의 물 동물은 가끔 벽을 타러 나서고(물방울을 두른다), 그 밖의 새 길은 연못 안에서 고른다', () => {
    const start = base({ x: 700, y: 720, mode: 'idle', until: 0 });
    let climbs = 0;
    for (let i = 0; i < 200; i++) {
      const s = step(start, water('water', { rng: seq(i / 200, ((i * 7) % 200) / 200, 0.5, 0.5) }));
      if (s.then === 'climb') climbs++;
      else if (s.mode === 'walk' || s.mode === 'run') {
        expect(s.targetX + SIZE / 2).toBeGreaterThanOrEqual(pool.x);
        expect(s.targetX + SIZE / 2).toBeLessThanOrEqual(pool.x + pool.width);
        expect(s.targetY + SIZE).toBeGreaterThan(pool.y);
      }
    }
    expect(climbs).toBeGreaterThan(0);
  });

  it('물 동물도 마우스를 오래 가만히 두면 매달리러 나서고, 마우스를 따라 산책하지는 않는다', () => {
    const hang = step(base({ x: 700, y: 720, mode: 'idle', until: 100_000 }), water('water', { cursorIdleMs: HANG_AFTER_MS + 1 }));
    expect(hang.then).toBe('hang');
    const walk = step(base({ x: 700, y: 720, mode: 'idle', until: 100_000, strollUntil: 999_999 }), water('water', { now: 10_000 }));
    expect(walk.mode).toBe('idle'); // 마우스 쪽으로 따라가지 않는다
  });

  it('뭍 동물에게는 연못이 없는 것과 똑같이 동작한다', () => {
    for (let i = 0; i < 60; i++) {
      const rng = () => ((i * 37) % 100) / 100;
      const withPool = step(base({ x: 100, y: 100, mode: 'idle', until: 0 }), water('land', { rng: seq(rng(), 0.3, 0.3, 0.6) }));
      const without = step(base({ x: 100, y: 100, mode: 'idle', until: 0 }), ctxOf({ traits: T('land'), rng: seq(rng(), 0.3, 0.3, 0.6) }));
      expect(withPool).toEqual(without);
    }
  });

  it('물과 뭍을 오가는 동물은 가끔 연못으로 가고, 수면에 뜨는 자리를 고른다', () => {
    let visits = 0;
    for (let i = 0; i < 200; i++) {
      const s = step(base({ x: 100, y: 100, mode: 'idle', until: 0 }), water('both', { rng: seq(i / 200, 0.5, 0.5, 0.5) }));
      if (s.mode === 'walk' && inside({ ...s, x: s.targetX, y: s.targetY })) {
        visits++;
        expect(s.targetY).toBe(pool.y - SIZE * 0.68); // 수면에 뜬다
      }
    }
    expect(visits).toBeGreaterThan(0);
  });

  it('연못 위로 떨어지면 기절하지 않고 오가는 동물은 수면에 뜨며, 물에서 사는 동물은 어디로 떨어져도 기절하지 않는다', () => {
    const falling = base({ x: 700, y: 0, mode: 'fall', vy: 0, fallFrom: -400, since: 0 });
    const run = (habitat: 'land' | 'both' | 'water', from = falling) => {
      let s = from;
      for (let i = 0; i < 400 && s.mode === 'fall'; i++) s = step(s, water(habitat, { dtMs: 33 }));
      return s;
    };
    const fish = run('water');
    expect(fish.mode).toBe('idle');
    expect(fish.y + SIZE).toBeGreaterThanOrEqual(pool.y);
    expect(fish.y + SIZE).toBeLessThan(pool.y + SIZE); // 바닥까지 가라앉지 않는다
    const seal = run('both');
    expect(seal.mode).toBe('idle');
    expect(seal.y).toBe(pool.y - SIZE * 0.68);
    // 연못이 아닌 곳으로 떨어지면 오가는 동물은 높이에 따라 기절하지만, 물방울을 두른 동물은 기절하지 않는다
    const elsewhere = base({ x: 50, y: 0, mode: 'fall', vy: 0, fallFrom: -400, since: 0 });
    expect(run('both', elsewhere).mode).toBe('dizzy');
    expect(run('water', elsewhere).mode).toBe('idle');
  });
});
