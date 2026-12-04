/**
 * 컬렉션과 뽑기: 가진 동물 목록, 뽑기 재화(뽑기권), 뽑기 규칙, 레벨·출석·돌봄 보상.
 *
 * 동물은 뽑기로만 얻는다(꾸미기 장식과 색은 업적으로도 얻고 뽑기로도 얻는다). 가진 동물은 여러 마리여도 한 마리만 꺼내서 키운다.
 * 같은 종이어도 **마리마다 따로**(개체) 상태(경험치·배고픔·기분·청결)·이름·잠금을 저장한다. 꺼내 두지 않은 동물은 시간이 멈춘다.
 * (v0.21 이전에는 종마다 한 마리로 합쳐 저장했다. 옛 저장 파일은 읽을 때 개체로 풀어 준다: sanitizeCollection)
 *
 * 순수 함수라서 시계·파일·난수를 밖에서 받아 테스트한다. 저장은 main/collection-store.ts 가 맡는다.
 */
import type { Accessory, SpeciesId, Variant } from './species.js';
import { BASE_PACK, packOfSpecies, type PackChoice } from './packs.js';
import { GRADE_PERCENT, PITY_RESETS_ON, RARITIES, type Rarity } from './rarity.js';
import { COSMETIC_PITY, cosmeticRarity } from './cosmetics.js';
import { EFFECTS, NECKS, type Effect, type Neck } from './art/extras.js';
import { PROPS, type Prop } from './art/props.js';
import { LEGEND_SPECIES as ALL_LEGEND, SPECIES as ALL_SPECIES, isSpeciesId, type Species } from './species.js';

/**
 * 도감·뽑기 확률·천장은 지금 열려 있는 기본 팩 동물만 센다. 다른 팩(바다 등)은 열릴 때 팩별로 보여 주도록 따로 만든다.
 * (팩 종은 SPECIES 에는 있지만 서버가 내주지 않는 동안 도감 분모·확률에 끼면 안 된다.)
 */
const SPECIES: readonly Species[] = ALL_SPECIES.filter((s) => packOfSpecies(s.id) === BASE_PACK);
const LEGEND_SPECIES: readonly Species[] = ALL_LEGEND.filter((s) => packOfSpecies(s.id) === BASE_PACK);
const speciesOf = (rarity: Rarity): readonly Species[] => SPECIES.filter((s) => s.rarity === rarity);
import { HATCH_XP, createPet, levelOf, stageOf, type PetState, type Stage } from './pet.js';
import { sanitizePetName } from './settings.js';
import { VERSION_PATTERN, isNewerVersion } from './version.js';
import { NO_LOOK, sameLook, sanitizeLook, type PetLook } from './pet-look.js';
import { sanitizeHistory, type HistoryRow, type PullRecord } from './pull-history.js';

// ---- 규칙 값 ----

/** 뽑기 한 번에 드는 뽑기권 */
export const COST = { species: 3, cosmetic: 2 } as const;
/** 처음 시작하거나 예전 버전에서 올라온 사용자에게 주는 뽑기권(바로 한 번 뽑아 볼 수 있게) */
export const WELCOME_TICKETS = 3;
/** 하루에 한 번(앱을 켜면) 받는 출석 뽑기권 */
export const DAILY_TICKETS = 1;
/** 앱을 켜 두고 함께한 시간이 이만큼 쌓일 때마다 뽑기권 1장(자리를 비우고 켜 두기만 해도 받는다) */
export const UPTIME_HOURS_PER_TICKET = 6;
export const UPTIME_MS_PER_TICKET = UPTIME_HOURS_PER_TICKET * 3_600_000;
/** 켜 둔 시간으로 받는 뽑기권은 하루에 이만큼까지다(너무 자주 받지 않게) */
export const UPTIME_TICKETS_PER_DAY = 1;
/** 새 버전으로 업데이트해서 처음 켤 때마다 받는 뽑기권(계속 써 준 사용자에게 주는 선물) */
export const UPDATE_GIFT_TICKETS = 2;
/** 이 버전으로 올라올 때만 선물을 늘린다(v0.39.0 바다 팩 대형 업데이트 기념: 10장). 버전이 바뀌면 같이 고친다. */
export const BONUS_UPDATE_VERSION = '0.39.0';
export const BONUS_UPDATE_GIFT_TICKETS = 10;
/** 이 버전으로 업데이트했을 때 받는 선물 장수 */
export const updateGiftFor = (version: string): number => (version === BONUS_UPDATE_VERSION ? BONUS_UPDATE_GIFT_TICKETS : UPDATE_GIFT_TICKETS);
/** 쓰다듬기·밥·놀기·씻기·산책을 이만큼 하면 뽑기권 1장 */
export const CARE_PER_TICKET = 25;
/** (옛 규칙) 이미 가진 동물이 또 나오면 그 종이 받던 경험치. 이제 중복은 별개의 개체라서 주지 않는다. */
export const DUPLICATE_XP = 30;
/** 전설이 안 나온 채로 이만큼 뽑으면 다음 뽑기는 전설이 나온다(천장). 히든은 천장 없이 낮은 확률로만 나온다. */
export const LEGEND_PITY = 50;
/** 뽑아서 얻은 동물이 처음 가지는 경험치(바로 새끼로 나온다) */
export const PULLED_START_XP = HATCH_XP;

