import test from 'node:test'; import assert from 'node:assert/strict'; import { decide, verdict, grade } from '../monitor/core.mjs';
const M = 60000, T0 = Date.UTC(2026, 11, 25, 4, 0), OK = { db: 'ok', login: 'ok', photo: 'ok', site: 'ok', push: 'ok' };
test('한 번 튄 것은 넘어가고 두 번이면 문제', () => { assert.equal(verdict(['ok']), 'ok'); assert.equal(verdict(['down', 'ok', 'ok']), 'ok'); assert.equal(verdict(['down', 'down', 'ok']), 'down'); assert.equal(verdict(['slow', 'slow', 'ok']), 'slow'); assert.equal(verdict(['slow', 'down', 'slow']), 'down'); assert.equal(grade({ ok: true, ms: 4000 }), 'slow'); });
test('멈춤 → 한 번 알림 → 한 시간 뒤 다시 → 돌아옴', () => {
  let { state: s, out } = decide(null, OK, T0); assert.equal(out.length, 1); const run = (r, m) => { const x = decide(JSON.parse(JSON.stringify(s)), { ...OK, ...r }, T0 + m * M); s = x.state; return x.out.map(o => o.title); };
  assert.deepEqual(run({}, 5), []); assert.deepEqual(run({ db: 'down' }, 10), ['🚨 Gia 서버가 멈췄어요']); assert.deepEqual(run({ db: 'down' }, 15), []); assert.deepEqual(run({}, 20), []); assert.deepEqual(run({ db: 'slow' }, 25), []);   // 됐다 안 됐다: 조용히
  assert.deepEqual(run({ db: 'down' }, 70), ['⏳ 아직 문제가 있어요']); assert.deepEqual(run({}, 75), []); assert.deepEqual(run({}, 80), ['✅ 다시 정상이에요']); assert.deepEqual(run({}, 85), []); });
test('느림 → 멈춤으로 나빠지면 다시 알림, 월요일 아침 한 번만 확인', () => {
  let s = decide(null, OK, T0).state; const run = (r, t) => { const x = decide(s, { ...OK, ...r }, t); s = x.state; return x.out.map(o => o.title); };
  assert.deepEqual(run({ db: 'slow' }, T0 + 5 * M), ['⚠️ Gia 서버가 이상해요']); assert.deepEqual(run({ db: 'down' }, T0 + 10 * M), ['🚨 Gia 서버가 멈췄어요']); run({}, T0 + 15 * M); run({}, T0 + 20 * M);
  const mon = Date.UTC(2026, 11, 28, 0, 0); assert.deepEqual(run({}, mon), ['감시가 잘 돌고 있어요']); assert.deepEqual(run({}, mon + 5 * M), []); });
