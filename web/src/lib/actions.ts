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
