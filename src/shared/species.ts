/**
 * 펫 종류와 스프라이트.
 *
 * 그림은 32x32 옆모습(오른쪽을 봄)이고 art/ 의 그리기 도구로 코드가 만든다.
 * 단계(알·새끼·성체)마다 그림이 따로 있고, 새끼는 성체를 줄인 것이 아니라 머리가 큰 아기 비율로 새로 그린다.
 * 한 단계에는 동작별 전용 프레임이 있다(프레임 이름과 뜻은 art/frames.ts).
 * 왼쪽을 보거나 벽에 붙을 때는 그림을 뒤집고 돌려서 쓴다(motion.ts 의 방향 규칙).
 *
 * 프레임은 처음 쓸 때 만들어서 기억해 둔다(앱이 뜰 때 전부 그리지 않는다).
 */
import { tone } from './art/color.js';
import { chunky } from './art/chunky.js';
import { accessoryPalette, DEFAULT_STYLE, effectPalette, neckPalette, tintLook, type PetStyle } from './art/style.js';
import { applyEffect } from './art/extras.js';
import { applyLegendFx, GOLD_SHEEN, hasLegendFx } from './art/legend-fx.js';
import { birdFrames } from './art/bird-plan.js';
import { type BirdSpec } from './art/bird.js';
import { CHICK, DUCK, GRIFFIN, OWL, PARROT, PEACOCK, PENGUIN, PHOENIX } from './art/bird-species.js';
import { EGG_LOOK, eggFrames } from './art/egg.js';
import { type Frames } from './art/frames.js';
import { quadFrames, type Gait } from './art/quad-plan.js';
import { type QuadSpec } from './art/quadruped.js';
import { AMMONITE, ASPIDOCHELON, HIPPOCAMPUS, LEVIATHAN, MEGALODON, KRAKEN, ORCA, SEADRAGON, WHALE, ALBATROSS, ANGLER, AXOLOTL, BLUERING, DOLPHIN, MANTA, NARWHAL, SHARK, CRAB, CRAYFISH, CLOWNFISH, DUMBO, JELLY, LIONFISH, PUFFER, SEAHORSE, SHRIMP, SMALLFISH, SQUID, STARFISH, STINGRAY, URCHIN, GULL, HERMIT, IGUANA, PELICAN, SEAL, SEALION, WALRUS, handSpriteFrames, type HandSpec } from './art/ocean-hand.js';
import { ALPACA, ARCTICFOX, AZURE, BEAR, CAT, COW, DEER, DOG, DRAGON, FOX, GOAT, HAMSTER, HEDGEHOG, HORSE, KANGAROO, KOALA, KUMIHO, LION, MOUSE, OTTER, PANDA, PIG, QILIN, RABBIT, RACCOON, REDPANDA, SHEEP, SQUIRREL, TIGER, TORTOISE, TURTLE, UNICORN, WHITETIGER, WOLF } from './art/quad-species.js';
import { paletteOf, type Look } from './art/types.js';
import { SIZE } from './pixel.js';
import { hasLegendFormRarity, type Rarity } from './rarity.js';

export { FRAME_NAMES, type FrameName, type Frames } from './art/frames.js';
export { ACCESSORIES, type Accessory } from './art/accessory.js';
export { DEFAULT_STYLE, VARIANTS, isAccessory, isVariant, type PetStyle, type Variant } from './art/style.js';
export { EFFECTS, NECKS, isEffect, isNeck, type Effect, type Neck } from './art/extras.js';
export { PROPS, isProp, type Prop } from './art/props.js';
export { SIZE as SPRITE_SIZE };

