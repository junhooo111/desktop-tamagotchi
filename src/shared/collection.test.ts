import { describe, expect, it } from 'vitest';
import {
  CARE_PER_TICKET,
  COST,
  DAILY_TICKETS,
  LEGEND_PITY,
  PULLED_START_XP,
  WELCOME_TICKETS,
  bestOf,
  buildCollectionView,
  claimCare,
  claimDaily,
  legacyOwned,
  percentEach,
  levelRewards,
  migrateCollection,
  newOwned,
  ownedIds,
  petList,
  pullCosmetic,
  pullSpecies,
  renamePet,
  rollSpecies,
  sanitizeCollection,
  setLocked,
  speciesCount,
  startCollection,
  switchActive,
  syncActive,
  ticketsForLevel,
  type Collection,
} from './collection.js';
import { LEGEND_LEVEL, createPet, levelOf, stageOf } from './pet.js';
import { GRADE_PERCENT, RARITIES } from './rarity.js';
import { COSMETIC_PITY } from './cosmetics.js';
import { ACCESSORIES, EFFECTS, HIDDEN_SPECIES, NECKS, SPECIES as ALL_SPECIES, VARIANTS, speciesOf as allSpeciesOf } from './species.js';
import { BASE_PACK, packOfSpecies } from './packs.js';

/** 뽑기 확률·도감은 열려 있는 기본 팩 동물만 센다(바다 팩 종은 닫혀 있다) */
const SPECIES = ALL_SPECIES.filter((s) => packOfSpecies(s.id) === BASE_PACK);
const speciesOf = (r: Parameters<typeof allSpeciesOf>[0]) => allSpeciesOf(r).filter((s) => packOfSpecies(s.id) === BASE_PACK);
import { GACHA_ACCESSORIES } from './wardrobe.js';

const NOW = 1_000_000;
const start = (): Collection => startCollection({ ...createPet('cat', NOW), xp: 300 }, NOW, '', 'cat-1');
const withTickets = (c: Collection, tickets: number): Collection => ({ ...c, tickets });
/** 정해 둔 값을 차례로 돌려주는 난수(다 쓰면 마지막 값 반복) */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)] ?? 0;
};

