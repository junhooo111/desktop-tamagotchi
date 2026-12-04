import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { NeedLogin, Profile, Ranking } from './pages';
import { Market, PlayCollection, PlayFriends } from './pages-play';
import { MyPet } from './pages-pet';
import { MyCard } from './pages-card';
import { Fusion } from './pages-fuse';
import { Sitting } from './pages-sitting';
import { Home } from './pages-home';
import { APP_NAME } from './brand';
import { go, useRoute } from './lib/router';
import { isDemo } from './lib/demo';
import { signInWithGithub, signOut, supabase } from './lib/supabase';

function useSession(): { session: Session | null; ready: boolean } {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return { session, ready };
}

const NAV: Array<[string, string]> = [
  ['/', '홈'],
  ['/pet', '내 펫'],
  ['/me', '내 컬렉션'],
  ['/fuse', '조합'],
  ['/sitting', '펫 시터'],
  ['/card', '프로필 카드'],
  ['/market', '경매장'],
  ['/friends', '친구'],
  ['/ranking', '랭킹'],
];

export function App() {
  const route = useRoute();
  const { session, ready } = useSession();
  const loggedIn = !!session || isDemo();
  const path = route.name === 'home' ? '/' : route.name === 'profile' ? '/u' : `/${route.name}`;
  const login = (session?.user.user_metadata as { user_name?: string } | undefined)?.user_name;

  let page;
  if (route.name === 'profile') page = <Profile login={route.login} />;
  else if (route.name === 'home') page = <Home />;
  else if (!ready) page = <p className="muted center">불러오는 중…</p>;
  else if (!loggedIn) page = <NeedLogin />;
  else if (route.name === 'me') page = <PlayCollection />;
  else if (route.name === 'friends') page = <PlayFriends />;
  else if (route.name === 'market') page = <Market />;
  else if (route.name === 'pet') page = <MyPet />;
  else if (route.name === 'card') page = <MyCard />;
  else if (route.name === 'fuse') page = <Fusion />;
  else if (route.name === 'sitting') page = <Sitting />;
  else page = <Ranking />;

  return (
    <>
      <header className="top">
        <a className="brand" href="#/" onClick={() => go('/')}>🐣 <span>{APP_NAME}</span></a>
        <nav aria-label="주 메뉴">
          {NAV.map(([to, name]) => (
            <a key={to} href={`#${to}`} className={path === to ? 'on' : ''} aria-current={path === to ? 'page' : undefined}>
              {name}
            </a>
          ))}
        </nav>
        <div className="account">
          {loggedIn ? (
            <>
              {login && <a href={`#/u/${encodeURIComponent(login)}`}>{login}</a>}
              <button className="btn small" onClick={() => void signOut()}>로그아웃</button>
            </>
          ) : (
            <button className="btn small primary" onClick={() => void signInWithGithub()}>GitHub 로그인</button>
          )}
        </div>
      </header>
      <main>{page}</main>
    </>
  );
}
