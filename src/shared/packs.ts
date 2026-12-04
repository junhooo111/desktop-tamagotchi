/**
 * 테마 팩: 기본 팩 말고 따로 열리는 뽑기 묶음(바다 팩 등).
 *
 * 동물·꾸미기는 모두 어느 한 팩에 속한다. 팩이 정해지지 않은 것은 기본 팩이다.
 * 서버(supabase 0056)의 packs 표가 정본이고, 여기는 이름과 소속 표시만 가진다.
 * 새 팩을 열 때는 PACKS 에 한 줄을 더하고 PACK_OF_SPECIES / PACK_OF_COSMETIC 에 소속을 적는다.
 */

export const BASE_PACK = 'base';

export interface PackInfo {
  id: string;
  name: string;
  nameEn: string;
}

/** 앱이 아는 팩. 서버가 열어 준 팩만 화면에 나오므로 여기 있어도 닫혀 있으면 보이지 않는다. */
export const PACKS: readonly PackInfo[] = [
  { id: BASE_PACK, name: '기본 팩', nameEn: 'Base pack' },
  { id: 'ocean', name: '바다 팩', nameEn: 'Ocean pack' },
];

/** 기본 팩이 아닌 동물의 소속(종 id → 팩 id). 바다 팩은 아직 닫혀 있다(서버 packs.active=false). */
export const PACK_OF_SPECIES: Readonly<Record<string, string>> = {
  turtle: 'ocean',
  penguin: 'ocean',
  gull: 'ocean',
  crab: 'ocean',
  hermitcrab: 'ocean',
  seal: 'ocean',
  pelican: 'ocean',
  sealion: 'ocean',
  marineiguana: 'ocean',
  albatross: 'ocean',
  walrus: 'ocean',
  smallfish: 'ocean',
  starfish: 'ocean',
  seahorse: 'ocean',
  squid: 'ocean',
  pufferfish: 'ocean',
  clownfish: 'ocean',
  shrimp: 'ocean',
  urchin: 'ocean',
  stingray: 'ocean',
  dumbo: 'ocean',
  jellyfish: 'ocean',
  crayfish: 'ocean',
  lionfish: 'ocean',
  anglerfish: 'ocean',
  dolphin: 'ocean',
  shark: 'ocean',
  manta: 'ocean',
  narwhal: 'ocean',
  bluering: 'ocean',
  axolotl: 'ocean',
  whale: 'ocean',
  kraken: 'ocean',
  seadragon: 'ocean',
  orca: 'ocean',
  leviathan: 'ocean',
  hippocampus: 'ocean',
  aspidochelon: 'ocean',
  megalodon: 'ocean',
  ammonite: 'ocean',
};
/** 기본 팩이 아닌 꾸미기의 소속(꾸미기 id → 팩 id). 지금은 없다. */
export const PACK_OF_COSMETIC: Readonly<Record<string, string>> = {};

export const packOfSpecies = (speciesId: string): string => PACK_OF_SPECIES[speciesId] ?? BASE_PACK;
export const packOfCosmetic = (itemId: string): string => PACK_OF_COSMETIC[itemId] ?? BASE_PACK;

export const packName = (id: string, en = false): string => {
  const p = PACKS.find((x) => x.id === id);
  return p ? (en ? p.nameEn : p.name) : id;
};

/** 서버 호출에 실을 팩 인자. 기본 팩은 생략해서 옛 서버와도 그대로 맞는다. */
export const packParam = (pack?: string): { p_pack?: string } => (pack && pack !== BASE_PACK ? { p_pack: pack } : {});

/** 뽑기 창이 그리는 팩 한 칸(서버 pack_state 의 한 줄). pity 는 동물, cosmeticPity 는 꾸미기 천장 카운트. */
export interface PackChoice {
  id: string;
  name: string;
  pity: number;
  cosmeticPity: number;
}

/** 서버가 준 pack_state 를 걸러서 정리한다. 모양이 틀린 줄은 버리고, 기본 팩이 없으면 맨 앞에 채운다. */
export function sanitizePacks(raw: unknown): PackChoice[] {
  const out: PackChoice[] = [];
  if (Array.isArray(raw)) {
    for (const r of raw) {
      if (typeof r !== 'object' || r === null) continue;
      const o = r as Record<string, unknown>;
      if (typeof o['id'] !== 'string' || typeof o['name'] !== 'string' || out.some((p) => p.id === o['id'])) continue;
      const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
      out.push({ id: o['id'], name: o['name'], pity: n(o['pity']), cosmeticPity: n(o['cosmetic_pity']) });
    }
  }
  if (!out.some((p) => p.id === BASE_PACK)) out.unshift({ id: BASE_PACK, name: packName(BASE_PACK), pity: 0, cosmeticPity: 0 });
  return out;
}