describe('확률', () => {
  it('등급 합계는 일반 50·고급 24·희귀 15·특별 7·전설 3·히든 1(합 100)이고, 같은 등급 안에서는 종이 똑같이 나눈다', () => {
    expect(RARITIES.reduce((n, r) => n + GRADE_PERCENT[r], 0)).toBe(100);
    expect(speciesOf('common')).toHaveLength(7);
    expect(speciesOf('uncommon').map((s) => s.id)).toEqual(['hamster', 'bear', 'pig', 'squirrel', 'hedgehog', 'deer', 'cow', 'goat']);
    expect(speciesOf('rare').map((s) => s.id)).toEqual(['owl', 'sheep', 'otter', 'alpaca', 'parrot', 'raccoon', 'wolf', 'horse']);
    expect(speciesOf('special').map((s) => s.id)).toEqual(['panda', 'redpanda', 'arcticfox', 'peacock', 'lion', 'koala', 'kangaroo', 'tiger']);
    expect(speciesOf('legend').map((s) => s.id)).toEqual(['dragon', 'unicorn', 'kumiho', 'griffin']);
    expect(HIDDEN_SPECIES.filter((s) => packOfSpecies(s.id) === BASE_PACK).map((s) => s.id)).toEqual(['azure', 'whitetiger', 'tortoise', 'phoenix', 'qilin']);
    expect(percentEach('common')).toBeCloseTo(50 / 7);
    expect(percentEach('uncommon')).toBeCloseTo(24 / 8);
    expect(percentEach('rare')).toBeCloseTo(1.875);
    expect(percentEach('special')).toBeCloseTo(7 / 8);
    expect(percentEach('legend')).toBeCloseTo(0.75);
    expect(percentEach('hidden')).toBeCloseTo(0.2);
    expect(SPECIES.reduce((n, s) => n + percentEach(s.rarity), 0)).toBeCloseTo(100);
  });

  it('rollSpecies: 낮은 등급부터 누적 구간으로 나뉜다(일반 0~50 · 고급 ~74 · 희귀 ~89 · 특별 ~96 · 전설 ~99 · 히든 ~100)', () => {
    expect(rollSpecies(() => 0, 0)).toEqual({ id: 'rabbit', rarity: 'common', hidden: false });
    expect(rollSpecies(() => 0.4999, 0).id).toBe('mouse'); // 일반의 마지막(일반은 7종, 종당 약 7.14%)
    expect(rollSpecies(() => 0.5001, 0)).toEqual({ id: 'hamster', rarity: 'uncommon', hidden: false });
    expect(rollSpecies(() => 0.6031, 0).id).toBe('squirrel'); // 고급은 8종(종당 3%)
    expect(rollSpecies(() => 0.7399, 0).id).toBe('goat'); // 고급의 마지막
    expect(rollSpecies(() => 0.7401, 0)).toEqual({ id: 'owl', rarity: 'rare', hidden: false });
    expect(rollSpecies(() => 0.7587, 0).id).toBe('owl'); // 희귀는 8종(종당 1.875%)
    expect(rollSpecies(() => 0.7589, 0).id).toBe('sheep');
    expect(rollSpecies(() => 0.8524, 0).id).toBe('raccoon');
    expect(rollSpecies(() => 0.8526, 0).id).toBe('wolf');
    expect(rollSpecies(() => 0.8899, 0).id).toBe('horse'); // 희귀의 마지막
    expect(rollSpecies(() => 0.8901, 0)).toEqual({ id: 'panda', rarity: 'special', hidden: false });
    expect(rollSpecies(() => 0.9337, 0).id).toBe('lion'); // 특별은 8종(종당 0.875%)
    expect(rollSpecies(() => 0.9339, 0).id).toBe('koala');
    expect(rollSpecies(() => 0.95, 0).id).toBe('kangaroo');
    expect(rollSpecies(() => 0.9599, 0).id).toBe('tiger'); // 특별의 마지막
    expect(rollSpecies(() => 0.9601, 0)).toEqual({ id: 'dragon', rarity: 'legend', hidden: false });
    expect(rollSpecies(() => 0.9669, 0).id).toBe('dragon');
    expect(rollSpecies(() => 0.9701, 0).id).toBe('unicorn');
    expect(rollSpecies(() => 0.9801, 0).id).toBe('kumiho');
    expect(rollSpecies(() => 0.9899, 0).id).toBe('griffin'); // 전설의 마지막
    expect(rollSpecies(() => 0.9901, 0)).toEqual({ id: 'azure', rarity: 'hidden', hidden: true });
    expect(rollSpecies(() => 0.9999, 0)).toEqual({ id: 'qilin', rarity: 'hidden', hidden: true });
  });

  it('난수를 고르게 뿌리면 종마다 표의 확률에 가깝게 나온다', () => {
    const counts: Record<string, number> = {};
    const N = 200_000;
    for (let i = 0; i < N; i++) {
      const r = rollSpecies(() => (i + 0.5) / N, 0);
      counts[r.id] = (counts[r.id] ?? 0) + 1;
    }
    for (const s of SPECIES) expect((counts[s.id] ?? 0) / N, s.id).toBeCloseTo(percentEach(s.rarity) / 100, 3);
  });

  it('천장: 전설이 안 나온 채 쌓이면 다음 뽑기는 반드시 전설이고, 히든은 천장으로 나오지 않는다', () => {
    expect(rollSpecies(() => 0.4, LEGEND_PITY - 2).rarity).toBe('common');
    expect(rollSpecies(() => 0.5, LEGEND_PITY - 1)).toEqual({ id: 'kumiho', rarity: 'legend', hidden: false }); // 전설 4종 중 고른다
    expect(rollSpecies(() => 0, LEGEND_PITY - 1).id).toBe('dragon');
    expect(rollSpecies(() => 0.9999, LEGEND_PITY - 1).rarity).toBe('legend'); // 난수가 히든 구간이어도 천장이면 전설
    expect(rollSpecies(() => 0.9999, LEGEND_PITY - 2).rarity).toBe('hidden'); // 천장이 아니면 히든도 그냥 나온다
  });
});

