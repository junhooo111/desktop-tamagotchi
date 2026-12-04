/**
 * 새(병아리·오리)를 그리는 뼈대. 둥글고 통통한 몸, 날개, 부리, 가는 다리.
 * 좌표는 네발 동물과 같은 "성체 설계 공간"(32x32, 오른쪽을 봄, 발바닥 줄 = 30)이고 새끼는 줄여서 그린다.
 */
import { blank, ellipse, line, markEllipse, part, px, rect, shiftWithoutCrop, toRows, triangle, type Grid } from '../pixel.js';
import { drawBackWings, drawHeadAccessory, wingKind, type Accessory } from './accessory.js';
import { drawNeckAccessory, type Neck } from './extras.js';
import { drawHangArms } from './hang-arms.js';
import { SHADE, type ArtStage, type EyePose, type Look, type Pose } from './types.js';

export interface BirdSpec {
  look: Look;
  kind: 'chick' | 'duck';
  /** 머리 위 솜털(깃). 없으면 병아리만 있다. 펭귄은 병아리 뼈대를 쓰되 솜털이 없다. */
  tuft?: boolean;
  /** 꾸미기 장식(리본·안경·왕관·날개) */
  accessory?: Accessory;
  /** 목 장식(스카프·목걸이 …) */
  neck?: Neck;
  /** 몸에 달린 날개(전설 단계). 꾸미기 날개를 달면 그쪽이 우선한다. */
  bodyWings?: boolean;
  /** 머리(와 머리깃)를 털과 다른 색(look.head)으로 칠한다(앵무새의 붉은 머리). 오리는 늘 그렇다. */
  coloredHead?: boolean;
  /** 공작의 펼친 꼬리 부채(눈 무늬가 있다) */
  fan?: boolean;
  /** 부리 모양: long 은 길고 끝이 굽은 부리(앨버트로스), pouch 는 아래에 주머니가 달린 큰 부리(펠리컨) */
  bill?: 'long' | 'pouch';
  /** 길게 휘날리는 꼬리 깃 셋(주작) */
  plume?: boolean;
}

const hasTuft = (spec: BirdSpec): boolean => spec.tuft ?? spec.kind === 'chick';

export type BirdShape = 'stand' | 'sit' | 'lie' | 'curl' | 'hang';

const GROUND = 30;
const CX = 16;

interface Rig {
  spec: BirdSpec;
  baby: boolean;
  size: number;
  headMod: number;
  X(x: number): number;
  Y(y: number): number;
}

function makeRig(spec: BirdSpec, stage: ArtStage): Rig {
  const baby = stage === 'baby';
  const size = baby ? 0.66 : 1;
  return {
    spec,
    baby,
    size,
    headMod: baby ? 1.18 : 1,
    X: (x) => CX + (x - CX) * size,
    Y: (y) => GROUND - (GROUND - y) * size,
  };
}

const lowered = (r: Rig, oy: number, ox = 0): Rig => ({ ...r, X: (x) => r.X(x) + ox, Y: (y) => r.Y(y) + oy });

/** 머리 색 문자: 오리는 초록 머리('g'), 병아리는 털색('f') */
const headChar = (r: Rig): string => (r.spec.kind === 'duck' || r.spec.coloredHead ? 'g' : 'f');

function drawEye(g: Grid, ex0: number, ey0: number, kind: EyePose): void {
  // 눈은 2칸 격자에 맞춘다(그림을 16칸 굵기로 뭉칠 때 눈이 한 덩어리로 남도록)
  const ex = ex0 - (ex0 & 1);
  const ey = ey0 - (ey0 & 1);
  switch (kind) {
    // 반짝임 없는 까만 콩 눈(세세하게 그리면 오히려 덜 귀여웠다)
    case 'open':
      rect(g, ex, ey + 1, 2, 2, 'e');
      break;
    case 'wide':
      rect(g, ex - 1, ey, 3, 4, 'e');
      break;
    case 'closed':
      rect(g, ex, ey + 2, 3, 1, 'e');
      px(g, ex, ey + 1, 'e');
      px(g, ex + 2, ey + 1, 'e');
      break;
    case 'happy':
      px(g, ex, ey + 3, 'e');
      px(g, ex + 1, ey + 2, 'e');
      px(g, ex + 2, ey + 3, 'e');
      break;
    case 'sleepy':
      rect(g, ex, ey + 1, 3, 1, 'e');
      rect(g, ex, ey + 2, 3, 2, 'e');
      break;
    case 'dizzy':
      px(g, ex, ey + 1, 'e');
      px(g, ex + 1, ey + 2, 'e');
      px(g, ex + 2, ey + 3, 'e');
      px(g, ex + 2, ey + 1, 'e');
      px(g, ex, ey + 3, 'e');
      break;
  }
}

