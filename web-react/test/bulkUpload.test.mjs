// 앨범에 한꺼번에 추가 시험
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBulk, scanFiles, fileKey, BULK_MAX } from '../src/data/bulkUpload.js';

const file = (name, body = name) => new File([body], name, { type: 'image/jpeg' });
const D = 864e5, T0 = Date.UTC(2026, 2, 1, 3);
function world({ failInsert = 0, failUpload = () => false } = {}) {
  const w = { posts: [], photos: [], uploads: [], batch: [], done: [], online: true, mem: { job: null, files: new Map() } };
  const store = { saveJob: async j => { w.mem.job = JSON.parse(JSON.stringify(j)); }, loadJob: async () => w.mem.job && JSON.parse(JSON.stringify(w.mem.job)), putFile: async (id, i, f) => { w.mem.files.set(id + ':' + i, f); }, getFile: async (id, i) => w.mem.files.get(id + ':' + i), dropFile: async (id, i) => { w.mem.files.delete(id + ':' + i); }, clear: async () => { w.mem.job = null; w.mem.files.clear(); } };
  const db = { posts: { insertSingle: async r => { const id = 'p' + w.posts.length; w.posts.push({ id, ...r }); await new Promise(r => setTimeout(r, 2)); return { data: { id }, error: null }; } },
    postPhotos: { insert: async rows => { if (failInsert-- > 0) return { error: { message: 'net' } }; w.photos.push(...rows); return { error: null }; }, selectSrcKeys: async ks => ({ data: w.photos.filter(p => ks.includes(p.src_key)).map(p => ({ src_key: p.src_key })), error: null }) },
    rpc: { albumBatchDone: async a => { w.batch.push(a.p_batch); return { data: 1 }; } } };
  w.make = (over = {}) => createBulk({ db, store, uid: () => 'me', fam: () => 'F1', dkey: t => new Date(t).toISOString().slice(0, 10), wait: () => new Promise(r => setTimeout(r, 1)), ready: () => w.online,
    upload: async (it, f, dir) => { await new Promise(r => setTimeout(r, 1)); if (failUpload(it, w)) throw new Error('up'); w.uploads.push(it.i); return { path: `${dir}/${it.i}.jpg`, kind: 'image', width: 1, height: 1 }; }, onChange: () => {}, onDone: r => w.done.push(r), ...over });
  return w;
}
const until = async f => { for (let i = 0; i < 2000 && !f(); i++) await new Promise(r => setTimeout(r, 2)); assert.ok(f(), '끝나지 않음'); };
const VIS = { max_chon: 2, vis_side: null, allow_phones: [] };
const items = n => Array.from({ length: n }, (_, i) => ({ file: file('f' + i), key: 'k' + i, t: i % 10 === 9 ? null : T0 + (i % 4) * D, loc: {} }));