describe('동물 뽑기', () => {
  it('뽑기권이 모자라면 아무것도 바뀌지 않는다', () => {
    const c = withTickets(start(), COST.species - 1);
    const r = pullSpecies(c, NOW, () => 0.5);
    expect(r.result).toMatchObject({ ok: false });
    expect(r.collection).toBe(c);
  });

  it('처음 나온 동물은 새끼로 컬렉션에 들어오고, 뽑기권과 횟수가 바뀐다', () => {
    const c = withTickets(start(), 5);
    const { collection, result } = pullSpecies(c, NOW, () => 0.75); // 부엉이(희귀)
    expect(result).toMatchObject({ ok: true, id: 'owl', rarity: 'rare', isNew: true, hidden: false, count: 1 });
    expect(collection.tickets).toBe(5 - COST.species);
    expect(collection.pulls).toBe(1);
    expect(bestOf(collection, 'owl')).toMatchObject({ name: '', locked: false });
    expect(speciesCount(collection, 'owl')).toBe(1);
    expect(bestOf(collection, 'owl')!.pet.xp).toBe(PULLED_START_XP);
    expect(stageOf(bestOf(collection, 'owl')!.pet)).toBe('baby'); // 알이 아니라 바로 새끼로 나온다
    expect(collection.active).toBe('cat-1'); // 꺼내는 건 따로 한다
  });

  it('이미 가진 동물이 또 나오면 별개의 개체로 남고(경험치도 따로), 가진 마리 수가 는다', () => {
    const c = withTickets(start(), 10);
    let n = 0;
    const newId = () => `pet-${++n}`;
    const first = pullSpecies(c, NOW, () => 0.75, newId).collection;
    const { collection, result } = pullSpecies(first, NOW, () => 0.75, newId);
    expect(result).toMatchObject({ ok: true, id: 'owl', isNew: false, count: 2, petId: 'pet-2' });
    expect(speciesCount(collection, 'owl')).toBe(2);
    expect(collection.pets['pet-1']!.pet.xp).toBe(PULLED_START_XP);
    expect(collection.pets['pet-2']!.pet.xp).toBe(PULLED_START_XP); // 중복이라고 한쪽이 경험치를 받지 않는다
    expect(ownedIds(collection)).toEqual(['cat', 'owl']); // 종 목록에는 한 번만 나온다
  });

  it('같은 종도 마리마다 경험치·이름·잠금이 따로다', () => {
    const c = withTickets(start(), 10);
    const two = pullSpecies(pullSpecies(c, NOW, () => 0.75, () => 'a').collection, NOW, () => 0.75, () => 'b').collection;
    const grown = { ...two, pets: { ...two.pets, a: { ...two.pets['a']!, pet: { ...two.pets['a']!.pet, xp: 900 } } } };
    expect(grown.pets['a']!.pet.xp).toBe(900);
    expect(grown.pets['b']!.pet.xp).toBe(PULLED_START_XP);
    expect(bestOf(grown, 'owl')!.id).toBe('a'); // 경험치가 높은 쪽이 대표
    const named = renamePet(setLocked(grown, 'b', true), 'b', '작은 부엉이');
    expect(named.pets['b']).toMatchObject({ locked: true, name: '작은 부엉이' });
    expect(named.pets['a']).toMatchObject({ locked: false, name: '' });
    // 바뀐 게 없으면 같은 객체
    expect(setLocked(named, 'b', true)).toBe(named);
    expect(renamePet(named, 'b', '작은 부엉이')).toBe(named);
    expect(setLocked(named, 'nope', true)).toBe(named);
  });

  it('레벨 보상은 마리마다 따로 받는다', () => {
    const c = withTickets(start(), 10);
    const two = pullSpecies(pullSpecies(c, NOW, () => 0.75, () => 'a').collection, NOW, () => 0.75, () => 'b').collection;
    const lv10 = 10 * 9 ** 2;
    const grown = { ...two, pets: { ...two.pets, a: { ...two.pets['a']!, pet: { ...two.pets['a']!.pet, xp: lv10 } }, b: { ...two.pets['b']!, pet: { ...two.pets['b']!.pet, xp: lv10 } } } };
    const ra = levelRewards(grown, 'a');
    expect(ra.tickets).toBe(ticketsForLevel(3) + ticketsForLevel(5) + ticketsForLevel(8) + ticketsForLevel(10)); // 새끼로 나온 레벨 2 다음부터
    const rb = levelRewards(ra.collection, 'b'); // a 가 받았어도 b 는 자기 몫을 따로 받는다
    expect(rb.tickets).toBe(ra.tickets);
    expect(levelRewards(rb.collection, 'a').tickets).toBe(0); // 같은 마리는 두 번 받지 않는다
  });

  it('전설이나 히든이 나오면 천장 카운터가 0 으로 돌아가고, 아니면 늘어난다', () => {
    const c = { ...withTickets(start(), 20), sinceHidden: 7 };
    const legend = pullSpecies(c, NOW, () => 0.9601).collection;
    expect(legend.sinceHidden).toBe(0);
    expect(bestOf(legend, 'dragon')).toBeDefined();
    const hidden = pullSpecies({ ...legend, sinceHidden: 9 }, NOW, () => 0.995).collection;
    expect(hidden.sinceHidden).toBe(0);
    expect(bestOf(hidden, 'tortoise')).toBeDefined();
    const common = pullSpecies(hidden, NOW, () => 0.1).collection;
    expect(common.sinceHidden).toBe(1);
  });

  it('뽑기를 거듭하면 천장 안에 반드시 전설이 한 번은 나온다', () => {
    let c = withTickets(start(), 1_000);
    let n = 0;
    let rng = 0.3;
    for (; n < LEGEND_PITY; n++) {
      rng = (rng * 7 + 0.13) % 1 || 0.3;
      const r = pullSpecies(c, NOW, () => Math.min(0.9, rng)); // 일부러 전설·히든 구간을 피하는 난수
      c = r.collection;
      if (r.result.ok && r.result.rarity === 'legend') break;
    }
    expect(n).toBeLessThan(LEGEND_PITY);
  });
});

