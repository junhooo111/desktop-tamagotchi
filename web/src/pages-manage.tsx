/** 내 동물 관리(닉네임·잠금·대표 지정)와 랭킹 공개 설정. 앱과 같은 서버 함수를 부르고, 규칙은 서버가 정한다. */
import { useCallback, useEffect, useState } from 'react';
import { RARITY_NAME, isRarity } from '@shared/rarity';
import * as act from './lib/actions';
import { Notice, useBusy, useNotice } from './pages-play';

export function PetManager() {
  const [pets, setPets] = useState<act.ManagedPet[] | null | undefined>(undefined);
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, run] = useBusy();
  const { notice, say } = useNotice();

  const reload = useCallback(async () => {
    const r = await act.fetchManagedPets();
    setPets(r.ok ? r.data : null);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  if (pets === undefined) return null;
  if (!pets || pets.length === 0) return null;

  const doIt = (fn: () => Promise<act.Result<unknown>>, ok: string) =>
    run(async () => {
      const r = await fn();
      if (!r.ok) return say(false, r.message);
      say(true, ok);
      await reload();
    });

  return (
    <section className="card">
      <h2>내 동물 관리</h2>
      <p className="muted">닉네임(12자까지)을 짓고, 실수로 팔지 않게 잠그고, 대표 동물을 바꿀 수 있어요.</p>
      <Notice notice={notice} />
      <ul className="list">
        {pets.map((p) => {
          const draft = names[p.pet_id] ?? p.name ?? '';
          return (
            <li key={p.pet_id} className="row static">
              <span className="row-main">
                <strong>{p.name ? `${p.name} (${p.species_name})` : p.species_name}{p.equipped ? ' · 대표' : ''}</strong>
                <span className="muted">Lv.{p.level} · {isRarity(p.rarity) ? RARITY_NAME[p.rarity] : p.rarity}{p.listing_id ? ' · 경매장에 올라가 있어요' : ''}</span>
              </span>
              <span className="sellbox">
                <input value={draft} maxLength={12} placeholder="닉네임" aria-label={`${p.species_name} 닉네임`} onChange={(e) => setNames({ ...names, [p.pet_id]: e.target.value })} />
                <button className="btn small" disabled={busy || draft === (p.name ?? '')} onClick={() => void doIt(() => act.setPetName(p.pet_id, draft), '닉네임을 바꿨어요')}>저장</button>
                <button className="btn small" disabled={busy} aria-pressed={p.locked} onClick={() => void doIt(() => act.setPetLocked(p.pet_id, !p.locked), p.locked ? '잠금을 풀었어요' : '잠갔어요(팔기·조합에 쓰이지 않아요)')}>{p.locked ? '🔒 잠김' : '🔓 잠그기'}</button>
                <button className="btn small" disabled={busy || p.equipped || !!p.listing_id} onClick={() => void doIt(() => act.equipPet(p.pet_id), '대표 동물을 바꿨어요')}>대표로</button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function RankingVisibility() {
  const [visible, setVisible] = useState<boolean | null | undefined>(undefined);
  const [busy, run] = useBusy();
  const { notice, say } = useNotice();
  useEffect(() => {
    void act.fetchRankingVisible().then(setVisible);
  }, []);
  if (visible === undefined || visible === null) return null;
  const toggle = () =>
    run(async () => {
      const r = await act.setRankingVisible(!visible);
      if (!r.ok) return say(false, r.message);
      setVisible(!visible);
      say(true, !visible ? '랭킹에 보여요' : '랭킹에서 숨겼어요');
    });
  return (
    <div>
      <label className="check">
        <input type="checkbox" checked={visible} disabled={busy} onChange={() => void toggle()} /> 내 이름을 랭킹에 보여 주기
      </label>
      <Notice notice={notice} />
    </div>
  );
}
