// 서버 요청을 기다리지 않고 버리면(Supabase는 .then/await 해야 실제로 보냄) 요청이 안 나감 → 그런 줄이 없어야 함
// (예전에 공구 노출·클릭, 문자 기록이 이 때문에 한 번도 기록되지 않았음. 보내고 잊으려면 fire(...)를 쓰기)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const files = fs.readdirSync('src/host').filter(f => f.endsWith('.js')).map(f => 'src/host/' + f);
const dbCall = n => {   // DB.x.y(...) 또는 DB.x.y(...).eq(...) 처럼 DB에서 시작하는 호출 사슬
  let c = n;
  while (c && c.type === 'CallExpression') {
    let m = c.callee;
    while (m && m.type === 'MemberExpression') {
      if (!m.computed && ['then', 'catch', 'finally'].includes(m.property.name)) return false;   // .then 등을 붙였으면 실제로 보내짐
      if (m.object.type === 'Identifier' && m.object.name === 'DB') return true;
      if (m.object.type === 'CallExpression') { c = m.object; break; }
      m = m.object;
    }
    if (!m || m.type !== 'MemberExpression') return false;
  }
  return false;
};
test('DB 요청을 기다리지 않고 버리는 줄이 없음', () => {
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script', locations: true });
    walk.simple(ast, { ExpressionStatement(n) { if (n.expression.type === 'CallExpression' && dbCall(n.expression)) bad.push(`${f}:${n.loc.start.line}`); } });
  }
  assert.deepEqual(bad, [], '보내지지 않는 요청: ' + bad.join(', ') + ' — fire(...)로 감싸거나 await 하세요');
});
