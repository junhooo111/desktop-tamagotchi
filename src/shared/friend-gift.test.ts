import { describe, expect, it } from 'vitest';
import { FRIEND_GIFT_XP, giftConfirmText, giftSentText } from './friend-gift.js';

describe('뽑기권 선물 문구', () => {
  it('동의 문구에 내 뽑기권이 사라진다는 것, 받는 사람, 장수 변화, 되돌릴 수 없다는 것이 들어 있다', () => {
    const t = giftConfirmText('octocat', 3);
    expect(t).toContain('내 지갑에서 사라지고');
    expect(t).toContain('octocat');
    expect(t).toContain('3장 → 2장');
    expect(t).toContain('되돌릴 수 없어요');
  });

  it('뽑기권이 없어도(0장) 음수로 쓰지 않는다', () => {
    expect(giftConfirmText('a', 0)).toContain('0장 → 0장');
  });

  it('보낸 뒤 말에는 상대가 알림을 받는다는 것과 내가 받은 경험치가 들어 있고, 레벨업 덧말은 이어 붙는다', () => {
    expect(giftSentText('kim', '')).toContain(`경험치 +${FRIEND_GIFT_XP}`);
    expect(giftSentText('kim', '')).toContain('알려 줄 거예요');
    expect(giftSentText('kim', '레벨 5!')).toContain('· 레벨 5!');
  });
});