export type SpeciesId =
  | 'rabbit'
  | 'cat'
  | 'dog'
  | 'turtle'
  | 'chick'
  | 'duck'
  | 'fox'
  | 'hamster'
  | 'penguin'
  | 'panda'
  | 'bear'
  | 'pig'
  | 'sheep'
  | 'owl'
  // 히든 동물: 뽑기에서 아주 드물게 나오고, 성체 다음 단계(전설)까지 자란다
  | 'dragon'
  | 'azure'
  | 'whitetiger'
  | 'tortoise'
  | 'phoenix'
  | 'qilin'
  | 'otter'
  | 'alpaca'
  | 'parrot'
  | 'raccoon'
  | 'redpanda'
  | 'arcticfox'
  | 'peacock'
  | 'lion'
  | 'unicorn'
  | 'kumiho'
  | 'griffin'
  // 2026-12 추가: 고급 4종·희귀 2종·특별 2종
  | 'squirrel'
  | 'hedgehog'
  | 'deer'
  | 'cow'
  | 'wolf'
  | 'horse'
  | 'koala'
  | 'kangaroo'
  // 2026-12 기본 팩 보충(거북이·펭귄이 바다 팩으로 옮겨 가는 자리): 일반 쥐·고급 염소·특별 호랑이
  | 'mouse'
  | 'goat'
  | 'tiger'
  // 2026-12 바다 팩(손그림 몸): 일반 3 · 고급 2 · 희귀 3 · 특별 1 — 팩이 열리기 전에는 서버가 내주지 않는다
  | 'gull'
  | 'crab'
  | 'hermitcrab'
  | 'seal'
  | 'pelican'
  | 'sealion'
  | 'marineiguana'
  | 'albatross'
  | 'walrus'
  // 2탄: 물속에서 헤엄치는 동물
  | 'smallfish'
  | 'starfish'
  | 'seahorse'
  | 'squid'
  | 'pufferfish'
  | 'clownfish'
  | 'shrimp'
  | 'urchin'
  | 'stingray'
  | 'dumbo'
  | 'jellyfish'
  | 'crayfish'
  | 'lionfish'
  | 'anglerfish'
  | 'dolphin'
  | 'shark'
  | 'manta'
  | 'narwhal'
  | 'bluering'
  | 'axolotl'
  | 'whale'
  | 'kraken'
  | 'seadragon'
  | 'orca'
  | 'leviathan'
  | 'hippocampus'
  | 'aspidochelon'
  | 'megalodon'
  | 'ammonite';
/** 전설(legend)은 히든 동물만 가는 성체 다음 단계다. 히든이 아닌 동물에게 요청하면 성체 그림을 쓴다. */
export type SpriteStage = 'egg' | 'baby' | 'adult' | 'legend';

export interface SpriteSet {
  /** 문자 → '#rrggbb' */
  readonly palette: Readonly<Record<string, string>>;
  readonly frames: Frames;
  /** 눈을 깜빡일 때 눈 자리에 칠할 몸 색 문자. 얼굴이 없으면 빈 문자열이다. */
  readonly skin: string;
}

export interface Species {
  readonly id: SpeciesId;
  readonly name: string;
  /** 등급(일반·고급·희귀·특별·전설·히든). 뽑기 확률이 등급마다 다르고, 전설·히든은 전설 단계까지 자란다. */
  readonly rarity: Rarity;
}

type Design =
  | { kind: 'quad'; spec: QuadSpec; gait: Gait; skin: string }
  | { kind: 'bird'; spec: BirdSpec; skin: string }
  | { kind: 'hand'; spec: HandSpec; skin: string };

