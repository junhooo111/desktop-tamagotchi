/**
 * 서버 판정 게임: 로그인한 사용자의 뽑기·뽑기권·컬렉션은 서버가 기준이다(docs/server-roadmap.md 의 C 단계).
 *
 * 이 모듈은 서버 함수 호출과 "서버 상태 → 앱의 컬렉션" 변환만 맡는다. 화면·Electron 은 밖에서 받는다.
 *   * 뽑기·꾸미기 뽑기·출석·뽑기권 획득은 서버 함수로 보낸다. 서버에 닿지 않으면 뽑기는 하지 않고(안내), 획득은 대기열에 두었다가 다시 보낸다(열쇠가 있어서 두 번 받지 않는다).
 *   * 서버의 뽑기권·천장·가진 동물·꾸미기를 앱의 컬렉션에 덮어쓴다. 동물의 돌봄 상태(배고픔 등)와 이름은 앱에 있는 그대로 둔다.
 */
import { packParam, sanitizePacks, type PackChoice } from '../shared/packs.js';
import fs from 'node:fs';
import path from 'node:path';
import type { RpcResult } from './account-sync.js';
import { PULLED_START_XP, newOwned, petList, recordSeen, type Collection, type OwnedPet } from '../shared/collection.js';
import { levelOf } from '../shared/pet.js';
import { isAccessory, isEffect, isNeck, isProp, isSpeciesId, isVariant, rarityOf } from '../shared/species.js';
import { PITY_RESETS_ON, isRarity, type Rarity } from '../shared/rarity.js';
import { cosmeticTradable } from '../shared/cosmetics.js';
import { parseSittings, type CareKind, type SittingView } from '../shared/sitting.js';

export interface ServerRpc {
  call<T>(fn: string, args?: Record<string, unknown>): Promise<RpcResult<T>>;
  select<T>(table: string, columns: string): Promise<RpcResult<T[]>>;
  /** 서버 쪽 Edge Function 을 부른다(로그인한 사용자의 JWT 가 자동으로 붙는다). */
  invoke?<T>(name: string): Promise<RpcResult<T>>;
}

/** 친구 목록 한 줄(friends_list). status: friend=친구, incoming=받은 요청, outgoing=보낸 요청 */
export interface FriendRow {
  friendship_id: string;
  friend_id: string;
  login: string;
  avatar_url: string | null;
  status: 'friend' | 'incoming' | 'outgoing';
  xp: number;
  level: number;
  next_xp: number;
  since: string;
  waved_today: boolean;
  they_waved_today: boolean;
  species_id: string | null;
  pet_xp: number | null;
  /** 함께 데리고 다닌 시간(시간 단위). 서버가 오래된 버전이면 없다. */
  companion_hours?: number;
}

/** 인사/선물 결과 */
export interface FriendActionResult {
  granted: number;
  level: number;
  leveled_up?: boolean;
  tickets_each?: number;
  mutual?: boolean;
  tickets?: number;
}

/** 경매장에서 팔린 내 꾸미기 한 건(my_cosmetic_sales) */
export interface CompanionInfo {
  friendship_id: string;
  friend_id: string;
  login: string;
  species_id: string;
  pet_xp: number;
  friend_level: number;
  /** 친구가 정한 꾸밈(서버가 걸러 둔 값: variant·accessory·neck·effect) */
  extras?: Record<string, unknown> | null;
}
export interface CompanionTick {
  granted: boolean;
  pet_xp: number;
  friendship_xp?: number;
  level?: number;
  leveled_up?: boolean;
  reason?: string;
}

export interface FriendHighlight {
  login: string;
  kind: string;
  item_id: string;
  rarity: string;
  at: string;
}

/** 지금 열려 있는 기간 한정 이벤트(효과는 서버가 적용한다. 앱은 알려 주기만 한다) */
export interface GameEvent {
  id: string;
  title_ko: string;
  title_en: string;
  ends_at: string;
  mission_bonus: number;
  companion_mult: number;
}

export type MissionKind = 'pet' | 'care' | 'learn' | 'social';
/** 오늘의 일일 미션 현황(서버가 알려 준다) */
export interface MissionState {
  pet: number;
  care: number;
  learn: number;
  social: number;
  goals: Record<MissionKind, number>;
  completed: boolean;
  /** 연속으로 모두 채운 날 수 */
  streak: number;
  /** 이번 보고로 받은 뽑기권(없으면 0) */
  reward: number;
}

export interface CosmeticSaleRow {
  listing_id: string;
  price: number;
  kind: 'accessory' | 'variant' | 'neck' | 'effect' | 'prop';
  item_id: string;
  buyer_login: string;
  sold_at: string;
}
/** 친구에게 받은 꾸미기 선물 한 건(cosmetic_gifts_received) */
export interface CosmeticGiftRow {
  kind: 'accessory' | 'variant' | 'neck' | 'effect' | 'prop';
  item_id: string;
  from_login: string;
  created_at: string;
}

/** 경매장에서 팔린 내 펫 한 건(my_sales) */
export interface SaleRow {
  listing_id: string;
  price: number;
  species_id: string;
  species_name: string;
  level: number;
  buyer_login: string;
  sold_at: string;
}

/** 조합 현황 한 줄(fusion_state) */
export interface FusionStateRow {
  kind: 'pet' | 'cosmetic';
  tier: string;
  chance: number;
  /** 지금까지 이 등급에서 연속으로 실패한 횟수(4 가 되면 다음은 확정) */
  fails: number;
}

/** 조합 결과(pet_fuse / cosmetic_fuse). 실패하면 새로 얻은 것이 없다. */
export interface FuseResult {
  success: boolean;
  tier: string;
  next: string;
  chance: number;
  fails: number;
  /** 동물 조합 성공 시 */
  pet_id?: string | null;
  species_id?: string | null;
  /** 꾸미기 조합 성공 시 */
  kind?: string | null;
  item_id?: string | null;
  rarity?: string | null;
}

/** 경험치 쿠폰을 쓴 결과(서버가 정한 값) */
export interface CouponResult {
  target_xp: number;
  gained: number;
  used: number;
  xp_coupons: number;
}

export interface FeedResult {
  target_xp: number;
  gained: number;
  eaten: number;
}

/** 서버가 가진 동물 한 마리(pets 표의 내 행) */
export interface ServerPet {
  id: string;
  speciesId: string;
  xp: number;
  locked: boolean;
  /** 닉네임(없으면 빈 문자열) */
  name: string;
  /** 얻은 시각(ms). 서버가 알려 주지 않으면 0 */
  createdAt: number;
}

