/**
 * 꾸미기 스타일: 색 변형(variant)과 장식(accessory).
 * 색 변형은 몸 색(털·배·귀 안쪽·무늬·부리·머리)만 바꾸고, 윤곽선·눈·코는 그대로 둬서 얼굴이 알아보게 한다.
 */
import { mix, type Tone } from './color.js';
import { ACCESSORIES, ACCESSORY_COLORS, type Accessory } from './accessory.js';
import { EFFECT_COLORS, NECK_COLORS, type Effect, type Neck } from './extras.js';
import type { Look } from './types.js';

export type Variant = 'default' | 'pastel' | 'deep' | 'mono' | 'sepia' | 'sakura' | 'ocean' | 'gold';

export const VARIANTS: readonly Variant[] = ['default', 'pastel', 'deep', 'mono', 'sepia', 'sakura', 'ocean', 'gold'];

export interface PetStyle {
  variant: Variant;
  accessory: Accessory;
  /** 목 장식(없으면 none) */
  neck?: Neck;
  /** 효과(없으면 none) */
  effect?: Effect;
  /** 효과의 두 단계 움직임(0/1). 화면이 시간에 따라 번갈아 쓴다. 없으면 0 */
  effectPhase?: 0 | 1;
}

export const DEFAULT_STYLE: PetStyle = { variant: 'default', accessory: 'none' };

export const isVariant = (v: unknown): v is Variant => typeof v === 'string' && (VARIANTS as readonly string[]).includes(v);
export const isAccessory = (v: unknown): v is Accessory => typeof v === 'string' && (ACCESSORIES as readonly string[]).includes(v);

function gray(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const v = Math.round(0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255));
  const h = v.toString(16).padStart(2, '0');
  return `#${h}${h}${h}`;
}

/** 색 하나를 변형에 맞게 바꾼다. */
export function tintHex(hex: string, variant: Variant): string {
  switch (variant) {
    case 'pastel':
      return mix(hex, '#ffffff', 0.4);
    case 'deep':
      return mix(hex, '#2a1f33', 0.3);
    case 'mono':
      return mix(gray(hex), hex, 0.12); // 거의 회색, 원래 색기만 살짝 남긴다
    case 'sepia':
      return mix(gray(hex), '#b0824f', 0.5); // 오래된 사진처럼 누르스름한 갈색
    case 'sakura':
      return mix(mix(hex, '#ffffff', 0.2), '#ffa6c9', 0.45); // 벚꽃빛 분홍
    case 'ocean':
      return mix(mix(gray(hex), '#ffffff', 0.15), '#2f86e0', 0.62); // 바다빛 파랑(밝기만 남기고 파랗게)
    case 'gold':
      return mix(mix(hex, '#ffffff', 0.15), '#ffcf4a', 0.5); // 황금빛
    default:
      return hex;
  }
}

const tintTone = (t: Tone, v: Variant): Tone => ({ base: tintHex(t.base, v), dark: tintHex(t.dark, v), light: tintHex(t.light, v) });

/** 몸 색만 바꾼 새 Look. 'default' 면 그대로. */
export function tintLook(look: Look, variant: Variant): Look {
  if (variant === 'default') return look;
  return {
    ...look,
    fur: tintTone(look.fur, variant),
    belly: tintTone(look.belly, variant),
    inner: tintTone(look.inner, variant),
    accent: tintTone(look.accent, variant),
    beak: tintTone(look.beak, variant),
    head: tintTone(look.head, variant),
  };
}

/** 팔레트에 더할 목 장식 색(N, M)과 1칸 디테일 색(Q 밝은 면, R 어두운 면) */
export function neckPalette(neck: Neck | undefined): Record<string, string> {
  const c = NECK_COLORS[neck ?? 'none'];
  return { ...c, Q: mix(c.N, '#ffffff', 0.65), R: mix(c.N, '#2a1f33', 0.4) };
}

/** 팔레트에 더할 효과 색(U, V) */
export function effectPalette(effect: Effect | undefined): Record<string, string> {
  return EFFECT_COLORS[effect ?? 'none'];
}

/** 팔레트에 더할 장식 색(X, Y)과 1칸 디테일 색(H 밝은 면, S 어두운 면) */
export function accessoryPalette(acc: Accessory): Record<string, string> {
  const c = ACCESSORY_COLORS[acc];
  return { ...c, H: mix(c.X, '#ffffff', 0.65), S: mix(c.X, '#2a1f33', 0.4) };
}
