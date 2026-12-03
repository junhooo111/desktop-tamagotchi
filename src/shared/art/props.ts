/**
 * 소품: 펫 곁을 따라다니는 작은 물건(공·뼈다귀·풍선…). 꾸미기 뽑기 전용이다.
 * 펫 그림과 따로 그려서(펫의 몸이 바뀌어도 그대로) 렌더러가 펫 옆에 얹는다.
 * 그림은 16x16 안에 그린 뒤 윤곽선을 두르고 빈 둘레를 잘라 낸 문자 그림이다. 색은 소품마다 PROP_COLORS 의 글자(a~d)로 칠한다.
 */
import { blank, ellipse, line, outline, px, rect, triangle, type Grid } from '../pixel.js';

export type Prop =
  | 'none'
  | 'ball'
  | 'bone'
  | 'fish'
  | 'balloon'
  | 'pot'
  | 'butterfly'
  | 'lantern'
  | 'dragonegg'
  | 'yarn'
  | 'kite'
  | 'snowman'
  | 'cloud'
  | 'lollipop'
  | 'umbrella'
  | 'mushroom'
  | 'trophy'
  | 'crystalball'
  | 'xmastree'
  | 'giftbox'
  | 'rudolf'
  | 'santaclaus'
  | 'xmassnowman';

export const PROPS: readonly Prop[] = ['none', 'ball', 'bone', 'fish', 'balloon', 'pot', 'butterfly', 'lantern', 'dragonegg', 'yarn', 'kite', 'snowman', 'cloud', 'lollipop', 'umbrella', 'mushroom', 'trophy', 'crystalball', 'xmastree', 'giftbox', 'rudolf', 'santaclaus', 'xmassnowman'];

export const isProp = (v: unknown): v is Prop => typeof v === 'string' && (PROPS as readonly string[]).includes(v);

/** ground: 펫 앞 바닥에서 통통 튄다 / float: 펫 머리 높이에서 둥실 떠 있다 */
export const PROP_MOTION: Record<Exclude<Prop, 'none'>, 'ground' | 'float'> = {
  ball: 'ground',
  bone: 'ground',
  fish: 'ground',
  pot: 'ground',
  balloon: 'float',
  butterfly: 'float',
  lantern: 'float',
  dragonegg: 'ground',
  yarn: 'ground',
  kite: 'float',
  snowman: 'ground',
  cloud: 'float',
  lollipop: 'ground',
  umbrella: 'float',
  mushroom: 'ground',
  trophy: 'ground',
  crystalball: 'float',
  xmastree: 'ground',
  giftbox: 'ground',
  rudolf: 'ground',
  santaclaus: 'ground',
  xmassnowman: 'ground',
};

/** 글자 a~d 의 색(k 는 윤곽선, w 는 하이라이트) */
export const PROP_COLORS: Record<Exclude<Prop, 'none'>, Record<string, string>> = {
  ball: { a: '#e5484d', b: '#4a9bff', w: '#ffffff', k: '#3b2f2f' },
  bone: { a: '#fffaf0', b: '#d9cfb8', w: '#ffffff', k: '#3b2f2f' },
  fish: { a: '#ff9b2e', b: '#ffd34a', w: '#ffffff', k: '#3b2f2f' },
  balloon: { a: '#ff6b8b', b: '#ffb3c8', w: '#ffffff', k: '#3b2f2f' },
  pot: { a: '#c8693a', b: '#4fae5a', w: '#ff6b8b', k: '#3b2f2f' },
  butterfly: { a: '#7a5cff', b: '#b8a8ff', w: '#ffffff', k: '#3b2f2f' },
  lantern: { a: '#ff9b2e', b: '#ffe14a', w: '#fff6c8', k: '#3b2f2f' },
  dragonegg: { a: '#7a5cff', b: '#ffd34a', w: '#c9b8ff', k: '#3b2f2f' },
  yarn: { a: '#ff8bd0', b: '#ffc2e6', w: '#c2418f', k: '#3b2f2f' },
  kite: { a: '#4a9bff', b: '#ffd34a', w: '#ffffff', k: '#3b2f2f' },
  snowman: { a: '#ffffff', b: '#ff9b2e', w: '#e5484d', k: '#3b2f2f' },
  cloud: { a: '#e8f4ff', b: '#4a9bff', w: '#ffe14a', k: '#3b2f2f' },
  lollipop: { a: '#ff6bb0', b: '#ffd0ea', w: '#ffffff', k: '#3b2f2f' },
  umbrella: { a: '#ff6b8b', b: '#ffd34a', w: '#ffffff', k: '#3b2f2f' },
  mushroom: { a: '#e5484d', b: '#f4e8d0', w: '#ffffff', k: '#3b2f2f' },
  trophy: { a: '#ffd34a', b: '#c98a1a', w: '#fff6c8', k: '#3b2f2f' },
  xmastree: { a: '#2f9e4f', b: '#8a5a2b', w: '#ffd34a', c: '#1f7a3a', d: '#e5484d', e: '#4a9bff', k: '#3b2f2f' },
  giftbox: { a: '#e5484d', b: '#ffd34a', w: '#ffffff', c: '#b52a30', k: '#3b2f2f' },
  rudolf: { a: '#a0643a', b: '#e8d2a0', w: '#ff3b3b', c: '#6b4226', d: '#ffd34a', e: '#ffffff', f: '#e5484d', g: '#ff9a9a', k: '#3b2f2f' },
  santaclaus: { a: '#e5484d', b: '#ffd2a8', w: '#ffffff', c: '#8a5a2b', d: '#ffd34a', k: '#3b2f2f' },
  xmassnowman: { a: '#ffffff', b: '#e5484d', w: '#ff9b2e', c: '#cfe3f5', d: '#2f9e4f', k: '#3b2f2f' },
  crystalball: { a: '#8a7bff', b: '#c9b8ff', w: '#ffffff', k: '#3b2f2f' },
};

