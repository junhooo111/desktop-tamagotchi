import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SeenStore } from './seen-store.js';

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'seen-')), 'seen.json');

describe('SeenStore', () => {
  it('처음 보는 열쇠는 지금 시각으로 시작하고, 다음부터는 기록된 시각을 돌려준다', () => {
    const s = new SeenStore(tmp());
    expect(s.startOrGet('a', '2026-01-01T00:00:00Z')).toBeUndefined();
    expect(s.startOrGet('a', '2030-01-01T00:00:00Z')).toBe('2026-01-01T00:00:00Z');
  });

  it('두 저장소가 같은 파일을 써도 서로의 열쇠를 덮지 않는다', () => {
    const file = tmp();
    const a = new SeenStore(file);
    const b = new SeenStore(file);
    a.mark('x', '1');
    b.mark('y', '2');
    a.mark('z', '3');
    expect([a.get('x'), a.get('y'), a.get('z')]).toEqual(['1', '2', '3']);
  });

  it('파일이 없거나 깨져 있어도 죽지 않는다', () => {
    const file = tmp();
    fs.writeFileSync(file, '{깨진');
    const s = new SeenStore(file);
    expect(s.get('x')).toBeUndefined();
    s.mark('x', '1');
    expect(s.get('x')).toBe('1');
    expect(new SeenStore(() => file).get('x')).toBe('1'); // 경로를 함수로 줘도 된다
  });
});
