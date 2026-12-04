/**
 * 바다 팩 동물(손그림 16x16). 눈 하이라이트·볼터치 없이 기본 팩처럼 단순하게 그린다(2026-12).
 * 서 있는 그림 한 장에서 36프레임을 만든다(hand.ts). 글자 규칙은 types.ts 와 같다.
 */
import { babyArt, handFrames, type HandOptions } from './hand.js';
import type { Frames } from './frames.js';
import { makeLook, type Look } from './types.js';

export interface HandSpec {
  readonly look: Look;
  readonly art: readonly string[];
  /** 맨 아래 몇 줄이 발인가(걸을 때 따로 움직인다) */
  readonly feet: number;
  /** 날갯짓할 때 올라가는 날개 칸의 글자(날 수 있는 새만) */
  readonly wing?: string;
  /** 물속에서 헤엄치는 몸(발 없음): 걷기·뛰기가 좌우 흔들림이다 */
  readonly swim?: boolean;
  /** 새끼 손그림(없으면 성체를 줄여 쓴다). 12칸 이하 */
  readonly baby?: readonly string[];
  /** 새끼 그림 맨 아래 몇 줄이 발인가(없으면 0) */
  readonly babyFeet?: number;
  /** 전설 단계(금빛 모습). 없으면 성체 그림 그대로 쓴다. 전설·히든 종만 둔다 */
  readonly legend?: { readonly look: Look; readonly art: readonly string[] };
}

export const handSpriteFrames = (spec: HandSpec, stage: 'adult' | 'baby' = 'adult', extra: Pick<HandOptions, 'accessory' | 'neck'> = {}): Frames => {
  const opts: HandOptions = { ...extra, ...(spec.wing === undefined ? {} : { wing: spec.wing }), ...(spec.swim === true ? { swim: true } : {}) };
  if (stage === 'adult') return handFrames(spec.art, spec.feet, opts);
  if (spec.baby !== undefined) return handFrames(spec.baby, spec.babyFeet ?? 0, opts);
  const b = babyArt(spec.art, spec.feet);
  return handFrames(b.art, b.feet, opts);
};

/** 게 */
export const CRAB: HandSpec = {
  look: makeLook({ fur: '#e8553a', outline: '#5a2418', eye: '#1c1c24', accent: '#c93a26' }),
  feet: 1,
  baby: [
    '..k......k..',
    '.kfk....kfk.',
    '.kfkkkkkkfk.',
    '..kffffffk..',
    '..kfeffefk..',
    '..kffffffk..',
    '...kkkkkk...',
    '..k.k..k.k..',
  ],
  babyFeet: 1,
  art: [
    '................',
    'kk.k.kk..kk.k.kk',
    'kffkkfekkefkkffk',
    '.kfkkffffffkkfk.',
    '..kkffffffffkk..',
    '.kffffffffffffk.',
    '.kffffkkkkffffk.',
    '..kffffffffffk..',
    '...kkkkkkkkkk...',
    '..k.k.k..k.k.k..',
  ],
};

/** 소라게 */
export const HERMIT: HandSpec = {
  look: makeLook({ fur: '#f0866a', outline: '#6b3a22', eye: '#1c1c24', accent: '#f3dfc0' }),
  feet: 1,
  baby: [
    '...kkkk.....',
    '..kaaaak.kk.',
    '.kahhhaakfek',
    '.kahkhhakkkk',
    '.kaahhhaakfk',
    '.kaaaaaakkk.',
    '..kkkkkkkk..',
    '...k.k.k.k..',
  ],
  babyFeet: 1,
  art: [
    '................',
    '....kkkk........',
    '...kaaaak.kk.kk.',
    '..kahhhaakfe.fe.',
    '..kahkkhakkkkkkk',
    '.kaahkhhaakffffk',
    '.kahhkkhaakffffk',
    '.kaahhhaaakfffk.',
    '.kaaaaaaaakkkkk.',
    '..kkkkkkkkkkkkk.',
    '....k.k..k.k.k..',
  ],
};

/** 바다사자 */
export const SEALION: HandSpec = {
  look: makeLook({ fur: '#8a5a38', outline: '#35221a', eye: '#101018', nose: '#1a1a20', belly: '#d6ac7c' }),
  feet: 1,
  baby: [
    '....kkkk....',
    '...kffffk...',
    '..kfffefnk..',
    '..kffffbbk..',
    '..kfffffk...',
    '.kfffffffk..',
    'kfkfffffffk.',
    'kfkkkkkkkk..',
  ],
  babyFeet: 1,
  art: [
    '................',
    '......kkkkk.....',
    '.....kffffffk...',
    '....kfffefffnk..',
    '....kffffffbbk..',
    '.....kffffffk...',
    '....kfffffffk...',
    '...kffffffffffk.',
    '..kfffffffffffk.',
    '.kffffffffffffk.',
    'kfkkffffffffkkk.',
    'kfkkkkkkkkkkk...',
  ],
};

/** 바다코끼리 */
export const WALRUS: HandSpec = {
  look: makeLook({ fur: '#9a7058', outline: '#4a3226', eye: '#101018', nose: '#2a1a14', belly: '#d8c9b8', accent: '#fff8e8' }),
  feet: 2,
  baby: [
    '...kkkkkk...',
    '..kffffffk..',
    '.kfefffffefk',
    '.kfffnnnfffk',
    '.kffhaaahffk',
    '.kfffa.affk.',
    '..kffffffk..',
    '...kkkkkk...',
    '...kk..kk...',
  ],
  babyFeet: 1,
  art: [
    '................',
    '................',
    '....kkkkkkkk....',
    '...kffffffffk...',
    '..kfffeffffefk..',
    '..kfffhnnhfffk..',
    '..kffhahhahffk..',
    '..kffhaaaahffk..',
    '.kfffffaafffffk.',
    '.kffffffffffffk.',
    '.kfffffffffffffk',
    '..kkffkkkkffkk..',
    '....kk....kk....',
  ],
};