/** 그 등급의 동물 한 종이 나올 확률(%). 등급 합계를 종이 똑같이 나눈다. 그 등급에 동물이 없으면 0. */
export const percentEach = (rarity: Rarity): number => {
  const n = speciesOf(rarity).length;
  return n === 0 ? 0 : GRADE_PERCENT[rarity] / n;
};
/** 동물이 있는 등급의 합계(%). 비어 있는 등급이 없으면 100. */
const totalPercent = (): number => RARITIES.reduce((sum, r) => sum + (speciesOf(r).length > 0 ? GRADE_PERCENT[r] : 0), 0);

// ---- 자료형 ----

/** 새 개체의 id. 서버에 연결된 계정은 서버가 정한 id(pets.id)를 쓰고, 로컬 전용 개체는 앱이 만든다. */
export const newPetId = (): string => globalThis.crypto.randomUUID();

/** 가진 동물 한 마리(개체). 같은 종이어도 마리마다 하나씩이다. */
export interface OwnedPet {
  /** 개체 id (서버에 연결된 계정은 서버 pets.id 와 같다) */
  id: string;
  pet: PetState;
  /** 이 동물에게 지어 준 이름(없으면 빈 문자열) */
  name: string;
  /** 잠그면 조합·먹이기·판매에서 빠진다 */
  locked: boolean;
  obtainedAt: number;
  /** 레벨 보상을 이미 준 가장 높은 레벨(같은 보상을 두 번 주지 않는다) */
  rewardedLevel: number;
  /** 이 동물이 마지막으로 입던 꾸미기(색·장식·목 장식·효과·소품). 없으면 아직 한 번도 꾸미지 않은 동물이다. */
  look?: PetLook;
}

export interface Collection {
  /** 가진 동물 전부(개체 id → 한 마리). 같은 종이 여러 마리여도 마리마다 따로다. */
  pets: Record<string, OwnedPet>;
  /** 지금 꺼내서 키우는 동물(개체 id). 가진 동물이 하나도 없으면(마지막 한 마리까지 판 경우) 빈 문자열이다. */
  active: string;
  /**
   * 도감: 한 번이라도 가져 본 종과 그 종으로 키워 본 가장 높은 경험치. 동물을 팔거나 조합·먹이기에 써도 사라지지 않는다.
   * 없던 옛 저장에는 없고, 앱이 서버·지금 가진 동물에서 채운다(recordSeen).
   */
  seen?: Partial<Record<SpeciesId, number>>;
  tickets: number;
  /** 지금까지 한 동물 뽑기 횟수 */
  pulls: number;
  /** 마지막 히든 이후 뽑은 횟수(천장 계산) */
  sinceHidden: number;
  /** 마지막 전설·히든 꾸미기 이후 꾸미기를 뽑은 횟수(꾸미기 천장) */
  cosmeticPity: number;
  /** 꾸미기 뽑기로 얻은 장식·색(업적으로 연 것과 합쳐서 쓴다) */
  accessories: Accessory[];
  variants: Variant[];
  /** 뽑기로 얻은 목 장식과 효과 */
  necks: Neck[];
  effects: Effect[];
  /** 뽑기로 얻은 소품 */
  props: Prop[];
  /** 뽑기 기록(최근 것이 앞). 기록이 없던 옛 저장 파일에는 없다. */
  history?: PullRecord[];
  /** 마지막으로 출석 보상을 받은 날 'YYYY-MM-DD' */
  lastDaily: string;
  /** 돌봄 보상으로 이미 받은 뽑기권 수 */
  careTicketsGiven: number;
  /** 켜 두고 함께한 시간(ms) 중 아직 뽑기권으로 바뀌지 않은 양 */
  uptimeMs: number;
  /** 켜 둔 시간으로 오늘(uptimeDay) 이미 받은 뽑기권 수 */
  uptimeToday: number;
  uptimeDay: string;
  /** 오늘(giftDay) 가져온 선물 상자 수 */
  giftsToday: number;
  giftDay: string;
  /** 마지막으로 켠 앱 버전(업데이트 선물을 한 번만 주려고 기억한다) */
  appVersion: string;
}

// ---- 만들기 ----

export function newOwned(speciesId: SpeciesId, now: number, xp = PULLED_START_XP, id: string = newPetId()): OwnedPet {
  const pet = { ...createPet(speciesId, now), xp };
  return { id, pet, name: '', locked: false, obtainedAt: now, rewardedLevel: levelOf(xp) };
}

/** 처음 시작: 받은(임의의) 동물 하나와 시작 뽑기권. */
export function startCollection(pet: PetState, now: number, name = '', id: string = newPetId()): Collection {
  return {
    pets: { [id]: { id, pet, name, locked: false, obtainedAt: now, rewardedLevel: levelOf(pet.xp) } },
    active: id,
    tickets: WELCOME_TICKETS,
    pulls: 0,
    sinceHidden: 0,
    cosmeticPity: 0,
    accessories: [],
    variants: [],
    necks: [],
    effects: [],
    props: [],
    lastDaily: '',
    careTicketsGiven: 0,
    uptimeMs: 0,
    uptimeToday: 0,
    uptimeDay: '',
    giftsToday: 0,
    giftDay: '',
    appVersion: '',
  };
}

