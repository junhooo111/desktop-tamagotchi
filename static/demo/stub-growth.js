// 테스트 사이트용 성장 창 통로(저장은 이 페이지 안에서만, 새로고침하면 처음으로).
(() => {
  const SP = {
    cat: ['고양이', 'common'], dog: ['강아지', 'common'], rabbit: ['토끼', 'common'],
    hamster: ['햄스터', 'uncommon'], bear: ['곰', 'uncommon'], pig: ['돼지', 'uncommon'],
    owl: ['부엉이', 'rare'], panda: ['판다', 'special'], dragon: ['용', 'legend'],
  };
  const BASE = { common: 10, uncommon: 20, rare: 40, special: 80, legend: 160, hidden: 320 };
  const levelOf = (xp) => (xp < 810 ? 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 10)) : 10 + Math.floor((xp - 810) / 190));
  let n = 0;
  const pet = (id, xp, extra = {}) => ({ petId: `p${++n}`, id, speciesName: SP[id][0], hidden: false, rarity: SP[id][1], name: '', level: levelOf(xp), stage: levelOf(xp) >= 5 ? 'adult' : 'baby', xp, active: false, locked: false, obtainedAt: n, ...extra });
  let pets = [
    pet('cat', 3200, { active: true, name: '나비' }), pet('owl', 160), pet('fox' in SP ? 'fox' : 'dog', 30), pet('dog', 20), pet('dog', 55), pet('rabbit', 20), pet('rabbit', 140),
    pet('cat', 20), pet('hamster', 90), pet('bear', 330), pet('pig', 20), pet('hamster', 20, { locked: true }), pet('owl', 640), pet('owl', 20), pet('panda', 260), pet('dragon', 810),
  ];
  const view = () => ({
    tickets: 3, cost: { species: 3, cosmetic: 2 }, pulls: 0, untilPity: 50, active: 'cat', activePetId: pets.find((p) => p.active)?.petId ?? '',
    entries: [], pets: pets.map((p) => ({ ...p })), ownedCount: 0, total: 31, cosmeticLeft: 5, chances: [], coupons,
  });
  let coupons = 7;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.collectionApi = {
    get: async () => view(),
    feed: async (target, foods) => {
      await wait(400);
      const t = pets.find((p) => p.petId === target);
      const fed = pets.filter((p) => foods.includes(p.petId));
      const pct = 62 + (levelOf(pets.find((p) => p.active).xp) >= 40 ? 2 : 0);
      const gained = fed.reduce((s, p) => s + Math.floor((p.xp * pct) / 100) + BASE[p.rarity], 0);
      const before = levelOf(t.xp);
      t.xp = Math.min(2_000_000, t.xp + gained);
      t.level = levelOf(t.xp);
      t.stage = t.level >= 5 ? 'adult' : 'baby';
      pets = pets.filter((p) => !foods.includes(p.petId));
      return { ok: true, message: `${t.name || t.speciesName}에게 ${fed.length}마리를 먹였어요! 경험치 +${gained}`, result: { target_xp: t.xp, gained, eaten: fed.length, level_before: before, level_after: t.level }, view: view() };
    },
    useCoupon: async (target, count) => {
      await wait(300);
      const t = pets.find((p) => p.petId === target);
      const n = Math.min(count, coupons);
      const before = levelOf(t.xp);
      t.xp += n * 100;
      t.level = levelOf(t.xp);
      coupons -= n;
      return { ok: true, message: `${t.name || t.speciesName}에게 경험치 먹이 ${n}개를 줬어요! 경험치 +${n * 100}`, result: { target_xp: t.xp, gained: n * 100, used: n, xp_coupons: coupons, level_before: before, level_after: t.level }, view: view() };
    },
    onRefresh() {},
    close() {},
  };
})();
