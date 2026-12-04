import { describe, expect, it } from 'vitest';
import { FRAME_NAMES } from './frames';
import { babyArt, handFrames } from './hand';

const ART = ['................', '....kkkk........', '...kweek........', '..kffffk........', '..kffffk........', '..k.kk.k........'];

describe('손그림 프레임', () => {
  const frames = handFrames(ART, 1);
  it('36프레임이 모두 32x32 로 나온다', () => {
    for (const name of FRAME_NAMES) {
      expect(frames[name]).toHaveLength(32);
      for (const row of frames[name]) expect(row).toHaveLength(32);
    }
  });
  it('서 있는 그림은 한 칸을 2x2 로 키운 것이다', () => {
    const rows = frames.idleA;
    const ys = rows.map((r, i) => (r.includes('k') ? i : -1)).filter((i) => i >= 0);
    expect(ys[0]! % 2).toBe(0);
    expect(rows[ys[0]!]).toBe(rows[ys[0]! + 1]);
  });
  it('눈 감은 프레임에는 눈동자가 없다', () => {
    expect(frames.sleepA.join('')).toContain('e');
    expect(frames.sleepA.join('')).not.toContain('w');
    expect(frames.idleA.join('')).toContain('e');
  });
  it('점프 정점은 서 있을 때보다 위에 있다', () => {
    const top = (rows: string[]): number => rows.findIndex((r) => /[^.]/.test(r));
    expect(top(frames.jumpPeak)).toBeLessThan(top(frames.idleA));
  });
  it('걷기 발은 프레임마다 옆으로 움직인다', () => {
    expect(frames.walk2).not.toEqual(frames.walk1);
    expect(frames.walk1).not.toEqual(frames.walk3);
  });
  it('날갯짓: 날개 칸이 프레임마다 다른 높이에 있다', () => {
    const art = ['................', '......kkk.......', '..aa.kfwek......', '..aakfffff......', '...kkffffk......', '....p..p........'];
    const f = handFrames(art, 1, { wing: 'a' });
    const rowOfA = (rows: string[]): number => rows.findIndex((r) => r.includes('a'));
    expect(rowOfA(f.flyA)).toBeLessThan(rowOfA(f.flyB));
  });
  it('새끼 그림은 성체보다 작고 눈을 남긴다', () => {
    const baby = babyArt(ART, 1);
    expect(baby.art.length).toBeLessThan(ART.length);
    expect(baby.art.join('')).toContain('e');
  });
  it('모자를 씌우면 머리 위에 그려지고 자세에 따라 따라 움직인다', () => {
    const plain = handFrames(ART, 1);
    const crowned = handFrames(ART, 1, { accessory: 'crown' });
    expect(crowned.idleA).not.toEqual(plain.idleA);
    expect(crowned.jumpPeak).not.toEqual(crowned.idleA);
    expect(handFrames(ART, 1, { accessory: 'none' }).idleA).toEqual(plain.idleA);
  });
});