/** 바다표범 */
export const SEAL: HandSpec = {
  look: makeLook({ fur: '#a9b4c2', outline: '#2f3a48', eye: '#101018', nose: '#1a1a22', accent: '#6f7d90' }),
  feet: 1,
  baby: [
    '....kkkk....',
    '...kffffk...',
    '..kfffefnk..',
    '..kffffffk..',
    '.kfffhhfffk.',
    'kfkfffffffk.',
    'kfkkkkkkkk..',
  ],
  babyFeet: 1,
  art: [
    '................',
    '......kkkkkk....',
    '.....kffffffk...',
    '....kfffefffnk..',
    '....kffffffffk..',
    '...kffhhhhhhk...',
    '..kfaffffaffk...',
    '.kfffffffffffk..',
    'kfkfffafffaffk..',
    'kfkkffffffkkk...',
    '.kk.kkkkkkk.....',
  ],
};

/** 바다이구아나 */
export const IGUANA: HandSpec = {
  look: makeLook({ fur: '#6c9a4e', outline: '#24391f', eye: '#101018', nose: '#24391f', accent: '#e8c34a' }),
  feet: 2,
  baby: [
    '....a.a.a...',
    '...kakakak..',
    '..kffffffk..',
    '.kfffefffnk.',
    '.kffffffffk.',
    'kfkfffhhfk..',
    '.kkkfffffk..',
    '...kfk.kfk..',
  ],
  babyFeet: 1,
  art: [
    '................',
    '........a.a.a...',
    '.......kakakak..',
    '......kffffffk..',
    '.....kfffefffnk.',
    '.....kffffffffk.',
    '.kk..kfffhhfkk..',
    'kffkkffffhhfk...',
    '.kffffffffffk...',
    '..kkkfffffffk...',
    '....kfk..kfk....',
    '....kk...kk.....',
  ],
};

/** 갈매기 */
export const GULL: HandSpec = {
  wing: 'a',
  look: makeLook({ fur: '#f6f8fb', outline: '#4a5668', eye: '#101018', accent: '#8d9aae', beak: '#ffb02e' }),
  feet: 2,
  baby: [
    '....kkkk....',
    '...kfffffk..',
    '...kfefffpp.',
    '...kfffffpk.',
    '.kk.kfffffk.',
    'kaakfffffk..',
    '.kaaffffk...',
    '..kkkkkk....',
    '...p..p.....',
  ],
  babyFeet: 1,
  art: [
    '................',
    '.......kkkkk....',
    '......kfffffk...',
    '.....kffefffppp.',
    '.....kfffffffpk.',
    '.....kfffffffk..',
    '.kk.kkfffffffk..',
    'kaakffffffffk...',
    'kaaafffffffffk..',
    '.kaaaffffffffk..',
    '..kkkkkkkkkk....',
    '....p...p.......',
    '...pp..pp.......',
  ],
};

/** 앨버트로스 */
export const ALBATROSS: HandSpec = {
  wing: 'a',
  look: makeLook({ fur: '#f6f8fb', outline: '#4a4a58', eye: '#101018', accent: '#3a3f52', beak: '#f2b6a0' }),
  feet: 2,
  baby: [
    '....kkkk....',
    '...kffffk...',
    '..kffefpppk.',
    '..kfffffppk.',
    '.kfffffffk..',
    'kaakffffffk.',
    'kaaaffffffk.',
    '.kkkkkkkkk..',
    '...p..p.....',
  ],
  babyFeet: 1,
  art: [
    '................',
    '.......kkkkk....',
    '......kfffffk...',
    '.....kffefffppp.',
    '.....kfffffpppk.',
    '.....kfffffkkk..',
    'aakkkkffffffk...',
    'aaaakfffffffk...',
    'aaaaakffffffk...',
    '.aaaakfffffk....',
    '..kkkkkkkkk.....',
    '....p...p.......',
    '...pp..pp.......',
  ],
};

/** 펠리컨 */
export const PELICAN: HandSpec = {
  wing: 'a',
  look: makeLook({ fur: '#fafafa', outline: '#5a4a3a', eye: '#101018', accent: '#d9d2c4', beak: '#ffb02e' }),
  feet: 2,
  baby: [
    '....kkkk....',
    '...kffffk...',
    '..kffefppppk',
    '..kffffppppk',
    '..kfffffpkk.',
    '.kkfffffk...',
    'kaakfffk....',
    '.kkkkkkk....',
    '..p..p......',
  ],
  babyFeet: 1,
  art: [
    '................',
    '.......kkkkk....',
    '......kfffffk...',
    '.....kffefkkkkk.',
    '.....kfffpppppPk',
    '.....kffkpppppPk',
    '......kffkpppPk.',
    '.kk..kfffkkkkk..',
    'kaakkfffffffk...',
    'kaaffffffffffk..',
    '.kaaffffffffk...',
    '..kkkkkkkkkk....',
    '....p...p.......',
    '...pp..pp.......',
  ],
};

/* ---- 2탄: 물속에서 헤엄치는 동물 ---- */