describe('꾸미기 뽑기', () => {
  const all = { accessories: ACCESSORIES, variants: VARIANTS, props: [] as never[] };
  const none = { accessories: new Set<never>(), variants: new Set<never>() };

  it('뽑기권이 모자라면 못 뽑는다', () => {
    const c = withTickets(start(), COST.cosmetic - 1);
    expect(pullCosmetic(c, all, none, () => 0).result).toMatchObject({ ok: false });
  });

  it('아직 못 가진 장식·색 중에서 하나를 뽑아 가진 목록에 넣고 뽑기권을 쓴다', () => {
    const c = withTickets(start(), 4);
    const { collection, result } = pullCosmetic(c, all, none, () => 0);
    expect(result).toMatchObject({ ok: true, item: { kind: 'accessory', id: 'ribbon' } });
    expect(collection.tickets).toBe(4 - COST.cosmetic);
    expect(collection.accessories).toEqual(['ribbon']);
  });

  it('색도 뽑히고, 이미 업적으로 연 것이나 이미 뽑은 것은 후보에서 빠진다', () => {
    const c = withTickets({ ...start(), accessories: ['ribbon'] }, 10);
    const unlocked = { accessories: new Set(['glasses' as const]), variants: new Set(['pastel' as const]) };
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      // 등급과 고르기가 같은 난수에 묶이지 않게 시드마다 다른 수열(mulberry32)을 쓴다
      let seed = Math.imul(i + 1, 2654435761) >>> 0;
      const rng = (): number => {
        seed = (seed + 0x6d2b79f5) >>> 0;
        let t = seed;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const r = pullCosmetic(c, all, unlocked, rng).result;
      if (r.ok) seen.add(`${r.item.kind}:${r.item.id}`);
    }
    expect(seen.has('accessory:ribbon')).toBe(false);
    expect(seen.has('accessory:glasses')).toBe(false);
    expect(seen.has('variant:pastel')).toBe(false);
    expect(seen.has('variant:deep')).toBe(true);
    expect(seen.has('accessory:none')).toBe(false);
    expect(seen.has('variant:default')).toBe(false);
  });

  it('등급을 먼저 정하고(안 가진 것이 남은 등급끼리 표의 비율로), 그 등급의 안 가진 것 중 하나를 고른다', () => {
    const c = withTickets(start(), 100);
    const gach = { accessories: GACHA_ACCESSORIES, variants: VARIANTS, props: [] as never[] };
    // 난수 0: 가장 낮은 등급(일반)의 첫 번째, 난수가 큰 쪽은 가장 높은 등급(전설)
    const low = pullCosmetic(c, gach, none, seq(0, 0));
    expect(low.result).toMatchObject({ ok: true, rarity: 'common', item: { kind: 'accessory', id: 'ribbon' } });
    const high = pullCosmetic(c, gach, none, seq(0.999, 0));
    expect(high.result).toMatchObject({ ok: true, rarity: 'legend', item: { kind: 'accessory', id: 'wings' } });
    // 일반 구간(안 가진 것이 남은 5개 등급의 합 99 중 50)
    expect(pullCosmetic(c, gach, none, seq(0.49, 0.99)).result).toMatchObject({ ok: true, rarity: 'common', item: { id: 'daisychain' } }); // 일반의 마지막(장식 9 + 목 장식 3)
    expect(pullCosmetic(c, gach, none, seq(0.51, 0)).result).toMatchObject({ ok: true, rarity: 'uncommon' });
  });

  it('한 등급을 다 가졌으면 남은 등급끼리 다시 나눈다(이미 가진 것은 절대 다시 나오지 않는다)', () => {
    const owned = { ...start(), tickets: 100, accessories: ['ribbon', 'sprout', 'flower', 'cap', 'beret', 'beanie', 'bandana', 'strawhat', 'nightcap'] as never[], necks: ['bell', 'scarf', 'daisychain'] as never[] };
    const r = pullCosmetic(owned, { accessories: GACHA_ACCESSORIES, variants: VARIANTS, props: [] as never[] }, none, seq(0, 0));
    expect(r.result).toMatchObject({ ok: true, rarity: 'uncommon' }); // 일반이 다 모였으니 가장 낮은 남은 등급
  });

  it('꾸미기 천장: 전설이 안 나온 채 COSMETIC_PITY 번 뽑으면 다음은 안 가진 전설이고, 나오면 카운트가 0 이 된다', () => {
    const near = { ...withTickets(start(), 100), cosmeticPity: COSMETIC_PITY - 1 };
    const r = pullCosmetic(near, { accessories: GACHA_ACCESSORIES, variants: VARIANTS, props: [] as never[] }, none, () => 0);
    expect(r.result).toMatchObject({ ok: true, rarity: 'legend', item: { id: 'wings' } });
    expect(r.collection.cosmeticPity).toBe(0);
    const before = pullCosmetic({ ...near, cosmeticPity: COSMETIC_PITY - 2 }, { accessories: GACHA_ACCESSORIES, variants: VARIANTS, props: [] as never[] }, none, () => 0);
    expect(before.result).toMatchObject({ ok: true, rarity: 'common' });
    expect(before.collection.cosmeticPity).toBe(COSMETIC_PITY - 1);
    // 전설을 이미 가졌으면 천장이어도 다른 등급이 나온다
    const hasLegends = {
      ...near,
      accessories: ['wings', 'flamecrown', 'sunburst'] as never[],
      necks: ['goldchain', 'diamond'] as never[],
      effects: ['flameaura', 'starlight'] as never[],
      props: ['dragonegg', 'lantern', 'cloud', 'crystalball'] as never[],
      variants: ['gold'] as never[],
    };
    expect(pullCosmetic(hasLegends, { accessories: GACHA_ACCESSORIES, variants: VARIANTS, props: [] as never[] }, none, () => 0).result).toMatchObject({ ok: true, rarity: 'common' });
  });

  it('소품도 뽑히고, 이미 가진 소품은 다시 나오지 않는다', () => {
    const c = withTickets({ ...start(), accessories: ACCESSORIES.filter((a) => a !== 'none'), variants: VARIANTS.filter((v) => v !== 'default'), necks: NECKS.filter((n) => n !== 'none'), effects: EFFECTS.filter((e) => e !== 'none'), props: ['ball'] as never[] }, 10);
    const r = pullCosmetic(c, { accessories: ACCESSORIES, variants: VARIANTS }, none, () => 0);
    expect(r.result).toMatchObject({ ok: true, rarity: 'uncommon', item: { kind: 'prop', id: 'bone' } });
    expect(r.collection.props).toEqual(['ball', 'bone']);
  });

  it('다 모으면 더 뽑을 수 없고 뽑기권도 쓰지 않는다', () => {
    const c = withTickets({ ...start(), accessories: ACCESSORIES.filter((a) => a !== 'none'), variants: VARIANTS.filter((v) => v !== 'default'), necks: NECKS.filter((n) => n !== 'none'), effects: EFFECTS.filter((e) => e !== 'none') }, 10);
    const r = pullCosmetic(c, all, none, () => 0);
    expect(r.result).toMatchObject({ ok: false, reason: expect.stringContaining('모두') });
    expect(r.collection.tickets).toBe(10);
  });
});

