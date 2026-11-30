/**
 * 익명 오류 수집: "어떤 종류의 오류가 몇 번 났는지"만 모아서 서버에 보낸다. 설정에서 켠 사람만(기본은 꺼짐).
 *
 * 보내는 것: 앱 버전, 운영체제 종류, 오류 종류(고정 형식의 짧은 이름), 횟수.
 * 보내지 않는 것: 오류 메시지·경로·사용자 정보·화면 내용. 오류 종류 이름에는 글을 넣지 못하게 형식을 걸러 낸다(sanitizeKind).
 * 서버(report_errors, 0035)도 같은 형식만 받는다.
 */

export interface ErrorItem {
  kind: string;
  count: number;
}

export interface ErrorReporterDeps {
  /** 설정에서 켰는지(꺼져 있으면 기록하지도 않는다) */
  enabled: () => boolean;
  /** 서버로 보낸다. 받아들였으면 true. */
  send: (items: ErrorItem[]) => Promise<boolean>;
}

/** 한 번에 보내는 종류 수(서버 한도와 같다) */
export const MAX_KINDS_PER_SEND = 20;
/** 보내기 전에 쌓아 두는 종류 수의 상한(오류가 폭주해도 메모리를 먹지 않게) */
const MAX_PENDING_KINDS = 60;
const MAX_COUNT = 500;

/** 종류 이름을 안전하게 만든다: 소문자·숫자·_ : . - 만, 48자까지. 그 밖의 글자는 _ 로 바꾸고, 비면 'other'. */
export function sanitizeKind(raw: unknown): string {
  if (typeof raw !== 'string') return 'other';
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_:.-]/g, '_').replace(/_+/g, '_').slice(0, 48);
  return cleaned.replace(/^_+|_+$/g, '') || 'other';
}

/**
 * 서버가 "앱과 서버의 약속이 어긋났다"는 뜻으로 거절한 코드. 평소의 정상 거절(not_found 등)과 달리 앱이 잘못 보냈거나(bad_*, pet_away 는 앱이 먼저 막아야 한다)
 * 앱이 낡았다는(client_outdated) 신호라서 센다. 맡아주기(sitting_*) 규칙이 앱과 서버에서 어긋나는지 알아보는 데에도 쓴다.
 */
const CONTRACT_REJECTS = ['client_outdated', 'bad_state', 'bad_role', 'bad_kind', 'pet_away'] as const;

/** 서버 오류 글에서 약속 어긋남 코드를 찾아 'rpc_reject:<함수>:<코드>' 로 돌려준다. 해당 없으면 null. 오류 글 자체는 보내지 않는다. */
export function rejectKind(fn: string, message: string): string | null {
  const code = CONTRACT_REJECTS.find((c) => message.includes(c));
  return code ? sanitizeKind(`rpc_reject:${fn}:${code}`) : null;
}

export function createErrorReporter(d: ErrorReporterDeps) {
  const pending = new Map<string, number>();

  /** 오류 한 번을 기록한다(꺼져 있으면 아무것도 하지 않는다). */
  function record(kind: unknown): void {
    if (!d.enabled()) return;
    const k = sanitizeKind(kind);
    if (!pending.has(k) && pending.size >= MAX_PENDING_KINDS) return;
    pending.set(k, Math.min(MAX_COUNT, (pending.get(k) ?? 0) + 1));
  }

  /** 쌓인 것을 보낸다. 실패하면 다음에 다시 보내려고 그대로 둔다. */
  async function flush(): Promise<void> {
    if (pending.size === 0) return;
    if (!d.enabled()) {
      pending.clear(); // 끈 사람의 것은 보내지 않고 버린다
      return;
    }
    const batch = [...pending.entries()].slice(0, MAX_KINDS_PER_SEND).map(([kind, count]) => ({ kind, count }));
    let ok = false;
    try {
      ok = await d.send(batch);
    } catch {
      ok = false;
    }
    if (!ok) return;
    for (const b of batch) {
      const left = (pending.get(b.kind) ?? 0) - b.count;
      if (left > 0) pending.set(b.kind, left);
      else pending.delete(b.kind);
    }
  }

  return { record, flush, pendingCount: (): number => pending.size };
}

/** 서버(공개 키)로 직접 보낸다. 로그인 정보를 싣지 않아서 누가 보냈는지 서버도 모른다. */
export async function sendErrorItems(base: string, anonKey: string, version: string, platform: string, items: ErrorItem[]): Promise<boolean> {
  if (!base || !anonKey) return false;
  try {
    const res = await fetch(`${base}/rest/v1/rpc/report_errors`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: anonKey, authorization: `Bearer ${anonKey}` },
      body: JSON.stringify({ p_version: version, p_platform: platform, p_items: items }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
