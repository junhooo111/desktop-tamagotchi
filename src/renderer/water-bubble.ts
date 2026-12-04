/** 물에서 사는 동물이 연못을 나서 벽을 타거나 매달릴 때 두르는 물방울. 펫 창 캔버스에 그린다. */
import { WATER_ALPHA, WATER_RGB, waveHeight } from '../shared/water.js';

export interface Figure {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 몸 둘레 여백(그림 칸 수): 물방울은 몸보다 이만큼 크다 */
export const BUBBLE_PAD_CELLS = 4;
/** 물방울 위쪽에서 수면까지(타원 높이 대비). 그 위는 물방울 속 공기라 머리가 물 밖으로 나온다. */
const AIR = 0.28;

/**
 * 몸을 감싼 물방울: 그려 둔 펫 위에 물색을 덧칠하고(source-atop), 물 몸통은 펫 뒤로(destination-over) 깔고, 테두리와 반짝임을 얹는다.
 * 반드시 펫을 그린 직후, 다른 효과(하트·말풍선 등)를 그리기 전에 부른다.
 */
export function drawBubble(ctx: CanvasRenderingContext2D, fig: Figure, pad: number, now: number): void {
  const cx = (fig.x0 + fig.x1) / 2;
  const cy = (fig.y0 + fig.y1) / 2;
  const wobble = 1 + Math.sin(now / 700) * 0.015;
  const rx = ((fig.x1 - fig.x0) / 2 + pad) * wobble;
  const ry = ((fig.y1 - fig.y0) / 2 + pad) / wobble;
  const surface = cy - ry + ry * 2 * AIR;
  const ellipse = (): void => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  };
  const grad = ctx.createLinearGradient(0, surface, 0, cy + ry);
  grad.addColorStop(0, `rgba(${WATER_RGB}, ${WATER_ALPHA.top})`);
  grad.addColorStop(1, `rgba(${WATER_RGB}, ${WATER_ALPHA.bottom})`);
  const fillWater = (): void => {
    ctx.fillStyle = grad;
    for (let x = Math.floor(cx - rx); x < cx + rx; x += 4) {
      const top = surface + waveHeight(x - (cx - rx), now);
      ctx.fillRect(x, top, 4, cy + ry - top);
    }
  };

  ctx.save();
  ellipse();
  ctx.clip();
  ctx.globalCompositeOperation = 'source-atop'; // 펫(이미 그려진 픽셀)에만
  fillWater();
  ctx.globalCompositeOperation = 'destination-over'; // 펫 뒤로 물 몸통
  fillWater();
  ctx.restore();

  ctx.save();
  // 올라오는 방울(몸통 안)
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 5; i++) {
    const period = 2_600 + i * 430;
    const t = ((now + i * 700) % period) / period;
    ctx.strokeStyle = `rgba(255, 255, 255, ${Math.sin(Math.PI * t) * 0.6})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx + Math.sin(i * 2.3 + now / 900) * rx * 0.6, cy + ry - t * (cy + ry - surface), 1.5 + (i % 2), 0, Math.PI * 2);
    ctx.stroke();
  }
  // 밝은 수면선
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (let x = Math.floor(cx - rx); x < cx + rx; x += 4) ctx.fillRect(x, Math.round(surface + waveHeight(x - (cx - rx), now)) - 1, 4, 2);
  ctx.restore();

  // 테두리와 윗면 반짝임
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  ellipse();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 4, ry - 4, 0, Math.PI * 1.1, Math.PI * 1.35);
  ctx.stroke();
  ctx.restore();
}
