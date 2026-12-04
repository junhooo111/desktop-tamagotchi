/** 연못 물 창의 그림: 반투명 물 몸통, 출렁이는 수면선, 떠오르는 방울, 일렁이는 빛줄기. */
import { WATER_ALPHA, WATER_RGB, WAVE_PAD, waveHeight } from '../shared/water.js';

/** 오르내리는 방울의 수와 크기 */
const BUBBLES = 14;

/** 가로 위치·속도·크기가 방울 번호로 정해지는 방울(상태를 따로 저장하지 않아도 시간만으로 그려진다) */
function bubble(i: number, now: number, width: number, depth: number): { x: number; y: number; r: number; a: number } {
  const seed = Math.sin(i * 91.7) * 43758.5453;
  const rnd = seed - Math.floor(seed);
  const period = 5_000 + rnd * 5_000;
  const t = ((now + rnd * period) % period) / period; // 0(바닥) → 1(수면)
  return { x: (rnd * 977) % width + Math.sin(now / 700 + i) * 3, y: depth * (1 - t), r: 1 + Math.floor(rnd * 3), a: Math.sin(Math.PI * t) * 0.55 };
}

/**
 * 연못 하나를 그린다. 캔버스 맨 위 WAVE_PAD 줄은 수면 위로 출렁이는 물결 몫이고, 그 아래가 물이다.
 * @param width 연못 너비(px)  @param depth 연못 깊이(px, 수면에서 바닥까지)
 */
export function drawWater(ctx: CanvasRenderingContext2D, width: number, depth: number, now: number): void {
  ctx.clearRect(0, 0, width, depth + WAVE_PAD);
  const surface = WAVE_PAD;
  // 몸통: 수면에서 바닥으로 갈수록 진해진다(펫 창의 덧칠과 같은 색·투명도)
  const grad = ctx.createLinearGradient(0, surface, 0, surface + depth);
  grad.addColorStop(0, `rgba(${WATER_RGB}, ${WATER_ALPHA.top})`);
  grad.addColorStop(1, `rgba(${WATER_RGB}, ${WATER_ALPHA.bottom})`);
  ctx.fillStyle = grad;
  for (let x = 0; x < width; x += 4) {
    const top = surface + waveHeight(x, now);
    ctx.fillRect(x, top, 4, surface + depth - top);
  }
  // 일렁이는 빛줄기(물속으로 비쳐 드는 빛)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  for (let k = 0; k < Math.ceil(width / 90); k++) {
    const x = k * 90 + Math.sin(now / 1900 + k * 1.7) * 18;
    ctx.beginPath();
    ctx.moveTo(x, surface);
    ctx.lineTo(x + 26, surface);
    ctx.lineTo(x + 6 + Math.sin(now / 1500 + k) * 10, surface + depth);
    ctx.lineTo(x - 22, surface + depth);
    ctx.closePath();
    ctx.fill();
  }
  // 방울
  for (let i = 0; i < BUBBLES; i++) {
    const b = bubble(i, now, width, depth);
    ctx.strokeStyle = `rgba(255, 255, 255, ${b.a})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(b.x, surface + b.y, b.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // 밝은 수면선
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (let x = 0; x < width; x += 4) ctx.fillRect(x, Math.round(surface + waveHeight(x, now)) - 1, 4, 2);
}
