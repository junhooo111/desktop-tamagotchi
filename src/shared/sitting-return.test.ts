import { describe, expect, it } from 'vitest';
import { levelOf, type PetState } from './pet.js';
import { awayLook, mergeReturn, returnFromView, returnText, sanitizeReturn, type SittingReturn } from './sitting-return.js';
import { SIGN_PALETTE, signRows } from './art/sign.js';
import type { SittingView } from './sitting.js';

const NOW = 5_000_000;
const pet = (over: Partial<PetState> = {}): PetState => ({ speciesId: 'cat', xp: 100, hunger: 10, happiness: 20, clean: 30, lastTickAt: 1_000, lastTouchAt: 777, ...over });
const ret = (over: Partial<SittingReturn> = {}): SittingReturn => ({ id: '11111111-1111-1111-1111-111111111111', species_id: 'cat', hunger: 70, happiness: 60, clean: 80, xp_gained: 25, care_count: 4, sitter_login: 'kim', ...over });
const L = (ko: string): string => ko;
const ended = (over: Partial<SittingView> = {}): SittingView => ({
  id: '11111111-1111-1111-1111-111111111111', status: 'ended', role: 'owner', initiator: 'owner', requested_at: '', started_at: '', ended_at: '', care_count: 4, reward_paid: false, end_reason: 'owner_recalled',
  hunger: 70, happiness: 60, clean: 80, species_id: 'cat', xp: 100, xp_gained: 25, sitter_login: 'kim', owner_applied: false, ...over,
});

describe('돌아온 펫 합치기(특성화)', () => {
  it('상태는 서버 값으로 바꾸고, 경험치는 내 값에 돌보미가 쌓은 몫을 더하며, 시간 기록은 지금으로 맞춘다', () => {
    const r = mergeReturn(pet({ xp: 100 }), ret(), NOW);
    expect(r.applied).toBe(true);
    expect(r.pet).toMatchObject({ hunger: 70, happiness: 60, clean: 80, xp: 125, lastTickAt: NOW, lastTouchAt: 777, speciesId: 'cat' });
  });

  it('여행 중에 내 PC 에서 다른 경로로 얻은 경험치를 잃지 않는다(내 값이 100 에서 140 이 되어 있었으면 165)', () => {
    expect(mergeReturn(pet({ xp: 140 }), ret(), NOW).pet.xp).toBe(165);
  });

  it('여행 시간만큼 한꺼번에 굶지 않는다: 시간 기록을 지금으로 맞추면 바로 다시 계산해도 값이 그대로다', () => {
    const merged = mergeReturn(pet({ lastTickAt: 0 }), ret(), NOW).pet;
    expect(merged.lastTickAt).toBe(NOW);
  });

  it('돌보미 경험치로 레벨이 오르면 덧말이 붙고, 오르지 않으면 덧말이 없다', () => {
    const up = mergeReturn(pet({ xp: 235 }), ret({ xp_gained: 30 }), NOW); // 레벨 5 → 6(250 이상)
    expect(levelOf(up.pet.xp)).toBe(6);
    expect(up.note).toContain('레벨 6');
    expect(mergeReturn(pet({ xp: 100 }), ret({ xp_gained: 5 }), NOW).note).toBe('');
  });

  it('종이 다르면(여행 중에 동물을 바꾼 이상한 경우) 아무것도 바꾸지 않는다', () => {
    const p = pet();
    const r = mergeReturn(p, ret({ species_id: 'dog' }), NOW);
    expect(r.applied).toBe(false);
    expect(r.pet).toBe(p);
  });

  it('범위 밖 값은 0~100 으로, 음수 경험치는 0 으로 다룬다', () => {
    const r = mergeReturn(pet(), ret({ hunger: 150, happiness: -5, clean: 100, xp_gained: -10 }), NOW);
    expect([r.pet.hunger, r.pet.happiness, r.pet.xp]).toEqual([100, 0, 100]);
  });

  it('같은 결과를 두 번 합치면 경험치가 두 번 더해진다(그래서 서버의 ack first 와 보관 파일로 한 번만 합친다)', () => {
    const once = mergeReturn(pet(), ret(), NOW).pet;
    expect(mergeReturn(once, ret(), NOW + 1).pet.xp).toBe(once.xp + 25);
  });
});