/** 꼬마물고기 */
export const SMALLFISH: HandSpec = {
  look: makeLook({ fur: '#5fb8f0', outline: '#2a5a8a', eye: '#101018', belly: '#c6ecff' }),
  feet: 0,
  swim: true,
  baby: [
    '....kkkk....',
    'kk.kfffffk..',
    'kfkkfhfffk..',
    'kfkkffffefk.',
    'kfkkfbbbbk..',
    '....kkkk....',
  ],
  art: [
    '................',
    '......kkkkk.....',
    '..kk.kfffffk....',
    '.kffkffhhfffk...',
    'kfffkffffffefk..',
    '.kffkffbbbbbfk..',
    '..kkkfffbbbfk...',
    '......kkkkkk....',
  ],
};

/** 불가사리 */
export const STARFISH: HandSpec = {
  look: makeLook({ fur: '#ffa84a', outline: '#8a3a1a', eye: '#101018', accent: '#ffe08a' }),
  feet: 0,
  swim: true,
  baby: [
    '....kkkk....',
    '....kffk....',
    'kkkkkffkkkk.',
    'kfffeffefffk',
    '.kkkffffkkk.',
    '...kffffk...',
    '..kffkkffk..',
    '..kkk..kkk..',
  ],
  art: [
    '................',
    '......kkkk......',
    '.....kffffk.....',
    '.....kffffk.....',
    'kkkkkkffffkkkkkk',
    'kfffffeffefffffk',
    'kffaffffffffaffk',
    'kkkkkkffffkkkkkk',
    '....kffkkffk....',
    '...kffk..kffk...',
    '...kkkk..kkkk...',
  ],
};

/** 해마 */
export const SEAHORSE: HandSpec = {
  look: makeLook({ fur: '#ffb84a', outline: '#8a4a10', eye: '#101018', belly: '#ffe0a0', beak: '#ffb84a' }),
  feet: 0,
  swim: true,
  baby: [
    '....kkk.....',
    '...kfffk....',
    '..kffeffkk..',
    '..kfffffffpk',
    '...kfffkkk..',
    '...kffbk....',
    '..kfffbk....',
    '..kffkk.....',
    '...kffk.....',
    '....kkk.....',
  ],
  art: [
    '................',
    '......kkk.......',
    '.....kfffk......',
    '....kffefffkk...',
    '....kfffffffpk..',
    '.....kffffkk....',
    '.....kffbbk.....',
    '....kffbbbk.....',
    '....kffbbbk.....',
    '.....kfffk......',
    '....kffkk.......',
    '...kffk.........',
    '...kfkkkk.......',
    '...kkfffk.......',
    '.....kkk........',
  ],
};

/** 오징어 */
export const SQUID: HandSpec = {
  look: makeLook({ fur: '#ff8fb0', outline: '#8a3a5a', eye: '#101018', accent: '#ffc0d4' }),
  feet: 0,
  swim: true,
  baby: [
    '....kkkk....',
    '...kffffk...',
    '..kffffffk..',
    '.kaakffkaak.',
    '..kfefffefk.',
    '..kffffffk..',
    '..kfkfkfkfk.',
    '..kfkfk.kfk.',
    '..kkkkk.kkk.',
  ],
  art: [
    '................',
    '......kkkk......',
    '.....kffffk.....',
    '....kffffffk....',
    '....kffffffk....',
    '..kaakffffkaak..',
    '...kkffefeffkk..',
    '....kffffffk....',
    '....kffffffk....',
    '...kfkfkkfkfk...',
    '...kfkfk.kfkfk..',
    '...kkkkk.kkkkk..',
  ],
};

/** 복어 */
export const PUFFER: HandSpec = {
  look: makeLook({ fur: '#ffd84a', outline: '#7a5a10', eye: '#101018', belly: '#fff4c0', accent: '#ffffff' }),
  feet: 0,
  swim: true,
  baby: [
    '...a..a..a..',
    '..kkkkkkkk..',
    '.kffhhffffk.',
    'kkfffffffefk',
    'kfbbbbbbbbfk',
    '.kkbbbbbbkk.',
    '...kkkkkk...',
    '..a.kkkk.a..',
  ],
  art: [
    '................',
    '....a..a..a.....',
    '...kkkkkkkkkk...',
    '..kffffffffffk..',
    '.kffffhhffffffk.',
    'kkffffffffffefk.',
    'kfkfbbbbbbbbbfk.',
    'kk.kbbbbbbbbbk..',
    '...kkbbbbbbkk...',
    '....a.kkkk.a....',
  ],
};

/** 흰동가리 */
export const CLOWNFISH: HandSpec = {
  look: makeLook({ fur: '#ff8a2a', outline: '#7a3010', eye: '#101018', belly: '#ffb06a', accent: '#ffffff' }),
  feet: 0,
  swim: true,
  baby: [
    '....kkkk....',
    '.kk.kfafk...',
    'kffkkfaffk..',
    'kfkkkfaffefk',
    '.kk.kfbabbk.',
    '....kkkkk...',
  ],
  art: [
    '................',
    '......kkkkk.....',
    '..kk.kfafffk....',
    '.kffkffaffffk...',
    'kfffkfffaffefk..',
    '.kffkffbabbbbk..',
    '..kkkfffafffk...',
    '......kkkkkk....',
  ],
};

