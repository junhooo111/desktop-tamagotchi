import { useEffect, useRef } from 'react';
import { PROP_COLORS, propFrames, type Prop } from '@shared/art/props';
import { cosmeticName } from '@shared/cosmetic-names';
import { cosmeticRarity, type CosmeticKind } from '@shared/cosmetics';
import { RARITY_COLOR, RARITY_NAME } from '@shared/rarity';
import { Pet } from './Pet';

export function GradeTag({ rarity }: { rarity: keyof typeof RARITY_NAME }) {
  const hidden = rarity === 'hidden';
  return (
    <span className="grade" style={{ ['--grade' as string]: hidden ? '#ff6bd6' : RARITY_COLOR[rarity] }}>
      {RARITY_NAME[rarity]}
    </span>
  );
}

/** 소품 그림(두 장을 번갈아 움직인다) */
function PropArt({ prop, size, silhouette = false }: { prop: Exclude<Prop, 'none'>; size: number; silhouette?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const frames = propFrames(prop);
    const w = frames[0]?.[0]?.length ?? 1;
    const h = frames[0]?.length ?? 1;
    const unit = Math.max(1, Math.floor(size / (Math.max(w, h) + 2)));
    const draw = (i: number): void => {
      ctx.clearRect(0, 0, size, size);
      (frames[i % 2] ?? []).forEach((row, y) => {
        [...row].forEach((ch, x) => {
          const color = ch === '.' ? undefined : PROP_COLORS[prop][ch];
          if (!color) return;
          ctx.fillStyle = silhouette ? '#b9b3a6' : color; // 아직 못 가진 소품은 회색 실루엣(동물 도감과 같다)
          ctx.fillRect(Math.round((size - w * unit) / 2 + x * unit), Math.round((size - h * unit) / 2 + y * unit), unit, unit);
        });
      });
    };
    draw(0);
    if (silhouette || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let n = 0;
    const t = window.setInterval(() => draw(++n), 420);
    return () => window.clearInterval(t);
  }, [prop, size, silhouette]);
  return <canvas ref={ref} width={size} height={size} className="pet" style={{ width: size, height: size }} role="img" aria-label={prop} />;
}

/** 꾸미기 한 칸: 이름·등급과 입힌 모습(소품은 소품만) */
export function CosmeticCard({ kind, item, owned = true, species = 'cat' }: { kind: CosmeticKind; item: string; owned?: boolean; species?: string }) {
  const rarity = cosmeticRarity(kind, item);
  const style = kind === 'accessory' ? { accessory: item } : kind === 'variant' ? { variant: item as 'pastel' } : kind === 'neck' ? { neck: item } : kind === 'effect' ? { effect: item } : undefined;
  return (
    <div className={`tile${owned ? '' : ' locked'}`} style={{ ['--grade' as string]: rarity === 'hidden' ? '#ff6bd6' : RARITY_COLOR[rarity] }}>
      {kind === 'prop' ? <PropArt prop={item as Exclude<Prop, 'none'>} size={64} silhouette={!owned} /> : <Pet speciesId={species} xp={400} size={64} {...(style ? { style } : {})} silhouette={!owned} animate={false} />}
      <div className="tile-name">{owned ? cosmeticName(kind, item) : '???'}</div>
      <GradeTag rarity={rarity} />
    </div>
  );
}
