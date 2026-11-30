/**
 * 펫 맡아주기(앱 쪽 공용 부분): 서버가 돌려주는 맡김의 모양, 화면이 쓰는 판단, 바뀐 점을 펫의 말로 바꾸는 것.
 * 순수 함수라서 창·서버 없이 시험한다. 서버 규칙은 supabase/migrations/0037_pet_sitting.sql, 설계는 docs/pet-sitting-design.md.
 */

/**
 * 맡아주기 기능을 켜는 스위치. 서버(0037)·돌보미 쪽·주인 쪽(여행 팻말·돌아와서 합치기)이 모두 만들어져서 켠다(2026-11-30).
 * 실제 두 계정 시험을 거치지 않고 켰으므로(설계 문서 9장), 문제가 생기면 이 값을 false 로 돌려 릴리스하면 기능이 숨겨진다.
 * 합치기 전에는 이 PC 의 저장 파일을 항상 백업한다(userData/backups).
 */
export const PET_SITTING_ENABLED = true;

/** 돌보미가 뽑기권을 받는 조건(서버가 판정한다. 화면에서 "곧 받아요" 안내에만 쓴다) */
export const SITTING_REWARD = { hours: 6, cares: 3 } as const;

export type SittingStatus = 'requested' | 'active' | 'ended' | 'declined' | 'cancelled' | 'expired';
export type SittingRole = 'owner' | 'sitter';
export type CareKind = 'touch' | 'feed' | 'play' | 'wash';

/** 서버 my_sittings / sitting_state 가 돌려주는 한 건(돌보미에게는 종·이름·경험치가 오지 않는다) */
export interface SittingView {
  id: string;
  status: SittingStatus;
  role: SittingRole;
  initiator: SittingRole;
  requested_at: string;
  started_at: string | null;
  ended_at: string | null;
  care_count: number;
  reward_paid: boolean;
  end_reason: string | null;
  hunger?: number;
  happiness?: number;
  clean?: number;
  level?: number;
  /** 주인에게만 */
  sitter_login?: string;
  owner_applied?: boolean;
  species_id?: string;
  xp?: number;
  xp_gained?: number;
  /** 돌보미에게만 */
  owner_login?: string;
}

const isStatus = (v: unknown): v is SittingStatus => typeof v === 'string' && ['requested', 'active', 'ended', 'declined', 'cancelled', 'expired'].includes(v);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.length <= 80 ? v : undefined);

/** 서버가 준 목록을 안전하게 읽는다(모양이 이상한 줄은 버린다). */
export function parseSittings(raw: unknown): SittingView[] {
  if (!Array.isArray(raw)) return [];
  const out: SittingView[] = [];
  for (const r of raw) {
    if (typeof r !== 'object' || r === null) continue;
    const e = r as Record<string, unknown>;
    if (typeof e['id'] !== 'string' || !isStatus(e['status'])) continue;
    if (e['role'] !== 'owner' && e['role'] !== 'sitter') continue;
    const view: SittingView = {
      id: e['id'],
      status: e['status'],
      role: e['role'],
      initiator: e['initiator'] === 'sitter' ? 'sitter' : 'owner',
      requested_at: str(e['requested_at']) ?? '',
      started_at: str(e['started_at']) ?? null,
      ended_at: str(e['ended_at']) ?? null,
      care_count: Math.max(0, Math.floor(num(e['care_count']) ?? 0)),
      reward_paid: e['reward_paid'] === true,
      end_reason: str(e['end_reason']) ?? null,
    };
    const h = num(e['hunger']);
    const p = num(e['happiness']);
    const c = num(e['clean']);
    const lv = num(e['level']);
    if (h !== undefined) view.hunger = h;
    if (p !== undefined) view.happiness = p;
    if (c !== undefined) view.clean = c;
    if (lv !== undefined) view.level = lv;
    const sl = str(e['sitter_login']);
    const ol = str(e['owner_login']);
    const sp = str(e['species_id']);
    const xp = num(e['xp']);
    const xg = num(e['xp_gained']);
    if (sl) view.sitter_login = sl;
    if (ol) view.owner_login = ol;
    if (sp) view.species_id = sp;
    if (xp !== undefined) view.xp = xp;
    if (xg !== undefined) view.xp_gained = xg;
    if (typeof e['owner_applied'] === 'boolean') view.owner_applied = e['owner_applied'];
    out.push(view);
  }
  return out;
}

/** 내가 응답해야 하는 요청(상대가 먼저 낸 것) */
export const isIncomingRequest = (s: SittingView): boolean => s.status === 'requested' && s.initiator !== s.role;
/** 내가 냈고 상대의 응답을 기다리는 요청 */
export const isOutgoingRequest = (s: SittingView): boolean => s.status === 'requested' && s.initiator === s.role;
/** 요청 중이거나 맡기는 중인 것 */
export const isOpen = (s: SittingView): boolean => s.status === 'requested' || s.status === 'active';