/** 예전 버전(동물을 업적으로 열어 마음대로 바꾸던 때)에서 올라온 사용자가 이미 열어 둔 동물 */
export const LEGACY_SPECIES_UNLOCK: Partial<Record<SpeciesId, string>> = { fox: 'first-confirm', hamster: 'quiz-5', penguin: 'fix-10' };

/** 예전 저장(펫 한 마리 + 업적)을 컬렉션으로 옮긴다. 이미 열었던 동물은 새끼로 함께 넣어 주고 시작 뽑기권을 준다. */
export function migrateCollection(pet: PetState, achievements: Readonly<Record<string, number>>, now: number, name = ''): Collection {
  const c = startCollection(pet, now, name);
  for (const s of SPECIES) {
    const need = LEGACY_SPECIES_UNLOCK[s.id];
    if (need !== undefined && achievements[need] !== undefined && !owns(c, s.id)) {
      const o = newOwned(s.id, now);
      c.pets[o.id] = o;
    }
  }
  return c;
}

// ---- 조회 ----

/** 가진 개체 목록(획득 순) */
export const petList = (c: Collection): OwnedPet[] => Object.values(c.pets).sort((a, b) => a.obtainedAt - b.obtainedAt || (a.id < b.id ? -1 : 1));
/** 한 종을 몇 마리 가졌는가 */
export const speciesCount = (c: Collection, id: SpeciesId): number => Object.values(c.pets).filter((o) => o.pet.speciesId === id).length;
/** 가진 종(중복 없이, 도감 순서) */
export const ownedIds = (c: Collection): SpeciesId[] => {
  const have = new Set(Object.values(c.pets).map((o) => o.pet.speciesId));
  return SPECIES.map((s) => s.id).filter((id) => have.has(id));
};
/**
 * 도감 기록에 지금 가진 동물(과 서버가 알려 준 기록)을 더한다. 기록은 늘어나기만 하고, 경험치는 높은 쪽을 남긴다.
 * 동물이 컬렉션에서 사라지기 전에(판매·조합·먹이기 직후의 서버 반영 직전) 불러야 그 동물이 기록에 남는다.
 */
export function recordSeen(c: Collection, extra?: Readonly<Record<string, number>>): Collection {
  const seen: Partial<Record<SpeciesId, number>> = { ...(c.seen ?? {}) };
  let changed = false;
  const put = (id: string, xp: number): void => {
    if (!isSpeciesId(id)) return;
    const v = Math.max(0, Math.floor(xp));
    if (seen[id] === undefined || v > seen[id]!) {
      seen[id] = Math.max(v, seen[id] ?? 0);
      changed = true;
    }
  };
  for (const o of Object.values(c.pets)) put(o.pet.speciesId, o.pet.xp);
  for (const [id, xp] of Object.entries(extra ?? {})) put(id, xp);
  return changed ? { ...c, seen } : c;
}
/** 한 번이라도 가져 본 종(도감 순서): 기록과 지금 가진 동물의 합 */
export const seenIds = (c: Collection): SpeciesId[] => {
  const have = new Set<string>([...Object.keys(c.seen ?? {}), ...Object.values(c.pets).map((o) => o.pet.speciesId)]);
  return SPECIES.map((s) => s.id).filter((id) => have.has(id));
};
export const owns = (c: Collection, id: SpeciesId): boolean => Object.values(c.pets).some((o) => o.pet.speciesId === id);
/** 한 종 중에서 경험치가 가장 높은 한 마리(없으면 undefined). 같은 경험치면 먼저 얻은 쪽 */
export const bestOf = (c: Collection, id: SpeciesId): OwnedPet | undefined =>
  petList(c)
    .filter((o) => o.pet.speciesId === id)
    .reduce<OwnedPet | undefined>((b, o) => (!b || o.pet.xp > b.pet.xp ? o : b), undefined);
/** 지금 꺼내서 키우는 동물(없으면 undefined) */
export const activeOwned = (c: Collection): OwnedPet | undefined => c.pets[c.active];
/** 지금 키우는 동물의 종 */
export const activeSpecies = (c: Collection): SpeciesId | undefined => c.pets[c.active]?.pet.speciesId;

// ---- 꺼낸 동물 ----

/** 지금 꺼낸 동물의 상태와 이름을 컬렉션에 반영한다(저장 직전에 부른다). */
export function syncActive(c: Collection, pet: PetState, name: string): Collection {
  const cur = c.pets[c.active];
  if (!cur || cur.pet.speciesId !== pet.speciesId) return c;
  if (cur.pet === pet && cur.name === name) return c;
  return { ...c, pets: { ...c.pets, [c.active]: { ...cur, pet, name } } };
}

/**
 * 다른 동물로 바꿔 꺼낸다. 지금 동물은 상태를 저장해 넣어 두고(시간이 멈춘다), 꺼낸 동물은 지금부터 시간이 흐른다.
 * 가진 동물이 아니면 null.
 */
