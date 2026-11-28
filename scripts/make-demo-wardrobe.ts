// 테스트 사이트용 옷장 예시 데이터를 실제 buildWardrobe 로 만든다(static/demo/stub-wardrobe.js).
// 사용: npx tsx scripts/make-demo-wardrobe.ts
import fs from 'node:fs';
import { emptyGrowth } from '../src/shared/growth.js';
import { buildWardrobe } from '../src/shared/wardrobe.js';

const view = buildWardrobe(
  emptyGrowth(),
  { speciesId: 'cat', variant: 'default', accessory: 'none', neck: 'none', effect: 'none', prop: 'ball' } as never,
  { accessories: ['crown'], variants: [], necks: ['scarf'], effects: [], props: ['ball', 'fish', 'snowman'], species: ['cat', 'fox'], stage: 'adult' } as never,
);
const js = `// 테스트 사이트용 옷장(저장은 이 페이지 안에서만). 자동 생성: scripts/make-demo-wardrobe.ts
let data = ${JSON.stringify(view)};
window.wardrobeApi = { get: async () => data, set: async (p) => { data = { ...data, current: { ...data.current, ...p } }; return data; }, close() {}, onRefresh() {}, lang: async () => 'ko' };
`;
fs.mkdirSync('static/demo', { recursive: true });
fs.writeFileSync('static/demo/stub-wardrobe.js', js);
console.log('stub-wardrobe.js 를 만들었습니다.');
