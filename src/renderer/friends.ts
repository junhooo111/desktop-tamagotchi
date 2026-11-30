/**
 * 친구 창 화면: 친구 목록·받은 요청·보낸 요청을 보여 주고, 요청/수락/인사/선물/끊기를 메인에 부탁한다.
 * 값은 서버에서 온 것이라(남이 정한 GitHub 아이디가 들어온다) textContent 로만 그린다.
 */
import type { Lang } from '../shared/i18n.js';
import { giftConfirmText } from '../shared/friend-gift.js';
import { SITTING_REWARD, elapsedText, isIncomingRequest, isOutgoingRequest, openWith, otherLogin, rewardReady, type CareKind, type SittingView } from '../shared/sitting.js';
import { initUiLang, localize } from './dom-i18n.js';

export interface FriendRow {
  friendship_id: string;
  friend_id: string;
  login: string;
  avatar_url: string | null;
  status: 'friend' | 'incoming' | 'outgoing';
  xp: number;
  level: number;
  next_xp: number | null;
  since: string;
  waved_today: boolean;
  they_waved_today: boolean;
  species_id: string | null;
  pet_xp: number | null;
  companion_hours?: number;
}
export interface FriendsView {
  ok: boolean;
  message?: string;
  tickets: number;
  rows: FriendRow[];
  /** 지금 내 펫 옆에 데리고 다니는 친구의 friendship_id */
  companionId?: string | null;
  /** 펫 맡아주기(기능이 켜진 때만 있다) */
  sitting?: { list: SittingView[]; canHandOver: boolean };
}
export interface GiftableCosmetic {
  kind: string;
  item: string;
  name: string;
  rarity: string;
}
export interface ActionResult {
  ok: boolean;
  message: string;
  view: FriendsView;
}

interface FriendsApi {
  get(): Promise<FriendsView>;
  request(login: string): Promise<ActionResult>;
  respond(id: string, accept: boolean): Promise<ActionResult>;
  remove(id: string): Promise<ActionResult>;
  wave(id: string): Promise<ActionResult>;
  gift(id: string): Promise<ActionResult>;
  companion?(id: string | null): Promise<ActionResult>;
  cosmetics?(): Promise<GiftableCosmetic[]>;
  giftCosmetic?(id: string, kind: string, item: string): Promise<ActionResult>;
  sittingRequest?(id: string, as: 'owner' | 'sitter'): Promise<ActionResult>;
  sittingRespond?(id: string, accept: boolean): Promise<ActionResult>;
  sittingCancel?(id: string): Promise<ActionResult>;
  sittingCare?(id: string, kind: CareKind): Promise<ActionResult>;
  sittingEnd?(id: string): Promise<ActionResult>;
  close(): void;
  lang?(): Promise<Lang>;
}
declare global {
  interface Window {
    friendsApi: FriendsApi;
  }
}

/** 서버(friend_level)와 같은 레벨별 필요 친밀도. 막대 그래프를 그릴 때만 쓴다. */
export const LEVEL_XP = [0, 20, 60, 120, 200, 320, 480, 700, 1000, 1400] as const;
export const MAX_LEVEL = LEVEL_XP.length;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const has = (id: string): boolean => document.getElementById(id) !== null;

/** 지금 레벨 안에서 얼마나 찼는지(0~1). 마지막 레벨은 꽉 찬다. */
export function levelProgress(xp: number, level: number): number {
  if (level >= MAX_LEVEL) return 1;
  const lo = LEVEL_XP[level - 1] ?? 0;
  const hi = LEVEL_XP[level] ?? lo + 1;
  return Math.max(0, Math.min(1, (xp - lo) / (hi - lo)));
}

/** 레벨 묶음에 따라 배지 색 계열(1~4)을 정한다. */
export function tierOf(level: number): 1 | 2 | 3 | 4 {
  return level >= 8 ? 4 : level >= 5 ? 3 : level >= 3 ? 2 : 1;
}

function button(label: string, onClick: () => void, disabled = false): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function text(tag: string, cls: string, value: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.textContent = value;
  return e;
}

async function act(p: Promise<ActionResult>): Promise<void> {
  const r = await p;
  render(r.view);
  $('note').textContent = r.message;
  localize($('note'));
}

