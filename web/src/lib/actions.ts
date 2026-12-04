/**
 * 서버를 바꾸는 호출(웹 2단계): 뽑기·경매장·친구. 규칙(상한·보상·거래)은 모두 서버 함수가 정한다 — 웹은 부르기만 한다.
 * 데모 모드(?demo=1, 개발 서버 전용)에서는 서버를 부르지 않고 성공한 것처럼 돌려준다.
 */
import { friendlyError } from './errors';
import { isDemo } from './demo';
import { supabase } from './supabase';

/**
 * 서버가 앱 버전을 검사하는 함수(뽑기)에 보내는 값. 웹은 늘 최신이라서 아주 큰 버전을 보낸다
 * (서버의 min_client_version 을 올려도 웹이 막히지 않는다).
 */
export const WEB_CLIENT_VERSION = '999.0.0';

export type Result<T> = { ok: true; data: T } | { ok: false; message: string };

async function call<T>(fn: string, args?: Record<string, unknown>, demo?: T): Promise<Result<T>> {
  if (isDemo()) return { ok: true, data: (demo ?? (null as T)) };
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) return { ok: false, message: friendlyError(error.message) };
    return { ok: true, data: data as T };
  } catch (e) {
    return { ok: false, message: friendlyError(e instanceof Error ? e.message : String(e)) };
  }
}

// ---- 뽑기 ----
export interface SpeciesPull { species_id: string; rarity: string; tickets: number }
export interface CosmeticPull { kind: string; item_id: string; rarity?: string; tickets: number }
export const pullSpecies = (): Promise<Result<SpeciesPull>> => call('gacha_pull', { p_client_version: WEB_CLIENT_VERSION }, { species_id: 'panda', rarity: 'special', tickets: 1 });
export const pullCosmetic = (): Promise<Result<CosmeticPull>> => call('gacha_cosmetic', { p_client_version: WEB_CLIENT_VERSION }, { kind: 'prop', item_id: 'kite', rarity: 'rare', tickets: 1 });
export const claimDaily = (): Promise<Result<{ granted: number; tickets: number }>> => call('claim_daily_ticket', undefined, { granted: 1, tickets: 5 });

// ---- 친구 ----
export const friendRequest = (login: string): Promise<Result<{ status: string }>> => call('friend_request', { p_login: login }, { status: 'pending' });
export const friendRespond = (id: string, accept: boolean): Promise<Result<null>> => call('friend_respond', { p_friendship: id, p_accept: accept });
export const friendRemove = (id: string): Promise<Result<null>> => call('friend_remove', { p_friendship: id });
export interface FriendAction { granted?: number; level?: number; leveled_up?: boolean; tickets_each?: number }
export const friendWave = (id: string): Promise<Result<FriendAction>> => call('friend_wave', { p_friendship: id }, { granted: 3 });
export const friendGiftTicket = (id: string): Promise<Result<FriendAction>> => call('friend_gift_ticket', { p_friendship: id }, { granted: 5 });

// ---- 경매장 ----
export interface PetListing { listing_id: string; price: number; species_id: string; species_name: string; rarity: string; level: number; seller_login: string; is_mine: boolean }
export interface MyPet { pet_id: string; species_id: string; species_name: string; rarity: string; level: number; equipped: boolean; listing_id: string | null; price: number | null }
export interface CosListing { listing_id: string; kind: string; item_id: string; rarity: string; price: number; seller_login: string; is_mine: boolean }
export interface MyCosmetic { kind: string; item_id: string; rarity: string; tradable: boolean; listing_id: string | null; price: number | null }
export interface MarketData { listings: PetListing[]; pets: MyPet[]; cosListings: CosListing[]; myCosmetics: MyCosmetic[]; coins: number; tickets: number }

export async function fetchMarket(): Promise<Result<MarketData>> {
  if (isDemo()) return { ok: true, data: demoMarket };
  const [a, b, c, d, p] = await Promise.all([
    supabase.rpc('market_listings', { p_limit: 50 }),
    supabase.rpc('my_pets'),
    supabase.rpc('cosmetic_listings_active', { p_limit: 60 }),
    supabase.rpc('my_cosmetics'),
    supabase.from('profiles').select('coins, tickets'),
  ]);
  const bad = a.error ?? b.error ?? c.error ?? d.error;
  if (bad) return { ok: false, message: friendlyError(bad.message) };
  return { ok: true, data: { listings: (a.data ?? []) as PetListing[], pets: (b.data ?? []) as MyPet[], cosListings: (c.data ?? []) as CosListing[], myCosmetics: (d.data ?? []) as MyCosmetic[], coins: p.data?.[0]?.coins ?? 0, tickets: p.data?.[0]?.tickets ?? 0 } };
}

