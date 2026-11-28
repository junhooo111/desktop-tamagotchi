/** 서버에서 읽어 오는 것들(1단계는 읽기만 한다). 서버를 바꾸는 호출은 2단계에서. */
import { renderCardFromRow, type CardRow } from '@shared/card-endpoint';
import { demoCollection, demoFriends, demoRanks, isDemo } from './demo';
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

export interface MyCollection {
  login: string | null;
  tickets: number;
  coins: number;
  equippedSpeciesId: string | null;
  /** 종 → 그 종의 가장 높은 경험치 */
  species: Record<string, number>;
  cosmetics: Array<{ kind: string; item_id: string }>;
}

/** 내 컬렉션: 로그인한 사용자 자신의 행만 읽힌다(서버의 행 보안). */
export async function fetchMyCollection(): Promise<MyCollection | null> {
  if (isDemo()) return demoCollection;
  const [profile, pets, cos] = await Promise.all([
    supabase.from('profiles').select('github_login, tickets, coins, equipped_pet_id'),
    supabase.from('pets').select('id, species_id, xp'),
    supabase.from('cosmetics').select('kind, item_id'),
  ]);
  const p = profile.data?.[0];
  if (profile.error || !p) return null;
  const species: Record<string, number> = {};
  for (const pet of pets.data ?? []) species[pet.species_id] = Math.max(species[pet.species_id] ?? 0, pet.xp);
  const equipped = (pets.data ?? []).find((x) => x.id === p.equipped_pet_id)?.species_id ?? null;
  return { login: p.github_login ?? null, tickets: p.tickets, coins: p.coins, equippedSpeciesId: equipped, species, cosmetics: cos.data ?? [] };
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