export interface ServerState {
  tickets: number;
  /** 게임머니(경매장에서 쓰는 재화) */
  coins: number;
  /** 경험치 쿠폰(성장 창에서 동물에게 쓴다). 옛 서버에는 없다. */
  xpCoupons?: number;
  /** 이 계정이 로컬 진행을 이미 서버로 가져왔는가(가져온 뒤에는 서버가 가진 동물이 기준이다) */
  imported: boolean;
  pity: number;
  equippedSpecies: string | null;
  /** 서버가 키우는 동물로 알고 있는 개체 id */
  equippedPetId: string | null;
  /** 가진 동물 한 마리 한 마리(내 것만) */
  pets: ServerPet[];
  /** 가진 동물 종 → 가장 경험치가 높은 개체의 경험치 */
  species: Record<string, number>;
  /** 도감: 한 번이라도 가져 본 종 → 그 종으로 키워 본 가장 높은 경험치(팔거나 조합에 써도 남는다). 옛 서버에는 없다. */
  seen?: Record<string, number>;
  accessories: string[];
  variants: string[];
  /** 뽑기로 얻은 목 장식과 효과(서버가 알려 준다) */
  necks?: string[];
  effects?: string[];
  props?: string[];
}

export interface Grant {
  kind: 'uptime' | 'care' | 'level' | 'gift' | 'update';
  amount: number;
  key: string;
}

export interface PullResult {
  speciesId: string;
  rarity: string;
  tickets: number;
  /** 서버가 만든 새 개체의 id */
  petId: string;
}
export interface CosmeticResult {
  kind: 'accessory' | 'variant' | 'neck' | 'effect' | 'prop';
  itemId: string;
  /** 서버가 알려 준 등급(없으면 앱의 표로 안다) */
  rarity?: string;
  tickets: number;
}

const MAX_PENDING = 100;

/** 서버 오류 코드를 사용자에게 보일 문구로 바꾼다. */
export function friendlyError(message: string): string {
  if (/client_outdated/.test(message)) return '앱이 오래돼서 뽑을 수 없어요. 새 버전으로 업데이트해 주세요 (뽑기권은 그대로예요)';
  if (/insufficient_tickets/.test(message)) return '뽑기권이 모자라요';
  if (/not_configured/.test(message)) return '아직 GitHub 연동이 준비되지 않았어요';
  if (/github_unavailable/.test(message)) return 'GitHub 에서 기여 수를 읽지 못했어요. 잠시 뒤에 다시 시도해요';
  if (/all_collected/.test(message)) return '꾸미기를 모두 모았어요!';
  if (/insufficient_coins/.test(message)) return '게임머니가 모자라요';
  if (/already_owned/.test(message)) return '이미 가진 배경이에요';
  if (/unknown_background/.test(message)) return '없는 배경이에요';
  if (/insufficient_coupons/.test(message)) return '경험치 먹이가 모자라요';
  if (/xp_full/.test(message)) return '이 동물은 경험치가 이미 가득 찼어요';
  if (/invalid_count/.test(message)) return '1~1,000 사이의 정수로 써 주세요';
  if (/pet_away/.test(message)) return '지금 친구에게 맡겨 둔 펫이에요. 데려온 뒤에 해 주세요';
  if (/need_three/.test(message)) return '서로 다른 3개를 골라 주세요';
  if (/mixed_rarity/.test(message)) return '같은 등급끼리만 조합할 수 있어요';
  if (/max_rarity|tier_empty/.test(message)) return '이 등급은 더 올릴 수 없어요';
  if (/tier_complete/.test(message)) return '다음 등급 꾸미기를 이미 다 모았어요 (재료는 그대로예요)';
  if (/pet_active/.test(message)) return '키우는 동물은 재료로 쓸 수 없어요';
  if (/pet_locked/.test(message)) return '잠근 동물이에요. 잠금을 풀고 다시 해 주세요';
  if (/pet_is_listed/.test(message)) return '경매장에 올린 동물이에요. 내리고 다시 해 주세요';
  if (/not_tradable/.test(message)) return '업적으로 받은 꾸미기는 조합할 수 없어요';
  if (/not_owned/.test(message)) return '가지고 있지 않은 꾸미기가 있어요';
  if (/\blisted\b/.test(message)) return '경매장에 올린 꾸미기예요. 내리고 다시 해 주세요';
  if (/bad_food/.test(message)) return '먹일 동물을 1~20마리 골라 주세요 (대상과 달라야 해요)';
  if (/last_pet/.test(message)) return '마지막 한 마리는 팔 수 없어요';
  if (/already_listed/.test(message)) return '이미 경매장에 올라가 있어요';
  if (/listing_unavailable/.test(message)) return '이미 팔렸거나 내려간 펫이에요';
  if (/own_listing/.test(message)) return '내가 올린 펫은 살 수 없어요';
  if (/invalid_price/.test(message)) return '가격은 1~1,000,000 사이의 정수로 써 주세요';
  if (/not_your_pet/.test(message)) return '내 펫이 아니에요';
  if (/already_friends/.test(message)) return '이미 친구예요';
  if (/already_requested/.test(message)) return '이미 친구 요청을 보냈어요';
  if (/already_waved/.test(message)) return '오늘은 이미 인사했어요';
  if (/already_gifted/.test(message)) return '오늘은 이 친구에게 이미 선물했어요';
  if (/gift_limit/.test(message)) return '하루에 세 번까지만 선물할 수 있어요';
  if (/too_many/.test(message)) return '친구 요청이 너무 많아요. 몇 개를 정리해 주세요';
  if (/self/.test(message)) return '내 계정에는 요청할 수 없어요';
  if (/not_found/.test(message)) return '그 GitHub 아이디의 사용자를 찾지 못했어요 (이 앱에 로그인한 적이 있어야 해요)';
  if (/not_tradable/.test(message)) return '업적으로도 열 수 있는 꾸미기는 팔거나 선물할 수 없어요';
  if (/not_yours/.test(message)) return '내가 가진 꾸미기가 아니에요';
  if (/already_owned/.test(message)) return '이미 가진 꾸미기예요';
  if (/not_authenticated/.test(message)) return '로그인이 끝나지 않았어요';
  if (/fetch failed|network|timeout|ENOTFOUND|ECONN|Failed to fetch/i.test(message)) return '서버에 연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요';
  return '서버에서 처리하지 못했어요: ' + message.slice(0, 80);
}

