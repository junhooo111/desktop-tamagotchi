// 테스트 사이트(화면 미리보기) 만들기: 실제 렌더러 코드(dist/renderer/*.js)를 가짜 통로와 예시 데이터로 브라우저에서 띄운다.
// 사용: npm run build && node scripts/make-demo.mjs   → static/demo/ 에 파일이 생긴다(저장소에는 올리지 않는다).
// 열기: 프로젝트 폴더를 정적 서버로 띄우고 /static/demo/index.html 을 연다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'static', 'demo');
fs.mkdirSync(out, { recursive: true });

const pages = [
  ['index', 'renderer', 'pet'],
  ['market', 'market', 'market'],
  ['friends', 'friends', 'friends'],
  ['settings', 'settings', 'settings'],
  ['wardrobe', 'wardrobe', 'wardrobe'],
  ['menu', 'menu', 'menu'],
  ['fusion', 'fusion', 'fusion'],
  ['growth', 'growth', 'growth'],
];
for (const [name, script, stub] of pages) {
  const html = fs.readFileSync(path.join(root, 'static', `${name}.html`), 'utf8');
  const tag = `<script type="module" src="../dist/renderer/${script}.js"></script>`;
  if (!html.includes(tag)) throw new Error(`${name}.html 에 스크립트 태그가 없습니다`);
  const fixed = html
    .replace(tag, `<script src="./stub-${stub}.js"></script>\n    <script type="module" src="../../dist/renderer/${script}.js"></script>`)
    .replace(/href="\.\/([a-z-]+\.css)"/g, 'href="../$1"');
  fs.writeFileSync(path.join(out, `${name}.html`), fixed);
}
console.log('demo 페이지를 만들었습니다:', out);
