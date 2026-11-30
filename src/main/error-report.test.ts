import { afterEach, describe, expect, it, vi } from 'vitest';
import { createErrorReporter, rejectKind, sanitizeKind, sendErrorItems, type ErrorItem } from './error-report.js';

describe('sanitizeKind', () => {
  it('글을 넣을 수 없게 형식을 걸러 낸다', () => {
    expect(sanitizeKind('crash_main')).toBe('crash_main');
    expect(sanitizeKind('RPC_Network:Gacha_Pull')).toBe('rpc_network:gacha_pull');
    expect(sanitizeKind('Error: C:\\Users\\kim\\secret.txt not found')).toBe('error:_c:_users_kim_secret.txt_not_found'.slice(0, 48));
    expect(sanitizeKind('가나다')).toBe('other');
    expect(sanitizeKind(42)).toBe('other');
    expect(sanitizeKind('x'.repeat(100))).toHaveLength(48);
  });
});

function setup(opts: { enabled?: boolean; ok?: boolean } = {}) {
  const sent: ErrorItem[][] = [];
  const state = { enabled: opts.enabled ?? true, ok: opts.ok ?? true };
  const r = createErrorReporter({
    enabled: () => state.enabled,
    send: async (items) => {
      sent.push(items);
      return state.ok;
    },
  });
  return { r, sent, state };
}

describe('rejectKind', () => {
  it('앱과 서버의 약속이 어긋난 거절만 함수 이름과 코드로 센다', () => {
    expect(rejectKind('sitting_request', 'client_outdated')).toBe('rpc_reject:sitting_request:client_outdated');
    expect(rejectKind('sitting_state_push', 'bad_state')).toBe('rpc_reject:sitting_state_push:bad_state');
    expect(rejectKind('create_listing', 'pet_away')).toBe('rpc_reject:create_listing:pet_away');
    expect(rejectKind('sitting_care', 'P0001: bad_kind')).toBe('rpc_reject:sitting_care:bad_kind');
  });
  it('평소의 정상 거절과 빈 글은 세지 않는다', () => {
    for (const m of ['not_found', 'not_friends', 'care_too_fast', 'already_sitting', '']) expect(rejectKind('sitting_care', m)).toBeNull();
  });
  it('가장 긴 이름도 48자 안에 들어와 잘리지 않는다', () => {
    expect(rejectKind('sitting_reward_claim', 'client_outdated')).toBe('rpc_reject:sitting_reward_claim:client_outdated');
  });
});

describe('createErrorReporter', () => {
  it('꺼져 있으면 기록도 전송도 하지 않는다', async () => {
    const { r, sent } = setup({ enabled: false });
    r.record('crash_main');
    expect(r.pendingCount()).toBe(0);
    await r.flush();
    expect(sent).toEqual([]);
  });

  it('같은 종류는 횟수로 합쳐서 한 번에 보내고, 보낸 뒤에는 비운다', async () => {
    const { r, sent } = setup();
    r.record('crash_main');
    r.record('crash_main');
    r.record('renderer_gone');
    await r.flush();
    expect(sent[0]).toEqual([{ kind: 'crash_main', count: 2 }, { kind: 'renderer_gone', count: 1 }]);
    expect(r.pendingCount()).toBe(0);
    await r.flush();
    expect(sent).toHaveLength(1); // 보낼 것이 없으면 부르지 않는다
  });

  it('전송이 실패하면 다음에 다시 보내려고 남겨 둔다', async () => {
    const { r, sent, state } = setup({ ok: false });
    r.record('crash_main');
    await r.flush();
    expect(r.pendingCount()).toBe(1);
    state.ok = true;
    await r.flush();
    expect(sent).toHaveLength(2);
    expect(r.pendingCount()).toBe(0);
  });

  it('쌓아 두고 나서 설정을 끄면 보내지 않고 버린다', async () => {
    const { r, sent, state } = setup();
    r.record('crash_main');
    state.enabled = false;
    await r.flush();
    expect(sent).toEqual([]);
    expect(r.pendingCount()).toBe(0);
  });

  it('종류가 너무 많으면 더 쌓지 않고, 한 번에 20종류까지만 보낸다', async () => {
    const { r, sent } = setup();
    for (let i = 0; i < 100; i++) r.record(`k${i}`);
    expect(r.pendingCount()).toBe(60);
    await r.flush();
    expect(sent[0]).toHaveLength(20);
    expect(r.pendingCount()).toBe(40);
  });
});

describe('sendErrorItems', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('로그인 정보 없이 공개 키로만 보내고, 본문에는 버전·운영체제·종류·횟수만 들어간다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const ok = await sendErrorItems('https://x.example', 'anon-key', '0.19.1', 'win32', [{ kind: 'crash_main', count: 2 }]);
    expect(ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe('https://x.example/rest/v1/rpc/report_errors');
    expect(init.headers['authorization']).toBe('Bearer anon-key');
    expect(JSON.parse(init.body)).toEqual({ p_version: '0.19.1', p_platform: 'win32', p_items: [{ kind: 'crash_main', count: 2 }] });
  });

  it('주소가 없거나 네트워크가 실패하면 false', async () => {
    expect(await sendErrorItems('', 'k', '1.0.0', 'win32', [])).toBe(false);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await sendErrorItems('https://x.example', 'k', '1.0.0', 'win32', [{ kind: 'a', count: 1 }])).toBe(false);
  });
});