/** 펫 맡아주기 함수가 돌려주는 오류 글(같은 코드라도 친구 찾기와 뜻이 달라서 따로 둔다) */
export function sittingError(message: string): string {
  if (/client_outdated/.test(message)) return '앱이 오래돼서 할 수 없어요. 새 버전으로 업데이트해 주세요';
  if (/pet_away/.test(message)) return '지금 친구에게 맡겨 둔 펫이에요. 데려온 뒤에 해 주세요';
  if (/already_sitting/.test(message)) return '이미 맡기는 중이거나 요청 중인 펫이에요';
  if (/declined_recently/.test(message)) return '방금 거절당했어요. 하루 뒤에 다시 요청할 수 있어요';
  if (/egg_not_allowed/.test(message)) return '알은 맡길 수 없어요. 부화한 뒤에 해 주세요';
  if (/sitter_limit/.test(message)) return '돌보미는 동시에 세 마리까지만 맡을 수 있어요';
  if (/not_friends/.test(message)) return '친구 사이일 때만 할 수 있어요';
  if (/not_active/.test(message)) return '지금 맡기는 중이 아니에요';
  if (/not_requested/.test(message)) return '이미 답했거나 만료된 요청이에요';
  if (/not_responder|not_initiator/.test(message)) return '이 요청은 상대만 답할 수 있어요';
  if (/care_too_fast/.test(message)) return '조금 있다가 다시 해 주세요';
  if (/already_full/.test(message)) return '배불러요!';
  if (/too_hungry/.test(message)) return '배고파서 못 놀아요…';
  if (/already_clean/.test(message)) return '이미 깨끗해요!';
  if (/daily_care_limit/.test(message)) return '오늘은 이 펫을 더 돌볼 수 없어요(하루 60번까지)';
  if (/bad_state|bad_kind|bad_role/.test(message)) return '펫 상태를 보내지 못했어요. 앱을 업데이트해 주세요';
  if (/not_found/.test(message)) return '맡김 기록을 찾지 못했어요';
  if (/function .* does not exist|PGRST202/i.test(message)) return '서버가 아직 맡아주기를 지원하지 않아요';
  return friendlyError(message);
}

const isNetwork = (message: string): boolean => /fetch failed|network|timeout|ENOTFOUND|ECONN|Failed to fetch/i.test(message);

interface PetRow {
  id: string;
  owner_id: string;
  species_id: string;
  xp: number;
  locked?: boolean;
  name?: string;
  created_at?: string;
}

export class ServerGame {
  state: ServerState | null = null;
  private pending: Grant[];

  constructor(
    private readonly rpc: ServerRpc,
    private readonly dir: string,
    /** 서버에 알리는 앱 버전(서버가 최소 버전보다 낮으면 뽑기를 거절한다) */
    private readonly clientVersion = '',
  ) {
    this.pending = this.loadPending();
  }

  get ready(): boolean {
    return this.state !== null;
  }

