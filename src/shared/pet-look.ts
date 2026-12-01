/**
 * 개체별 꾸미기: 마리마다 입고 있는 색·장식·목 장식·효과·소품.
 * 예전에는 꾸미기가 설정 하나라서 동물을 바꿔도 같은 꾸미기가 따라갔다. 이제 개체(OwnedPet.look)가 자기 꾸미기를 따로 기억하고,
 * 동물을 바꾸면 그 동물이 마지막으로 입던 모습으로 바뀐다. 순수 함수라서 파일·화면 없이 테스트한다.
 */
import { isEffect, isNeck, type Effect, type Neck } from './art/extras.js';
import { isProp, type Prop } from './art/props.js';
import { isAccessory, isVariant, type Accessory, type Variant } from './species.js';

export interface PetLook {
  variant: Variant;
  accessory: Accessory;
  neck: Neck;
  effect: Effect;
  prop: Prop;
}

/** 아무것도 안 입은 모습(처음 꺼내는 동물) */
export const NO_LOOK: PetLook = { variant: 'default', accessory: 'none', neck: 'none', effect: 'none', prop: 'none' };

/** 설정(또는 같은 값을 가진 객체)에서 지금 입은 꾸미기만 뽑는다 */
export const lookFromSettings = (s: PetLook): PetLook => ({ variant: s.variant, accessory: s.accessory, neck: s.neck, effect: s.effect, prop: s.prop });

export const sameLook = (a: PetLook | undefined, b: PetLook | undefined): boolean =>
  a !== undefined && b !== undefined && a.variant === b.variant && a.accessory === b.accessory && a.neck === b.neck && a.effect === b.effect && a.prop === b.prop;

/** 저장 파일에서 읽는다. 객체가 아니면 undefined(= 저장된 모습 없음), 칸마다 이상한 값은 "없음"으로 바꾼다. */
export function sanitizeLook(raw: unknown): PetLook | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  return {
    variant: isVariant(r['variant']) ? r['variant'] : NO_LOOK.variant,
    accessory: isAccessory(r['accessory']) ? r['accessory'] : NO_LOOK.accessory,
    neck: isNeck(r['neck']) ? r['neck'] : NO_LOOK.neck,
    effect: isEffect(r['effect']) ? r['effect'] : NO_LOOK.effect,
    prop: isProp(r['prop']) ? r['prop'] : NO_LOOK.prop,
  };
}
