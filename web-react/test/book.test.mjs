import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pastOf, findIntent } from '../src/find.js';
import { facts, pickPhotos, pickLocal, plan, lay, themeOf, sift, gauge, cropOf, pdfOf, rhythmRows, PG } from '../src/book.js';
const LAY = l => plan(l).flatMap(pg => lay(pg, themeOf('F'), k => ({ ko: k, age: '', en: 'December 1' })).it.filter(x => x.t === 'pic' || x.t === 'card'));
const T = Date.parse('2026-12-24T18:00:00+09:00'), iso = t => new Date(t + 9 * 3600e3).toISOString().slice(0, 10), w = (s, b = '2025-08-10') => { const r = pastOf(s, T, b); return r && [iso(r.from), iso(r.to), r.label]; };
test('나모: 옛날 사진 때 알아듣기', () => {
  assert.deepEqual(w('작년이맘때사진보여줘'), ['2025-12-10', '2026-01-08', '작년 이맘때']); assert.deepEqual(w('1년 전 오늘'), ['2025-12-24', '2025-12-25', '1년 전 오늘']); assert.deepEqual(w('한 달 전 사진'), ['2026-11-19', '2026-11-30', '한 달 전']);
  assert.deepEqual(w('작년 크리스마스 사진'), ['2025-12-24', '2025-12-26', '작년 크리스마스']); assert.deepEqual(w('여름에 찍은 거'), ['2026-06-01', '2026-09-01', '올해 여름']); assert.deepEqual(w('태어난 날 사진'), ['2025-08-10', '2025-08-13', '태어났을 때']);
  assert.deepEqual(w('백일 때 사진')[2], '백일 무렵'); assert.deepEqual(w('50일 때 사진'), ['2025-09-26', '2025-10-01', '50일 무렵']); assert.deepEqual(w('10월 사진'), ['2026-10-01', '2026-11-01', '10월']); assert.deepEqual(w('작년 10월 사진'), ['2025-10-01', '2025-11-01', '작년 10월']); assert.deepEqual(w('태어나서 지금까지 앨범으로'), ['2025-08-10', '2026-12-25', '태어나서 지금까지']);
  for (const s of ['오늘 사진', '이번 주 사진', '사진 보여줘']) assert.equal(w(s), null, s); assert.equal(findIntent('작년 이맘때 사진 보여줘'), 'photo');
});
const R = { n: 191, bl: 38774, bn: 75, br: 45147, fh: [3, 3, 1, 2, 1, 2, 5, 8, 3, 3, 5, 2, 6, 6, 5, 8, 4, 7, 3, 4, 7, 4, 2, 0], ml: 2500, ph: [0, 1, 1, 0, 0, 0, 0, 5, 2, 1, 1, 0, 3, 1, 1, 2, 3, 1, 0, 0, 5, 4, 0, 0], gap: { nn: 28, on: 57, now: 113, old: 170 }, top: [{ n: 174, name: '엄마' }, { n: 17, name: '지아 아빠' }], busy: { d: '2026-12-23', n: 27 }, days: 15, pooF: 24, pooN: 31, night: { c: 11, now: 1.3, old: 0.4 }, sleep: { m: 187, n: 6, at: '2026-12-22T07:55:36Z' } };
test('기록에서 재미있는 점', () => { const l = facts(R, '지아'); assert.ok(l.length >= 8); assert.equal(l[0].t, '응가의 77%는 먹고 한 시간 안에 해요'); assert.ok(!l.some(f => /NaN|undefined|null/.test(f.t + f.s))); assert.ok(!l.some(f => /새벽 수유/.test(f.t))); assert.deepEqual(facts({ n: 5, days: 1 }, '지아'), []); assert.notEqual(facts(R, '지아', 1)[0].t, l[0].t); console.log(l.map(f => f.t + ' / ' + f.s).join('\n')); });
test('책: 사진 고르기·쪽 나누기·PDF', async () => {
  const ph = Array.from({ length: 90 }, (_, i) => ({ p: 'a' + i, d: `2026-12-${String(1 + Math.floor(i / 6)).padStart(2, '0')}`, w: i % 3 ? 900 : 1600, h: 1200, c: i % 6 ? '' : '글 ' + i })), l = pickPhotos(ph, 40); assert.equal(l.length, 40); assert.equal(new Set(l.map(x => x.d)).size, 15);
  const pg = LAY(l); assert.deepEqual(pg.map(x => x.p.p).sort(), l.map(x => x.p).sort()); for (const x of pg) assert.ok(x.x >= 0 && x.x + x.w <= PG.w && x.y >= 0 && x.y + x.h <= PG.h && x.h > 200, JSON.stringify(x));
  for (const one of [[{ d: 'a', w: 900, h: 1600 }], [{ d: 'a', w: 3000, h: 900 }], [{ d: 'a' }, { d: 'a' }, { d: 'a' }], [{ d: 'a', star: true }, { d: 'a', star: true }, { d: 'a', star: true }]]) assert.equal(LAY(one).length, one.length);
  assert.ok(plan(l.map(x => ({ ...x, star: true }))).every((p, i, all) => !i || !(p.l.length === 1 && all[i - 1].l.length === 1) || i === all.length - 1), '한 장짜리 쪽이 잇따르지 않게');
  const b = pdfOf([{ bytes: new Uint8Array([255, 216, 255, 217]), w: 10, h: 14 }], '지아의 앨범'), s = Buffer.from(await b.arrayBuffer()).toString('latin1'), x = +/startxref\n(\d+)/.exec(s)[1]; assert.equal(s.slice(x, x + 4), 'xref'); assert.ok(/\/Count 1/.test(s));
  assert.equal(rhythmRows([{ kind: 'sleep', started_at: '2026-12-23T23:00:00+09:00', ended_at: '2026-12-24T02:00:00+09:00' }], ['2026-12-23', '2026-12-24']).map(r => r.s.length).join(), '1,1');
});
test('책: 자를 자리는 언제나 사진 안의 정수 (아이폰은 조금만 벗어나도 안 그림)', async () => {
  let n = 0;
  const all = [[1200, 1600], [1600, 1200], [1080, 1440], [888, 747], [4032, 3024], [3000, 900], [37, 4001], [1, 1]].flatMap(([w, h]) => Array.from({ length: 12 }, (_, i) => ({ p: w + 'x' + h + i, d: '2026-12-' + (10 + i % 5), w, h })));
  for (const x of LAY(all)) for (const f of [[], [0, 0], [100, 100], [33.3, 71.7]]) { n++; const [sx, sy, sw, sh] = cropOf(x.p.w, x.p.h, x.w, x.h, ...f); assert.ok([sx, sy, sw, sh].every(Number.isInteger) && sx >= 0 && sy >= 0 && sw >= 1 && sh >= 1 && sx + sw <= x.p.w && sy + sh <= x.p.h, JSON.stringify([x.p.p, sx, sy, sw, sh])); }
  assert.ok(n > 80); for (const [w, h] of [[1414, 1000], [1414, 1500], [200, 900]]) { const [sx, sy, sw, sh] = cropOf(1200, 1600, w, h); assert.ok(sx + sw <= 1200 && sy + sh <= 1600 && Math.abs(sw / sh - w / h) < 0.01); }
});
test('책: 휴대폰이 고르기(흐린 것·같은 장면 빼기)', () => {
  const W = 90, H = 80, img = f => { const a = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = f(x, y); return a; }, tex = (x, y, k) => 128 + 90 * Math.sin((x + k * 7) / (2 + k / 4)) * Math.cos((y + k * 3) / (3 - k / 4));
  const g = [gauge(img((x, y) => tex(x, y, 0)), W, H), gauge(img((x, y) => tex(x, y, 0) + 2), W, H), gauge(img((x, y) => tex(x, y, 2)), W, H), gauge(img((x, y) => 100 + x / 2), W, H), gauge(img((x, y) => 12 + tex(x, y, 3) / 20), W, H)];
  assert.ok(g[0].sharp > g[3].sharp * 3 && g[4].light < 45); const l = g.map((q, i) => ({ p: 'p' + i, d: '2026-12-0' + (i < 2 ? 1 : i), w: 900, h: 1200, l: 0, g: q }));
  const s = sift(l, 2).map(p => p.p); assert.equal(s.length, 2); assert.ok(s.includes('p2') && (s.includes('p0') || s.includes('p1'))); assert.equal(sift(l, 4).length, 4); const k = pickLocal(sift(l, 2), 1); assert.equal(k.length, 1); assert.ok(k[0].g);
});