  private get pendingFile(): string {
    return path.join(this.dir, 'pending-grants.json');
  }
  private loadPending(): Grant[] {
    try {
      const v = JSON.parse(fs.readFileSync(this.pendingFile, 'utf8')) as unknown;
      return Array.isArray(v) ? (v as Grant[]).filter((g) => g && typeof g.kind === 'string' && Number.isInteger(g.amount) && typeof g.key === 'string').slice(0, MAX_PENDING) : [];
    } catch {
      return [];
    }
  }
  private savePending(): void {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = this.pendingFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.pending));
    fs.renameSync(tmp, this.pendingFile);
  }
  get pendingCount(): number {
    return this.pending.length;
  }

  /** 로그인 직후: 기존 로컬 진행을 한 번 가져오고(서버가 이미 했으면 무시) 서버 상태를 읽는다. */
  async activate(): Promise<{ ok: boolean; message?: string }> {
    const imp = await this.rpc.call<{ imported: boolean; reason?: string }>('import_local_collection');
    if (imp.error && isNetwork(imp.error.message)) return { ok: false, message: friendlyError(imp.error.message) };
    const r = await this.refresh();
    if (r.ok) void this.flushPending();
    return r;
  }

  deactivate(): void {
    this.state = null;
  }

  /**
   * 내 동물 행을 읽는다. 잠금(locked)·얻은 시각을 함께 읽고, 서버가 아직 그 열을 모르면(옛 서버) 없는 값으로 다시 읽는다.
   * 주의: 서버의 읽기 규칙(pets_read)은 "내 펫 + 경매장에 올라온 남의 펫"을 모두 보여 준다. 그래서 owner_id 로 내 것만 걸러야 한다.
   */
  private async selectPets(): Promise<RpcResult<PetRow[]>> {
    const full = await this.rpc.select<PetRow>('pets', 'id, owner_id, species_id, xp, locked, name, created_at');
    if (!full.error) return full;
    if (!/locked|name|created_at|column|schema cache/i.test(full.error.message)) return full;
    return this.rpc.select<PetRow>('pets', 'id, owner_id, species_id, xp');
  }

  /** 서버의 내 상태를 읽는다. */
  async refresh(): Promise<{ ok: boolean; message?: string }> {
    const [profile, allPets, cos, imp, seenRows] = await Promise.all([
      this.rpc.select<{ user_id: string; tickets: number; coins: number; xp_coupons?: number; pity: number; equipped_pet_id: string | null }>('profiles', 'user_id, tickets, coins, xp_coupons, pity, equipped_pet_id'),
      // 주의: 서버의 읽기 규칙(pets_read)은 "내 펫 + 경매장에 올라온 남의 펫"을 모두 보여 준다. 그래서 owner_id 로 내 것만 걸러야 한다.
      this.selectPets(),
      this.rpc.select<{ kind: string; item_id: string }>('cosmetics', 'kind, item_id'),
      this.rpc.select<{ user_id: string }>('account_imports', 'user_id'),
      // 도감은 못 읽어도 다른 것은 계속 쓴다(옛 서버에는 이 함수가 없다)
      this.rpc.call<Array<{ species_id: string; best_xp: number }>>('my_species_seen'),
    ]);
    const err = profile.error ?? allPets.error ?? cos.error;
    const p = profile.data?.[0];
    if (err || !p) return { ok: false, message: friendlyError(err?.message ?? '프로필을 찾지 못했어요') };
    const pets = { data: (allPets.data ?? []).filter((x) => typeof p.user_id === 'string' && x.owner_id === p.user_id) };
    const species: Record<string, number> = {};
    for (const pet of pets.data ?? []) species[pet.species_id] = Math.max(species[pet.species_id] ?? 0, pet.xp);
    const equipped = (pets.data ?? []).find((x) => x.id === p.equipped_pet_id)?.species_id ?? null;
    const seen: Record<string, number> = {};
    if (!seenRows.error && Array.isArray(seenRows.data)) {
      for (const row of seenRows.data) if (row && typeof row.species_id === 'string' && typeof row.best_xp === 'number') seen[row.species_id] = Math.max(0, row.best_xp);
    }
    const mine: ServerPet[] = (pets.data ?? []).map((x) => ({ id: x.id, speciesId: x.species_id, xp: x.xp, locked: x.locked === true, name: typeof x.name === 'string' ? x.name : '', createdAt: x.created_at ? Date.parse(x.created_at) || 0 : 0 }));
    this.state = {
      tickets: p.tickets,
      coins: p.coins,
      xpCoupons: typeof p.xp_coupons === 'number' ? p.xp_coupons : 0,
      imported: (imp.data ?? []).length > 0,
      pity: p.pity,
      equippedSpecies: equipped,
      equippedPetId: (pets.data ?? []).some((x) => x.id === p.equipped_pet_id) ? p.equipped_pet_id : null,
      pets: mine,
      species,
      seen,
      accessories: (cos.data ?? []).filter((c) => c.kind === 'accessory').map((c) => c.item_id),
      variants: (cos.data ?? []).filter((c) => c.kind === 'variant').map((c) => c.item_id),
      necks: (cos.data ?? []).filter((c) => c.kind === 'neck').map((c) => c.item_id),
      effects: (cos.data ?? []).filter((c) => c.kind === 'effect').map((c) => c.item_id),
      props: (cos.data ?? []).filter((c) => c.kind === 'prop').map((c) => c.item_id),
    };
    return { ok: true };
  }

  /**
   * 키우는 동물을 서버에 알린다(equip_pet). 친구가 "친구 펫 데리고 다니기"로 보는 대표 펫과 프로필 카드의 기본 펫이 이 값이다.
   * 앱에서 동물을 바꿔도 서버에 알리지 않으면 친구에게는 예전 펫이 계속 보인다. 판매 중인 동물 등은 서버가 거절한다(false).
   */
  async equipPet(petId: string): Promise<boolean> {
    const r = await this.rpc.call<null>('equip_pet', { p_pet_id: petId });
    if (r.error) return false;
    if (this.state) {
      const sp = this.state.pets.find((p) => p.id === petId)?.speciesId ?? this.state.equippedSpecies;
      this.state = { ...this.state, equippedPetId: petId, equippedSpecies: sp };
    }
    return true;
  }

  /** 이 앱이 쓸 수 있는 팩(출시 전·버전 미달은 서버가 뺀다). 서버가 아직 모르는 함수이거나 닿지 않으면 null. */
  async packState(): Promise<PackChoice[] | null> {
    const r = await this.rpc.call<unknown>('pack_state', { p_client_version: this.clientVersion });
    return r.error || !Array.isArray(r.data) ? null : sanitizePacks(r.data);
  }

  async pullSpecies(pack?: string): Promise<{ ok: true; result: PullResult } | { ok: false; message: string }> {
    const r = await this.rpc.call<{ pet_id: string; species_id: string; rarity: string; tickets: number }>('gacha_pull', { p_client_version: this.clientVersion, ...packParam(pack) });
    if (r.error || !r.data) return { ok: false, message: friendlyError(r.error?.message ?? '') };
    if (this.state) {
      const pets = typeof r.data.pet_id === 'string' ? [...this.state.pets, { id: r.data.pet_id, speciesId: r.data.species_id, xp: 0, locked: false, name: '', createdAt: Date.now() }] : this.state.pets;
      this.state = { ...this.state, tickets: r.data.tickets, pity: isRarity(r.data.rarity) && PITY_RESETS_ON.includes(r.data.rarity) ? 0 : this.state.pity + 1, pets, species: { ...this.state.species, [r.data.species_id]: this.state.species[r.data.species_id] ?? 0 } };
    }
    return { ok: true, result: { speciesId: r.data.species_id, rarity: r.data.rarity, tickets: r.data.tickets, petId: typeof r.data.pet_id === 'string' ? r.data.pet_id : '' } };
  }

  async pullCosmetic(pack?: string): Promise<{ ok: true; result: CosmeticResult } | { ok: false; message: string }> {
    const r = await this.rpc.call<{ kind: 'accessory' | 'variant' | 'neck' | 'effect' | 'prop'; item_id: string; rarity?: string; tickets: number }>('gacha_cosmetic', { p_client_version: this.clientVersion, ...packParam(pack) });
    if (r.error || !r.data) return { ok: false, message: friendlyError(r.error?.message ?? '') };
    if (this.state) {
      const s = this.state;
      this.state = {
        ...s,
        tickets: r.data.tickets,
        accessories: r.data.kind === 'accessory' ? [...s.accessories, r.data.item_id] : s.accessories,
        variants: r.data.kind === 'variant' ? [...s.variants, r.data.item_id] : s.variants,
        necks: r.data.kind === 'neck' ? [...(s.necks ?? []), r.data.item_id] : s.necks,
        effects: r.data.kind === 'effect' ? [...(s.effects ?? []), r.data.item_id] : s.effects,
        props: r.data.kind === 'prop' ? [...(s.props ?? []), r.data.item_id] : s.props,
      };
    }
    return { ok: true, result: { kind: r.data.kind, itemId: r.data.item_id, ...(r.data.rarity ? { rarity: r.data.rarity } : {}), tickets: r.data.tickets } };
  }

  /** 기간 한정 이벤트 선물(하루 1개). 받았으면 그 꾸미기를, 받을 게 없으면 reason 을 돌려준다. 서버가 오래된 버전이면 null. */
  async claimEventGift(): Promise<{ granted: boolean; kind?: string; itemId?: string; reason?: string } | null> {
    const r = await this.rpc.call<{ granted: boolean; kind?: string; item_id?: string; reason?: string }>('claim_event_gift');
    if (r.error || !r.data) return null;
    if (r.data.granted && r.data.item_id && this.state) {
      const s = this.state;
      this.state = {
        ...s,
        necks: r.data.kind === 'neck' ? [...(s.necks ?? []), r.data.item_id] : s.necks,
        props: r.data.kind === 'prop' ? [...(s.props ?? []), r.data.item_id] : s.props,
      };
    }
    return { granted: r.data.granted, ...(r.data.kind ? { kind: r.data.kind } : {}), ...(r.data.item_id ? { itemId: r.data.item_id } : {}), ...(r.data.reason ? { reason: r.data.reason } : {}) };
  }

  /** 출석 뽑기권(하루 1장). */
  async claimDaily(): Promise<{ granted: number; tickets: number } | null> {
    const r = await this.rpc.call<{ granted: number; tickets: number }>('claim_daily_ticket');
    if (r.error || !r.data) return null;
    if (this.state) this.state = { ...this.state, tickets: r.data.tickets };
    return r.data;
  }

  /**
   * 뽑기권 획득을 서버에 보낸다. 서버에 닿지 않으면 대기열에 두었다가 flushPending 에서 다시 보낸다.
   * 서버가 거절하거나 상한으로 0장이면 그대로 끝난다(대기열에 두지 않는다).
   */
  async grant(g: Grant): Promise<{ granted: number; tickets: number } | null> {
    const r = await this.rpc.call<{ granted: number; tickets: number }>('grant_tickets', { p_kind: g.kind, p_amount: g.amount, p_key: g.key });
    if (r.error) {
      if (isNetwork(r.error.message) && !this.pending.some((p) => p.kind === g.kind && p.key === g.key) && this.pending.length < MAX_PENDING) {
        this.pending.push(g);
        this.savePending();
      }
      return null;
    }
    if (!r.data) return null;
    if (this.state) this.state = { ...this.state, tickets: r.data.tickets };
    return r.data;
  }

  /** 게임머니 획득(돌봄·업적). 양과 하루 상한은 서버가 정한다. 연결이 없으면 그냥 건너뛴다(작은 값이라 대기열을 두지 않는다). */
  async grantCoins(kind: 'care' | 'achievement', key: string): Promise<{ granted: number; coins: number } | null> {
    const r = await this.rpc.call<{ granted: number; coins: number }>('grant_coins', { p_kind: kind, p_key: key });
    if (r.error || !r.data) return null;
    if (this.state) this.state = { ...this.state, coins: r.data.coins };
    return r.data;
  }

  /** GitHub 기여 수를 서버가 읽어 게임머니와 경험치 먹이로 바꾼다(기여 1건 = 5, 하루 100 · 3건마다 먹이 1개, 하루 10개). 서버가 준비되지 않았거나 닿지 않으면 null. */
  async syncCommits(): Promise<{ granted: number; coins: number; coupons?: number; xp_coupons?: number } | null> {
    if (!this.rpc.invoke) return null;
    const r = await this.rpc.invoke<{ granted: number; coins: number; coupons?: number; xp_coupons?: number }>('commits');
    if (r.error) console.error('GitHub 기여 동기화 실패', r.error.message);
    if (r.error || !r.data || typeof r.data.granted !== 'number') return null;
    if (this.state) this.state = { ...this.state, coins: r.data.coins, ...(typeof r.data.xp_coupons === 'number' ? { xpCoupons: r.data.xp_coupons } : {}) };
    return r.data;
  }

  /** 경험치 먹이를 한 마리에게 준다(1장 = 경험치 100). 서버가 아는 경험치에 더하니 먼저 reportPetProgress 로 맞춰 둔다. */
  async useXpCoupon(target: string, count: number): Promise<{ ok: true; result: CouponResult } | { ok: false; message: string }> {
    const r = await this.rpc.call<CouponResult>('use_xp_coupon', { p_target: target, p_count: count });
    if (r.error || !r.data) return { ok: false, message: friendlyError(r.error?.message ?? '') };
    if (this.state && typeof r.data.xp_coupons === 'number') this.state = { ...this.state, xpCoupons: r.data.xp_coupons };
    return { ok: true, result: r.data };
  }

  /** 프로필 카드에 그릴 "보여 주기용" 값(색·장식·이름·연속일 등)을 서버에 올린다. 서버가 허용 목록·범위로 다시 거른다. */
  async pushCardExtras(extras: Record<string, unknown>): Promise<boolean> {
    const r = await this.rpc.call<null>('set_card_extras', { p_extras: extras });
    return !r.error;
  }

  /** 친구 목록(친구·받은 요청·보낸 요청). 서버에 닿지 않으면 null. */
  async friends(): Promise<FriendRow[] | null> {
    const r = await this.rpc.call<FriendRow[]>('friends_list', {});
    return r.error || !Array.isArray(r.data) ? null : r.data;
  }

  async friendRequest(login: string): Promise<{ ok: boolean; message: string; status?: string }> {
    const r = await this.rpc.call<{ status: string }>('friend_request', { p_login: login.trim().replace(/^@/, '') });
    if (r.error) return { ok: false, message: friendlyError(r.error.message) };
    return { ok: true, message: r.data?.status === 'friend' ? '서로 요청해서 바로 친구가 되었어요!' : '친구 요청을 보냈어요', status: r.data?.status };
  }

  async friendRespond(id: string, accept: boolean): Promise<{ ok: boolean; message: string }> {
    const r = await this.rpc.call<null>('friend_respond', { p_friendship: id, p_accept: accept });
    return r.error ? { ok: false, message: friendlyError(r.error.message) } : { ok: true, message: accept ? '친구가 되었어요!' : '요청을 거절했어요' };
  }

  async friendRemove(id: string): Promise<{ ok: boolean; message: string }> {
    const r = await this.rpc.call<null>('friend_remove', { p_friendship: id });
    return r.error ? { ok: false, message: friendlyError(r.error.message) } : { ok: true, message: '친구 목록에서 지웠어요' };
  }

  async friendWave(id: string): Promise<{ ok: boolean; message: string; result?: FriendActionResult }> {
    const r = await this.rpc.call<FriendActionResult>('friend_wave', { p_friendship: id });
    if (r.error || !r.data) return { ok: false, message: friendlyError(r.error?.message ?? '') };
    return { ok: true, message: '', result: r.data };
  }

  async friendGift(id: string): Promise<{ ok: boolean; message: string; result?: FriendActionResult }> {
    const r = await this.rpc.call<FriendActionResult>('friend_gift_ticket', { p_friendship: id });
    if (r.error || !r.data) return { ok: false, message: friendlyError(r.error?.message ?? '') };
    if (this.state && typeof r.data.tickets === 'number') this.state = { ...this.state, tickets: r.data.tickets };
    return { ok: true, message: '', result: r.data };
  }

  /** 내가 올렸다가 since 이후에 팔린 펫들(팔린 순). 서버에 닿지 않으면 null. */
  async mySales(since: string): Promise<SaleRow[] | null> {
    const r = await this.rpc.call<SaleRow[]>('my_sales', { p_since: since });
    return r.error || !Array.isArray(r.data) ? null : r.data;
  }

  async cosmeticSales(since: string): Promise<CosmeticSaleRow[] | null> {
    const r = await this.rpc.call<CosmeticSaleRow[]>('my_cosmetic_sales', { p_since: since });
    return r.error || !Array.isArray(r.data) ? null : r.data;
  }

  async cosmeticGifts(since: string): Promise<CosmeticGiftRow[] | null> {
    const r = await this.rpc.call<CosmeticGiftRow[]>('cosmetic_gifts_received', { p_since: since });
    return r.error || !Array.isArray(r.data) ? null : r.data;
  }

  // ---- 펫 맡아주기(서버 0037) ----

  /** 내 맡김 목록(요청 중·맡기는 중·최근 끝난 것). 서버에 닿지 않거나 아직 지원하지 않으면 null. */
  async sittings(): Promise<SittingView[] | null> {
    const r = await this.rpc.call<unknown>('my_sittings');
    return r.error || !Array.isArray(r.data) ? null : parseSittings(r.data);
  }

  private async sittingCall(name: string, args: Record<string, unknown>): Promise<{ ok: boolean; message: string; data?: Record<string, unknown> }> {
    const r = await this.rpc.call<Record<string, unknown>>(name, args);
    if (r.error || !r.data) return { ok: false, message: sittingError(r.error?.message ?? '') };
    return { ok: true, message: '', data: r.data };
  }

  /** 맡김 요청. as 가 'owner' 면 내 펫을 맡기겠다는 부탁(펫 상태를 함께 보낸다), 'sitter' 면 내가 돌봐 주겠다는 제안. */
  sittingRequest(friendshipId: string, as: 'owner' | 'sitter', state?: Record<string, unknown>): Promise<{ ok: boolean; message: string; data?: Record<string, unknown> }> {
    return this.sittingCall('sitting_request', { p_friendship: friendshipId, p_as: as, p_state: as === 'owner' ? (state ?? null) : null, p_client_version: this.clientVersion });
  }

  /** 요청에 답한다. 주인이 수락할 때는 지금 펫 상태를 함께 보낸다(돌보미가 제안한 요청일 때 필수). */
  sittingRespond(id: string, accept: boolean, state?: Record<string, unknown>): Promise<{ ok: boolean; message: string; data?: Record<string, unknown> }> {
    return this.sittingCall('sitting_respond', { p_id: id, p_accept: accept, p_state: state ?? null, p_client_version: this.clientVersion });
  }

  sittingCancel(id: string): Promise<{ ok: boolean; message: string; data?: Record<string, unknown> }> {
    return this.sittingCall('sitting_cancel', { p_id: id });
  }

  /** 돌보미가 돌본다. 성공하면 돌보미 펫이 받을 경험치(sitter_xp)와 친밀도 결과(friend)가 data 에 있다. */
  sittingCare(id: string, kind: CareKind): Promise<{ ok: boolean; message: string; data?: Record<string, unknown> }> {
    return this.sittingCall('sitting_care', { p_id: id, p_kind: kind });
  }

  /** 요청 중에 주인이 상태를 최신으로 고쳐 보낸다(그사이 밥을 줬을 수 있어서). 실패해도 요청은 그대로다. */
  async sittingStatePush(id: string, state: Record<string, unknown>): Promise<boolean> {
    const r = await this.rpc.call<unknown>('sitting_state_push', { p_id: id, p_state: state });
    return !r.error;
  }

  /** 주인 앱이 끝난 맡김의 결과를 받았다고 알린다. 처음 한 번만 first = true(여러 PC 가 있어도 한 번만 합친다). 닿지 않으면 null. */
  async sittingAck(id: string): Promise<{ first: boolean } | null> {
    const r = await this.rpc.call<{ first?: boolean }>('sitting_ack', { p_id: id });
    return r.error || !r.data ? null : { first: r.data.first === true };
  }

  /** 주인이 데려오거나 돌보미가 그만둔다. */
  sittingEnd(id: string): Promise<{ ok: boolean; message: string; data?: Record<string, unknown> }> {
    return this.sittingCall('sitting_end', { p_id: id });
  }

  /** 돌보미가 6시간 이상 이어 간 보상(뽑기권)을 받아 간다. 받았으면 true. */
  async sittingRewardClaim(id: string): Promise<boolean> {
    const r = await this.rpc.call<{ paid?: boolean; tickets?: number }>('sitting_reward_claim', { p_id: id });
    if (r.error || !r.data) return false;
    if (r.data.paid === true && this.state && typeof r.data.tickets === 'number') this.state = { ...this.state, tickets: r.data.tickets };
    return r.data.paid === true;
  }

  /** 친구가 나에게 보낸 뽑기권 선물(since 이후, 오래된 순). 서버에 아직 이 함수가 없거나 닿지 않으면 null. */
  async ticketGifts(since: string): Promise<Array<{ from_login: string; created_at: string }> | null> {
    const r = await this.rpc.call<Array<{ from_login: string; created_at: string }>>('ticket_gifts_received', { p_since: since });
    return r.error || !Array.isArray(r.data) ? null : r.data;
  }

  /** 앱에서 키운 동물의 경험치를 서버에 맞춘다(개체 id → 경험치. 서버는 올리기만 한다). 올라간 마리 수를 돌려주고, 안 되면 null. */
  async reportPetProgress(items: Record<string, number>): Promise<number | null> {
    const r = await this.rpc.call<number>('report_pets_progress', { p_items: items });
    return r.error || typeof r.data !== 'number' ? null : r.data;
  }

  /** 조합 현황(종류·등급마다 확률과 연속 실패 횟수). 서버에 아직 이 함수가 없거나 닿지 않으면 null. */
  async fusionState(): Promise<FusionStateRow[] | null> {
    const r = await this.rpc.call<FusionStateRow[]>('fusion_state');
    return r.error || !Array.isArray(r.data) ? null : r.data;
  }

  /** 동물 3마리를 조합한다. 재료는 성공·실패와 상관없이 사라진다. */
  async fusePets(ids: string[]): Promise<{ ok: true; result: FuseResult } | { ok: false; message: string }> {
    const r = await this.rpc.call<FuseResult>('pet_fuse', { p_pets: ids, p_client_version: this.clientVersion });
    if (r.error || !r.data) return { ok: false, message: friendlyError(r.error?.message ?? '') };
    return { ok: true, result: r.data };
  }

  /** 꾸미기 3개를 조합한다. */
  async fuseCosmetics(items: Array<{ kind: string; item_id: string }>): Promise<{ ok: true; result: FuseResult } | { ok: false; message: string }> {
    const r = await this.rpc.call<FuseResult>('cosmetic_fuse', { p_items: items, p_client_version: this.clientVersion });
    if (r.error || !r.data) return { ok: false, message: friendlyError(r.error?.message ?? '') };
    return { ok: true, result: r.data };
  }

  /** 동물을 먹여서 대상의 경험치를 올린다(먹인 동물은 사라진다). 서버가 아는 경험치로 계산하니 먼저 reportPetProgress 로 맞춰 둔다. */
  async feedPet(target: string, foods: string[]): Promise<{ ok: true; result: FeedResult } | { ok: false; message: string }> {
    const r = await this.rpc.call<FeedResult>('pet_feed', { p_target: target, p_food: foods });
    if (r.error || !r.data) return { ok: false, message: friendlyError(r.error?.message ?? '') };
    return { ok: true, result: r.data };
  }

  /** 한 마리의 닉네임을 서버에 저장한다(다른 PC·웹에서도 같은 이름이 보이게). 서버가 다듬은 이름을 돌려준다. */
  async setPetName(id: string, name: string): Promise<{ ok: boolean; message: string; name?: string }> {
    const r = await this.rpc.call<string>('pet_set_name', { p_pet: id, p_name: name });
    if (r.error) return { ok: false, message: friendlyError(r.error.message) };
    const clean = typeof r.data === 'string' ? r.data : name;
    if (this.state) this.state = { ...this.state, pets: this.state.pets.map((x) => (x.id === id ? { ...x, name: clean } : x)) };
    return { ok: true, message: '', name: clean };
  }

  /** 한 마리를 잠그거나 푼다(잠근 동물은 판매·조합·먹이기에서 빠진다). 서버에 반영돼야 판매도 막히므로 서버에 알린다. */
  async setPetLocked(id: string, locked: boolean): Promise<{ ok: boolean; message: string }> {
    const r = await this.rpc.call<boolean>('pet_set_locked', { p_pet: id, p_locked: locked });
    if (r.error) return { ok: false, message: friendlyError(r.error.message) };
    if (this.state) this.state = { ...this.state, pets: this.state.pets.map((x) => (x.id === id ? { ...x, locked } : x)) };
    return { ok: true, message: '' };
  }

  async friendGiftCosmetic(id: string, kind: string, item: string): Promise<{ ok: boolean; message: string; result?: FriendActionResult }> {
    const r = await this.rpc.call<FriendActionResult>('friend_gift_cosmetic', { p_friendship: id, p_kind: kind, p_item: item });
    if (r.error || !r.data) return { ok: false, message: friendlyError(r.error?.message ?? '') };
    return { ok: true, message: '', result: r.data };
  }

  /** 지금 열려 있는 이벤트. 서버가 오래된 버전이거나 오류면 null. */
  async activeEvents(): Promise<GameEvent[] | null> {
    const r = await this.rpc.call<GameEvent[]>('active_events');
    return r.error || !Array.isArray(r.data) ? null : r.data;
  }

  /** since 이후 친구가 얻은 전설·히든(최근 순, 최대 10개). */
  async friendHighlights(since: string): Promise<FriendHighlight[] | null> {
    const r = await this.rpc.call<FriendHighlight[]>('friend_highlights', { p_since: since });
    return r.error || !Array.isArray(r.data) ? null : r.data;
  }

  /** 오늘의 일일 미션 현황. */
  async missionState(): Promise<MissionState | null> {
    const r = await this.rpc.call<MissionState>('mission_state');
    return r.error || !r.data ? null : r.data;
  }

  /** 일일 미션 진행을 한 번 올린다. 모두 채우면 서버가 뽑기권을 준다. */
  async missionReport(kind: MissionKind): Promise<MissionState | null> {
    const r = await this.rpc.call<MissionState>('mission_report', { p_kind: kind });
    return r.error || !r.data ? null : r.data;
  }

  /** 데리고 다닐 친구를 고른다(null 이면 그만둔다). */
  async setCompanion(friendshipId: string | null): Promise<{ ok: boolean; message: string }> {
    const r = await this.rpc.call<null>('set_companion', { p_friendship: friendshipId });
    return r.error ? { ok: false, message: friendlyError(r.error.message ?? '') } : { ok: true, message: '' };
  }

  /** 지금 데리고 다니는 친구와 그 친구의 대표 펫(없으면 null). */
  async companionCurrent(): Promise<CompanionInfo | null> {
    const r = await this.rpc.call<CompanionInfo[]>('companion_current');
    return r.error || !Array.isArray(r.data) ? null : (r.data[0] ?? null);
  }

  /** 한 시간에 한 번 부르는 동행 보너스. 서버가 정한 양만 돌려준다. */
  async companionTick(): Promise<CompanionTick | null> {
    const r = await this.rpc.call<CompanionTick>('companion_tick');
    return r.error || !r.data ? null : r.data;
  }

  /** 친구가 나를 데리고 다닌 덕에 쌓인 내 펫 경험치를 가져간다. */
  async companionClaim(): Promise<number> {
    const r = await this.rpc.call<number>('companion_claim');
    return r.error || typeof r.data !== 'number' ? 0 : r.data;
  }

  /** 학습 이벤트(배움 카드 확인·고침·지식 읽기)를 서버에 보고한다. 게임머니는 서버가 정한 양만큼 받는다. */
  async reportLearning(events: Array<{ id: string; kind: 'confirm' | 'quiz_bonus' | 'fixed' | 'tip' }>): Promise<{ granted: number; coins: number } | null> {
    if (events.length === 0) return null;
    const r = await this.rpc.call<{ granted: number; coins: number }>('report_learning', { p_events: events });
    if (r.error || !r.data) return null;
    if (this.state) this.state = { ...this.state, coins: r.data.coins };
    return r.data;
  }

  /** 대기 중이던 획득을 다시 보낸다. 합쳐서 얼마가 들어왔는지 돌려준다. */
  async flushPending(): Promise<{ granted: number; tickets: number | null }> {
    let granted = 0;
    let tickets: number | null = null;
    const queue = [...this.pending];
    for (const g of queue) {
      const r = await this.rpc.call<{ granted: number; tickets: number }>('grant_tickets', { p_kind: g.kind, p_amount: g.amount, p_key: g.key });
      if (r.error && isNetwork(r.error.message)) break; // 아직 연결이 안 된다: 남겨 둔다
      this.pending = this.pending.filter((p) => !(p.kind === g.kind && p.key === g.key));
      if (!r.error && r.data) {
        granted += r.data.granted;
        tickets = r.data.tickets;
        if (this.state) this.state = { ...this.state, tickets: r.data.tickets };
      }
    }
    this.savePending();
    return { granted, tickets };
  }
}

