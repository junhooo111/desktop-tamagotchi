// 테스트 사이트용 경매장 예시 데이터(서버에 아무것도 보내지 않는다)
const view = {
  ok: true, coins: 420, me: { speciesId: 'cat', stage: 'adult' },
  listings: [
    { listing_id: 'l1', price: 90, species_id: 'fox', species_name: '여우', rarity: 'rare', level: 7, seller_login: 'kim', is_mine: false },
    { listing_id: 'l2', price: 700, species_id: 'griffin', species_name: '그리핀', rarity: 'legend', level: 12, seller_login: 'lee', is_mine: false },
    { listing_id: 'l3', price: 30, species_id: 'rabbit', species_name: '토끼', rarity: 'common', level: 2, seller_login: 'han', is_mine: false },
  ],
  pets: [
    { pet_id: 'p1', species_id: 'cat', species_name: '고양이', rarity: 'common', level: 6, equipped: true, listing_id: null, price: null },
    { pet_id: 'p2', species_id: 'dog', species_name: '강아지', rarity: 'common', level: 3, equipped: false, listing_id: 'l9', price: 40 },
  ],
  cosmeticListings: [
    { listing_id: 'c1', kind: 'prop', item_id: 'fish', rarity: 'rare', price: 150, seller_login: 'park', is_mine: false },
    { listing_id: 'c2', kind: 'prop', item_id: 'cloud', rarity: 'legend', price: 900, seller_login: 'choi', is_mine: false },
    { listing_id: 'c3', kind: 'neck', item_id: 'goldchain', rarity: 'legend', price: 800, seller_login: 'han', is_mine: false },
    { listing_id: 'c4', kind: 'effect', item_id: 'snow', rarity: 'rare', price: 120, seller_login: 'oh', is_mine: false },
    { listing_id: 'c5', kind: 'prop', item_id: 'yarn', rarity: 'uncommon', price: 60, seller_login: 'seo', is_mine: false },
    { listing_id: 'c6', kind: 'prop', item_id: 'snowman', rarity: 'special', price: 300, seller_login: 'moon', is_mine: false },
  ],
  myCosmetics: [
    { kind: 'prop', item_id: 'ball', rarity: 'uncommon', tradable: true, listing_id: null, price: null },
    { kind: 'prop', item_id: 'kite', rarity: 'rare', tradable: true, listing_id: 'c9', price: 200 },
  ],
};
const act = async () => ({ ok: true, message: '(테스트: 실제로는 서버에 반영돼요)', view });
window.marketApi = { get: async () => view, buy: act, sell: act, cancel: act, buyCosmetic: act, sellCosmetic: act, cancelCosmetic: act, close() {}, lang: async () => 'ko' };