export function switchActive(c: Collection, id: string, current: PetState, currentName: string, now: number): { collection: Collection; pet: PetState; name: string } | null {
  const target = c.pets[id];
  if (!target) return null;
  const saved = syncActive(c, current, currentName);
  if (id === saved.active) return { collection: saved, pet: target.pet, name: target.name };
  const pet = { ...target.pet, lastTickAt: now };
  return { collection: { ...saved, active: id, pets: { ...saved.pets, [id]: { ...target, pet } } }, pet, name: target.name };
}

/** 한 마리가 입은 꾸미기를 기억시킨다. 없는 개체이거나 같은 모습이면 그대로 둔다. */
export function setPetLook(c: Collection, id: string, look: PetLook): Collection {
  const o = c.pets[id];
  if (!o || sameLook(o.look, look)) return c;
  return { ...c, pets: { ...c.pets, [id]: { ...o, look } } };
}

/** 한 마리를 잠그거나 푼다. 없는 개체면 그대로 둔다. */
export function setLocked(c: Collection, id: string, locked: boolean): Collection {
  const o = c.pets[id];
  if (!o || o.locked === locked) return c;
  return { ...c, pets: { ...c.pets, [id]: { ...o, locked } } };
}

/** 한 마리의 이름을 바꾼다(지금 키우는 동물이면 settings.petName 도 함께 바꿔야 해서 호출한 쪽이 맡는다). */
export function renamePet(c: Collection, id: string, name: string): Collection {
  const o = c.pets[id];
  const clean = sanitizePetName(name);
  if (!o || o.name === clean) return c;
  return { ...c, pets: { ...c.pets, [id]: { ...o, name: clean } } };
}

// ---- 동물 뽑기 ----

/**
 * 어떤 동물이 나올지 정한다. rng 는 0 이상 1 미만.
 * sinceTop 은 마지막 전설·히든 이후 뽑은 횟수. 천장에 닿으면 전설 중에서 나온다(히든은 천장이 없다).
 */
export function rollSpecies(rng: () => number, sinceTop: number): { id: SpeciesId; rarity: Rarity; hidden: boolean } {
  const pick = (id: SpeciesId, rarity: Rarity) => ({ id, rarity, hidden: rarity === 'hidden' });
  if (sinceTop + 1 >= LEGEND_PITY && LEGEND_SPECIES.length > 0) {
    const l = LEGEND_SPECIES[Math.min(LEGEND_SPECIES.length - 1, Math.floor(rng() * LEGEND_SPECIES.length))]!;
    return pick(l.id, 'legend');
  }
  const r = rng() * totalPercent();
  let acc = 0;
  for (const rarity of RARITIES) {
    const each = percentEach(rarity);
    for (const sp of speciesOf(rarity)) {
      acc += each;
      if (r < acc) return pick(sp.id, rarity);
    }
  }
  const last = SPECIES[SPECIES.length - 1]!;
  return pick(last.id, last.rarity);
}

export type SpeciesPull =
  | { ok: false; reason: string }
  | { ok: true; id: SpeciesId; rarity: Rarity; hidden: boolean; isNew: boolean; count: number; petId: string };

export function pullSpecies(c: Collection, now: number, rng: () => number, newId: () => string = newPetId): { collection: Collection; result: SpeciesPull } {
  if (c.tickets < COST.species) return { collection: c, result: { ok: false, reason: `뽑기권이 모자라요 (${COST.species}장 필요)` } };
  const roll = rollSpecies(rng, c.sinceHidden);
  const base: Collection = { ...c, tickets: c.tickets - COST.species, pulls: c.pulls + 1, sinceHidden: PITY_RESETS_ON.includes(roll.rarity) ? 0 : c.sinceHidden + 1 };
  // 같은 동물이 또 나와도 별개의 개체로 남는다(마리마다 경험치·이름이 따로다).
  const had = speciesCount(c, roll.id);
  const o = newOwned(roll.id, now, PULLED_START_XP, newId());
  return { collection: { ...base, pets: { ...base.pets, [o.id]: o } }, result: { ok: true, id: roll.id, rarity: roll.rarity, hidden: roll.hidden, isNew: had === 0, count: had + 1, petId: o.id } };
}

// ---- 꾸미기 뽑기 ----

export type CosmeticItem = { kind: 'accessory'; id: Accessory } | { kind: 'variant'; id: Variant } | { kind: 'neck'; id: Neck } | { kind: 'effect'; id: Effect } | { kind: 'prop'; id: Prop };

export type CosmeticPull = { ok: false; reason: string } | { ok: true; item: CosmeticItem; rarity: Rarity };

/**
 * 아직 못 가진 장식·색 중에서 하나를 뽑는다. unlocked 는 업적으로 이미 연 것.
 * 먼저 등급을 정하고(안 가진 것이 남은 등급끼리 GRADE_PERCENT 비율로), 그 등급의 안 가진 것 중 하나를 같은 확률로 고른다.
 * 전설이 안 나온 채 COSMETIC_PITY 번 뽑으면 다음은 안 가진 전설이 나온다(남아 있을 때).
 */
