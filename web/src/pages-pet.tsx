import { useEffect, useState } from 'react';
import { effectiveStage, levelOf, stageOf } from '@shared/pet';
import { xpProgress } from '@shared/card';
import { Pet } from './components/Pet';
import { GradeTag } from './components/Cosmetic';
import { fetchMyPet, type MyPetView } from './lib/data';
import { getSpecies, type SpeciesId } from '@shared/species';

const STAGE_NAME = { egg: '알', baby: '새끼', adult: '성체', legend: '전설' } as const;

function ago(iso: string): string {
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(sec)) return '';
  if (sec < 90) return '방금';
  if (sec < 3600) return `${Math.round(sec / 60)}분 전`;
  if (sec < 86400) return `${Math.round(sec / 3600)}시간 전`;
  return `${Math.round(sec / 86400)}일 전`;
}

function StatBar({ label, value, tone }: { label: string; value: number; tone: 'food' | 'mood' | 'clean' }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="stat">
      <span>{label}</span>
      <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label}>
        <span className={`fill ${tone}`} style={{ width: `${v}%` }} />
      </div>
      <b>{v}</b>
    </div>
  );
}

/** 내 펫: 앱이 마지막으로 계정에 맞춰 둔 저장분(스냅샷)에서 읽는다. 읽기만 한다 — 돌보기는 앱에서 한다. */
export function MyPet() {
  const [data, setData] = useState<MyPetView | null | undefined>(undefined);
  useEffect(() => {
    void fetchMyPet().then(setData);
  }, []);
  // 몇 초마다 현재 시각을 다시 계산해서 배고픔 같은 값이 흘러가는 것을 보여 준다
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  if (data === undefined) return <p className="muted center">불러오는 중…</p>;
  if (data === null) {
    return (
      <div className="empty">
        <p>아직 앱과 맞춘 기록이 없어요.</p>
        <p className="muted">앱에서 GitHub 로 로그인하면 펫 기록이 계정에 저장되고, 그러면 여기서 볼 수 있어요.</p>
      </div>
    );
  }

  const pet = data.petAt(now);
  const level = levelOf(pet.xp);
  const prog = xpProgress(pet.xp);
  const stage = effectiveStage(stageOf(pet), 'auto');
  const species = getSpecies(pet.speciesId as SpeciesId);

  return (
    <>
      <section className="card mypet">
        <Pet speciesId={pet.speciesId} xp={pet.xp} size={176} style={data.look} label="내 펫" />
        <div className="mypet-main">
          <h1>{data.name || species.name}</h1>
          <p className="muted">
            {species.name} · {STAGE_NAME[stage]} · Lv.{level} <GradeTag rarity={species.rarity} />
          </p>
          <div className="stat">
            <span>경험치</span>
            <div className="bar" aria-label={`경험치 ${prog.into} / ${prog.need}`}><span className="fill xp" style={{ width: `${Math.round((prog.into / prog.need) * 100)}%` }} /></div>
            <b>{prog.into}/{prog.need}</b>
          </div>
          <StatBar label="배부름" value={pet.hunger} tone="food" />
          <StatBar label="기분" value={pet.happiness} tone="mood" />
          <StatBar label="청결" value={pet.clean} tone="clean" />
          <p className="muted small">
            앱이 마지막으로 계정에 맞춘 때: {ago(data.updatedAt)}{data.device ? ` (${data.device})` : ''}. 그 뒤로 시간이 흐른 만큼 배고픔·기분·청결을 계산해서 보여 줘요.
          </p>
        </div>
      </section>

      <p className="notice ok">
        펫을 쓰다듬고 밥을 주고 산책시키는 것은 앱에서 해요. 앱과 웹이 같은 펫을 동시에 돌보면 기록이 엇갈릴 수 있어서, 웹에서 돌보는 기능은 안전하게 합치는 방법을 만든 뒤에 열 예정이에요.
      </p>

      <section>
        <h2>가진 동물 {data.owned.length}마리</h2>
        <div className="grid">
          {data.owned.map((o) => (
            <div key={o.id} className="tile" style={{ ['--grade' as string]: 'var(--line)' }}>
              <Pet speciesId={o.id} xp={o.xp} size={72} />
              <div className="tile-name">{o.name || getSpecies(o.id as SpeciesId).name}</div>
              <div className="tile-sub">Lv.{levelOf(o.xp)}{o.count > 1 ? ` · ${o.count}번 만남` : ''}</div>
              {o.id === data.activeId && <div className="tile-sub">키우는 중</div>}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
