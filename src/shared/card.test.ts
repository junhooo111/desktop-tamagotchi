import { describe, expect, it } from 'vitest';
import { renderProfileCard, xpProgress } from './card.js';
import { CARD_BACKGROUNDS } from './card-scenes.js';
import { buildCodex, emptyGrowth } from './growth.js';
import { createPet } from './pet.js';
import { DEFAULT_STYLE, SPECIES, type PetStyle } from './species.js';

const NOW = new Date(2026, 10, 26, 12).getTime();
const pet = (xp: number, speciesId: 'rabbit' | 'cat' | 'penguin' | 'chick' = 'rabbit') => ({
  ...createPet(speciesId, NOW),
  xp,
});
const input = (over: Partial<Parameters<typeof renderProfileCard>[0]> = {}) => ({
  pet: pet(302),
  style: DEFAULT_STYLE as PetStyle,
  ...over,
});

describe('xpProgress', () => {
  it('레벨 n 은 경험치 10*(n-1)^2 부터이고, 지금 레벨 안에서의 진행을 돌려준다', () => {
    expect(xpProgress(0)).toEqual({ level: 1, into: 0, need: 10 });
    expect(xpProgress(10)).toEqual({ level: 2, into: 0, need: 30 }); // 10 ~ 40
    expect(xpProgress(25)).toEqual({ level: 2, into: 15, need: 30 });
    expect(xpProgress(302)).toEqual({ level: 6, into: 52, need: 110 }); // 250 ~ 360
  });
});

