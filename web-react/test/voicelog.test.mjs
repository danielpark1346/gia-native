// 말로 기록: 문장을 규칙으로 읽는 부분 (src/voicelog.js). 기준 시각은 한국 시간 2026-12-23 17:39
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseVoice, normalize, looksDone } from '../src/voicelog.js';

const now = Date.UTC(2026, 11, 23, 8, 39);
const at = (d, h, m = 0) => Date.UTC(2026, 11, d, h - 9, m);
const babies = [{ id: 'b1', names: ['박지아', '지아'] }, { id: 'b2', names: ['박서준', '서준'] }];
const P = t => parseVoice(t, { now, babies });
const one = t => { const r = P(t); assert.deepEqual(r.fails, [], t); assert.equal(r.items.length, 1, t); return r.items[0]; };

test('시간을 말하지 않거나 "지금"이면 지금 시각', () => {
  for (const t of ['지금 대변쌌어', '방금 응가했어', '응가', '지아가 방금 응가를 했어요', '똥 쌌어']) { const i = one(t); assert.equal(i.kind, 'diaper'); assert.equal(i.dia, 'poo'); assert.equal(i.start, now); assert.equal(i.when, '지금'); }
});
test('분유: 양·단위·한글 숫자·걸린 시간', () => {
  for (const t of ['분유 120 먹었어', '지아야 분유 120 먹었어', '분유 백이십 먹었어', '분유 120cc', '분유 120 밀리리터', '분유 120ml 줬어요.']) { const i = one(t); assert.equal(i.kind, 'formula'); assert.equal(i.ml, 120, t); assert.equal(i.start, now); }
  const d = one('분유를 이십 분 동안 백 미리 먹었어'); assert.equal(d.ml, 100); assert.equal(d.start, now - 20 * 6e4); assert.equal(d.end, now);
  assert.equal(one('분유 먹었어').ml, null);
  assert.equal(one('분유 120 탔는데 80 먹었어').ml, 80);
  assert.equal(one('젖병으로 100 먹였어').kind, 'formula');
});
test('틀리기 쉬운 양은 기록하지 않고 물어봄', () => {
  for (const t of ['분유 1200', '분유 60 줬는데 반만 먹었어', '120 먹었어', '수유했어', '모유 20분 먹였어', '잤어', '어제 분유 100', '안녕', '쉬었어', '배고파', '체온 137도'])
    { const r = P(t); assert.equal(r.items.length, 0, t); assert.equal(r.fails.length, 1, t); }
});
test('시각: 몇 분 전 · 몇 시 · 오전/오후 · 어제', () => {
  assert.equal(one('30분 전에 응가했어').start, now - 30 * 6e4);
  assert.equal(one('2시간 전에 분유 100').start, now - 120 * 6e4);
  assert.equal(one('세 시에 분유 80 먹었어').start, at(23, 15));
  assert.equal(one('아까 세 시 반에 쉬했어').start, at(23, 15, 30));
  assert.equal(one('5시에 분유').start, at(23, 17));
  assert.equal(one('6시 반에 분유 100').start, at(23, 6, 30));       // 18:30은 아직 안 왔으니 아침
  assert.equal(one('12시에 분유 90').start, at(23, 12));
  assert.equal(one('오후 3시 20분쯤 분유 120').start, at(23, 15, 20));
  assert.equal(one('15:20 분유 110').start, at(23, 15, 20));
  assert.equal(one('새벽 2시에 왼쪽 10분').start, at(23, 2));
  assert.equal(one('밤 12시에 분유 120').start, at(23, 0));
  assert.equal(one('어제 밤 11시에 분유 100').start, at(22, 23));
  assert.equal(one('어제 저녁 8시에 목욕했어').when, '어제 오후 8:00');
  assert.equal(one('분유 120 먹었어 30분 전에').start, now - 30 * 6e4);
});
test('모유: 좌우 분 · 마지막 쪽', () => {
  const a = one('왼쪽 10분 오른쪽 15분 먹였어'); assert.deepEqual([a.kind, a.L, a.R, a.last], ['breast', 10, 15, 'R']); assert.equal(a.start, now - 25 * 6e4); assert.equal(a.end, now);
  const b = one('양쪽 10분씩 먹였어'); assert.deepEqual([b.L, b.R], [10, 10]);
  const c = one('오른쪽 십오분'); assert.deepEqual([c.L, c.R, c.last], [0, 15, 'R']);
  const d = one('10분 전에 왼쪽 5분'); assert.equal(d.start, now - 10 * 6e4); assert.equal(d.end, now - 5 * 6e4);
  assert.equal(one('모유수유 했어').L, 0);
});
test('유축: 짠 것과 먹인 것 구분', () => {
  assert.deepEqual([one('유축 120 했어').kind, one('유축 120 했어').ml], ['pump', 120]);
  assert.deepEqual([one('유축한 거 80 먹였어').kind, one('유축한 거 80 먹였어').ml], ['pumped', 80]);
  assert.equal(one('수유 100 했어').kind, 'formula');
});
test('수면: 길이 · 범위 · 타이머 시작/끝', () => {
  const a = one('2시간 잤어'); assert.equal(a.start, now - 120 * 6e4); assert.equal(a.end, now);
  assert.equal(one('한 시간 반 잤어').start, now - 90 * 6e4);
  const b = one('1시부터 3시까지 잤어'); assert.deepEqual([b.start, b.end], [at(23, 13), at(23, 15)]);
  const c = one('밤 11시부터 아침 7시까지 잤어'); assert.deepEqual([c.start, c.end], [at(22, 23), at(23, 7)]);
  const d = one('3시에 자서 5시에 깼어'); assert.deepEqual([d.start, d.end], [at(23, 15), at(23, 17)]);
  const e = one('8시까지 2시간 잤어'); assert.deepEqual([e.start, e.end], [at(23, 6), at(23, 8)]);
  assert.equal(one('두 시간 자고 일어났어').start, now - 120 * 6e4);
  assert.equal(one('지금 잠들었어').type, 'sleepStart'); assert.equal(one('지아 지금 자요').type, 'sleepStart');
  assert.equal(one('방금 깼어').type, 'sleepEnd'); assert.equal(one('오전 6시에 일어났어').start, at(23, 6));
});
test('체온 · 투약 · 목욕 · 이유식 · 성장 · 메모', () => {
  for (const [t, v] of [['체온 37.5도', 37.5], ['열이 38.2도야', 38.2], ['열 삼십칠 점 오 도', 37.5], ['37도 5부', 37.5], ['체온 36.8', 36.8]]) assert.equal(one(t).val, v, t);
  assert.equal(one('해열제 3미리 먹였어').det, '해열제 3ml'); assert.equal(one('비타민D 한 방울 줬어').det, '비타민D 1방울'); assert.equal(one('약 먹였어').det, null);
  assert.equal(one('목욕 15분 했어').start, now - 15 * 6e4);
  const s = one('소고기 미음 50그램 잘 먹었어'); assert.deepEqual([s.kind, s.foods, s.ml, s.unit, s.react], ['solid', ['소고기', '미음'], 50, 'g', 'like']);
  assert.equal(one('이유식 80 먹었어').ml, 80); assert.equal(one('사과 먹었는데 안 먹었어').react, 'no');
  const g = one('키 62.5 몸무게 6800그램'); assert.deepEqual([g.type, g.h, g.w, g.day], ['growth', 62.5, 6.8, '2026-12-23']);
  assert.equal(one('어제 몸무게 6.1').day, '2026-12-22');
  assert.equal(one('메모 오늘 처음 뒤집었어').memo, '오늘 처음 뒤집었어');
  assert.equal(one('설사했어').memo, '설사'); assert.equal(one('소변 대변 둘 다').dia, 'both'); assert.equal(one('오후 2시에 기저귀 갈았어').dia, 'pee');
});
test('한 번에 여러 개 · 시간 물려받기 · 다른 아기', () => {
  let r = P('분유 120 먹고 응가했어'); assert.deepEqual(r.items.map(i => i.kind), ['formula', 'diaper']); assert.deepEqual(r.fails, []);
  r = P('세 시에 분유 120 먹고 응가했어'); assert.deepEqual(r.items.map(i => i.start), [at(23, 15), at(23, 15)]);
  r = P('기저귀 갈고 분유 150 먹였어'); assert.deepEqual(r.items.map(i => [i.kind, i.ml ?? i.dia]), [['diaper', 'pee'], ['formula', 150]]);
  r = P('분유 80이랑 유축 40 먹었어'); assert.deepEqual(r.items.map(i => [i.kind, i.ml]), [['formula', 80], ['pumped', 40]]);
  r = P('해열제 먹이고 30분 뒤에 37.8도'); assert.deepEqual(r.items.map(i => i.kind), ['med', 'temp']); assert.equal(r.items[1].val, 37.8);
  r = P('분유 먹고 잤어'); assert.equal(r.items.length, 1); assert.equal(r.fails.length, 1);
  assert.equal(P('서준이 분유 160 먹었어').babyId, 'b2'); assert.equal(P('지아야 분유 120').babyId, 'b1'); assert.equal(P('분유 120').babyId, null);
  assert.equal(one('잠깐 분유 120 먹었어').kind, 'formula'); assert.equal(one('약간 먹었어 분유 60').ml, 60);
});
test('아직 오지 않은 시간은 기록하지 않음 · 숫자 바꾸기 · 말 끝', () => {
  const late = parseVoice('3시부터 5시까지 잤어', { now: at(23, 16, 0) });   // 16:00에 "5시까지"
  assert.equal(late.items.length + late.fails.length, 1);
  if (late.items.length) assert.ok(late.items[0].end <= at(23, 16, 5));
  assert.equal(normalize('이유식 오십 그램'), '이유식 50 그램'); assert.equal(normalize('일 분유'), '일 분유'); assert.equal(normalize('세 시 반에'), '3시 반에');
  assert.ok(looksDone('분유 120 먹었어')); assert.ok(looksDone('응가했어요.')); assert.ok(!looksDone('분유 120')); assert.ok(!looksDone('응가'));
});

// 예전 아이폰(iOS 16.3 이하)은 정규식의 '뒤돌아보기' (?<= … ) (?<! … )를 읽지 못해 앱이 통째로 안 켜짐 → 앱 코드 어디에도 쓰지 않기
import fs from 'node:fs';
import path from 'node:path';
test('앱 코드에 정규식 뒤돌아보기를 쓰지 않음 (예전 아이폰에서 앱이 안 켜짐)', () => {
  const bad = [];
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p); else if (/\.(js|jsx|html)$/.test(f.name) && /\(\?<[=!]/.test(fs.readFileSync(p, 'utf8'))) bad.push(p); } };
  walk('src'); if (/\(\?<[=!]/.test(fs.readFileSync('app/index.html', 'utf8'))) bad.push('app/index.html');
  assert.deepEqual(bad, []);
});