function days(since: string): number {
  const t = Date.parse(since);
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

function friendItem(f: FriendRow, tickets: number, companionId: string | null, sitting?: FriendsView['sitting']): HTMLLIElement {
  const li = document.createElement('li');
  const top = document.createElement('div');
  top.className = 'top';
  const lv = text('span', `lv t${tierOf(f.level)}`, `Lv.${f.level}`);
  const info = document.createElement('div');
  info.className = 'info';
  info.append(text('div', 'name', f.login), text('div', 'sub', `함께한 지 ${days(f.since)}일${(f.companion_hours ?? 0) > 0 ? ` · 함께 다닌 시간 ${f.companion_hours}시간` : ''}${f.they_waved_today ? ' · 오늘 인사를 받았어요' : ''}`));
  top.append(info, lv);

  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  const pct = Math.round(levelProgress(f.xp, f.level) * 100);
  bar.setAttribute('aria-valuenow', String(pct));
  bar.setAttribute('aria-label', `${f.login} 님과의 친밀도`);
  const fill = document.createElement('span');
  fill.style.width = `${pct}%`;
  bar.append(fill);
  const progress = f.level >= MAX_LEVEL ? `친밀도 ${f.xp} · 최고 레벨이에요!` : `친밀도 ${f.xp} / ${f.next_xp ?? f.xp} (다음 레벨까지)`;

  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.append(
    button(f.waved_today ? '인사 완료' : '👋 인사하기', () => void act(window.friendsApi.wave(f.friendship_id)), f.waved_today),
    button('🎟️ 뽑기권 선물', () => confirmTicketGift(f, tickets, actions), tickets < 1),
    button(companionId === f.friendship_id ? '🐾 돌려보내기' : '🐾 데리고 다니기', () => void act(window.friendsApi.companion?.(companionId === f.friendship_id ? null : f.friendship_id) ?? Promise.reject(new Error('no companion'))), f.species_id === null),
    button('🎀 꾸미기 선물', () => void openGift(f, actions)),
    ...sittingButtons(f, actions, sitting),
    button('친구 끊기', () => {
      if (window.confirm(`${f.login} 님과 친구를 끊을까요? 친밀도도 사라져요.`)) void act(window.friendsApi.remove(f.friendship_id));
    }),
  );
  li.append(top, bar, text('div', 'sub', progress), actions);
  return li;
}

/** 뽑기권 선물은 내 뽑기권이 사라지므로, 눌러도 바로 보내지 않고 한 번 더 동의를 받는다. */
function confirmTicketGift(f: FriendRow, tickets: number, actions: HTMLElement): void {
  actions.parentElement?.querySelector('.gift-confirm')?.remove();
  const row = document.createElement('div');
  row.className = 'actions gift-confirm';
  row.setAttribute('role', 'alert');
  row.append(
    text('span', 'sub', giftConfirmText(f.login, tickets)),
    button('선물하기', () => void act(window.friendsApi.gift(f.friendship_id))),
    button('취소', () => row.remove()),
  );
  actions.after(row);
  localize(row);
}

/** 이 친구에게 "내 펫 맡기기" / "돌봐 줄게요" 를 보내는 단추(기능이 켜졌을 때만). 이미 이 친구와 열려 있는 맡김이 있으면 만들지 않는다. */
function sittingButtons(f: FriendRow, actions: HTMLElement, sitting?: FriendsView['sitting']): HTMLButtonElement[] {
  if (!sitting || !window.friendsApi.sittingRequest) return [];
  if (openWith(sitting.list, f.login)) return [];
  return [
    button('🏠 내 펫 맡기기', () => confirmHandOver(f, actions), !sitting.canHandOver),
    button('🤝 돌봐 줄게요', () => void act(window.friendsApi.sittingRequest!(f.friendship_id, 'sitter')), f.species_id === null),
  ];
}

/** 내 펫을 맡기는 것은 주인의 PC 에서 펫이 떠나는 일이라, 보내기 전에 한 번 더 동의를 받는다. */
function confirmHandOver(f: FriendRow, actions: HTMLElement): void {
  actions.parentElement?.querySelector('.hand-over-confirm')?.remove();
  const row = document.createElement('div');
  row.className = 'actions hand-over-confirm';
  row.setAttribute('role', 'alert');
  row.append(
    text('span', 'sub', `${f.login} 님에게 내 펫을 맡아 달라고 부탁할까요? 수락하면 내가 데려오기 전까지 내 PC 에서는 펫이 여행을 떠나요(그동안 ${f.login} 님이 대신 돌봐요).`),
    button('부탁하기', () => void act(window.friendsApi.sittingRequest!(f.friendship_id, 'owner'))),
    button('취소', () => row.remove()),
  );
  actions.after(row);
  localize(row);
}

/** 선물할 꾸미기를 고르는 줄을 펼친다(내 꾸미기 중 팔 수 있는 것만 나온다). */
async function openGift(f: FriendRow, actions: HTMLElement): Promise<void> {
  const list = (await window.friendsApi.cosmetics?.()) ?? [];
  const row = document.createElement('div');
  row.className = 'actions';
  if (list.length === 0) {
    row.append(text('span', 'sub', '선물할 수 있는 꾸미기가 없어요(뽑기로 얻은 꾸미기만 선물할 수 있어요)'));
  } else {
    const select = document.createElement('select');
    select.setAttribute('aria-label', '선물할 꾸미기');
    for (const c of list) {
      const o = document.createElement('option');
      o.value = `${c.kind}:${c.item}`;
      o.textContent = c.name;
      select.append(o);
    }
    row.append(
      select,
      button('보내기', () => {
        const [kind = '', item = ''] = select.value.split(':');
        void act(window.friendsApi.giftCosmetic?.(f.friendship_id, kind, item) ?? Promise.reject(new Error('no gift')));
      }),
    );
  }
  actions.after(row);
  localize(row);
}

function simpleItem(f: FriendRow, buttons: HTMLButtonElement[]): HTMLLIElement {
  const li = document.createElement('li');
  const top = document.createElement('div');
  top.className = 'top';
  const info = document.createElement('div');
  info.className = 'info';
  info.append(text('div', 'name', f.login));
  top.append(info, ...buttons);
  li.append(top);
  return li;
}

const BAR_LABELS: Array<['hunger' | 'happiness' | 'clean', string]> = [['hunger', '배부름'], ['happiness', '기분'], ['clean', '청결']];
const CARES: Array<[CareKind, string]> = [['touch', '쓰다듬기'], ['feed', '밥 주기'], ['play', '놀아주기'], ['wash', '씻기기']];

function statBars(s: SittingView): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'sit-bars';
  for (const [key, label] of BAR_LABELS) {
    const value = Math.max(0, Math.min(100, Math.round(s[key] ?? 0)));
    const line = document.createElement('div');
    line.className = 'sit-bar';
    const track = document.createElement('div');
    track.className = 'bar';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.setAttribute('aria-valuenow', String(value));
    track.setAttribute('aria-label', label);
    const fill = document.createElement('span');
    fill.style.width = `${value}%`;
    track.append(fill);
    line.append(text('span', 'sit-label', label), track, text('span', 'sit-value', String(value)));
    wrap.append(line);
  }
  return wrap;
}

