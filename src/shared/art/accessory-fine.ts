/**
 * 머리 장식·날개·목 장식의 1칸 도트 그림.
 *
 * 동물 몸은 마지막에 2x2 칸으로 뭉치지만(chunky.ts) 꾸미기는 뭉치지 않고 1칸 그대로 얹어서(FINE_CHARS) 몸보다 세밀한
 * "소품" 느낌이 나게 한다. 모양은 머리 크기(HeadGeom)에 맞춰 그려서 종마다 머리가 달라도 알맞게 얹힌다.
 *
 * 팔레트 글자: 머리 장식은 숫자(0 윤곽 · 1~3 주색 · 4~6 보조색 · 7~9 포인트색),
 *             목 장식은 y(윤곽) · c d j(주색) · l q s(보조색) · u v x(포인트색)
 *   각 묶음은 (기본, 밝은 면, 어두운 면) 순서다. 부품의 위쪽 가장자리는 밝게, 아래쪽은 어둡게 자동으로 칠한다.
 */
import { blank, ellipse, line, mark, part, px, rect, triangle, type Grid, type Shade, stamp, shadeGrid } from '../pixel.js';

export interface FineHead {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/** 포인트색(7·8·9): 정하지 않은 장식은 금빛 */
export const FINE_ACCENT: Partial<Record<string, string>> = {
  pirate: '#f2f2f2',
  headband: '#ffe14a',
  antenna: '#ffffff',
  star: '#fff6b0',
  chef: '#ffffff',
  partyhat: '#ffe14a',
  sprout: '#ffffff',
  flower: '#ffd04a',
  glasses: '#ffffff',
  eyepatch: '#ffffff',
};

/** 머리 장식 팔레트 글자별 밝은 면·어두운 면 */
const SH: Shade = { '1': { dark: '3', light: '2' }, '4': { dark: '6', light: '5' }, '7': { dark: '9', light: '8' } };
/** 목 장식 */
const NSH: Shade = { c: { dark: 'j', light: 'd' }, l: { dark: 's', light: 'q' }, u: { dark: 'x', light: 'v' } };

/** 2x2 칸(동물 그림과 같은 굵기) 한 칸의 짝수 좌표 */
const even2 = (n: number): number => Math.floor(Math.round(n) / 2) * 2;

/** 2x2 칸 한 개를 찍는다(점 하나짜리 디테일도 동물 그림과 같은 굵기로). */
function dot(g: Grid, x: number, y: number, c: string): void {
  rect(g, even2(x), even2(y), 2, 2, c);
}

/**
 * 부품을 동물 그림과 같은 2x2 칸 해상도로 그려 얹는다.
 * draw 는 1칸 단위로 모양을 그리고(그리기 편하게), 여기서 16x16 칸으로 줄인 뒤 칸 단위로 음영·윤곽을 넣어 다시 2x2 로 키운다.
 */
function cellPart(g: Grid, draw: (t: Grid) => void, shade: Shade): void {
  const fine = blank();
  draw(fine);
  const cells = blank();
  for (let cy = 0; cy < 16; cy++) {
    for (let cx = 0; cx < 16; cx++) {
      const counts = new Map<string, number>();
      let filled = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const ch = fine[cy * 2 + dy]?.[cx * 2 + dx] ?? '.';
        if (ch === '.') continue;
        filled++;
        counts.set(ch, (counts.get(ch) ?? 0) + 1);
      }
      if (filled < 2) continue;
      let best = '';
      let bestN = 0;
      for (const [ch, n] of counts) {
        // 밝은 면(2·5·8)·포인트색은 동점이면 이긴다(작은 반짝임이 사라지지 않게)
        if (n > bestN || (n === bestN && '258'.includes(ch))) {
          best = ch;
          bestN = n;
        }
      }
      (cells[cy] as string[])[cx] = best;
    }
  }
  shadeGrid(cells, shade);
  const t = blank();
  for (let cy = 0; cy < 16; cy++) {
    for (let cx = 0; cx < 16; cx++) {
      const ch = cells[cy]?.[cx] ?? '.';
      if (ch !== '.') rect(t, cx * 2, cy * 2, 2, 2, ch);
    }
  }
  // 윤곽은 칸 단위(2칸 굵기)로 두른다
  const ring = blank();
  for (let cy = 0; cy < 16; cy++) {
    for (let cx = 0; cx < 16; cx++) {
      if ((cells[cy]?.[cx] ?? '.') !== '.') continue;
      const near = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => (cells[cy + dy!]?.[cx + dx!] ?? '.') !== '.');
      if (near) rect(ring, cx * 2, cy * 2, 2, 2, 'k');
    }
  }
  stamp(g, ring, null);
  stamp(g, t, null);
}