/** 새우 */
export const SHRIMP: HandSpec = {
  look: makeLook({ fur: '#ff8a70', outline: '#8a3a30', eye: '#101018', belly: '#ffd0c0', accent: '#ffb09a' }),
  feet: 0,
  swim: true,
  baby: [
    '......kk....',
    '.....k..k...',
    '....kkkkk...',
    '...kfefffk..',
    '..kffffbbk..',
    '.kfffffbk...',
    '.kfffbbk....',
    '.kakkkk.....',
    '.kaak.......',
  ],
  art: [
    '................',
    '.........k.k....',
    '........k..k....',
    '.......kkkkk....',
    '......kffefffk..',
    '.....kfffffbbk..',
    '....kfffffbbk...',
    '...kffffffbk....',
    '..kfffffbbk.....',
    '..kffkkkbk......',
    '.kaakk.kk.......',
    '.kaak...........',
  ],
};

/** 성게 */
export const URCHIN: HandSpec = {
  look: makeLook({ fur: '#8a5ac8', outline: '#3a1a5a', eye: '#101018', accent: '#5a3a9a' }),
  feet: 0,
  swim: true,
  baby: [
    '..k..k..k...',
    '...kkkkkk...',
    '..kffffffk..',
    '.kkfefffffkk',
    '..kkffffkk..',
    '...kkkkkk...',
    '.k..k..k..k.',
  ],
  art: [
    '................',
    '..k...k..k...k..',
    '...k..k..k..k...',
    '....kkkkkkkk....',
    '.kk.kffffffk.kk.',
    '..kkkffefffkkk..',
    '.kkkkffffffkkkk.',
    '..k.kkffffkk.k..',
    '...k.kkkkkk.k...',
    '..k...k..k...k..',
  ],
};

/** 가오리 */
export const STINGRAY: HandSpec = {
  look: makeLook({ fur: '#7ab0d8', outline: '#2a4a6a', eye: '#101018', belly: '#d8ecf8' }),
  feet: 0,
  swim: true,
  baby: [
    '.....kk.....',
    '...kkffkk...',
    '.kkffeffkkk.',
    'kffffbbffffk',
    '.kkffffffkk.',
    '...kkkffk...',
    '......kk....',
    '......k.....',
  ],
  art: [
    '................',
    '.......kk.......',
    '.....kkffkk.....',
    '...kkffffffkk...',
    '.kkffeffffeffkk.',
    'kffffffbbffffffk',
    'kkffffffffffffkk',
    '..kkfffffffffkk.',
    '....kkfffffkk...',
    '......kkfkk.....',
    '.......kfk......',
    '.......kfk......',
    '........kk......',
  ],
};

/** 우무문어 */
export const DUMBO: HandSpec = {
  look: makeLook({ fur: '#ff9fc0', outline: '#7a3a6a', eye: '#101018', accent: '#ffd2e2' }),
  feet: 0,
  swim: true,
  baby: [
    '...kkkkkk...',
    '..kffffffk..',
    '.kkfefffefkk',
    'kaakffffkaak',
    '.kkkffffkkk.',
    '..kfkfkfkk..',
    '..kkkkkkk...',
  ],
  art: [
    '................',
    '.....kkkkkk.....',
    '...kkffffffkk...',
    '.kkkffffffffkkk.',
    'kaaakffffffkaaak',
    'kaaakfeffefkaaak',
    '.kkkffffffffkkk.',
    '..kkffffffffkk..',
    '..kffffffffffk..',
    '..kfkffkkffkfk..',
    '..kkkkkkkkkkkk..',
  ],
};

/** 해파리 */
export const JELLY: HandSpec = {
  look: makeLook({ fur: '#d8b8ff', outline: '#6a4a9a', eye: '#101018', belly: '#f0e0ff' }),
  feet: 0,
  swim: true,
  baby: [
    '....kkkk....',
    '...kffffk...',
    '..kffffffk..',
    '..kfefffefk.',
    '..kkkkkkkk..',
    '...kbkbkbk..',
    '...kbkbkbk..',
    '....k.k.k...',
  ],
  art: [
    '................',
    '.....kkkkkk.....',
    '...kkffffffkk...',
    '..kffffffffffk..',
    '.kffffefffeffk..',
    '.kfffffffffffk..',
    '.kkkkkkkkkkkk...',
    '..kb.kbk.kb.k...',
    '..kb.kbk.kb.k...',
    '...k.k.k..k.....',
  ],
};

/** 가재 */
export const CRAYFISH: HandSpec = {
  look: makeLook({ fur: '#d84a3a', outline: '#5a1a1a', eye: '#101018' }),
  feet: 0,
  swim: true,
  baby: [
    'kk........kk',
    'kfkk.kk.kkfk',
    'kffkkkkkkffk',
    '.kkkfefefkk.',
    '...kffffk...',
    '...kffffk...',
    '..kkffffkk..',
    '..kkkkkkkk..',
  ],
  art: [
    '................',
    'kk.kk......kk.kk',
    'kffkk.k..k.kkffk',
    'kfffkkfekekkfffk',
    '.kffkkffffkkffk.',
    '..kkkkffffkkkk..',
    '...k.kffffk.k...',
    '...k.kffffk.k...',
    '.....kffffk.....',
    '....kffffffk....',
    '....kkkkkkkk....',
  ],
};

/** 쏠배감펭 */
export const LIONFISH: HandSpec = {
  look: makeLook({ fur: '#ffa860', outline: '#6a2a10', eye: '#101018', belly: '#ffe0c0', accent: '#d85a2a' }),
  feet: 0,
  swim: true,
  baby: [
    '..a..a..a...',
    '.kakakakak..',
    '..kbfbfbfk..',
    '.kffkfffffk.',
    'kfbfkfffefk.',
    '.kfkkfbbbfk.',
    '..kakkkkkk..',
    '...a..a.....',
  ],
  art: [
    '..a..a..a..a....',
    '.kakakakakak....',
    '..kbfbfbfbfk....',
    '.kffkffffffffk..',
    'kfbfkffffffefk..',
    '.kfkkffbbbbbfk..',
    '..kakfffbbbfk...',
    '.kakakkkkkkk....',
    '..a..a..........',
  ],
};

