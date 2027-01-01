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
  rowsOf,
  KEY,
  namoSay,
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
test('갈래마다 핵심 한 줄: 펼칠 내용이 있는 갈래에는 늘 한 줄이 있음', () => {
  const V = [
      { key: 'a', t: 'B형간염 2차', k: '2027-01-08', end: '2027-02-08' },
      { key: 'b', t: '검진 1차', k: '2026-12-22', end: '2027-01-12' },
    ],
    f = x => x,
    m = (days, vax = []) => ({ days, vax, today: '2027-01-01', done: {}, applyEnd: '2월 5일' });
  const r = rowsOf(m(24, V), f);
  assert.equal(r.length, 12);
  assert.equal(r.find(x => x.k === 'vax').s, '검진 1차, 2027-01-12까지');
  assert.ok(r.find(x => x.k === 'vax').hot);
  assert.equal(r.find(x => x.k === 'feed').s, '한 달쯤, 분유 한 번에 90~120ml');
  for (const [, , k, s] of KEY) assert.ok(CARE_NAME[k] && s.length <= 24, s);
  for (let d = 0; d <= 900; d++) {
    const k = new Set(rowsOf(m(d), f).map(x => x.k));
    for (const c of careOf(d)) assert.ok(k.has(c.k), d + c.k);
    assert.equal(k.has('feed'), !!feedStory(d), String(d));
  }
  assert.ok(!careOf(60).some(c => c.k === 'apply'));
  assert.deepEqual(rowsOf(m(null), f), []);
});
test('나모가 말하는 지금: 늘 할 말이 있고, 급한 접종이 꼭 챙길 것', () => {
  const f = x => x,
    m = (days, vax = []) => ({ days, vax, today: '2027-01-01', applyEnd: '2월 5일' }),
    V = [
      { key: 'a', t: 'B형간염 2차', k: '2026-12-30', end: '2027-02-08' },
      { key: 'b', t: '검진 1차', k: '2026-12-22', end: '2027-01-12' },
    ];
  const s = namoSay(m(24, V), f);
  assert.equal(s.must.key, 'b');
  assert.equal(s.soon.rows.length, 2);
  assert.match(s.soon.when, /두 달쯤/);
  assert.equal(rowsOf({ ...m(24), done: {} }, f)[0].k, 'grow');
  assert.match(s.must.s, /2027-01-12까지/);
  assert.match(namoSay(m(24), f).must.s, /2월 5일/);
  assert.equal(namoSay({ ...m(24), applyEnd: null }, f).must, null);
  assert.match(rowsOf({ ...m(40), applyEnd: null, done: {} }, f).find(x => x.k === 'apply').s, /신청했어요/);
  assert.equal(namoSay(m(60), f).must, null);
  for (let d = 0; d <= 1800; d++) {
    const x = namoSay(m(d), f);
    assert.ok(x.now, String(d));
    assert.notEqual(x.now, x.today, String(d));
  }
  assert.ok(new Set([24, 25, 26, 27].map(d => namoSay(m(d), f).today)).size >= 3);
  for (const q of ['지금 지아는?', '지금 지아는 어때?', '요즘 뭐 챙겨야 해?', '이맘때 알려줘', '지금 알아둘 것 알려줘', '나모야 지금 지아는'])
    assert.deepEqual(growAsk(q), { k: 'now' }, q);
  for (const q of ['지금 날씨는?', '지금 몇시야', '지금 지아 열나', '요즘 잠을 안 자', '지금 지아는 자고 있어', '지금 분유 먹었어'])
    assert.ok(!growAsk(q) || growAsk(q).k !== 'now', q);
});
