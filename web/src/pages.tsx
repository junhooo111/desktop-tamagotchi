import { useEffect, useMemo, useState } from 'react';
import { COSMETIC_ITEMS, type CosmeticKind } from '@shared/cosmetics';
import { RARITY_COLOR, RARITY_NAME } from '@shared/rarity';
import { SPECIES, hasLegendForm, type SpeciesId } from '@shared/species';
import { levelOf } from '@shared/pet';
import { CosmeticCard, GradeTag } from './components/Cosmetic';
import { Pet } from './components/Pet';
import { METRICS, fetchFriends, fetchLeaderboard, fetchMyCollection, fetchPublicProfile, type FriendRow, type Metric, type MyCollection, type PublicProfile, type RankRow } from './lib/data';
import { go } from './lib/router';
import { signInWithGithub } from './lib/supabase';

/** 불러오는 중·실패 같은 상태를 한 군데에서 보여 준다 */
function useLoad<T>(load: () => Promise<T>, deps: unknown[]): { data: T | undefined; loading: boolean } {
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

export function Home({ loggedIn }: { loggedIn: boolean }) {
  const [name, setName] = useState('');
  const sample: SpeciesId[] = ['cat', 'fox', 'dragon', 'panda', 'griffin'];
  return (
    <>
      <section className="hero">
        <div className="hero-pets">
          {sample.map((id, i) => (
            <div key={id} className="hero-pet" style={{ animationDelay: `${i * 0.25}s` }}>
              <Pet speciesId={id} xp={500} size={88} />
            </div>
          ))}
        </div>
        <h1>화면 구석에 사는 펫, 이제 웹에서도</h1>
        <p className="lead">GitHub 계정으로 키우는 데스크톱 펫. 모은 동물과 꾸미기, 친구, 랭킹을 여기서 구경하고 자랑해요.</p>
        <div className="actions">
          {loggedIn ? (
            <button className="btn primary" onClick={() => go('/me')}>내 컬렉션 보기</button>
          ) : (
            <button className="btn primary" onClick={() => void signInWithGithub()}>GitHub 로 로그인</button>
          )}
          <a className="btn" href="https://github.com/junhooo111/desktop-tamagotchi/releases/latest">앱 받기</a>
        </div>
      </section>
      <section className="card">
        <h2>친구의 펫 구경하기</h2>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim().replace(/^@/, '');
            if (n) go(`/u/${encodeURIComponent(n)}`);
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="GitHub 이름 (예: octocat)" maxLength={39} aria-label="GitHub 이름" />
          <button className="btn primary" type="submit">보기</button>
        </form>
        <p className="muted">앱에 한 번이라도 로그인한 사람의 공개 프로필을 볼 수 있어요. 로그인하지 않아도 돼요.</p>
      </section>
    </>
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

const KIND_TITLES: Array<[CosmeticKind, string]> = [
  ['accessory', '장식'],
  ['variant', '색'],
  ['neck', '목 장식'],
  ['effect', '효과'],
  ['prop', '소품'],
];

export function Collection() {
  const { data, loading } = useLoad<MyCollection | null>(fetchMyCollection, []);
  if (loading) return <p className="muted center">불러오는 중…</p>;
  if (!data) return <div className="empty"><p>컬렉션을 불러오지 못했어요. 앱에서 한 번 로그인한 계정인지 확인해 주세요.</p></div>;
  const ownedCos = new Set(data.cosmetics.map((c) => `${c.kind}:${c.item_id}`));
  const gachaItems = COSMETIC_ITEMS.filter((i) => i.gacha);
  const have = SPECIES.filter((s) => data.species[s.id] !== undefined).length;
  return (
    <>
      <section className="card summary">
        <div><strong>{have}<small> / {SPECIES.length}</small></strong><span>동물 도감</span></div>
        <div><strong>{gachaItems.filter((i) => ownedCos.has(`${i.kind}:${i.id}`)).length}<small> / {gachaItems.length}</small></strong><span>꾸미기</span></div>
        <div><strong>{data.tickets}</strong><span>뽑기권</span></div>
        <div><strong>{data.coins.toLocaleString()}</strong><span>게임머니</span></div>
      </section>
      <section>
        <h2>동물 도감</h2>
        <div className="grid">
          {SPECIES.map((s) => {
            const xp = data.species[s.id];
            const owned = xp !== undefined;
            const secret = s.rarity === 'hidden' && !owned;
            return (
              <div key={s.id} className={`tile${owned ? '' : ' locked'}`} style={{ ['--grade' as string]: s.rarity === 'hidden' ? '#ff6bd6' : RARITY_COLOR[s.rarity] }}>
                <Pet speciesId={s.id} xp={xp ?? 400} size={72} silhouette={!owned} />
                <div className="tile-name">{secret ? '???' : s.name}</div>
                <GradeTag rarity={s.rarity} />
                {owned && <div className="tile-sub">Lv.{levelOf(xp)}{hasLegendForm(s.id) && levelOf(xp) >= 10 ? ' · 전설 모습' : ''}</div>}
                {data.equippedSpeciesId === s.id && <div className="tile-sub">키우는 중</div>}
              </div>
            );
          })}
        </div>
      </section>
      {KIND_TITLES.map(([kind, title]) => (
        <section key={kind}>
          <h2>{title}</h2>
          <div className="grid">
            {gachaItems
              .filter((i) => i.kind === kind)
              .map((i) => (
                <CosmeticCard key={`${i.kind}:${i.id}`} kind={i.kind} item={i.id} owned={ownedCos.has(`${i.kind}:${i.id}`)} species={data.equippedSpeciesId ?? 'cat'} />
              ))}
          </div>
        </section>
      ))}
    </>
  );
}

export function Friends() {
  const { data, loading } = useLoad<FriendRow[] | null>(fetchFriends, []);
  if (loading) return <p className="muted center">불러오는 중…</p>;
  if (!data) return <div className="empty"><p>친구 목록을 불러오지 못했어요.</p></div>;
  const friends = data.filter((f) => f.status === 'friend');
  const incoming = data.filter((f) => f.status === 'incoming').length;
  return (
    <>
      <h1>친구 {friends.length}명</h1>
      {incoming > 0 && <p className="muted">받은 친구 요청 {incoming}개가 있어요. 앱에서 수락할 수 있어요(웹에서는 2단계에 지원해요).</p>}
      {friends.length === 0 ? (
        <div className="empty"><p>아직 친구가 없어요. 앱에서 GitHub 아이디로 친구 요청을 보내 보세요.</p></div>
      ) : (
        <div className="list">
          {friends.map((f) => {
            const pct = f.next_xp ? Math.min(100, Math.round((f.xp / f.next_xp) * 100)) : 100;
            return (
              <button key={f.friendship_id} className="row" onClick={() => go(`/u/${encodeURIComponent(f.login)}`)}>
                {f.species_id ? <Pet speciesId={f.species_id} xp={f.pet_xp ?? 0} size={56} /> : <div className="pet-empty" />}
                <div className="row-main">
                  <strong>{f.login}</strong>
                  <div className="bar" aria-label={`친밀도 ${f.xp}`}><span style={{ width: `${pct}%` }} /></div>
                  <span className="muted">친밀도 Lv.{f.level}{(f.companion_hours ?? 0) > 0 ? ` · 함께 다닌 시간 ${f.companion_hours}시간` : ''}</span>
                </div>
              </button>
            );
          })}
        </div>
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
      <p className="muted">설정에서 랭킹 공개를 끈 사람은 보이지 않아요. 등급은 {Object.values(RARITY_NAME).join(' · ')} 순서예요.</p>
    </>
  );
}

export { NeedLogin };
