// 테스트 사이트용 친구 예시 데이터(서버에 아무것도 보내지 않는다)
const rows = [
  { friendship_id: 'f1', friend_id: 'u1', login: 'kim-dev', avatar_url: null, status: 'friend', xp: 140, level: 4, next_xp: 200, since: '2026-10-01T00:00:00Z', waved_today: false, they_waved_today: true, species_id: 'fox', pet_xp: 300, companion_hours: 7 },
  { friendship_id: 'f2', friend_id: 'u2', login: 'lee-code', avatar_url: null, status: 'friend', xp: 30, level: 2, next_xp: 60, since: '2026-11-20T00:00:00Z', waved_today: true, they_waved_today: false, species_id: 'cat', pet_xp: 40, companion_hours: 0 },
  { friendship_id: 'f3', friend_id: 'u3', login: 'new-one', avatar_url: null, status: 'incoming', xp: 0, level: 1, next_xp: 20, since: '2026-11-27T00:00:00Z', waved_today: false, they_waved_today: false, species_id: null, pet_xp: null },
];
let companionId = 'f1';
const view = () => ({ ok: true, tickets: 3, rows, companionId });
const act = async (m = '(테스트)') => ({ ok: true, message: m, view: view() });
window.friendsApi = {
  get: async () => view(), request: act, respond: act, remove: act, wave: act, gift: act, close() {}, lang: async () => 'ko',
  companion: async (id) => { companionId = id; return act(id ? '🐾 이제 친구 펫이 내 펫 옆을 따라다녀요' : '친구 펫을 돌려보냈어요'); },
  cosmetics: async () => [{ kind: 'prop', item: 'fish', name: '생선', rarity: 'rare' }, { kind: 'neck', item: 'bell', name: '방울 목줄', rarity: 'common' }],
  giftCosmetic: async () => act('🎀 꾸미기를 선물했어요!'),
};
