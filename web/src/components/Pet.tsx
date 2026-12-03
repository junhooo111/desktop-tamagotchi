import { useEffect, useRef } from 'react';
import { companionStage } from '@shared/companion';
import { PROP_COLORS, PROP_MOTION, isProp, propFrames, type Prop } from '@shared/art/props';
import { isAccessory, isEffect, isNeck, isVariant, spriteSet, type SpeciesId } from '@shared/species';

/** 입은 꾸미기(앱의 PetLook 과 같은 칸). 모르는 값은 "없음"으로 본다. */
export interface PetStyleInput {
  variant?: string | undefined;
  accessory?: string | undefined;
  neck?: string | undefined;
  effect?: string | undefined;
  prop?: string | undefined;
}

interface Props {
  speciesId: string;
  /** 경험치로 모습(새끼·성체·전설)을 정한다. 알 단계는 새끼로 본다. */
  xp?: number;
  /** true 면 어두운 실루엣(아직 못 가진 동물) */
  silhouette?: boolean;
  size?: number;
  style?: PetStyleInput | undefined;
  animate?: boolean;
  /** false 면 소품을 그리지 않는다(작은 칸) */
  withProp?: boolean;
  label?: string;
}

const STEP_MS = 450;

/**
 * 도트 펫 한 마리를 캔버스에 그린다(앱과 같은 그림 코드).
 * 두 단계(효과·전설 꾸미기·소품)를 번갈아 움직이고 숨 쉬듯 두 장을 번갈아 보여 준다. 소품은 펫 옆에 원래 크기로 그린다.
 */
export function Pet({ speciesId, xp = 400, silhouette = false, size = 96, style, animate = true, withProp = true, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const prop: Prop = withProp && !silhouette && isProp(style?.prop) ? style.prop : 'none';
  const propCells = prop === 'none' ? 0 : (propFrames(prop)[0]?.[0]?.length ?? 0);
  const cell = size / 32;
  const propW = propCells > 0 ? Math.ceil(propCells * cell) + 4 : 0;
  const width = size + propW;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const id = speciesId as SpeciesId;
    const outfit = {
      variant: isVariant(style?.variant) ? style.variant : 'default',
      accessory: isAccessory(style?.accessory) ? style.accessory : 'none',
      neck: isNeck(style?.neck) ? style.neck : 'none',
      effect: isEffect(style?.effect) ? style.effect : 'none',
    } as const;
    const stage = companionStage(id, xp);
    const sets = [0, 1].map((p) => {
      try {
        return spriteSet(id, stage, { ...outfit, effectPhase: p as 0 | 1 });
      } catch {
        return null;
      }
    });
    if (!sets[0] || !sets[1]) return;
    const draw = (n: number): void => {
      const phase = n % 2;
      const set = sets[phase]!;
      const frame = Math.floor(n / 2) % 2 === 0 ? set.frames.idleA : (set.frames.idleB ?? set.frames.idleA);
      ctx.clearRect(0, 0, width, size);
      frame.forEach((row, y) => {
        [...row].forEach((ch, x) => {
          const color = ch === '.' ? undefined : set.palette[ch];
          if (!color) return;
          ctx.fillStyle = silhouette ? '#b9b3a6' : color;
          ctx.fillRect(Math.round(x * cell), Math.round(y * cell), Math.ceil(cell), Math.ceil(cell));
        });
      });
      if (prop !== 'none') {
        const rows = propFrames(prop)[phase] ?? propFrames(prop)[0] ?? [];
        const bob = Math.abs(Math.sin(n * Math.PI * 0.5)) * cell * 2;
        const top = PROP_MOTION[prop as Exclude<Prop, 'none'>] === 'float' ? size * 0.2 - bob : size - rows.length * cell - bob;
        rows.forEach((row, y) => {
          [...row].forEach((ch, x) => {
            const color = ch === '.' ? undefined : PROP_COLORS[prop as Exclude<Prop, 'none'>][ch];
            if (!color) return;
            ctx.fillStyle = color;
            ctx.fillRect(Math.round(size + 2 + x * cell), Math.round(top + y * cell), Math.ceil(cell), Math.ceil(cell));
          });
        });
      }
    };
    draw(0);
    if (!animate || silhouette || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let n = 0;
    const t = window.setInterval(() => draw(++n), STEP_MS);
    return () => window.clearInterval(t);
  }, [speciesId, xp, silhouette, size, animate, width, cell, prop, style?.variant, style?.accessory, style?.neck, style?.effect]);

  return <canvas ref={ref} width={width} height={size} className="pet" role="img" aria-label={label ?? speciesId} style={{ width, height: size }} />;
}
