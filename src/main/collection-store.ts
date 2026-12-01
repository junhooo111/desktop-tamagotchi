/** 컬렉션(가진 동물·뽑기권)을 JSON 파일로 저장·복원한다. */
import fs from 'node:fs';
import path from 'node:path';
import { legacyOwned, sanitizeCollection, type Collection } from '../shared/collection.js';
import { ACCESSORIES, VARIANTS } from '../shared/species.js';

/** 파일이 없거나 깨졌으면 null(호출한 쪽이 예전 저장에서 옮겨 온다). */
export function loadCollection(file: string): Collection | null {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    backupOldShape(file, raw);
    return sanitizeCollection(raw, ACCESSORIES, VARIANTS);
  } catch {
    return null;
  }
}

/** v0.21 이전 모양(종마다 한 마리)의 파일을 처음 읽을 때, 새 모양으로 바뀌기 전의 파일을 한 번 복사해 둔다(진행을 잃지 않게). */
function backupOldShape(file: string, raw: Record<string, unknown>): void {
  if (typeof raw !== 'object' || raw === null || 'pets' in raw || !('owned' in raw)) return;
  const bak = `${file}.before-individual-pets.json`;
  try {
    if (!fs.existsSync(bak)) fs.copyFileSync(file, bak);
  } catch {
    // 복사에 실패해도 불러오기는 계속한다
  }
}

/** 임시 파일에 쓴 뒤 바꿔치기해서, 쓰는 도중 꺼져도 파일이 깨지지 않게 한다. */
export function saveCollection(file: string, collection: Collection): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ...collection, owned: legacyOwned(collection), ...(Object.keys(collection.pets).length === 0 ? { noPets: true } : {}) }, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}
