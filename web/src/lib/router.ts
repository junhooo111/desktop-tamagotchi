import { useEffect, useState } from 'react';

/** 해시 라우터: 정적 호스팅에서 따로 설정 없이 동작한다. 예) #/u/octocat */
export type Route = { name: 'home' } | { name: 'profile'; login: string } | { name: 'me' } | { name: 'friends' } | { name: 'ranking' } | { name: 'market' } | { name: 'pet' } | { name: 'card' } | { name: 'fuse' } | { name: 'sitting' };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'u' && parts[1]) return { name: 'profile', login: decodeURIComponent(parts[1]) };
  if (parts[0] === 'me') return { name: 'me' };
  if (parts[0] === 'friends') return { name: 'friends' };
  if (parts[0] === 'ranking') return { name: 'ranking' };
  if (parts[0] === 'market') return { name: 'market' };
  if (parts[0] === 'pet') return { name: 'pet' };
  if (parts[0] === 'card') return { name: 'card' };
  if (parts[0] === 'fuse') return { name: 'fuse' };
  if (parts[0] === 'sitting') return { name: 'sitting' };
  return { name: 'home' };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = (): void => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const go = (path: string): void => {
  window.location.hash = path;
};
