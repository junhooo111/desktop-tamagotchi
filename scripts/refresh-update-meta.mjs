// 서명한 설치 파일(.exe)의 해시·크기로 자동 업데이트 정보(latest.yml)를 다시 적는다.
// 사용: node scripts/refresh-update-meta.mjs <서명한 exe 경로> <latest.yml 경로>
// 서명하면 파일 내용이 바뀌어서 빌드 때 적어 둔 sha512·size 가 어긋나고, 그대로 올리면 앱이 업데이트를 거부한다.
// 먼저 npm run build 가 되어 있어야 한다(dist/shared/update-meta.js 를 쓴다).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [exe, yml] = process.argv.slice(2);
if (!exe || !yml) {
  console.error('사용: node scripts/refresh-update-meta.mjs <exe> <latest.yml>');
  process.exit(2);
}
const { refreshLatestYml } = await import(pathToFileURL(path.join(process.cwd(), 'dist', 'shared', 'update-meta.js')).href);
const data = fs.readFileSync(exe);
const sha512 = crypto.createHash('sha512').update(data).digest('base64');
fs.writeFileSync(yml, refreshLatestYml(fs.readFileSync(yml, 'utf8'), sha512, data.length));
console.log(`latest.yml 을 갱신했어요: ${path.basename(exe)} (${data.length} bytes)`);
