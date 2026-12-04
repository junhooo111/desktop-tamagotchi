import { useEffect, useMemo, useState } from 'react';
import { COSMETIC_ITEMS, type CosmeticKind } from '@shared/cosmetics';
import { RARITY_COLOR, RARITY_NAME } from '@shared/rarity';
import { SPECIES, hasLegendForm, type SpeciesId } from '@shared/species';
import { levelOf } from '@shared/pet';
import { CosmeticCard, GradeTag } from './components/Cosmetic';
import { Pet } from './components/Pet';
import { METRICS, fetchFriends, fetchLeaderboard, fetchMyCollection, fetchPublicProfile, type FriendRow, type Metric, type MyCollection, type PublicProfile, type RankRow } from './lib/data';
import { go } from './lib/router';
import { RankingVisibility } from './pages-manage';
import { signInWithGithub } from './lib/supabase';

/** 불러오는 중·실패 같은 상태를 한 군데에서 보여 준다 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]): { data: T | undefined; loading: boolean } {
  const [state, setState] = useState<{ data: T | undefined; loading: boolean }>({ data: undefined, loading: true });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    void load().then((data) => alive && setState({ data, loading: false }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

function NeedLogin() {
  return (
    <div className="empty">
      <p>로그인하면 볼 수 있어요.</p>
      <button className="btn primary" onClick={() => void signInWithGithub()}>GitHub 로 로그인</button>
    </div>
  );
}

export function Profile({ login }: { login: string }) {
  const { data, loading } = useLoad<PublicProfile>(() => fetchPublicProfile(login), [login]);
  if (loading) return <p className="muted center">불러오는 중…</p>;
  if (!data?.found) {
    return (
      <div className="empty">
        <p><strong>{login}</strong> 님의 펫을 찾지 못했어요.</p>
        <p className="muted">앱에 한 번도 로그인하지 않았거나, GitHub 이름이 달라요.</p>
        <button className="btn" onClick={() => go('/')}>처음으로</button>
      </div>
    );
  }
  const extras = (data.extras ?? {}) as { variant?: 'pastel'; accessory?: string; neck?: string; effect?: string; name?: string };
  return (
    <>
      <section className="card profile">
        <Pet speciesId={data.speciesId ?? 'rabbit'} xp={data.xp ?? 0} size={160} style={extras} label={`${data.login} 님의 펫`} />
        <div>
          <h1>{data.login}</h1>
          <p className="muted">{extras.name ? `${extras.name} · ` : ''}레벨 {levelOf(data.xp ?? 0)} · 동물 {data.speciesCount}종 수집</p>
          <p><a href={`https://github.com/${data.login}`} target="_blank" rel="noreferrer">GitHub 프로필 ↗</a></p>
        </div>
      </section>
      {data.cardSvg && (
        <section className="card">
          <h2>움직이는 카드</h2>
          <img className="cardimg" alt={`${data.login} 님의 펫 카드`} src={`data:image/svg+xml;utf8,${encodeURIComponent(data.cardSvg)}`} />
          <p className="muted">GitHub 프로필 README 에 이 카드를 붙일 수 있어요(앱의 `프로필 카드 내보내기`).</p>
        </section>
      )}
    </>
  );
}

export function Ranking() {
  const [metric, setMetric] = useState<Metric>('species');
  const { data, loading } = useLoad<RankRow[] | null>(() => fetchLeaderboard(metric), [metric]);
  const label = useMemo(() => METRICS.find((m) => m[0] === metric)?.[1] ?? '', [metric]);
  return (
    <>
      <h1>랭킹</h1>
      <div className="chips" role="tablist">
        {METRICS.map(([id, name]) => (
          <button key={id} role="tab" aria-selected={metric === id} className={`chip${metric === id ? ' on' : ''}`} onClick={() => setMetric(id)}>
            {name}
          </button>
        ))}
      </div>
      {loading ? (
        <p className="muted center">불러오는 중…</p>
      ) : !data ? (
        <div className="empty"><p>랭킹을 불러오지 못했어요.</p></div>
      ) : data.length === 0 ? (
        <div className="empty"><p>아직 랭킹이 비어 있어요.</p></div>
      ) : (
        <ol className="list ranks">
          {data.map((r) => (
            <li key={`${r.rank}-${r.github_login}`}>
              <button className={`row${r.is_me ? ' me' : ''}`} onClick={() => go(`/u/${encodeURIComponent(r.github_login)}`)}>
                <span className="rank">{r.rank}</span>
                {r.avatar_url ? <img className="avatar" src={r.avatar_url} alt="" width={36} height={36} /> : <span className="avatar" />}
                <strong className="row-main">{r.github_login}</strong>
                <span className="value">{r.value.toLocaleString()} <small>{label}</small></span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <RankingVisibility />
      <p className="muted">설정에서 랭킹 공개를 끈 사람은 보이지 않아요. 등급은 {Object.values(RARITY_NAME).join(' · ')} 순서예요.</p>
    </>
  );
}

export { NeedLogin };
