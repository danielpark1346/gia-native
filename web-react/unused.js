// 아무도 부르지 않는 최상위 함수·상수를 찾아 지움 (반복: 지우면 또 안 쓰이게 되는 것까지)
// 사용: node unused.js in.js out.js extraFiles... (extra: HTML·React 코드 등 이름이 문자열로 쓰일 수 있는 곳)
const fs = require('fs');
const recast = require('recast');
const babel = require('@babel/parser');
const [, , inp, out, ...extra] = process.argv;
const extraText = extra.map(f => fs.readFileSync(f, 'utf8')).join('\n');
let code = fs.readFileSync(inp, 'utf8');
const KEEP = new Set((process.env.KEEP || '').split(',').filter(Boolean));
const removedAll = [];
for (let round = 0; round < 12; round++) {
  const ast = recast.parse(code, { parser: { parse: src => babel.parse(src, { sourceType: 'script', allowReturnOutsideFunction: true, tokens: true }) } });
  const body = ast.program.body;
  // 최상위 선언 이름
  const decl = new Map();   // name -> index list
  body.forEach((s, i) => {
    if (s.type === 'FunctionDeclaration' && s.id) decl.set(s.id.name, i);
    if (s.type === 'VariableDeclaration' && s.declarations.length === 1 && s.declarations[0].id.type === 'Identifier') {
      const init = s.declarations[0].init;
      if (init && /FunctionExpression|ArrowFunctionExpression/.test(init.type)) decl.set(s.declarations[0].id.name, i);
    }
  });
  // 참조 세기 (선언 자기 이름 제외)
  const refs = new Map();
  recast.visit(ast, {
    visitIdentifier(p) {
      const nme = p.node.name, par = p.parent && p.parent.node;
      const isDeclId = par && ((par.type === 'FunctionDeclaration' && par.id === p.node) || (par.type === 'VariableDeclarator' && par.id === p.node));
      const isProp = par && ((par.type === 'MemberExpression' && par.property === p.node && !par.computed) || (par.type === 'ObjectProperty' && par.key === p.node && !par.computed && !par.shorthand));
      if (!isDeclId && !isProp) refs.set(nme, (refs.get(nme) || 0) + 1);
      this.traverse(p);
    },
  });
  const dead = [...decl.keys()].filter(nme => !refs.get(nme) && !KEEP.has(nme) && !new RegExp('\\b' + nme + '\\b').test(extraText) && !new RegExp(`['"\`]${nme}['"\`]`).test(code));
  if (!dead.length) break;
  const idx = new Set(dead.map(d => decl.get(d)));
  ast.program.body = body.filter((s, i) => !idx.has(i));
  removedAll.push(...dead);
  code = recast.print(ast).code;
}
fs.writeFileSync(out, code);
console.log(removedAll.length + ' removed: ' + removedAll.join(' '));
