/**
 * 뽑기 기록: 동물·꾸미기를 뽑을 때마다 한 줄씩 남겨서, 앱과 웹의 컬렉션에서 "무엇을 언제 뽑았는지" 돌아볼 수 있게 한다.
 * 컬렉션 저장 파일(collection.json)에 함께 들어가므로 계정 동기화로 웹에서도 읽힌다.
 * 가장 최근 MAX_HISTORY 개만 남기고, 읽을 때는 모양이 이상한 줄을 버린다.
 */

export const MAX_HISTORY = 100;

export type PullKind = 'species' | 'cosmetic';

export interface PullRecord {
  /** 뽑은 시각(ms) */
  at: number;
  kind: PullKind;
  /** 동물이면 종 id, 꾸미기면 `종류:항목`(예: 'effect:snow') */
  id: string;
  rarity: string;
  /** 처음 얻은 것인지(이미 있던 동물이 또 나왔으면 false) */
  isNew: boolean;
}

/** 화면에 보여 줄 한 줄 */
export interface HistoryRow {
  at: number;
  kind: PullKind;
  /** 동물 이름 또는 꾸미기 이름 */
  name: string;
  rarity: string;
  isNew: boolean;
}

/** 저장된 기록을 화면용 줄로 바꾼다. nameOf 가 이름을 못 찾으면(없어진 종·항목) 그 줄은 뺀다. */
export function historyRows(history: readonly PullRecord[] | undefined, nameOf: (r: PullRecord) => string | null, limit = 30): HistoryRow[] {
  const rows: HistoryRow[] = [];
  for (const r of history ?? []) {
    const name = nameOf(r);
    if (name === null) continue;
    rows.push({ at: r.at, kind: r.kind, name, rarity: r.rarity, isNew: r.isNew });
    if (rows.length >= limit) break;
  }
  return rows;
}

/** 기록 맨 앞(가장 최근)에 한 줄 더한다. 넘치면 오래된 것부터 버린다. */
export function addPull(history: readonly PullRecord[] | undefined, record: PullRecord): PullRecord[] {
  return [record, ...(history ?? [])].slice(0, MAX_HISTORY);
}

const ID = /^[a-z][a-z0-9_]{0,40}(:[a-z][a-z0-9_]{0,40})?$/;

/** 저장 파일에서 읽은 값을 안전한 기록으로 만든다(최근 것이 앞, 최대 MAX_HISTORY). */
export function sanitizeHistory(raw: unknown): PullRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: PullRecord[] = [];
  for (const r of raw) {
    if (typeof r !== 'object' || r === null) continue;
    const e = r as Record<string, unknown>;
    if (typeof e['at'] !== 'number' || !Number.isFinite(e['at']) || e['at'] <= 0) continue;
    if (e['kind'] !== 'species' && e['kind'] !== 'cosmetic') continue;
    if (typeof e['id'] !== 'string' || !ID.test(e['id'])) continue;
    if (typeof e['rarity'] !== 'string' || !/^[a-z]{3,12}$/.test(e['rarity'])) continue;
    out.push({ at: Math.floor(e['at']), kind: e['kind'], id: e['id'], rarity: e['rarity'], isNew: e['isNew'] === true });
    if (out.length >= MAX_HISTORY) break;
  }
  return out;
}