describe('뽑기권을 버는 길', () => {
  it('레벨 보상: 5·10·15…는 2장, 8·13·18…은 1장, 나머지와 레벨 5 미만은 없다', () => {
    expect(Array.from({ length: 21 }, (_, i) => ticketsForLevel(i + 1))).toEqual([0, 0, 0, 0, 2, 0, 0, 1, 0, 2, 0, 0, 1, 0, 2, 0, 0, 1, 0, 2, 0]);
  });

  it('levelRewards: 아직 안 준 레벨 보상을 한꺼번에 주고, 같은 보상을 두 번 주지 않는다', () => {
    const c = start(); // 고양이 xp 300 → 레벨 6, 보상 이미 받은 것으로 시작
    expect(levelRewards(c, c.active).tickets).toBe(0);
    const cat = bestOf(c, 'cat')!;
    const up = { ...c, pets: { [cat.id]: { ...cat, pet: { ...cat.pet, xp: 10 * 9 ** 2 } } } }; // 레벨 10
    const r = levelRewards(up, cat.id);
    expect(r.level).toBe(10);
    expect(r.tickets).toBe(ticketsForLevel(8) + ticketsForLevel(10));
    expect(r.collection.tickets).toBe(up.tickets + r.tickets);
    expect(levelRewards(r.collection, 'cat').tickets).toBe(0);
  });

  it('동물마다 레벨 보상을 따로 센다(새로 뽑은 동물의 낮은 레벨에는 보상이 없다)', () => {
    const c = pullSpecies(withTickets(start(), 3), NOW, () => 0.75).collection;
    expect(levelRewards(c, 'owl').tickets).toBe(0);
  });

  it('출석 보상은 하루에 한 번이다', () => {
    const c = start();
    const a = claimDaily(c, '2026-11-26');
    expect(a.tickets).toBe(DAILY_TICKETS);
    expect(a.collection.tickets).toBe(c.tickets + DAILY_TICKETS);
    expect(claimDaily(a.collection, '2026-11-26').tickets).toBe(0);
    expect(claimDaily(a.collection, '2026-11-27').tickets).toBe(DAILY_TICKETS);
  });

  it(`돌봄 ${CARE_PER_TICKET}번마다 1장, 이미 받은 만큼은 다시 주지 않는다`, () => {
    const c = start();
    expect(claimCare(c, CARE_PER_TICKET - 1).tickets).toBe(0);
    const a = claimCare(c, CARE_PER_TICKET);
    expect(a.tickets).toBe(1);
    expect(claimCare(a.collection, CARE_PER_TICKET + 5).tickets).toBe(0);
    expect(claimCare(a.collection, CARE_PER_TICKET * 3).tickets).toBe(2);
  });

  it('돌보기·출석만으로도 뽑을 수 있다(FE 문제를 고치지 않아도)', () => {
    // 시작 뽑기권 + 며칠 출석 + 돌봄 으로 동물 한 번(3장)은 금방 가능하다.
    expect(WELCOME_TICKETS).toBeGreaterThanOrEqual(COST.species);
  });
});

