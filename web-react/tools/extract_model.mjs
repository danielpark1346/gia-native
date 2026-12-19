// 본체(src/host)의 화면 계산 함수(…Model)를 src/models/<이름>.js 모듈로 옮기는 도구.
//   node tools/extract_model.mjs <모듈이름> <함수…>
// - 시작 함수들 + '그 묶음에서만 쓰이고 화면(DOM)을 건드리지 않는' 도우미 함수를 같이 옮김
// - 나머지 바깥 이름(상태·공용 도우미·상수)은 deps로 받음. let 변수는 V.이름 으로 (항상 지금 값)
// - 본체에는 지연 생성 함수 <NAME>_M() 과, 본체가 계속 부르는 함수의 얇은 연결만 남김
import * as acorn from "acorn"; import * as walk from "acorn-walk"; import fs from "fs"; import path from "path";
const [modName, ...seeds] = process.argv.slice(2);
const HOST = "src/host"; const ORDER = JSON.parse(fs.readFileSync(HOST + "/ORDER.json", "utf8"));
const files = Object.fromEntries(ORDER.map(f => [f, fs.readFileSync(path.join(HOST, f), "utf8")]));
const parse = s => acorn.parse(s, { ecmaVersion: 2022, sourceType: "script", allowReturnOutsideFunction: true, locations: true });
const decl = new Map();   // 이름 → { file, node, kind }
for (const [f, s] of Object.entries(files)) for (const st of parse(s).body) {
  if (st.type === "FunctionDeclaration") decl.set(st.id.name, { file: f, node: st, kind: "fn" });
  else if (st.type === "VariableDeclaration") st.declarations.forEach(d => d.id.type === "Identifier" && decl.set(d.id.name, { file: f, node: st, kind: st.kind }));
}
const BUILTIN = new Set(Object.getOwnPropertyNames(globalThis).concat(["window", "document", "navigator", "location", "localStorage", "sessionStorage", "matchMedia", "requestAnimationFrame", "getComputedStyle", "console", "setTimeout", "clearTimeout", "fetch", "URL", "Blob", "GiaReact", "undefined", "arguments"]));
function freeIds(node) {
  const declared = new Set(), used = new Set();
  walk.full(node, n => {
    if (/Function/.test(n.type)) { n.params.forEach(p => walk.full(p, x => x.type === "Identifier" && declared.add(x.name))); if (n.id && n.type !== "FunctionDeclaration") declared.add(n.id.name); }
    if (n.type === "FunctionDeclaration" && n !== node) declared.add(n.id.name);
    if (n.type === "VariableDeclarator") walk.full(n.id, x => x.type === "Identifier" && declared.add(x.name));
    if (n.type === "CatchClause" && n.param) walk.full(n.param, x => x.type === "Identifier" && declared.add(x.name));
  });
  const vis = (n, anc) => { const p = anc[anc.length - 2];
    if (p && p.type === "MemberExpression" && p.property === n && !p.computed) return;
    if (p && (p.type === "Property" || p.type === "MethodDefinition") && p.key === n && !p.computed && !p.shorthand) return;
    used.add(n.name); };
  walk.ancestor(node, { Identifier: vis, VariablePattern: vis });
  return [...used].filter(x => !declared.has(x) && !BUILTIN.has(x));
}
const touchesDom = node => { let d = false; walk.full(node, n => { if (n.type === "Identifier" && ["document", "$", "$$", "window", "localStorage", "sessionStorage", "toast", "GiaReact", "DB", "sb"].includes(n.name)) d = true; }); return d; };
// 모든 최상위 함수의 참조 관계
const refs = new Map(); for (const [n, d] of decl) refs.set(n, new Set(freeIds(d.node)));
const usersOf = name => [...refs].filter(([n, r]) => r.has(name)).map(([n]) => n);
const topStmtUses = name => Object.values(files).some(s => parse(s).body.some(st => st.type !== "FunctionDeclaration" && !(st.type === "VariableDeclaration" && st.declarations.some(d => d.init && /Function/.test(d.init.type))) && freeIds(st).includes(name)));
// 옮길 묶음 넓히기
const move = new Set(seeds); let grew = true;
while (grew) { grew = false;
  for (const m of [...move]) for (const u of refs.get(m) || []) {
    const d = decl.get(u); if (!d || d.kind !== "fn" || move.has(u)) continue;
    if (touchesDom(d.node)) continue;
    if (usersOf(u).every(x => move.has(x)) && !topStmtUses(u)) { move.add(u); grew = true; }
  } }
