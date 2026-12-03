/**
 * 개발 전용 데모 모드: 주소에 ?demo=1 을 붙이면 로그인한 것처럼 예시 데이터로 모든 화면을 볼 수 있다(서버·GitHub 로그인 없이).
 * 배포본(import.meta.env.DEV 가 false)에서는 항상 꺼져 있다.
 */
import type { FriendRow, MyCollection, MyPetView, RankRow } from './data';

export const isDemo = (): boolean => import.meta.env.DEV && new URLSearchParams(window.location.search).has('demo');

export const demoCollection: MyCollection = {
  login: 'demo-user', tickets: 4, coins: 1240, equippedSpeciesId: 'fox',
  species: { fox: 520, cat: 160, rabbit: 40, dragon: 900, panda: 300, griffin: 850 },
  history: [
    { at: Date.parse('2026-11-29T21:10:00+09:00'), kind: 'species', id: 'griffin', rarity: 'legend', isNew: true },
    { at: Date.parse('2026-11-29T21:08:00+09:00'), kind: 'cosmetic', id: 'effect:hearts', rarity: 'rare', isNew: true },
    { at: Date.parse('2026-11-28T09:30:00+09:00'), kind: 'species', id: 'cat', rarity: 'common', isNew: false },
  ],
  cosmetics: [
    { kind: 'accessory', item_id: 'crown' }, { kind: 'accessory', item_id: 'santa' }, { kind: 'variant', item_id: 'pastel' },
    { kind: 'neck', item_id: 'scarf' }, { kind: 'effect', item_id: 'hearts' }, { kind: 'prop', item_id: 'ball' },
    { kind: 'prop', item_id: 'fish' }, { kind: 'prop', item_id: 'cloud' }, { kind: 'neck', item_id: 'goldchain' },
  ],
};

export const demoFriends: FriendRow[] = [
  { friendship_id: 'f1', login: 'kim-dev', avatar_url: null, status: 'friend', xp: 140, level: 4, next_xp: 200, since: '2026-10-01', species_id: 'fox', pet_xp: 300, companion_hours: 7 },
  { friendship_id: 'f2', login: 'lee-code', avatar_url: null, status: 'friend', xp: 30, level: 2, next_xp: 60, since: '2026-11-20', species_id: 'cat', pet_xp: 40, companion_hours: 0 },
  { friendship_id: 'f3', login: 'new-one', avatar_url: null, status: 'incoming', xp: 0, level: 1, next_xp: 20, since: '2026-11-27', species_id: null, pet_xp: null },
];

export const demoRanks = (metric: string): RankRow[] =>
  ['alpha', 'bravo', 'charlie', 'demo-user', 'echo'].map((n, i) => ({ rank: i + 1, github_login: n, avatar_url: null, value: 30 - i * 4 + (metric === 'level' ? 20 : 0), is_me: n === 'demo-user' }));

export const demoMyPet = (): MyPetView => ({
  updatedAt: new Date(Date.now() - 7 * 60_000).toISOString(),
  device: 'DESKTOP-DEMO',
  activeId: 'fox',
  name: '여름이',
  look: { variant: 'default', accessory: 'santa', neck: 'scarf', effect: 'none', prop: 'none' },
  owned: [
    { petId: 'd1', id: 'dragon', xp: 900, name: '', active: true, look: { variant: 'gold', accessory: 'wings', neck: 'none', effect: 'sparkles', prop: 'cloud' } },
    { petId: 'f1', id: 'fox', xp: 520, name: '여름이', active: false, look: { variant: 'default', accessory: 'santa', neck: 'scarf', effect: 'hearts', prop: 'ball' } },
    { petId: 'f2', id: 'fox', xp: 60, name: '', active: false, look: { variant: 'sakura', accessory: 'none', neck: 'none', effect: 'none', prop: 'none' } },
    { petId: 'p1', id: 'panda', xp: 300, name: '', active: false, look: { variant: 'default', accessory: 'crown', neck: 'goldchain', effect: 'none', prop: 'none' } },
    { petId: 'c1', id: 'cat', xp: 160, name: '', active: false, look: { variant: 'default', accessory: 'none', neck: 'none', effect: 'none', prop: 'none' } },
  ],
  petAt: (now) => ({ speciesId: 'fox', xp: 520, hunger: Math.max(0, 82 - (now - Date.now()) / 360_000), happiness: 64, clean: 71, lastTickAt: Date.now(), lastTouchAt: Date.now() - 3_600_000 }),
});
