// 테스트 사이트용 조합 창 통로(저장은 이 페이지 안에서만, 새로고침하면 처음으로).
(() => {
  const SP = {
    cat: ['고양이', 'common'], dog: ['강아지', 'common'], rabbit: ['토끼', 'common'],
    hamster: ['햄스터', 'uncommon'], bear: ['곰', 'uncommon'], pig: ['돼지', 'uncommon'],
    owl: ['부엉이', 'rare'], panda: ['판다', 'special'], dragon: ['용', 'legend'],
  };
  const NEXT = { common: 'uncommon', uncommon: 'rare', rare: 'special', special: 'legend', legend: 'hidden' };
  const CHANCE = { common: 0.8, uncommon: 0.6, rare: 0.4, special: 0.2, legend: 0.1 };
  let n = 0;
  const pet = (id, level, extra = {}) => ({ petId: `p${++n}`, id, speciesName: SP[id][0], hidden: false, rarity: SP[id][1], name: '', level, stage: level >= 5 ? 'adult' : 'baby', xp: 10 * (level - 1) ** 2 + 5, active: false, locked: false, obtainedAt: n, ...extra });
  let pets = [
    pet('cat', 6, { active: true, name: '나비' }),
    pet('dog', 1), pet('dog', 2), pet('rabbit', 1), pet('rabbit', 3), pet('cat', 1),
    pet('hamster', 2), pet('bear', 4), pet('pig', 1), pet('hamster', 1, { locked: true }),
    pet('owl', 5), pet('owl', 2), pet('owl', 8), pet('panda', 3), pet('dragon', 9),
  ];
  let cosmetics = [
    ['accessory', 'ribbon', 'common', '리본'], ['accessory', 'sprout', 'common', '새싹'], ['accessory', 'cap', 'common', '모자'],
    ['accessory', 'crown', 'common', '왕관'], ['accessory', 'halo', 'uncommon', '천사 링'], ['accessory', 'glasses', 'uncommon', '안경'],
    ['accessory', 'wings', 'uncommon', '날개'], ['variant', 'pastel', 'rare', '파스텔'],
  ].map(([kind, itemId, rarity, name], i) => ({ kind, itemId, rarity, name, worn: i === 3 }));
  const fails = { pet: {}, cosmetic: {} };
  const state = () => ['pet', 'cosmetic'].flatMap((kind) => Object.keys(CHANCE).filter((t) => !(kind === 'cosmetic' && t === 'legend')).map((tier) => ({ kind, tier, chance: CHANCE[tier], fails: fails[kind][tier] ?? 0 })));
  const view = () => ({
    tickets: 3, cost: { species: 3, cosmetic: 2 }, pulls: 0, untilPity: 50, active: 'cat', activePetId: pets.find((p) => p.active)?.petId ?? '',
    entries: [], pets: pets.map((p) => ({ ...p })), ownedCount: 0, total: 31, cosmeticLeft: 5, chances: [],
  });
  const roll = (kind, tier) => {
    const f = fails[kind][tier] ?? 0;
    const ok = f >= 4 || Math.random() < CHANCE[tier];
    fails[kind][tier] = ok ? 0 : f + 1;
    return { ok, fails: fails[kind][tier] };
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.collectionApi = {
    get: async () => view(),
    fusionGet: async () => ({ ok: true, message: '', state: state(), cosmetics: cosmetics.map((c) => ({ ...c })) }),
    fusePets: async (ids) => {
      await wait(500);
      const picks = pets.filter((p) => ids.includes(p.petId));
      const tier = picks[0].rarity;
      const { ok, fails: f } = roll('pet', tier);
      pets = pets.filter((p) => !ids.includes(p.petId));
      let res = { success: ok, tier, next: NEXT[tier], chance: CHANCE[tier], fails: f };
      if (ok) {
        const pool = Object.keys(SP).filter((k) => SP[k][1] === NEXT[tier]);
        const sid = pool[Math.floor(Math.random() * pool.length)] ?? 'dragon';
        const np = pet(sid, 1);
        pets.push(np);
        res = { ...res, pet_id: np.petId, species_id: sid, speciesName: SP[sid][0], rarity: np.rarity };
      }
      if (!ok) {
        const pool = Object.keys(SP).filter((k) => SP[k][1] === tier);
        const sid = pool[Math.floor(Math.random() * pool.length)];
        const np = pet(sid, 1);
        pets.push(np);
        res = { ...res, pet_id: np.petId, species_id: sid, speciesName: SP[sid][0], rarity: tier };
      }
      return { ok: true, message: ok ? `조합 성공! ${res.speciesName}(이)가 나왔어요` : `조합 실패… 대신 같은 등급의 ${res.speciesName}(이)가 나왔어요`, result: res, view: view() };
    },
    fuseCosmetics: async (items) => {
      await wait(500);
      const keys = items.map((i) => `${i.kind}:${i.itemId}`);
      const picks = cosmetics.filter((c) => keys.includes(`${c.kind}:${c.itemId}`));
      const tier = picks[0].rarity;
      const { ok, fails: f } = roll('cosmetic', tier);
      cosmetics = cosmetics.filter((c) => !keys.includes(`${c.kind}:${c.itemId}`));
      let res = { success: ok, tier, next: NEXT[tier], chance: CHANCE[tier], fails: f };
      if (ok) {
        const got = { kind: 'accessory', itemId: 'beret', rarity: NEXT[tier], name: '베레모', worn: false };
        cosmetics.push(got);
        res = { ...res, kind: got.kind, item_id: got.itemId, itemName: got.name, rarity: got.rarity };
      }
      return { ok: true, message: ok ? '조합 성공! 베레모를 얻었어요' : '조합 실패…', result: res, view: { ok: true, message: '', state: state(), cosmetics: cosmetics.map((c) => ({ ...c })) } };
    },
    onRefresh() {},
    close() {},
  };
})();
