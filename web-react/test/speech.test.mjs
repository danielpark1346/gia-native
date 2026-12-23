// 마이크로 듣기(src/speech.js): 가짜 휴대폰 플러그인·가짜 브라우저 음성 인식으로 흐름 확인 (진짜 마이크는 쓰지 않음)
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
const { speechKind, listen, speechErrorText } = await import('../src/speech.js');
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

// 가짜 플러그인: start()는 시험이 직접 끝냄(res/rej). 이벤트는 emit 으로 보냄
function fakeNative(platform, o = {}) {
  const L = {}, N = { calls: [], perm: o.perm || 'granted', avail: o.avail !== false, removed: 0 };
  N.emit = (ev, d) => (L[ev] || []).slice().forEach(f => f(d));
  window.giaDesktop = undefined; window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => platform, Plugins: o.noPlugin ? {} : { SpeechRecognition: {
    checkPermissions: async () => { N.calls.push('check'); return { speechRecognition: N.perm }; },
    requestPermissions: async () => { N.calls.push('request'); N.perm = o.grant === false ? 'denied' : 'granted'; return { speechRecognition: N.perm }; },
    available: async () => { N.calls.push('available'); return { available: N.avail }; },
    start: opt => { N.calls.push('start'); N.opt = opt; if (opt.partialResults) return Promise.resolve(); return new Promise((res, rej) => { N.res = res; N.rej = rej; }); },
    stop: () => { N.calls.push('stop'); if (platform === 'ios') { N.emit('listeningState', { status: 'stopped' }); return Promise.resolve(); } return new Promise(() => {}); },   // 안드로이드 stop 은 답을 주지 않음
    addListener: (ev, fn) => { (L[ev] = L[ev] || []).push(fn); return { remove: async () => { L[ev] = L[ev].filter(x => x !== fn); N.removed++; } }; } } } };
  return N;
}
const count = (N, c) => N.calls.filter(x => x === c).length;

test('어디서 마이크를 쓸 수 있는지', () => {
  fakeNative('android'); assert.equal(speechKind(), 'native');
  fakeNative('ios'); assert.equal(speechKind(), 'native');
  fakeNative('android', { noPlugin: true }); assert.equal(speechKind(), null);                 // 예전 앱 빌드: 글로 쓰기
  window.webkitSpeechRecognition = class {}; assert.equal(speechKind(), null);                // 앱 안에서는 브라우저 음성 인식을 쓰지 않음
  window.Capacitor = undefined; assert.equal(speechKind(), 'web');
  window.giaDesktop = {}; assert.equal(speechKind(), null); window.giaDesktop = undefined;   // PC 앱
  window.webkitSpeechRecognition = undefined; assert.equal(speechKind(), null);
});

test('안드로이드: 권한 묻기 → 듣기 → 후보 여러 개 돌려받기', async () => {
  const N = fakeNative('android', { perm: 'prompt' }), states = [];
  const c = listen({ onState: s => states.push(s) }); await tick(5);
  assert.deepEqual(N.calls, ['check', 'request', 'available', 'start']); assert.deepEqual(N.opt, { language: 'ko-KR', maxResults: 5, partialResults: false, popup: false });
  N.emit('listeningState', { status: 'started' }); N.emit('listeningState', { status: 'stopped' });
  N.res({ matches: [' 분유  120 먹었어 ', '분유 120 먹었어', '', '분유 백이십 먹었어'] });
  assert.deepEqual(await c.done, { alts: ['분유 120 먹었어', '분유 백이십 먹었어'] });
  assert.deepEqual(states, ['ask', 'listening', 'speaking', 'thinking']); await tick(5); assert.equal(N.removed, 1);   // 듣기가 끝나면 이벤트 연결을 정리
});

test('안드로이드: 못 들음 · 권한 거부 · 쓸 수 없음 · 인터넷 문제', async () => {
  for (const [msg, code] of [['No match', 'nospeech'], ['No speech input', 'nospeech'], ['Missing permission', 'denied'], ['Insufficient permissions', 'denied'], ['Network error', 'network'], ['error from server', 'network'],
    ['RecognitionService busy', 'busy'], ['Client side error', 'busy'], ['Speech recognition service is not available.', 'unavailable'], ['Audio recording error', 'nomic'], ['???', 'error']]) {
    const N = fakeNative('android'), c = listen(); await tick(5); N.rej(new Error(msg)); assert.deepEqual(await c.done, { error: code }, msg);
  }
  let N = fakeNative('android', { perm: 'prompt', grant: false }), c = listen(); assert.deepEqual(await c.done, { error: 'denied' }); assert.equal(count(N, 'start'), 0);
  N = fakeNative('android', { avail: false }); c = listen(); assert.deepEqual(await c.done, { error: 'unavailable' }); assert.equal(count(N, 'start'), 0);
  N = fakeNative('android'); c = listen(); await tick(5); N.res({ matches: [] }); assert.deepEqual(await c.done, { error: 'nospeech' });
  fakeNative('android', { noPlugin: true }); assert.deepEqual(await listen().done, { error: 'unavailable' });
  for (const k of ['nospeech', 'denied', 'network', 'busy', 'unavailable', 'nomic', 'error']) assert.ok(speechErrorText(k, 'native').length > 5, k); assert.equal(speechErrorText('cancel'), '');
});