export function pullCosmetic(
  c: Collection,
  all: { accessories: readonly Accessory[]; variants: readonly Variant[]; necks?: readonly Neck[]; effects?: readonly Effect[]; props?: readonly Prop[] },
  unlocked: { accessories: ReadonlySet<Accessory>; variants: ReadonlySet<Variant> },
  rng: () => number,
): { collection: Collection; result: CosmeticPull } {
  if (c.tickets < COST.cosmetic) return { collection: c, result: { ok: false, reason: `뽑기권이 모자라요 (${COST.cosmetic}장 필요)` } };
  const pool: CosmeticItem[] = [
    ...all.accessories.filter((a) => a !== 'none' && !unlocked.accessories.has(a) && !c.accessories.includes(a)).map((id) => ({ kind: 'accessory' as const, id })),
    ...all.variants.filter((v) => v !== 'default' && !unlocked.variants.has(v) && !c.variants.includes(v)).map((id) => ({ kind: 'variant' as const, id })),
    ...(all.necks ?? NECKS).filter((n) => n !== 'none' && !c.necks.includes(n)).map((id) => ({ kind: 'neck' as const, id })),
    ...(all.effects ?? EFFECTS).filter((e) => e !== 'none' && !c.effects.includes(e)).map((id) => ({ kind: 'effect' as const, id })),
    ...(all.props ?? PROPS).filter((q) => q !== 'none' && !c.props.includes(q)).map((id) => ({ kind: 'prop' as const, id })),
  ];
  if (pool.length === 0) return { collection: c, result: { ok: false, reason: '꾸미기를 모두 모았어요!' } };
  const gradeOf = (i: CosmeticItem): Rarity => cosmeticRarity(i.kind, i.id);
  const left = RARITIES.filter((r) => pool.some((i) => gradeOf(i) === r));
  let grade: Rarity = left[left.length - 1]!;
  if (c.cosmeticPity + 1 >= COSMETIC_PITY && left.includes('legend')) {
    grade = 'legend';
  } else {
    let roll = rng() * left.reduce((n, r) => n + GRADE_PERCENT[r], 0);
    for (const r of left) {
      roll -= GRADE_PERCENT[r];
      if (roll < 0) {
        grade = r;
        break;
      }
    }
  }
  const ofGrade = pool.filter((i) => gradeOf(i) === grade);
  const item = ofGrade[Math.min(ofGrade.length - 1, Math.floor(rng() * ofGrade.length))]!;
  const next: Collection = { ...c, tickets: c.tickets - COST.cosmetic, cosmeticPity: PITY_RESETS_ON.includes(grade) ? 0 : c.cosmeticPity + 1 };
  if (item.kind === 'accessory') next.accessories = [...c.accessories, item.id];
  else if (item.kind === 'variant') next.variants = [...c.variants, item.id];
  else if (item.kind === 'neck') next.necks = [...c.necks, item.id];
  else if (item.kind === 'effect') next.effects = [...c.effects, item.id];
  else next.props = [...c.props, item.id];
  return { collection: next, result: { ok: true, item, rarity: grade } };
}

// ---- 뽑기권을 버는 길 ----

/**
 * 레벨 보상: 레벨 5부터 5의 배수 레벨은 2장, 5로 나눠 3이 남는 레벨(8·13·18…)은 1장.
 * 열심히 키우면 가끔 뽑을 수 있는 정도로 드물게 준다.
 */
export function ticketsForLevel(level: number): number {
  if (level < 5) return 0;
  if (level % 5 === 0) return 2;
  if (level % 5 === 3) return 1;
  return 0;
}

/** 그 동물(개체)이 레벨이 올랐으면 아직 안 준 레벨 보상을 합쳐서 준다. 레벨 보상은 마리마다 따로 한 번씩이다. */
export function levelRewards(c: Collection, id: string): { collection: Collection; tickets: number; level: number } {
  const have = c.pets[id];
  if (!have) return { collection: c, tickets: 0, level: 0 };
  const level = levelOf(have.pet.xp);
  if (level <= have.rewardedLevel) return { collection: c, tickets: 0, level };
  let tickets = 0;
  for (let l = have.rewardedLevel + 1; l <= level; l++) tickets += ticketsForLevel(l);
  return { collection: { ...c, tickets: c.tickets + tickets, pets: { ...c.pets, [id]: { ...have, rewardedLevel: level } } }, tickets, level };
}

/** 오늘 처음 켰으면 출석 보상을 준다. today 는 로컬 날짜 'YYYY-MM-DD'. */
export function claimDaily(c: Collection, today: string): { collection: Collection; tickets: number } {
  if (c.lastDaily === today) return { collection: c, tickets: 0 };
  return { collection: { ...c, tickets: c.tickets + DAILY_TICKETS, lastDaily: today }, tickets: DAILY_TICKETS };
}

/**
 * 새 버전으로 업데이트한 뒤 처음 켰으면 뽑기권을 선물한다(버전마다 한 번). 같은 버전이거나 더 낮은 버전(다시 설치 등)이면 주지 않는다.
 * 기록이 없던 옛 저장(appVersion 이 빈 문자열)에서 올라오면 업데이트로 본다. 처음 설치한 사용자는 호출한 쪽이 appVersion 만 채워 준다.
 */
