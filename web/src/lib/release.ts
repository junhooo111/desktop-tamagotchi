import { useEffect, useState } from 'react';
import { REPO } from '../brand';

export interface LatestRelease {
  version: string;
  windows: string | null;
  macArm: string | null;
  macIntel: string | null;
}

/** GitHub 의 최신 릴리스에서 버전과 내려받기 주소를 읽는다. 못 읽으면 null(그러면 릴리스 페이지 링크만 보여 준다). */
export function useLatestRelease(): LatestRelease | null {
  const [rel, setRel] = useState<LatestRelease | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { accept: 'application/vnd.github+json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { tag_name?: string; assets?: Array<{ name: string; browser_download_url: string }> } | null) => {
        if (!alive || !j?.tag_name) return;
        const find = (re: RegExp): string | null => j.assets?.find((a) => re.test(a.name))?.browser_download_url ?? null;
        setRel({ version: j.tag_name.replace(/^v/, ''), windows: find(/Setup.*\.exe$/i), macArm: find(/mac-arm64\.zip$/i), macIntel: find(/mac-x64\.zip$/i) });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return rel;
}