describe('시작과 옮겨 오기', () => {
  it('startCollection: 받은 동물 하나와 시작 뽑기권', () => {
    const c = start();
    expect(ownedIds(c)).toEqual(['cat']);
    expect(c).toMatchObject({ active: 'cat-1', tickets: WELCOME_TICKETS, pulls: 0 });
    expect(bestOf(c, 'cat')!.rewardedLevel).toBe(levelOf(300));
  });

  it('예전 버전에서 올라오면 이미 업적으로 열어 둔 동물도 새끼로 함께 넣어 준다', () => {
    const pet = { ...createPet('cat', NOW), xp: 300 };
    const c = migrateCollection(pet, { 'first-confirm': 1, 'fix-10': 1 }, NOW, '콩이');
    expect(ownedIds(c)).toEqual(['cat', 'fox']);
    expect(bestOf(c, 'cat')!.name).toBe('콩이');
    expect(bestOf(c, 'fox')!.pet.xp).toBe(PULLED_START_XP);
    expect(c.pets[c.active]!.pet.speciesId).toBe('cat');
    // 지금 키우는 동물이 열어 둔 동물이면 중복해서 넣지 않는다
    expect(ownedIds(migrateCollection({ ...pet, speciesId: 'fox' }, { 'first-confirm': 1 }, NOW))).toEqual(['fox']);
  });
});

describe('한 마리만 꺼내기', () => {
  const two = (): Collection => pullSpecies(withTickets(start(), 6), NOW, () => 0.75).collection; // 고양이 + 부엉이

  it('가진 동물만 꺼낼 수 있다', () => {
    expect(switchActive(two(), 'no-such-pet', createPet('cat', NOW), '', NOW)).toBeNull();
  });

  it('바꾸면 지금 동물의 상태·이름이 저장되고, 꺼낸 동물은 자기 상태·이름으로 나온다', () => {
    const c = two();
    const cat = { ...bestOf(c, 'cat')!.pet, xp: 777, hunger: 12 };
    const owlId = bestOf(c, 'owl')!.id;
    const catId = bestOf(c, 'cat')!.id;
    const r = switchActive(c, owlId, cat, '야옹이', NOW + 5_000)!;
    expect(r.collection.active).toBe(owlId);
    expect(bestOf(r.collection, 'cat')).toMatchObject({ name: '야옹이' });
    expect(bestOf(r.collection, 'cat')!.pet).toMatchObject({ xp: 777, hunger: 12 }); // 넣어 둔 동안 상태가 그대로다
    expect(r.pet.speciesId).toBe('owl');
    expect(r.pet.xp).toBe(PULLED_START_XP);
    expect(r.pet.lastTickAt).toBe(NOW + 5_000); // 꺼낸 순간부터 시간이 흐른다
    expect(r.name).toBe('');
    // 다시 고양이로 돌아오면 저장해 둔 상태 그대로다
    const back = switchActive(r.collection, catId, r.pet, '', NOW + 9_000)!;
    expect(back.pet).toMatchObject({ xp: 777, hunger: 12, lastTickAt: NOW + 9_000 });
    expect(back.name).toBe('야옹이');
  });

  it('이미 꺼낸 동물을 고르면 그대로다', () => {
    const c = two();
    const r = switchActive(c, 'cat-1', bestOf(c, 'cat')!.pet, '', NOW)!;
    expect(r.collection.active).toBe('cat-1');
  });

  it('syncActive: 지금 동물의 상태를 컬렉션에 반영하고, 바뀐 게 없으면 같은 객체를 돌려준다', () => {
    const c = start();
    expect(syncActive(c, bestOf(c, 'cat')!.pet, '')).toBe(c);
    const grown = syncActive(c, { ...bestOf(c, 'cat')!.pet, xp: 999 }, '두부');
    expect(bestOf(grown, 'cat')).toMatchObject({ name: '두부' });
    expect(bestOf(grown, 'cat')!.pet.xp).toBe(999);
  });
});