/** 맡아주기 한 건(요청 받음 / 요청 보냄 / 맡기는 중) */
function sittingItem(s: SittingView): HTMLLIElement {
  const li = document.createElement('li');
  const who = otherLogin(s);
  const top = document.createElement('div');
  top.className = 'top';
  const info = document.createElement('div');
  info.className = 'info';
  const api = window.friendsApi;
  const buttons: HTMLButtonElement[] = [];

  if (isIncomingRequest(s)) {
    const ask = s.initiator === 'owner' ? `${who} 님이 펫을 맡아 달라고 부탁했어요` : `${who} 님이 내 펫을 돌봐 주겠대요`;
    info.append(text('div', 'name', who), text('div', 'sub', ask));
    buttons.push(
      button('수락', () => {
        // 내 펫이 떠나는 수락은 한 번 더 확인한다
        if (s.role === 'owner' && !window.confirm(`${who} 님이 내 펫을 돌보게 할까요? 내가 데려오기 전까지 내 PC 에서는 펫이 여행을 떠나요.`)) return;
        void act(api.sittingRespond!(s.id, true));
      }),
      button('거절', () => void act(api.sittingRespond!(s.id, false))),
    );
  } else if (isOutgoingRequest(s)) {
    info.append(text('div', 'name', who), text('div', 'sub', '답을 기다리는 중이에요'));
    buttons.push(button('요청 취소', () => void act(api.sittingCancel!(s.id))));
  } else {
    const mine = s.role === 'sitter';
    info.append(
      text('div', 'name', mine ? `${who} 님의 펫을 돌보는 중` : `${who} 님이 내 펫을 돌보는 중`),
      text('div', 'sub', `${s.level !== undefined ? `Lv.${s.level} · ` : ''}${elapsedText(s, Date.now())} · 돌봄 ${s.care_count}번`),
    );
    buttons.push(button(mine ? '그만두기' : '데려오기', () => {
      if (window.confirm(mine ? `${who} 님의 펫 돌보기를 그만둘까요?` : `내 펫을 데려올까요? ${who} 님의 돌보기가 끝나요.`)) void act(api.sittingEnd!(s.id));
    }));
  }
  top.append(info, ...buttons);
  li.append(top);

  if (s.status === 'active') {
    li.append(statBars(s));
    if (s.role === 'sitter') {
      const care = document.createElement('div');
      care.className = 'actions';
      for (const [kind, label] of CARES) care.append(button(label, () => void act(api.sittingCare!(s.id, kind))));
      li.append(care);
      const hint = rewardReady(s, Date.now())
        ? '뽑기권을 곧 받아요!'
        : s.reward_paid
          ? '이번 돌보기의 뽑기권은 이미 받았어요'
          : `${SITTING_REWARD.hours}시간 이상 이어 가고 돌봄을 ${SITTING_REWARD.cares}번 하면 뽑기권을 받아요`;
      li.append(text('div', 'sub', hint));
    }
  }
  return li;
}

