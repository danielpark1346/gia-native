// 사진·영상 저장소 연결(v371): 'media' 함수를 거쳐 주소를 받고, 실패하면 예전 Supabase 저장소로 돌아감
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMedia } from '../src/data/db/media.js';

function fakeSb({ invoke, store = {} }) {
  const calls = [];
  const sb = {
    functions: { invoke: async (name, opt) => { calls.push(['invoke', name, opt.body]); return invoke(opt.body); } },
    storage: { from: b => new Proxy({}, { get: (_, k) => async (...a) => { calls.push(['store.' + k, ...a]); return store[k] ? store[k](...a) : { data: null, error: null }; } }) },
  };
  return { sb: () => sb, calls };
}

test('보기 주소: media 함수가 준 주소를 Supabase와 같은 모양으로', async () => {
  const f = fakeSb({ invoke: () => ({ data: { mode: 'r2', urls: { 'a/1.jpg': 'https://m/o/a/1.jpg?e=1&s=x' } } }) });
  const { storage } = createMedia(f.sb);
  const { data } = await storage.createSignedUrls(['a/1.jpg', 'a/2.jpg'], 3600);
  assert.deepEqual(data.map(d => [d.path, d.signedUrl]), [['a/1.jpg', 'https://m/o/a/1.jpg?e=1&s=x'], ['a/2.jpg', null]]);
  const one = await storage.createSignedUrl('a/1.jpg', 60);
  assert.equal(one.data.signedUrl, 'https://m/o/a/1.jpg?e=1&s=x');
});

test('media 함수 실패 → 예전 저장소에서 바로 주소', async () => {
  const f = fakeSb({ invoke: () => ({ data: null, error: new Error('down') }), store: { createSignedUrls: (p) => ({ data: p.map(x => ({ path: x, signedUrl: 'sb:' + x })), error: null }) } });
  const { storage } = createMedia(f.sb);
  const { data } = await storage.createSignedUrls(['a/1.jpg'], 3600);
  assert.equal(data[0].signedUrl, 'sb:a/1.jpg');
  assert.ok(f.calls.some(c => c[0] === 'store.createSignedUrls'));
});

test('올리기: 서버가 supabase라고 하면 예전처럼 저장소에 직접', async () => {
  const f = fakeSb({ invoke: b => ({ data: b.op === 'put' ? { mode: 'supabase' } : {} }) });
  const { storage } = createMedia(f.sb);
  await storage.upload('u1/x.jpg', new Blob(['x']));
  const up = f.calls.find(c => c[0] === 'store.upload');
  assert.ok(up, '저장소 직접 올리기'); assert.equal(up[1], 'u1/x.jpg'); assert.equal(up[3].contentType, 'image/jpeg');
});

test('지우기: media 함수로 (권한·사용 중 확인은 서버가)', async () => {
  const f = fakeSb({ invoke: b => ({ data: { mode: 'r2', deleted: b.paths.length } }) });
  const { storage } = createMedia(f.sb);
  const { data } = await storage.remove(['u1/a.jpg', 'u1/a-t.jpg']);
  assert.equal(data.deleted, 2);
  assert.ok(!f.calls.some(c => c[0] === 'store.remove'));
});