describe('화면에 보여 줄 값', () => {
  it('모든 동물을 보여 주고 가진 것·꺼낸 것을 표시하며, 천장까지 남은 수를 센다', () => {
    const c = pullSpecies(withTickets(start(), 3), NOW, () => 0.75).collection;
    const v = buildCollectionView(c, 5);
    expect(v.entries).toHaveLength(40);
    expect(v.ownedCount).toBe(2);
    expect(v.total).toBe(40);
    expect(v.entries.find((e) => e.id === 'cat')).toMatchObject({ owned: true, active: true, level: 6, stage: 'adult' });
    expect(v.entries.find((e) => e.id === 'owl')).toMatchObject({ owned: true, active: false, stage: 'baby', count: 1 });
    expect(v.entries.find((e) => e.id === 'azure')).toMatchObject({ owned: false, hidden: true, rarity: 'hidden' });
    expect(v.entries.find((e) => e.id === 'dragon')).toMatchObject({ owned: false, hidden: false, rarity: 'legend' }); // 전설은 이름을 숨기지 않는다
    expect(v.entries.find((e) => e.id === 'owl')!.rarity).toBe('rare');
    expect(v.untilPity).toBe(LEGEND_PITY - 1);
    expect(v.cosmeticLeft).toBe(5);
    expect(v.chances.map((c) => [c.rarity, c.count, c.total])).toEqual([['common', 7, 50], ['uncommon', 8, 24], ['rare', 8, 15], ['special', 8, 7], ['legend', 4, 3], ['hidden', 5, 1]]);
    expect(v.chances.find((c) => c.rarity === 'hidden')!.each).toBeCloseTo(0.2);
  });

  it('히든 동물이 충분히 자라면 전설 단계로 보인다', () => {
    const c = start();
    const dragon = newOwned('dragon', NOW, 10 * (LEGEND_LEVEL - 1) ** 2);
    const v = buildCollectionView({ ...c, pets: { ...c.pets, [dragon.id]: dragon } }, 0);
    expect(v.entries.find((e) => e.id === 'dragon')).toMatchObject({ stage: 'legend', level: LEGEND_LEVEL });
    expect(v.pets.find((e) => e.id === 'dragon')).toMatchObject({ stage: 'legend', level: LEGEND_LEVEL });
  });

  it('내 펫 목록은 같은 종도 마리마다 한 줄이고, 도감(entries)은 종마다 한 줄에 마리 수를 센다', () => {
    const c = withTickets(start(), 9);
    let n = 0;
    const three = pullSpecies(pullSpecies(c, NOW, () => 0.75, () => `o${++n}`).collection, NOW, () => 0.75, () => `o${++n}`).collection;
    const lock = setLocked(three, 'o2', true);
    const v = buildCollectionView(lock, 0);
    expect(v.pets.map((p) => p.petId)).toEqual(['cat-1', 'o1', 'o2']); // 얻은 순
    expect(v.pets.filter((p) => p.id === 'owl')).toHaveLength(2);
    expect(v.pets.find((p) => p.petId === 'o2')).toMatchObject({ locked: true, active: false });
    expect(v.pets.find((p) => p.petId === 'cat-1')).toMatchObject({ active: true });
    expect(v.activePetId).toBe('cat-1');
    expect(v.entries.find((e) => e.id === 'owl')).toMatchObject({ owned: true, count: 2 });
    expect(v.ownedCount).toBe(2); // 도감은 종 수
  });
});

describe('저장 파일 검증', () => {
  const ok = JSON.parse(JSON.stringify(start()));
  const clean = (raw: unknown) => sanitizeCollection(raw, ACCESSORIES, VARIANTS);

  it('멀쩡한 컬렉션은 그대로 읽는다', () => {
    expect(clean(ok)).toEqual(start());
  });

  it('뽑기 기록은 모양이 맞는 줄만 읽고, 기록이 없으면 history 항목 자체를 두지 않는다', () => {
    const rec = { at: 5, kind: 'species', id: 'cat', rarity: 'common', isNew: true };
    expect(clean({ ...ok, history: [rec, { at: 'x' }, null] })?.history).toEqual([rec]);
    expect(clean({ ...ok, history: 'nope' })).not.toHaveProperty('history');
  });

  it('깨졌거나 비어 있으면 null 이라 예전 저장에서 옮겨 오게 한다', () => {
    for (const bad of [null, undefined, 1, 'x', [], {}, { owned: {} }, { owned: { cat: { pet: 'x' } } }, { pets: {} }, { pets: { a: { pet: { speciesId: 'cat' } } } }]) expect(clean(bad)).toBeNull();
  });

  it('이상한 항목만 버리고 나머지는 살린다(모르는 동물·음수·범위 밖 값·없는 장식)', () => {
    const cat = ok.pets['cat-1'];
    const raw = {
      ...ok,
      pets: {
        ...ok.pets,
        'x-1': { ...cat, id: 'x-1', pet: { ...cat.pet, speciesId: 'chimera' } },
        'dog-1': { id: 'dog-1', pet: { speciesId: 'dog', xp: 5, hunger: 500, happiness: -3, lastTickAt: 1 }, name: '<b>멍멍</b>', locked: 'yes' },
        'bad id!': { ...cat },
      },
      tickets: -7,
      accessories: ['ribbon', 'laser', 3],
      variants: ['mono', 'neon'],
      active: 'chimera',
      lastDaily: 'yesterday',
    };
    const c = clean(raw)!;
    expect(ownedIds(c)).toEqual(['cat', 'dog']);
    expect(Object.keys(c.pets).sort()).toEqual(['cat-1', 'dog-1']);
    expect(bestOf(c, 'dog')!.pet).toMatchObject({ hunger: 100, happiness: 0, clean: 100 });
    expect(bestOf(c, 'dog')!.name).toBe('b멍멍/b');
    expect(bestOf(c, 'dog')!.locked).toBe(false); // true 가 아니면 잠기지 않는다
    expect(c.tickets).toBe(0);
    expect(c.accessories).toEqual(['ribbon']);
    expect(c.variants).toEqual(['mono']);
    expect(c.pets[c.active]).toBeDefined(); // 없는 동물이면 가진 동물 중 가장 먼저 얻은 것
    expect(c.lastDaily).toBe('');
  });

  it('새 모양은 저장했다가 읽어도 그대로다(잠금·이름·여러 마리)', () => {
    const c = withTickets(start(), 9);
    let n = 0;
    const many = renamePet(setLocked(pullSpecies(pullSpecies(c, NOW, () => 0.75, () => `o${++n}`).collection, NOW, () => 0.75, () => `o${++n}`).collection, 'o1', true), 'o2', '둘째');
    const back = clean(JSON.parse(JSON.stringify(many)))!;
    expect(back).toEqual(many);
  });
});