/** 부리: 닫힌 부리 하나 또는, 벌린 부리 둘(사이에 혀). 오리는 넓적하다. */
function drawBeak(g: Grid, r: Rig, bx: number, by: number, open: boolean): void {
  const wide = r.spec.kind === 'duck';
  const bill = r.spec.bill;
  const grow = bill === 'pouch' ? 2.4 : bill === 'long' ? 1.7 : 1;
  const len = (wide ? 5 : 4) * Math.max(r.size, 0.85) * grow;
  const hgt = (wide ? 4 : 3.6) * Math.max(r.size, 0.85) * (bill === 'pouch' ? 0.7 : 1);
  if (bill === 'pouch') {
    // 펠리컨: 길고 납작한 윗부리 + 그 아래로 불룩 늘어진 턱 주머니(입을 벌리면 주머니가 더 벌어진다)
    const drop = open ? 3.4 : 2.2;
    part(g, (t) => ellipse(t, bx + len * 0.42, by + hgt * 0.55 + drop * 0.5, len * 0.46, hgt * 0.5 + drop, 'P'), { outline: 'k' });
    part(g, (t) => triangle(t, bx, by - hgt / 2, bx, by + hgt / 2, bx + len, by + hgt * 0.1, 'p'), { outline: 'k', shade: SHADE });
    return;
  }
  if (!open) {
    part(g, (t) => triangle(t, bx, by - hgt / 2, bx, by + hgt / 2, bx + len, by + hgt * 0.15, 'p'), { outline: 'k', shade: SHADE });
    // 앨버트로스의 끝이 굽은 부리
    if (bill === 'long') part(g, (t) => rect(t, bx + len - 1, by + hgt * 0.15, 2, 2, 'p'), { outline: 'k' });
    return;
  }
  part(g, (t) => triangle(t, bx, by - hgt / 2 - 0.4, bx, by + 0.4, bx + len, by - hgt * 0.1, 'p'), { outline: 'k', shade: SHADE });
  part(g, (t) => triangle(t, bx, by + 1.6, bx, by + hgt / 2 + 1.8, bx + len * 0.8, by + 2.4, 'P'), { outline: 'k' });
  px(g, bx + 1, by + 1, 't');
}

function drawLegs(g: Grid, r: Rig, pose: Pose, hidden: boolean): void {
  if (hidden) return;
  const pairs = [
    [pose.legs.bn, 12.2],
    [pose.legs.fn, 17.4],
  ] as const;
  for (const [l, x] of pairs) {
    const lx = Math.round(r.X(x) + l.dx * r.size);
    const top = Math.round(r.Y(26.5) + pose.crouch * r.size);
    const bottom = GROUND - Math.round(l.lift * r.size);
    part(
      g,
      (t) => {
        rect(t, lx, top, 2, Math.max(1, bottom - top + 1), 'p');
        rect(t, lx - 1, bottom, 5, 1, 'p'); // 발가락
      },
      { outline: 'k' },
    );
  }
}

function drawWing(g: Grid, r: Rig, pose: Pose, cx: number, cy: number): void {
  const w = pose.wing;
  part(
    g,
    (t) => {
      if (w <= 0) {
        ellipse(t, cx, cy, (r.spec.kind === 'duck' ? 5.4 : 4.6) * r.size, 3.5 * r.size, 'a');
      } else {
        // 날개를 위로 들어 올린다: 어깨에서 위·뒤쪽으로 뻗는 굵은 선
        const reach = w >= 2 ? 11 : 6;
        line(t, cx + 2 * r.size, cy - 1 * r.size, cx - 4 * r.size, cy - reach * r.size, 'a', 4.6 * r.size);
        ellipse(t, cx - 4 * r.size, cy - reach * r.size, 2.4 * r.size, 2.8 * r.size, 'a');
      }
    },
    { outline: 'k', shade: SHADE },
  );
}

function drawFace(g: Grid, r: Rig, pose: Pose, head: { cx: number; cy: number; rx: number; ry: number }): void {
  const ex = Math.round(head.cx + head.rx * 0.22);
  const ey = Math.round(head.cy - head.ry * 0.25);
  drawEye(g, ex, ey, pose.eyes);
  drawBeak(g, r, Math.round(head.cx + head.rx * 0.96), Math.round(head.cy + head.ry * 0.12), pose.mouth === 'open' || pose.mouth === 'chew');
  drawNeckAccessory(g, r.spec.neck, head);
  drawHeadAccessory(g, r.spec.accessory, head, [{ x: ex, y: ey }]);
}

