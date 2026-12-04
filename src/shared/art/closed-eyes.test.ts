import { describe, expect, it } from 'vitest';
import { SPECIES, spriteSet } from '../species';

/** 눈 감은 자세(자는 모습)의 눈은 세로로 길쭉한 덩어리가 아니라 가로로 납작한 줄이어야 한다(눈 뜨고 자는 것처럼 보이던 버그). */
// 거북 계열은 꼬리 끝 뱀 머리에도 눈이 있어 제외하고, 새는 별도 그림 규칙이라 제외한다.
describe('눈 감은 자세의 눈 모양', () => {
  it.each(SPECIES.map((s) => s.id).filter((id) => !['tortoise', 'chick', 'duck', 'owl', 'parrot', 'penguin', 'peacock', 'griffin', 'phoenix'].includes(id)))('%s: sleepA 눈은 세로로 이어지지 않는다', (id) => {
    const rows = (spriteSet(id, 'adult').frames as Record<string, string[]>).sleepA;
    const eyeRows = rows.map((r, i) => (r.includes('e') ? i : -1)).filter((i) => i >= 0);
    // 2칸 격자 기준으로 눈 줄은 한 칸(2줄) 높이여야 한다
    expect(eyeRows.length).toBeLessThanOrEqual(2);
  });
});
