// 서버 요청 모듈 시험: 153개 함수가 처음 옮겨올 때(db.catalog.json)와 같은 순서·같은 자리로 요청을 만드는지
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDB } from '../src/data/db/index.js';

const catalog = JSON.parse(fs.readFileSync(new URL('./db.catalog.json', import.meta.url)));
function recorder() {   // 어떤 속성·호출이 이어졌는지 기록하는 가짜 서버 연결
  const log = [];
  const mk = () => new Proxy(function () {}, {
    get: (_, k) => { if (k === 'then') return undefined; log.push('.' + String(k)); return mk(); },
    apply: (_, __, args) => { log.push(args); return mk(); },
  });
  return { sb: mk(), log };
}
const steps = sig => [...sig.matchAll(/\.(\w+)(\(([^)]*)\))?/g)].map(m => ({ prop: m[1], call: !!m[2], args: m[3] }));

for (const [ns, fns] of Object.entries(catalog)) for (const [name, sig] of Object.entries(fns)) {
  test(`DB.${ns}.${name}`, () => {
    const r = recorder(), db = createDB(() => r.sb);
    const fn = db[ns] && db[ns][name]; assert.equal(typeof fn, 'function', '함수 없음');
    const n = (sig.match(/\ba\d+\b/g) || []).length, ph = Array.from({ length: n }, (_, i) => ({ __ph: i }));
    fn(...ph);
    const props = r.log.filter(x => typeof x === 'string').map(x => x.slice(1));
    assert.deepEqual(props, steps(sig).map(s => s.prop), '이어지는 순서가 다름');
    const passed = r.log.filter(Array.isArray).flat().filter(a => a && typeof a === 'object' && '__ph' in a).map(a => a.__ph);
    assert.deepEqual(passed, ph.map(p => p.__ph), '인자 자리가 다름');
  });
}