export function claimUpdateGift(c: Collection, version: string): { collection: Collection; tickets: number } {
  if (!VERSION_PATTERN.test(version) || c.appVersion === version) return { collection: c, tickets: 0 };
  if (c.appVersion !== '' && !isNewerVersion(version, c.appVersion)) return { collection: c, tickets: 0 };
  const gift = updateGiftFor(version);
  return { collection: { ...c, appVersion: version, tickets: c.tickets + gift }, tickets: gift };
}

/**
 * 앱을 켜 두고 흐른 시간(ms)을 더한다. UPTIME_MS_PER_TICKET 가 쌓일 때마다 뽑기권 1장을 주되, 하루 UPTIME_TICKETS_PER_DAY 장까지만 준다.
 * 오늘 한도를 다 받았으면 시간은 더 쌓지 않는다(한도를 넘겨 몰아 받지 못하게). today 는 로컬 날짜 'YYYY-MM-DD'.
 */
export function addUptime(c: Collection, ms: number, today: string): { collection: Collection; tickets: number } {
  const day = c.uptimeDay === today ? c : { ...c, uptimeDay: today, uptimeToday: 0 };
  if (!(ms > 0) || day.uptimeToday >= UPTIME_TICKETS_PER_DAY) return { collection: day === c ? c : day, tickets: 0 };
  let uptimeMs = day.uptimeMs + ms;
  let given = 0;
  while (uptimeMs >= UPTIME_MS_PER_TICKET && day.uptimeToday + given < UPTIME_TICKETS_PER_DAY) {
    uptimeMs -= UPTIME_MS_PER_TICKET;
    given++;
  }
  const reachedCap = day.uptimeToday + given >= UPTIME_TICKETS_PER_DAY;
  return {
    collection: { ...day, tickets: day.tickets + given, uptimeToday: day.uptimeToday + given, uptimeMs: reachedCap ? 0 : uptimeMs },
    tickets: given,
  };
}

/** 지금까지 돌본 횟수(careCount)에 맞춰 아직 안 준 돌봄 보상을 준다. */
export function claimCare(c: Collection, careCount: number): { collection: Collection; tickets: number } {
  const due = Math.floor(careCount / CARE_PER_TICKET) - c.careTicketsGiven;
  if (due <= 0) return { collection: c, tickets: 0 };
  return { collection: { ...c, tickets: c.tickets + due, careTicketsGiven: c.careTicketsGiven + due }, tickets: due };
}

// ---- 화면에 보여 줄 값 ----

export interface CollectionEntry {
  id: SpeciesId;
  /** 동물 이름(종) */
  speciesName: string;
  /** 진짜 히든 여부(이름과 모습을 숨긴다) */
  hidden: boolean;
  rarity: Rarity;
  owned: boolean;
  /** 한 번이라도 가져 본 종인가(지금 없어도 도감에는 남는다) */
  seen: boolean;
  /** 지어 준 이름 */
  name: string;
  level: number;
  stage: Stage;
  xp: number;
  /** 이 종을 몇 마리 가졌는가 */
  count: number;
  /** 이 종의 한 마리가 지금 키우는 동물인가 */
  active: boolean;
}

/** 가진 동물 한 마리(내 펫 목록의 한 줄) */
export interface PetEntry {
  /** 개체 id */
  petId: string;
  /** 종 */
  id: SpeciesId;
  speciesName: string;
  hidden: boolean;
  rarity: Rarity;
  /** 지어 준 이름 */
  name: string;
  level: number;
  stage: Stage;
  xp: number;
  active: boolean;
  locked: boolean;
  obtainedAt: number;
  /** 이 개체가 입고 있는 꾸미기(목록 초상화에 그대로 그린다) */
  look: PetLook;
}

export interface CollectionView {
  tickets: number;
  cost: typeof COST;
  pulls: number;
  /** 천장까지 남은 뽑기 수 */
  untilPity: number;
  /** 지금 키우는 동물의 종 */
  active: SpeciesId;
  /** 지금 키우는 동물의 개체 id */
  activePetId: string;
  /** 종별 도감(가진 종과 못 가진 종 전부) */
  entries: CollectionEntry[];
  /** 가진 동물 한 마리 한 마리(획득 순). 같은 종도 따로 나온다. */
  pets: PetEntry[];
  /** 도감에 채운 종 수(한 번이라도 가져 본 종) */
  ownedCount: number;
  total: number;
  /** 꾸미기 뽑기로 아직 얻을 수 있는 개수 */
  cosmeticLeft: number;
  /** 최근 뽑기 기록(최근 것이 앞). 메인이 이름을 채워서 넘긴다. */
  history?: HistoryRow[];
  /** 가진 경험치 쿠폰 수(서버가 알려 준다. 로그인하지 않았거나 모르면 0) */
  coupons?: number;
  /** 뽑을 수 있는 팩(둘 이상일 때만 채운다. 하나뿐이면 팩 선택을 그리지 않는다) */
  packs?: PackChoice[];
  /** 등급별 확률: 동물이 있는 등급만, 낮은 등급부터 */
  chances: Array<{ rarity: Rarity; count: number; each: number; total: number }>;
}

