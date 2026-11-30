import { describe, expect, it } from 'vitest';
import { SITTING_REWARD, diffSittings, elapsedText, eventText, hoursSince, isIncomingRequest, isOpen, isOutgoingRequest, openWith, otherLogin, parseSittings, rewardReady, type SittingStatus, type SittingView } from './sitting.js';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const hoursAgo = (h: number): string => new Date(NOW - h * 3_600_000).toISOString();
const view = (over: Partial<SittingView> = {}): SittingView => ({
  id: 's1', status: 'active', role: 'sitter', initiator: 'owner', requested_at: hoursAgo(10), started_at: hoursAgo(7), ended_at: null, care_count: 3, reward_paid: false, end_reason: null, owner_login: 'kim', ...over,
});
const L = (ko: string): string => ko;

describe('서버 목록 읽기', () => {
  it('멀쩡한 줄은 값을 살리고, 모양이 이상한 줄과 모르는 상태는 버린다', () => {
    const rows = parseSittings([
      { id: 'a', status: 'active', role: 'sitter', initiator: 'owner', care_count: 4, hunger: 40, happiness: 50, clean: 60, level: 5, owner_login: 'kim', started_at: hoursAgo(1) },
      { id: 'b', status: 'weird', role: 'sitter' },
      { id: 'c', status: 'requested', role: 'nobody' },
      null,
      7,
      { status: 'active', role: 'owner' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'a', care_count: 4, hunger: 40, level: 5, owner_login: 'kim' });
    expect(parseSittings('x')).toEqual([]);
  });

  it('돌보미 쪽 값에는 종·이름·경험치 같은 숨긴 정보가 없다(서버가 안 보내고, 읽을 때도 들이지 않는다)', () => {
    const [r] = parseSittings([{ id: 'a', status: 'active', role: 'sitter', initiator: 'owner', owner_login: 'kim', level: 3 }]);
    expect(r).not.toHaveProperty('species_id');
    expect(r).not.toHaveProperty('xp');
  });

  it('음수·소수 횟수나 긴 문자열 같은 이상한 값은 안전하게 바꾼다', () => {
    const [r] = parseSittings([{ id: 'a', status: 'active', role: 'owner', care_count: -5, owner_login: 'x'.repeat(200), started_at: 12 }]);
    expect(r!.care_count).toBe(0);
    expect(r!.owner_login).toBeUndefined();
    expect(r!.started_at).toBeNull();
  });
});

describe('요청·진행 판단', () => {
  it('내가 응답해야 하는 요청과 내가 낸 요청을 가른다', () => {
    const incoming = view({ status: 'requested', role: 'sitter', initiator: 'owner' });
    const outgoing = view({ status: 'requested', role: 'sitter', initiator: 'sitter' });
    expect(isIncomingRequest(incoming)).toBe(true);
    expect(isOutgoingRequest(incoming)).toBe(false);
    expect(isOutgoingRequest(outgoing)).toBe(true);
    expect(isOpen(incoming)).toBe(true);
    expect(isOpen(view({ status: 'ended' }))).toBe(false);
  });

  it('경과 시간을 짧게 말한다', () => {
    expect(elapsedText(view({ started_at: new Date(NOW - 20_000).toISOString() }), NOW)).toBe('방금 시작했어요');
    expect(elapsedText(view({ started_at: new Date(NOW - 25 * 60_000).toISOString() }), NOW)).toBe('25분째');
    expect(elapsedText(view({ started_at: hoursAgo(3) }), NOW)).toBe('3시간째');
    expect(elapsedText(view({ started_at: new Date(NOW - 150 * 60_000).toISOString() }), NOW)).toBe('2시간 30분째');
    expect(hoursSince(view({ started_at: null }), NOW)).toBe(0);
  });

  it(`뽑기권 조건: ${SITTING_REWARD.hours}시간 이상·돌봄 ${SITTING_REWARD.cares}번 이상·돌보미·아직 안 받음`, () => {
    expect(rewardReady(view(), NOW)).toBe(true);
    expect(rewardReady(view({ started_at: hoursAgo(5) }), NOW)).toBe(false);
    expect(rewardReady(view({ care_count: 2 }), NOW)).toBe(false);
    expect(rewardReady(view({ reward_paid: true }), NOW)).toBe(false);
    expect(rewardReady(view({ role: 'owner' }), NOW)).toBe(false);
    expect(rewardReady(view({ status: 'ended' }), NOW)).toBe(false);
  });

  it('이 친구와 열려 있는 맡김을 찾는다(내가 주인이면 돌보미 이름, 돌보미면 주인 이름 기준)', () => {
    const list = [view({ id: 'a', owner_login: 'kim' }), view({ id: 'b', role: 'owner', sitter_login: 'lee', owner_login: undefined }), view({ id: 'c', status: 'ended', owner_login: 'park' })];
    expect(openWith(list, 'kim')?.id).toBe('a');
    expect(openWith(list, 'lee')?.id).toBe('b');
    expect(openWith(list, 'park')).toBeUndefined();
  });
});

describe('바뀐 점 알리기', () => {
  const known = (entries: Array<[string, SittingStatus]>) => new Map(entries);

  it('처음 읽을 때는 알리지 않고 기준만 잡는다', () => {
    expect(diffSittings(null, [view({ status: 'requested' })])).toEqual([]);
  });

  it('새로 온 요청(상대가 낸 것)만 알리고, 내가 낸 요청은 알리지 않는다', () => {
    const incoming = view({ id: 'n1', status: 'requested', role: 'sitter', initiator: 'owner' });
    const mine = view({ id: 'n2', status: 'requested', role: 'sitter', initiator: 'sitter' });
    expect(diffSittings(known([]), [incoming, mine]).map((e) => [e.kind, e.s.id])).toEqual([['incoming', 'n1']]);
  });

  it('내가 낸 요청이 수락·거절되면 알린다', () => {
    const acc = view({ id: 'a', status: 'active', initiator: 'sitter', role: 'sitter' });
    const dec = view({ id: 'd', status: 'declined', initiator: 'sitter', role: 'sitter' });
    const out = diffSittings(known([['a', 'requested'], ['d', 'requested']]), [acc, dec]);
    expect(out.map((e) => e.kind)).toEqual(['accepted', 'declined']);
  });

  it('상대가 낸 요청을 거두거나 만료되면 알리고, 내가 직접 답한 것은 알리지 않는다', () => {
    const gone = view({ id: 'g', status: 'cancelled', initiator: 'owner', role: 'sitter' });
    const mine = view({ id: 'm', status: 'declined', initiator: 'owner', role: 'sitter' });
    expect(diffSittings(known([['g', 'requested'], ['m', 'requested']]), [gone, mine], new Set(['m'])).map((e) => e.s.id)).toEqual(['g']);
  });

  it('맡기는 중이던 것이 끝나면 알리되, 내가 직접 끝낸 것은 알리지 않는다', () => {
    const ended = view({ id: 'e', status: 'ended' });
    const own = view({ id: 'o', status: 'ended' });
    expect(diffSittings(known([['e', 'active'], ['o', 'active']]), [ended, own], new Set(['o'])).map((e) => e.s.id)).toEqual(['e']);
  });

  it('같은 상태가 계속되면 아무것도 알리지 않는다', () => {
    expect(diffSittings(known([['s1', 'active']]), [view()])).toEqual([]);
  });
});

describe('펫이 하는 말', () => {
  it('요청이 온 것은 주인이 부탁한 것인지 돌보미가 제안한 것인지에 따라 다르게 말한다', () => {
    expect(eventText({ kind: 'incoming', s: view({ status: 'requested', initiator: 'owner', role: 'sitter' }) }, L)).toContain('맡아 달라고');
    expect(eventText({ kind: 'incoming', s: view({ status: 'requested', initiator: 'sitter', role: 'owner', owner_login: undefined, sitter_login: 'lee' }) }, L)).toContain('돌봐 주겠대요');
  });

  it('수락·거절·끝남 말에 상대 이름이 들어간다', () => {
    const s = view({ role: 'sitter', owner_login: 'kim' });
    expect(otherLogin(s)).toBe('kim');
    expect(eventText({ kind: 'accepted', s }, L)).toContain('kim');
    expect(eventText({ kind: 'declined', s }, L)).toContain('kim');
    expect(eventText({ kind: 'ended', s }, L)).toContain('kim');
    expect(eventText({ kind: 'withdrawn', s }, L)).toContain('kim');
    expect(eventText({ kind: 'ended', s: view({ role: 'owner', sitter_login: 'lee', owner_login: undefined }) }, L)).toContain('lee');
  });
});