function drawHead(g: Grid, r: Rig, pose: Pose): { cx: number; cy: number; rx: number; ry: number } {
  const k = r.size * r.headMod;
  const head = { cx: r.X(20.6) + pose.headDx * r.size, cy: r.Y(14.2) + pose.headDy * r.size, rx: 6.9 * k, ry: 6.3 * k };
  // 오리: 머리와 몸을 잇는 목
  if (r.spec.kind === 'duck') {
    part(g, (t) => ellipse(t, head.cx - 1.5 * k, head.cy + 4.4 * k, 4.4 * k, 4.6 * k, 'g'), { outline: 'k', shade: SHADE });
  }
  const hc = headChar(r);
  part(
    g,
    (t) => {
      ellipse(t, head.cx, head.cy, head.rx, head.ry, hc);
      if (r.spec.kind === 'chick') {
        markEllipse(t, head.cx + head.rx * 0.2, head.cy + head.ry * 0.55, head.rx * 0.7, head.ry * 0.4, 'b');
      }
    },
    { outline: 'k', shade: SHADE },
  );
  // 병아리: 머리 위 솜털
  if (hasTuft(r.spec)) {
    for (const [dx, h] of [[0.4, 4]] as const) {
      part(g, (t) => triangle(t, head.cx + dx * k - 1.4, head.cy - head.ry + 1.4, head.cx + dx * k + 1.4, head.cy - head.ry + 1.4, head.cx + dx * k, head.cy - head.ry - h * k + 1, headChar(r)), { outline: 'k', shade: SHADE });
    }
    // 솜털이 머리와 이어지도록 머리 윗선을 다시 채운다
    part(g, (t) => ellipse(t, head.cx, head.cy, head.rx, head.ry, headChar(r)), { outline: null, shade: SHADE });
  }
  drawFace(g, r, pose, head);
  return head;
}

function drawBody(g: Grid, r: Rig, cx: number, cy: number, rx: number, ry: number): void {
  part(
    g,
    (t) => {
      ellipse(t, cx, cy, rx, ry, 'f');
      markEllipse(t, cx + rx * 0.25, cy + ry * 0.6, rx * 0.75, ry * 0.5, 'b');
    },
    { outline: 'k', shade: SHADE },
  );
  void r;
}

/** 공작의 꼬리 부채: 몸 뒤에서 위로 활짝 펼쳐진 큰 부채에 눈 무늬(금빛 점 + 어두운 점)가 둥글게 박힌다. scale 이 작으면 접어 둔 모습. */
function drawFan(g: Grid, r: Rig, cx: number, cy: number, scale: number): void {
  const k = r.size * scale;
  const fx = cx + 4 * k;
  const fy = cy - 5.8 * k;
  const frx = 8.4 * k;
  const fry = 9.6 * k;
  part(g, (t) => ellipse(t, fx, fy, frx, fry, 'b'), { outline: 'k' });
  const ring = (rr: number, from: number, to: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const a = ((from + ((to - from) * i) / Math.max(1, n - 1)) * Math.PI) / 180;
      const x = fx + Math.cos(a) * frx * rr;
      const y = fy - Math.sin(a) * fry * rr;
      rect(g, x - 1, y - 1, 3, 3, 'p');
      px(g, x, y, 'A');
    }
  };
  if (scale >= 0.8) {
    ring(0.78, 60, 200, 5);
    ring(0.42, 100, 190, 3);
  } else {
    ring(0.6, 100, 190, 3);
  }
}

function drawTail(g: Grid, r: Rig, cx: number, cy: number, up: number, fan = 1): void {
  const k = r.size;
  const duck = r.spec.kind === 'duck';
  if (r.spec.fan) {
    drawFan(g, r, cx, cy, fan);
    return;
  }
  if (r.spec.plume) {
    // 꼬리 깃: 몸 뒤에서 부채꼴로 길게 뻗고, 끝이 금빛으로 물든다
    const pk = r.size * Math.max(0.6, fan);
    const feathers: [number, number][] = [
      [-5, -9 - up],
      [-1, -11.5 - up],
      [-8, -3.8],
    ];
    for (const [dx, dy] of feathers) {
      const ex = cx + dx * pk;
      const ey = cy + dy * pk;
      part(g, (t) => line(t, cx + 1.5 * pk, cy + 0.4 * pk, ex, ey, 'a', 3.2 * pk), { outline: 'k', shade: SHADE });
      line(g, cx + 0.5 * pk, cy + 0.4 * pk, ex + 1.2 * pk, ey, 'f', 1.4 * pk);
      rect(g, ex - 1, ey - 1.4, 3 * pk, 3 * pk, 'b');
    }
    return;
  }
  part(
    g,
    (t) => {
      if (duck) triangle(t, cx + 2 * k, cy - 1.8 * k, cx + 2 * k, cy + 4.6 * k, cx - 3.6 * k, cy - (2.6 + up) * k, 'f');
      else triangle(t, cx + 2 * k, cy - 1.2 * k, cx + 2 * k, cy + 4.4 * k, cx - 3.4 * k, cy - (1.2 + up) * k, 'f');
    },
    { outline: 'k', shade: SHADE },
  );
}

