import test from 'node:test';
import assert from 'node:assert/strict';
import { NOW, FIRSTS, nowOf, growPlan, growAsk, monthText } from '../src/grow.js';
test('이맘때 이야기: 갈래마다 하나씩, 출처가 꼭 있음', () => {
  for (const [a, z, h, s, src] of NOW) assert.ok(a <= z && h && s.length < 110 && src);
  for (let d = 0; d <= 200; d++) {
    const l = nowOf(d);
    assert.ok(l.length >= 1 || d > 200, String(d));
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