test('안드로이드: 듣는 중에 누르면 그만 듣고, 닫으면 버림', async () => {
  let N = fakeNative('android'), c = listen(); await tick(5); c.stop(); assert.equal(count(N, 'stop'), 1); N.res({ matches: ['응가했어'] }); assert.deepEqual(await c.done, { alts: ['응가했어'] });
  N = fakeNative('android'); c = listen(); await tick(5); c.cancel(); assert.deepEqual(await c.done, { error: 'cancel' }); assert.equal(count(N, 'stop'), 1);
  N.res({ matches: ['늦게 온 답'] }); await tick(5);   // 버린 뒤에 온 답은 무시 (오류 없이)
});

test('아이폰: 중간 글자를 보여 주다가 조용해지면 끝냄', async t => {
  const N = fakeNative('ios'), parts = [], states = [];
  const c = listen({ onPartial: x => parts.push(x), onState: s => states.push(s), silenceMs: 60, firstMs: 400, maxMs: 2000 }); await tick(5);
  assert.deepEqual(N.calls, ['check', 'available', 'start']); assert.equal(N.opt.partialResults, true);
  N.emit('partialResults', { matches: ['분유'] }); await tick(30); N.emit('partialResults', { matches: ['분유 백이십'] }); await tick(30); N.emit('partialResults', { matches: ['분유 120 먹었어', '분유 백이십 먹었어'] });
  await tick(30); assert.equal(count(N, 'stop'), 0, '말하는 동안에는 끝내지 않음');
  await tick(80); assert.equal(count(N, 'stop'), 1, '조용해지면 끝냄');
  N.emit('partialResults', { matches: ['분유 120 먹었어.'] });   // 끝낸 뒤 마지막으로 다듬어진 글자
  assert.deepEqual(await c.done, { alts: ['분유 120 먹었어.'] }); assert.deepEqual(parts, ['분유', '분유 백이십', '분유 120 먹었어', '분유 120 먹었어.']);
  assert.equal(states[0], 'ask'); assert.ok(states.includes('listening') && states.includes('speaking') && states.includes('thinking'));
});

test('아이폰: 아무 말도 없으면 기다리다 끝냄 · 인식기가 스스로 끝내도 됨 · 닫으면 마이크를 끔', async () => {
  let N = fakeNative('ios'), c = listen({ silenceMs: 60, firstMs: 120, maxMs: 2000 }); await tick(5); assert.equal(count(N, 'stop'), 0);
  assert.deepEqual(await c.done, { error: 'nospeech' }); assert.equal(count(N, 'stop'), 1);
  N = fakeNative('ios'); c = listen({ silenceMs: 500, firstMs: 3000, maxMs: 5000 }); await tick(5); N.emit('partialResults', { matches: ['2시간 잤어'] }); N.emit('listeningState', { status: 'stopped' });
  assert.deepEqual(await c.done, { alts: ['2시간 잤어'] }); assert.equal(count(N, 'stop'), 0);
  N = fakeNative('ios'); c = listen(); await tick(5); c.cancel(); assert.deepEqual(await c.done, { error: 'cancel' }); assert.equal(count(N, 'stop'), 1);
  N = fakeNative('ios', { perm: 'prompt', grant: false }); c = listen(); assert.deepEqual(await c.done, { error: 'denied' }); assert.equal(count(N, 'start'), 0);
});

test('브라우저: 음성 인식 결과 · 못 들음 · 막혀 있음', async () => {
  window.Capacitor = undefined; let cur;
  window.webkitSpeechRecognition = class { constructor() { cur = this; } start() { setTimeout(() => this.onstart && this.onstart(), 1); } stop() { setTimeout(() => this.onend && this.onend(), 1); } abort() { this.aborted = true; setTimeout(() => this.onend && this.onend(), 1); } };
  const res = (texts, final) => cur.onresult({ resultIndex: 0, results: [Object.assign(texts.map(t => ({ transcript: t })), { isFinal: final })] });
  let parts = [], c = listen({ onPartial: x => parts.push(x) }); await tick(5); assert.equal(cur.lang, 'ko-KR'); assert.equal(cur.maxAlternatives, 5);
  res(['분유 백'], false); res(['분유 120 먹었어', '분유 백이십 먹었어'], true); cur.onend();
  assert.deepEqual(await c.done, { alts: ['분유 120 먹었어', '분유 백이십 먹었어'] }); assert.deepEqual(parts, ['분유 백', '분유 120 먹었어']);
  c = listen(); await tick(5); res(['응가했'], false); cur.onend(); assert.deepEqual(await c.done, { alts: ['응가했'] });           // 확정 전이라도 들은 글자가 있으면 그걸로
  c = listen(); await tick(5); cur.onerror({ error: 'no-speech' }); cur.onend(); assert.deepEqual(await c.done, { error: 'nospeech' });
  c = listen(); await tick(5); cur.onerror({ error: 'not-allowed' }); assert.deepEqual(await c.done, { error: 'denied' });
  c = listen(); await tick(5); cur.onerror({ error: 'service-not-allowed' }); assert.deepEqual(await c.done, { error: 'unavailable' });
  c = listen(); await tick(5); cur.onerror({ error: 'network' }); cur.onend(); assert.deepEqual(await c.done, { error: 'network' });
  c = listen(); await tick(5); c.cancel(); assert.deepEqual(await c.done, { error: 'cancel' }); assert.equal(cur.aborted, true);
  window.webkitSpeechRecognition = undefined;
});
