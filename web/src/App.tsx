import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Collection, Friends, Home, NeedLogin, Profile, Ranking } from './pages';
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
  ['/me', '내 컬렉션'],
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
  else if (route.name === 'home') page = <Home loggedIn={loggedIn} />;
  else if (!ready) page = <p className="muted center">불러오는 중…</p>;
  else if (!loggedIn) page = <NeedLogin />;
  else if (route.name === 'me') page = <Collection />;
  else if (route.name === 'friends') page = <Friends />;
  else page = <Ranking />;

  return (
    <>
      <header className="top">
        <a className="brand" href="#/" onClick={() => go('/')}>🐣 <span>Desktop Tamagotchi</span></a>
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
      <footer className="foot">
        <span>앱과 같은 계정·같은 규칙을 써요.</span>
        <a href="https://github.com/junhooo111/desktop-tamagotchi" target="_blank" rel="noreferrer">GitHub</a>
      </footer>
    </>
  );
}
