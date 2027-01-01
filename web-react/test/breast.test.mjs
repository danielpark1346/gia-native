import test from 'node:test';
import assert from 'node:assert/strict';
import { breastStats, breastBars, feedNews } from '../src/breast.js';
const H = 36e5,
  D = 24 * H,
  F = Date.UTC(2026, 11, 24, 15);
const b = (h, l = 10, r = 10) => ({ kind: 'breast', s: F + h * H, e: null, l: l * 60, r: r * 60 });
const bot = h => ({ kind: 'formula', s: F + h * H, e: null, l: 0, r: 0 });
test('횟수·간격·좌우: 오늘은 하루 평균에서 빠짐', () => {
  const s = breastStats([b(0), b(3), b(6, 20, 10), b(24)], F, F + 7 * D, F + 25 * H);
  assert.equal(s.n, 4);
  assert.equal(s.perDay, 3);
  assert.equal(s.days, 1);
  assert.equal(Math.round(s.each), 23);
  assert.equal(s.lPct, 56);
  assert.equal(s.gap, 180); // 6시 → 24시(18시간)는 기록이 빠진 것으로 봄
});
test('간격은 모유·젖병을 합쳐서, 이어 먹인 보충은 한 끼로', () => {
  // 1시에 20분 먹이고 1시 30분에 분유 보충 → 한 끼
  const s = breastStats([b(-2), b(1), { ...bot(1.5), ml: 40 }, { ...bot(4), ml: 80 }, b(8)], F, F + 7 * D, F + 7 * D);
  assert.equal(s.n, 4);
  assert.equal(s.perDay, 4);
  assert.equal(s.gap, (180 + 180 + 240) / 3);
  assert.equal(s.each, 20);
  assert.equal(s.eachMl, 60);
});
test('분유만 먹이는 집도 나옴', () => {
  const s = breastStats(
    [
      { ...bot(0), ml: 100 },
      { ...bot(3), ml: 120 },
    ],
    F,
    F + 7 * D,
    F + D,
  );
  assert.equal(s.perDay, 2);
  assert.equal(s.gap, 180);
  assert.equal(s.each, null);
  assert.equal(s.eachMl, 110);
  assert.equal(s.lPct, null);
});
test('기록이 없거나 시간만 있어도 안 깨짐', () => {
  assert.equal(breastStats([], F, F + 7 * D, F).perDay, null);
  const s = breastStats([{ kind: 'breast', s: F, e: F + H / 2, l: 0, r: 0 }], F, F + 7 * D, F + H);
  assert.equal(s.each, 30);
  assert.equal(s.lPct, null);
  assert.equal(s.perDay, 1);
});
test('자정을 넘긴 수유는 두 칸으로 나뉨', () => {
  const x = breastBars([b(23.9)], F);
  assert.equal(x.length, 2);
  assert.deepEqual([x[0].d, x[1].d, x[0].b, x[1].a], [0, 1, 1, 0]);
});
test('모유·분유·유축 비율은 횟수로, 보는 7일만', () => {
  const s = breastStats(
    [{ ...bot(-1), ml: 50 }, b(0), { ...bot(3), ml: 80 }, { ...bot(6), ml: 60 }, b(9), { ...bot(12), kind: 'pumped', ml: 40 }],
    F,
    F + 7 * D,
    F + D,
  );
  assert.deepEqual(s.mix, [
    { k: 'breast', n: 2, ml: 0 },
    { k: 'formula', n: 2, ml: 140 },
    { k: 'pumped', n: 1, ml: 40 },
  ]);
  assert.equal(breastBars([bot(3)], F)[0].k, 'formula');
});
test('밤: 전날 밤 9시부터 아침 7시, 가장 길게 쉰 시간과 횟수', () => {
  const s = breastStats([b(-4), b(-2), b(2), b(5), b(8), b(12), b(20), b(22)], F, F + 7 * D, F + D);
  assert.equal(s.nights.length, 1);
  assert.equal(s.nights[0].n, 3);
  assert.equal(s.nights[0].rest, 240);
  // 밤새 안 깬 날도 셈(20시 → 6시 30분)
  const q = breastStats([b(-4), b(6.5)], F, F + 7 * D, F + D);
  assert.equal(q.nights[0].rest, 630);
});
test('한 줄 요약: 많이 달라진 것부터 두 개, 비슷하면 비움', () => {
  const wk = (from, step) => Array.from({ length: Math.floor(168 / step) }, (_, i) => b(from + i * step));
  const logs = [...wk(-168, 2), ...wk(0, 4)],
    st = breastStats(logs, F, F + 7 * D, F + 7 * D),
    pv = breastStats(logs, F - 7 * D, F, F + 7 * D),
    hm = m => Math.round(m) + '분';
  const r = feedNews(st, pv, hm);
  assert.equal(r.length, 2);
  assert.ok(
    r.every(x => /줄었어요|덜|길/.test(x)),
    r.join(),
  );
  assert.deepEqual(feedNews(st, st, hm), []);
  assert.deepEqual(feedNews(st, { ...pv, days: 2 }, hm), []);
});