/** 칸 도안: 한 글자 = 2x2 칸. (x, y)는 왼쪽 위. */
function art(t: Grid, x: number, y: number, rows: readonly string[]): void {
  rows.forEach((row, ry) => [...row].forEach((ch, rx) => ch !== '.' && rect(t, x + rx * 2, y + ry * 2, 2, 2, ch)));
}

const clipBelow = (t: Grid, y: number): void => {
  for (let yy = Math.floor(y) + 1; yy < t.length; yy++) (t[yy] as string[]).fill('.');
};
const clipAbove = (t: Grid, y: number): void => {
  for (let yy = 0; yy < Math.floor(y); yy++) (t[yy] as string[]).fill('.');
};
/** 위 반쪽 타원(돔): 밑변 baseY, 반폭 hw, 높이 h */
const dome = (t: Grid, cx: number, baseY: number, hw: number, h: number, c: string): void => {
  ellipse(t, cx, baseY, hw, h, c);
  clipBelow(t, baseY);
};
const r = Math.round;

/** 머리 장식 하나를 그린다. 눈 기준(안경류)이면 eyes[0] 를 쓴다. 그릴 것이 없으면 false. */
export function drawFineHeadwear(g: Grid, acc: string | undefined, head: FineHead, eyes: readonly { x: number; y: number }[]): boolean {
  const top = r(head.cy - head.ry); // 머리 맨 위 줄
  const cx = r(head.cx - head.rx * 0.08);
  const hw = head.rx;
  const P = (draw: (t: Grid) => void): void => cellPart(g, draw, SH);
  const b = top + 1; // 모자 밑단

  switch (acc) {
    case 'cap': {
      // 야구모자: 둥근 봉우리, 솔기, 단추, 앞(오른쪽)으로 길게 나온 챙
      P((t) => {
        ellipse(t, cx + hw * 1.0, b + 1.2, hw * 0.75, 1.5, '4'); // 챙
        dome(t, cx - hw * 0.1, b + 0.5, hw * 0.88, 5.6, '1');
        line(t, cx + 1, b - 5, cx + 2, b, '2'); // 솔기
        px(t, cx - 1, b - 6, '6'); // 단추
        rect(t, cx - hw * 0.95, b - 1, hw * 1.9, 2, '3'); // 밑단 띠
      });
      return true;
    }
    case 'beanie': {
      // 비니: 접어 올린 줄무늬 단과 꼭대기 방울
      P((t) => {
        dome(t, cx, b - 2, hw * 0.92, 5.6, '1');
        for (let x = cx - hw * 0.8; x <= cx + hw * 0.8; x += 2) line(t, x, b - 6, x, b - 3, '3'); // 털실 결
        rect(t, cx - hw * 0.98, b - 2, hw * 1.96, 4, '4'); // 접힌 단
        for (let x = cx - hw * 0.9; x <= cx + hw * 0.9; x += 2) line(t, x, b - 2, x, b + 1, '6');
        ellipse(t, cx, b - 8, 2.2, 2.2, '8'); // 방울
        px(t, cx - 1, b - 9, '8');
      });
      return true;
    }
    case 'beret': {
      // 베레모: 한쪽으로 기울어 퍼진 납작한 모자와 꼭지
      P((t) => {
        ellipse(t, cx - 1, b - 1.5, hw * 1.05, 3.4, '1');
        clipBelow(t, b + 0.5);
        rect(t, cx - hw * 0.95, b - 0.5, hw * 1.9, 2, '3');
        rect(t, cx + 1, b - 6, 2, 2, '3'); // 꼭지
        line(t, cx - hw * 0.5, b - 3, cx + hw * 0.2, b - 4, '2');
      });
      return true;
    }
    case 'bandana': {
      // 두건: 머리를 둘러 맨 점무늬 천, 뒤로 늘어진 매듭 끝
      P((t) => {
        dome(t, cx, b + 1, hw * 0.98, 4.4, '1');
        clipAbove(t, b - 3);
        for (let x = cx - hw * 0.7; x <= cx + hw * 0.7; x += 3) {
          px(t, x, b - 2, '4');
          px(t, x + 1, b, '4');
        }
        triangle(t, cx - hw, b - 1, cx - hw - 4.5, b + 3, cx - hw - 0.5, b + 4, '1'); // 매듭 끝
        triangle(t, cx - hw, b, cx - hw - 5, b - 2, cx - hw - 3, b + 2, '3');
      });
      return true;
    }
    case 'cowboy': {
      // 카우보이 모자: 끝이 말려 올라간 넓은 챙, 가운데가 눌린 높은 봉우리, 짙은 띠
      P((t) => {
        ellipse(t, cx, b + 1, hw + 3, 1.7, '1'); // 챙
        line(t, cx - hw - 2, b + 1, cx - hw - 4, b - 1, '1', 1.6); // 말려 올라간 끝
        line(t, cx + hw + 2, b + 1, cx + hw + 4, b - 1, '1', 1.6);
        dome(t, cx, b + 0.5, hw * 0.8, 6.4, '1');
        rect(t, cx - 1, b - 6, 2, 1, '3'); // 눌린 홈
        rect(t, cx - hw * 0.8, b - 2, hw * 1.6, 2, '4'); // 띠
        px(t, cx + 1, b - 2, '8'); // 버클
      });
      return true;
    }
    case 'headphones': {
      const ux = even2(head.cx - hw * 0.25);
      const uy = even2(head.cy - head.ry * 0.3);
      P((t) => {
        rect(t, ux, even2(top) - 2, 12, 2, '4'); // 머리 위 띠
        rect(t, ux, even2(top) - 2, 2, uy - even2(top) + 2, '4'); // 띠가 귀덮개로 내려온다
        art(t, ux - 2, uy, ['11', '11', '11']);
      });
      return true;
    }
    case 'pirate': {
      const rows = ['.1111.', '117711', '111111'];
      P((t) => art(t, even2(cx - rows[0]!.length), even2(top) + 2 - rows.length * 2, rows));
      return true;
    }
    case 'knight': {
      // 기사 투구: 둥근 철모, 앞쪽 눈 가리개 틈, 이마 위 붉은 깃털
      P((t) => {
        dome(t, cx, b + 2, hw * 1.02, 7.2, '1');
        rect(t, cx + 1, b - 1, hw * 0.9, 2, 'k'); // 눈 틈
        line(t, cx - hw * 0.6, b - 5, cx + hw * 0.5, b - 5, '2');
        px(t, cx - hw * 0.6, b, '2');
        px(t, cx - hw * 0.5, b + 1, '2');
        line(t, cx - 1, b - 5, cx - 5, b - 9, '4', 2.4); // 깃털
        line(t, cx - 1, b - 6, cx - 3, b - 10, '4', 2);
        px(t, cx - 5, b - 9, '5');
      });
      return true;
    }
    case 'devil': {
      // 악마 뿔: 안으로 휜 붉은 뿔 한 쌍
      P((t) => {
        for (const s of [-1, 1]) {
          const bx = cx + s * hw * 0.55;
          line(t, bx, b + 1, bx + s * 1.5, b - 3, '1', 3);
          line(t, bx + s * 1.5, b - 3, bx + s * 0.5, b - 7, '1', 2);
          px(t, bx + s * 0.5, b - 8, '2');
          px(t, bx, b + 0, '3');
        }
      });
      return true;
    }
    case 'unicornhorn': {
      // 유니콘 뿔: 이마에서 솟는 나선 무늬의 뾰족한 뿔
      const hx = r(head.cx + hw * 0.32);
      P((t) => {
        triangle(t, hx - 2.5, b + 2, hx + 3.5, b + 2, hx + 0.5, b - 9, '1');
        for (let i = 0; i < 5; i++) line(t, hx - 2 + i * 0.3, b + 1 - i * 2, hx + 3 - i * 0.55, b - i * 2, '4');
        px(t, hx + 0, b - 8, '2');
      });
      return true;
    }
    case 'flamecrown': {
      const rows = ['.1.1.1', '111111', '144441', '444444'];
      P((t) => art(t, even2(cx - rows[0]!.length), even2(top) + 2 - rows.length * 2, rows));
      return true;
    }
    case 'strawhat': {
      // 밀짚모자: 올이 보이는 넓은 챙과 봉우리, 빨간 띠와 늘어진 끝
      P((t) => {
        ellipse(t, cx, b + 0.5, hw + 3.8, 1.9, '1');
        dome(t, cx, b - 0.5, hw * 0.7, 4.8, '1');
        for (let x = cx - hw - 2; x <= cx + hw + 2; x += 2) px(t, x, b + 0, '3');
        for (let x = cx - hw * 0.5; x <= cx + hw * 0.5; x += 2) px(t, x, b - 4, '3');
        rect(t, cx - hw * 0.7, b - 2.5, hw * 1.4, 2, '4');
        rect(t, cx - hw * 0.7 - 2, b - 1.5, 2, 3, '4'); // 늘어진 끝
      });
      return true;
    }
    case 'nightcap': {
      // 잠옷 모자: 뒤로 푹 늘어진 뾰족 모자, 하얀 털단, 끝의 방울
      P((t) => {
        dome(t, cx, b - 1, hw * 0.92, 5, '1');
        line(t, cx - hw * 0.4, b - 5, cx - hw - 3, b - 1, '1', 4);
        line(t, cx - hw - 2, b - 1, cx - hw - 4.5, b + 3, '1', 3);
        px(t, cx - 2, b - 3, '2');
        px(t, cx - hw * 0.5, b - 4, '2');
        ellipse(t, cx - hw - 5, b + 4, 2.1, 2.1, '8'); // 방울
        rect(t, cx - hw, b - 1, hw * 2, 3, '4'); // 털단
        px(t, cx - 2, b, '5');
        px(t, cx + 2, b + 1, '5');
      });
      return true;
    }
    case 'sailor': {
      // 세일러 모자: 하얀 둥근 모자, 파란 띠와 접어 올린 챙, 리본
      P((t) => {
        dome(t, cx, b - 1, hw * 0.9, 3.6, '1');
        rect(t, cx - hw * 0.98, b - 2, hw * 1.96, 2, '4');
        ellipse(t, cx, b + 0.5, hw * 1.05, 1.3, '1');
        px(t, cx + hw * 0.8, b - 1, '7');
        px(t, cx + hw * 0.8 + 1, b, '7');
        px(t, cx + hw * 0.8 - 1, b, '7');
        line(t, cx - hw * 0.3, b - 3, cx + hw * 0.3, b - 3, '2');
      });
      return true;
    }
    case 'graduation': {
      // 학사모: 머리에 맞는 모자 위에 넓은 사각 판, 금빛 단추와 술
      P((t) => {
        dome(t, cx, b + 1, hw * 0.78, 3.4, '1');
        triangle(t, cx - hw * 1.15, b - 3, cx + hw * 0.55, b - 3, cx + hw * 1.2, b - 6, '1'); // 판(원근)
        triangle(t, cx - hw * 1.15, b - 3, cx + hw * 1.2, b - 6, cx - hw * 0.5, b - 6, '1');
        px(t, cx, b - 4, '7');
        line(t, cx, b - 4, cx + hw * 1.05, b - 3, '7');
        line(t, cx + hw * 1.05, b - 3, cx + hw * 1.1, b + 1, '7');
        rect(t, cx + hw * 1.0, b + 1, 2, 2, '7');
      });
      return true;
    }
    case 'tophat': {
      // 신사 모자: 높은 원통, 붉은 띠, 좁은 챙, 옆면의 반짝임
      P((t) => {
        ellipse(t, cx, b + 0.5, hw * 1.08, 1.5, '1');
        rect(t, cx - hw * 0.62, b - 9, hw * 1.24, 9, '1');
        rect(t, cx - hw * 0.62, b - 3, hw * 1.24, 2, '4');
        line(t, cx - hw * 0.45, b - 8, cx - hw * 0.45, b - 4, '2');
        px(t, cx + hw * 0.2, b - 2, '7');
      });
      return true;
    }
    case 'viking': {
      // 바이킹 투구: 쇠 투구, 코가리개 띠, 양옆으로 솟은 뿔
      P((t) => {
        dome(t, cx, b + 1, hw * 0.98, 5.2, '1');
        rect(t, cx - hw * 0.98, b - 1, hw * 1.96, 2, '3');
        rect(t, cx - 1, b - 5, 2, 6, '3'); // 가운데 이음
        for (const s of [-1, 1]) {
          const bx = cx + s * hw * 0.95;
          line(t, bx, b - 1, bx + s * 3, b - 4, '4', 3);
          line(t, bx + s * 3, b - 4, bx + s * 2.5, b - 8, '4', 2.2);
          px(t, bx + s * 2.5, b - 9, '5');
        }
        px(t, cx - hw * 0.5, b - 3, '2');
        px(t, cx + hw * 0.5, b - 3, '2');
      });
      return true;
    }
    case 'tiara': {
      const rows = ['..4..', '1.1.1', '11111'];
      P((t) => art(t, even2(cx - rows[0]!.length), even2(top) + 2 - rows.length * 2, rows));
      return true;
    }
    case 'laurel': {
      P((t) => art(t, even2(cx) - 6, even2(top) - 2, ['1.11.1', '.1771.']));
      return true;
    }
    case 'sunburst': {
      const rows = ['1.1.1.1', '.11111.', '4444444'];
      P((t) => art(t, even2(cx - rows[0]!.length), even2(top) + 2 - rows.length * 2, rows));
      return true;
    }
    case 'crown': {
      const rows = ['1.1.1', '11111', '14141'];
      P((t) => art(t, even2(cx - rows[0]!.length), even2(top) + 2 - rows.length * 2, rows));
      return true;
    }
    case 'ribbon': {
      const rows = ['11.11', '11411', '11.11'];
      P((t) => art(t, even2(cx - rows[0]!.length), even2(top) + 2 - rows.length * 2, rows));
      return true;
    }
    case 'sprout': {
      // 새싹: 줄기 끝에서 V 자로 갈라진 두 잎과 잎맥
      P((t) => {
        line(t, cx, b + 1, cx, b - 4, '4', 1.6);
        ellipse(t, cx - 3.4, b - 5.5, 3.6, 2, '1');
        ellipse(t, cx + 3.2, b - 7, 3.8, 2.1, '1');
        line(t, cx - 5, b - 5.5, cx - 1, b - 5, '3');
        line(t, cx + 1, b - 6.5, cx + 5, b - 7.5, '3');
        px(t, cx - 4, b - 7, '2');
        px(t, cx + 4, b - 8, '2');
      });
      return true;
    }
    case 'flower': {
      // 꽃: 둥글게 둘러선 다섯 꽃잎과 노란 꽃술, 작은 잎
      const fx = r(head.cx - hw * 0.4);
      const fy = b - 3;
      P((t) => {
        ellipse(t, fx + 3.5, fy + 3, 2.6, 1.3, '4'); // 잎
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
          ellipse(t, fx + Math.cos(a) * 3, fy + Math.sin(a) * 3, 2.1, 2.1, '1');
        }
        ellipse(t, fx, fy, 1.8, 1.8, '7');
        px(t, fx - 1, fy - 1, '8');
      });
      return true;
    }
    case 'partyhat': {
      // 파티 모자: 줄무늬 원뿔, 점 무늬, 꼭대기 방울
      const hx = cx;
      P((t) => {
        triangle(t, hx - hw * 0.78, b + 1, hx + hw * 0.78, b + 1, hx + 0.5, b - 10, '1');
        for (let i = 0; i < 3; i++) {
          const y = b - 1 - i * 3;
          const w = hw * 0.78 * (1 - (b + 1 - y) / 11);
          line(t, hx - w, y, hx + w, y - 1, '4');
        }
        px(t, hx - 1, b - 5, '7');
        px(t, hx + 2, b - 3, '7');
        ellipse(t, hx + 0.5, b - 11, 1.6, 1.6, '7');
      });
      return true;
    }
    case 'halo': {
      P((t) => art(t, even2(cx) - 6, Math.max(0, even2(top) - 8), ['.111.', '1...1', '.111.']));
      return true;
    }
    case 'witch': {
      // 마법사 모자: 넓은 챙, 꼬부라진 뾰족 봉우리, 금빛 띠와 버클
      P((t) => {
        ellipse(t, cx, b + 0.5, hw * 1.35, 1.9, '1');
        triangle(t, cx - hw * 0.7, b, cx + hw * 0.7, b, cx + 0.5, b - 9, '1');
        triangle(t, cx + 0.3, b - 8, cx + 2.4, b - 9, cx + 5, b - 9.5, '1'); // 꺾인 끝
        rect(t, cx - hw * 0.66, b - 2.5, hw * 1.32, 2, '4');
        rect(t, cx - 1, b - 3, 3, 3, '7');
        px(t, cx, b - 2, 'k');
      });
      return true;
    }
    case 'chef': {
      // 요리사 모자: 주름 잡힌 몽글몽글한 흰 모자(퍼진 윗부분)와 아래 띠
      P((t) => {
        ellipse(t, cx - hw * 0.42, b - 8, 3.4, 3.2, '1');
        ellipse(t, cx + hw * 0.42, b - 8, 3.4, 3.2, '1');
        ellipse(t, cx, b - 10, 3.6, 3.4, '1');
        rect(t, cx - hw * 0.72, b - 8, hw * 1.44, 8, '1');
        rect(t, cx - hw * 0.8, b - 2, hw * 1.6, 3, '4'); // 띠
        for (const x of [cx - hw * 0.35, cx, cx + hw * 0.35]) line(t, x, b - 7, x, b - 3, '5'); // 주름
        for (const x of [cx - hw * 0.6, cx + hw * 0.6]) line(t, x, b - 7, x, b - 3, '3');
      });
      return true;
    }
    case 'santa': {
      // 산타 모자: 뒤로 늘어진 붉은 모자, 하얀 털단과 방울
      P((t) => {
        dome(t, cx, b - 1, hw * 0.92, 5.2, '1');
        line(t, cx - hw * 0.4, b - 5, cx - hw - 2, b - 2, '1', 4);
        line(t, cx - hw - 1, b - 2, cx - hw - 3.5, b + 2, '1', 3);
        ellipse(t, cx - hw - 4, b + 3, 2.4, 2.4, '4'); // 방울
        rect(t, cx - hw, b - 1, hw * 2, 3, '4'); // 털단
        px(t, cx - 2, b, '5');
        px(t, cx + 2, b + 1, '5');
        px(t, cx - hw * 0.3, b - 4, '2');
      });
      return true;
    }
    case 'headband': {
      // 별 머리띠: 머리 둘레를 두른 분홍 띠와, 띠 오른쪽에 달린 작은 노란 별(별 하나가 띠에 박혀 있다)
      P((t) => {
        rect(t, even2(cx) - 6, even2(top), 12, 2, '1');
        rect(t, even2(cx) - 8, even2(top) + 2, 2, 2, '1');
        art(t, even2(cx) + 0, even2(top) - 4, ['.7.', '777', '7.7']);
      });
      return true;
    }
    case 'antenna': {
      const heart = ['1.1', '111', '.1.'];
      P((t) => {
        for (const dx of [-8, 2]) {
          art(t, even2(cx) + dx, even2(top) - 10, heart);
          art(t, even2(cx) + dx + 2, even2(top) - 4, ['4', '4']);
        }
      });
      return true;
    }
    case 'bunnyears': {
      const ear = ['11', '14', '14', '11'];
      P((t) => {
        art(t, even2(cx) - 8, even2(top) + 2 - 8, ear);
        art(t, even2(cx) + 0, even2(top) + 2 - 8, ear);
      });
      return true;
    }
    case 'star': {
      // 반짝 별: 머리 위에 떠 있는 네 갈래 반짝이(✦)와 둘레의 작은 빛
      const sx = even2(head.cx) - 4;
      const sy = Math.max(2, even2(top) - 14);
      P((t) => art(t, sx, sy, ['..1..', '.111.', '11111', '.111.', '..1..']));
      for (const [dx, dy] of [[-8, 2], [10, 0], [-6, 10], [10, 8]] as const) dot(g, sx + 4 + dx, sy + dy, '8');
      return true;
    }
    case 'glasses': {
      // 선글라스: 둥근 짙은 렌즈, 반짝이는 반사광, 귀로 뻗는 다리
      const e = eyes[0];
      if (!e) return true;
      const ex = e.x - (e.x & 1);
      const ey = e.y - (e.y & 1);
      P((t) => {
        rect(t, ex - 3, ey - 1, 8, 5, '4'); // 렌즈
        px(t, ex - 3, ey - 1, '.');
        px(t, ex + 4, ey - 1, '.');
        rect(t, ex - 3, ey - 2, 8, 1, '1'); // 윗테
        line(t, ex - 3, ey - 2, ex - 10, ey - 3, '1', 1); // 다리
        line(t, ex - 2, ey, ex + 0, ey - 1, '5'); // 반사광
        px(t, ex + 1, ey + 1, '5');
      });
      return true;
    }
    case 'eyepatch': {
      // 안대: 눈을 덮는 둥근 천과 머리를 두른 가는 끈
      const e = eyes[0];
      if (!e) return true;
      const ex = e.x - (e.x & 1);
      const ey = e.y - (e.y & 1);
      P((t) => {
        line(t, ex, ey - 1, ex - 7, ey - 6, '4', 1);
        ellipse(t, ex + 1, ey + 1, 3, 2.8, '1');
      });
      dot(g, ex, ey - 1, '8');
      return true;
    }
    case 'monocle': {
      const e = eyes[0];
      if (!e) return true;
      const ex = e.x - (e.x & 1);
      const ey = e.y - (e.y & 1);
      P((t) => art(t, ex - 2, ey - 2, ['111', '1.1', '111']));
      dot(g, ex - 2, ey + 4, '7');
      dot(g, ex - 2, ey + 6, '7');
      return true;
    }
    default:
      return false;
  }
}