// ---------- 서버 상태 → 앱의 컬렉션 ----------

/**
 * 서버가 가진 동물(마리마다)을 앱의 컬렉션에 맞춘다.
 *   1) 같은 id 는 같은 동물이다: 경험치는 높은 쪽을 쓰고(앱이 아직 못 올린 경험치를 지우지 않는다), 잠금은 서버 값을 쓴다.
 *   2) 서버에만 있는 동물(id 가 안 맞는 것): 같은 종의 "아직 서버 id 를 못 받은" 로컬 동물이 있으면 그 동물이 서버 id 를 이어받는다
 *      (옛 저장에서 풀어 낸 `legacy:…` 동물, 로컬에서 뽑아 가져오기 전의 동물). 경험치가 가장 높은 로컬 동물이 서버의 대표(키우는 동물, 없으면 가장 먼저 얻은 것)와 짝이 된다.
 *      짝이 없으면 서버 값으로 새 동물을 만든다.
 *   3) 이미 서버로 가져온 계정(imported)은 서버가 가진 동물이 기준이다: 짝을 못 찾은 로컬 동물(경매장에서 판 동물, 조합·먹이기로 쓴 동물 등)은 지운다.
 *    서버에 동물이 하나도 없어도 가져온 계정이면 지운다(마지막 한 마리까지 판 경우, 0046). 가져오기 전의 계정은 로컬 동물을 그대로 둔다.
 * 돌봄 상태·이름·지금 키우는 동물은 앱 것을 그대로 둔다(키우던 동물이 사라지면 서버가 키우는 동물, 없으면 첫 동물로 바꾼다).
 */
