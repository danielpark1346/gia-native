// 본체 코드 빌드: src/host/ 의 기능별 파일을 ORDER.json 순서로 이어 붙여 일반 스크립트로 만듦.
// - 공통(core): app/host.js — 앱을 켤 때 바로 읽음
// - 탭별(TABS.json): app/host/<탭>.js — 앱이 뜬 뒤 따로 읽음(그 탭 화면·동작만 들어 있음)
// - 모두 같은 전역 범위 (일반 스크립트끼리는 전역 이름을 같이 씀)
// - 공통 코드가 아직 안 읽힌 탭의 함수를 부르면: 자동으로 만든 '대리 함수'가 그 탭 파일을 읽은 뒤 진짜 함수를 부름
//   (탭 파일이 읽히면 같은 이름의 진짜 함수가 대리 함수를 덮어씀)
// - 00-core.js(상태·상수·즉시 실행 문장)는 맨 앞, 원래 순서 유지
// - 공백·문법만 압축하고 함수 이름은 남김(에러 기록에 이름이 보이게). 원본 위치는 host.js.map 으로 찾음
// 사용: node build-host.mjs <버전>   예) node build-host.mjs gia-v357
import fs from 'fs';
import path from 'path';
import { transform } from 'esbuild';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const ver = process.argv[2];
if (!/^gia-v\d+$/.test(ver || '')) { console.error('버전을 주세요: node build-host.mjs gia-v357'); process.exit(1); }
const dir = 'src/host', order = JSON.parse(fs.readFileSync(path.join(dir, 'ORDER.json'), 'utf8'));
const TABS = JSON.parse(fs.readFileSync(path.join(dir, 'TABS.json'), 'utf8'));
const tabOf = {}; for (const [t, fs_] of Object.entries(TABS)) fs_.forEach(f => { if (!order.includes(f)) { console.error('TABS.json의 파일이 ORDER.json에 없음: ' + f); process.exit(1); } tabOf[f] = t; });
const read = f => {
  let t = fs.readFileSync(path.join(dir, f), 'utf8');
  if (f.endsWith('core.js')) {
    const n = (t.match(/APP_VERSION = '[^']*'/g) || []).length;
    if (n !== 1) { console.error('core.js에 APP_VERSION이 정확히 하나여야 해요'); process.exit(1); }
    t = t.replace(/APP_VERSION = '[^']*'/, `APP_VERSION = '${ver}'`);
  }
  return t;
};
// 이름 분석: 파일마다 최상위 선언(함수/변수)과 쓰는 이름들
const info = {};
for (const f of order) {
  const t = read(f), ast = acorn.parse(t, { ecmaVersion: 2022, sourceType: 'script' });
  const fns = new Set(), vars = new Set(), used = new Set();
  for (const n of ast.body) {
    if (n.type === 'FunctionDeclaration') fns.add(n.id.name);
    else if (n.type === 'VariableDeclaration') n.declarations.forEach(d => d.id.type === 'Identifier' && vars.add(d.id.name));
    else if (n.type === 'ClassDeclaration') vars.add(n.id.name);
  }
  walk.full(ast, nd => { if (nd.type === 'Identifier') used.add(nd.name); });
  // 객체 속성 이름·멤버 이름(a.b의 b)은 이름 사용이 아님 → 다시 걸러냄
  const props = new Set(); walk.full(ast, nd => {
    if (nd.type === 'MemberExpression' && !nd.computed && nd.property.type === 'Identifier') props.add(nd.property.start);
    if (nd.type === 'Property' && !nd.computed && !nd.shorthand && nd.key.type === 'Identifier') props.add(nd.key.start);
  });
  const used2 = new Set(); walk.full(ast, nd => { if (nd.type === 'Identifier' && !props.has(nd.start)) used2.add(nd.name); });
  info[f] = { t, fns, vars, used: used2 };
}
const group = f => tabOf[f] || 'core';
const exportsOf = {}; const errs = [];
for (const [tab, files] of Object.entries(TABS)) {
  const fns = new Set(files.flatMap(f => [...info[f].fns])), vars = new Set(files.flatMap(f => [...info[f].vars]));
  const ex = new Set();
  for (const f of order) { if (group(f) === tab) continue;
    for (const nm of info[f].used) {
      if (fns.has(nm) && !info[f].fns.has(nm) && !info[f].vars.has(nm)) ex.add(nm);
      if (vars.has(nm) && !info[f].fns.has(nm) && !info[f].vars.has(nm)) errs.push(`${f}가 '${tab}' 탭 변수 ${nm}를 씀 (탭 변수는 그 탭 안에서만)`);
    }
  }
  // 탭 이름이 공통 쪽 변수(let/const)와 겹치면 탭 파일을 읽을 때 문법 오류 → 막음
  for (const f of order) if (group(f) === 'core') for (const nm of [...fns, ...vars]) if (info[f].vars.has(nm) || (vars.has(nm) && info[f].fns.has(nm))) errs.push(`'${tab}' 탭의 ${nm}가 공통 ${f}의 선언과 겹침`);
  exportsOf[tab] = [...ex].sort();
}
if (errs.length) { console.error('탭 나누기 규칙 위반:\n  ' + [...new Set(errs)].join('\n  ')); process.exit(1); }
const head = `/* Gia 앱 본체 (${ver}) — 원본은 web-react/src/host/ 의 기능별 파일. 직접 고치지 말고 build-host.mjs로 다시 만드세요 */\n`;
let src = head;
const lines = [];
for (const f of order) { if (group(f) !== 'core') continue; lines.push([f, src.split('\n').length]); src += `\n/* @@file ${f} */\n` + info[f].t; }
// 대리 함수: 탭이 아직 안 읽혔을 때 그 탭 함수를 부르면 탭을 읽고 나서 진짜 함수를 부름
const stubs = Object.entries(exportsOf).flatMap(([t, ns]) => ns.map(n => `function ${n}(...a) { return TAB.call('${t}', '${n}', a); }`));
src += `\n/* @@file (탭 대리 함수 — build-host.mjs가 만듦) */\n` + stubs.join('\n') + `\nTAB.stubs({ ${Object.values(exportsOf).flat().join(', ')} });\n`;
const minify = async (code, name) => transform(code, { loader: 'js', minifyWhitespace: true, minifySyntax: true, keepNames: true, sourcemap: 'external', sourcefile: name, target: 'es2020', charset: 'utf8' });
fs.writeFileSync('dist/host.full.js', src);   // 압축 전 (디버깅용)
const out = await minify(src, 'host.full.js');
fs.writeFileSync('app/host.js', out.code + '\n//# sourceMappingURL=host.js.map\n');
fs.writeFileSync('app/host.js.map', out.map);
fs.rmSync('app/host', { recursive: true, force: true }); fs.mkdirSync('app/host', { recursive: true });
const tabSizes = [];
for (const [t, files] of Object.entries(TABS)) {
  let ts = `/* Gia 앱 '${t}' 탭 (${ver}) — 원본 ${files.join(', ')} */\n`;
  for (const f of files) ts += `\n/* @@file ${f} */\n` + info[f].t;
  ts += `\nTAB.loaded('${t}');\n`;
  fs.writeFileSync(`dist/host-${t}.full.js`, ts);
  const o = await minify(ts, `host-${t}.full.js`);
  fs.writeFileSync(`app/host/${t}.js`, o.code + `\n//# sourceMappingURL=${t}.js.map\n`); fs.writeFileSync(`app/host/${t}.js.map`, o.map);
  tabSizes.push(`${t} ${(o.code.length / 1024).toFixed(0)}KB(대리 ${exportsOf[t].length}개)`);
}
fs.writeFileSync('dist/host-exports.json', JSON.stringify(exportsOf, null, 1));
console.log(`app/host.js ${(out.code.length / 1024).toFixed(0)}KB · 탭: ${tabSizes.join(' · ')} · 공통 파일 ${lines.length}개`);