/** 맡기 시작한 뒤 흐른 시간(시간 단위, 소수) */
export function hoursSince(s: SittingView, now: number): number {
  const t = s.started_at ? Date.parse(s.started_at) : NaN;
  return Number.isNaN(t) ? 0 : Math.max(0, (now - t) / 3_600_000);
}

/** "N시간 M분째" 같은 짧은 경과 표시 */
export function elapsedText(s: SittingView, now: number): string {
  const minutes = Math.floor(hoursSince(s, now) * 60);
  if (minutes < 1) return '방금 시작했어요';
  if (minutes < 60) return `${minutes}분째`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}시간째` : `${h}시간 ${m}분째`;
}

/** 돌보미가 뽑기권을 받아 갈 수 있는 상태인지(서버가 최종 판정한다) */
export function rewardReady(s: SittingView, now: number): boolean {
  return s.role === 'sitter' && s.status === 'active' && !s.reward_paid && s.care_count >= SITTING_REWARD.cares && hoursSince(s, now) >= SITTING_REWARD.hours;
}

/** 이 친구(friendship 이 아니라 로그인 이름 기준)와 열려 있는 맡김이 있는지 */
export function openWith(list: readonly SittingView[], login: string): SittingView | undefined {
  return list.find((s) => isOpen(s) && (s.role === 'owner' ? s.sitter_login : s.owner_login) === login);
}

// ---- 바뀐 점 알리기 ----

export type SittingEvent =
  | { kind: 'incoming'; s: SittingView }
  | { kind: 'accepted'; s: SittingView }
  | { kind: 'declined'; s: SittingView }
  | { kind: 'withdrawn'; s: SittingView }
  | { kind: 'ended'; s: SittingView };

/**
 * 이전에 알던 상태(id → status)와 새 목록을 비교해 사용자에게 알릴 일을 고른다.
 * 처음 읽을 때(prev 가 null)는 알리지 않고 기준만 잡는다. mine 은 내가 직접 끝내거나 응답한 맡김이라 알리지 않는다.
 */
export function diffSittings(prev: ReadonlyMap<string, SittingStatus> | null, next: readonly SittingView[], mine: ReadonlySet<string> = new Set()): SittingEvent[] {
  if (!prev) return [];
  const events: SittingEvent[] = [];
  for (const s of next) {
    const before = prev.get(s.id);
    if (before === s.status) continue;
    if (!before) {
      if (isIncomingRequest(s)) events.push({ kind: 'incoming', s });
      continue;
    }
    if (mine.has(s.id)) continue;
    if (before === 'requested') {
      if (s.status === 'active' && s.initiator === s.role) events.push({ kind: 'accepted', s });
      else if (s.status === 'declined' && s.initiator === s.role) events.push({ kind: 'declined', s });
      else if ((s.status === 'cancelled' || s.status === 'expired') && s.initiator !== s.role) events.push({ kind: 'withdrawn', s });
    } else if (before === 'active' && s.status === 'ended') {
      events.push({ kind: 'ended', s });
    }
  }
  return events;
}

/** 상대 이름(주인이면 돌보미, 돌보미면 주인) */
export const otherLogin = (s: SittingView): string => (s.role === 'owner' ? s.sitter_login : s.owner_login) ?? '친구';

/** 펫이 하는 말 */
export function eventText(e: SittingEvent, L: (ko: string, en: string) => string): string {
  const who = otherLogin(e.s);
  switch (e.kind) {
    case 'incoming':
      return e.s.initiator === 'owner' ? L(`🏠 ${who} 님이 펫을 맡아 달라고 해요! 친구 창에서 답해 주세요`, `🏠 ${who} asked you to look after their pet! Answer in the Friends window`) : L(`🤝 ${who} 님이 내 펫을 돌봐 주겠대요! 친구 창에서 답해 주세요`, `🤝 ${who} offers to look after your pet! Answer in the Friends window`);
    case 'accepted':
      return e.s.role === 'owner' ? L(`🏠 ${who} 님이 내 펫을 맡아 줬어요!`, `🏠 ${who} is looking after your pet!`) : L(`🤝 ${who} 님이 맡아 달라는 요청을 받아 줬어요!`, `🤝 ${who} accepted your offer!`);
    case 'declined':
      return L(`${who} 님이 요청을 거절했어요`, `${who} declined your request`);
    case 'withdrawn':
      return L(`${who} 님이 요청을 거뒀어요`, `${who} withdrew the request`);
    case 'ended':
      return e.s.role === 'owner' ? L(`🏠 ${who} 님이 돌보기를 마쳤어요`, `🏠 ${who} finished looking after your pet`) : L(`🏠 ${who} 님이 펫을 데려갔어요. 고마워요!`, `🏠 ${who} took their pet back. Thank you!`);
  }
}