function reconcilePets(c: Collection, s: ServerState, now: number): { pets: Collection['pets']; active: string } {
  const pets: Collection['pets'] = { ...c.pets };
  let active = c.active;
  const serverIds = new Set(s.pets.map((p) => p.id));
  const rename = (from: string, to: string, o: OwnedPet): void => {
    delete pets[from];
    pets[to] = { ...o, id: to };
    if (active === from) active = to;
  };

  // 1) 같은 id
  for (const sp of s.pets) {
    const have = pets[sp.id];
    if (have) pets[sp.id] = { ...have, locked: sp.locked, name: have.name || sp.name, pet: sp.xp > have.pet.xp ? { ...have.pet, xp: sp.xp } : have.pet };
  }

  // 2) 서버에만 있는 동물: 같은 종의 서버 id 없는 로컬 동물을 짝지어 주고, 없으면 새로 만든다
  const unmatchedServer = s.pets.filter((p) => !pets[p.id] && isSpeciesId(p.speciesId));
  const speciesList = [...new Set(unmatchedServer.map((p) => p.speciesId))];
  for (const sid of speciesList) {
    const rows = unmatchedServer.filter((p) => p.speciesId === sid).sort((a, b) => Number(b.id === s.equippedPetId) - Number(a.id === s.equippedPetId) || a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    const locals = Object.values(pets)
      .filter((o) => o.pet.speciesId === sid && !serverIds.has(o.id))
      .sort((a, b) => b.pet.xp - a.pet.xp || a.obtainedAt - b.obtainedAt || (a.id < b.id ? -1 : 1));
    rows.forEach((row, i) => {
      const local = locals[i];
      if (local) {
        rename(local.id, row.id, { ...local, locked: row.locked, name: local.name || row.name, pet: row.xp > local.pet.xp ? { ...local.pet, xp: row.xp } : local.pet });
      } else if (isSpeciesId(row.speciesId)) {
        pets[row.id] = { ...newOwned(row.speciesId, row.createdAt || now, row.xp, row.id), locked: row.locked, name: row.name, rewardedLevel: levelOf(row.xp) };
      }
    });
  }

  // 3) 서버로 가져온 계정은 서버가 가진 동물이 기준이다
  if (s.imported) {
    for (const id of Object.keys(pets)) if (!serverIds.has(id)) delete pets[id];
  }
  if (!pets[active]) {
    const next = (s.equippedPetId && pets[s.equippedPetId] ? s.equippedPetId : undefined) ?? petList({ pets } as Collection)[0]?.id;
    active = next ?? ''; // 가진 동물이 하나도 없으면 빈 문자열
  }
  return { pets, active };
}

export function mirrorCollection(c: Collection, s: ServerState, now: number): Collection {
  // 도감은 동물이 지워지기 전에 먼저 모은다(지금 가진 동물 + 서버 도감 + 서버가 가진 동물)
  const withSeen = recordSeen(c, { ...(s.seen ?? {}), ...s.species });
  const { pets, active } = reconcilePets(withSeen, s, now);
  // 거래·선물로 넘겨준 꾸미기(팔 수 있는 25종)는 서버에 없으면 지운다. 업적으로 연 것은 앱이 따로 알아서 남긴다.
  const kept = <T extends string>(kind: 'accessory' | 'variant' | 'neck' | 'effect' | 'prop', local: readonly T[], server: readonly string[]): T[] =>
    s.imported ? local.filter((id) => !cosmeticTradable(kind, id) || server.includes(id)) : [...local];
  const accessories = [...new Set([...kept('accessory', c.accessories, s.accessories), ...s.accessories.filter(isAccessory)])];
  const variants = [...new Set([...kept('variant', c.variants, s.variants), ...s.variants.filter(isVariant)])];
  const necks = [...new Set([...kept('neck', c.necks, s.necks ?? []), ...(s.necks ?? []).filter(isNeck)])];
  const effects = [...new Set([...kept('effect', c.effects, s.effects ?? []), ...(s.effects ?? []).filter(isEffect)])];
  const props = [...new Set([...kept('prop', c.props, s.props ?? []), ...(s.props ?? []).filter(isProp)])];
  return { ...withSeen, pets, active, tickets: s.tickets, sinceHidden: s.pity, accessories, variants, necks, effects, props };
}

/** 서버 뽑기 결과를 앱의 컬렉션에 반영한다(앱의 pullSpecies 와 같은 화면 규칙: 처음이면 새로, 중복이면 횟수와 경험치). */
export function applyServerPull(c: Collection, r: PullResult, now: number): { collection: Collection; isNew: boolean; count: number; hidden: boolean; rarity: Rarity; petId: string } | null {
  if (!isSpeciesId(r.speciesId)) return null;
  const rarity: Rarity = isRarity(r.rarity) ? r.rarity : rarityOf(r.speciesId);
  const hidden = rarity === 'hidden';
  const base: Collection = { ...c, tickets: r.tickets, pulls: c.pulls + 1, sinceHidden: PITY_RESETS_ON.includes(rarity) ? 0 : c.sinceHidden + 1 };
  // 같은 동물이 또 나와도 별개의 개체다(서버가 알려 준 id 를 그대로 쓴다. 옛 서버라 id 가 없으면 앱이 만든다).
  const had = Object.values(base.pets).filter((o) => o.pet.speciesId === r.speciesId).length;
  const o = r.petId ? newOwned(r.speciesId, now, PULLED_START_XP, r.petId) : newOwned(r.speciesId, now);
  const active = base.pets[base.active] ? base.active : o.id; // 가진 동물이 없었다면 새로 뽑은 동물을 키운다
  return { collection: recordSeen({ ...base, active, pets: { ...base.pets, [o.id]: o } }), isNew: had === 0, count: had + 1, hidden, rarity, petId: o.id };
}
