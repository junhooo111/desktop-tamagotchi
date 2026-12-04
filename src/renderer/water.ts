/** 연못 물 창: 창 크기를 읽어 물을 계속 그린다(앞뒤로 보낼 데이터는 없다). */
import { WAVE_PAD } from '../shared/water.js';
import { drawWater } from './water-draw.js';

const canvas = document.getElementById('water') as HTMLCanvasElement;
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function fit(): { width: number; depth: number } {
  const width = Math.max(1, window.innerWidth);
  const depth = Math.max(1, window.innerHeight - WAVE_PAD);
  if (canvas.width !== width || canvas.height !== window.innerHeight) {
    canvas.width = width;
    canvas.height = window.innerHeight;
  }
  return { width, depth };
}

function frame(): void {
  const { width, depth } = fit();
  drawWater(ctx, width, depth, reduceMotion ? 0 : Date.now());
  window.setTimeout(() => requestAnimationFrame(frame), 50); // 20fps 면 물결에 충분하다
}
frame();