export function render(v: FriendsView): void {
  const note = $('note');
  const friends = $('friends');
  friends.textContent = '';
  $('incoming').textContent = '';
  $('outgoing').textContent = '';
  if (has('sitting')) $('sitting').textContent = '';
  if (!v.ok) {
    if (has('sitting-box')) $('sitting-box').hidden = true;
    $('wallet').textContent = '';
    $('incoming-box').hidden = true;
    $('outgoing-box').hidden = true;
    note.textContent = v.message ?? '친구 목록을 불러오지 못했어요';
    localize();
    return;
  }
  $('wallet').textContent = `내 뽑기권: ${v.tickets}장`;
  const mates = v.rows.filter((r) => r.status === 'friend');
  const incoming = v.rows.filter((r) => r.status === 'incoming');
  const outgoing = v.rows.filter((r) => r.status === 'outgoing');

  $('incoming-box').hidden = incoming.length === 0;
  for (const f of incoming) {
    $('incoming').append(
      simpleItem(f, [button('수락', () => void act(window.friendsApi.respond(f.friendship_id, true))), button('거절', () => void act(window.friendsApi.respond(f.friendship_id, false)))]),
    );
  }
  if (has('sitting-box')) {
    const open = (v.sitting?.list ?? []).filter((s) => s.status === 'requested' || s.status === 'active');
    $('sitting-box').hidden = open.length === 0;
    for (const s of open) $('sitting').append(sittingItem(s));
  }
  for (const f of mates) friends.append(friendItem(f, v.tickets, v.companionId ?? null, v.sitting));
  if (mates.length === 0) {
    const li = document.createElement('li');
    li.className = 'sub';
    li.textContent = '아직 친구가 없어요. 위에 친구의 GitHub 아이디를 적어 요청해 보세요 (그 친구도 이 앱에 로그인한 적이 있어야 해요).';
    friends.append(li);
  }
  $('outgoing-box').hidden = outgoing.length === 0;
  for (const f of outgoing) $('outgoing').append(simpleItem(f, [button('요청 취소', () => void act(window.friendsApi.remove(f.friendship_id)))]));
  localize();
}

async function load(): Promise<void> {
  render(await window.friendsApi.get());
}

function init(): void {
  $('add').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $<HTMLInputElement>('login');
    const login = input.value.trim().replace(/^@/, '');
    if (!login) return;
    input.value = '';
    void act(window.friendsApi.request(login));
  });
  $('close').addEventListener('click', () => window.friendsApi.close());
  void initUiLang(window.friendsApi.lang?.bind(window.friendsApi)).then(load);
}

if (typeof window !== 'undefined' && 'friendsApi' in window) init();
