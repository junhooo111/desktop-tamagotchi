import { describe, expect, it } from 'vitest';
import { refreshLatestYml } from './update-meta.js';

const YML = `version: 0.27.0
files:
  - url: Dotchi-Pet-Setup-0.27.0.exe
    sha512: onX425QkTptKVb2xIkKDAy+AWTe78s2jiq/SCJ7kQl79HG5aBAXhI/wuvteOGzi5GUrcn8ACFIeeDaDh2rhxZA==
    size: 123028610
path: Dotchi-Pet-Setup-0.27.0.exe
sha512: onX425QkTptKVb2xIkKDAy+AWTe78s2jiq/SCJ7kQl79HG5aBAXhI/wuvteOGzi5GUrcn8ACFIeeDaDh2rhxZA==
releaseDate: '2026-12-01T05:35:51.962Z'
`;
const NEW = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';

describe('latest.yml 갱신(서명 뒤 해시·크기)', () => {
  it('파일 목록의 sha512·size 와 맨 아래 sha512 를 모두 새 값으로 바꾸고 나머지는 그대로 둔다', () => {
    const out = refreshLatestYml(YML, NEW, 123_100_000);
    expect(out).toContain(`    sha512: ${NEW}\n    size: 123100000\n`);
    expect(out).toContain(`path: Dotchi-Pet-Setup-0.27.0.exe\nsha512: ${NEW}\n`);
    expect(out).not.toContain('onX425');
    expect(out).toContain('version: 0.27.0');
    expect(out).toContain("releaseDate: '2026-12-01T05:35:51.962Z'");
  });

  it('줄 끝이 CRLF 여도 읽고, 이상한 값이나 못 찾는 파일은 던진다', () => {
    expect(refreshLatestYml(YML.replace(/\n/g, '\r\n'), NEW, 5)).toContain('size: 5');
    expect(() => refreshLatestYml(YML, 'not base64!', 5)).toThrow(/base64/);
    expect(() => refreshLatestYml(YML, NEW, 0)).toThrow(/size/);
    expect(() => refreshLatestYml('version: 1\n', NEW, 5)).toThrow(/찾지 못/);
  });
});
