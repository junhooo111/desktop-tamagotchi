import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SittingReturn } from '../shared/sitting-return.js';
import { PENDING_FILE, clearPending, loadPending, savePending } from './sitting-return-store.js';

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sit-ret-'));
const ret: SittingReturn = { id: '22222222-2222-2222-2222-222222222222', species_id: 'cat', hunger: 60, happiness: 50, clean: 40, xp_gained: 12, care_count: 3, sitter_login: 'lee' };

describe('합치기 보관 파일', () => {
  it('저장하면 그대로 읽히고, 지우면 사라진다', () => {
    const d = dir();
    expect(loadPending(d)).toBeNull();
    savePending(d, ret);
    expect(loadPending(d)).toEqual(ret);
    clearPending(d);
    expect(loadPending(d)).toBeNull();
    expect(fs.existsSync(path.join(d, PENDING_FILE))).toBe(false);
    clearPending(d); // 이미 없어도 오류가 없다
  });

  it('깨진 파일이나 이상한 값은 null 이라 앱이 멈추지 않는다', () => {
    const d = dir();
    fs.writeFileSync(path.join(d, PENDING_FILE), '{not json');
    expect(loadPending(d)).toBeNull();
    fs.writeFileSync(path.join(d, PENDING_FILE), JSON.stringify({ ...ret, id: 'bad' }));
    expect(loadPending(d)).toBeNull();
  });

  it('덮어써도 임시 파일이 남지 않는다', () => {
    const d = dir();
    savePending(d, ret);
    savePending(d, { ...ret, xp_gained: 99 });
    expect(loadPending(d)?.xp_gained).toBe(99);
    expect(fs.readdirSync(d)).toEqual([PENDING_FILE]);
  });
});