/** 뽑기권 사기: 1장 = 100 게임머니(서버가 정한다), 하루 제한 없음, 한 번에 1~1,000장 */
export const TICKET_PRICE = 100;
export const buyTickets = (count: number): Promise<Result<unknown>> => call('buy_tickets', { p_count: count });

export const buyListing = (id: string): Promise<Result<unknown>> => call('buy_listing', { p_listing_id: id });
export const cancelListing = (id: string): Promise<Result<unknown>> => call('cancel_listing', { p_listing_id: id });
export const createListing = (petId: string, price: number): Promise<Result<unknown>> => call('create_listing', { p_pet_id: petId, p_price: price });
export const buyCosmeticListing = (id: string): Promise<Result<unknown>> => call('buy_cosmetic_listing', { p_listing_id: id });
export const cancelCosmeticListing = (id: string): Promise<Result<unknown>> => call('cancel_cosmetic_listing', { p_listing_id: id });
export const createCosmeticListing = (kind: string, item: string, price: number): Promise<Result<unknown>> => call('create_cosmetic_listing', { p_kind: kind, p_item: item, p_price: price });

// ---- 일일 미션(읽기만: 진행은 앱에서 쌓인다) ----
export interface MissionState { pet: number; care: number; learn: number; social: number; goals: { pet: number; care: number; learn: number; social: number }; completed: boolean; streak: number }
export async function fetchMissions(): Promise<MissionState | null> {
  if (isDemo()) return { pet: 3, care: 2, learn: 0, social: 0, goals: { pet: 3, care: 5, learn: 1, social: 1 }, completed: false, streak: 2 };
  const r = await call<MissionState>('mission_state');
  return r.ok ? r.data : null;
}

const demoMarket: MarketData = {
  coins: 1240,
  tickets: 4,
  listings: [
    { listing_id: 'l1', price: 90, species_id: 'fox', species_name: '여우', rarity: 'common', level: 7, seller_login: 'kim', is_mine: false },
    { listing_id: 'l2', price: 700, species_id: 'griffin', species_name: '그리핀', rarity: 'legend', level: 12, seller_login: 'lee', is_mine: false },
  ],
  pets: [
    { pet_id: 'p1', species_id: 'fox', species_name: '여우', rarity: 'common', level: 8, equipped: true, listing_id: null, price: null },
    { pet_id: 'p2', species_id: 'cat', species_name: '고양이', rarity: 'common', level: 3, equipped: false, listing_id: null, price: null },
  ],
  cosListings: [
    { listing_id: 'c1', kind: 'prop', item_id: 'fish', rarity: 'rare', price: 150, seller_login: 'park', is_mine: false },
    { listing_id: 'c2', kind: 'neck', item_id: 'goldchain', rarity: 'legend', price: 800, seller_login: 'han', is_mine: false },
  ],
  myCosmetics: [
    { kind: 'prop', item_id: 'ball', rarity: 'uncommon', tradable: true, listing_id: null, price: null },
    { kind: 'prop', item_id: 'kite', rarity: 'rare', tradable: true, listing_id: 'c9', price: 200 },
  ],
};

// ---- 프로필 카드 배경(앱의 꾸미기 창과 같은 서버 함수) ----
export interface BackgroundState { owned: string[]; selected: string; price: number; coins: number }
export async function fetchBackgrounds(): Promise<Result<BackgroundState>> {
  if (isDemo()) return { ok: true, data: { owned: ['city'], selected: 'night', price: 500, coins: 1240 } };
  const [mine, p] = await Promise.all([supabase.rpc('my_card_backgrounds'), supabase.from('profiles').select('coins')]);
  if (mine.error) return { ok: false, message: friendlyError(mine.error.message) };
  const d = (mine.data ?? {}) as { owned?: unknown; selected?: unknown; price?: unknown };
  return { ok: true, data: { owned: Array.isArray(d.owned) ? d.owned.filter((x): x is string => typeof x === 'string') : [], selected: typeof d.selected === 'string' ? d.selected : 'night', price: typeof d.price === 'number' ? d.price : 500, coins: p.data?.[0]?.coins ?? 0 } };
}
export const buyBackground = (bg: string): Promise<Result<unknown>> => call('buy_card_background', { p_bg: bg });
export const setBackground = (bg: string): Promise<Result<unknown>> => call('set_card_background', { p_bg: bg });