describe('옛 저장(종마다 한 마리) 읽기', () => {
  const clean = (raw: unknown) => sanitizeCollection(raw, ACCESSORIES, VARIANTS);
  const cat = { speciesId: 'cat', xp: 640, hunger: 70, happiness: 60, lastTickAt: 5, lastTouchAt: 0, clean: 90 };
  const oldFile = (): Record<string, unknown> => ({
    owned: {
      cat: { pet: cat, name: '나비', count: 3, obtainedAt: 100, rewardedLevel: 8 },
      dog: { pet: { ...cat, speciesId: 'dog', xp: 40 }, name: '', count: 1, obtainedAt: 200, rewardedLevel: 3 },
    },
    active: 'dog',
    tickets: 7,
    pulls: 12,
    sinceHidden: 4,
  });

  it('종마다 첫 마리가 경험치·이름·상태를 이어받고, 중복으로 가졌던 나머지는 갓 뽑은 상태의 개체가 된다', () => {
    const c = clean(oldFile())!;
    expect(Object.keys(c.pets).sort()).toEqual(['legacy:cat:1', 'legacy:cat:2', 'legacy:cat:3', 'legacy:dog:1']);
    expect(c.pets['legacy:cat:1']).toMatchObject({ name: '나비', locked: false, rewardedLevel: 8, obtainedAt: 100 });
    expect(c.pets['legacy:cat:1']!.pet).toMatchObject({ xp: 640, hunger: 70, happiness: 60 });
    for (const id of ['legacy:cat:2', 'legacy:cat:3']) {
      expect(c.pets[id]!.pet.xp).toBe(PULLED_START_XP);
      expect(c.pets[id]!.name).toBe('');
      expect(c.pets[id]!.rewardedLevel).toBe(levelOf(PULLED_START_XP));
    }
    expect(speciesCount(c, 'cat')).toBe(3);
    expect(ownedIds(c)).toEqual(['cat', 'dog']);
    expect(c.tickets).toBe(7);
  });

  it('키우던 동물은 옛 active(종)가 가리키던 첫 마리로 이어지고, 같은 파일은 언제 읽어도 같은 id 가 나온다', () => {
    const a = clean(oldFile())!;
    const b = clean(oldFile())!;
    expect(a.active).toBe('legacy:dog:1');
    expect(Object.keys(b.pets)).toEqual(Object.keys(a.pets));
    expect(petList(a).map((o) => o.id)).toEqual(petList(b).map((o) => o.id));
  });

  it('보유 수가 터무니없이 커도 99마리까지만 만든다', () => {
    const f = oldFile();
    (f['owned'] as Record<string, { count: number }>)['cat']!.count = 1_000_000;
    expect(speciesCount(clean(f)!, 'cat')).toBe(100);
  });

  it('옛 앱이 읽을 수 있게 저장 파일에 함께 적는 owned 는 종마다 가장 경험치 높은 한 마리와 마리 수다', () => {
    const c = clean(oldFile())!;
    const legacy = legacyOwned(c);
    expect(Object.keys(legacy).sort()).toEqual(['cat', 'dog']);
    expect(legacy['cat']).toMatchObject({ name: '나비', count: 3, rewardedLevel: 8 });
    expect(legacy['cat']!.pet.xp).toBe(640);
    // 새 모양과 옛 모양이 함께 있으면 새 모양(pets)만 읽는다
    const both = { ...JSON.parse(JSON.stringify(c)), owned: legacy };
    expect(clean(both)!.pets).toEqual(c.pets);
  });

});
