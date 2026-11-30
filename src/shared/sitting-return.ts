/**
 * 펫 맡아주기: 주인 쪽에서 "여행 중"을 표시하고, 끝나고 돌아온 펫의 결과를 내 펫에 합치는 규칙.
 * 순수 함수라서 창·서버 없이 시험한다(설계 docs/pet-sitting-design.md 3.5).
 *
 * 합치는 규칙
 *   - 배부름·기분·청결은 서버가 끝난 시각에 계산한 값으로 바꾼다(여행 중 내 PC 의 값은 의미가 없다).
 *   - 경험치는 내 PC 의 값에 "돌보미가 쌓아 준 몫"을 더한다(여행 중 내 PC 에서 다른 경로로 얻은 경험치를 잃지 않는다).
 *   - 마지막 시간 기록(lastTickAt)은 지금으로 맞춰서, 여행 시간만큼 한꺼번에 굶지 않게 한다.
 *   - 종이 다르면(여행 중에 동물을 바꾼 이상한 경우) 아무것도 바꾸지 않는다.
 */
import { gainXp, type PetState } from './pet.js';
import type { SittingView } from './sitting.js';

export interface SittingReturn {
  id: string;
  species_id: string;
  hunger: number;
  happiness: number;
  clean: number;
  /** 돌보미가 쌓아 준 경험치 */
  xp_gained: number;
  care_count: number;
  sitter_login: string;
}

const clamp = (v: number): number => Math.min(100, Math.max(0, v));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 끝난 맡김(주인이 본 모습)에서 합칠 결과를 뽑는다. 값이 모자라면 null. */
export function returnFromView(s: SittingView): SittingReturn | null {
  if (s.role !== 'owner' || s.status !== 'ended') return null;
  if (!s.species_id || !finite(s.hunger) || !finite(s.happiness) || !finite(s.clean)) return null;
  return { id: s.id, species_id: s.species_id, hunger: s.hunger, happiness: s.happiness, clean: s.clean, xp_gained: Math.max(0, Math.floor(s.xp_gained ?? 0)), care_count: s.care_count, sitter_login: s.sitter_login ?? '' };
}

/** 저장해 둔 결과(파일)를 안전하게 읽는다. */
export function sanitizeReturn(raw: unknown): SittingReturn | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r['id'] !== 'string' || !/^[0-9a-f-]{36}$/.test(r['id'])) return null;
  if (typeof r['species_id'] !== 'string' || !/^[a-z0-9_]{1,40}$/.test(r['species_id'])) return null;
  if (!finite(r['hunger']) || !finite(r['happiness']) || !finite(r['clean']) || !finite(r['xp_gained']) || !finite(r['care_count'])) return null;
  return {
    id: r['id'],
    species_id: r['species_id'],
    hunger: clamp(r['hunger']),
    happiness: clamp(r['happiness']),
    clean: clamp(r['clean']),
    xp_gained: Math.min(100_000, Math.max(0, Math.floor(r['xp_gained']))),
    care_count: Math.max(0, Math.floor(r['care_count'])),
    sitter_login: typeof r['sitter_login'] === 'string' ? r['sitter_login'].slice(0, 40) : '',
  };
}

/** 돌아온 결과를 내 펫에 합친다. 합쳤으면 applied = true, note 는 레벨업·부화 같은 덧말. */
export function mergeReturn(pet: PetState, ret: SittingReturn, now: number): { pet: PetState; applied: boolean; note: string } {
  if (pet.speciesId !== ret.species_id) return { pet, applied: false, note: '' };
  const base: PetState = { ...pet, hunger: clamp(ret.hunger), happiness: clamp(ret.happiness), clean: clamp(ret.clean), lastTickAt: Math.max(now, pet.lastTickAt) };
  const gained = gainXp(base, Math.max(0, Math.floor(ret.xp_gained)));
  return { pet: gained.pet, applied: true, note: gained.note };
}

/** 여행 중에 메뉴의 상태 막대로 보여 줄 펫(서버가 계산한 상태). 값이 없으면 그대로. */
export function awayLook(pet: PetState, s: SittingView): PetState {
  return {
    ...pet,
    hunger: finite(s.hunger) ? clamp(s.hunger) : pet.hunger,
    happiness: finite(s.happiness) ? clamp(s.happiness) : pet.happiness,
    clean: finite(s.clean) ? clamp(s.clean) : pet.clean,
  };
}

/** 돌아왔을 때 펫이 하는 말 */
export function returnText(ret: SittingReturn, note: string, L: (ko: string, en: string) => string): string {
  const who = ret.sitter_login || L('친구', 'a friend');
  const cares = ret.care_count;
  const xp = ret.xp_gained;
  return L(
    `🏠 다녀왔어요! ${who} 님이 ${cares}번 돌봐 줬어요${xp > 0 ? ` · 경험치 +${xp}` : ''}${note}`,
    `🏠 I'm back! ${who} looked after me ${cares} time(s)${xp > 0 ? ` · XP +${xp}` : ''}`,
  );
}
