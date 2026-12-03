import { describe, expect, it } from 'vitest';
import { quadFrames } from './quad-plan.js';
import { ARCTICFOX, CAT, DOG, FOX, LION, RACCOON, DEER, HORSE, GOAT } from './quad-species.js';

/** 틀(32칸) 가장자리 칸이 윤곽선이 아닌 색이면 그림이 틀 밖으로 나가 잘린 것이다(윤곽선까지 들어오면 괜찮다). */
const solid = (c: string | undefined): boolean => c !== undefined && c !== '.' && c !== 'k';
const clipped = (rows: readonly string[]): boolean => rows[0]!.split('').some(solid) || rows.some((r) => solid(r[0]) || solid(r[r.length - 1]));

describe('뛰기·점프에서 귀·꼬리가 틀 가장자리에 잘리지 않는다(북극여우 제보)', () => {
  it.each(Object.entries({ ARCTICFOX, CAT, DOG, FOX, LION, RACCOON }))('%s: 어른의 뛰기·점프 프레임이 틀 안에 들어온다', (_name, spec) => {
    const frames = quadFrames(spec, 'adult', 'trot');
    for (const name of ['run1', 'run2', 'run3', 'run4', 'jumpCrouch', 'jumpUp', 'jumpPeak', 'jumpDown'] as const) {
      expect(clipped(frames[name]), `${_name}/${name}`).toBe(false);
    }
  });

  it('위로 뛰는 자세가 맨 윗줄 밖으로 머리·귀를 잘라 내지 않는다(올릴 수 있는 만큼만 올린다)', () => {
    for (const spec of [ARCTICFOX, FOX, CAT, DEER, HORSE, GOAT]) {
      for (const name of ['jumpPeak', 'flyA', 'flyB', 'run2'] as const) {
        expect(quadFrames(spec, 'adult', 'trot')[name][0]!.split('').every((c) => c === '.' || c === 'k'), `${name}`).toBe(true);
      }
    }
  });
});