/** 새의 몸 날개는 머리 옆으로 솟지 않게 등 뒤로 접힌 모양으로 그린다 */
function birdWing(spec: Parameters<typeof wingKind>[0]): ReturnType<typeof wingKind> {
  const k = wingKind(spec);
  return k === 'natural' ? 'sweep' : k;
}

// ---- 자세 ----

function standing(r: Rig, pose: Pose): Grid {
  const g = blank();
  const rb = lowered(r, pose.crouch * r.size, pose.sway * r.size);
  const duck = r.spec.kind === 'duck';
  drawLegs(g, r, pose, false);
  drawTail(g, rb, rb.X(5.4), rb.Y(duck ? 19.8 : 18.6), pose.tailAngle > 60 ? 2 : 0);
  drawBody(g, rb, rb.X(14.2), rb.Y(21.4), (duck ? 9.8 : 9.2) * r.size * (r.baby ? 0.95 : 1), (duck ? 6.9 : 7.4) * r.size * (r.baby ? 0.95 : 1));
  drawWing(g, rb, pose, rb.X(12.2), rb.Y(21.4));
  drawBackWings(g, birdWing(r.spec), rb.X(11), rb.Y(21.4) - 7 * r.size, r.size);
  drawHead(g, rb, pose);
  return pose.dy === 0 ? g : shiftWithoutCrop(g, 0, pose.dy);
}

/** 앉아서 품는 자세: 다리가 몸에 가려지고 몸이 낮다. */
function sitting(r: Rig, pose: Pose): Grid {
  const g = blank();
  const rb = lowered(r, 0, 0);
  const duck = r.spec.kind === 'duck';
  drawTail(g, rb, rb.X(5.2), rb.Y(24), pose.tailAngle > 60 ? 2 : 0);
  drawBody(g, rb, rb.X(14.4), rb.Y(24.6), (duck ? 10.2 : 9.8) * r.size, (duck ? 5.6 : 6) * r.size);
  drawWing(g, rb, { ...pose, wing: 0 }, rb.X(12.4), rb.Y(24.6));
  drawBackWings(g, birdWing(r.spec), rb.X(11), rb.Y(24.6) - 6 * r.size, r.size);
  // 앉은 자세의 머리는 조금 낮다
  const lowerPose = { ...pose, headDy: pose.headDy + 3 };
  drawHead(g, rb, lowerPose);
  return g;
}

/** 엎드려 자는 자세: 공처럼 둥글게 웅크리고 머리를 몸에 묻는다. */
function lying(r: Rig, pose: Pose): Grid {
  const g = blank();
  const duck = r.spec.kind === 'duck';
  const breath = pose.stretch;
  drawTail(g, r, r.X(5), r.Y(26), 0, 0.5);
  drawBody(g, r, r.X(14.8), r.Y(25.4 - breath * 0.4), (10.2 + breath * 0.4) * r.size, (5.8 + breath * 0.5) * r.size);
  drawWing(g, r, { ...pose, wing: 0 }, r.X(12.6), r.Y(25.2));
  drawBackWings(g, birdWing(r.spec), r.X(11), r.Y(25.4) - 5.5 * r.size, r.size);
  const head = { cx: r.X(22), cy: r.Y(24), rx: 5.4 * r.size * r.headMod, ry: 4.8 * r.size * r.headMod };
  part(g, (t) => ellipse(t, head.cx, head.cy, head.rx, head.ry, headChar(r)), { outline: 'k', shade: SHADE });
  const ex = Math.round(head.cx + head.rx * 0.2);
  drawEye(g, ex, Math.round(head.cy - 1.4), pose.eyes);
  drawBeak(g, r, Math.round(head.cx + head.rx * 0.95), Math.round(head.cy + 0.6), false);
  drawNeckAccessory(g, r.spec.neck, head);
  drawHeadAccessory(g, r.spec.accessory, head, [{ x: ex, y: Math.round(head.cy - 1.4) }]);
  return g;
}

