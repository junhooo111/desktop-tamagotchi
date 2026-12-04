/**
 * 종마다 다른 움직임: 걷는 속도·뛰는 속도·날아가는 속도의 배율과 활동성.
 *
 * 배율은 기본 속도(걷기 35 · 뛰기 100 · 날기 90 px/s, main/behavior.ts 의 SPEED)에 곱한다. 실제 동물의 걸음 빠르기와 성격을 반영한 값이고,
 * 1 이 평균이다. 활동성(energy)은 가만히 있기보다 돌아다니고 노는 쪽으로 얼마나 기우는지다(1 이 평균, 클수록 부산하고 작을수록 느긋하다).
 * 이 값은 보기에만 영향을 주고 경험치·보상 같은 게임 규칙에는 쓰이지 않는다.
 */
import { hasLegendForm, type SpeciesId, type SpriteStage } from './species.js';
import { habitatOf, type Habitat } from './water.js';

export interface MoveTraits {
  /** 걷기 속도 배율 */
  walk: number;
  /** 뛰기 속도 배율 */
  run: number;
  /** 날기 속도 배율(날 수 있을 때만 쓴다) */
  fly: number;
  /** 활동성: 움직임·놀이를 고를 무게와 가만히 있는 시간에 곱한다 */
  energy: number;
  /** 지금 모습(단계)에서 날 수 있는가 */
  canFly: boolean;
  /** 서식지(없으면 뭍). water 는 연못 안에서만 살고 both 는 뭍과 연못을 오간다(water.ts) */
  habitat?: Habitat;
}

/** 배율이 모두 1 인 평균 움직임(알이거나 모를 때) */
export const DEFAULT_TRAITS: MoveTraits = { walk: 1, run: 1, fly: 1, energy: 1, canFly: false };

interface Base {
  walk: number;
  run: number;
  energy: number;
  fly?: number;
}

const T = (walk: number, run: number, energy: number, fly?: number): Base => (fly === undefined ? { walk, run, energy } : { walk, run, energy, fly });

