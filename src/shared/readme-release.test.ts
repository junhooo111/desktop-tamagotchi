import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COSMETIC_ITEMS } from './cosmetics.js';
import { ACCESSORIES, EFFECTS, NECKS, PROPS, SPECIES as ALL_SPECIES, VARIANTS } from './species.js';

/** README 는 두 팩을 합친 전체 동물 수를 쓴다(기본 팩 + 바다 팩). */
const SPECIES = ALL_SPECIES;

const root = process.cwd();
const read = (f: string): string => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(read('package.json')) as { version: string };
const BADGE = /🐣 \*\*v(\d+\.\d+\.\d+)\*\*/;

describe('릴리스마다 README 를 맞춘다', () => {
  it.each(['README.md', 'README.en.md'])(`%s 의 버전 배지가 현재 버전(v${pkg.version})이다: 버전을 올릴 때 두 README 의 배지를 함께 바꾸세요`, (file) => {
    const m = BADGE.exec(read(file));
    expect(m, `${file} 에 "🐣 **vX.Y.Z**" 배지가 없어요`).not.toBeNull();
    expect(m![1]).toBe(pkg.version);
  });

  it('한국어 README 의 동물·꾸미기 개수가 실제 데이터와 같다(개수가 바뀌면 README 도 고치세요)', () => {
    const ko = read('README.md');
    const gacha = COSMETIC_ITEMS.filter((i) => i.gacha).length;
    expect(ko).toContain(`뽑기로 동물 ${SPECIES.length}종을 모읍니다`);
    expect(ko).toContain(`### 동물 ${SPECIES.length}종과 등급`);
    expect(ko).toContain(`장식 ${ACCESSORIES.length - 1}종, 목 장식 ${NECKS.length - 1}종, 효과 ${EFFECTS.length - 1}종, 소품 ${PROPS.length - 1}종, 색 ${VARIANTS.length - 1}종`);
    expect(ko).toContain(`뽑기에 나오는 꾸미기만 ${gacha}종`);
    expect(ko).toContain(`뽑기에 나오는 꾸미기는 모두 **${gacha}종**`);
  });

  it('영어 README 의 동물·꾸미기 개수도 실제 데이터와 같다(한국어와 함께 고치세요)', () => {
    const en = read('README.en.md');
    const gacha = COSMETIC_ITEMS.filter((i) => i.gacha).length;
    expect(en).toContain(`Collect ${SPECIES.length} animals`);
    expect(en).toContain(`### ${SPECIES.length} animals in 6 grades`);
    expect(en).toContain(`${ACCESSORIES.length - 1} accessories, ${NECKS.length - 1} neck items, ${EFFECTS.length - 1} effects, ${PROPS.length - 1} props and ${VARIANTS.length - 1} colors (${gacha} of them come from cosmetic gacha)`);
    expect(en).toContain(`${gacha} cosmetics can come out of gacha`);
  });
});
