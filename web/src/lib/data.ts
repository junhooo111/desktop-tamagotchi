/** 서버에서 읽어 오는 것들(1단계는 읽기만 한다). 서버를 바꾸는 호출은 2단계에서. */
import { renderCardFromRow, type CardRow } from '@shared/card-endpoint';
import { ACCESSORIES, VARIANTS, isAccessory, isEffect, isNeck, isSpeciesId, isVariant } from '@shared/species';
import { isProp } from '@shared/art/props';
import { NO_LOOK, type PetLook } from '@shared/pet-look';
import { sanitizeCollection } from '@shared/collection';
import type { PullRecord } from '@shared/pull-history';
import { applyElapsed, type PetState } from '@shared/pet';
import { demoCollection, demoFriends, demoMyPet, demoRanks, isDemo } from './demo';
import { supabase } from './supabase';

export interface PublicProfile {
  found: boolean;
  login?: string;
  speciesId?: string | null;
  xp?: number;
  speciesCount?: number;
  /** 서버가 만든 움직이는 카드(SVG 글자) */
  cardSvg?: string;
  extras?: Record<string, unknown>;
}

/** 공개 프로필: 로그인 없이 읽는다(public_card_data). */
export async function fetchPublicProfile(login: string): Promise<PublicProfile> {
  if (!/^[A-Za-z0-9-]{1,39}$/.test(login)) return { found: false };
  const { data, error } = await supabase.rpc('public_card_data', { p_login: login });
  if (error || !data || (data as { found?: boolean }).found !== true) return { found: false };
  const row = data as CardRow & { extras?: Record<string, unknown>; github_login?: string; species_count?: number };
  const { svg } = renderCardFromRow(row);
  return { found: true, login: row.github_login ?? login, speciesId: row.species_id ?? null, xp: row.xp ?? 0, speciesCount: row.species_count ?? 0, cardSvg: svg, ...(row.extras ? { extras: row.extras } : {}) };
}

/** 내 프로필 카드의 원본 행(배경을 바꿔 미리 그려 보려고 쓴다). 못 읽으면 null */
export async function fetchMyCardRow(): Promise<(CardRow & { github_login?: string }) | null> {
  if (isDemo()) return { found: true, github_login: 'demo-user', species_id: 'fox', xp: 520, species_count: 6, extras: { name: '여름이' } };
  const login = (await supabase.from('profiles').select('github_login')).data?.[0]?.github_login as string | undefined;
  if (!login) return null;
  const { data, error } = await supabase.rpc('public_card_data', { p_login: login });
  return error || !data || (data as { found?: boolean }).found !== true ? null : (data as CardRow);
}

export interface MyCollection {
  login: string | null;
  tickets: number;
  coins: number;
  equippedSpeciesId: string | null;
  /** 종 → 그 종의 가장 높은 경험치(앱이 5분마다 서버에 맞춘다. 최고 레벨·성장 단계는 여기서 계산한다) */
  species: Record<string, number>;
  /** 뽑기 기록(최근 것이 앞). 앱이 계정에 맞춘 저장분에서 읽는다. */
  history: PullRecord[];
  cosmetics: Array<{ kind: string; item_id: string }>;
}

/** 내 컬렉션: 로그인한 사용자 자신의 행만 읽힌다(서버의 행 보안). */
export async function fetchMyCollection(): Promise<MyCollection | null> {
  if (isDemo()) return demoCollection;
  const [profile, pets, cos, save, seen] = await Promise.all([
    supabase.from('profiles').select('user_id, github_login, tickets, coins, equipped_pet_id'),
    // 서버의 읽기 규칙은 경매장에 올라온 남의 펫도 보여 주므로, owner_id 로 내 펫만 거른다.
    supabase.from('pets').select('id, owner_id, species_id, xp'),
    supabase.from('cosmetics').select('kind, item_id'),
    supabase.rpc('save_get'), // 뽑기 기록은 앱의 저장분에 들어 있다(없거나 못 읽어도 컬렉션은 보여 준다)
    supabase.rpc('my_species_seen'), // 도감: 한 번이라도 가져 본 종(팔거나 조합에 써도 남는다). 못 읽어도 지금 가진 동물은 보여 준다
  ]);
  const saved = save.error ? null : (save.data as { data?: { files?: Record<string, unknown> } } | null);
  const history = sanitizeCollection(saved?.data?.files?.['collection.json'], ACCESSORIES, VARIANTS)?.history ?? [];
  const p = profile.data?.[0];
  if (profile.error || !p) return null;
  const mine = (pets.data ?? []).filter((x) => typeof p.user_id === 'string' && x.owner_id === p.user_id);
  const species: Record<string, number> = {};
  for (const pet of mine) species[pet.species_id] = Math.max(species[pet.species_id] ?? 0, pet.xp);
  if (!seen.error && Array.isArray(seen.data)) {
    for (const row of seen.data as Array<{ species_id: string; best_xp: number }>) species[row.species_id] = Math.max(species[row.species_id] ?? 0, row.best_xp);
  }
  const equipped = mine.find((x) => x.id === p.equipped_pet_id)?.species_id ?? null;
  return { login: p.github_login ?? null, tickets: p.tickets, coins: p.coins, equippedSpeciesId: equipped, species, history, cosmetics: cos.data ?? [] };
}