/** 꾸미기 날개: 등에서 위·뒤로 활짝 펼친 부채꼴 깃털 날개(칸 도안). (x, y)는 날개가 붙는 등 위쪽 자리. */
export function drawFineWings(g: Grid, x: number, y: number, _size: number): void {
  const rows = ['1...1...', '41..41..', '141.141.', '14111411', '41411141', '.4111111', '..411111'];
  const bx = even2(x);
  const by = even2(y);
  cellPart(g, (t) => art(t, Math.max(0, bx - rows[0]!.length * 2 + 2), Math.max(0, by - rows.length * 2 + 2), rows), SH);
}

// ---- 목 장식 ----

/** 턱 밑을 따라 처지는 호(아치) 위의 점들 */
function chinArc(head: FineHead, sag: number, halfW: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  const x0 = head.cx - head.rx * 0.2;
  const y0 = head.cy + head.ry * 0.72;
  for (let i = -4; i <= 4; i++) {
    const tt = i / 4;
    pts.push({ x: x0 + tt * halfW, y: y0 + (1 - tt * tt) * sag });
  }
  return pts;
}

/** 목 장식 하나를 그린다. 머리보다 먼저 불러서 머리가 위를 덮게 한다. 그릴 것이 없으면 false. */
export function drawFineNeck(g: Grid, neck: string | undefined, head: FineHead): boolean {
  const x0 = r(head.cx - head.rx * 0.2);
  const y0 = r(head.cy + head.ry * 0.72);
  const hw = head.rx * 0.95;
  const P = (draw: (t: Grid) => void): void => cellPart(g, draw, NSH);
  const stripes = (t: Grid, ca: string, cb: string, tilt: boolean): void => {
    for (let x = x0 - hw; x <= x0 + hw; x += 2) line(t, x, y0 - 1, x + (tilt ? 2 : 0), y0 + 3, cb);
    void ca;
  };

  switch (neck) {
    case 'bell': {
      // 방울 목줄: 붉은 줄과 금빛 방울
      P((t) => {
        for (const p of chinArc(head, 1.2, hw)) ellipse(t, p.x, p.y, 1.4, 1.4, 'c');
        ellipse(t, x0 + 1, y0 + 4.4, 2.4, 2.4, 'u');
        px(t, x0 + 1, y0 + 5, 'x');
        line(t, x0 - 0.5, y0 + 4, x0 + 2.5, y0 + 4, 'x');
        px(t, x0, y0 + 3, 'v');
      });
      return true;
    }
    case 'scarf': {
      // 스카프: 파랑·하양 줄무늬를 두르고 한쪽 끝이 늘어진다
      P((t) => {
        ellipse(t, x0, y0 + 1, hw, 2.6, 'c');
        rect(t, x0 + hw * 0.3, y0 + 2, 4, 7, 'c'); // 늘어진 끝
        stripes(t, 'c', 'l', true);
        line(t, x0 + hw * 0.3 + 0.5, y0 + 5, x0 + hw * 0.3 + 3.5, y0 + 5, 'l');
        line(t, x0 + hw * 0.3 + 0.5, y0 + 8, x0 + hw * 0.3 + 3.5, y0 + 8, 'l');
      });
      return true;
    }
    case 'bowtie': {
      // 나비넥타이
      P((t) => {
        triangle(t, x0, y0 + 2, x0 - 6, y0 - 1, x0 - 6, y0 + 5, 'c');
        triangle(t, x0, y0 + 2, x0 + 6, y0 - 1, x0 + 6, y0 + 5, 'c');
        ellipse(t, x0, y0 + 2, 1.7, 2, 'l');
        px(t, x0 - 4, y0, 'd');
        px(t, x0 + 4, y0, 'd');
      });
      return true;
    }
    case 'pearl': {
      // 진주 목걸이: 둥근 알이 줄지어 있고 가운데가 가장 크다
      P((t) => {
        chinArc(head, 3, hw).forEach((p, i) => ellipse(t, p.x, p.y, i === 4 ? 1.9 : 1.4, i === 4 ? 1.9 : 1.4, 'c'));
      });
      chinArc(head, 3, hw).forEach((p, i) => dot(g, r(p.x) - 1, r(p.y) - 1, i % 2 === 0 ? 'v' : 'd'));
      return true;
    }
    case 'starpendant': {
      // 별 목걸이: 가는 금줄 끝에 별 펜던트
      P((t) => {
        for (const p of chinArc(head, 3, hw)) ellipse(t, p.x, p.y, 0.8, 0.8, 'l');
        const sx = x0;
        const sy = y0 + 7;
        triangle(t, sx - 3.5, sy - 1, sx + 3.5, sy - 1, sx, sy + 3.5, 'c');
        triangle(t, sx - 2, sy + 2.5, sx + 2, sy + 2.5, sx, sy - 3.5, 'c');
        px(t, sx, sy, 'd');
      });
      return true;
    }
    case 'goldchain': {
      // 굵은 황금 목걸이: 고리가 이어진 사슬과 큰 장식
      P((t) => {
        chinArc(head, 3.4, hw).forEach((p, i) => ellipse(t, p.x, p.y, i % 2 === 0 ? 1.7 : 1.3, i % 2 === 0 ? 1.3 : 1.7, 'c'));
        ellipse(t, x0, y0 + 8, 2.6, 2.6, 'u');
        px(t, x0 - 1, y0 + 7, 'v');
      });
      return true;
    }
    case 'daisychain': {
      // 데이지 꽃목걸이: 작은 하얀 꽃과 노란 꽃술, 초록 잎
      P((t) => {
        chinArc(head, 2.2, hw).forEach((p, i) => {
          if (i % 2 === 0) {
            for (const [dx, dy] of [[-1.3, 0], [1.3, 0], [0, -1.3], [0, 1.3]] as const) ellipse(t, p.x + dx, p.y + dy, 1, 1, 'c');
            ellipse(t, p.x, p.y, 0.9, 0.9, 'u');
          } else ellipse(t, p.x, p.y + 0.4, 1.2, 0.9, 'l');
        });
      });
      return true;
    }
    case 'necktie': {
      // 넥타이: 매듭과 앞으로 늘어진 긴 끝, 대각선 줄무늬
      P((t) => {
        ellipse(t, x0 + 1, y0 + 1, 2.2, 1.8, 'c');
        triangle(t, x0 - 0.6, y0 + 3, x0 + 3.2, y0 + 3, x0 + 1.3, y0 + 11, 'c');
        line(t, x0, y0 + 5, x0 + 2.6, y0 + 4.4, 'l');
        line(t, x0 + 0.2, y0 + 7.5, x0 + 2.4, y0 + 6.9, 'l');
        line(t, x0 + 0.4, y0 + 9.5, x0 + 2.0, y0 + 9, 'l');
      });
      return true;
    }
    case 'medal': {
      // 메달: 붉은 끈이 V 로 모이고 금메달이 달린다
      P((t) => {
        line(t, x0 - hw * 0.7, y0, x0, y0 + 5, 'c', 2);
        line(t, x0 + hw * 0.7, y0, x0, y0 + 5, 'c', 2);
        ellipse(t, x0, y0 + 8, 3, 3, 'u');
        px(t, x0, y0 + 8, 'x');
        px(t, x0 - 1, y0 + 7, 'v');
      });
      return true;
    }
    case 'rainbowscarf': {
      // 무지개 스카프: 분홍·노랑·파랑 줄이 번갈아, 한쪽 끝이 늘어진다
      P((t) => {
        ellipse(t, x0, y0 + 1, hw, 2.6, 'c');
        rect(t, x0 + hw * 0.3, y0 + 2, 4, 5, 'l');
        for (let x = x0 - hw; x <= x0 + hw; x += 4) line(t, x, y0 - 1, x + 2, y0 + 3, 'u');
        for (let x = x0 - hw + 2; x <= x0 + hw; x += 4) line(t, x, y0 - 1, x + 2, y0 + 3, 'l');
        line(t, x0 + hw * 0.3, y0 + 4, x0 + hw * 0.3 + 3, y0 + 4, 'u');
      });
      return true;
    }
    case 'diamond': {
      // 다이아 목걸이: 은줄과 큼직한 다이아몬드
      P((t) => {
        for (const p of chinArc(head, 3, hw)) ellipse(t, p.x, p.y, 0.8, 0.8, 'u');
        const dx = x0;
        const dy = y0 + 7;
        triangle(t, dx - 4, dy - 1, dx + 4, dy - 1, dx, dy + 5, 'c'); // 아래 뿔
        rect(t, dx - 4, dy - 3, 8, 2, 'c'); // 윗면
        line(t, dx - 3, dy - 2, dx + 3, dy - 2, 'd');
        line(t, dx - 2, dy - 1, dx, dy + 3, 'd');
      });
      return true;
    }
    case 'candycane': {
      // 크리스마스 목도리: 빨강·하양 사선 줄무늬
      P((t) => {
        ellipse(t, x0, y0 + 1, hw, 2.6, 'c');
        rect(t, x0 + hw * 0.3, y0 + 2, 4, 6, 'c');
        for (let x = x0 - hw; x <= x0 + hw + 4; x += 4) line(t, x, y0 - 1, x + 2, y0 + 7, 'l');
      });
      return true;
    }
    default:
      return false;
  }
}

/** 확인용: 모양 점검에 쓰는 빈 격자(테스트가 쓴다) */
export const emptyGrid = blank;
/** 사용하지 않는 import 경고 방지용(mark 는 이후 다듬을 때 쓴다) */
void mark;