/** 아귀 */
export const ANGLER: HandSpec = {
  look: makeLook({ fur: '#4a4a8a', outline: '#1a1a3a', eye: '#ffe84a', belly: '#8a8ac0', accent: '#ffe84a', beak: '#ffffff' }),
  feet: 0,
  swim: true,
  baby: [
    '......aa....',
    '......kk....',
    '.....k......',
    '...kkkkkk...',
    '..kffffffk..',
    '.kfffeeffk..',
    '.kffffffffk.',
    'kfkpkpkpkk..',
    '.kffbbbbk...',
    '..kkffffk...',
    '....kkkk....',
  ],
  art: [
    '.........aa.....',
    '.........kk.....',
    '........k.......',
    '.....kkkkkkk....',
    '...kkffffffffk..',
    '..kffffffeeffk..',
    '.kffffffffffffk.',
    'kffkfffffffffk..',
    'kfkkkpkpkpkpkk..',
    '.kffbbbbbbbbk...',
    '..kkfffffffk....',
    '....kkkkkkk.....',
  ],
};

/* ---- 3탄: 특별 등급 바다 동물 ---- */

/** 돌고래 */
export const DOLPHIN: HandSpec = {
  look: makeLook({ fur: '#7ccdf0', outline: '#1f5f86', eye: '#101018', belly: '#f2fbff', accent: '#4aa6d6' }),
  feet: 0,
  swim: true,
  baby: [
    '......kkk...',
    '....kkfffk..',
    '...kfeffffkk',
    '...kfffffkk.',
    '...kffbbbk..',
    '....kfbbk...',
    '....kffk....',
    '...kffk.....',
    '..kaakaak...',
  ],
  art: [
    '................',
    '........kkkk....',
    '......kkffffk...',
    '.....kffffffffkk',
    '....kffeffffkkk.',
    '...kfffffbbbbk..',
    '..kffffffbbbk...',
    '.kaakfffffbbk...',
    '..kkfffffbbkkaak',
    '...kfffffbk.kaak',
    '...kffffk....kk.',
    '..kfffkk........',
    '.kffkk..........',
    'kaakkaak........',
    '.kaaakak........',
  ],
};

/** 상어 */
export const SHARK: HandSpec = {
  look: makeLook({ fur: '#7d8da0', outline: '#2f3a48', eye: '#101018', belly: '#eef2f6', accent: '#566679' }),
  feet: 0,
  swim: true,
  baby: [
    '......k.....',
    '.....kak....',
    'kk..kaffkk..',
    'kakkfffffffk',
    'kaffffffffek',
    '.kffffffffkk',
    '.kkbbbbbbk..',
    '...kkkkkk...',
  ],
  art: [
    '................',
    '.......k........',
    '......kak.......',
    '.....kaaak......',
    'k....kaaffk.....',
    'kk..kkfffffkk...',
    'kakkkffffffffkk.',
    '.kffffffffffefkk',
    '.kffffffffffffk.',
    'kakkbkbkbkbkkkk.',
    'kk..kkbbbbbbk...',
    '.k....kkkkkk....',
  ],
};

/** 만타가오리 */
export const MANTA: HandSpec = {
  look: makeLook({ fur: '#5f7894', outline: '#26323f', eye: '#101018', belly: '#eef2f6', accent: '#2e3d50' }),
  feet: 0,
  swim: true,
  baby: [
    '.....kk.....',
    '....kffk....',
    '..kkfffkk...',
    '.kfefffefk..',
    'kfbfffffbfk.',
    '.kffffffffk.',
    '..kkffffkk..',
    '....kffk....',
    '.....kk.....',
  ],
  art: [
    '................',
    '....kk....kk....',
    '....kfk..kfk....',
    '...kfffkkfffk...',
    '..kffefffffefk..',
    '.kffffffffffffk.',
    'kfffbfffffbfffk.',
    'kffffffffffffffk',
    '.kkffbffffbffkk.',
    '...kkffffffkk...',
    '....kkffffkk....',
    '.....kkffkk.....',
    '......kffk......',
    '.......kk.......',
    '.......k........',
    '.......k........',
  ],
};

/** 일각고래 */
export const NARWHAL: HandSpec = {
  look: makeLook({ fur: '#8b9bb0', outline: '#3a4658', eye: '#101018', belly: '#e8edf3', accent: '#ead8a0' }),
  feet: 0,
  swim: true,
  baby: [
    '....kk......',
    '...kffk.....',
    'kk.kfffkk...',
    'kffkfffffkkk',
    '.kfffhfekaak',
    '.kkffffffkkk',
    '...kkbbbbk..',
    '.....kkkk...',
  ],
  art: [
    '................',
    '................',
    '....kk..........',
    '...kffk.........',
    'kk.kfffkk.......',
    'kfkkfffffkk.....',
    'kfffhfffffkkkkkk',
    '.kfhffffeffkaaak',
    '.kkffffffffkkkkk',
    '...kkfbbbbbbk...',
    '.....kkbbbbk....',
    '.......kkkk.....',
  ],
};

