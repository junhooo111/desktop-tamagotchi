/**
 * 종마다 고유한 행동(시그니처). 쉬고 있을 때 가끔, 그리고 메뉴의 "놀아 주기"에서 이 종만의 행동이 나온다.
 * 예: 펭귄은 배로 미끄러지고, 앵무새는 노래한다. 그림은 기존 프레임을 쓰고 움직임·효과로 보여 준다(animation.ts).
 *
 * 새 종을 추가하면 여기 {@link SIGNATURES} 에도 한두 개를 정한다(타입이 Record 라 빠뜨리면 타입 오류가 난다).
 * 종류별 모습은 animation.ts 의 playPose, 이동은 behavior.ts 의 stepPlay, 효과는 renderer.ts 에 있다.
 */
import type { PlayKind } from './motion.js';
import type { SpeciesId } from './species.js';
import type { Stage } from './pet.js';

/**
 * 시그니처 행동의 종류(PlayKind 중 종 전용인 것):
 *  call 소리 내기(음표) · slide 배로 미끄러지기 · pounce 웅크렸다 덮치기 · bound 통통 크게 뛰며 나아가기
 *  spin 제자리 빙글빙글 · shake 몸 털기 · munch 열매 먹기 · leaf 잎사귀 먹기 · float 물에 둥둥
 *  display 반짝이며 뽐내기 · hide 몸 말기(웅크려 숨기) · wallow 뒹굴기
 *  special 전설·히든 종만의 특수 행동(종마다 효과가 다르다: renderer 의 special-fx.ts, 카드는 card-signature.ts)
 */
export const SIGNATURE_KINDS = ['call', 'slide', 'pounce', 'bound', 'spin', 'shake', 'munch', 'leaf', 'float', 'display', 'hide', 'wallow', 'special'] as const satisfies readonly PlayKind[];

export const SIGNATURES: Record<SpeciesId, readonly PlayKind[]> = {
  rabbit: ['bound'], // 깡충깡충
  cat: ['pounce'], // 웅크렸다 덮치기
  dog: ['spin', 'shake'], // 꼬리 잡으려 빙글빙글, 몸 털기
  turtle: ['hide'], // 등딱지 속으로 쏙
  chick: ['call'], // 삐약
  duck: ['float', 'call'], // 물에 둥둥, 꽥꽥
  fox: ['pounce'], // 눈밭 사냥처럼 덮치기
  hamster: ['munch'], // 열매 오물오물
  bear: ['shake', 'munch'],
  pig: ['wallow'], // 뒹굴뒹굴
  squirrel: ['munch'], // 도토리 먹기
  mouse: ['munch', 'hide'], // 치즈 갉아먹기, 몸을 동그랗게 말고 숨기
  goat: ['bound', 'leaf'], // 바위 위 도약하듯 껑충, 풀 먹기
  tiger: ['pounce', 'call'], // 숨어 있다 덮치기, 어흥
  hedgehog: ['hide'], // 가시 공으로 말기
  deer: ['bound', 'leaf'], // 우아한 도약, 풀 먹기
  cow: ['call', 'leaf'], // 음메, 되새김
  owl: ['call'], // 부엉부엉
  sheep: ['leaf', 'shake'],
  otter: ['float'], // 누워서 둥둥
  alpaca: ['leaf'],
  parrot: ['call'], // 노래하기
  raccoon: ['munch'], // 먹이 씻어 먹기
  wolf: ['call'], // 하울링
  horse: ['bound', 'shake'], // 껑충, 갈기 털기
  panda: ['leaf'], // 대나무 먹방
  penguin: ['slide'], // 빙판 배 미끄러지기
  redpanda: ['leaf'],
  arcticfox: ['pounce'], // 눈 속 다이빙 덮치기
  peacock: ['display'], // 깃 뽐내기
  lion: ['call'], // 어흥
  koala: ['leaf'], // 유칼립투스
  kangaroo: ['bound'], // 캥거루 점프
  dragon: ['display', 'special'], // 불덩이 발사
  unicorn: ['display', 'bound', 'special'], // 무지개
  kumiho: ['display', 'pounce', 'special'], // 여우불
  griffin: ['display', 'call', 'special'], // 돌풍
  azure: ['display', 'float', 'special'], // 번개
  whitetiger: ['pounce', 'call', 'special'], // 포효 충격파
  tortoise: ['hide', 'special'], // 물 방벽
  phoenix: ['display', 'call', 'special'], // 불 뿜기
  qilin: ['display', 'bound', 'special'], // 서광
};

/** 이 종·단계가 할 수 있는 시그니처 행동(알은 아무것도 하지 않는다) */
export function signaturesOf(id: SpeciesId, stage: Stage): readonly PlayKind[] {
  return stage === 'egg' ? [] : SIGNATURES[id];
}
