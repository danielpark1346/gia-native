import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NOW,
  FIRSTS,
  nowOf,
  growPlan,
  growAsk,
  monthText,
  feedStory,
  feedTip,
  CARE,
  CARE_NAME,
  careOf,
  tipsOf,
  todayPick,
  tilesOf,
} from '../src/grow.js';
test('이맘때 이야기: 갈래마다 하나씩, 출처가 꼭 있음', () => {
  for (const [a, z, h, s, src] of NOW) assert.ok(a <= z && h && s.length < 110 && src);
  for (let d = 0; d <= 180; d++) {
    const l = nowOf(d);
    assert.ok(l.length >= 1, String(d));
    assert.equal(new Set(l.map(x => x.h)).size, l.length, String(d));
  }
  assert.deepEqual(nowOf(null), []);
});
test('곧 만날 모습: 가까운 두 묶음, 해낸 것은 빠지고 처음으로', () => {
  const p = growPlan(24);
  assert.deepEqual(
    p.soon.map(x => x.m),
    [2, 4],
  );
  assert.equal(p.past.length, 0);
  const q = growPlan(70, { smile: { day: '2027-01-30' } });
  assert.deepEqual(
    q.soon.map(x => x.m),
    [4, 6],
  );
  assert.deepEqual(
    q.past.map(x => x.k),
    ['head'],
  );
  assert.deepEqual(
    q.did.map(x => x.k),
    ['smile'],
  );
  FIRSTS.forEach(x => assert.ok(!/undefined/.test(monthText(x.m)) && x.did.length <= 40));
});
test('나모에게 묻기: 보통 언제 · 우리 아기 언제 했지 · 걱정은 넘김', () => {
  const k = t => (growAsk(t) || {}).k;
  assert.equal(k('뒤집기 언제 해?'), 'roll');
  assert.equal(k('아기 뒤집기는 몇 개월에 해'), 'roll');
  assert.equal(k('목 언제 가눠?'), 'neck');
  assert.equal(k('언제 걸어?'), 'walk');
  assert.deepEqual(growAsk('언제 걸었지?'), { k: 'walk', past: true });
  assert.equal(k('언제 웃어?'), 'smile');
  assert.equal(k('언제부터 색깔 보여?'), 'see');
  assert.equal(k('흑백으로 언제까지 보여?'), 'see');
  assert.deepEqual(growAsk('지아 언제 뒤집었지?'), { k: 'roll', past: true });
  for (const t of [
    '뒤집기가 늦는 것 같아',
    '아직 못 뒤집는데 언제 해?',
    '오늘 처음 뒤집었어',
    '지아 웃는 사진 보여줘',
    '다음 수유 언제야?',
    '병원 언제 가?',
    '예방접종 언제야?',
    '감기약 언제 먹여',
  ])
    assert.equal(growAsk(t), null, t);
});
test('먹는 양: 어느 날이든 한 줄만 지금, 브리핑에는 날마다 하나', () => {
  for (let d = 0; d <= 210; d++) {
    assert.equal(feedStory(d).rows.filter(r => r.on).length, 1, String(d));
    const t = feedTip(d);
    assert.ok(t.t && t.s && t.src && !/undefined/.test(t.s), String(d));
  }
  assert.equal(feedStory(211), null);
  assert.equal(feedTip(300), null);
  assert.ok(new Set([24, 25, 26, 27, 28, 29].map(d => feedTip(d).t)).size >= 5);
  assert.equal(growAsk('수유량 언제 늘려?').k, 'feed');
  assert.equal(growAsk('분유 양은 어떻게 늘려').k, 'feed');
  assert.equal(growAsk('오늘 수유량은?'), null);
});
test('챙길 것 모음: 갈래와 출처가 맞고, 병원에 갈 때가 첫돌까지 늘 있음', () => {
  for (const [a, z, k, x, src] of CARE) assert.ok(a <= z && CARE_NAME[k] && x.length < 130 && src, x);
  for (let d = 0; d <= 365; d++) {
    const c = careOf(d);
    assert.equal(c[0].k, 'doc', String(d));
    assert.equal(c[0].rows.filter(x => /38도/.test(x)).length, 1, String(d));
  }
  assert.ok(tipsOf(24).length >= 2);
  assert.ok(!tipsOf(24).some(x => /건강검진/.test(x.t)));
  assert.deepEqual(careOf(null), []);
});
test('오늘은 이것만: 세 개 이하, 급한 접종이 먼저, 날마다 바뀜', () => {
  const V = [
      { key: 'a', t: 'B형간염 2차', k: '2027-01-08', end: '2027-02-08' },
      { key: 'b', t: '검진 1차', k: '2026-12-22', end: '2027-01-12' },
      { key: 'c', t: '잡아 둔 것', k: '2026-12-20', end: '2027-01-05', ev: true },
    ],
    f = x => x;
  const p = todayPick(24, V, '2027-01-01', f);
  assert.deepEqual(p.map(x => x.tab).slice(0, 2), ['vax', 'feed']);
  assert.equal(p[0].t, '검진 1차');
  for (let d = 0; d <= 1000; d++) {
    const q = todayPick(d, [], '2027-01-01', f),
      k = new Set(tilesOf(d, 0).map(x => x.k));
    assert.ok(q.length <= 3, String(d));
    for (const x of q) assert.ok(k.has(x.tab), d + x.tab);
  }
  assert.ok(new Set([24, 25, 26, 27, 28].map(d => todayPick(d, V, '2027-01-01', f)[2].s)).size >= 4);
  assert.deepEqual(todayPick(null, [], '', f), []);
});
