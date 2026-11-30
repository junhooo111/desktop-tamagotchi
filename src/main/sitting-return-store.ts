/**
 * 돌아온 펫의 결과를 합치는 도중에 앱이 꺼져도 잃지 않도록, 합치기 전에 파일에 적어 둔다.
 * 순서: 서버에 "받았다(ack)" 알림(서버는 처음 한 번만 first=true) → 이 파일에 기록 → 내 펫에 합치고 저장 → 파일 지움.
 * 앱이 중간에 꺼지면 다음에 켤 때 이 파일이 남아 있으므로 이어서 합친다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeReturn, type SittingReturn } from '../shared/sitting-return.js';

export const PENDING_FILE = 'sitting-return.json';

export function savePending(dir: string, ret: SittingReturn): void {
  const file = path.join(dir, PENDING_FILE);
  const tmp = file + '.tmp';
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(ret), 'utf8');
  fs.renameSync(tmp, file);
}

/** 합치지 못한 결과가 있으면 읽는다(없거나 깨졌으면 null). */
export function loadPending(dir: string): SittingReturn | null {
  try {
    return sanitizeReturn(JSON.parse(fs.readFileSync(path.join(dir, PENDING_FILE), 'utf8')));
  } catch {
    return null;
  }
}

export function clearPending(dir: string): void {
  try {
    fs.rmSync(path.join(dir, PENDING_FILE), { force: true });
  } catch {
    /* 이미 없다 */
  }
}
