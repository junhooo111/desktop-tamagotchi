import { useEffect, useRef } from 'react';
import { companionStage } from '@shared/companion';
import { spriteSet, type SpeciesId } from '@shared/species';

interface Props {
  speciesId: string;
  /** 경험치로 모습(새끼·성체·전설)을 정한다. 알 단계는 새끼로 본다. */
  xp?: number;
  /** true 면 어두운 실루엣(아직 못 가진 동물) */
  silhouette?: boolean;
  size?: number;
  style?: { variant?: 'default' | 'pastel' | 'deep' | 'mono'; accessory?: string; neck?: string; effect?: string };
  animate?: boolean;
  label?: string;
}

/** 도트 펫 한 마리를 캔버스에 그린다(앱과 같은 그림 코드). 두 장을 번갈아 숨 쉬듯 움직인다. */
export function Pet({ speciesId, xp = 400, silhouette = false, size = 96, style, animate = true, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const id = speciesId as SpeciesId;
    let set;
    try {
      set = spriteSet(id, companionStage(id, xp), { variant: style?.variant ?? 'default', accessory: (style?.accessory ?? 'none') as never, neck: (style?.neck ?? 'none') as never, effect: (style?.effect ?? 'none') as never });
    } catch {
      return;
    }
    const frames = [set.frames.idleA, set.frames.idleB ?? set.frames.idleA];
    const scale = size / 32;
    const draw = (i: number): void => {
      ctx.clearRect(0, 0, size, size);
      frames[i % 2]!.forEach((row, y) => {
        [...row].forEach((ch, x) => {
          const color = ch === '.' ? undefined : set.palette[ch];
          if (!color) return;
          ctx.fillStyle = silhouette ? '#b9b3a6' : color;
          ctx.fillRect(Math.round(x * scale), Math.round(y * scale), Math.ceil(scale), Math.ceil(scale));
        });
      });
    };
    draw(0);
    if (!animate || silhouette || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let n = 0;
    const t = window.setInterval(() => draw(++n), 700);
    return () => window.clearInterval(t);
  }, [speciesId, xp, silhouette, size, animate, style?.variant, style?.accessory, style?.neck, style?.effect]);

  return <canvas ref={ref} width={size} height={size} className="pet" role="img" aria-label={label ?? speciesId} style={{ width: size, height: size }} />;
}
