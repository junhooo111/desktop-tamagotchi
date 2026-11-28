/**
 * 친구 펫 동행: 데리고 다니는 친구를 기억하고, 화면에 보낼 모습을 만들고, 한 시간마다 서버가 정한 보너스를 받아 온다.
 * main.ts 의 전역에 기대지 않도록 필요한 것은 deps 로 받는다(따로 시험할 수 있다).
 */
import { isEffect, isNeck, type Effect, type Neck } from '../shared/art/extras.js';
import { isProp, type Prop } from '../shared/art/props.js';
import { companionStage } from '../shared/companion.js';
import { isAccessory, isSpeciesId, isVariant, type Accessory, type Variant } from '../shared/species.js';
import type { PetView } from '../shared/view.js';
import type { CompanionInfo, ServerGame } from './server-game.js';

export interface CompanionDeps {
  game: () => ServerGame | null | undefined;
  serverOn: () => boolean;
  /** 설정의 "친구 펫 보여 주기" */
  enabled: () => boolean;
  /** 화면을 다시 보낸다(모습이 바뀌었을 때) */
  sendView: () => void;
  /** 내 펫이 경험치를 받는다. 레벨업 같은 덧말이 있으면 돌려준다. */
  gainPetXp: (xp: number) => string;
  /** 일일 미션 '친구와 함께' 를 채운다 */
  onTogether: () => void;
  say: (text: string) => void;
  L: (ko: string, en: string) => string;
}

/** 친구가 꾸민 모습(서버가 허용 목록으로 걸러 둔 값이지만 한 번 더 확인한다). */
export function companionLook(extras: Record<string, unknown> | null | undefined): { variant?: Variant; accessory?: Accessory; neck?: Neck; effect?: Effect; prop?: Prop } {
  const e = extras ?? {};
  return {
    ...(isVariant(e['variant']) ? { variant: e['variant'] } : {}),
    ...(isAccessory(e['accessory']) ? { accessory: e['accessory'] } : {}),
    ...(isNeck(e['neck']) ? { neck: e['neck'] } : {}),
    ...(isEffect(e['effect']) ? { effect: e['effect'] } : {}),
    ...(isProp(e['prop']) && e['prop'] !== 'none' ? { prop: e['prop'] } : {}),
  };
}

export function createCompanion(d: CompanionDeps) {
  let current: CompanionInfo | null = null;

  const fingerprint = (): string => `${current?.species_id}:${current?.pet_xp}:${current?.friendship_id}:${JSON.stringify(current?.extras ?? null)}`;

  /** 데리고 다니는 친구를 서버에서 다시 읽어 화면에 반영한다. */
  async function refresh(): Promise<void> {
    const before = fingerprint();
    const game = d.game();
    current = d.serverOn() && game && d.enabled() ? await game.companionCurrent() : null;
    if (before !== fingerprint()) d.sendView();
  }

  /** 펫 화면에 보낼 친구 펫(없으면 undefined) */
  function view(): PetView['companion'] | undefined {
    const c = current;
    if (!c || !d.enabled() || !d.serverOn() || !isSpeciesId(c.species_id)) return undefined;
    return { speciesId: c.species_id, stage: companionStage(c.species_id, c.pet_xp), ...companionLook(c.extras) };
  }

  /** 동행 보너스: 서버가 한 시간에 한 번 정해 준 만큼 내 펫이 경험치를 받고, 친구가 쌓아 준 몫도 가져온다. */
  async function loop(): Promise<void> {
    const game = d.game();
    if (!d.serverOn() || !game) return;
    await refresh();
    let xp = 0;
    if (current && d.enabled()) {
      const t = await game.companionTick();
      if (t?.granted) {
        xp += t.pet_xp;
        d.onTogether();
      }
    }
    // 친구가 나를 데리고 다닌 몫(설정과 상관없이 받아 간다. 이미 서버가 상한을 지켜 쌓았다)
    xp += await game.companionClaim();
    if (xp <= 0) return;
    const note = d.gainPetXp(xp);
    d.say(d.L(`🐾 친구 펫과 함께해서 경험치 +${xp}${note ? ' · ' + note : ''}`, `🐾 Time with a friend's pet: +${xp} XP${note ? ' · ' + note : ''}`));
  }

  return { refresh, loop, view, friendshipId: (): string | null => current?.friendship_id ?? null };
}
