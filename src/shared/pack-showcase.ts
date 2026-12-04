/**
 * 뽑기 창의 팩 소개: 대표 동물이 자기만의 행동으로 움직이는 모습과, 팩 안의 동물 목록.
 * 화면 없이 테스트할 수 있게 규칙(어떤 동물을 보이고 어떤 프레임·움직임을 쓰는지)만 여기에 둔다.
 */
import type { FrameName } from './art/frames.js';
import type { PlayKind } from './motion.js';
import { packOfSpecies } from './packs.js';
import { RARITIES, type Rarity } from './rarity.js';
import { SIGNATURES } from './signatures.js';
import { SPECIES, type Species, type SpeciesId } from './species.js';

/** 팩마다 보여 줄 대표 동물(모습이 서로 다르고 행동이 눈에 띄는 것). 아직 팩에 없는 팩은 앞에서 몇 마리를 보여 준다. */
export const PACK_SHOWCASE: Readonly<Record<string, readonly SpeciesId[]>> = {
  base: ['rabbit', 'cat', 'dog', 'fox', 'tiger'],
  ocean: ['seal', 'crab', 'dolphin', 'jellyfish', 'whale'],
};

/** 시그니처 행동의 이름(대표 동물 아래에 보인다) */
export const SIGNATURE_LABEL: Record<PlayKind, { ko: string; en: string }> = {
  call: { ko: '소리 내기', en: 'Calling' },
  slide: { ko: '미끄러지기', en: 'Sliding' },
  pounce: { ko: '덮치기', en: 'Pouncing' },
  bound: { ko: '껑충 뛰기', en: 'Bounding' },
  spin: { ko: '빙글빙글', en: 'Spinning' },
  shake: { ko: '몸 털기', en: 'Shaking off' },
  munch: { ko: '오물오물', en: 'Munching' },
  leaf: { ko: '풀 먹기', en: 'Grazing' },
  float: { ko: '물에 둥둥', en: 'Floating' },
  display: { ko: '뽐내기', en: 'Showing off' },
  hide: { ko: '숨기', en: 'Hiding' },
  wallow: { ko: '뒹굴기', en: 'Rolling' },
  special: { ko: '특수 행동', en: 'Special move' },
  // 아래는 시그니처가 아닌 일반 놀이(대표 동물에는 쓰이지 않지만 타입을 채운다)
} as Record<PlayKind, { ko: string; en: string }>;

export interface ShowcaseMotion {
  frame: FrameName;
  /** 그림 칸 단위로 옮길 양(오른쪽·아래가 양수) */
  dx: number;
  dy: number;
  /** 특수 행동: 반짝이는 점을 주변에 그린다 */
  sparkle?: boolean;
}

/** 한 행동이 한 바퀴 도는 데 걸리는 틱 수 */
export const SHOWCASE_CYCLE = 8;

/** 시그니처 행동 하나를 틱에 맞춰 흉내 낸 프레임·움직임. 이미 있는 프레임만 쓰고 위치만 조금 옮긴다. */
export function showcaseMotion(kind: PlayKind, tick: number): ShowcaseMotion {
  const t = ((tick % SHOWCASE_CYCLE) + SHOWCASE_CYCLE) % SHOWCASE_CYCLE;
  const a = t % 2 === 0;
  switch (kind) {
    case 'bound':
      return ([
        { frame: 'jumpCrouch', dx: 0, dy: 0 },
        { frame: 'jumpUp', dx: 1, dy: -3 },
        { frame: 'jumpPeak', dx: 2, dy: -5 },
        { frame: 'jumpDown', dx: 3, dy: -2 },
        { frame: 'jumpCrouch', dx: 3, dy: 0 },
        { frame: 'jumpUp', dx: 2, dy: -3 },
        { frame: 'jumpPeak', dx: 1, dy: -5 },
        { frame: 'jumpDown', dx: 0, dy: -2 },
      ] as ShowcaseMotion[])[t]!;
    case 'pounce':
      return t < 4 ? { frame: 'jumpCrouch', dx: 0, dy: 0 } : t < 6 ? { frame: 'jumpPeak', dx: t === 4 ? 2 : 4, dy: -3 } : { frame: 'jumpDown', dx: 4, dy: 0 };
    case 'float':
      return { frame: a ? 'idleA' : 'idleB', dx: 0, dy: Math.round(Math.sin((t / SHOWCASE_CYCLE) * Math.PI * 2) * 2) };
    case 'call':
      return { frame: a ? 'alertA' : 'alertB', dx: 0, dy: a ? 0 : -1 };
    case 'display':
      return { frame: a ? 'happyA' : 'happyB', dx: 0, dy: a ? 0 : -1 };
    case 'special':
      return { frame: a ? 'happyA' : 'happyB', dx: 0, dy: a ? 0 : -1, sparkle: true };
    case 'hide':
      return t < 4 ? { frame: 'idleA', dx: 0, dy: 0 } : { frame: 'curl', dx: 0, dy: 0 };
    case 'spin':
      return { frame: a ? 'walk1' : 'walk3', dx: a ? -1 : 1, dy: 0 };
    case 'shake':
      return { frame: a ? 'happyA' : 'happyB', dx: a ? -1 : 1, dy: 0 };
    case 'munch':
    case 'leaf':
      return { frame: a ? 'eatA' : 'eatB', dx: 0, dy: 0 };
    case 'slide':
      return { frame: 'slipA', dx: t - 4, dy: 0 };
    case 'wallow':
      return { frame: a ? 'slipA' : 'slipB', dx: 0, dy: 0 };
    default:
      return { frame: a ? 'idleA' : 'idleB', dx: 0, dy: 0 };
  }
}

/** 대표 동물이 보여 줄 행동들(그 동물의 시그니처 그대로, 없으면 가만히 서 있기) */
export const showcaseKinds = (id: SpeciesId): readonly PlayKind[] => SIGNATURES[id];

/** 이 팩의 대표 동물(팩 소속이 맞는 것만) */
export function showcaseOf(packId: string): SpeciesId[] {
  const list = PACK_SHOWCASE[packId] ?? SPECIES.filter((s) => packOfSpecies(s.id) === packId).slice(0, 5).map((s) => s.id);
  return list.filter((id) => packOfSpecies(id) === packId);
}

/** 팩 안의 동물을 등급별로 묶는다(등급 순서대로, 비는 등급은 뺀다) */
export function packSpeciesByRarity(packId: string): { rarity: Rarity; species: Species[] }[] {
  const mine = SPECIES.filter((s) => packOfSpecies(s.id) === packId);
  return RARITIES.map((rarity) => ({ rarity, species: mine.filter((s) => s.rarity === rarity) })).filter((g) => g.species.length > 0);
}