// ---- 내 동물 관리: 닉네임·잠금·대표 지정(앱의 내 동물 목록과 같은 서버 함수) ----
export interface ManagedPet { pet_id: string; species_id: string; species_name: string; rarity: string; level: number; xp: number; equipped: boolean; listing_id: string | null; locked: boolean; name: string | null }
export async function fetchManagedPets(): Promise<Result<ManagedPet[]>> {
  if (isDemo()) return { ok: true, data: [
    { pet_id: 'p1', species_id: 'fox', species_name: '여우', rarity: 'common', level: 8, xp: 520, equipped: true, listing_id: null, locked: true, name: '여름이' },
    { pet_id: 'p2', species_id: 'cat', species_name: '고양이', rarity: 'common', level: 3, xp: 160, equipped: false, listing_id: null, locked: false, name: null },
  ] };
  const r = await supabase.rpc('my_pets');
  if (r.error) return { ok: false, message: friendlyError(r.error.message) };
  return { ok: true, data: (r.data ?? []) as ManagedPet[] };
}
export const setPetName = (petId: string, name: string): Promise<Result<string>> => call('pet_set_name', { p_pet: petId, p_name: name }, name);
export const setPetLocked = (petId: string, locked: boolean): Promise<Result<boolean>> => call('pet_set_locked', { p_pet: petId, p_locked: locked }, locked);
export const equipPet = (petId: string): Promise<Result<null>> => call('equip_pet', { p_pet_id: petId });

// ---- 랭킹 공개 여부 ----
export async function fetchRankingVisible(): Promise<boolean | null> {
  if (isDemo()) return true;
  const r = await supabase.from('profiles').select('show_in_ranking');
  const v = r.data?.[0]?.show_in_ranking;
  return r.error || typeof v !== 'boolean' ? null : v;
}
export const setRankingVisible = (visible: boolean): Promise<Result<null>> => call('set_ranking_visibility', { p_visible: visible });

// ---- 조합(같은 등급 3개 → 다음 등급, 확률은 서버가 정한다) ----
export interface FusionRow { kind: 'pet' | 'cosmetic'; tier: string; chance: number; fails: number }
export interface FuseResult { success: boolean; tier: string; next: string; chance: number; fails: number; pet_id?: string | null; species_id?: string | null; kind?: string | null; item_id?: string | null; rarity?: string | null }
export async function fetchFusionState(): Promise<FusionRow[]> {
  if (isDemo()) return ['common', 'uncommon', 'rare', 'special', 'legend'].map((tier, i) => ({ kind: 'pet' as const, tier, chance: [0.8, 0.6, 0.4, 0.2, 0.1][i] as number, fails: i === 0 ? 2 : 0 }));
  const r = await supabase.rpc('fusion_state');
  return r.error || !Array.isArray(r.data) ? [] : (r.data as FusionRow[]);
}
export const fusePets = (ids: string[]): Promise<Result<FuseResult>> => call('pet_fuse', { p_pets: ids }, { success: true, tier: 'common', next: 'uncommon', chance: 0.8, fails: 0, pet_id: 'x', species_id: 'dog' });
export const fuseCosmetics = (items: Array<{ kind: string; item_id: string }>): Promise<Result<FuseResult>> => call('cosmetic_fuse', { p_items: items }, { success: false, tier: 'common', next: 'uncommon', chance: 0.8, fails: 1 });
export async function fetchMyCosmetics(): Promise<Result<MyCosmetic[]>> {
  if (isDemo()) return { ok: true, data: demoMarket.myCosmetics };
  const r = await supabase.rpc('my_cosmetics');
  return r.error ? { ok: false, message: friendlyError(r.error.message) } : { ok: true, data: (r.data ?? []) as MyCosmetic[] };
}

// ---- 꾸미기 선물(뽑기로만 얻는 꾸미기를 친구에게, 하루 3번) ----
export const giftCosmetic = (friendshipId: string, kind: string, item: string): Promise<Result<FriendAction>> => call('friend_gift_cosmetic', { p_friendship: friendshipId, p_kind: kind, p_item: item }, { granted: 5 });
