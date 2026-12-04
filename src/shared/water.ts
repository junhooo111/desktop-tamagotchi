/**
 * 물(연못): 바다 팩 동물은 물에서 살거나 물과 뭍을 오간다.
 *
 * 연못은 모니터 작업 영역 아래쪽에 놓이는 직사각형 물이다. 따로 있는 반투명 물 창이 물결을 그리고, 펫 창은 물에 잠긴 몸에 물색을 덧칠한다.
 * 이 파일은 둘이 같이 쓰는 기하(연못 위치·수면 높이·물결)와 종별 서식지를 가진다(순수 로직).
 *
 * 서식지: land 는 물과 상관없고(연못이 아예 안 보인다), both 는 뭍에서 지내다가 가끔 물로 헤엄치러 가며, water 는 연못 안에서만 산다.
 */
export type Habitat = 'land' | 'both' | 'water';

/** 물과 관련 있는 종(나머지는 모두 land). 바다 팩 종은 여기에 더한다. */
export const HABITAT: Readonly<Record<string, Habitat>> = {
  turtle: 'both',
  penguin: 'both',
  duck: 'both',
  otter: 'both',
  gull: 'both',
  crab: 'both',
  seal: 'both',
  pelican: 'both',
  sealion: 'both',
  marineiguana: 'both',
  albatross: 'both',
  walrus: 'both',
  smallfish: 'water',
  starfish: 'water',
  seahorse: 'water',
  squid: 'water',
  pufferfish: 'water',
  clownfish: 'water',
  shrimp: 'water',
  urchin: 'water',
  stingray: 'water',
  dumbo: 'water',
  jellyfish: 'water',
  crayfish: 'water',
  lionfish: 'water',
  anglerfish: 'water',
  dolphin: 'water',
  shark: 'water',
  manta: 'water',
  narwhal: 'water',
  bluering: 'water',
  axolotl: 'water',
  whale: 'water',
  kraken: 'water',
  seadragon: 'water',
  orca: 'water',
  leviathan: 'water',
  hippocampus: 'water',
  aspidochelon: 'water',
  megalodon: 'water',
  ammonite: 'water',
};

export const habitatOf = (speciesId: string): Habitat => HABITAT[speciesId] ?? 'land';

export interface WaterRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 수면 위로 물결이 출렁이는 높이(px): 물 창은 연못보다 이만큼 위까지 그린다 */
export const WAVE_PAD = 8;
/** 연못 깊이(펫 크기 배수), 너비(작업 영역 대비)와 최소·최대 너비(펫 크기 배수) */
const DEPTH_CELLS = 1.7;
const WIDTH_RATIO = 0.34;
const MIN_CELLS = 6;
const MAX_RATIO = 0.6;
/** 뭍에서 헤엄치러 온 동물이 수면에 뜰 때 몸이 수면 위로 나오는 비율(나머지는 잠긴다) */
export const FLOAT_ABOVE = 0.68;

/** 연못 자리: 작업 영역 아래쪽, 오른쪽에서 조금 떨어진 곳 */
export function poolRect(area: WaterRect, size: number): WaterRect {
  const width = Math.round(Math.min(area.width * MAX_RATIO, Math.max(size * MIN_CELLS, area.width * WIDTH_RATIO)));
  const height = Math.round(size * DEPTH_CELLS);
  return { x: Math.round(area.x + area.width - width - size * 0.6), y: area.y + area.height - height, width, height };
}

/** 뭍에서 온 동물이 헤엄치는 자리의 펫 그림 위쪽 y(몸의 아래 FLOAT_ABOVE 만 빼고 잠긴다) */
export const floatY = (pool: WaterRect, size: number): number => pool.y - size * FLOAT_ABOVE;

/** 연못 왼쪽 끝에서 u(px) 떨어진 곳의 수면이 기준선에서 얼마나 올라갔는지(위가 음수). 물 창과 펫 창이 같은 식을 쓴다. */
export function waveHeight(u: number, now: number): number {
  return Math.sin(u / 22 + now / 520) * 2.6 + Math.sin(u / 9 - now / 340) * 1.2;
}

/** 펫 몸이 수면 아래로 잠긴 정도(px, 안 잠겼으면 0). 가로 가운데가 연못 안에 있어야 잠긴다. */
export function submergedPx(pool: WaterRect, x: number, y: number, size: number): number {
  const cx = x + size / 2;
  if (cx < pool.x || cx > pool.x + pool.width) return 0;
  return Math.max(0, Math.min(size, y + size - pool.y));
}

/** 몸이 눈에 띄게(1할 넘게) 잠겨 있는가 */
export const isWet = (pool: WaterRect | null | undefined, x: number, y: number, size: number): boolean => !!pool && submergedPx(pool, x, y, size) > size * 0.1;

/** 물 색: 물 창의 몸통과 펫 창의 덧칠이 같은 색을 쓴다(RGB 와 수면에서 바닥까지의 투명도) */
export const WATER_RGB = '46, 134, 214';
export const WATER_ALPHA = { top: 0.36, bottom: 0.56 } as const;

/** 펫 창이 물 덧칠을 그릴 때 쓰는 정보(창 캔버스 좌표) */
export interface WaterOverlay {
  /** 연못 왼쪽·오른쪽 끝 */
  x0: number;
  x1: number;
  /** 수면 기준선과 연못 바닥 */
  line: number;
  bottom: number;
}
