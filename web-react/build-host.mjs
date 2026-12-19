// 본체 코드 빌드: src/host/ 의 기능별 파일을 ORDER.json 순서로 이어 붙여 하나의 일반 스크립트(app/host.js)로 만듦.
// - 같은 전역 범위 그대로 (파일끼리 import 없이 서로 부름 — 함수는 끌어올려지므로 파일 순서와 상관없음)
// - 00-core.js(상태·상수·즉시 실행 문장)는 맨 앞, 원래 순서 유지
// - 공백·문법만 압축하고 함수 이름은 남김(에러 기록에 이름이 보이게). 원본 위치는 host.js.map 으로 찾음
// 사용: node build-host.mjs <버전>   예) node build-host.mjs gia-v357
import fs from 'fs';
import path from 'path';
import { transform } from 'esbuild';

const ver = process.argv[2];
if (!/^gia-v\d+$/.test(ver || '')) { console.error('버전을 주세요: node build-host.mjs gia-v357'); process.exit(1); }
const dir = 'src/host', order = JSON.parse(fs.readFileSync(path.join(dir, 'ORDER.json'), 'utf8'));
let src = `/* Gia 앱 본체 (${ver}) — 원본은 web-react/src/host/ 의 기능별 파일. 직접 고치지 말고 build-host.mjs로 다시 만드세요 */\n`;
const lines = [];   // 소스맵 대신 쓸 수 있게 파일별 시작 줄도 남김
for (const f of order) {
  let t = fs.readFileSync(path.join(dir, f), 'utf8');
  if (f.endsWith('core.js')) {
    const n = (t.match(/APP_VERSION = '[^']*'/g) || []).length;
    if (n !== 1) { console.error('core.js에 APP_VERSION이 정확히 하나여야 해요'); process.exit(1); }
    t = t.replace(/APP_VERSION = '[^']*'/, `APP_VERSION = '${ver}'`);
  }
  lines.push([f, src.split('\n').length]);
  src += `\n/* ===== ${f} ===== */\n` + t;
}
fs.writeFileSync('dist/host.full.js', src);   // 압축 전 (디버깅용)
const out = await transform(src, { loader: 'js', minifyWhitespace: true, minifySyntax: true, keepNames: true, sourcemap: 'external', sourcefile: 'host.full.js', target: 'es2020', charset: 'utf8' });
fs.writeFileSync('app/host.js', out.code + '\n//# sourceMappingURL=host.js.map\n');
fs.writeFileSync('app/host.js.map', out.map);
console.log(`app/host.js ${(out.code.length / 1024).toFixed(0)}KB (압축 전 ${(src.length / 1024).toFixed(0)}KB) · 파일 ${order.length}개 · ${lines.map(l => l.join('@')).join(' ')}`);
