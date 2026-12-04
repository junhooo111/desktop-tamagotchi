/** 웹 2단계: 뽑기·경매장·친구 요청처럼 서버를 바꾸는 화면. 규칙은 모두 서버가 정하고, 여기서는 부르고 결과를 보여 준다. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { COSMETIC_ITEMS, cosmeticRarity, type CosmeticKind } from '@shared/cosmetics';
import { cosmeticName } from '@shared/cosmetic-names';
import { createPet, levelOf, stageOf } from '@shared/pet';
import { RARITY_COLOR, RARITY_NAME, RARITIES, isRarity, type Rarity } from '@shared/rarity';
import { SPECIES, getSpecies, hasLegendForm, type SpeciesId } from '@shared/species';
import { CosmeticCard, GradeTag } from './components/Cosmetic';
import { Pet } from './components/Pet';
import * as act from './lib/actions';
import { fetchFriends, fetchMyCollection, type FriendRow, type MyCollection } from './lib/data';
import { go } from './lib/router';
import { PetManager } from './pages-manage';
import { GiftCosmetic } from './pages-gift';

const rarityOf = (v: string): Rarity => (isRarity(v) ? v : 'common');
const STAGE_NAME = { egg: '알', baby: '새끼', adult: '성체', legend: '전설' } as const;
/** 경험치로 지금 모습(새끼·성체·전설)을 정한다 */
const stageOfXp = (id: SpeciesId, xp: number): keyof typeof STAGE_NAME => stageOf({ ...createPet(id, 0), xp });
const fmtTime = (ms: number): string => new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** 한 번에 하나의 안내 문구(성공은 초록, 실패는 빨강) */
export function useNotice(): { notice: { ok: boolean; text: string } | null; say: (ok: boolean, text: string) => void } {
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);
  return { notice, say: (ok, text) => setNotice({ ok, text }) };
}

export function Notice({ notice }: { notice: { ok: boolean; text: string } | null }) {
  return notice ? (
    <p className={`notice ${notice.ok ? 'ok' : 'bad'}`} role="status">
      {notice.text}
    </p>
  ) : null;
}

/** 서버를 부르는 동안 버튼을 잠근다 */
export function useBusy(): [boolean, <T>(run: () => Promise<T>) => Promise<T | undefined>] {
  const [busy, setBusy] = useState(false);
  const wrap = useCallback(async <T,>(run: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    try {
      return await run();
    } finally {
      setBusy(false);
    }
  }, []);
  return [busy, wrap];
}

// ---------------------------------------------------------------------------------------------
// 컬렉션 + 뽑기
// ---------------------------------------------------------------------------------------------

type Revealed = { kind: 'species'; id: string; rarity: Rarity; isNew: boolean } | { kind: 'cosmetic'; cos: CosmeticKind; id: string; rarity: Rarity; isNew: boolean };

function RevealCard({ item, species, onClose }: { item: Revealed; species: string; onClose: () => void }) {
  const color = item.rarity === 'hidden' ? '#ff6bd6' : RARITY_COLOR[item.rarity];
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="뽑기 결과" onClick={onClose}>
      <div className={`reveal r-${item.rarity}`} style={{ ['--grade' as string]: color }} onClick={(e) => e.stopPropagation()}>
        <div className="reveal-art">
          {item.kind === 'species' ? <Pet speciesId={item.id} xp={hasLegendForm(item.id as SpeciesId) ? 900 : 400} size={128} /> : <CosmeticCard kind={item.cos} item={item.id} species={species} />}
        </div>
        <h2>{item.kind === 'species' ? getSpecies(item.id as SpeciesId).name : cosmeticName(item.cos, item.id)}</h2>
        <GradeTag rarity={item.rarity} />
        <p className="muted">{item.isNew ? '새로 얻었어요!' : '이미 있는 동물이에요. 그 동물이 경험치를 받았어요.'}</p>
        <button className="btn primary" autoFocus onClick={onClose}>확인</button>
      </div>
    </div>
  );
}

