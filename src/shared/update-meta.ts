/**
 * 자동 업데이트 정보(latest.yml) 갱신.
 * 설치 파일(.exe)에 코드 서명을 하면 파일 내용이 바뀌어서, 빌드 때 적어 둔 sha512 와 size 가 어긋난다.
 * 그대로 올리면 앱이 받은 파일의 해시가 안 맞는다며 업데이트를 거부하므로, 서명한 파일의 값으로 다시 적어야 한다.
 * 순수 함수라서 파일 없이 테스트한다(파일 읽기·해시 계산은 scripts/refresh-update-meta.mjs 가 맡는다).
 */

/** latest.yml 안의 sha512(파일 목록 안·맨 아래 둘)와 size 를 새 값으로 바꾼다. 줄 모양이 이상하면 던진다. */
export function refreshLatestYml(yml: string, sha512: string, size: number): string {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(sha512)) throw new Error('sha512 는 base64 문자열이어야 해요');
  if (!Number.isInteger(size) || size <= 0) throw new Error('size 는 양의 정수여야 해요');
  const lines = yml.split(/\r?\n/);
  let hashes = 0;
  let sizes = 0;
  const out = lines.map((line) => {
    const hash = /^(\s*(?:- )?sha512:\s*)\S+\s*$/.exec(line);
    if (hash) {
      hashes++;
      return `${hash[1]}${sha512}`;
    }
    const sz = /^(\s*size:\s*)\d+\s*$/.exec(line);
    if (sz) {
      sizes++;
      return `${sz[1]}${size}`;
    }
    return line;
  });
  // 파일 목록의 항목(sha512·size)과 맨 아래 sha512 가 모두 있어야 한다. 하나라도 못 찾으면 잘못된 파일이다.
  if (hashes < 2 || sizes < 1) throw new Error('latest.yml 에서 sha512·size 를 찾지 못했어요');
  return out.join('\n');
}
