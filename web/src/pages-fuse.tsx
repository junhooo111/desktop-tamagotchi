/** 조합: 같은 등급 3개를 합쳐 확률로 다음 등급 하나를 얻는다. 재료는 실패해도 사라지고, 확률·연속 실패 보정은 모두 서버가 정한다. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cosmeticName } from '@shared/cosmetic-names';
import type { CosmeticKind } from '@shared/cosmetics';
import { RARITY_NAME, isRarity, type Rarity } from '@shared/rarity';
import { getSpecies, type SpeciesId } from '@shared/species';
import { CosmeticCard, GradeTag } from './components/Cosmetic';
import { Pet } from './components/Pet';
import * as act from './lib/actions';
import { Notice, useBusy, useNotice } from './pages-play';

const rarityOf = (v: string): Rarity => (isRarity(v) ? v : 'common');
type Tab = 'pet' | 'cosmetic';

export function Fusion() {
  const [tab, setTab] = useState<Tab>('pet');
  const [pets, setPets] = useState<act.ManagedPet[] | null | undefined>(undefined);
  const [cos, setCos] = useState<act.MyCosmetic[]>([]);
  const [state, setState] = useState<act.FusionRow[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [result, setResult] = useState<act.FuseResult | null>(null);
  const [busy, run] = useBusy();
  const { notice, say } = useNotice();

  const reload = useCallback(async () => {
    const [p, c, s] = await Promise.all([act.fetchManagedPets(), act.fetchMyCosmetics(), act.fetchFusionState()]);
    setPets(p.ok ? p.data : null);
    setCos(c.ok ? c.data : []);
    setState(s);
    setPicked([]);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  // 고를 수 있는 것: 동물은 키우는·잠근·경매장에 올린 것이 아닌 것, 꾸미기는 뽑기로만 얻는(거래 가능) 것 중 경매장에 올리지 않은 것
  const petItems = useMemo(() => (pets ?? []).filter((p) => !p.equipped && !p.locked && !p.listing_id).map((p) => ({ key: p.pet_id, rarity: rarityOf(p.rarity), p })), [pets]);
  const cosItems = useMemo(() => cos.filter((c) => c.tradable && !c.listing_id).map((c) => ({ key: `${c.kind}:${c.item_id}`, rarity: rarityOf(c.rarity), c })), [cos]);

  if (pets === undefined) return <p className="muted center">불러오는 중…</p>;
  if (!pets) return <div className="empty"><p>동물 목록을 불러오지 못했어요.</p></div>;

  const items: Array<{ key: string; rarity: Rarity }> = tab === 'pet' ? petItems : cosItems;
  const tier = picked.length ? items.find((i) => i.key === picked[0])?.rarity : undefined;
  const info = tier ? state.find((s) => s.kind === tab && s.tier === tier) : undefined;
  const toggle = (key: string) => setPicked((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : cur.length >= 3 ? cur : [...cur, key]));
  const switchTab = (t: Tab) => {
    setTab(t);
    setPicked([]);
    setResult(null);
  };

  const fuse = () =>
    run(async () => {
      const next = tier ? RARITY_NAME[nextTier(tier)] : '';
      if (!window.confirm(`재료 3개는 성공해도 실패해도 사라져요. ${next} 등급을 노리고 합칠까요?${info ? `\n(성공 확률 ${Math.round(info.chance * 100)}%)` : ''}`)) return;
      const r = tab === 'pet' ? await act.fusePets(picked) : await act.fuseCosmetics(picked.map((k) => ({ kind: k.split(':')[0] as string, item_id: k.slice(k.indexOf(':') + 1) })));
      if (!r.ok) return say(false, r.message);
      setResult(r.data);
      await reload();
    });

  return (
    <>
      <h1>조합</h1>
      <p className="muted">같은 등급 3개를 합치면 확률로 다음 등급 하나가 나와요. 재료는 실패해도 사라지고, 같은 등급에서 4번 연속 실패하면 다음은 꼭 성공해요.</p>
      <div className="chips" role="tablist" aria-label="종류">
        {([['pet', '동물'], ['cosmetic', '꾸미기']] as const).map(([id, name]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`chip${tab === id ? ' on' : ''}`} onClick={() => switchTab(id)}>{name}</button>
        ))}
      </div>
      <Notice notice={notice} />
      {result && (
        <section className={`card notice ${result.success ? 'ok' : 'bad'}`} role="status">
          {result.success ? (
            <>
              <strong>성공! {RARITY_NAME[rarityOf(result.next)]} 등급을 얻었어요</strong>
              <div className="fuse-result">
                {result.species_id ? <Pet speciesId={result.species_id} xp={400} size={96} /> : result.kind && result.item_id ? <CosmeticCard kind={result.kind as CosmeticKind} item={result.item_id} species="cat" /> : null}
                <span>{result.species_id ? getSpecies(result.species_id as SpeciesId).name : result.kind && result.item_id ? cosmeticName(result.kind as CosmeticKind, result.item_id) : ''}</span>
              </div>
            </>
          ) : (
            <strong>아쉽게 실패했어요. 재료가 사라졌어요(연속 실패 {result.fails}번{result.fails >= 4 ? ' — 다음은 확정!' : ''})</strong>
          )}
        </section>
      )}
      <section className="card">
        <h2>재료 고르기 ({picked.length}/3)</h2>
        {items.length === 0 ? (
          <p className="muted">{tab === 'pet' ? '조합에 쓸 수 있는 동물이 없어요. 키우는 동물·잠근 동물·경매장에 올린 동물은 쓸 수 없어요.' : '조합에 쓸 수 있는 꾸미기가 없어요. 뽑기로만 얻는 꾸미기 중 경매장에 올리지 않은 것만 쓸 수 있어요.'}</p>
        ) : (
          <div className="grid">
            {items.map((it) => {
              const on = picked.includes(it.key);
              const blocked = !!tier && it.rarity !== tier;
              return (
                <button key={it.key} className={`fuse-pick${on ? ' on' : ''}`} disabled={blocked || busy} aria-pressed={on} onClick={() => toggle(it.key)}>
                  {tab === 'pet' ? <PetTile id={(it as (typeof petItems)[number]).p.species_id} rarity={it.rarity} name={(it as (typeof petItems)[number]).p.species_name} level={(it as (typeof petItems)[number]).p.level} /> : <CosmeticCard kind={(it as (typeof cosItems)[number]).c.kind as CosmeticKind} item={(it as (typeof cosItems)[number]).c.item_id} species="cat" />}
                </button>
              );
            })}
          </div>
        )}
        {tier && (
          <p className="muted">
            {RARITY_NAME[tier]} → {RARITY_NAME[nextTier(tier)]}
            {info ? ` · 성공 확률 ${Math.round(info.chance * 100)}% · 연속 실패 ${info.fails}번${info.fails >= 4 ? ' (이번엔 확정!)' : ''}` : ''}
          </p>
        )}
        <button className="btn primary" disabled={busy || picked.length !== 3} onClick={() => void fuse()}>합치기</button>
      </section>
    </>
  );
}

const ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'special', 'legend', 'hidden'];
const nextTier = (r: Rarity): Rarity => ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(r) + 1)] as Rarity;

function PetTile({ id, rarity, name, level }: { id: string; rarity: Rarity; name: string; level: number }) {
  return (
    <div className="tile">
      <Pet speciesId={id} xp={400} size={64} animate={false} />
      <div className="tile-name">{name}</div>
      <span className="tile-sub">Lv.{level}</span>
      <GradeTag rarity={rarity} />
    </div>
  );
}