test('100장 → 날마다 게시물 하나, 알림 신호 한 번, 다 끝나면 보관한 것도 비움', async () => {
  const w = world(), b = w.make(); await b.start(items(130), VIS, '2026-12-22'); await until(() => w.done.length);
  assert.equal(w.photos.length, BULK_MAX); assert.equal(w.posts.length, 5); assert.equal(new Set(w.posts.map(p => p.taken_on)).size, 5);
  assert.ok(w.posts.every(p => p.album_only && p.batch_id && p.max_chon === 2 && p.caption === null)); assert.equal(w.batch.length, 1);
  assert.equal(w.photos.filter(p => p.taken_at === null).length, 10); assert.equal(w.mem.job, null); assert.equal(w.mem.files.size, 0); assert.equal(b.state(), null);
});
test('기록만 실패하면 파일은 다시 안 올림', async () => { const w = world({ failInsert: 2 }), b = w.make(); await b.start(items(3), VIS, 'x'); await until(() => w.done.length); assert.equal(w.uploads.length, 3); assert.equal(w.photos.length, 3); });
test('계속 실패한 사진만 남아서 다시 시도', async () => {
  let bad = true; const w = world({ failUpload: it => bad && it.i === 1 }), b = w.make(); await b.start(items(4), VIS, 'x'); await until(() => w.done.length);
  assert.deepEqual(w.done[0], { n: 3, fail: 1, miss: 0 }); assert.equal(b.state().fail, 1); bad = false; b.retry(); await until(() => w.done.length === 2); assert.equal(w.photos.length, 4); assert.equal(new Set(w.batch).size, 1);
});
test('인터넷이 끊기면 실패로 안 치고 기다렸다 이어감', async () => {
  const w = world({ failUpload: (it, x) => { if (!x.once && it.i === 2) { x.once = 1; x.online = false; setTimeout(() => { x.online = true; }, 30); return true; } return !x.online; } }), b = w.make();
  await b.start(items(8), VIS, 'x'); await until(() => w.done.length); assert.deepEqual(w.done[0], { n: 8, fail: 0, miss: 0 });
});
test('앱이 꺼졌다 켜지면 남은 것만 이어서 (같은 사람·같은 스페이스), 두 번 안 올림', async () => {
  const w = world(), a = w.make(); let stop = false;
  const dead = w.make({ upload: async (it, f, dir) => { if (it.i >= 5) { stop = true; return new Promise(() => {}); } return { path: `${dir}/${it.i}.jpg`, kind: 'image' }; } });
  await dead.start(items(12), VIS, 'x'); await until(() => stop && w.photos.length === 5 && w.mem.files.size === 7);
  assert.equal(await w.make({ fam: () => 'F2' }).resume(), false); assert.equal(await w.make({ uid: () => 'you' }).resume(), false);
  w.mem.job.items.forEach(x => { if (x.i === 4) x.s = 'wait'; });   // 올라갔지만 표시를 못 남기고 꺼진 경우
  assert.equal(await a.resume(), true); await until(() => w.done.length); assert.equal(w.photos.length, 12); assert.equal(new Set(w.photos.map(p => p.path)).size, 12); assert.equal(new Set(w.posts.map(p => p.taken_on)).size, w.posts.length);
});
test('보관이 안 된 파일은 다시 골라야 한다고 알림', async () => { const w = world(); w.mem.job = { id: 'b', uid: 'me', fam: 'F1', at: Date.now(), vis: VIS, days: {}, items: [{ i: 0, key: 'z', t: T0, loc: {}, day: '2026-03-01', s: 'wait' }] }; const b = w.make(); await b.resume(); await until(() => w.done.length); assert.deepEqual(w.done[0], { n: 0, fail: 0, miss: 1 }); assert.equal(w.batch.length, 0); });
test('그만두면 멈추고, 바로 새로 시작할 수 있음', async () => { const w = world(), b = w.make(); await b.start(items(60), VIS, 'x'); await until(() => w.photos.length > 4); await b.dismiss(); assert.equal(b.state(), null); const n = w.photos.length; await new Promise(r => setTimeout(r, 30)); assert.ok(w.photos.length <= n + 2); assert.equal(w.batch.length, 1); assert.equal(await b.start(items(2), VIS, 'x'), true); await until(() => w.done.length); });
test('살펴보기: 이미 올린 사진·같은 사진 두 번 고른 것 표시, 순서 유지', async () => {
  const fs = [file('a'), file('b'), file('a2', 'a'), file('c')], kb = await fileKey(fs[1]); let steps = 0;
  const r = await scanFiles(fs, { captureTime: async f => f.name === 'c' ? null : T0, captureLocation: async () => null, existing: async ks => ks.filter(k => k === kb), onStep: () => steps++ });
  assert.deepEqual(r.map(x => x.dup), [false, true, true, false]); assert.equal(steps, 4); assert.equal(r[3].t, null); assert.notEqual(r[0].key, r[3].key);
});
