/**
 * 화면에 나와 있는 펫과 컬렉션의 "키우는 동물"을 어떻게 맞출지 정한다.
 * 키우던 동물이 팔리거나 조합·먹이기에 쓰여 사라졌을 때, 서버가 키우는 동물을 바꿨을 때, 가진 동물이 없다가 새로 생겼을 때 쓴다.
 * 가진 동물이 하나도 없으면 화면에는 알 자리표시자를 보여 준다(컬렉션에는 넣지 않는다). 순수 함수라서 시계·화면 없이 테스트한다.
 */
import { activeOwned, type Collection, type OwnedPet } from './collection.js';
import type { PetState } from './pet.js';

export type ShownPetPlan =
  /** 이미 맞다: 화면의 살아 있는 상태를 그대로 둔다 */
  | { kind: 'keep' }
  /** 같은 동물이 서버 id 만 새로 받았다: 화면 상태는 그대로 두고 어느 개체인지만 바꾼다 */
  | { kind: 'rename'; shownId: string }
  /** 다른 동물이 키우는 동물이 됐다: 그 동물로 화면을 바꾼다 */
  | { kind: 'adopt'; shownId: string; owned: OwnedPet }
  /** 가진 동물이 없어졌다: 알 자리표시자로 바꾼다 */
  | { kind: 'egg' };

/**
 * @param shownId 화면의 펫이 지금 어느 개체인가(빈 문자열이면 가진 동물이 없어 알 자리표시자를 보여 주는 중)
 * @param pet 화면의 펫(살아 있는 상태)
 */
export function planShownPet(c: Collection, shownId: string, pet: PetState): ShownPetPlan {
  const raised = activeOwned(c);
  if (!raised) return shownId !== '' || pet.xp !== 0 ? { kind: 'egg' } : { kind: 'keep' };
  if (raised.id === shownId) return { kind: 'keep' };
  // 서버가 id 를 새로 붙여 준 같은 동물(옛 저장에서 풀어 낸 동물): 화면에 보이던 개체가 사라졌고 종·경험치가 같다
  const sameAnimal = shownId !== '' && !c.pets[shownId] && raised.pet.speciesId === pet.speciesId && Math.abs(raised.pet.xp - pet.xp) < 1;
  return sameAnimal ? { kind: 'rename', shownId: raised.id } : { kind: 'adopt', shownId: raised.id, owned: raised };
}
