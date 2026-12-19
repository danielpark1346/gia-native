// 채팅 데이터 계층 단위 시험: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatSync, mergeMsgs, sameEdit, PAGE } from '../src/data/chatSync.js';

const rows = (a, b, room) => { const r = []; for (let i = b; i >= a; i--) r.push({ id: i, room, body: 'm' + i }); return r; };
function fakeServer({ sync } = {}) {
  const srv = { family: rows(1, 130, 'family'), 'dm:a': rows(200, 210, 'dm:a') }, calls = [];
  const from = tbl => { const f = []; let lim; const o = {
    select() { return o; }, order() { return o; }, eq(k, v) { f.push(['eq', k, v]); return o; }, lt(k, v) { f.push(['lt', k, v]); return o; },
    gte(k, v) { f.push(['gte', k, v]); return o; }, in(k, v) { f.push(['in', k, v]); return o; }, limit(n) { lim = n; return o; },
    then(res, rej) { calls.push(tbl + JSON.stringify(f) + lim);
      const room = (f.find(x => x[0] === 'eq') || [])[2];
      let d = room ? (srv[room] || []) : [...srv.family, ...srv['dm:a']].sort((x, y) => y.id - x.id);
      f.forEach(([op, k, v]) => { if (op === 'lt') d = d.filter(r => r[k] < v); if (op === 'gte') d = d.filter(r => r[k] >= v); if (op === 'in') d = d.filter(r => v.includes(r[k])); });
      if (lim) d = d.slice(0, lim);
      return Promise.resolve({ data: d, error: null }).then(res, rej); } }; return o; };
  const rpc = async (fn, args) => { calls.push('rpc:' + fn + JSON.stringify(args));
    if (fn === 'msgs_bootstrap') return { data: { now: 'T0', n: PAGE, msgs: [...srv.family.slice(0, PAGE), ...srv['dm:a']].sort((a, b) => a.id - b.id) }, error: null };
    if (fn === 'msgs_sync') return { data: sync, error: null }; };
  return { sb: { from, rpc }, calls };
}
const mk = (over = {}) => { const s = fakeServer(over); const st = { allMsgs: [], msgCursor: null, roomMore: {} }; const older = [];
  const cs = createChatSync({ sb: () => s.sb, st, onOlder: g => older.push(g.length), toast: () => {} }); return { s, st, cs, older }; };

test('합치기: id 기준 중복 제거·오름차순', () => {
  assert.deepEqual(mergeMsgs([{ id: 3 }, { id: 1 }], [{ id: 2 }, { id: 3, x: 1 }]).map(m => m.id), [1, 2, 3]);
  assert.equal(mergeMsgs([{ id: 3 }], [{ id: 3, x: 1 }])[0].x, 1);
  assert.ok(sameEdit(null, undefined)); assert.ok(!sameEdit('2026-01-01', null));
});
test('처음 열기: 방마다 최근 PAGE개 + 방별 "더 있음"', async () => {
  const { st, cs, s } = mk(); await cs.sync();
  assert.equal(st.allMsgs.length, PAGE + 11); assert.equal(st.msgCursor, 'T0');
  assert.deepEqual(st.roomMore, { family: true, 'dm:a': false }); assert.equal(s.calls.length, 1);
});
test('다시 열기: 바뀐 것만 합치고 지워진 것 빼고 커서 이동', async () => {
  const { st, cs } = mk({ sync: { now: 'T1', truncated: false, msgs: [{ id: 130, room: 'family', body: '수정' }, { id: 131, room: 'family', body: '새' }], deleted: [129] } });
  await cs.sync(); await cs.sync();
  assert.equal(st.msgCursor, 'T1'); assert.ok(!st.allMsgs.some(m => m.id === 129));
  assert.deepEqual(st.allMsgs.filter(m => m.room === 'family').slice(-2).map(m => m.body), ['수정', '새']);
});
test('너무 많이 바뀜(truncated) → 처음 열기처럼', async () => {
  const { st, cs, s } = mk({ sync: { now: 'x', truncated: true } }); await cs.sync(); s.calls.length = 0; await cs.sync();
  assert.deepEqual(s.calls.map(c => c.split('{')[0]), ['rpc:msgs_sync', 'rpc:msgs_bootstrap']); assert.equal(st.msgCursor, 'T0');
});
test('옛 저장분(커서 없음): 한 번만 옛 방식 → 커서로', async () => {
  const { st, cs } = mk({ sync: { now: 'T2', truncated: false, msgs: [], deleted: [] } });
  st.allMsgs = rows(111, 130, 'family').reverse(); await cs.sync();
  assert.equal(st.msgCursor, 'T2'); assert.equal(st.allMsgs.length, 141); assert.equal(st.roomMore.family, false);
});
test('위로: id 키셋으로 이전 메시지, 끝나면 더 없음', async () => {
  const { st, cs, older } = mk(); await cs.sync();
  assert.equal(await cs.fetchOlder('family', 60), 60); assert.equal(await cs.fetchOlder('family', 60), 20);
  assert.equal(st.roomMore.family, false); assert.equal(cs.mayHaveOlder('family'), false); assert.deepEqual(older, [60, 20]);
});
test('답장 원본: 그 id까지 받아옴', async () => {
  const { st, cs } = mk(); await cs.sync(); await cs.fetchOlder('family', 0, 5);
  assert.ok(st.allMsgs.some(m => m.id === 5)); assert.ok(!st.allMsgs.some(m => m.id === 4));
});
test('모르는 방: 한 번만 물어봄', async () => {
  const { st, cs, s } = mk(); st.allMsgs = rows(200, 210, 'dm:a').reverse();
  cs.probeOlder('dm:a'); cs.probeOlder('dm:a'); await new Promise(r => setTimeout(r, 10));
  assert.equal(st.roomMore['dm:a'], false); assert.equal(s.calls.length, 1);
});