/** 종별 값. 느린 동물(거북이·코알라·고슴도치)은 걸음도 느리고 느긋하며, 말·사슴·토끼는 빠르고, 다람쥐·햄스터·수달은 부산하다. */
export const BASE_TRAITS: Readonly<Record<SpeciesId, Base>> = {
  turtle: T(0.35, 0.4, 0.4),
  tortoise: T(0.5, 0.6, 0.5), // 현무
  koala: T(0.5, 0.6, 0.35),
  hedgehog: T(0.6, 0.75, 0.7),
  panda: T(0.7, 0.8, 0.6),
  penguin: T(0.7, 0.9, 0.9),
  pig: T(0.8, 0.95, 0.7),
  sheep: T(0.8, 1, 0.7),
  cow: T(0.8, 0.95, 0.65),
  redpanda: T(0.8, 1, 1),
  bear: T(0.9, 1.1, 0.8),
  alpaca: T(0.9, 1.2, 0.9),
  raccoon: T(0.9, 1.2, 1.1),
  peacock: T(0.9, 1.1, 0.9),
  chick: T(0.9, 1.2, 1.5),
  duck: T(0.85, 1, 1, 0.9),
  owl: T(0.8, 1, 0.7, 0.9),
  parrot: T(0.9, 1.1, 1.4, 1.1),
  cat: T(1, 1.5, 1),
  hamster: T(1, 1.2, 1.5),
  otter: T(1, 1.3, 1.5),
  arcticfox: T(1, 1.4, 1.1),
  dog: T(1.1, 1.5, 1.4),
  fox: T(1.1, 1.5, 1.2),
  lion: T(1.1, 1.8, 0.8),
  deer: T(1.2, 1.8, 1.1),
  rabbit: T(1.2, 1.6, 1.3),
  squirrel: T(1.2, 1.7, 1.6),
  mouse: T(1.1, 1.5, 1.6), // 작고 재빠르며 부산하다
  goat: T(1, 1.5, 1.2), // 가볍게 뛰어다니는 편
  tiger: T(1.1, 1.9, 0.9), // 평소엔 느긋하다가 뛰면 빠르다
  gull: T(0.9, 1.3, 1.3, 1.1), // 부산하게 총총, 날면 빠르다
  crab: T(0.8, 1.4, 1.1), // 옆으로 재빠르게 종종
  hermitcrab: T(0.4, 0.5, 0.5), // 껍데기가 무거워 느릿느릿
  seal: T(0.6, 0.8, 0.6), // 뭍에서는 뒤뚱뒤뚱 느리다
  pelican: T(0.7, 0.9, 0.7, 0.9), // 묵직해서 느긋하다
  sealion: T(0.8, 1.1, 1.1), // 지느러미로 제법 빨리 나아간다
  marineiguana: T(0.6, 0.8, 0.5), // 햇볕 쬐며 느긋하다
  albatross: T(0.8, 1, 0.6, 1.3), // 땅에선 어색하지만 하늘에선 가장 빠르다
  walrus: T(0.5, 0.6, 0.4), // 덩치가 커서 가장 느긋하다
  smallfish: T(1.1, 1.5, 1.5), // 재빠르게 헤엄친다
  starfish: T(0.3, 0.4, 0.3), // 바닥을 아주 느리게 기어간다
  seahorse: T(0.5, 0.7, 0.6), // 느긋하게 떠다닌다
  squid: T(1.0, 1.6, 1.2), // 먹물을 뿜으며 빠르다
  pufferfish: T(0.6, 0.9, 0.7), // 뒤뚱뒤뚱
  clownfish: T(1.0, 1.4, 1.3), // 말미잘 곁을 부산하게
  shrimp: T(0.9, 1.5, 1.2), // 뒤로 튀어 오른다
  urchin: T(0.3, 0.4, 0.3), // 바닥에 붙어 거의 안 움직인다
  stingray: T(0.8, 1.2, 0.7), // 펄럭이며 미끄러진다
  dumbo: T(0.7, 0.9, 0.8), // 귀를 팔랑이며 천천히
  jellyfish: T(0.5, 0.6, 0.6), // 둥둥 떠다닌다
  crayfish: T(0.8, 1.3, 0.9), // 집게발 들고 바닥을 걷는다
  lionfish: T(0.7, 1.0, 0.8), // 우아하게 느릿느릿
  anglerfish: T(0.5, 0.7, 0.4), // 가만히 기다리는 사냥꾼
  dolphin: T(1.3, 1.9, 1.4), // 신나게 헤엄치며 뛰어오른다
  shark: T(1.0, 1.5, 0.9), // 쉬지 않고 돈다
  manta: T(0.7, 1.1, 0.7), // 날개를 펄럭이며 미끄러진다
  narwhal: T(0.6, 0.8, 0.6), // 뿔을 내밀고 느긋하게
  bluering: T(0.6, 0.8, 0.7), // 조용히 바닥을 기어 다닌다
  axolotl: T(0.5, 0.6, 0.6), // 느릿느릿 웃으며 걷는다
  whale: T(0.4, 0.7, 0.4), // 덩치가 커서 유유히 나아간다
  kraken: T(0.8, 1.2, 0.9), // 촉수로 꿈틀꿈틀
  seadragon: T(1.0, 1.6, 1.1), // 물결을 타고 미끄러진다
  orca: T(1.3, 1.9, 1.3), // 빠르고 당당하게
  leviathan: T(0.9, 1.4, 1.0), // 거대한 몸으로 꿈틀꿈틀
  hippocampus: T(1.3, 1.9, 1.3), // 물결 위를 질주한다
  aspidochelon: T(0.3, 0.5, 0.3), // 섬을 지고 아주 느리게
  megalodon: T(1.2, 1.8, 1.1), // 먹잇감을 노리며 힘차게
  ammonite: T(0.5, 0.7, 0.5), // 껍데기를 이고 느긋하게
  wolf: T(1.2, 1.7, 1.2),
  kangaroo: T(1.2, 1.8, 1.4),
  horse: T(1.4, 2, 1.3),
  // 전설·히든
  dragon: T(1, 1.3, 1.1, 1),
  azure: T(1, 1.4, 1.1, 1),
  whitetiger: T(1.1, 1.8, 1),
  phoenix: T(1, 1.3, 1.2, 1.2),
  qilin: T(1.2, 1.7, 1),
  unicorn: T(1.3, 1.9, 1.1),
  kumiho: T(1.2, 1.6, 1.2),
  griffin: T(1.1, 1.5, 1.1, 1.2),
};

/** 새끼 때부터 자라서 날 수 있는 새와 날개 달린 동물(공작·펭귄·병아리는 못 난다) */
export const FLYERS: ReadonlySet<SpeciesId> = new Set<SpeciesId>(['duck', 'owl', 'parrot', 'phoenix', 'griffin', 'dragon', 'gull', 'pelican', 'albatross']);

/**
 * 이 종이 이 단계에서 날 수 있는가: 알과 새끼는 못 난다. 자란 뒤에는 날 수 있는 새·용이 날고,
 * 전설 단계에서는 금빛 날개가 돋는 동물(전설·히든 등급)이 모두 난다.
 */
export function canFly(id: SpeciesId, stage: SpriteStage): boolean {
  if (stage === 'egg' || stage === 'baby') return false;
  if (FLYERS.has(id)) return true;
  return stage === 'legend' && hasLegendForm(id);
}

export function traitsOf(id: SpeciesId, stage: SpriteStage): MoveTraits {
  if (stage === 'egg') return DEFAULT_TRAITS;
  const b = BASE_TRAITS[id];
  return { walk: b.walk, run: b.run, fly: b.fly ?? 1, energy: b.energy, canFly: canFly(id, stage), habitat: habitatOf(id) };
}