const DESIGNS: Record<SpeciesId, Design> = {
  rabbit: { kind: 'quad', spec: RABBIT, gait: 'hop', skin: 'f' },
  cat: { kind: 'quad', spec: CAT, gait: 'trot', skin: 'f' },
  dog: { kind: 'quad', spec: DOG, gait: 'trot', skin: 'f' },
  turtle: { kind: 'quad', spec: TURTLE, gait: 'trot', skin: 'f' },
  chick: { kind: 'bird', spec: CHICK, skin: 'f' },
  duck: { kind: 'bird', spec: DUCK, skin: 'g' },
  fox: { kind: 'quad', spec: FOX, gait: 'trot', skin: 'f' },
  hamster: { kind: 'quad', spec: HAMSTER, gait: 'trot', skin: 'f' },
  penguin: { kind: 'bird', spec: PENGUIN, skin: 'f' },
  panda: { kind: 'quad', spec: PANDA, gait: 'trot', skin: 'f' },
  bear: { kind: 'quad', spec: BEAR, gait: 'trot', skin: 'f' },
  pig: { kind: 'quad', spec: PIG, gait: 'trot', skin: 'f' },
  sheep: { kind: 'quad', spec: SHEEP, gait: 'trot', skin: 'f' },
  owl: { kind: 'bird', spec: OWL, skin: 'f' },
  dragon: { kind: 'quad', spec: DRAGON, gait: 'trot', skin: 'f' },
  azure: { kind: 'quad', spec: AZURE, gait: 'trot', skin: 'f' },
  whitetiger: { kind: 'quad', spec: WHITETIGER, gait: 'trot', skin: 'f' },
  tortoise: { kind: 'quad', spec: TORTOISE, gait: 'trot', skin: 'f' },
  phoenix: { kind: 'bird', spec: PHOENIX, skin: 'f' },
  qilin: { kind: 'quad', spec: QILIN, gait: 'trot', skin: 'f' },
  otter: { kind: 'quad', spec: OTTER, gait: 'trot', skin: 'f' },
  alpaca: { kind: 'quad', spec: ALPACA, gait: 'trot', skin: 'f' },
  parrot: { kind: 'bird', spec: PARROT, skin: 'f' },
  raccoon: { kind: 'quad', spec: RACCOON, gait: 'trot', skin: 'f' },
  redpanda: { kind: 'quad', spec: REDPANDA, gait: 'trot', skin: 'f' },
  arcticfox: { kind: 'quad', spec: ARCTICFOX, gait: 'trot', skin: 'f' },
  peacock: { kind: 'bird', spec: PEACOCK, skin: 'f' },
  lion: { kind: 'quad', spec: LION, gait: 'trot', skin: 'f' },
  unicorn: { kind: 'quad', spec: UNICORN, gait: 'trot', skin: 'f' },
  kumiho: { kind: 'quad', spec: KUMIHO, gait: 'trot', skin: 'f' },
  griffin: { kind: 'bird', spec: GRIFFIN, skin: 'f' },
  squirrel: { kind: 'quad', spec: SQUIRREL, gait: 'trot', skin: 'f' },
  hedgehog: { kind: 'quad', spec: HEDGEHOG, gait: 'trot', skin: 'f' },
  deer: { kind: 'quad', spec: DEER, gait: 'trot', skin: 'f' },
  cow: { kind: 'quad', spec: COW, gait: 'trot', skin: 'f' },
  wolf: { kind: 'quad', spec: WOLF, gait: 'trot', skin: 'f' },
  horse: { kind: 'quad', spec: HORSE, gait: 'trot', skin: 'f' },
  koala: { kind: 'quad', spec: KOALA, gait: 'trot', skin: 'f' },
  kangaroo: { kind: 'quad', spec: KANGAROO, gait: 'trot', skin: 'f' },
  mouse: { kind: 'quad', spec: MOUSE, gait: 'trot', skin: 'f' },
  goat: { kind: 'quad', spec: GOAT, gait: 'trot', skin: 'f' },
  tiger: { kind: 'quad', spec: TIGER, gait: 'trot', skin: 'f' },
  gull: { kind: 'hand', spec: GULL, skin: 'f' },
  crab: { kind: 'hand', spec: CRAB, skin: 'f' },
  hermitcrab: { kind: 'hand', spec: HERMIT, skin: 'f' },
  seal: { kind: 'hand', spec: SEAL, skin: 'f' },
  pelican: { kind: 'hand', spec: PELICAN, skin: 'f' },
  sealion: { kind: 'hand', spec: SEALION, skin: 'f' },
  marineiguana: { kind: 'hand', spec: IGUANA, skin: 'f' },
  albatross: { kind: 'hand', spec: ALBATROSS, skin: 'f' },
  walrus: { kind: 'hand', spec: WALRUS, skin: 'f' },
  smallfish: { kind: 'hand', spec: SMALLFISH, skin: 'f' },
  starfish: { kind: 'hand', spec: STARFISH, skin: 'f' },
  seahorse: { kind: 'hand', spec: SEAHORSE, skin: 'f' },
  squid: { kind: 'hand', spec: SQUID, skin: 'f' },
  pufferfish: { kind: 'hand', spec: PUFFER, skin: 'f' },
  clownfish: { kind: 'hand', spec: CLOWNFISH, skin: 'f' },
  shrimp: { kind: 'hand', spec: SHRIMP, skin: 'f' },
  urchin: { kind: 'hand', spec: URCHIN, skin: 'f' },
  stingray: { kind: 'hand', spec: STINGRAY, skin: 'f' },
  dumbo: { kind: 'hand', spec: DUMBO, skin: 'f' },
  jellyfish: { kind: 'hand', spec: JELLY, skin: 'f' },
  crayfish: { kind: 'hand', spec: CRAYFISH, skin: 'f' },
  lionfish: { kind: 'hand', spec: LIONFISH, skin: 'f' },
  anglerfish: { kind: 'hand', spec: ANGLER, skin: 'f' },
  dolphin: { kind: 'hand', spec: DOLPHIN, skin: 'f' },
  shark: { kind: 'hand', spec: SHARK, skin: 'f' },
  manta: { kind: 'hand', spec: MANTA, skin: 'f' },
  narwhal: { kind: 'hand', spec: NARWHAL, skin: 'f' },
  bluering: { kind: 'hand', spec: BLUERING, skin: 'f' },
  axolotl: { kind: 'hand', spec: AXOLOTL, skin: 'f' },
  whale: { kind: 'hand', spec: WHALE, skin: 'f' },
  kraken: { kind: 'hand', spec: KRAKEN, skin: 'f' },
  seadragon: { kind: 'hand', spec: SEADRAGON, skin: 'f' },
  orca: { kind: 'hand', spec: ORCA, skin: 'f' },
  leviathan: { kind: 'hand', spec: LEVIATHAN, skin: 'f' },
  hippocampus: { kind: 'hand', spec: HIPPOCAMPUS, skin: 'f' },
  aspidochelon: { kind: 'hand', spec: ASPIDOCHELON, skin: 'f' },
  megalodon: { kind: 'hand', spec: MEGALODON, skin: 'f' },
  ammonite: { kind: 'hand', spec: AMMONITE, skin: 'f' },
};

