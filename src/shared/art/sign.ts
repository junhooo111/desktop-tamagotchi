/**
 * 여행 중 팻말: 펫이 친구에게 맡겨져 있는 동안 주인 PC 에서 펫이 있던 자리에 서는 도트 팻말.
 * 나무 팻말에 흰 비행기가 그려져 있다. 32x32 격자(펫 그림과 같은 크기)라 같은 방식으로 그린다.
 *   k 윤곽 · b 팻말 · B 팻말 그늘 · p 기둥 · g 풀 · G 풀 짙은 색 · w 비행기 · a 비행기 그늘
 */
const SIZE = 32;

export const SIGN_PALETTE: Record<string, string> = {
  k: '#3b2f2f',
  b: '#e0b07a',
  B: '#c58d52',
  p: '#a8743f',
  g: '#6fcf6a',
  G: '#43a243',
  w: '#ffffff',
  a: '#b9c4d6',
};

/** 팻말에 그려진 비행기(위에서 본 모습, 오른쪽이 앞). 윗날개는 흰색, 아랫날개는 그늘 색이다. */
const PLANE: readonly string[] = [
  '...ww.......',
  '...www......',
  '...wwww.....',
  '.w.wwwwwww..',
  'wwwwwwwwwwww',
  '.a.aaaaaaa..',
  '...aaaa.....',
  '...aaa......',
  '...aa.......',
];

/**
 * 팻말 그림. phase(0/1)는 두 단계 움직임이라 비행기 뒤의 점선이 번갈아 켜져서 날아가는 것처럼 보인다
 * (꾸미기 효과와 같은 박자. 안 주면 0).
 */
export function signRows(phase: 0 | 1 = 0): string[] {
  const g: string[][] = Array.from({ length: SIZE }, () => Array<string>(SIZE).fill('.'));
  const rect = (x0: number, y0: number, x1: number, y1: number, ch: string): void => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y]![x] = ch;
  };
  // 풀
  rect(6, 30, 25, 31, 'g');
  for (let x = 7; x <= 24; x += 3) g[30]![x] = 'G';
  // 기둥
  rect(13, 18, 18, 29, 'k');
  rect(14, 18, 17, 29, 'p');
  // 팻말(윤곽 + 바탕 + 아래 그늘)
  rect(4, 5, 27, 18, 'k');
  rect(5, 6, 26, 17, 'b');
  rect(5, 16, 26, 17, 'B');
  // 비행기
  PLANE.forEach((row, ry) => {
    [...row].forEach((ch, rx) => {
      if (ch !== '.') g[7 + ry]![10 + rx] = ch;
    });
  });
  // 날아가는 점선(꼬리 뒤): 두 단계마다 한 칸씩 자리가 바뀐다
  for (const x of phase === 0 ? [6, 8] : [7, 9]) g[11]![x] = 'a';
  return g.map((r) => r.join(''));
}