/** 푸른고리문어 */
export const BLUERING: HandSpec = {
  look: makeLook({ fur: '#ecc24a', outline: '#6b4a12', eye: '#101018', belly: '#d9a82e', accent: '#3b8fe8' }),
  feet: 0,
  swim: true,
  baby: [
    '....kkkk....',
    '...kffffk...',
    '..kfafffak..',
    '..kfeffefk..',
    '...kffffk...',
    '..kkkkkkkk..',
    '.kfk.kk.kfk.',
    '.kk......kk.',
  ],
  art: [
    '................',
    '......kkkkk.....',
    '....kkffhffkk...',
    '...kffafffaffk..',
    '..kffffffffffk..',
    '..kfffeffefffk..',
    '..kfaffffffaffk.',
    '...kkfffffffkk..',
    '..kfkkkkkkkkfk..',
    '.kfk.kfk.kfk.kfk',
    '.kk..kk...kk..kk',
  ],
};

/** 우파루파 */
export const AXOLOTL: HandSpec = {
  look: makeLook({ fur: '#f6b9c4', outline: '#7a3a4a', eye: '#101018', belly: '#fde8ec', accent: '#e8607a' }),
  feet: 2,
  baby: [
    '..a.a.......',
    '.kakak.kkk..',
    'kfaakkffffk.',
    'kkffffffefk.',
    '.kffbbbbffk.',
    '..kkfkkkfkk.',
    '...kfk.kfk..',
    '...kk...kk..',
  ],
  babyFeet: 1,
  art: [
    '................',
    '................',
    '.....a..a.......',
    '....kakak.kkk...',
    '.kk.kaakkkffffk.',
    'kffkkffffffffefk',
    '.kfffffffffffffk',
    '.kffbbbbbbbbffk.',
    '..kkfkkkkkkkfkk.',
    '...kfk.....kfk..',
    '...kk.......kk..',
  ],
};

/* ---- 4탄: 전설 등급(전설 단계 모습 포함) ---- */

/** 흰수염고래(전설) */
export const WHALE: HandSpec = {
  look: makeLook({ fur: '#4d7fb0', outline: '#1d3552', eye: '#101018', belly: '#c9dff0', accent: '#3a638c' }),
  feet: 0,
  swim: true,
  baby: [
    '..h..h......',
    '...hh.......',
    'kk.kk.......',
    'kfkkfkkkkk..',
    '.kkffffffkk.',
    '..kfffffefk.',
    '..kkkkkkkkk.',
    '...kbabbk...',
    '....kkkk....',
  ],
  art: [
    '................',
    '........h..h....',
    '.........hh.....',
    'kk.kk...........',
    'kfkkfk.kkkkk....',
    '.kfffkkffffffkk.',
    '..kkffffffffffkk',
    '...kfffffffefffk',
    '...kkkkkkkkkkkk.',
    '....kbabababbk..',
    '.....kkbbbbkk...',
    '.......kkkk.....',
  ],
  legend: {
    look: makeLook({ fur: '#3a5c9e', outline: '#1d3552', eye: '#101018', belly: '#ffe9a8', accent: '#ffd34a' }),
    art: [
      '..........a.....',
      '........a.aaa.a.',
      '.........aaa....',
      'kk.kk...........',
      'kakkak.kkkkk....',
      '.kfffkkffafffkk.',
      '..kkfaffffffafkk',
      '...kfffffffefffk',
      '...kkkkkkkkkkkk.',
      '....kbabababbk..',
      '.....kkbbbbkk...',
      '.......kkkk.....',
    ],
  },
};

/** 크라켄(전설) */
export const KRAKEN: HandSpec = {
  look: makeLook({ fur: '#8a3fa8', outline: '#3a1550', eye: '#ffe84a', belly: '#f0b0e0', accent: '#5a2278' }),
  feet: 0,
  swim: true,
  baby: [
    '...kkkkkk...',
    '..kffffffk..',
    '.kfeffffefk.',
    '.kffffffffk.',
    'kfkkffffkkfk',
    'kfbkfkkfkbfk',
    '.kk.kfkfk.kk',
    '.k..k..k..k.',
  ],
  art: [
    '................',
    '.....kkkkkk.....',
    '...kkffffffkk...',
    '..kffffffffffk..',
    '..kfeffffffefk..',
    '..kffffffffffk..',
    '.kfkkffffffkkfk.',
    'kfbkfkkkkkkfkbfk',
    'kfkkfbkfbkfbkkfk',
    '.kk.kfk.kfk.kk..',
    '..kk.kbk.kbk.kk.',
    '.kbk..kk..kk.kbk',
    '..kk........kk..',
  ],
  legend: {
    look: makeLook({ fur: '#6a2f98', outline: '#3a1550', eye: '#ff5a4a', belly: '#ffd34a', accent: '#5a2278' }),
    art: [
      '.....a.aa.a.....',
      '.....kkkkkk.....',
      '...kkffffffkk...',
      '..kffffffffffk..',
      '..kfeffffffefk..',
      '..kffffffffffk..',
      '.kfkkffffffkkfk.',
      'kfbkfkkkkkkfkbfk',
      'kfkkfbkfbkfbkkfk',
      '.kk.kfk.kfk.kk..',
      '..kk.kbk.kbk.kk.',
      '.abk..kk..kk.kak',
      '..kk........kk..',
    ],
  },
};

