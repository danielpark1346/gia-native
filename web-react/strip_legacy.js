// 옛(React 이전) 화면 코드 제거: window.GiaReact 를 항상 참으로 보고, 그때 실행될 수 없는 코드를 지움.
// recast로 원래 모양(들여쓰기·주석)은 최대한 그대로 두고 바뀐 부분만 다시 씀.
// 사용: node strip_legacy.js in.js out.js
const fs = require('fs');
const recast = require('recast');
const babel = require('@babel/parser');
const b = recast.types.builders, n = recast.types.namedTypes;

const [, , inp, out] = process.argv;
const code = fs.readFileSync(inp, 'utf8');
const ast = recast.parse(code, { parser: { parse: src => babel.parse(src, { sourceType: 'script', allowReturnOutsideFunction: true, tokens: true, ranges: false }) } });
const st = { folded: 0, ifs: 0, deadAfter: 0, exprStmts: 0 };

const isReact = x => x && x.type === 'MemberExpression' && !x.computed && x.object.type === 'Identifier' && x.object.name === 'window' && x.property.type === 'Identifier' && x.property.name === 'GiaReact';
const T = () => b.booleanLiteral(true), F = () => b.booleanLiteral(false);
const isTrue = x => x && (x.type === 'BooleanLiteral' || x.type === 'Literal') && x.value === true;
const isFalse = x => x && (x.type === 'BooleanLiteral' || x.type === 'Literal') && x.value === false;
const strip = x => { while (x && x.type === 'ParenthesizedExpression') x = x.expression; return x; };
// 부작용 없는 식인지(지워도 되는지)
const pure = x => { x = strip(x); return !x || ['BooleanLiteral', 'Literal', 'Identifier', 'NumericLiteral', 'StringLiteral', 'NullLiteral'].includes(x.type) || isReact(x); };

// truthy(x): 확실히 참/거짓이면 true/false, 모르면 null (window.GiaReact는 항상 참으로 봄)
function truthy(x) {
  x = strip(x); if (!x) return null;
  if (isReact(x) || isTrue(x)) return true; if (isFalse(x)) return false;
  if (x.type === 'UnaryExpression' && x.operator === '!') { const a = truthy(x.argument); return a === null ? null : !a; }
  if (x.type === 'LogicalExpression') {   // 왼쪽만 보고 판단 (오른쪽 부작용을 잃지 않게)
    const l = truthy(x.left);
    if (x.operator === '||') return l === true ? true : l === false ? truthy(x.right) : null;
    if (x.operator === '&&') return l === false ? false : l === true ? truthy(x.right) : null; }
  return null;
}
// fold(x, cond): cond=조건 자리(참/거짓만 중요) / false=값 자리(값이 그대로 쓰임)
function fold(x, cond) {
  if (!x) return x;
  const y = strip(x);
  if (cond) { const t = truthy(y); if (t === true) { st.folded++; return T(); } if (t === false) { st.folded++; return F(); } }
  if (y.type === 'UnaryExpression' && y.operator === '!') { const t = truthy(y.argument); if (t !== null) { st.folded++; return t ? F() : T(); } y.argument = fold(y.argument, true); return x; }
  if (y.type === 'LogicalExpression') {
    const l = truthy(y.left);
    if (y.operator === '&&' && l === true) { st.folded++; return fold(y.right, cond); }    // 참 && x → x (값도 같음)
    if (y.operator === '&&' && l === false) { st.folded++; return cond ? F() : y.left; }
    if (y.operator === '||' && l === true) { st.folded++; return cond ? T() : y.left; }   // 값 자리에선 왼쪽(React 객체) 그대로
    if (y.operator === '||' && l === false) { st.folded++; return fold(y.right, cond); }
    y.left = fold(y.left, cond); y.right = fold(y.right, cond);
    if (cond && y.operator === '&&' && isTrue(y.right)) return y.left;
    if (cond && y.operator === '||' && isFalse(y.right)) return y.left;
    return x;
  }
  if (y.type === 'ConditionalExpression') { const t = truthy(y.test); if (t === true) { st.folded++; return y.consequent; } if (t === false) { st.folded++; return y.alternate; } y.test = fold(y.test, true); return x; }
  return x;
}

// 항상 끝나는 문인지(return/throw, 또는 모든 갈래가 끝남)
function terminates(s) {
  if (!s) return false;
  if (s.type === 'ReturnStatement' || s.type === 'ThrowStatement') return true;
  if (s.type === 'BlockStatement') return s.body.length > 0 && terminates(s.body[s.body.length - 1]);
  if (s.type === 'IfStatement') return !!s.alternate && terminates(s.consequent) && terminates(s.alternate);
  return false;
}
const hasLexical = blk => blk.body.some(s => (s.type === 'VariableDeclaration' && s.kind !== 'var') || s.type === 'ClassDeclaration' || s.type === 'FunctionDeclaration');

function cleanBody(body) {
  const outB = [];
  for (let i = 0; i < body.length; i++) {
    let s = body[i];
    if (s.type === 'IfStatement') {
      const t = fold(s.test, true);
      if (isTrue(t) || isFalse(t)) {
        st.ifs++;
        const keep = isTrue(t) ? s.consequent : s.alternate;
        if (!keep) continue;
        if (keep.type === 'BlockStatement' && !hasLexical(keep)) { body.splice(i + 1, 0, ...keep.body); continue; }   // 블록 풀기
        s = keep;
      } else s.test = t;
    }
    if (s.type === 'ExpressionStatement') {
      const e = fold(s.expression, true);   // 문장으로 쓰인 식: 결과값은 안 쓰임
      if (pure(e)) { st.exprStmts++; continue; }   // `window.GiaReact || ...` 처럼 아무 일 안 하는 문
      s.expression = e;
    }
    outB.push(s);
    if (terminates(s)) {   // 이 뒤는 실행될 수 없음 (단, 함수 선언은 끌어올려지니 남김)
      const rest = body.slice(i + 1); const fns = rest.filter(r => r.type === 'FunctionDeclaration');
      st.deadAfter += rest.length - fns.length; outB.push(...fns); break;
    }
  }
  return outB;
}

recast.visit(ast, {
  visitConditionalExpression(p) { this.traverse(p); const r = fold(p.node, false); if (r !== p.node) p.replace(r); },
  visitLogicalExpression(p) { this.traverse(p); const r = fold(p.node, false); if (r !== p.node) p.replace(r); },
  visitUnaryExpression(p) { this.traverse(p); const r = fold(p.node, false); if (r !== p.node) p.replace(r); },
  visitBlockStatement(p) { this.traverse(p); p.node.body = cleanBody(p.node.body); },
  visitProgram(p) { this.traverse(p); p.node.body = cleanBody(p.node.body); },
  visitSwitchCase(p) { this.traverse(p); p.node.consequent = cleanBody(p.node.consequent); },
});
// 남은 `if (true)`/`if (false)` (블록 아닌 곳: 예 if 안의 if) 정리 한 번 더
recast.visit(ast, {
  visitIfStatement(p) { this.traverse(p); const t = fold(p.node.test, true); if (isTrue(t)) { st.ifs++; p.replace(p.node.consequent); } else if (isFalse(t)) { st.ifs++; if (p.node.alternate) p.replace(p.node.alternate); else p.replace(b.emptyStatement()); } else p.node.test = t; },
});
fs.writeFileSync(out, recast.print(ast).code);
console.log(JSON.stringify(st));