describe('끝난 맡김에서 결과 뽑기', () => {
  it('주인 쪽의 끝난 맡김만 결과가 된다', () => {
    expect(returnFromView(ended())).toMatchObject({ species_id: 'cat', hunger: 70, xp_gained: 25, care_count: 4, sitter_login: 'kim' });
    expect(returnFromView(ended({ role: 'sitter' }))).toBeNull();
    expect(returnFromView(ended({ status: 'active' }))).toBeNull();
  });

  it('값이 모자라면 null 이다(종이나 상태가 없는 경우)', () => {
    expect(returnFromView(ended({ species_id: undefined }))).toBeNull();
    expect(returnFromView(ended({ hunger: undefined }))).toBeNull();
  });

  it('돌보미가 쌓은 경험치가 없으면 0 이다', () => {
    expect(returnFromView(ended({ xp_gained: undefined }))?.xp_gained).toBe(0);
  });
});

describe('보관 파일 읽기', () => {
  it('멀쩡한 값은 그대로, 이상한 값은 null 이거나 안전하게 바꾼다', () => {
    expect(sanitizeReturn(ret())).toEqual(ret());
    expect(sanitizeReturn(null)).toBeNull();
    expect(sanitizeReturn({ ...ret(), id: 'not-a-uuid' })).toBeNull();
    expect(sanitizeReturn({ ...ret(), species_id: '<script>' })).toBeNull();
    expect(sanitizeReturn({ ...ret(), hunger: 'x' })).toBeNull();
    const clamped = sanitizeReturn({ ...ret(), hunger: 999, xp_gained: 9_999_999, sitter_login: 'x'.repeat(100) })!;
    expect(clamped.hunger).toBe(100);
    expect(clamped.xp_gained).toBe(100_000);
    expect(clamped.sitter_login).toHaveLength(40);
  });
});

describe('여행 중 메뉴 표시와 말', () => {
  it('여행 중에는 메뉴의 상태 막대를 서버 값으로 보여 주고, 값이 없으면 내 값 그대로다', () => {
    const view = { ...ended(), status: 'active' as const, hunger: 33, happiness: 44, clean: 55 };
    expect(awayLook(pet(), view)).toMatchObject({ hunger: 33, happiness: 44, clean: 55 });
    expect(awayLook(pet(), { ...view, hunger: undefined })).toMatchObject({ hunger: 10 });
  });

  it('돌아온 말에 돌본 친구와 횟수, 경험치가 들어간다', () => {
    const t = returnText(ret(), '', L);
    expect(t).toContain('kim');
    expect(t).toContain('4번');
    expect(t).toContain('경험치 +25');
    expect(returnText(ret({ xp_gained: 0 }), '', L)).not.toContain('경험치');
    expect(returnText(ret({ sitter_login: '' }), '', L)).toContain('친구');
  });
});

describe('여행 중 팻말 그림', () => {
  it('32x32 이고 팔레트에 있는 글자만 쓰며, 아래쪽(풀)이 바닥에 닿아 있고, 종이비행기(흰색)가 있다', () => {
    const rows = signRows();
    expect(rows).toHaveLength(32);
    for (const r of rows) expect(r).toHaveLength(32);
    const used = new Set(rows.join('').replaceAll('.', ''));
    for (const ch of used) expect(SIGN_PALETTE[ch], ch).toBeDefined();
    expect(rows[31]!.replaceAll('.', '').length).toBeGreaterThan(0);
    expect(rows.join('')).toContain('w');
  });

  it('두 단계(phase)마다 비행기 뒤의 점선만 자리가 바뀌고 나머지 그림은 같다', () => {
    const a = signRows(0);
    const b = signRows(1);
    expect(signRows()).toEqual(a); // 안 주면 0
    expect(b).not.toEqual(a);
    const diff = a.flatMap((row, y) => [...row].map((ch, x) => (ch !== b[y]![x] ? y : -1)).filter((v) => v >= 0));
    expect(new Set(diff)).toEqual(new Set([11])); // 점선이 있는 한 줄만 다르다
  });
});
