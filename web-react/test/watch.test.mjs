// 서버 요청 지켜보기(src/host/01b-watch.js)와 올리기 준비 실패 처리(media.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createMedia } from '../src/data/db/media.js';

const src = fs.readFileSync(new URL('../src/host/01b-watch.js', import.meta.url), 'utf8');
function box() {
  const logs = [];
  const f = new Function('window', 'navigator', 'giaLogError', src + '\nreturn { netWatch, netWhat, netClean };');
  const log = (k, m, s, w) => logs.push([k, w, m]);
  return { logs, ...f({ giaLogError: log }, { onLine: true }, log) };
}
const R = (st, o) => new Response(JSON.stringify(o || {}), { status: st });
const U = 'https://x.supabase.co/rest/v1/';
const tick = () => new Promise(r => setTimeout(r, 20));

test('저장이 거절되면 기록하고, 응답은 그대로 돌려줌', async () => {
  const b = box(),
    r = await b.netWatch(U + 'baby_logs?select=*', { method: 'POST' }, async () => R(403, { code: '42501', message: 'row-level security' }));
  assert.equal((await r.json()).code, '42501');
  await tick();
  assert.deepEqual(b.logs, [['save', 'POST baby_logs', '403 42501 row-level security']]);
});
test('정상 흐름(이미 있음·일부러 거절·로그인 만료)은 기록하지 않음', async () => {
  const b = box();
  await b.netWatch(U + 'story_views', { method: 'POST' }, async () => R(409, { code: '23505' }));
  await b.netWatch(U + 'rpc/join_family', { method: 'POST' }, async () => R(400, { code: 'P0001', message: 'bad_code' }));
  await b.netWatch('https://x.supabase.co/auth/v1/token', { method: 'POST' }, async () => R(400));
  await b.netWatch(U + 'posts', {}, async () => R(200));
  await tick();
  assert.deepEqual(b.logs, []);
});
test('연결 끊김: 저장만 기록하고 오류는 그대로 던짐', async () => {
  const b = box(),
    boom = async () => {
      throw new TypeError('Failed to fetch');
    };
  await assert.rejects(b.netWatch(U + 'posts', { method: 'PATCH' }, boom));
  await assert.rejects(b.netWatch(U + 'posts', {}, boom));
  assert.equal(b.logs.length, 1);
  assert.equal(b.logs[0][1], 'PATCH posts');
});
test('전화번호·메일·긴 내용은 기록에서 지움', () => {
  const c = box().netClean('bad "' + '우리 아기 오늘 처음으로 뒤집기를 했어요 정말로요' + '" 010-1234-5678 a@b.com');
  assert.ok(!/1234|a@b|뒤집기/.test(c), c);
});
test('올리기 허가를 못 받으면 옛 저장소로 보내지 않고 실패로 알림', async () => {
  let stored = 0,
    asked = 0;
  const sb = {
    functions: {
      invoke: async () => {
        asked++;
        return { data: null, error: Object.assign(new Error('x'), { context: { status: 403 } }) };
      },
    },
    storage: {
      from: () => ({
        upload: async () => {
          stored++;
          return { error: null };
        },
      }),
    },
  };
  const { data, error } = await createMedia(() => sb).storage.upload('u/x.jpg', new Blob(['x']));
  assert.equal(data, null);
  assert.ok(error);
  assert.equal(stored, 0);
  assert.equal(asked, 1);
});
test('올리기 허가: 잠깐 끊긴 거면 다시 받아서 올림', async () => {
  let n = 0,
    stored = 0;
  const sb = {
    functions: { invoke: async () => (++n < 2 ? { data: null, error: new Error('Failed to fetch') } : { data: { mode: 'supabase' } }) },
    storage: {
      from: () => ({
        upload: async () => {
          stored++;
          return { error: null };
        },
      }),
    },
  };
  const { error } = await createMedia(() => sb).storage.upload('u/x.jpg', new Blob(['x']));
  assert.equal(error, null);
  assert.equal(stored, 1);
});
test('보기 주소: 서버에 못 닿은 것과 거절을 구분', async () => {
  const mk = e =>
    createMedia(() => ({
      functions: { invoke: async () => ({ data: null, error: e }) },
      storage: { from: () => ({ createSignedUrls: async () => ({ data: null, error: e }) }) },
    })).storage.createSignedUrl('a.jpg', 60);
  assert.equal((await mk(new Error('Failed to fetch'))).error.net, true);
  assert.equal((await mk(Object.assign(new Error('no'), { context: { status: 403 } }))).error.net, false);
});
