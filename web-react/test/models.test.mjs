// 화면 계산 모듈(src/models)과 본체 연결(host의 createX({...}))이 맞는지:
// 모듈이 읽는 D.이름 은 모두 본체가 넘겨줘야 함 (빠지면 실행 중에 조용히 undefined)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as models from '../src/models/index.js';

const host = JSON.parse(fs.readFileSync('src/host/ORDER.json', 'utf8')).map(f => fs.readFileSync('src/host/' + f, 'utf8')).join('\n');
const mods = fs.readdirSync('src/models').filter(f => f !== 'index.js' && f.endsWith('.js')).map(f => f.replace(/\.js$/, ''));
const cap = s => s[0].toUpperCase() + s.slice(1);

for (const m of mods) {
  test(`models/${m}: 본체가 필요한 이름을 다 넘겨줌`, () => {
    const src = fs.readFileSync(`src/models/${m}.js`, 'utf8');
    const need = new Set([...src.matchAll(/\bD\.([A-Za-z_$][\w$]*)/g)].map(x => x[1]));
    const i = host.indexOf(`GiaReact.models.create${cap(m)}({`);
    assert.ok(i > 0, '본체 연결 없음');
    const glue = host.slice(i, host.indexOf('}));', i));
    const given = new Set([...glue.matchAll(/get ([A-Za-z_$][\w$]*)\(\)/g)].map(x => x[1]));
    const missing = [...need].filter(n => !given.has(n));
    assert.deepEqual(missing, [], '빠진 이름');
  });
  test(`models/${m}: 만들어지고 함수들을 돌려줌`, () => {
    const fn = models['create' + cap(m)];
    assert.equal(typeof fn, 'function');
    const api = fn(new Proxy({}, { get: () => undefined }));
    assert.ok(Object.keys(api).length > 0);
    Object.values(api).forEach(v => assert.equal(typeof v, 'function'));
  });
}

test('models/today: 성장 곡선 계산 (점 2개)', () => {
  const D = { S: { fam: {} }, WHO_H: { M: [], F: [] }, WHO_W: { M: [], F: [] }, WHO_LATE: {}, fmtDate: x => x, ageDays: () => 0, dkey: d => d };
  const api = models.createToday(new Proxy(D, { get: (t, k) => t[k] }));
  assert.equal(typeof api.growthChartModel, 'function');
});