for (const m of move) if (!decl.has(m) || decl.get(m).kind !== "fn") throw new Error("함수 아님: " + m);
// 바깥 이름
const deps = new Set(); for (const m of move) for (const u of refs.get(m)) if (!move.has(u)) deps.add(u);
const lets = [...deps].filter(x => decl.has(x));   // 바깥 이름은 전부 D.이름 으로 (늘 지금 값·바꿔 끼운 함수도 그대로 보임)
const plain = [];
const unknown = [...deps].filter(x => !decl.has(x));
if (unknown.length) console.error("⚠ 선언 못 찾은 이름(전역으로 둠):", unknown.join(", "));
// 모듈 본문: 옮길 함수 원문 (let 이름 → V.이름)
const order = [...move].sort((a, b) => ORDER.indexOf(decl.get(a).file) - ORDER.indexOf(decl.get(b).file) || decl.get(a).node.start - decl.get(b).node.start);
const bodyOf = name => { const { file, node } = decl.get(name); let s = files[file].slice(node.start, node.end);
  if (!lets.length) return s;
  const ast = acorn.parse(s, { ecmaVersion: 2022, sourceType: "script" }); const reps = [];
  // 안쪽에서 새로 선언한 같은 이름은 건드리면 안 되므로, 이 함수 안 선언 이름은 빼고 바꿈
  const inner = new Set(); walk.full(ast.body[0], n => {
    if (/Function/.test(n.type) && n !== ast.body[0]) n.params.forEach(p => walk.full(p, x => x.type === "Identifier" && inner.add(x.name)));
    if (n === ast.body[0]) n.params.forEach(p => walk.full(p, x => x.type === "Identifier" && inner.add(x.name)));
    if (n.type === "VariableDeclarator") walk.full(n.id, x => x.type === "Identifier" && inner.add(x.name));
    if (n.type === "CatchClause" && n.param) walk.full(n.param, x => x.type === "Identifier" && inner.add(x.name)); });
  const seen = new Set();
  const vis = (n, anc) => { if (!lets.includes(n.name) || inner.has(n.name) || seen.has(n.start)) return; seen.add(n.start); const p = anc[anc.length - 2];
    if (p && p.type === "MemberExpression" && p.property === n && !p.computed) return;
    if (p && p.type === "Property" && p.key === n && !p.computed) { if (p.shorthand) reps.push([n.start, n.end, n.name + ": D." + n.name]); return; }
    reps.push([n.start, n.end, "D." + n.name]); };
  walk.ancestor(ast, { Identifier: vis, VariablePattern: vis });
  reps.sort((a, b) => b[0] - a[0]); for (const [a, b, t] of reps) s = s.slice(0, a) + t + s.slice(b); return s; };
const NAME = modName.replace(/[A-Z]/g, c => "_" + c).toUpperCase();
const Cap = modName[0].toUpperCase() + modName.slice(1);
const used = order.filter(n => usersOf(n).some(u => !move.has(u)) || topStmtUses(n) || seeds.includes(n));
const mod = `// 화면 계산: ${modName} — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.
/* eslint-disable */
export function create${Cap}(deps) {
  const D = deps;   // 바깥 이름: D.이름 (getter라 늘 지금 값)
${order.map(n => bodyOf(n).split("\n").map(l => "  " + l).join("\n")).join("\n")}
  return { ${used.join(", ")} };
}
`;
fs.mkdirSync("src/models", { recursive: true });
fs.writeFileSync(`src/models/${modName}.js`, mod);
// 본체에서 지우고 연결 넣기
const cuts = {}; for (const n of move) { const d = decl.get(n); (cuts[d.file] ||= []).push(d.node); }
for (const [f, nodes] of Object.entries(cuts)) { let s = files[f];
  nodes.sort((a, b) => b.start - a.start).forEach(nd => { let a = nd.start, b = nd.end; const le = s.indexOf("\n", b); if (le !== -1 && /^\s*$/.test(s.slice(b, le))) b = le + 1; const ls = s.lastIndexOf("\n", a - 1) + 1; if (/^\s*$/.test(s.slice(ls, a))) a = ls; s = s.slice(0, a) + s.slice(b); });
  files[f] = s; }
const firstFile = decl.get(seeds[0]).file;
const vObj = lets.map(x => decl.get(x).kind === "let" ? `get ${x}() { return ${x}; }, set ${x}(v) { ${x} = v; }` : `get ${x}() { return ${x}; }`).join(",\n    ");
const glue = `
/* 화면 계산 ${modName} → src/models/${modName}.js (처음 쓸 때 한 번 만듦) */
var _${NAME}_M = null;   // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function ${NAME}_M() { return _${NAME}_M || (_${NAME}_M = GiaReact.models.create${Cap}({\n    ${vObj} })); }
${used.map(n => `function ${n}(...a) { return ${NAME}_M().${n}(...a); }`).join("\n")}
`;
files[firstFile] = files[firstFile].replace(/\n*$/, "\n") + glue;
for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(HOST, f), s);
console.log(JSON.stringify({ moved: order, keptCallable: used, deps: plain, lets }));