/** 해룡(전설) */
export const SEADRAGON: HandSpec = {
  look: makeLook({ fur: '#2aa5a0', outline: '#0f4a4a', eye: '#101018', belly: '#b8ece4', accent: '#ffd34a' }),
  feet: 0,
  swim: true,
  baby: [
    '..a......a.a',
    '.kak....kakk',
    '.kfk...kffek',
    'kffk..kfffk.',
    'kfffkkkffk..',
    '.kfffffffk..',
    '..kkkkkkk...',
  ],
  art: [
    '...........a.a..',
    '..a.......kakak.',
    '.kak.....kkffffk',
    'kafk.....kffeffk',
    'kffk....kffffkk.',
    'kfffk..kfbbfkk..',
    '.kfffkkfffbfk...',
    '..kfbffffffk....',
    '...kkfffffk.....',
    '.....kkkkk......',
  ],
  legend: {
    look: makeLook({ fur: '#1fb8b0', outline: '#0f4a4a', eye: '#101018', belly: '#b8ece4', accent: '#ffd34a' }),
    art: [
      '...........a.a..',
      '..a.......kakak.',
      '.kak.....kkffffk',
      'kafk.....kffeffk',
      'kffk.aa.kffffkk.',
      'kfffkaakfbbfkk..',
      '.kfffkkfffbfk...',
      '..kfbffffffk....',
      '...kkfffffk.....',
      '.....kkkkk......',
    ],
  },
};

/** 범고래(전설) */
export const ORCA: HandSpec = {
  look: makeLook({ fur: '#2a2f3a', outline: '#14181f', eye: '#101018', belly: '#f4f6fa', accent: '#14181f' }),
  feet: 0,
  swim: true,
  baby: [
    '.....kk.....',
    '....kffk....',
    '....kffk....',
    '.kk.kfffk...',
    'kffkfffffkk.',
    '.kffffbbbfk.',
    '..kkfffbebk.',
    '...kkbbbbk..',
    '.....kkkk...',
  ],
  art: [
    '................',
    '.........kk.....',
    '........kffk....',
    '........kffk....',
    '.kk.kk..kfffk...',
    'kffkffkkkffffkk.',
    '.kfffffffffbbbfk',
    '..kkfffffffbebkk',
    '...kffffffbbbbk.',
    '...kkbbbbbbbbk..',
    '.....kkbbbbbk...',
    '.......kkkkk....',
  ],
  legend: {
    look: makeLook({ fur: '#2a2f3a', outline: '#14181f', eye: '#101018', belly: '#f4f6fa', accent: '#ffd34a' }),
    art: [
      '.........a.a....',
      '.........kk.....',
      '........kafk....',
      '........kafk....',
      '.kk.kk..kfffk...',
      'kaakaakkkffffkk.',
      '.kfffffffffaaafk',
      '..kkfffffffaeakk',
      '...kffffffbbbbk.',
      '...kkbbbbbbbbk..',
      '.....kkbbbbbk...',
      '.......kkkkk....',
    ],
  },
};

/* ---- 5탄: 히든 등급(전설 단계 모습 포함) ---- */

/** 리바이어던(히든) */
export const LEVIATHAN: HandSpec = {
  look: makeLook({ fur: '#3f4aa0', outline: '#1c1f4a', eye: '#ffe84a', belly: '#c8cbe8', accent: '#e85a5a', beak: '#ffffff' }),
  feet: 0,
  swim: true,
  baby: [
    '.......aaa..',
    '......kkkkk.',
    '.....kfffffk',
    '.....kfeffpk',
    '.....kfkkkk.',
    'kkk.kffk....',
    'kffkkffkkkk.',
    'kfffffffffk.',
    '.kkkkkkkkk..',
  ],
  art: [
    '................',
    '...........aaa..',
    '..........kkkkk.',
    '.........kfffffk',
    '........kfffeffk',
    '........kffkkkkk',
    '.......kfffk....',
    '..kkk..kffk.kkk.',
    '.kfffk.kffkkfffk',
    'kfffffkkffkfffff',
    'kfffffffffffffff',
    '.kkkkkkkkkkkkkk.',
  ],
  legend: {
    look: makeLook({ fur: '#2f3a8a', outline: '#1c1f4a', eye: '#ff4a4a', belly: '#c8cbe8', accent: '#ffd34a', beak: '#ffffff' }),
    art: [
      '.........a.a.a..',
      '...........aaa..',
      '..........kkkkk.',
      '.........kfffffk',
      '........kfffeffk',
      '........kffkkkkk',
      '.......kfffk....',
      '..kkk..kffk.kkk.',
      '.kfafk.kffkafffk',
      'kfafffkkffkffaff',
      'kfffffffffffffff',
      '.kkkkkkkkkkkkkk.',
    ],
  },
};

/** 히포캄푸스(히든) */
export const HIPPOCAMPUS: HandSpec = {
  look: makeLook({ fur: '#d4ecf8', outline: '#1b5d78', eye: '#101018', belly: '#9ad0e8', accent: '#3ac8c0' }),
  feet: 0,
  swim: true,
  baby: [
    '....a.a.....',
    '...kakak....',
    '..kaffffkk..',
    '.kaffeffffk.',
    'kaffffffkk..',
    'kaffffbbfk..',
    '.kkfffbbfkk.',
    '...kkkkkkk..',
  ],
  art: [
    '................',
    '.........a.a....',
    '........kakak...',
    '.......kaffffkk.',
    '......kafffefffk',
    '.....kaffffffkk.',
    '....kaffffffk...',
    '.kk.kfffffffk...',
    'kafkkffffffk....',
    'kaffffffbbfk.k..',
    '.kkfffffbbfkfk..',
    '...kkffffffkfk..',
    '.....kkkkkkkkk..',
  ],
  legend: {
    look: makeLook({ fur: '#e8f6ff', outline: '#1b5d78', eye: '#101018', belly: '#9ad0e8', accent: '#ffd34a' }),
    art: [
      '..........a.....',
      '.........a.a....',
      '........kakak...',
      '.......kaffffkk.',
      '......kafffefffk',
      '.....kaffffffkk.',
      '....kaffffffk...',
      '.kk.kfffffffk...',
      'kafkkffffffk....',
      'kaffffffbbak.k..',
      '.kkfffffbbfafk..',
      '...kkffffffkfk..',
      '.....kkkkkkkkk..',
    ],
  },
};