export function buildCollectionView(c: Collection, cosmeticLeft: number): CollectionView {
  const list = petList(c);
  const activeSp = activeSpecies(c);
  const entries: CollectionEntry[] = SPECIES.map((s) => {
    // 같은 종을 여러 마리 가졌으면 경험치가 가장 높은 한 마리를 대표로 보여 준다
    const mine = list.filter((o) => o.pet.speciesId === s.id);
    const best = mine.reduce<OwnedPet | undefined>((b, o) => (!b || o.pet.xp > b.pet.xp ? o : b), undefined);
    return {
      id: s.id,
      speciesName: s.name,
      hidden: s.rarity === 'hidden',
      rarity: s.rarity,
      owned: best !== undefined,
      seen: best !== undefined || c.seen?.[s.id] !== undefined,
      name: best?.name ?? '',
      level: best ? levelOf(best.pet.xp) : 0,
      stage: best ? stageOf(best.pet) : 'egg',
      xp: best ? Math.floor(best.pet.xp) : 0,
      count: mine.length,
      active: activeSp === s.id,
    };
  });
  const pets: PetEntry[] = list.map((o) => {
    const sp = ALL_SPECIES.find((s) => s.id === o.pet.speciesId)!;
    return {
      petId: o.id,
      id: sp.id,
      speciesName: sp.name,
      hidden: sp.rarity === 'hidden',
      rarity: sp.rarity,
      name: o.name,
      level: levelOf(o.pet.xp),
      stage: stageOf(o.pet),
      xp: Math.floor(o.pet.xp),
      active: o.id === c.active,
      locked: o.locked,
      obtainedAt: o.obtainedAt,
      look: o.look ?? NO_LOOK,
    };
  });
  return {
    tickets: c.tickets,
    cost: COST,
    pulls: c.pulls,
    untilPity: Math.max(0, LEGEND_PITY - c.sinceHidden),
    active: activeSp ?? SPECIES[0]!.id,
    activePetId: c.active,
    entries,
    pets,
    ownedCount: entries.filter((e) => e.seen).length,
    total: entries.length,
    cosmeticLeft,
    chances: RARITIES.filter((r) => speciesOf(r).length > 0).map((rarity) => ({ rarity, count: speciesOf(rarity).length, each: percentEach(rarity), total: GRADE_PERCENT[rarity] })),
  };
}

/**
 * 저장 파일에 함께 적는 옛 모양(owned: 종 → 가장 경험치 높은 한 마리 + 보유 수).
 * v0.21 이전 앱이 이 파일(다른 PC 의 계정 저장분 등)을 읽어도 컬렉션이 비었다고 오해해 새로 시작하지 않게 하는 호환용이다.
 * 새 앱은 pets 가 있으면 owned 를 읽지 않는다.
 */
export function legacyOwned(c: Collection): Record<string, { pet: PetState; name: string; count: number; obtainedAt: number; rewardedLevel: number }> {
  const out: Record<string, { pet: PetState; name: string; count: number; obtainedAt: number; rewardedLevel: number }> = {};
  for (const sp of SPECIES) {
    const best = bestOf(c, sp.id);
    if (best) out[sp.id] = { pet: best.pet, name: best.name, count: speciesCount(c, sp.id), obtainedAt: best.obtainedAt, rewardedLevel: best.rewardedLevel };
  }
  return out;
}

// ---- 저장 파일 검증 ----

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const count = (v: unknown, fallback = 0): number => (isNum(v) && v >= 0 ? Math.floor(v) : fallback);

function sanitizePet(raw: unknown, id: SpeciesId): PetState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Record<string, unknown>;
  if (!isNum(p['xp']) || !isNum(p['hunger']) || !isNum(p['happiness']) || !isNum(p['lastTickAt'])) return null;
  const clamp = (v: number): number => Math.min(100, Math.max(0, v));
  return {
    speciesId: id,
    xp: Math.max(0, p['xp']),
    hunger: clamp(p['hunger']),
    happiness: clamp(p['happiness']),
    lastTickAt: p['lastTickAt'],
    lastTouchAt: isNum(p['lastTouchAt']) ? p['lastTouchAt'] : 0,
    clean: isNum(p['clean']) ? clamp(p['clean']) : 100,
  };
}

/** 개체 id 로 쓸 수 있는 글자(서버 uuid 도, 옛 저장을 풀 때 만든 legacy:… 도 통과한다) */
const PET_ID = /^[A-Za-z0-9:_-]{1,64}$/;

/**
 * 어떤 값이 와도 죽지 않고, 읽을 수 없으면 null 을 돌려준다(그러면 호출한 쪽이 예전 저장에서 옮겨 온다).
 * 두 모양을 읽는다: 새 모양(`pets`: 개체 id → 한 마리)과 v0.21 이전의 옛 모양(`owned`: 종 → 한 마리 + 중복 횟수 count).
 * 옛 모양은 개체로 풀어 준다: 종마다 첫 마리가 기존 경험치·이름·상태를 그대로 이어받고(id `legacy:<종>:1`),
 * 중복으로 가졌던 나머지는 갓 뽑은 동물로 만든다(id `legacy:<종>:2`…). 같은 파일은 언제 읽어도 같은 id 가 나온다.
 */
