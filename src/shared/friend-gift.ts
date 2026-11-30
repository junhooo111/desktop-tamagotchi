/**
 * 친구에게 뽑기권을 선물할 때의 안내 문구와 선물한 쪽이 받는 보상.
 * 뽑기권은 되돌릴 수 없이 내 지갑에서 빠지므로, 보내기 전에 한 번 더 동의를 받는다.
 */

/** 뽑기권을 선물하면 선물한 쪽 펫이 받는 경험치(하루 세 번까지 선물할 수 있다) */
export const FRIEND_GIFT_XP = 30;

/** 보내기 전에 보여 주는 동의 문구 */
export function giftConfirmText(login: string, tickets: number): string {
  return `뽑기권 1장이 내 지갑에서 사라지고 ${login} 님에게 가요(지금 ${tickets}장 → ${Math.max(0, tickets - 1)}장). 한 번 보내면 되돌릴 수 없어요. 정말 선물할까요?`;
}

/** 선물을 보낸 뒤 펫이 하는 말(경험치를 받은 것과 상대가 알림을 받는 것을 알려 준다) */
export function giftSentText(login: string, note: string): string {
  return `🎟️ ${login} 님에게 뽑기권을 선물했어요! ${login} 님의 펫이 알려 줄 거예요. 마음이 뿌듯해서 경험치 +${FRIEND_GIFT_XP}${note ? ' · ' + note : ''}`;
}