const R = (id: SpeciesId, name: string, rarity: Rarity): Species => ({ id, name, rarity });

export const SPECIES: readonly Species[] = [
  R('rabbit', '토끼', 'common'),
  R('cat', '고양이', 'common'),
  R('dog', '강아지', 'common'),
  R('turtle', '거북이', 'common'),
  R('chick', '병아리', 'common'),
  R('duck', '오리', 'common'),
  R('fox', '여우', 'common'),
  R('mouse', '쥐', 'common'),
  R('hamster', '햄스터', 'uncommon'),
  R('bear', '곰', 'uncommon'),
  R('pig', '돼지', 'uncommon'),
  R('squirrel', '다람쥐', 'uncommon'),
  R('hedgehog', '고슴도치', 'uncommon'),
  R('deer', '사슴', 'uncommon'),
  R('cow', '젖소', 'uncommon'),
  R('goat', '염소', 'uncommon'),
  R('owl', '부엉이', 'rare'),
  R('sheep', '양', 'rare'),
  R('otter', '수달', 'rare'),
  R('alpaca', '알파카', 'rare'),
  R('parrot', '앵무새', 'rare'),
  R('raccoon', '너구리', 'rare'),
  R('wolf', '늑대', 'rare'),
  R('horse', '말', 'rare'),
  R('panda', '판다', 'special'),
  R('penguin', '펭귄', 'special'),
  R('redpanda', '레서판다', 'special'),
  R('arcticfox', '북극여우', 'special'),
  R('peacock', '공작', 'special'),
  R('lion', '사자', 'special'),
  R('koala', '코알라', 'special'),
  R('kangaroo', '캥거루', 'special'),
  R('tiger', '호랑이', 'special'),
  R('gull', '갈매기', 'common'),
  R('crab', '게', 'common'),
  R('hermitcrab', '소라게', 'common'),
  R('seal', '바다표범', 'uncommon'),
  R('pelican', '펠리컨', 'uncommon'),
  R('sealion', '바다사자', 'rare'),
  R('marineiguana', '바다이구아나', 'rare'),
  R('albatross', '앨버트로스', 'rare'),
  R('walrus', '바다코끼리', 'special'),
  R('smallfish', '꼬마물고기', 'common'),
  R('starfish', '불가사리', 'common'),
  R('seahorse', '해마', 'common'),
  R('squid', '오징어', 'uncommon'),
  R('pufferfish', '복어', 'uncommon'),
  R('clownfish', '흰동가리', 'uncommon'),
  R('shrimp', '새우', 'uncommon'),
  R('urchin', '성게', 'uncommon'),
  R('stingray', '가오리', 'uncommon'),
  R('dumbo', '우무문어', 'rare'),
  R('jellyfish', '해파리', 'rare'),
  R('crayfish', '가재', 'rare'),
  R('lionfish', '쏠배감펭', 'rare'),
  R('anglerfish', '아귀', 'rare'),
  R('dolphin', '돌고래', 'special'),
  R('shark', '상어', 'special'),
  R('manta', '만타가오리', 'special'),
  R('narwhal', '일각고래', 'special'),
  R('bluering', '푸른고리문어', 'special'),
  R('axolotl', '우파루파', 'special'),
  R('whale', '흰수염고래', 'legend'),
  R('kraken', '크라켄', 'legend'),
  R('seadragon', '해룡', 'legend'),
  R('orca', '범고래', 'legend'),
  R('leviathan', '리바이어던', 'hidden'),
  R('hippocampus', '히포캄푸스', 'hidden'),
  R('aspidochelon', '아스피도켈론', 'hidden'),
  R('megalodon', '메갈로돈', 'hidden'),
  R('ammonite', '암모나이트', 'hidden'),
  R('dragon', '용', 'legend'),
  R('unicorn', '유니콘', 'legend'),
  R('kumiho', '구미호', 'legend'),
  R('griffin', '그리핀', 'legend'),
  R('azure', '청룡', 'hidden'),
  R('whitetiger', '백호', 'hidden'),
  R('tortoise', '현무', 'hidden'),
  R('phoenix', '주작', 'hidden'),
  R('qilin', '기린', 'hidden'),
];