describe('renderProfileCard: 마을을 돌아다니는 카드', () => {
  it('SVG 한 장이고 크기·접근성 설명이 있다(펫은 앱과 같은 32px)', () => {
    const svg = renderProfileCard(input());
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
    expect(svg).toContain('width="420" height="190"');
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="rabbit adult, level 6, walking around its house"');
    // 그림 한 칸이 1px 이라 칸 rect 는 폭·높이가 정수이고 32칸 안에 있다
    expect(svg).toMatch(/<g id="f_walk1"><path fill="#[0-9a-f]{6}" d="M\d+ \d+h\d+v1h-\d+z/);
  });

  it('이름·단계·레벨·경험치가 정보줄에 있다', () => {
    const svg = renderProfileCard(input());
    expect(svg).toContain('>RABBIT<');
    expect(svg).toContain('>ADULT<');
    expect(svg).toContain('>LV 6<');
    expect(svg).toContain('>52/110<');
  });

  it('도감·업적 기록을 칸으로 보여 준다', () => {
    const g = emptyGrowth();
    g.days = ['2026-11-25', '2026-11-26'];
    g.counters = { confirms: 6, fixes: 12, quizCorrect: 4, tips: 5, care: 53 };
    g.rules = { 'img-alt': { confirms: 2, fixes: 1 } } as typeof g.rules;
    const codex = buildCodex(g, { tipsSeen: 7 }, new Date(2026, 10, 26, 12).getTime());
    const svg = renderProfileCard(input({ codex }));
    for (const k of ['STREAK', 'CODEX', 'BADGES', 'FIXED', 'QUIZ', 'TIPS']) expect(svg, k).toContain(`>${k}<`);
    expect(svg).toContain('>2D<');
    expect(svg).toContain('>12<'); // FIXED
    expect(svg).toContain('>4<'); // QUIZ
    expect(svg).toContain(`>1/${codex.rulesTotal}<`);
    expect(svg).toContain(`>7/${codex.tipsTotal}<`);
  });

  it('이름이 있으면 종 이름 대신 크게 보여 주고 종·단계는 옆에 작게 둔다', () => {
    const svg = renderProfileCard(input({ name: '콩이' }));
    expect(svg).toContain('>콩이<');
    expect(svg).toContain('>RABBIT ADULT<');
    expect(svg).toContain('aria-label="콩이, rabbit adult');
    expect(renderProfileCard(input({ name: '<b>&' }))).not.toContain('<b>&');
  });

  it('이름이 비어 있으면 종 이름을 크게 보여 준다', () => {
    expect(renderProfileCard(input({ name: '  ' }))).toContain('>RABBIT<');
  });

  it('기록을 안 주면 기록 없는 상태로 그린다', () => {
    const svg = renderProfileCard(input());
    expect(svg).toContain('>0D<');
    expect(svg).toContain('>0/');
  });

  it('쓰는 프레임 그림을 한 번씩만 정의하고, 걷기 그림은 여러 걸음에 다시 쓴다', () => {
    const svg = renderProfileCard(input());
    for (const id of ['f_walk1', 'f_walk2', 'f_walk3', 'f_walk4', 'f_sitA', 'f_sitB', 'f_sleepA', 'f_sleepB', 'f_idleA']) {
      expect((svg.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, id).toBe(1);
    }
    expect((svg.match(/href="#f_walk1"/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(svg).toContain('scale(-1,1)'); // 돌아오는 길은 뒤집음
  });

  it('기본 배경은 밤 마을이고 계단·집·창문 불·자는 z 가 그려진다', () => {
    const svg = renderProfileCard(input());
    expect(svg).toContain('walking around its house');
    expect((svg.match(/fill="#3a3f6e"/g) ?? []).length).toBe(7); // 계단 3칸 + 위쪽 단 + 내려가는 계단 3칸
    expect(svg).toContain('fill="#ffd166"'); // 창문 불
    expect(svg).toContain('class="zz"');
  });

  it('CSS 애니메이션이 들어 있고 구간이 시간 순서대로 이어진다', () => {
    const svg = renderProfileCard(input());
    for (const k of ['on4', 'on2', 'zfloat']) expect(svg, k).toContain(`@keyframes ${k}`);
    expect(svg).toContain('animation:on4 0.6s step-end infinite');
    const spans = [...svg.matchAll(/@keyframes p(\d+)k\{(.*?)\}\}/g)].map((m) => {
      const pcts = [...(m[2] ?? '').matchAll(/([\d.]+)%\{opacity:1/g)].map((x) => Number(x[1]));
      return { first: Math.min(...pcts), last: Math.max(...pcts) };
    });
    expect(spans.length).toBeGreaterThan(5);
    for (let k = 1; k < spans.length; k++) expect(spans[k - 1]!.last).toBeLessThanOrEqual(spans[k]!.first + 0.05);
  });

  it('움직임 줄이기 설정을 존중한다(애니메이션을 끄고 출발 자리에 선다)', () => {
    const svg = renderProfileCard(input());
    expect(svg).toContain('prefers-reduced-motion:reduce');
    expect(svg).toContain('*{animation:none!important}');
    expect(svg).toContain('.still{opacity:1!important}');
  });

  it('이동량이 카드 안이다(위로 올라갈 뿐 땅 밑으로 내려가지 않는다)', () => {
    for (const background of CARD_BACKGROUNDS) {
      const svg = renderProfileCard(input({ background }));
      const petCss = [...svg.matchAll(/@keyframes p\d+(?:_\d+)?k\{.*?\}\}/g)].map((m) => m[0]).join('');
      const moves = [...petCss.matchAll(/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
      expect(moves.length, background).toBeGreaterThan(10);
      for (const m of moves) {
        expect(m.y, background).toBeLessThanOrEqual(8); // 효과(음표·반딧불)가 조금 내려가는 정도
        expect(m.y, background).toBeGreaterThanOrEqual(-60);
      }
    }
  });

  it('장식과 색 변형이 그림에 반영된다(내 펫의 모습 그대로)', () => {
    const plain = renderProfileCard(input());
    expect(renderProfileCard(input({ style: { variant: 'default', accessory: 'crown' } }))).not.toBe(plain);
    expect(renderProfileCard(input({ style: { variant: 'pastel', accessory: 'none' } }))).not.toBe(plain);
  });

  it('모든 동물로 만들 수 있고, 안전한 SVG 다(스크립트·외부 주소 없음, 따옴표 짝 맞음, 크기 적당)', () => {
    for (const s of SPECIES) {
      const svg = renderProfileCard(input({ pet: { ...pet(302), speciesId: s.id } }));
      expect(svg, s.id).toContain(s.id.toUpperCase());
      expect((svg.match(/"/g) ?? []).length % 2, s.id).toBe(0);
      expect(svg, s.id).not.toMatch(/undefined|NaN/);
      expect(svg, s.id).not.toMatch(/<script|onload=|javascript:|https?:\/\/(?!www\.w3\.org)/i);
      expect(svg.length, s.id).toBeLessThan(120_000);
    }
  });

  it('알이나 새끼도 만들어진다', () => {
    expect(renderProfileCard(input({ pet: pet(3) }))).toContain('>LV 1<');
    expect(renderProfileCard(input({ pet: pet(30) }))).toContain('>LV 2<');
  });

  it('같은 입력이면 같은 SVG 를 만든다(커밋 diff 가 깨끗하다)', () => {
    expect(renderProfileCard(input())).toBe(renderProfileCard(input()));
  });
});

describe('보여 줄 모습', () => {
  it('stage 를 주면 그 단계의 모습으로 그리고 단계 이름도 따라간다(레벨은 그대로)', () => {
    const adult = renderProfileCard(input());
    const baby = renderProfileCard(input({ stage: 'baby' }));
    expect(adult).toContain('>ADULT<');
    expect(baby).toContain('>BABY<');
    expect(baby).toContain('>LV 6<');
    expect(baby).not.toBe(adult);
  });
});

describe('카드 배경(장면)', () => {
  it('배경마다 장면이 다르고 모두 안전한 SVG 다', () => {
    const svgs = CARD_BACKGROUNDS.map((background) => renderProfileCard(input({ background })));
    expect(new Set(svgs).size).toBe(CARD_BACKGROUNDS.length);
    for (const svg of svgs) {
      expect(svg).not.toMatch(/undefined|NaN/);
      expect(svg).not.toMatch(/<script|onload=|javascript:|https?:\/\/(?!www\.w3\.org)/i);
      expect((svg.match(/"/g) ?? []).length % 2).toBe(0);
      expect(svg.length).toBeLessThan(120_000);
    }
  });

  it('배경마다 그 장면의 모습이 있다(도시는 신호등, 크리스마스는 눈, 숲은 반딧불)', () => {
    expect(renderProfileCard(input({ background: 'city' }))).toContain('walking around the city');
    expect(renderProfileCard(input({ background: 'city' }))).toContain('#ff4d5e'); // 빨간불
    expect(renderProfileCard(input({ background: 'christmas' }))).toContain('class="sf"');
    expect(renderProfileCard(input({ background: 'forest' }))).toContain('class="ff"');
  });

  it('동물의 고유 행동이 카드에 들어간다(토끼는 크게 뛰고 펭귄은 배로 미끄러지고 병아리는 노래한다)', () => {
    expect(renderProfileCard(input())).toContain('id="f_jumpPeak"');
    expect(renderProfileCard(input({ pet: pet(302, 'penguin') }))).toContain('class="fxdust"');
    expect(renderProfileCard(input({ pet: pet(302, 'chick') }))).toContain('class="fxup"');
  });

  it('고유 행동이 앞으로 나아가면 제자리로 걸어 돌아온다(구간이 하나 더 생긴다)', () => {
    const count = (svg: string): number => (svg.match(/\.p\d+\{opacity:0;animation:p\d+k/g) ?? []).length;
    expect(count(renderProfileCard(input()))).toBeGreaterThan(count(renderProfileCard(input({ pet: pet(302, 'chick') }))));
  });

  it('알도 모든 배경에서 만들어진다', () => {
    for (const background of CARD_BACKGROUNDS) expect(renderProfileCard(input({ pet: pet(0), background }))).toContain('>LV 1<');
  });
});
