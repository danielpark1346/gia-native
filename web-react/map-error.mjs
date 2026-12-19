// 에러 위치(host.js 압축본 줄:칸)를 원래 기능별 파일의 줄로 바꿔줌
// 사용: node map-error.mjs 91:14806   (app/host.js.map 기준)
import fs from 'fs';
import { SourceMapConsumer } from 'source-map-js';
const [line, col] = (process.argv[2] || '').split(':').map(Number);
const map = new SourceMapConsumer(JSON.parse(fs.readFileSync('app/host.js.map', 'utf8')));
const pos = map.originalPositionFor({ line, column: col - 1 });
const full = fs.readFileSync('dist/host.full.js', 'utf8').split('\n');
let file = '?', start = 0;
for (let i = pos.line - 1; i >= 0; i--) { const m = /^\/\* @@file (.+?) \*\/$/.exec(full[i]); if (m) { file = m[1]; start = i + 1; break; } }
console.log(`${file}:${pos.line - start} (${pos.name || ''})\n  ${(full[pos.line - 1] || '').trim().slice(0, 160)}`);