const MISSIONS: Array<[keyof Pick<act.MissionState, 'pet' | 'care' | 'learn' | 'social'>, string]> = [
  ['pet', '쓰다듬기'],
  ['care', '돌봄'],
  ['learn', 'FE 지식'],
  ['social', '친구와 함께'],
];

export function PlayCollection() {
  const [data, setData] = useState<MyCollection | null | undefined>(undefined);
  const [missions, setMissions] = useState<act.MissionState | null>(null);
  const [revealed, setRevealed] = useState<Revealed | null>(null);
  const [busy, run] = useBusy();
  const { notice, say } = useNotice();

  const reload = useCallback(async () => {
    setData(await fetchMyCollection());
    setMissions(await act.fetchMissions());
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  // 앱에서 키운 동물의 레벨·단계가 바뀌었을 수 있으니, 창을 다시 보거나 1분이 지나면 새로 읽는다.
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === 'visible') void fetchMyCollection().then((d) => d && setData(d));
    };
    const timer = window.setInterval(again, 60_000);
    document.addEventListener('visibilitychange', again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, []);

  if (data === undefined) return <p className="muted center">불러오는 중…</p>;
  if (!data) return <div className="empty"><p>컬렉션을 불러오지 못했어요. 앱에서 한 번 로그인한 계정인지 확인해 주세요.</p></div>;

  const ownedCos = new Set(data.cosmetics.map((c) => `${c.kind}:${c.item_id}`));
  const gachaItems = COSMETIC_ITEMS.filter((i) => i.gacha);
  const have = SPECIES.filter((s) => data.species[s.id] !== undefined).length;
  const owned = gachaItems.filter((i) => ownedCos.has(`${i.kind}:${i.id}`)).length;

  const doSpecies = () =>
    run(async () => {
      const r = await act.pullSpecies();
      if (!r.ok) return say(false, r.message);
      setRevealed({ kind: 'species', id: r.data.species_id, rarity: rarityOf(r.data.rarity), isNew: data.species[r.data.species_id] === undefined });
      await reload();
    });
  const doCosmetic = () =>
    run(async () => {
      const r = await act.pullCosmetic();
      if (!r.ok) return say(false, r.message);
      const rarity = isRarity(r.data.rarity ?? '') ? (r.data.rarity as Rarity) : cosmeticRarity(r.data.kind as CosmeticKind, r.data.item_id);
      setRevealed({ kind: 'cosmetic', cos: r.data.kind as CosmeticKind, id: r.data.item_id, rarity, isNew: true });
      await reload();
    });
  const doDaily = () =>
    run(async () => {
      const r = await act.claimDaily();
      if (!r.ok) return say(false, r.message);
      say(true, r.data.granted > 0 ? `출석 보상으로 뽑기권 ${r.data.granted}장을 받았어요` : '오늘 출석 보상은 이미 받았어요');
      await reload();
    });

  return (
    <>
      <section className="card summary">
        <div><strong>{have}<small> / {SPECIES.length}</small></strong><span>동물 도감</span></div>
        <div><strong>{owned}<small> / {gachaItems.length}</small></strong><span>꾸미기</span></div>
        <div><strong>{data.tickets}</strong><span>뽑기권</span></div>
        <div><strong>{data.coins.toLocaleString()}</strong><span>게임머니</span></div>
      </section>

      <section className="card">
        <h2>뽑기</h2>
        <div className="actions">
          <button className="btn primary" disabled={busy || data.tickets < 3} onClick={() => void doSpecies()}>동물 뽑기 (3장)</button>
          <button className="btn primary" disabled={busy || data.tickets < 2} onClick={() => void doCosmetic()}>꾸미기 뽑기 (2장)</button>
          <button className="btn" disabled={busy} onClick={() => void doDaily()}>출석 보상 받기</button>
        </div>
        <Notice notice={notice} />
        <p className="muted">뽑기권은 출석, 앱을 켜 둔 시간, 돌봄, 친구 레벨, 일일 미션으로 받아요. 확률과 상한은 서버가 정해요.</p>
        {missions && (
          <p className="muted">
            오늘의 미션 {MISSIONS.filter(([k]) => missions[k] >= missions.goals[k]).length}/4 ·{' '}
            {MISSIONS.map(([k, name]) => `${name} ${Math.min(missions[k], missions.goals[k])}/${missions.goals[k]}`).join(' · ')}
            {missions.streak > 0 ? ` · 연속 ${missions.streak}일` : ''} (진행은 앱에서 쌓여요)
          </p>
        )}
      </section>

      <section>
        <h2>동물 도감</h2>
        <div className="grid">
          {SPECIES.map((s) => {
            const xp = data.species[s.id];
            const has = xp !== undefined;
            return (
              <div key={s.id} className={`tile${has ? '' : ' locked'}`} style={{ ['--grade' as string]: s.rarity === 'hidden' ? '#ff6bd6' : RARITY_COLOR[s.rarity] }}>
                <Pet speciesId={s.id} xp={xp ?? 400} size={72} silhouette={!has} />
                <div className="tile-name">{s.rarity === 'hidden' && !has ? '???' : s.name}</div>
                <GradeTag rarity={s.rarity} />
                {has && <div className="tile-sub">최고 Lv.{levelOf(xp)} · {STAGE_NAME[stageOfXp(s.id, xp)]}</div>}
                {data.equippedSpeciesId === s.id && <div className="tile-sub">키우는 중</div>}
              </div>
            );
          })}
        </div>
      </section>

      <PetManager />

      <section>
        <h2>뽑기 기록</h2>
        {data.history.length === 0 ? (
          <p className="muted">아직 앱에서 맞춰 둔 뽑기 기록이 없어요. 앱에서 뽑으면 여기에 쌓여요.</p>
        ) : (
          <ul className="history">
            {data.history.slice(0, 30).map((h, i) => {
              const [k = '', item = ''] = h.id.split(':');
              const name = h.kind === 'species' ? (SPECIES.find((s) => s.id === h.id)?.name ?? h.id) : cosmeticName(k as CosmeticKind, item);
              return (
                <li key={`${h.at}-${i}`}>
                  <time dateTime={new Date(h.at).toISOString()}>{fmtTime(h.at)}</time>
                  <span className="history-kind">{h.kind === 'species' ? '동물' : '꾸미기'}</span>
                  <b>{name}</b>
                  <GradeTag rarity={rarityOf(h.rarity)} />
                  {h.isNew && <span className="history-new">NEW</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {(['accessory', 'variant', 'neck', 'effect', 'prop'] as CosmeticKind[]).map((kind) => (
        <section key={kind}>
          <h2>{({ accessory: '장식', variant: '색', neck: '목 장식', effect: '효과', prop: '소품' } as const)[kind]}</h2>
          <div className="grid">
            {gachaItems.filter((i) => i.kind === kind).map((i) => (
              <CosmeticCard key={`${i.kind}:${i.id}`} kind={i.kind} item={i.id} owned={ownedCos.has(`${i.kind}:${i.id}`)} species={data.equippedSpeciesId ?? 'cat'} />
            ))}
          </div>
        </section>
      ))}
      {revealed && <RevealCard item={revealed} species={data.equippedSpeciesId ?? 'cat'} onClose={() => setRevealed(null)} />}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// 친구
// ---------------------------------------------------------------------------------------------

export function PlayFriends() {
  const [rows, setRows] = useState<FriendRow[] | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [busy, run] = useBusy();
  const { notice, say } = useNotice();
  const reload = useCallback(async () => setRows(await fetchFriends()), []);
  useEffect(() => {
    void reload();
  }, [reload]);

  if (rows === undefined) return <p className="muted center">불러오는 중…</p>;
  if (!rows) return <div className="empty"><p>친구 목록을 불러오지 못했어요.</p></div>;

  const friends = rows.filter((f) => f.status === 'friend');
  const incoming = rows.filter((f) => f.status === 'incoming');
  const outgoing = rows.filter((f) => f.status === 'outgoing');

  const doAct = <T,>(fn: () => Promise<act.Result<T>>, ok: (d: T) => string) =>
    run(async () => {
      const r = await fn();
      if (!r.ok) return say(false, r.message);
      say(true, ok(r.data));
      await reload();
    });

  return (
    <>
      <h1>친구 {friends.length}명</h1>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim().replace(/^@/, '');
          if (!n) return;
          setName('');
          void doAct(() => act.friendRequest(n), () => `${n} 님에게 친구 요청을 보냈어요`);
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="GitHub 아이디로 친구 요청" maxLength={39} aria-label="GitHub 아이디" />
        <button className="btn primary" type="submit" disabled={busy}>요청 보내기</button>
      </form>
      <Notice notice={notice} />

      {incoming.length > 0 && (
        <section>
          <h2>받은 요청</h2>
          <div className="list">
            {incoming.map((f) => (
              <div key={f.friendship_id} className="row static">
                <strong className="row-main">{f.login}</strong>
                <button className="btn small primary" disabled={busy} onClick={() => void doAct(() => act.friendRespond(f.friendship_id, true), () => `${f.login} 님과 친구가 되었어요`)}>수락</button>
                <button className="btn small" disabled={busy} onClick={() => void doAct(() => act.friendRespond(f.friendship_id, false), () => '거절했어요')}>거절</button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2>내 친구</h2>
        {friends.length === 0 ? (
          <div className="empty"><p>아직 친구가 없어요. 위에 GitHub 아이디를 적어 요청해 보세요(그 사람도 앱이나 이 사이트에 로그인한 적이 있어야 해요).</p></div>
        ) : (
          <div className="list">
            {friends.map((f) => {
              const pct = f.next_xp ? Math.min(100, Math.round((f.xp / f.next_xp) * 100)) : 100;
              return (
                <div key={f.friendship_id} className="friend">
                  <button className="row" onClick={() => go(`/u/${encodeURIComponent(f.login)}`)}>
                    {f.species_id ? <Pet speciesId={f.species_id} xp={f.pet_xp ?? 0} size={56} /> : <div className="pet-empty" />}
                    <div className="row-main">
                      <strong>{f.login}</strong>
                      <div className="bar" aria-label={`친밀도 ${f.xp}`}><span style={{ width: `${pct}%` }} /></div>
                      <span className="muted">친밀도 Lv.{f.level}{(f.companion_hours ?? 0) > 0 ? ` · 함께 다닌 시간 ${f.companion_hours}시간` : ''}</span>
                    </div>
                  </button>
                  <div className="actions">
                    <button className="btn small" disabled={busy} onClick={() => void doAct(() => act.friendWave(f.friendship_id), (d) => `👋 인사했어요${d.granted ? ` (친밀도 +${d.granted})` : ''}`)}>👋 인사하기</button>
                    <button className="btn small" disabled={busy} onClick={() => void doAct(() => act.friendGiftTicket(f.friendship_id), (d) => `🎟️ 뽑기권을 선물했어요${d.granted ? ` (친밀도 +${d.granted})` : ''}`)}>🎟️ 뽑기권 선물</button>
                    <GiftCosmetic friendshipId={f.friendship_id} login={f.login} onDone={(ok, text) => { say(ok, text); void reload(); }} />
                    <button
                      className="btn small"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`${f.login} 님과 친구를 끊을까요? 친밀도도 사라져요.`)) void doAct(() => act.friendRemove(f.friendship_id), () => '친구를 끊었어요');
                      }}
                    >
                      친구 끊기
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {outgoing.length > 0 && (
        <section>
          <h2>보낸 요청</h2>
          <div className="list">
            {outgoing.map((f) => (
              <div key={f.friendship_id} className="row static">
                <strong className="row-main">{f.login}</strong>
                <button className="btn small" disabled={busy} onClick={() => void doAct(() => act.friendRemove(f.friendship_id), () => '요청을 취소했어요')}>요청 취소</button>
              </div>
            ))}
          </div>
        </section>
      )}
      <p className="muted">친구 펫을 데리고 다니는 것은 앱에서 해요. 레벨이 오르면 둘 다 뽑기권을 받아요.</p>
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// 경매장
// ---------------------------------------------------------------------------------------------

type Cat = 'pets' | 'cosmetics' | 'tickets';
type Mode = 'buy' | 'sell';
type Sort = 'cheap' | 'pricey' | 'grade';

function sortBy<T extends { price: number; rarity: string }>(items: readonly T[], how: Sort): T[] {
  const rank = (r: string): number => RARITIES.indexOf(rarityOf(r));
  const out = [...items];
  if (how === 'pricey') out.sort((a, b) => b.price - a.price);
  else if (how === 'grade') out.sort((a, b) => rank(b.rarity) - rank(a.rarity) || a.price - b.price);
  else out.sort((a, b) => a.price - b.price);
  return out;
}

const won = (n: number): string => `${n.toLocaleString()} 게임머니`;

function PriceBox({ onSell, busy, label = '팔기' }: { onSell: (price: number) => void; busy: boolean; label?: string }) {
  const [v, setV] = useState('');
  return (
    <form
      className="sellbox"
      onSubmit={(e) => {
        e.preventDefault();
        onSell(Math.floor(Number(v)));
      }}
    >
      <input type="number" min={1} max={1000000} value={v} onChange={(e) => setV(e.target.value)} placeholder="가격" aria-label="가격" />
      <button className="btn small primary" type="submit" disabled={busy}>{label}</button>
    </form>
  );
}

/** 뽑기권 사기: 장수를 적으면 값이 바로 보이고, 게임머니가 모자라면 못 산다(하루 제한은 없다). */
function TicketShop({ coins, busy, onBuy }: { coins: number; busy: boolean; onBuy: (n: number) => void }) {
  const [v, setV] = useState('1');
  const n = Math.floor(Number(v));
  const valid = Number.isInteger(n) && n >= 1 && n <= 1000;
  const cost = valid ? n * act.TICKET_PRICE : 0;
  return (
    <div className="list">
      <div className="row static" style={{ flexWrap: 'wrap' }}>
        <div className="row-main" style={{ flex: '1 1 100%' }}><strong>뽑기권 (1장 = {won(act.TICKET_PRICE)})</strong><span className="muted">하루에 살 수 있는 수에는 제한이 없어요. 동물 뽑기는 3장, 꾸미기 뽑기는 2장이 들어요.</span></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, flex: '1 1 100%' }}>
          <input type="number" min={1} max={1000} value={v} onChange={(e) => setV(e.target.value)} aria-label="장수" style={{ width: 90 }} />
          {[1, 5, 10].map((k) => <button key={k} className="btn small" type="button" onClick={() => setV(String(Math.min(1000, (valid ? n : 0) + k)))}>+{k}</button>)}
          <span className="value" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>{valid ? won(cost) : '1~1,000장'}</span>
          <button className="btn small primary" type="button" disabled={busy || !valid || cost > coins} onClick={() => onBuy(n)}>사기</button>
        </div>
      </div>
    </div>
  );
}

export function Market() {
  const [data, setData] = useState<act.MarketData | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [cat, setCat] = useState<Cat>('pets');
  const [mode, setMode] = useState<Mode>('buy');
  const [sort, setSort] = useState<Sort>('cheap');
  const [grade, setGrade] = useState<Rarity | 'all'>('all');
  const [onlyNew, setOnlyNew] = useState(false);
  const [busy, run] = useBusy();
  const { notice, say } = useNotice();

  const reload = useCallback(async () => {
    const r = await act.fetchMarket();
    if (r.ok) setData(r.data);
    else {
      setData(null);
      setError(r.message);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const have = useMemo(() => new Set((data?.pets ?? []).map((p) => p.species_id)), [data]);
  const haveCos = useMemo(() => new Set((data?.myCosmetics ?? []).map((c) => `${c.kind}:${c.item_id}`)), [data]);

  if (data === undefined) return <p className="muted center">불러오는 중…</p>;
  if (!data) return <div className="empty"><p>{error || '경매장을 불러오지 못했어요.'}</p></div>;

  const doIt = (fn: () => Promise<act.Result<unknown>>, ok: string) =>
    run(async () => {
      const r = await fn();
      if (!r.ok) return say(false, r.message);
      say(true, ok);
      await reload();
    });
  const unlisted = data.pets.filter((p) => !p.listing_id).length;

  const petRows = sortBy(data.listings.filter((l) => (grade === 'all' || l.rarity === grade) && (!onlyNew || !have.has(l.species_id))), sort);
  const cosRows = sortBy(data.cosListings.filter((l) => (grade === 'all' || l.rarity === grade) && (!onlyNew || !haveCos.has(`${l.kind}:${l.item_id}`))), sort);

  return (
    <>
      <h1>경매장</h1>
      <p className="muted">내 게임머니: {won(data.coins)} · 뽑기권 {data.tickets}장</p>
      <div className="chips" role="tablist" aria-label="종류">
        {([['pets', '동물'], ['cosmetics', '꾸미기'], ['tickets', '뽑기권']] as const).map(([id, name]) => (
          <button key={id} role="tab" aria-selected={cat === id} className={`chip${cat === id ? ' on' : ''}`} onClick={() => setCat(id)}>{name}</button>
        ))}
      </div>
      {cat === 'tickets' && <TicketShop coins={data.coins} busy={busy} onBuy={(n) => void doIt(() => act.buyTickets(n), `뽑기권 ${n}장을 샀어요`)} />}
      <div className="chips" role="tablist" aria-label="사기 또는 팔기" hidden={cat === 'tickets'}>
        {([['buy', '사기'], ['sell', '팔기']] as const).map(([id, name]) => (
          <button key={id} role="tab" aria-selected={mode === id} className={`chip${mode === id ? ' on' : ''}`} onClick={() => setMode(id)}>{name}</button>
        ))}
        {mode === 'buy' && (
          <span className="filters">
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="정렬">
              <option value="cheap">싼 순</option><option value="pricey">비싼 순</option><option value="grade">등급 높은 순</option>
            </select>
            <select value={grade} onChange={(e) => setGrade(e.target.value as Rarity | 'all')} aria-label="등급">
              <option value="all">모든 등급</option>
              {RARITIES.map((r) => <option key={r} value={r}>{RARITY_NAME[r]}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} /> 안 가진 것만</label>
          </span>
        )}
      </div>
      <Notice notice={notice} />

      {cat === 'pets' && mode === 'buy' && (
        <div className="list">
          {petRows.length === 0 && <p className="muted">지금 팔고 있는 펫이 없어요.</p>}
          {petRows.map((l) => (
            <div key={l.listing_id} className="row static">
              <Pet speciesId={l.species_id} xp={l.level >= 10 ? 900 : l.level >= 5 ? 300 : 40} size={56} />
              <div className="row-main"><strong>{l.species_name} Lv.{l.level}</strong><span className="muted">판매자 {l.seller_login}</span></div>
              <GradeTag rarity={rarityOf(l.rarity)} />
              <span className="value">{won(l.price)}</span>
              {l.is_mine ? <button className="btn small" disabled>내가 올림</button> : <button className="btn small primary" disabled={busy || data.coins < l.price} onClick={() => void doIt(() => act.buyListing(l.listing_id), `${l.species_name}(을)를 샀어요`)}>사기</button>}
            </div>
          ))}
        </div>
      )}

      {cat === 'pets' && mode === 'sell' && (
        <div className="list">
          {data.pets.length === 0 && <p className="muted">펫이 없어요.</p>}
          {data.pets.map((p) => (
            <div key={p.pet_id} className="row static">
              <Pet speciesId={p.species_id} xp={p.level >= 10 ? 900 : p.level >= 5 ? 300 : 40} size={56} />
              <div className="row-main"><strong>{p.species_name} Lv.{p.level}</strong><span className="muted">{p.equipped ? '지금 키우는 펫' : ''}{p.listing_id ? ' 판매 중' : ''}</span></div>
              <GradeTag rarity={rarityOf(p.rarity)} />
              {p.listing_id ? (
                <>
                  <span className="value">{won(p.price ?? 0)}</span>
                  <button className="btn small" disabled={busy} onClick={() => void doIt(() => act.cancelListing(p.listing_id!), '판매를 내렸어요')}>내리기</button>
                </>
              ) : (
                <PriceBox
                  busy={busy}
                  onSell={(price) => {
                    if (unlisted <= 1 && !window.confirm('마지막 한 마리예요. 팔면 키우는 동물이 없어져요(도감에는 남아요). 경매장에 올릴까요?')) return;
                    void doIt(() => act.createListing(p.pet_id, price), '경매장에 올렸어요');
                  }}
                />
              )}
            </div>
          ))}
          <p className="muted">파는 가격은 1~1,000,000 게임머니, 수수료는 없어요. 마지막 한 마리를 팔면 키우는 동물이 없어지고, 도감에는 남아요.</p>
        </div>
      )}

      {cat === 'cosmetics' && mode === 'buy' && (
        <div className="list">
          {cosRows.length === 0 && <p className="muted">지금 팔고 있는 꾸미기가 없어요.</p>}
          {cosRows.map((l) => {
            const owned = haveCos.has(`${l.kind}:${l.item_id}`);
            return (
              <div key={l.listing_id} className="row static">
                <div className="mini"><CosmeticCard kind={l.kind as CosmeticKind} item={l.item_id} species="cat" /></div>
                <div className="row-main"><strong>{cosmeticName(l.kind as CosmeticKind, l.item_id)}</strong><span className="muted">판매자 {l.seller_login}</span></div>
                <span className="value">{won(l.price)}</span>
                {l.is_mine ? <button className="btn small" disabled>내가 올림</button> : <button className="btn small primary" disabled={busy || owned || data.coins < l.price} onClick={() => void doIt(() => act.buyCosmeticListing(l.listing_id), '샀어요! 내 꾸미기에 들어왔어요')}>{owned ? '이미 있어요' : '사기'}</button>}
              </div>
            );
          })}
        </div>
      )}

      {cat === 'cosmetics' && mode === 'sell' && (
        <div className="list">
          {data.myCosmetics.filter((c) => c.tradable).length === 0 && <p className="muted">팔 수 있는 꾸미기가 없어요(뽑기로 얻은 꾸미기만 팔 수 있어요).</p>}
          {data.myCosmetics.filter((c) => c.tradable).map((c) => (
            <div key={`${c.kind}:${c.item_id}`} className="row static">
              <div className="mini"><CosmeticCard kind={c.kind as CosmeticKind} item={c.item_id} species="cat" /></div>
              <div className="row-main"><strong>{cosmeticName(c.kind as CosmeticKind, c.item_id)}</strong><span className="muted">{c.listing_id ? '판매 중' : ''}</span></div>
              {c.listing_id ? (
                <>
                  <span className="value">{won(c.price ?? 0)}</span>
                  <button className="btn small" disabled={busy} onClick={() => void doIt(() => act.cancelCosmeticListing(c.listing_id!), '판매를 내렸어요')}>내리기</button>
                </>
              ) : (
                <PriceBox busy={busy} onSell={(price) => void doIt(() => act.createCosmeticListing(c.kind, c.item_id, price), '경매장에 올렸어요')} />
              )}
            </div>
          ))}
          <p className="muted">업적으로도 열 수 있는 꾸미기는 팔 수 없어요. 파는 가격은 1~1,000,000 게임머니예요.</p>
        </div>
      )}
    </>
  );
}
