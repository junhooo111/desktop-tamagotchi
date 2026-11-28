/**
 * 서버(Supabase) 연결. 앱과 같은 프로젝트·같은 공개 키를 쓴다(@shared/backend 와 같은 값).
 * 환경 변수 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 로 덮어쓸 수 있다.
 */
import { createClient } from '@supabase/supabase-js';
import { BACKEND } from '@shared/backend';

const url = import.meta.env.VITE_SUPABASE_URL ?? BACKEND.url;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY ?? BACKEND.anonKey;

export const supabase = createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });

/** GitHub 로그인. 끝나면 지금 보던 주소로 돌아온다(그 주소가 Supabase 의 Redirect URLs 에 있어야 한다). */
export async function signInWithGithub(): Promise<void> {
  await supabase.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: window.location.origin + window.location.pathname } });
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}