/** 2장짜리 움직임: 0 과 1 을 번갈아 보여 준다(소품이 조금씩 움직인다). */
type Draw = (g: Grid, phase: 0 | 1) => void;

const DRAW: Record<Exclude<Prop, 'none'>, Draw> = {
  // 공: 둥근 모양과 살짝 찌그러진 모양이 번갈아(튀는 느낌), 줄무늬가 돈다
  ball: (g, ph) => {
    if (ph === 0) {
      ellipse(g, 7, 7, 6, 6, 'a');
      rect(g, 1, 6, 13, 2, 'w');
      rect(g, 4, 2, 3, 2, 'w');
      px(g, 4, 4, 'w');
      rect(g, 9, 10, 3, 2, 'b');
    } else {
      ellipse(g, 7, 8, 7, 5, 'a');
      rect(g, 0, 7, 15, 2, 'w');
      rect(g, 3, 4, 3, 2, 'w');
      rect(g, 9, 10, 3, 1, 'b');
    }
  },
  // 뼈다귀: 한쪽 끝이 까딱까딱
  bone: (g, ph) => {
    const l = ph === 0 ? 0 : 1;
    const r = ph === 0 ? 1 : 0;
    rect(g, 3, 5 + (l + r) / 2, 10, 4, 'a');
    ellipse(g, 3, 4 + l, 2.2, 2.2, 'a');
    ellipse(g, 3, 9 + l, 2.2, 2.2, 'a');
    ellipse(g, 12, 4 + r, 2.2, 2.2, 'a');
    ellipse(g, 12, 9 + r, 2.2, 2.2, 'a');
    rect(g, 4, 8 + (l + r) / 2, 8, 1, 'b');
    px(g, 2, 3 + l, 'w');
  },
  // 생선: 몸 왼쪽이 머리, 꼬리가 좌우로 살랑살랑
  fish: (g, ph) => {
    ellipse(g, 6, 8, 6, 4, 'a');
    rect(g, 2, 9, 9, 2, 'b'); // 배
    // 등지느러미
    rect(g, 5, 3, 4, 1, 'a');
    rect(g, 6, 2, 2, 1, 'a');
    // 꼬리(위아래로 흔들린다)
    const t = ph === 0 ? 0 : 1;
    rect(g, 11, 6 + t, 2, 5, 'a');
    rect(g, 13, 4 + t, 2, 9, 'a');
    px(g, 14, 3 + t, 'a');
    px(g, 14, 13 + t, 'a');
    // 비늘 줄무늬와 아가미, 눈
    rect(g, 7, 6, 1, 5, 'b');
    rect(g, 9, 6, 1, 5, 'b');
    rect(g, 4, 6, 1, 4, 'k');
    px(g, 2, 7, 'w');
    px(g, 2, 8, 'k');
  },
  // 풍선: 줄이 이리저리 흔들린다
  balloon: (g, ph) => {
    const sway = ph === 0 ? 0 : 1;
    ellipse(g, 7, 5, 5, 5.5, 'a');
    rect(g, 3, 3, 2, 3, 'w');
    px(g, 4, 6, 'w');
    rect(g, 9, 7, 3, 2, 'b');
    rect(g, 6, 10, 3, 2, 'a'); // 매듭
    line(g, 7, 12, 7 + sway, 15, 'b');
  },
  // 꽃 화분: 꽃이 바람에 살랑
  pot: (g, ph) => {
    const sw = ph === 0 ? 0 : 1;
    rect(g, 3, 9, 9, 6, 'a');
    rect(g, 2, 8, 11, 2, 'a');
    rect(g, 3, 12, 9, 1, 'b'); // 화분 띠(진한 색 대신 풀색 줄)
    line(g, 7, 8, 7 + sw, 4, 'b'); // 줄기
    ellipse(g, 4, 6, 2, 1, 'b'); // 잎
    ellipse(g, 11, 6, 2, 1, 'b');
    // 꽃(분홍 잎 + 흰 가운데)
    const fx = 7 + sw;
    rect(g, fx - 2, 1, 5, 3, 'w');
    rect(g, fx - 1, 0, 3, 5, 'w');
    px(g, fx, 2, 'b');
  },
  // 나비: 날개를 폈다 접었다
  butterfly: (g, ph) => {
    if (ph === 0) {
      ellipse(g, 3.5, 5, 3.5, 3.5, 'a');
      ellipse(g, 11.5, 5, 3.5, 3.5, 'a');
      ellipse(g, 4.5, 10, 2.5, 2.5, 'b');
      ellipse(g, 10.5, 10, 2.5, 2.5, 'b');
      px(g, 3, 4, 'w');
      px(g, 12, 4, 'w');
    } else {
      ellipse(g, 5.5, 6, 2, 4, 'a');
      ellipse(g, 9.5, 6, 2, 4, 'a');
      ellipse(g, 6, 10, 1.5, 2, 'b');
      ellipse(g, 9, 10, 1.5, 2, 'b');
      px(g, 5, 4, 'w');
    }
    rect(g, 7, 3, 2, 9, 'k'); // 몸
    px(g, 6, 2, 'k');
    px(g, 9, 2, 'k'); // 더듬이
  },
  // 등불: 불빛이 일렁인다
  lantern: (g, ph) => {
    rect(g, 6, 0, 4, 2, 'a');
    rect(g, 3, 2, 10, 2, 'a');
    rect(g, 3, 4, 10, 9, 'a');
    rect(g, 4, 5, 8, 7, 'b');
    if (ph === 0) rect(g, 5, 6, 6, 5, 'w');
    else rect(g, 6, 7, 4, 4, 'w');
    rect(g, 3, 13, 10, 2, 'a');
    px(g, 7, 15, 'a');
    px(g, 8, 15, 'a');
    if (ph === 1) {
      px(g, 2, 1, 'b');
      px(g, 13, 2, 'b');
    }
  },
  // 용의 알: 좌우로 흔들린다(속에서 무언가 움직이는 듯)
  dragonegg: (g, ph) => {
    const o = ph === 0 ? 0 : 1;
    ellipse(g, 7 + o, 8, 5.5, 7, 'a');
    // 금빛 지그재그 띠
    for (let x = 2; x <= 12; x++) px(g, x + o, 8 + (x % 2), 'b');
    for (let x = 2; x <= 12; x++) px(g, x + o, 12 - (x % 2), 'b');
    // 점무늬와 하이라이트
    rect(g, 4 + o, 2, 3, 2, 'w');
    px(g, 4 + o, 4, 'w');
    px(g, 9 + o, 5, 'b');
    px(g, 6 + o, 14, 'b');
    if (ph === 1) {
      px(g, 8 + o, 6, 'b');
      px(g, 9 + o, 6, 'b');
    }
  },
  // 털실뭉치: 실 끝이 꼬물꼬물
  yarn: (g, ph) => {
    ellipse(g, 6, 7, 5.5, 5.5, 'a');
    line(g, 2, 5, 10, 3, 'b');
    line(g, 1, 8, 11, 6, 'b');
    line(g, 2, 11, 10, 10, 'b');
    line(g, 4, 2, 7, 12, 'w');
    // 풀려 나온 실
    const t = ph === 0 ? 0 : 1;
    line(g, 10, 11, 12, 12 + t, 'a');
    line(g, 12, 12 + t, 14, 11 - t, 'a');
  },
  // 연: 꼬리가 바람에 펄럭
  kite: (g, ph) => {
    triangle(g, 7, 0, 1, 5, 13, 5, 'a');
    triangle(g, 1, 5, 13, 5, 7, 11, 'b');
    line(g, 7, 0, 7, 11, 'w');
    line(g, 1, 5, 13, 5, 'w');
    const s = ph === 0 ? 0 : 1;
    line(g, 7, 11, 6 + s, 13, 'w');
    rect(g, 5 + s, 13, 2, 1, 'a');
    line(g, 6 + s, 14, 8 - s, 15, 'w');
  },
  // 눈사람: 팔이 까딱
  snowman: (g, ph) => {
    ellipse(g, 7, 11, 5, 4.5, 'a');
    ellipse(g, 7, 5, 3.6, 3.6, 'a');
    rect(g, 4, 8, 7, 1, 'w'); // 목도리
    rect(g, 9, 9, 2, 3, 'w');
    px(g, 6, 4, 'k');
    px(g, 9, 4, 'k');
    px(g, 7, 6, 'b');
    px(g, 8, 6, 'b');
    rect(g, 5, 11, 1, 1, 'k');
    rect(g, 5, 13, 1, 1, 'k');
    // 나뭇가지 팔
    const a = ph === 0 ? 0 : 1;
    line(g, 2, 10 - a, 0, 8 - a, 'k');
    line(g, 12, 10 + a, 14, 8 + a, 'k');
  },
  // 구름: 빗방울이 떨어지고 번개가 깜빡
  cloud: (g, ph) => {
    ellipse(g, 4, 5, 3, 3, 'a');
    ellipse(g, 8, 4, 4, 4, 'a');
    ellipse(g, 12, 5.5, 3, 3, 'a');
    rect(g, 3, 5, 11, 3, 'a');
    const d = ph === 0 ? 0 : 2;
    rect(g, 4, 10 + d, 1, 2, 'b');
    rect(g, 8, 11 - d + 2, 1, 2, 'b');
    rect(g, 12, 10 + d, 1, 2, 'b');
    if (ph === 1) px(g, 8, 9, 'w');
  },
  // 막대사탕: 소용돌이 무늬 사탕이 살짝 기울었다 돌아온다
  lollipop: (g, ph) => {
    const t = ph === 0 ? 0 : 1;
    rect(g, 7, 9, 2, 6, 'w'); // 막대
    ellipse(g, 7 + t, 5, 5, 5, 'a');
    ellipse(g, 7 + t, 5, 3.2, 3.2, 'b');
    ellipse(g, 7 + t, 5, 1.4, 1.4, 'a');
    px(g, 4 + t, 3, 'w');
  },
  // 우산: 우산살 사이로 방울이 또르르(우산이 좌우로 살랑)
  umbrella: (g, ph) => {
    const s = ph === 0 ? 0 : 1;
    ellipse(g, 7 + s, 5, 7, 5, 'a');
    rect(g, 0 + s, 5, 15, 5, 'a');
    rect(g, 4 + s, 1, 1, 8, 'b');
    rect(g, 9 + s, 1, 1, 8, 'b');
    rect(g, 7 + s, 0, 1, 1, 'b');
    line(g, 7 + s, 9, 7 + s, 14, 'k');
    px(g, 6 + s, 14, 'k');
    px(g, 5 + s, 13, 'k');
  },
  // 버섯: 갓의 하얀 점이 반짝
  mushroom: (g, ph) => {
    ellipse(g, 7, 6, 7, 5, 'a');
    rect(g, 0, 6, 15, 3, 'a');
    rect(g, 5, 9, 5, 6, 'b'); // 대
    rect(g, 3, 3, 3, 2, 'w');
    rect(g, 9, 2, 3, 3, 'w');
    rect(g, 11, 6, 2, 2, 'w');
    if (ph === 1) px(g, 7, 2, 'w');
  },
  // 트로피: 금빛이 반짝
  trophy: (g, ph) => {
    rect(g, 3, 1, 9, 6, 'a'); // 잔
    ellipse(g, 7, 7, 4.5, 3, 'a');
    rect(g, 0, 2, 3, 3, 'a'); // 손잡이
    rect(g, 12, 2, 3, 3, 'a');
    rect(g, 6, 9, 3, 3, 'b'); // 기둥
    rect(g, 3, 12, 9, 3, 'b'); // 받침
    rect(g, 4, 2, 2, 4, 'w');
    if (ph === 1) {
      px(g, 2, 0, 'w');
      px(g, 13, 7, 'w');
    }
  },
  // 크리스마스 트리: 세 겹 가지, 꼭대기 별, 알록달록한 장식 불빛이 돌아가며 반짝
  xmastree: (g, ph) => {
    px(g, 7, 0, 'w'); // 별
    rect(g, 6, 1, 3, 1, 'w');
    px(g, 7, 2, 'w');
    triangle(g, 7.5, 3, 4, 6.5, 11, 6.5, 'a');
    triangle(g, 7.5, 4.5, 2.5, 10, 12.5, 10, 'a');
    triangle(g, 7.5, 7.5, 0.5, 13, 14.5, 13, 'a');
    rect(g, 5, 6, 5, 1, 'c'); // 가지 아랫면 그늘
    rect(g, 3, 9, 9, 1, 'c');
    rect(g, 1, 12, 13, 1, 'c');
    rect(g, 6, 13, 3, 2, 'b'); // 기둥
    const lights: [number, number][] = [[8, 5], [5, 8], [10, 8], [3, 11], [7, 11], [12, 11]];
    const colors = ['d', 'w', 'e'];
    lights.forEach(([x, y], n) => px(g, x, y, colors[(n + ph) % 3]!));
  },
  // 선물 상자: 큰 리본, 그늘, 뚜껑이 들썩이며 반짝
  giftbox: (g, ph) => {
    const t = ph === 0 ? 0 : 1;
    rect(g, 2, 9, 11, 6, 'a'); // 몸통
    rect(g, 2, 13, 11, 2, 'c');
    rect(g, 1, 6 - t, 13, 3, 'a'); // 뚜껑
    rect(g, 1, 8 - t, 13, 1, 'c');
    rect(g, 6, 6 - t, 3, 3, 'b'); // 세로 리본
    rect(g, 6, 9, 3, 6, 'b');
    ellipse(g, 4.5, 4.2 - t, 2.4, 1.9, 'b'); // 리본 고리
    ellipse(g, 10.5, 4.2 - t, 2.4, 1.9, 'b');
    rect(g, 6, 4 - t, 3, 3, 'b'); // 매듭
    px(g, 3, 7 - t, 'w');
    px(g, 3, 10, 'w');
    if (ph === 1) {
      px(g, 14, 3, 'w');
      px(g, 13, 2, 'w');
      px(g, 14, 2, 'w');
      px(g, 1, 3, 'w');
    }
  },
  // 루돌프: 뿔, 방울 목도리, 코가 깜빡(1 단계에서 환하게 빛난다)
  rudolf: (g, ph) => {
    line(g, 4, 3, 3, 0, 'c'); // 뿔
    line(g, 3.5, 1.5, 1.5, 1, 'c');
    line(g, 11, 3, 12, 0, 'c');
    line(g, 11.5, 1.5, 13.5, 1, 'c');
    rect(g, 2, 4, 2, 2, 'a'); // 귀
    rect(g, 12, 4, 2, 2, 'a');
    ellipse(g, 7.5, 6, 3.8, 3.2, 'a'); // 머리
    px(g, 6, 5, 'k');
    px(g, 9, 5, 'k');
    ellipse(g, 7.5, 8.2, 2.3, 1.4, 'b'); // 주둥이
    rect(g, 7, 7, 2, 2, ph === 0 ? 'w' : 'g'); // 코
    px(g, 7, 7, 'e');
    ellipse(g, 7.5, 12, 4.6, 2.6, 'a'); // 몸
    rect(g, 5, 12, 5, 2, 'b');
    rect(g, 4, 9, 8, 1, 'f'); // 목도리
    px(g, 7, 10, 'd'); // 방울
    rect(g, 3, 13, 2, 2, 'c'); // 발굽
    rect(g, 11, 13, 2, 2, 'c');
    if (ph === 1) {
      px(g, 5, 7, 'g');
      px(g, 10, 7, 'g');
    }
  },
  // 산타 할아버지: 모자 방울과 함께 한 팔을 흔들고, 허리띠 버클이 반짝
  santaclaus: (g, ph) => {
    triangle(g, 7.5, 1, 4.5, 4.5, 10.5, 4.5, 'a'); // 모자
    rect(g, ph === 0 ? 10 : 9, ph === 0 ? 2 : 3, 2, 2, 'w'); // 방울
    rect(g, 4, 4, 7, 1, 'w'); // 털단
    rect(g, 5, 5, 5, 2, 'b'); // 얼굴
    px(g, 6, 5, 'k');
    px(g, 9, 5, 'k');
    ellipse(g, 7.5, 8, 3.2, 2, 'w'); // 수염
    rect(g, 4, 9, 7, 4, 'a'); // 몸
    rect(g, 4, 11, 7, 1, 'k'); // 허리띠
    px(g, 7, 11, 'd');
    rect(g, 2, 10, 2, 3, 'a'); // 한쪽 팔
    px(g, 2, 13, 'w');
    px(g, 3, 13, 'w');
    rect(g, 11, ph === 0 ? 10 : 8, 2, 3, 'a'); // 흔드는 팔
    rect(g, 11, ph === 0 ? 13 : 7, 2, 1, 'w'); // 장갑
    rect(g, 4, 13, 3, 2, 'k'); // 장화
    rect(g, 8, 13, 3, 2, 'k');
    ellipse(g, 0.6, 12, 1.3, 2, 'c'); // 선물 자루
  },
  // 크리스마스 눈사람: 산타 모자, 줄무늬 목도리, 단추, 팔이 까딱
  xmassnowman: (g, ph) => {
    ellipse(g, 7, 11, 5, 4.2, 'a');
    ellipse(g, 7, 5.5, 3.4, 3.2, 'a');
    rect(g, 10, 11, 2, 3, 'c'); // 그늘
    triangle(g, 7.5, 0, 4.5, 3.3, 10.5, 3.3, 'b'); // 모자
    px(g, 7, 0, 'a');
    px(g, 8, 0, 'a');
    for (let x = 4; x <= 10; x++) px(g, x, 8, x % 2 === 0 ? 'b' : 'd'); // 목도리
    rect(g, 9, 9, 2, 3, 'b');
    px(g, 9, 10, 'd');
    px(g, 6, 5, 'k');
    px(g, 8, 5, 'k');
    px(g, 7, 6, 'w');
    px(g, 8, 6, 'w');
    px(g, 7, 11, 'k');
    px(g, 7, 13, 'k');
    const a = ph === 0 ? 0 : 1;
    line(g, 2, 10 - a, 0, 8 - a, 'k');
    line(g, 12, 10 + a, 14, 8 + a, 'k');
  },
  // 수정 구슬: 안에서 별이 일렁인다
  crystalball: (g, ph) => {
    ellipse(g, 7, 6, 6, 6, 'a');
    ellipse(g, 7, 6, 4, 4, 'b');
    rect(g, 3, 2, 2, 2, 'w');
    rect(g, 4, 12, 7, 3, 'b'); // 받침
    rect(g, 3, 14, 9, 1, 'a');
    if (ph === 0) {
      px(g, 6, 6, 'w');
      px(g, 9, 5, 'w');
    } else {
      px(g, 7, 7, 'w');
      px(g, 5, 5, 'w');
      px(g, 9, 7, 'w');
    }
  },
};


const cache = new Map<Prop, string[][]>();

/**
 * 소품 그림(문자 그림) 두 장: [0, 1]. 두 장은 같은 크기·같은 자리로 잘려 있어서 번갈아 그려도 흔들리지 않는다.
 * none 이면 빈 배열.
 */
export function propFrames(prop: Prop): string[][] {
  if (prop === 'none') return [];
  const hit = cache.get(prop);
  if (hit) return hit;
  const frames = ([0, 1] as const).map((ph) => {
    const g = blank();
    DRAW[prop](g, ph);
    return outline(g, 'k');
  });
  let x0 = 99;
  let x1 = -1;
  let y0 = 99;
  let y1 = -1;
  for (const rows of frames) {
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === '.') return;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      });
    });
  }
  const cropped = frames.map((rows) => rows.slice(y0, y1 + 1).map((r) => r.slice(x0, x1 + 1)));
  cache.set(prop, cropped);
  return cropped;
}

/** 첫 장(정지 그림: 옷장·경매장 미리보기용). none 이면 빈 배열. */
export const propRows = (prop: Prop): string[] => propFrames(prop)[0] ?? [];
