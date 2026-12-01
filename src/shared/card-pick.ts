/**
 * 프로필 카드에 그릴 한 마리를 고른다.
 * 카드의 레벨은 서버가 정한다: 카드 동물로 종을 고르면 그 종에서 경험치가 가장 높은 개체(0013 public_card_data), 안 고르면 지금 키우는 개체다.
 * 이름·장식·단계를 다른 개체 것으로 올리면 "다른 동물에 또 다른 동물의 닉네임과 모습이 붙는" 어긋남이 생기므로, 서버와 같은 규칙으로 한 마리를 고르고
 * 그 한 마리의 값만 쓴다. 색·장식·소품·표시 단계는 지금 키우는 한 마리의 설정이라, 고른 개체가 지금 키우는 개체일 때만 쓰고 아니면 기본 모습이다.
 * 순수 함수라서 시계·파일 없이 테스트한다.
 */
import { bestOf, type Collection, type OwnedPet } from './collection.js';
import type { SpeciesId } from './species.js';

export interface CardPick {
  /** 카드에 그릴 개체(없으면 컬렉션에 가진 동물이 없는 경우) */
  owned: OwnedPet | undefined;
  /** 그 개체가 지금 키우는 개체인가(그렇다면 설정의 색·장식·이름·단계를 쓴다) */
  isActive: boolean;
}

export function pickCardPet(c: Collection, chosen: SpeciesId | 'current'): CardPick {
  const active = c.pets[c.active];
  if (chosen === 'current') return { owned: active, isActive: active !== undefined };
  const best = bestOf(c, chosen);
  // 고른 종을 가지고 있지 않으면(저장 파일을 손으로 고친 경우 등) 지금 키우는 개체로 돌아간다
  if (!best) return { owned: active, isActive: active !== undefined };
  return { owned: best, isActive: best.id === c.active };
}