/** 등급별 동물 목록 */
export const speciesOf = (rarity: Rarity): readonly Species[] => SPECIES.filter((s) => s.rarity === rarity);
export const COMMON_SPECIES: readonly Species[] = speciesOf('common');
export const LEGEND_SPECIES: readonly Species[] = speciesOf('legend');
export const HIDDEN_SPECIES: readonly Species[] = speciesOf('hidden');

export const rarityOf = (id: SpeciesId): Rarity => SPECIES.find((s) => s.id === id)?.rarity ?? 'common';
/** 진짜 히든(이름과 모습을 숨겨 두는 비밀 동물) */
export const isHiddenSpecies = (id: SpeciesId): boolean => rarityOf(id) === 'hidden';
/** 전설 단계(금빛 날개·불꽃 갈기)까지 자라는 동물: 전설과 히든 */
export const hasLegendForm = (id: SpeciesId): boolean => hasLegendFormRarity(rarityOf(id));

/** 전설 단계: 몸에 금빛 날개가 돋고 불꽃 갈기가 난다(히든 동물만). */
function legendDesign(d: Design, id?: SpeciesId): Design {
  // 손그림 몸은 종마다 그린 전설 단계 그림이 있으면 그것을 쓴다(금빛 날개·갈기를 덧붙이는 코드는 쓰지 않는다)
  if (d.kind === 'hand') return d.spec.legend === undefined ? d : { ...d, spec: { ...d.spec, look: d.spec.legend.look, art: d.spec.legend.art } };
  // 백호는 날개 대신, 푸른 영기가 불꽃처럼 일렁이는 갈기와 더 굵은 줄무늬를 두른다(호랑이에게 날개는 어울리지 않는다)
  if (id === 'whitetiger' && d.kind === 'quad') return { ...d, spec: { ...d.spec, look: { ...d.spec.look, inner: tone('#8fd4ff'), accent: tone('#2f3956') }, mane: 'flame' } };
  if (d.kind === 'bird') return { ...d, spec: { ...d.spec, bodyWings: true } };
  return { ...d, spec: { ...d.spec, look: { ...d.spec.look, beak: d.spec.bodyWings || d.spec.horns ? d.spec.look.beak : tone('#ffd34a') }, bodyWings: true, mane: d.spec.mane ?? 'flame' } };
}