export function sanitizeCollection(raw: unknown, validAccessories: readonly Accessory[], validVariants: readonly Variant[]): Collection | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const pets: Collection['pets'] = {};
  let legacyActive: string | undefined;
  if (typeof r['pets'] === 'object' && r['pets'] !== null) {
    for (const [id, o] of Object.entries(r['pets'] as Record<string, unknown>)) {
      if (!PET_ID.test(id) || typeof o !== 'object' || o === null) continue;
      const e = o as Record<string, unknown>;
      const rawPet = typeof e['pet'] === 'object' && e['pet'] !== null ? (e['pet'] as Record<string, unknown>) : null;
      const sid = rawPet?.['speciesId'];
      if (!isSpeciesId(sid)) continue;
      const pet = sanitizePet(rawPet, sid);
      if (!pet) continue;
      const look = sanitizeLook(e['look']);
      pets[id] = { id, pet, name: sanitizePetName(e['name']), locked: e['locked'] === true, obtainedAt: isNum(e['obtainedAt']) ? e['obtainedAt'] : 0, rewardedLevel: count(e['rewardedLevel'], levelOf(pet.xp)), ...(look ? { look } : {}) };
    }
  } else if (typeof r['owned'] === 'object' && r['owned'] !== null) {
    const ownedRaw = r['owned'] as Record<string, unknown>;
    for (const s of SPECIES) {
      const o = ownedRaw[s.id];
      if (typeof o !== 'object' || o === null) continue;
      const e = o as Record<string, unknown>;
      const pet = sanitizePet(e['pet'], s.id);
      if (!pet) continue;
      const obtainedAt = isNum(e['obtainedAt']) ? e['obtainedAt'] : 0;
      const first = `legacy:${s.id}:1`;
      pets[first] = { id: first, pet, name: sanitizePetName(e['name']), locked: false, obtainedAt, rewardedLevel: count(e['rewardedLevel'], levelOf(pet.xp)) };
      if (r['active'] === s.id) legacyActive = first;
      const extra = Math.min(99, Math.max(1, count(e['count'], 1)) - 1);
      for (let i = 0; i < extra; i++) {
        const id = `legacy:${s.id}:${i + 2}`;
        const fresh = newOwned(s.id, obtainedAt, PULLED_START_XP, id);
        pets[id] = { ...fresh, pet: { ...fresh.pet, lastTickAt: pet.lastTickAt } };
      }
    }
  }
  const all = Object.keys(pets);
  // 펫이 하나도 없는 저장은 "마지막 한 마리까지 판" 경우만 읽는다(저장할 때 noPets 를 적는다). 그 밖에는 깨진 파일로 보고 null.
  const noPets = all.length === 0 && r['noPets'] === true && typeof r['pets'] === 'object' && r['pets'] !== null;
  if (all.length === 0 && !noPets) return null;
  const first = all.length === 0 ? '' : petList({ pets } as Collection)[0]!.id;
  const seen: Partial<Record<SpeciesId, number>> = {};
  if (typeof r['seen'] === 'object' && r['seen'] !== null) {
    for (const [id, xp] of Object.entries(r['seen'] as Record<string, unknown>)) if (isSpeciesId(id) && isNum(xp)) seen[id] = Math.min(2_000_000, Math.max(0, Math.floor(xp)));
  }
  const history = sanitizeHistory(r['history']);
  const active = typeof r['active'] === 'string' && pets[r['active']] ? r['active'] : (legacyActive ?? first);
  const list = <T extends string>(v: unknown, valid: readonly T[]): T[] => (Array.isArray(v) ? valid.filter((x) => v.includes(x)) : []);
  return {
    pets,
    active,
    ...(Object.keys(seen).length > 0 ? { seen } : {}),
    tickets: count(r['tickets']),
    pulls: count(r['pulls']),
    sinceHidden: count(r['sinceHidden']),
    cosmeticPity: count(r['cosmeticPity']),
    accessories: list(r['accessories'], validAccessories),
    variants: list(r['variants'], validVariants),
    necks: list(r['necks'], NECKS.filter((n) => n !== 'none')),
    effects: list(r['effects'], EFFECTS.filter((e) => e !== 'none')),
    props: list(r['props'], PROPS.filter((q) => q !== 'none')),
    ...(history.length > 0 ? { history } : {}),
    lastDaily: typeof r['lastDaily'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r['lastDaily']) ? r['lastDaily'] : '',
    careTicketsGiven: count(r['careTicketsGiven']),
    uptimeMs: Math.min(UPTIME_MS_PER_TICKET, count(r['uptimeMs'])),
    uptimeToday: count(r['uptimeToday']),
    uptimeDay: typeof r['uptimeDay'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r['uptimeDay']) ? r['uptimeDay'] : '',
    giftsToday: count(r['giftsToday']),
    giftDay: typeof r['giftDay'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r['giftDay']) ? r['giftDay'] : '',
    appVersion: typeof r['appVersion'] === 'string' && VERSION_PATTERN.test(r['appVersion']) ? r['appVersion'] : '',
  };
}