function curled(r: Rig, pose: Pose): Grid {
  const g = blank();
  const duck = r.spec.kind === 'duck';
  drawTail(g, r, r.X(6), r.Y(24), 1, 0.5);
  part(
    g,
    (t) => {
      ellipse(t, r.X(15.4), r.Y(21.6), 9.6 * r.size, 8.6 * r.size, 'f');
      markEllipse(t, r.X(15), r.Y(26), 6 * r.size, 3.4 * r.size, 'b');
    },
    { outline: 'k', shade: SHADE },
  );
  drawWing(g, r, { ...pose, wing: 0 }, r.X(11.8), r.Y(22));
  drawBackWings(g, birdWing(r.spec), r.X(12.5), r.Y(21.6) - 8 * r.size + 2, r.size);
  const head = { cx: r.X(19.8), cy: r.Y(16.4), rx: 6.3 * r.size * r.headMod, ry: 5.7 * r.size * r.headMod };
  part(g, (t) => ellipse(t, head.cx, head.cy, head.rx, head.ry, headChar(r)), { outline: 'k', shade: SHADE });
  drawFace(g, r, { ...pose, mouth: 'none' }, head);
  return g;
}

/** 정면으로 한쪽 날개로 매달린 자세 */
function hanging(r: Rig, pose: Pose): Grid {
  const g = blank();
  const sz = r.size;
  const k = sz * r.headMod;
  const drop = r.baby ? 3 : 0; // 새끼는 몸이 작아서 팔이 보일 만큼 전체를 조금 내린다
  const Yh = (y: number): number => y * sz + drop;
  const hx = CX;
  const hy = Yh(13);
  const hrx = 7.4 * k;
  const hry = 6.6 * k;
  const swing = pose.legs.bf.dx;
  const duck = r.spec.kind === 'duck';

  // 발(대롱대롱)
  for (const sx of [-1, 1]) {
    const dx = sx * 2.6 * sz + (sx < 0 ? swing : -swing) * 0.6;
    part(g, (t) => rect(t, Math.round(hx + dx - 1), Math.round(Yh(27)), 3, 2, 'p'), { outline: 'k' });
  }
  // 몸통
  part(
    g,
    (t) => {
      ellipse(t, hx, Yh(21.6), 6.4 * sz, 6.4 * sz, 'f');
      markEllipse(t, hx, Yh(23), 3.6 * sz, 4.2 * sz, 'b');
    },
    { outline: 'k', shade: SHADE },
  );
  // 두 날개(팔): 만세 하듯 머리 바깥으로 들어 올려 마우스 포인터 양옆을 붙잡는다
  drawHangArms(g, { cx: hx, reach: Math.max(hrx, 6.4 * sz) + 1.8, shoulderY: Yh(18.5), arm: 'a', hand: 'b', scale: sz, sway: swing });
  // 머리
  part(g, (t) => ellipse(t, hx, hy, hrx, hry, headChar(r)), { outline: 'k', shade: SHADE });
  if (hasTuft(r.spec)) {
    for (const dx of [0]) {
      part(g, (t) => triangle(t, hx + dx - 1.2, hy - hry + 1.2, hx + dx + 1.2, hy - hry + 1.2, hx + dx, hy - hry - 2.6, headChar(r)), { outline: null });
    }
  }
  const ey = Math.round(hy - hry * 0.25);
  drawEye(g, hx - 4, ey, pose.eyes);
  drawEye(g, hx + 2, ey, pose.eyes);
  // 정면 부리
  part(g, (t) => ellipse(t, hx, Math.round(hy + hry * 0.3), 2.4 * Math.max(sz, 0.85), 1.6 * Math.max(sz, 0.85), 'p'), { outline: 'k', shade: SHADE });
  drawNeckAccessory(g, r.spec.neck, { cx: hx, cy: hy, rx: hrx, ry: hry });
  drawHeadAccessory(g, r.spec.accessory, { cx: hx, cy: hy, rx: hrx, ry: hry }, [
    { x: hx - 4, y: ey },
    { x: hx + 2, y: ey },
  ]);
  return g;
}

export function renderBirdShape(spec: BirdSpec, stage: ArtStage, shape: BirdShape, pose: Pose): string[] {
  const rig = makeRig(spec, stage);
  const grid =
    shape === 'stand'
      ? standing(rig, pose)
      : shape === 'sit'
        ? sitting(rig, pose)
        : shape === 'lie'
          ? lying(rig, pose)
          : shape === 'curl'
            ? curled(rig, pose)
            : hanging(rig, pose);
  return toRows(grid);
}