/** 모든 프레임을 16칸 굵기로 뭉친다(art/chunky.ts) */
function chunkAll(frames: Frames): Frames {
  return Object.fromEntries(Object.entries(frames).map(([k, v]) => [k, chunky(v)])) as Frames;
}

const cache = new Map<string, SpriteSet>();

/** 종·단계·스타일에 맞는 스프라이트. 알 단계는 종·스타일과 상관없이 같은 알이다. */
export function spriteSet(id: SpeciesId, stage: SpriteStage, style: PetStyle = DEFAULT_STYLE): SpriteSet {
  const key = stage === 'egg' ? 'egg' : [id, stage === 'legend' && !hasLegendForm(id) ? 'adult' : stage, style.variant, style.accessory, style.neck ?? 'none', style.effect ?? 'none', (style.effect && style.effect !== 'none') || hasLegendFx(style) ? (style.effectPhase ?? 0) : 0].join('/');
  const cached = cache.get(key);
  if (cached) return cached;
  let made: SpriteSet;
  if (stage === 'egg') {
    made = { palette: paletteOf(EGG_LOOK), frames: chunkAll(eggFrames()), skin: '' };
  } else {
    const legend = stage === 'legend' && hasLegendForm(id);
    const d = legend ? legendDesign(DESIGNS[id], id) : DESIGNS[id];
    const artStage = stage === 'baby' ? 'baby' : 'adult';
    const look = tintLook(d.spec.look, style.variant);
    const extra = { accessory: style.accessory, neck: style.neck ?? 'none' } as const;
    const frames =
      d.kind === 'quad'
        ? quadFrames({ ...d.spec, look, ...extra }, artStage, d.gait)
        : d.kind === 'bird'
          ? birdFrames({ ...d.spec, look, ...extra }, artStage)
          : handSpriteFrames({ ...d.spec, look }, artStage, extra);
    const chunked = chunkAll(frames);
    const phase = style.effectPhase ?? 0;
    const legendFx = hasLegendFx(style) ? (Object.fromEntries(Object.entries(chunked).map(([k, v]) => [k, applyLegendFx(v, style, phase)])) as Frames) : chunked;
    const withEffect = style.effect && style.effect !== 'none' ? (Object.fromEntries(Object.entries(legendFx).map(([k, v]) => [k, applyEffect(v, style.effect, phase)])) as Frames) : legendFx;
    made = { palette: { ...paletteOf(look), ...accessoryPalette(style.accessory), ...neckPalette(style.neck), ...effectPalette(style.effect), ...(style.variant === 'gold' ? { W: GOLD_SHEEN } : {}) }, frames: withEffect, skin: d.skin };
  }
  cache.set(key, made);
  return made;
}

export function getSpecies(id: SpeciesId): Species {
  const found = SPECIES.find((s) => s.id === id);
  if (!found) throw new Error(`알 수 없는 펫 종류: ${id}`);
  return found;
}

export function isSpeciesId(value: unknown): value is SpeciesId {
  return typeof value === 'string' && SPECIES.some((s) => s.id === value);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 프레임 하나를 정수 배율로 키운 RGBA 비트맵으로 만든다(트레이 아이콘·앱 아이콘·미리보기용). */
export function frameToRgba(
  rows: readonly string[],
  palette: Readonly<Record<string, string>>,
  scale: number,
): { width: number; height: number; data: Uint8Array } {
  const size = SIZE * scale;
  const data = new Uint8Array(size * size * 4);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const hex = palette[ch];
      if (!hex) return;
      const [r, g, b] = hexToRgb(hex);
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const i = ((y * scale + dy) * size + (x * scale + dx)) * 4;
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
          data[i + 3] = 255;
        }
      }
    });
  });
  return { width: size, height: size, data };
}
