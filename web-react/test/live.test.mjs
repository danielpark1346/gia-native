import test from 'node:test';
import assert from 'node:assert/strict';
import { liveNow, dayFeeds, meals } from '../src/live.js';
const H = 36e5,
  M = 6e4,
  now = Date.parse('2027-01-02T19:00:00+09:00'),
  day0 = Date.parse('2027-01-02T00:00:00+09:00'),
  f = (k, ago, x = {}) => ({ k, s: now - ago, e: null, l: 0, r: 0, ml: 0, ...x }),
  X = o => ({ name: '지아', rows: [], gap: 180, day0, ...o });
test('지금: 자는 중 · 먹는 중 · 배고플 때 · 방금 먹음을 기록대로', () => {
  const fed = f('breast', 80 * M, { l: 600, r: 300 });
  assert.match(liveNow(X({ rows: [fed], sleep: now - 40 * M }), now).say, /자고 있어요. 40분째/);
  assert.match(liveNow(X({ rows: [fed], feeding: now - 5 * M }), now).say, /먹고 있어요. 5분째/);
  assert.match(liveNow(X({ rows: [f('breast', 170 * M)] }), now).say, /2시간 50분 됐어요. 슬슬 배고플/);
  assert.match(liveNow(X({ rows: [f('formula', 10 * M, { ml: 90 })] }), now).say, /^10분 전에 먹었어요/);
  assert.match(liveNow(X({ rows: [fed] }), now).say, /1시간 20분 됐어요. 다음은 오후 8시 40분쯤/);
  assert.match(
    liveNow(X({ rows: [f('breast', 3 * H), f('sleep', 2 * H, { e: now - 20 * M })], gap: 300 }), now).say,
    /1시간 40분 자고 일어난 지 20분/,
  );
});
test('시간이 흐르면 말도 바뀌고, 오래된 기록으로는 지금을 말하지 않음', () => {
  const x = X({ rows: [f('breast', 10 * M)] });
  assert.notEqual(liveNow(x, now).say, liveNow(x, now + H).say);
  assert.equal(liveNow(x, now + 13 * H), null);
  assert.equal(liveNow(X({}), now), null);
  assert.equal(liveNow(X({ rows: [f('breast', -2 * H)] }), now), null); // 앞날로 잘못 적은 것
});
test('오늘 합계: 이어 먹은 것은 한 끼, 어제부터 잔 잠은 오늘 것만', () => {
  const rows = [f('breast', 80 * M, { l: 600, r: 600 }), f('formula', 55 * M, { ml: 60 }), f('diaper', 30 * M), f('sleep', 20 * H, { e: day0 + H })];
  assert.equal(meals(rows), 1);
  assert.equal(liveNow(X({ rows }), now).today, '오늘 수유 1번 · 기저귀 1번 · 잠 1시간');
  assert.deepEqual(dayFeeds(X({ rows }), now), { n: 1, ml: 60, bottles: 1 });
  assert.equal(dayFeeds(X({}), now), null);
});