export interface FriendRow {
  friendship_id: string;
  login: string;
  avatar_url: string | null;
  status: 'friend' | 'incoming' | 'outgoing';
  xp: number;
  level: number;
  next_xp: number | null;
  since: string;
  species_id: string | null;
  pet_xp: number | null;
  companion_hours?: number;
}

export async function fetchFriends(): Promise<FriendRow[] | null> {
  if (isDemo()) return demoFriends;
  const { data, error } = await supabase.rpc('friends_list');
  return error || !Array.isArray(data) ? null : (data as FriendRow[]);
}

export const METRICS = [
  ['species', '도감'],
  ['hidden', '히든'],
  ['pets', '펫 수'],
  ['level', '최고 레벨'],
  ['pulls', '뽑기'],
  ['cosmetics', '꾸미기'],
] as const;
export type Metric = (typeof METRICS)[number][0];

export interface RankRow {
  rank: number;
  github_login: string;
  avatar_url: string | null;
  value: number;
  is_me: boolean;
}

export async function fetchLeaderboard(metric: Metric): Promise<RankRow[] | null> {
  if (isDemo()) return demoRanks(metric);
  const { data, error } = await supabase.rpc('leaderboard', { p_metric: metric, p_limit: 20 });
  return error || !Array.isArray(data) ? null : (data as RankRow[]);
}

export interface MyPetView {
  /** 앱이 마지막으로 계정에 맞춘 시각(ISO)과 기기 이름 */
  updatedAt: string;
  device: string | null;
  activeId: string;
  /** 지어 준 이름(없으면 빈 문자열) */
  name: string;
  look: PetLook;
  /** 가진 동물 한 마리 한 마리(같은 종도 따로). petId 는 개체 id, id 는 종. look 은 그 마리가 입고 있는 꾸미기(앱의 개체별 꾸미기) */
  owned: Array<{ petId: string; id: string; xp: number; name: string; active: boolean; look: PetLook }>;
  /** 마지막으로 맞춘 상태에서 now 까지 시간이 흐른 만큼 배고픔·기분·청결을 계산한 현재 상태 */
  petAt: (now: number) => PetState;
}

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** 앱의 pet.json 을 믿지 않고 한 번 걸러서 읽는다(모양이 이상하면 null). */
function readPet(raw: unknown): PetState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (!isSpeciesId(r['speciesId'])) return null;
  const now = Date.now();
  return {
    speciesId: r['speciesId'],
    xp: Math.max(0, num(r['xp'], 0)),
    hunger: Math.max(0, Math.min(100, num(r['hunger'], 70))),
    happiness: Math.max(0, Math.min(100, num(r['happiness'], 70))),
    clean: Math.max(0, Math.min(100, num(r['clean'], 100))),
    lastTickAt: num(r['lastTickAt'], now),
    lastTouchAt: num(r['lastTouchAt'], 0),
  };
}

/**
 * 내 펫 상태: 앱이 계정에 맞춰 둔 저장분(save_get)을 읽는다. 읽기만 한다(웹은 이 저장분을 고치지 않는다 — 앱과 엇갈리지 않게).
 * 색·장식 같은 꾸밈과 이름은 프로필 카드용 값(public_card_data)에서 가져온다.
 */
export async function fetchMyPet(): Promise<MyPetView | null> {
  if (isDemo()) return demoMyPet();
  const { data, error } = await supabase.rpc('save_get');
  if (error || !data) return null;
  const row = data as { updated_at?: string; device?: string | null; data?: { files?: Record<string, unknown> } };
  const files = row.data?.files ?? {};
  const collection = sanitizeCollection(files['collection.json'], ACCESSORIES, VARIANTS);
  if (!collection) return null;
  if (Object.keys(collection.pets).length === 0) return null; // 가진 동물이 없다(앱의 pet.json 은 알 자리표시자라 보여 주지 않는다)
  const live = readPet(files['pet.json']);
  const activeEntry = collection.pets[collection.active];
  const active = live ?? activeEntry?.pet ?? null;
  if (!active) return null;

  const login = (await supabase.from('profiles').select('github_login')).data?.[0]?.github_login as string | undefined;
  const card = login ? await fetchPublicProfile(login) : null;
  const e = (card?.extras ?? {}) as { name?: string; variant?: string; accessory?: string; neck?: string; effect?: string; prop?: string };
  // 개체별 꾸미기는 앱의 저장분(collection.json)이 가장 정확하다. 없는 마리(옛 저장분)만 프로필 카드의 값으로 대신한다.
  const cardLook: PetLook = { ...NO_LOOK, ...(isVariant(e.variant) ? { variant: e.variant } : {}), ...(isAccessory(e.accessory) ? { accessory: e.accessory } : {}), ...(isNeck(e.neck) ? { neck: e.neck } : {}), ...(isEffect(e.effect) ? { effect: e.effect } : {}), ...(isProp(e.prop) ? { prop: e.prop } : {}) };

  const owned = Object.values(collection.pets)
    .map((o) => ({ petId: o.id, id: o.pet.speciesId, xp: o.id === collection.active ? active.xp : o.pet.xp, name: o.name, active: o.id === collection.active, look: o.look ?? (o.id === collection.active ? cardLook : NO_LOOK) }))
    .sort((a, b) => b.xp - a.xp);
  return {
    updatedAt: row.updated_at ?? '',
    device: row.device ?? null,
    activeId: active.speciesId,
    name: typeof e.name === 'string' ? e.name : '',
    look: activeEntry?.look ?? cardLook,
    owned,
    petAt: (now) => applyElapsed(active, now),
  };
}
