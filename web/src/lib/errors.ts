/** 서버 오류 코드를 사람이 읽는 말로 바꾼다(앱의 friendlyError 와 같은 문구). */
export function friendlyError(message: string): string {
  if (/client_outdated/.test(message)) return '이 화면이 오래돼서 처리할 수 없어요. 새로고침해 주세요';
  if (/insufficient_tickets/.test(message)) return '뽑기권이 모자라요';
  if (/all_collected/.test(message)) return '꾸미기를 모두 모았어요!';
  if (/insufficient_coins/.test(message)) return '게임머니가 모자라요';
  if (/invalid_count/.test(message)) return '1~1,000 사이의 정수로 써 주세요';
  if (/last_pet/.test(message)) return '마지막 한 마리는 팔 수 없어요';
  if (/already_listed/.test(message)) return '이미 경매장에 올라가 있어요';
  if (/listing_unavailable/.test(message)) return '이미 팔렸거나 내려간 물건이에요';
  if (/own_listing/.test(message)) return '내가 올린 물건은 살 수 없어요';
  if (/invalid_price/.test(message)) return '가격은 1~1,000,000 사이의 정수로 써 주세요';
  if (/not_your_pet/.test(message)) return '내 펫이 아니에요';
  if (/already_friends/.test(message)) return '이미 친구예요';
  if (/already_requested/.test(message)) return '이미 친구 요청을 보냈어요';
  if (/already_waved/.test(message)) return '오늘은 이미 인사했어요';
  if (/already_gifted/.test(message)) return '오늘은 이 친구에게 이미 선물했어요';
  if (/gift_limit/.test(message)) return '하루에 세 번까지만 선물할 수 있어요';
  if (/too_many/.test(message)) return '친구 요청이 너무 많아요. 몇 개를 정리해 주세요';
  if (/\bself\b/.test(message)) return '내 계정에는 요청할 수 없어요';
  if (/not_found/.test(message)) return '그 GitHub 아이디의 사용자를 찾지 못했어요(앱이나 이 사이트에 로그인한 적이 있어야 해요)';
  if (/not_tradable/.test(message)) return '업적으로도 열 수 있는 꾸미기는 팔거나 선물할 수 없어요';
  if (/not_yours/.test(message)) return '내가 가진 꾸미기가 아니에요';
  if (/already_owned/.test(message)) return '이미 가진 꾸미기예요';
  if (/pet_is_listed/.test(message)) return '경매장에 올라간 동물은 대표로 정할 수 없어요';
  if (/pet_away/.test(message)) return '펫 시터에 맡겨 둔 동안에는 바꿀 수 없어요';
  if (/invalid_background|unknown_background/.test(message)) return '없는 배경이에요';
  if (/not_owned/.test(message)) return '아직 사지 않은 배경이에요';
  if (/not_authenticated/.test(message)) return '로그인이 끝나지 않았어요. 다시 로그인해 주세요';
  if (/fetch|network|timeout/i.test(message)) return '서버에 연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요';
  return '서버에서 처리하지 못했어요: ' + message.slice(0, 80);
}