/** 아스피도켈론(히든) */
export const ASPIDOCHELON: HandSpec = {
  look: makeLook({ fur: '#6a6048', outline: '#2b2a1c', eye: '#101018', belly: '#f0dfa0', accent: '#3aa84a', beak: '#c8d680' }),
  feet: 0,
  swim: true,
  baby: [
    '...a.aa.....',
    '...aaaaa....',
    '....kak.....',
    '...kbbk.....',
    '.kkfbbfkk...',
    'kfhfffhffkkk',
    'kfffffffkpek',
    '.kkkkkkkkkpk',
    '..kpk....kpk',
  ],
  art: [
    '....a.aa........',
    '...aaaaaa.......',
    '....akaa........',
    '.....k..........',
    '....kbbk........',
    '..kkfbbfkk.kkkk.',
    '.kffhffffhkkpppk',
    'kffffhfffffkpepk',
    'kfffffhfffffkppk',
    '.kkkkkkkkkkkkkk.',
    '..kpk......kppk.',
    '..kkk......kkkk.',
  ],
  legend: {
    look: makeLook({ fur: '#7a6c40', outline: '#2b2a1c', eye: '#101018', belly: '#f0dfa0', accent: '#ffd34a', beak: '#c8d680' }),
    art: [
      '....a.aa.a......',
      '...aaaaaa.......',
      '....akaa........',
      '.....k..........',
      '....kbbk........',
      '..kkfbbfkk.kkkk.',
      '.kffaffffhkkpppk',
      'kffffafffafkpepk',
      'kfffffafffffkppk',
      '.kkkkkkkkkkkkkk.',
      '..kpk......kppk.',
      '..kkk......kkkk.',
    ],
  },
};

/** 메갈로돈(히든) */
export const MEGALODON: HandSpec = {
  look: makeLook({ fur: '#5a7488', outline: '#1c2b38', eye: '#101018', belly: '#e8eef2', accent: '#34495a', beak: '#ffffff' }),
  feet: 0,
  swim: true,
  baby: [
    '......k.....',
    '.....kak....',
    'kk..kaffkk..',
    'kakkfffffffk',
    'kafffffffefk',
    '.kfffffffpkp',
    '..kkfffkpkpk',
    '...kkbbbbbk.',
    '.....kkkkk..',
  ],
  art: [
    '................',
    '.......k........',
    '......kak.......',
    '.....kaaak......',
    'kk...kaaffkk....',
    'kakkkkfffffkkkkk',
    'kaakffffffffffek',
    '.kffffffffffpkpk',
    '..kfffffffffkkkk',
    '..kkfffffkpkpkpk',
    '...kkbbbbbbbbbk.',
    '.....kkkbbbbk...',
    '.......kkkkk....',
  ],
  legend: {
    look: makeLook({ fur: '#5a7488', outline: '#1c2b38', eye: '#ff4a4a', belly: '#e8eef2', accent: '#ffd34a', beak: '#ffffff' }),
    art: [
      '................',
      '.......k........',
      '......kak.......',
      '.....kaaak......',
      'kk...kaaffkk....',
      'kakkkkfffffkkkkk',
      'kaaaffffffffffek',
      '.kaffffaffffpkpk',
      '..kfffafffffkkkk',
      '..kkfffffkpkpkpk',
      '...kkbbbbbbbbbk.',
      '.....kkkbbbbk...',
      '.......kkkkk....',
    ],
  },
};

/** 암모나이트(히든) */
export const AMMONITE: HandSpec = {
  look: makeLook({ fur: '#e89a4a', outline: '#6a3a14', eye: '#101018', belly: '#d6d0ba', accent: '#b6641e' }),
  feet: 0,
  swim: true,
  baby: [
    '....kkkk....',
    '..kkfffkk...',
    '.kfaaaafk...',
    '.kfafkafk...',
    '.kfaaaafkk..',
    '..kkffkkkek.',
    '....kkkkbbk.',
    '.......kbkbk',
  ],
  art: [
    '................',
    '.....kkkkk......',
    '...kkfffffkk....',
    '..kfffaaaffkk...',
    '.kffaffffaffk...',
    '.kfaffkkffafk...',
    '.kfaffkaffafkkk.',
    '.kffaffffaffkek.',
    '..kffaaaaaffkkk.',
    '...kkfffffkkbbk.',
    '.....kkkkkkkbbk.',
    '.........kkbkbk.',
  ],
  legend: {
    look: makeLook({ fur: '#f6b45a', outline: '#6a3a14', eye: '#101018', belly: '#d6d0ba', accent: '#ffd34a' }),
    art: [
      '......a..a......',
      '..a..kkkkk......',
      '...kkfffffkka...',
      '..kfffaaaffkk...',
      '.kffaffffaffk...',
      '.kfaffkkffafk...',
      '.kfaffkaffafkkk.',
      '.kffaffffaffkek.',
      '..kffaaaaaffkkk.',
      '...kkfffffkkbbk.',
      '.....kkkkkkkbbk.',
      '.........kkbkbk.',
    ],
  },
};
