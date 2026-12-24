// 말로 기록: 문장을 규칙으로 읽는 부분 (src/voicelog.js). 기준 시각은 한국 시간 2026-12-23 17:39
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseVoice, parseBest, joinFollowUp, normalize, looksDone, failCode, aiWorth, maskText, tplOf, fillCanon, numbersKept, parseMany } from '../src/voicelog.js';

const MIN = 6e4, HOUR = 36e5;
const now = Date.UTC(2026, 11, 23, 8, 39);
const at = (d, h, m = 0) => Date.UTC(2026, 11, d, h - 9, m);
const babies = [{ id: 'b1', names: ['박지아', '지아'] }, { id: 'b2', names: ['박서준', '서준'] }];
const P = (t, o = {}) => parseVoice(t, { now, babies, ...o });
const one = (t, o) => { const r = P(t, o); assert.deepEqual(r.fails, [], t); assert.equal(r.items.length, 1, t); return r.items[0]; };
const none = (t, o) => { const r = P(t, o); assert.equal(r.items.length, 0, `기록되면 안 됨: ${t} → ${JSON.stringify(r.items.map(i => i.label))}`); assert.equal(r.fails.length, 1, t); return r.fails[0]; };
const ask = (t, part, o) => { const f = none(t, o); assert.ok(f.includes(part), `${t} → "${f}" 에 "${part}" 가 있어야 함`); };
// AI 안내문에 적은 표준 문장들 (voice-ai 함수의 SYSTEM 과 같이 고쳐야 함)
const CANON = ['분유 120 먹었어', '분유 160 타서 40 남겼어', '분유 80 먹고 40 더 먹었어', '유축 모유 80 먹었어', '유축 100 했어', '왼쪽 10분 오른쪽 15분 먹였어', '왼쪽 10분 먹였어', '양쪽 10분씩 먹였어',
  '이유식 소고기 죽 80 먹었어', '이유식 80그램 먹었어', '간식 바나나 반 개 먹었어', '쉬했어', '응가했어', '쉬랑 응가 둘 다 했어', '기저귀 갈았어', '2시간 잤어', '1시부터 3시까지 잤어', '지금 잠들었어', '방금 깼어', '목욕했어', '체온 37.5도',
  '해열제 4ml 먹였어', '유산균 먹였어', '몸무게 7.4킬로', '키 67센티', '메모 오늘 처음 뒤집었어', '응가했어, 특이사항 변이 묽음', '30분 전에 분유 120 먹었어', '오후 3시에 응가했어', '어제 밤 11시에 분유 160 먹었어', '2시 30분에 응가했어'];
const kinds = (t, o) => { const r = P(t, o); assert.deepEqual(r.fails, [], t); return r.items.map(i => i.kind); };

test('시간을 말하지 않거나 "지금"이면 지금 시각', () => {
  for (const t of ['지금 대변쌌어', '방금 응가했어', '응가', '지아가 방금 응가를 했어요', '똥 쌌어', '막 응가했어', '금방 응가했어', '조금 전에 응가했어', '이제 막 응가했어', '응가 샀어', '응아 했어', '대변 봤어'])
    { const i = one(t); assert.equal(i.kind, 'diaper', t); assert.equal(i.dia, 'poo', t); assert.equal(i.start, now, t); assert.equal(i.when, '지금', t); }
});

test('분유: 양·단위·한글 숫자·걸린 시간 (문장 꼴을 섞어서 전부)', () => {
  const who = ['', '지아야 ', '지아 ', '지아가 ', '우리 지아 ', '아기가 ', '음 ', '엄마가 '];
  const amt = [['120', 120], ['백이십', 120], ['백 이십', 120], ['120ml', 120], ['120 미리', 120], ['백이십 씨씨', 120], ['120cc', 120], ['120 밀리리터', 120], ['구십', 90], ['이백', 200], ['60', 60], ['한 120', 120], ['대충 100', 100]];
  const verb = ['먹었어', '먹었어요', '먹였어', '먹였습니다', '줬어', '먹임', '먹었음', '먹었다', '마셨어', '', '원샷', '완분', '다 먹었어', '먹었어 기록해 줘', '기록해 줘'];
  const part = ['', '을', ' 정도', '쯤', '도'];
  let n = 0;
  for (const w of who) for (const [a, ml] of amt) for (const v of verb) for (const p of part) {
    if (p === '도' && !/\d$|ml$|cc$/.test(a)) continue;
    const t = `${w}분유 ${a}${p} ${v}`.trim(), i = one(t); n++;
    assert.equal(i.kind, 'formula', t); assert.equal(i.ml, ml, t); assert.equal(i.start, now, t); assert.equal(i.end, null, t);
  }
  assert.ok(n > 5000, '문장 수 ' + n);
  const d = one('분유를 이십 분 동안 백 미리 먹었어'); assert.equal(d.ml, 100); assert.equal(d.start, now - 20 * MIN); assert.equal(d.end, now);
  assert.equal(one('분유 먹었어').ml, null); assert.equal(one('분유 조금 먹었어').ml, null); assert.equal(one('5시에 분유').ml, null);
  assert.equal(one('분유120먹었어').ml, 120); assert.equal(one('분유  120   먹었어').ml, 120); assert.equal(one('분유 120.4 먹었어').ml, 120);
  assert.equal(one('분유 한 병 먹었어').memo, '1병'); assert.equal(one('이번에 분유 120 먹었어').ml, 120); assert.equal(one('이 시간에 분유 100 먹었어').start, now);
  assert.equal(one('젖병으로 100 먹였어').kind, 'formula'); assert.equal(one('2단계 분유 120 먹었어').ml, 120); assert.equal(one('3개월 아기 분유 120').ml, 120);
  assert.equal(one('우리 똥강아지 분유 120 먹었어').kind, 'formula');
});

test('시각 × 종류: 시간 표현을 섞어서 전부', () => {
  const times = [['', now], ['방금 ', now], ['지금 ', now], ['10분 전에 ', now - 10 * MIN], ['십 분 전에 ', now - 10 * MIN], ['30분쯤 전에 ', now - 30 * MIN], ['한 시간 전에 ', now - 60 * MIN], ['1시간 반 전에 ', now - 90 * MIN],
    ['두 시간 삼십 분 전에 ', now - 150 * MIN], ['반 시간 전에 ', now - 30 * MIN], ['세 시에 ', at(23, 15)], ['3시에 ', at(23, 15)], ['오후 3시에 ', at(23, 15)], ['낮 3시에 ', at(23, 15)], ['15시에 ', at(23, 15)], ['15:00에 ', at(23, 15)],
    ['3시 반에 ', at(23, 15, 30)], ['세 시 삼십 분에 ', at(23, 15, 30)], ['3시 5분 전에 ', at(23, 14, 55)], ['아까 3시쯤 ', at(23, 15)], ['오늘 3시에 ', at(23, 15)], ['오전 7시에 ', at(23, 7)], ['아침 일곱 시에 ', at(23, 7)], ['새벽 2시에 ', at(23, 2)],
    ['밤 12시에 ', at(23, 0)], ['자정에 ', at(23, 0)], ['정오에 ', at(23, 12)], ['낮 12시 반에 ', at(23, 12, 30)], ['11시에 ', at(23, 11)], ['열한 시에 ', at(23, 11)], ['12시에 ', at(23, 12)], ['5시에 ', at(23, 17)], ['6시 반에 ', at(23, 6, 30)],
    ['어제 밤 11시에 ', at(22, 23)], ['어젯밤 11시에 ', at(22, 23)], ['어젯밤 1시에 ', at(23, 1)], ['어제 오후 3시에 ', at(22, 15)], ['어제 15시에 ', at(22, 15)], ['어제 새벽 2시에 ', at(22, 2)], ['그저께 오후 2시에 ', at(21, 14)],
    ['12월 20일 오후 3시에 ', at(20, 15)], ['3일 전 저녁 8시에 ', at(20, 20)], ['20일 오후 3시에 ', at(20, 15)], ['저녁 7시에 ', at(22, 19)], ['밤 9시에 ', at(22, 21)], ['18시에 ', at(22, 18)]];
  const what = [['분유 120 먹었어', 'formula'], ['응가했어', 'diaper'], ['쉬했어', 'diaper'], ['체온 37.5도', 'temp'], ['해열제 먹였어', 'med'], ['목욕했어', 'bath'], ['이유식 80 먹었어', 'solid'], ['유축 100 했어', 'pump'], ['유축한 거 80 먹였어', 'pumped']];
  for (const [tx, ms] of times) for (const [w, k] of what) { const t = tx + w, i = one(t); assert.equal(i.kind, k, t); assert.equal(i.start, ms, t); }
  for (const [tx, ms] of times) { if (!tx) continue; const t = `분유 120 먹었어 ${tx.trim()}`; assert.equal(one(t).start, ms, t); }   // 시간을 뒤에 말해도
  assert.equal(one('분유 먹은 지 30분 됐어').start, now - 30 * MIN); assert.equal(one('분유 먹은 지 2시간 지났어').start, now - 120 * MIN); assert.equal(one('기저귀 간 지 1시간 됐어').start, now - 60 * MIN);
  assert.equal(one('어제 저녁 8시에 목욕했어').when, '어제 오후 8:00'); assert.equal(one('오후에 3시에 분유 120').start, at(23, 15));
});

test('시각: 자정 무렵·이른 아침에 말할 때', () => {
  const N = (h, m = 0) => Date.UTC(2026, 11, 23, h - 9, m), s = (t, n) => { const r = parseVoice(t, { now: n }); assert.deepEqual(r.fails, [], t); return r.items[0].start; };
  assert.equal(s('11시에 분유 100', N(0, 30)), at(22, 23)); assert.equal(s('12시에 분유 100', N(0, 30)), at(23, 0)); assert.equal(s('밤 11시에 분유 100', N(0, 30)), at(22, 23));
  assert.equal(s('9시에 분유 100', N(9, 3)), at(23, 9)); assert.equal(s('9시에 분유 100', N(8, 50)), at(22, 21)); assert.equal(s('밤 9시에 응가', N(9, 0)), at(22, 21));
  assert.equal(s('오후 3시에 분유 100', N(10, 0)), at(22, 15)); assert.equal(s('새벽 2시에 분유', N(1, 0)), at(22, 2)); assert.equal(s('10분 전에 응가', N(0, 5)), at(22, 23, 55));
  const r = parseVoice('9시부터 7시까지 잤어', { now: N(9, 0) }); assert.deepEqual([r.items[0].start, r.items[0].end], [at(22, 21), at(23, 7)]);
  const late = parseVoice('3시부터 5시까지 잤어', { now: N(16, 0) }); assert.deepEqual([late.items[0].start, late.items[0].end], [at(23, 3), at(23, 5)]);   // 오후 5시는 아직 안 왔으니 새벽
  assert.equal(parseVoice('오늘 밤 12시에 분유 100', { now: N(17, 39) }).items.length, 0);   // 아직 오지 않은 시간
});

test('남긴 양·더 먹은 양은 셈해서, 헷갈리면 물어봄', () => {
  for (const [t, ml] of [['분유 120 탔는데 80 먹었어', 80], ['분유 120 타서 40 남겼어', 80], ['분유 120 줬는데 40 남겼어', 80], ['분유 120 중에 80 먹었어', 80], ['분유 120 먹이다가 40 남김', 80], ['분유 120 먹였는데 40 남겼어', 80],
    ['분유 60 줬는데 반만 먹었어', 30], ['분유 120 반만 먹었어', 60], ['분유 120 다 먹었어', 120], ['분유 120 타서 다 먹였어', 120], ['분유 80 먹고 40 더 먹었어', 120], ['분유 80 먹고 또 40 먹었어', 120], ['분유 120밖에 안 먹었어', 120],
    ['분유 겨우 60 먹었어', 60], ['안 먹으려고 해서 분유 80만 먹었어', 80], ['분유 200 중에 150 먹고 50 남겼어', 150], ['분유 100 먹었는데 20 남겼어', 100], ['분유 80ml도 먹었어', 80], ['분유 120도 먹었어', 120], ['분유 약 120 먹었어', 120]])
    assert.equal(one(t).ml, ml, t);
  assert.equal(one('분유 120 먹고 토했어').memo, '토했어');
  for (const [t, part] of [['분유 반만 먹었어', '실제로 먹은 양'], ['분유 120 다 못 먹었어', '실제로 먹은 양'], ['분유 120 타서 조금 남겼어', '실제로 먹은 양'], ['분유 120 탔어', '먹은 양을 말해'], ['분유 80 먹고 분유 40 먹었어', '하나만'],
    ['분유 100 150', '하나만'], ['분유 120씩 두 번 먹었어', '한 번에 하나씩'], ['분유 두 번 먹었어', '한 번에 하나씩'], ['분유 1200', '다시 확인'], ['분유 0', '다시 확인'], ['분유 120g', 'ml로'], ['분유 4온스 먹었어', 'ml로'],
    ['분유 40도 먹었어', '체온인지'], ['40도 물에 분유 120 타서 먹였어', '체온인지'], ['분유 3시에 100 먹었고 5시에 또 먹었어', '한 번에 하나씩'], ['오늘 총 400 먹었어', '무엇을 먹었는지'], ['분유 하루에 800 먹었어', '합계']])
    ask(t, part);
});

test('틀리기 쉬운 말은 기록하지 않고 물어봄', () => {
  for (const t of ['120 먹었어', '수유했어', '맘마 먹었어', '방금 먹었어', '모유 20분 먹였어', '직수 15분 했어', '한쪽만 10분 먹였어', '양쪽 20분 먹였어', '모유 10 먹였어', '잤어', '낮잠 잤어', '밤새 잤어', '3시까지 잤어', '어제 분유 100', '20일에 분유 120',
    '어제 3시에 분유 100', '어제 1시부터 3시까지 잤어', '아까 응가했어', '아침에 응가했어', '오전에 분유 120', '저녁에 목욕했어', '월요일에 분유 120 먹었어', '지난주에 몸무게 쟀어', '체온 137도', '체온 45도', '열이 나', '30시간 잤어', '왼쪽 200분', '목욕 300분', '몸무게 600킬로', '이유식 3000',
    '3시에 깼다가 4시에 다시 잠들었어', '2시간 자고 일어나서 또 1시간 잤어', '밤에 두 번 깼어', '응가 두 번 했어', '기저귀 3개 갈았어', '머리둘레 40'])
    none(t);
  ask('모유 20분 먹였어', '어느 쪽'); ask('양쪽 20분 먹였어', '각각인지'); ask('어제 3시에 분유 100', '오전인지 오후인지'); ask('아까 응가했어', '몇 시쯤'); ask('어제 분유 100', '몇 시인지'); ask('밤에 두 번 깼어', '메모');
  for (const t of ['분유 먹고 3시에 응가했어', '쉬했고 3시에 응가했어', '왼쪽 10분 먹이고 3시에 오른쪽 10분']) assert.ok(P(t).fails.some(f => f.includes('앞에 말한 기록')), t);   // 앞 기록의 시간을 모르면 저장하지 않음 ask('수유했어', '모유인지 분유인지'); ask('120 먹었어', '무엇을 먹었는지'); ask('잤어', '얼마나 잤는지'); ask('3시까지 잤어', '언제부터');
});

test('하지 않은 일 · 아직 안 한 일 · 질문 · 확실하지 않은 말 · 고쳐 말하기 · 지우기는 기록하지 않음', () => {
  for (const t of ['분유 안 먹었어', '분유 120 안 먹었어', '분유 120 줬는데 안 먹었어', '모유 안 먹었어', '응가 안 했어', '기저귀 안 갈았어', '안 잤어', '낮잠 안 잤어', '잠을 못 잤어', '목욕 안 했어', '약 안 먹였어', '체온 안 쟀어', '이유식 안 줬어', '아무것도 안 먹었어', '유축 안 했어'])
    ask(t, '하지 않은 일');
  for (const t of ['이따 분유 먹일 거야', '분유 먹여야 해', '분유 타야 해', '기저귀 갈아야지', '재워야겠다', '목욕시킬 예정', '내일 분유 120', '분유 먹을 시간이야', '맘마 먹자', '코 자자', '분유 줄게', '나중에 목욕할게', '좀 있다가 분유 120 먹일게'])
    ask(t, '아직 하지 않은 일');
  for (const t of ['분유 얼마나 먹었지', '몇 시에 먹었어', '언제 잤어', '뭐 먹었어', '분유 먹었니', '분유 먹었나', '오늘 응가 몇 번 했어', '마지막 수유 언제야', '분유 얼마 먹었어', '기저귀 갈았는지 알려 줘', '분유 줄까', '지금 재워도 돼'])
    none(t);
  for (const t of ['응가한 것 같아', '분유 120 먹은 것 같아', '잘 모르겠어', '아마 분유 100 먹었을걸', '분유 먹으면 토해']) ask(t, '확실한 내용만');
  for (const t of ['분유 120 먹었어 아니 이유식 80', '분유 말고 유축 80 먹였어', '응가가 아니라 쉬였어']) ask(t, '고쳐 말한');
  for (const t of ['방금 거 취소해 줘', '아까 기록 지워 줘', '분유 기록 삭제해 줘']) ask(t, '지우거나 고치는');
  for (const t of ['분유 먹는 중이야', '지금 분유 먹고 있어', '목욕하는 중', '지금 왼쪽 먹이고 있어']) ask(t, '다 끝난 뒤에');
  for (const t of ['평소에 120 먹어', '3시간마다 먹어', '원래 분유 160 먹는데']) ask(t, '평소 이야기');
  one('분유 100 먹었어?'); one('분유 100 먹었지'); one('100 먹이려고 했는데 60 먹었어', { bottle: 'formula' });
});

test('기록이 아닌 이야기(산 것·만든 것·내 이야기·다른 뜻)는 기록하지 않음', () => {
  for (const t of ['안녕', '고마워', '지아 사랑해', '오늘 날씨 좋다', '분유 샀어', '분유 2통 샀어', '기저귀 샀어', '기저귀 주문했어', '기저귀 3팩 주문했어', '분유 떨어졌어', '분유 바꿨어', '젖병 소독했어', '유축기 샀어',
    '약 받아 왔어', '이유식 만들었어', '체온계 샀어', '수유등 켰어', '기저귀 떼기 연습', '잠투정 심했어', '옷이 젖었어', '컵 깼어', '나 밥 먹었어', '나 약 먹었어', '나 일어났어', '아빠 키 180', '목욕물 38도로 맞췄어',
    '물 온도 37도', '방 온도 24도', '태어난 지 5일 됐어', '분유 광고 봤어', '쉬었어', '쉬는 시간', '배고파', '예약했어', '치약 샀어', '약속 있어', '손 씻었어', '열 없어', '키 재봤어', '메모리 부족', 'BUNYU 120', '피자 2조각 먹었어', '잠깐만', '자, 이제 가자'])
    { const r = P(t); assert.equal(r.items.length, 0, `기록되면 안 됨: ${t} → ${JSON.stringify(r.items.map(i => i.label))}`); assert.ok(r.fails.length >= 1, t); }
  assert.deepEqual(kinds('왼쪽 다리에 연고 발랐어'), ['med']); assert.deepEqual(kinds('왼쪽으로 누워서 2시간 잤어'), ['sleep']); assert.deepEqual(kinds('응가해서 엉덩이 씻겼어'), ['diaper']); assert.deepEqual(kinds('응가하고 씻겼어'), ['diaper']);
  assert.deepEqual(kinds('유축기 소독하고 유축 120 했어'), ['pump']); assert.deepEqual(kinds('이유식 만들어서 80 먹였어'), ['solid']); assert.deepEqual(kinds('자, 분유 120 먹었어'), ['formula']); assert.deepEqual(kinds('잠깐 분유 120 먹었어'), ['formula']);
  assert.deepEqual(kinds('내가 분유 120 먹였어'), ['formula']); assert.deepEqual(kinds('제가 기저귀 갈았어요'), ['diaper']); assert.deepEqual(kinds('할머니가 기저귀 갈았어'), ['diaper']); assert.deepEqual(kinds('자고 일어나서 분유 120 먹었어'), ['formula']);
  assert.equal(P('오늘 날씨 좋다').noteOffer, '오늘 날씨 좋다'); assert.equal(P('분유 120 먹었어').noteOffer, null);
});

test('모유: 좌우 분 · 마지막 쪽', () => {
  const lr = (t, L, R, last) => { const i = one(t); assert.deepEqual([i.kind, i.L, i.R, i.last], ['breast', L, R, last], t); return i; };
  const a = lr('왼쪽 10분 오른쪽 15분 먹였어', 10, 15, 'R'); assert.equal(a.start, now - 25 * MIN); assert.equal(a.end, now);
  for (const t of ['왼쪽 10 오른쪽 15', '왼쪽 10분 먹이고 오른쪽 15분 먹였어', '왼쪽 십 분 오른쪽 십오 분', '왼 쪽 10분 오른 쪽 15분', '왼쪽에서 10분 오른쪽에서 15분 먹였어', '왼쪽 10분, 오른쪽은 15분']) lr(t, 10, 15, 'R');
  lr('오른쪽 15분 왼쪽 10분 먹였어', 10, 15, 'L');
  for (const t of ['양쪽 10분씩 먹였어', '양쪽 각각 10분', '양쪽 다 10분씩', '왼쪽 오른쪽 10분씩', '왼쪽이랑 오른쪽 10분씩 먹였어', '양쪽 합쳐서 20분 먹였어', '양쪽 총 20분']) lr(t, 10, 10, 'R');
  lr('오른쪽 십오분', 0, 15, 'R'); lr('왼쪽만 10분 먹였어', 10, 0, 'L'); lr('오른쪽으로 20분 수유했어', 0, 20, 'R'); lr('왼 젖 10분 물렸어', 10, 0, 'L'); lr('모유 왼쪽 10분', 10, 0, 'L'); lr('수유 왼쪽 10분 했어', 10, 0, 'L');
  const d = lr('10분 전에 왼쪽 5분', 5, 0, 'L'); assert.equal(d.start, now - 10 * MIN); assert.equal(d.end, now - 5 * MIN);
  const e = lr('3시에 왼쪽 10분 오른쪽 10분', 10, 10, 'R'); assert.deepEqual([e.start, e.end], [at(23, 15), at(23, 15, 20)]);
  for (const t of ['모유수유 했어', '모유 수유 했어요', '젖 먹였어', '쭈쭈 먹였어', '직수했어']) lr(t, 0, 0, null);
  lr('왼쪽 먹였어', 0, 0, 'L'); lr('왼쪽 먹이고 오른쪽 먹였어', 0, 0, 'R');
  assert.deepEqual([one('모유 80 먹였어').kind, one('모유 80 먹였어').ml], ['pumped', 80]); assert.equal(one('모유 80ml 먹였어').kind, 'pumped');
});

test('유축: 짠 것과 먹인 것 구분', () => {
  for (const t of ['유축 120 했어', '유축 백이십', '유출 120 했어', '유축 120ml 했어요', '유축 120 짰어']) assert.deepEqual([one(t).kind, one(t).ml], ['pump', 120], t);
  assert.equal(one('유축했어').ml, null); assert.equal(one('유축 150 15분 동안 했어').start, now - 15 * MIN);
  for (const t of ['유축한 거 80 먹였어', '유축 모유 80', '유축해 둔 모유 80 먹였어', '유축 80 먹였어', '유축한 모유 80 줬어']) assert.deepEqual([one(t).kind, one(t).ml], ['pumped', 80], t);
  ask('유축 1500', '다시 확인');
  const lr = one('유축 왼쪽 60 오른쪽 80 했어'); assert.deepEqual([lr.kind, lr.ml], ['pump', 140]); assert.equal(one('유축 양쪽 합쳐서 140 했어').ml, 140);
});

test('집에서 쓰던 기록으로 종류 정하기 (분유만 / 유축만 / 섞임)', () => {
  const fo = { bottle: 'formula', feed: 'formula' }, pu = { bottle: 'pumped', feed: 'breast' }, mix = { bottleMixed: true };
  for (const t of ['120 먹었어', '수유 100 했어', '방금 120 줬어', '아빠가 120 먹였어', '80 먹고 40 더 먹었어', '3시에 100 먹였어', '약 120 먹었어']) assert.equal(one(t, fo).kind, 'formula', t);
  for (const t of ['120 먹었어', '수유 100 했어', '젖병으로 100 먹였어']) assert.equal(one(t, pu).kind, 'pumped', t);
  assert.equal(one('수유했어', fo).kind, 'formula'); assert.equal(one('수유했어', pu).kind, 'breast'); assert.equal(one('맘마 먹었어', fo).kind, 'formula');
  ask('120 먹었어', '분유인지 유축 모유인지', mix); ask('수유 100 했어', '분유인지 유축 모유인지', mix); ask('수유했어', '모유인지 분유인지', mix); assert.equal(one('분유 100', mix).kind, 'formula');
  assert.equal(one('수유 100 했어').kind, 'formula'); ask('방금 먹었어', '무엇을 먹었는지', fo); ask('피자 2조각 먹었어', '무엇을 먹었는지', fo); ask('오늘 총 400 먹었어', '합계', fo);
});

test('수면: 길이 · 범위 · 타이머 시작/끝', () => {
  const rng = (t, s, e) => { const i = one(t); assert.equal(i.type, 'log', t); assert.deepEqual([i.start, i.end], [s, e], t); };
  for (const [t, m] of [['2시간 잤어', 120], ['두 시간 잤어', 120], ['한 시간 반 잤어', 90], ['30분 잤어', 30], ['삼십 분 잤어', 30], ['낮잠 40분', 40], ['낮잠 2시간 잤어', 120], ['두 시간 자고 일어났어', 120], ['2시간 자고 방금 깼어', 120], ['1시간 30분 잤어요', 90],
    ['2시간 정도 잤어', 120], ['한 2시간 잤어', 120], ['약 2시간 잤어', 120], ['2시간 동안 잤어', 120], ['방금까지 2시간 잤어', 120], ['한 번도 안 깨고 8시간 잤어', 480], ['왼쪽으로 누워서 2시간 잤어', 120]]) rng(t, now - m * MIN, now);
  for (const t of ['1시부터 3시까지 잤어', '1시~3시 잤어', '1시에서 3시까지 잤어', '한 시부터 세 시까지 잤어', '오후 1시부터 3시까지 낮잠']) rng(t, at(23, 13), at(23, 15));
  rng('밤 11시부터 아침 7시까지 잤어', at(22, 23), at(23, 7)); rng('3시에 자서 5시에 깼어', at(23, 15), at(23, 17)); rng('3시에 자고 5시에 깼어', at(23, 15), at(23, 17)); rng('8시까지 2시간 잤어', at(23, 6), at(23, 8));
  rng('3시부터 지금까지 잤어', at(23, 15), now); rng('3시부터 자다가 방금 깼어', at(23, 15), now); rng('5시에 깼어 2시간 잤어', at(23, 15), at(23, 17)); rng('9시부터 7시까지 잤어', at(22, 21), at(23, 7));
  rng('어제 9시에 자서 오늘 7시에 일어났어', at(22, 21), at(23, 7)); rng('어제 밤 9시부터 아침 7시까지 잤어', at(22, 21), at(23, 7)); rng('3시부터 30분 전까지 잤어', at(23, 15), now - 30 * MIN); rng('3시에 2시간 잤어', at(23, 15), at(23, 17));
  const st = (t, ms) => { const i = one(t); assert.equal(i.type, 'sleepStart', t); assert.equal(i.start, ms, t); };
  for (const t of ['지금 잠들었어', '지아 지금 자요', '지금 자', '자는 중이야', '재웠어', '낮잠 재웠어', '방금 잠들었어', '방금 재웠어', '자고 있어', '코 자요', '꿈나라 갔어', '방금 잤어', '이제 자']) st(t, now);
  st('3시에 잤어', at(23, 15)); st('3시에 잠들었어', at(23, 15)); st('30분 전에 잠들었어', now - 30 * MIN); st('3시부터 자고 있어', at(23, 15)); st('2시간째 자는 중', now - 120 * MIN); st('1시간째 자고 있어', now - 60 * MIN); st('9시 취침', at(23, 9));
  const en = (t, ms) => { const i = one(t); assert.equal(i.type, 'sleepEnd', t); assert.equal(i.start, ms, t); };
  for (const t of ['방금 깼어', '깼어', '일어났어', '지금 일어났어요', '잠 깼어', '눈 떴어', '깨웠어']) en(t, now);
  en('오전 6시에 일어났어', at(23, 6)); en('7시 기상', at(23, 7)); en('10분 전에 깼어', now - 10 * MIN);
});

test('수면 타이머 상태에 맞춰 읽기 · "깨서 … 다시 잤어"', () => {
  const on = { sleeping: true }, off = { sleeping: false }, types = (t, o) => { const r = P(t, o); assert.deepEqual(r.fails, [], t); return r.items.map(i => i.type === 'log' ? i.kind : i.type); };
  // 타이머가 켜져 있으면: 깼다는 말은 타이머를 끝냄(따로 수면 기록을 만들지 않음), 새로 재웠다·몇 시간 잤다는 말은 되물음
  for (const t of ['방금 깼어', '2시간 자고 방금 깼어', '3시부터 자다가 방금 깼어']) { const i = one(t, on); assert.equal(i.type, 'sleepEnd', t); assert.equal(i.start, now, t); }
  assert.equal(one('3시에 자서 5시에 깼어', on).start, at(23, 17)); assert.equal(one('5시에 깼어 2시간 잤어', on).start, at(23, 17)); assert.equal(one('오전 6시에 일어났어', on).start, at(23, 6));
  for (const t of ['지금 잠들었어', '2시간 잤어', '1시부터 3시까지 잤어', '아직 자고 있어', '재웠어']) ask(t, '이미 켜져', on);
  // 꺼져 있으면: 깼다는 말만으로는 언제부터 잤는지 몰라 되물음
  ask('방금 깼어', '꺼져 있어요', off); ask('오전 6시에 일어났어', '꺼져 있어요', off); assert.equal(one('지금 잠들었어', off).type, 'sleepStart'); assert.equal(one('2시간 자고 방금 깼어', off).type, 'log');
  // 지나가는 말 "…일어나서 / …깨서": 켜져 있으면 수면 끝 + 뒤 기록, 꺼져 있으면(모르면) 뒤 기록만 — 시간은 뒤 기록이 물려받음
  assert.deepEqual(types('3시에 일어나서 분유 120 먹었어', on), ['sleepEnd', 'formula']); assert.deepEqual(P('3시에 일어나서 분유 120 먹었어', on).items.map(i => i.start), [at(23, 15), at(23, 15)]);
  assert.deepEqual(types('3시에 일어나서 분유 120 먹었어', off), ['formula']); assert.equal(one('3시에 일어나서 분유 120 먹었어').start, at(23, 15));
  assert.deepEqual(P('오늘 아침 7시에 일어나서 7시 반에 분유 160 먹었어', on).items.map(i => [i.type, i.start]), [['sleepEnd', at(23, 7)], ['log', at(23, 7, 30)]]);
  assert.equal(one('오늘 아침 7시에 일어나서 7시 반에 분유 160 먹었어').start, at(23, 7, 30));
  assert.deepEqual(types('자고 일어나서 분유 120 먹었어', on), ['sleepEnd', 'formula']); assert.deepEqual(types('자고 일어나서 분유 120 먹었어', off), ['formula']); assert.deepEqual(types('깨자마자 분유 100 먹였어'), ['formula']);
  assert.equal(P('3시에 자고 일어나서 분유 먹었어').fails.length, 1);   // 3시가 잠든 시각인지 깬 시각인지 모름
  // 밤중 수유: 깨서 먹이고 다시 재움 → (수면 끝) + 수유 + 수면 시작(수유가 끝난 시각부터)
  let r = P('새벽 4시에 깨서 왼쪽 10분 오른쪽 5분 먹고 다시 잤어', on); assert.deepEqual(r.fails, []);
  assert.deepEqual(r.items.map(i => [i.type === 'log' ? i.kind : i.type, i.start]), [['sleepEnd', at(23, 4)], ['breast', at(23, 4)], ['sleepStart', at(23, 4, 15)]]);
  r = P('새벽 4시에 깨서 왼쪽 10분 오른쪽 5분 먹고 다시 잤어'); assert.deepEqual(r.items.map(i => [i.type === 'log' ? i.kind : i.type, i.start]), [['breast', at(23, 4)], ['sleepStart', at(23, 4, 15)]]);
  assert.deepEqual(types('2시간 자고 일어나서 분유 먹고 다시 잤어', off), ['sleep', 'formula', 'sleepStart']); assert.deepEqual(types('깨서 분유 120 먹고 다시 잤어', on), ['sleepEnd', 'formula', 'sleepStart']);
  r = P('3시에 분유 120을 20분 동안 먹고 응가했어'); assert.deepEqual(r.items.map(i => [i.kind, i.start, i.end]), [['formula', at(23, 15), at(23, 15, 20)], ['diaper', at(23, 15, 20), null]]);
  r = P('3시에 분유 120 20분 동안 먹였고 응가도 했어'); assert.deepEqual(r.items.map(i => i.start), [at(23, 15), at(23, 15, 20)]);   // 뒤 기록은 앞 기록이 끝난 시각
  ask('2시간 잤고 3시간 잤어', '한 번에 하나씩'); ask('방금 깼어 그리고 2시간 잤어', '한 번에 하나씩');
});

test('기저귀: 소변·대변·둘 다 · 하지 않은 쪽은 빼기 · 상태 메모', () => {
  const dia = (t, d, memo) => { const i = one(t); assert.deepEqual([i.kind, i.dia], ['diaper', d], t); if (memo !== undefined) assert.equal(i.memo, memo, t); };
  for (const t of ['쉬했어', '쉬 했어', '쉬야 했어', '오줌 쌌어', '소변 봤어', '쉬', '소변', '쉬했어요', '쉬 쌌어', '기저귀 갈았어', '귀저귀 갈았어', '기저귀 바꿨어', '기저귀 교체', '쉬만 했어']) dia(t, 'pee');
  for (const t of ['응가했어', '응가', '똥 쌌어', '대변 봤어', '응아 했어요', '변 봤어', '끙가 했어', '응가 쌌어', '대변']) dia(t, 'poo');
  for (const t of ['쉬하고 응가했어', '소변 대변 둘 다', '소변이랑 대변 봤어', '쉬랑 응가 둘 다 했어', '응가랑 쉬 했어', '3시에 쉬하고 응가했어', '기저귀 둘 다', '오줌 똥 다 쌌어']) dia(t, 'both');
  for (const t of ['소변만 했어 응가는 안 했어', '응가 안 하고 쉬만 했어', '쉬는 했는데 응가는 아직', '응가는 없고 쉬만']) dia(t, 'pee');
  dia('쉬는 안 하고 응가만 했어', 'poo');
  dia('설사했어', 'poo', '설사'); dia('묽은 변 봤어', 'poo', '묽은 변'); dia('응가 많이 했어', 'poo', '많이'); dia('토끼똥 쌌어', 'poo', '토끼똥'); dia('녹변 봤어', 'poo', '녹변'); dia('응가에 피가 섞여 나왔어', 'poo', '혈변'); dia('30분 전에 응가했는데 설사였어', 'poo', '설사');
  assert.equal(one('오후 2시에 기저귀 갈았어').start, at(23, 14));
});

test('체온 · 투약 · 목욕', () => {
  for (const [t, v] of [['체온 37.5도', 37.5], ['체온 37.5', 37.5], ['열이 38.2도야', 38.2], ['열 삼십칠 점 오 도', 37.5], ['삼십칠 점 오 도', 37.5], ['37도 5부', 37.5], ['체온 36.8', 36.8], ['체온 375', 37.5], ['38.5도', 38.5], ['열 38', 38], ['미열 37.4', 37.4],
    ['열이 약 38도', 38], ['채온 36.9', 36.9], ['38도야', 38], ['지금 38도 나왔어', 38], ['체온 38도까지 올랐어', 38], ['체온이 37.8℃', 37.8], ['체온 재니까 37.2도', 37.2], ['예방접종 맞고 열 38도', 38]]) assert.equal(one(t).val, v, t);
  for (const [t, det] of [['해열제 3미리 먹였어', '해열제 3ml'], ['해열재 5ml 먹였어', '해열제 5ml'], ['비타민D 한 방울 줬어', '비타민D 1방울'], ['비타민 디 한 방울', '비타민D 1방울'], ['약 먹였어', null], ['약 5ml 먹였어', '5ml'], ['유산균 한 포 먹였어', '유산균 1포'],
    ['감기약 먹였어', '감기약'], ['연고 발랐어', '연고'], ['안약 넣었어', '안약'], ['철분제 먹였어', '철분제'], ['타이레놀 80mg 먹였어', '타이레놀 80mg'], ['챔프 4ml 먹였어', '챔프 4ml'], ['설사약 먹였어', '설사약']]) { const i = one(t); assert.equal(i.kind, 'med', t); assert.equal(i.det, det, t); }
  assert.equal(one('항생제 2시에 먹였어').start, at(23, 14));
  for (const t of ['목욕했어', '목욕 시켰어', '씻겼어', '샤워했어', '목욕시켰어요', '통목욕 했어']) assert.equal(one(t).kind, 'bath', t);
  assert.equal(one('목욕 15분 했어').start, now - 15 * MIN); assert.equal(one('30분 동안 목욕했어').end, now);
  assert.deepEqual(kinds('해열제 먹이고 30분 뒤에 37.8도'), ['med', 'temp']); assert.deepEqual(kinds('열이 38.5도라서 해열제 5ml 먹였어'), ['temp', 'med']); assert.deepEqual(kinds('해열제 먹이고 체온 37.5'), ['med', 'temp']);
});

test('이유식 · 성장 · 메모', () => {
  const s = one('소고기 미음 50그램 잘 먹었어'); assert.deepEqual([s.kind, s.foods, s.ml, s.unit, s.react], ['solid', ['소고기', '미음'], 50, 'g', 'like']);
  assert.equal(one('이유식 80 먹었어').ml, 80); assert.equal(one('이유식 80 먹었어').unit, 'ml'); assert.equal(one('이유식 80 먹었어', { solidUnit: 'g' }).unit, 'g'); assert.equal(one('이유식 80그램 먹었어').unit, 'g');
  assert.equal(one('사과 먹었는데 안 먹었어').react, 'no'); assert.equal(one('이유식 안 먹었어').react, 'no'); assert.equal(one('이유식 거부했어').react, 'no'); assert.equal(one('이유식 다 먹었어 완밥').react, 'like');
  assert.equal(one('바나나 반 개 먹었어').memo, '반 개'); assert.equal(one('이유식 세 숟가락 먹었어').memo, '3숟가락'); assert.equal(one('소고기 죽 100 중에 반 먹었어').ml, 50); assert.equal(one('이유식 100 줬는데 30 남겼어').ml, 70);
  assert.deepEqual(one('당근 퓨레 40그램').foods.sort(), ['당근', '퓨레']); assert.deepEqual(one('배 먹었어').foods, ['배']); assert.deepEqual(one('우유 200 마셨어').foods, ['우유']); assert.deepEqual(one('까까 먹었어').foods, ['과자']);
  assert.equal(one('저녁 이유식 80 먹었어').start, now); none('아침 이유식 80 먹었어');   // 저녁때 '저녁 이유식'은 지금, '아침 이유식'은 시간을 물어봄
  const g = (t, h, w, day = '2026-12-23') => { const i = one(t); assert.deepEqual([i.type, i.h, i.w, i.day], ['growth', h, w, day], t); };
  g('키 62.5 몸무게 6800그램', 62.5, 6.8); g('몸무게 6.2킬로', null, 6.2); g('몸무게 6.2', null, 6.2); g('체중 6200그램', null, 6.2); g('몸무게 6키로 800', null, 6.8); g('6.8kg', null, 6.8); g('62cm', 62, null); g('키 62센티 몸무게 6.3키로', 62, 6.3);
  g('몸무게 육 점 팔 킬로', null, 6.8); g('어제 몸무게 6.1', null, 6.1, '2026-12-22'); g('12월 20일 몸무게 6.0', null, 6, '2026-12-20'); g('병원 갔다 왔는데 체중이 6.2킬로 나왔고 키는 62센티래', 62, 6.2); g('키 62 머리둘레 40', 62, null);
  for (const [t, memo] of [['메모 오늘 처음 뒤집었어', '오늘 처음 뒤집었어'], ['메모: 오늘 처음 뒤집었어', '오늘 처음 뒤집었어'], ['일기 오늘은 많이 웃었다', '오늘은 많이 웃었다'], ['오늘 처음 뒤집었다고 메모해 줘', '오늘 처음 뒤집었다'],
    ['오늘 처음 뒤집었어 메모해 줘', '오늘 처음 뒤집었어'], ['엄마라고 처음 말했어라고 메모해 줘', '엄마라고 처음 말했어'], ['메모 분유 바꿨더니 잘 먹어', '분유 바꿨더니 잘 먹어'], ['메모 지아가 오늘 처음 뒤집었어', '지아가 오늘 처음 뒤집었어'], ['메모 서준이랑 지아랑 같이 놀았어', '서준이랑 지아랑 같이 놀았어'], ['지아가 처음 엄마라고 했다고 메모해 줘', '지아가 처음 엄마라고 했다']]) { const i = one(t); assert.equal(i.kind, 'note', t); assert.equal(i.memo, memo, t); }
});

test('특이사항: 기록과 같이 말하면 그 기록의 특이사항 칸으로, 혼자 말하면 메모·일기로', () => {
  const memo = (t, kind, note, full, o) => { const i = one(t, o); assert.equal(i.type === 'log' ? i.kind : i.type, kind, t); assert.equal(i.note, note, t); assert.equal(i.memo, full ?? note, t); return i; };
  for (const t of ['분유 120 먹었어, 특이사항 조금 토했어', '분유 120 먹었어 특이사항 조금 토했어', '분유 120 먹었어 특이사항은 조금 토했어', '분유 120 먹었어 특이 사항 조금 토했어', '분유 120 먹었어 특이사항: 조금 토했어',
    '분유 120 먹었어 조금 토했어 특이사항에 적어 줘', '분유 120 먹었어 특이사항 조금 토했어 적어 줘', '분유 120 먹었어 메모는 조금 토했어', '분유 120 먹었어 비고 조금 토했어']) { const i = memo(t, 'formula', '조금 토했어'); assert.equal(i.ml, 120, t); assert.equal(i.start, now, t); }
  for (const t of ['분유 120 먹었어 특이사항에 조금 토했다고 적어 줘', '분유 120 먹었어 조금 토했다고 특이사항에 적어 줘', '분유 120 먹었어 조금 토했다고 특이사항으로 남겨줘']) assert.equal(memo(t, 'formula', '조금 토했다').ml, 120, t);
  memo('응가했어 색이 초록색이라고 특이사항에 적어줘', 'diaper', '색이 초록색'); assert.equal(memo('30분 전에 응가했어 특이사항 묽고 양이 많았음', 'diaper', '묽고 양이 많았음').start, now - 30 * MIN);
  memo('설사했어 특이사항 기저귀 발진 있음', 'diaper', '기저귀 발진 있음', '설사, 기저귀 발진 있음');   // 자동으로 붙는 상태 메모와 함께
  memo('체온 38.2도 특이사항 해열제 먹이기 전', 'temp', '해열제 먹이기 전'); memo('해열제 4ml 먹였어 특이사항 먹고 30분 뒤에 열 내림', 'med', '먹고 30분 뒤에 열 내림'); memo('2시간 잤어 특이사항 자다가 두 번 깼음', 'sleep', '자다가 두 번 깼음');
  memo('몸무게 7.4킬로 특이사항 병원에서 잼', 'growth', '병원에서 잼'); memo('이유식 소고기 죽 80 먹었어 특이사항 처음 먹어봄 알레르기 없음', 'solid', '처음 먹어봄 알레르기 없음'); memo('목욕했어 특이사항 물을 무서워함', 'bath', '물을 무서워함');
  memo('왼쪽 10분 오른쪽 10분 먹였어 특이사항 오른쪽은 잘 안 빨았어', 'breast', '오른쪽은 잘 안 빨았어'); memo('방금 깼어 특이사항 울면서 깸', 'sleepEnd', '울면서 깸', undefined, { sleeping: true });
  let r = P('분유 120 먹고 응가했어 특이사항 변이 묽었어'); assert.deepEqual(r.items.map(i => [i.kind, i.note ?? null]), [['formula', null], ['diaper', '변이 묽었어']]);   // 마지막 기록에 붙음
  r = P('지금 잠들었어 특이사항 많이 울다 잠듦'); assert.deepEqual(r.items.map(i => [i.type === 'log' ? i.kind : i.type, i.memo ?? null]), [['sleepStart', null], ['note', '많이 울다 잠듦']]);   // 칸이 없는 기록이면 메모·일기로 따로
  for (const [t, m] of [['특이사항 오늘 많이 보챘어', '오늘 많이 보챘어'], ['특이사항 적어줘 오늘 많이 보챘어', '오늘 많이 보챘어'], ['특이사항: 오후에 콧물 조금', '오후에 콧물 조금'], ['오늘 많이 보챘다고 특이사항에 적어줘', '오늘 많이 보챘다'],
    ['특이사항 지아가 서준이랑 잘 놀았어', '지아가 서준이랑 잘 놀았어'], ['특이사항 분유 얼마나 먹는지 물어보기', '분유 얼마나 먹는지 물어보기']]) { const i = one(t); assert.equal(i.kind, 'note', t); assert.equal(i.memo, m, t); }
  assert.equal(P('서준이 특이사항 오늘 처음 뒤집었어').babyId, 'b2'); assert.equal(P('서준이 분유 100 먹었어 특이사항 지아 것도 먹으려고 함').babyId, 'b2');
  assert.equal(one('분유 120 먹었어 특이사항 없어').memo, null); assert.equal(one('분유 120 먹었어 특이사항 없음').note, undefined); none('특이사항 없음');
  ask('특이사항 적어줘', '남길 내용'); ask('특이사항', '남길 내용'); ask('분유 120 특이사항에 적어줘', '"특이사항" 뒤에'); none('아까 응가했어 특이사항 묽었어');
  assert.equal(one('메모 특이사항 없음').memo, '특이사항 없음'); assert.equal(one('분유 준비고 뭐고 120 먹였어').note, undefined);
  // 되물음에 이어서 답하면 특이사항 앞에 끼워 넣음
  assert.equal(joinFollowUp('아까 응가했어 특이사항 묽었어', '30분 전에'), '아까 응가했어 30분 전에 특이사항 묽었어'); assert.equal(joinFollowUp('모유 20분 먹였어', '왼쪽'), '모유 20분 먹였어 왼쪽'); assert.equal(joinFollowUp('', '응가'), '응가');
  const j = one(joinFollowUp('아까 응가했어, 특이사항 묽었어', '30분 전에')); assert.deepEqual([j.kind, j.start, j.note], ['diaper', now - 30 * MIN, '묽었어']);
});

test('한 번에 여러 개 · 시간 물려받기 · 다른 아기', () => {
  let r = P('분유 120 먹고 응가했어'); assert.deepEqual(r.items.map(i => i.kind), ['formula', 'diaper']); assert.deepEqual(r.fails, []);
  r = P('세 시에 분유 120 먹고 응가했어'); assert.deepEqual(r.items.map(i => i.start), [at(23, 15), at(23, 15)]);
  r = P('기저귀 갈고 분유 150 먹였어'); assert.deepEqual(r.items.map(i => [i.kind, i.ml ?? i.dia]), [['diaper', 'pee'], ['formula', 150]]);
  r = P('분유 80이랑 유축 40 먹었어'); assert.deepEqual(r.items.map(i => [i.kind, i.ml]), [['formula', 80], ['pumped', 40]]);
  r = P('분유 먹고 잤어'); assert.equal(r.items.length, 1); assert.equal(r.fails.length, 1);
  r = P('분유 먹고 2시간 잤어'); assert.deepEqual(r.items.map(i => i.kind), ['formula', 'sleep']);
  r = P('2시간 자고 3시에 분유 120 먹었어'); assert.deepEqual(r.items.map(i => [i.start, i.end]), [[at(23, 13), at(23, 15)], [at(23, 15), null]]);   // 3시에 깬 것
  r = P('3시에 분유 먹고 2시간 잤어'); assert.deepEqual(r.items.map(i => [i.start, i.end]), [[at(23, 15), null], [at(23, 15), at(23, 17)]]);
  r = P('방금 분유 먹었고 30분 전에 응가했어'); assert.deepEqual(r.items.map(i => i.start), [now, now - 30 * MIN]);
  r = P('30분 전에 분유 먹고 방금 응가했어'); assert.deepEqual(r.items.map(i => i.start), [now - 30 * MIN, now]);
  r = P('3시에 분유 100 먹고 5시에 분유 120 먹었어'); assert.deepEqual(r.items.map(i => [i.start, i.ml]), [[at(23, 15), 100], [at(23, 17), 120]]);
  r = P('목욕하고 분유 160 먹고 잠들었어'); assert.deepEqual(r.items.map(i => i.type === 'log' ? i.kind : i.type), ['bath', 'formula', 'sleepStart']);
  assert.deepEqual(kinds('분유 120 응가'), ['formula', 'diaper']); assert.deepEqual(kinds('응가, 분유 120'), ['diaper', 'formula']); assert.deepEqual(kinds('분유 120 먹었어 응가도 했어'), ['formula', 'diaper']);
  assert.deepEqual(kinds('목욕한 뒤에 분유 120 먹였어'), ['bath', 'formula']); assert.deepEqual(kinds('왼쪽 10분 먹이고 쉬했어'), ['breast', 'diaper']); assert.deepEqual(kinds('몸무게 6.2킬로 나왔고 분유 120 먹었어'), ['growth', 'formula']);
  assert.equal(one('3시에 일어나서 분유 120 먹었어').start, at(23, 15));
  // 하지 않은 일·아직 안 한 일이 섞여 있으면 그 부분만 빼고 기록 (그것만 말하면 기록하지 않음)
  for (const [t, k] of [['분유 120 먹고 이따 목욕할 거야', 'formula'], ['분유는 안 먹었고 이유식만 80 먹었어', 'solid'], ['분유 120 먹었고 낮잠은 안 잤어', 'formula'], ['목욕은 안 했고 분유 120 먹었어', 'formula'], ['이유식 80 먹고 이따 분유 줄 거야', 'solid'],
    ['3시에 목욕할 거고 분유 120 먹었어', 'formula'], ['분유 120 먹었고 3시에 목욕할 거야', 'formula'], ['응가했고 아직 기저귀는 안 갈았어', 'diaper']]) { r = P(t); assert.deepEqual(r.fails, [], t); assert.deepEqual(r.items.map(i => [i.kind, i.start]), [[k, now]], t); if (k !== 'diaper') assert.equal(r.skipped.length, 1, t); }
  none('분유 안 먹었어'); none('분유 줄 거야'); none('이따 목욕할 거야'); assert.equal(one('응가는 안 했고 쉬만 했어').dia, 'pee'); assert.deepEqual([one('왼쪽 10분 먹였고 오른쪽은 안 먹었어').L, one('왼쪽 10분 먹였고 오른쪽은 안 먹었어').R], [10, 0]);
  for (const [t, id] of [['서준이 분유 160 먹었어', 'b2'], ['지아야 분유 120', 'b1'], ['분유 120', null], ['방금 서준이 분유 160 먹었어', 'b2'], ['분유 120 먹었어 서준이', 'b2'], ['서준이한테 분유 100 먹였어', 'b2'], ['서준이는 방금 잠들었어', 'b2'], ['박서준 응가했어', 'b2']])
    { const x = P(t); assert.equal(x.babyId, id, t); assert.equal(x.items.length, 1, t); }
  assert.equal(P('서준이 메모 오늘 처음 뒤집었어').babyId, 'b2'); assert.equal(P('서준이 메모 오늘 처음 뒤집었어').items[0].memo, '오늘 처음 뒤집었어');
  ask('지아랑 서준이 분유 120 먹었어', '한 명씩'); ask('지아 분유 120 먹고 서준이는 100 먹었어', '한 명씩'); ask('둘째 분유 120 먹었어', '이름으로');
  assert.equal(parseVoice('둘째 분유 120 먹었어', { now, babies: [babies[0]] }).items.length, 1);   // 아기가 한 명이면 그대로
});

test('음성 인식 후보 고르기 · 숫자 바꾸기 · 말 끝', () => {
  assert.equal(parseBest(['분유 백이십 먹었어', '분유 120 먹었어'], { now }).items[0].ml, 120);
  assert.equal(parseBest(['부뉴 120 먹었어', '분유 120 먹었어'], { now }).items[0].kind, 'formula');   // 첫 후보를 못 읽으면 다음 후보
  assert.equal(parseBest(['안녕하세요', '안녕'], { now }).items.length, 0); assert.equal(parseBest([], { now }).items.length, 0); assert.equal(parseBest('응가했어', { now }).items[0].kind, 'diaper');
  for (const [a, b] of [['이유식 오십 그램', '이유식 50g'], ['일 분유', '일 분유'], ['세 시 반에', '3시 반에'], ['백 이십 미리', '120ml'], ['삼십칠 점 오 도', '37.5도'], ['열한 시 십오 분', '11시 15분'], ['두 시간 삼십 분', '2시간 30분'], ['이 시간에', '이 시간에'], ['이번에', '이번에'],
    ['육 킬로 팔백 그램', '6kg 800g'], ['스무 번', '20번'], ['1,200', '1200'], ['한 30분', '30분'], ['약 2시간', '2시간'], ['1시~3시', '1시부터 3시'], ['120 씨씨', '120ml'], ['백일 사진', '백일 사진']]) assert.equal(normalize(a), b, a);
  assert.ok(looksDone('분유 120 먹었어')); assert.ok(looksDone('응가했어요.')); assert.ok(!looksDone('분유 120')); assert.ok(!looksDone('응가'));
});

test('덧붙인 말: "특이사항"이라고 하지 않아도 기록 뒤에 붙인 말은 특이사항으로', () => {
  const tail = (t, kind, note, o) => { const r = P(t, o); assert.deepEqual(r.fails, [], t); const i = r.items[r.items.length - 1]; assert.equal(i.type === 'log' ? i.kind : i.type, kind, t); assert.equal(i.note, note, t); assert.ok(String(i.memo).includes(note), t); return i; };
  assert.equal(tail('방금 똥쌋고 변이 좀 묽어', 'diaper', '변이 좀 묽어').dia, 'poo'); tail('방금 똥 쌌고 변이 좀 묽어', 'diaper', '변이 좀 묽어'); tail('응가했는데 검은색이야', 'diaper', '검은색이야'); tail('응가했어 냄새가 심해', 'diaper', '냄새가 심해');
  { const i = tail('좌20 우10 가슴좀아프네', 'breast', '가슴좀아프네'); assert.deepEqual([i.L, i.R], [20, 10]); } tail('왼쪽 20분 오른쪽 10분 먹였어 가슴이 좀 아프네', 'breast', '가슴이 좀 아프네');
  assert.equal(tail('분유 120 먹었어 조금 토했어', 'formula', '조금 토했어').ml, 120); tail('분유 120 조금 토했어', 'formula', '조금 토했어'); tail('분유 120 먹었어 트림은 안 했어', 'formula', '트림은 안 했어'); tail('분유 160ml 먹였고요 트림도 했어요', 'formula', '트림도 했어요');
  tail('쉬했어 색이 진해', 'diaper', '색이 진해'); tail('기저귀 갈았어 발진이 좀 있어', 'diaper', '발진이 좀 있어'); tail('2시간 잤어 자다가 많이 뒤척였어', 'sleep', '자다가 많이 뒤척였어'); tail('체온 38.2도 손발이 차가워', 'temp', '손발이 차가워');
  tail('해열제 4ml 먹였어 싫어해서 겨우', 'med', '싫어해서 겨우'); tail('목욕했어 물을 무서워해', 'bath', '물을 무서워해'); tail('이유식 80 먹었어 처음엔 싫어했어', 'solid', '처음엔 싫어했어'); tail('응가했어 변이 좀 묽은 것 같아', 'diaper', '변이 좀 묽은 것 같아');
  tail('30분 전에 응가했어 좀 묽어', 'diaper', '좀 묽어'); assert.equal(P('30분 전에 응가했어 좀 묽어').items[0].start, now - 30 * MIN);
  // 여러 기록이면 저마다 제 뒷말을 가짐
  let r = P('응가했는데 좀 묽었고 분유 120 먹었어'); assert.deepEqual(r.items.map(i => [i.kind, i.note ?? null]), [['diaper', '좀 묽었어'], ['formula', null]]);
  r = P('분유 100 먹고 응가했어 좀 묽어'); assert.deepEqual(r.items.map(i => [i.kind, i.note ?? null]), [['formula', null], ['diaper', '좀 묽어']]);
  r = P('분유 먹이고 트림시키고 기저귀 갈았어'); assert.deepEqual(r.items.map(i => [i.kind, i.note ?? null]), [['formula', '트림시킴'], ['diaper', null]]);
  // 뒷말처럼 보여도 떼면 안 되는 말: 기록을 흔드는 말은 지금처럼 되묻거나 기록하지 않음
  for (const t of ['분유 120 먹은 것 같아', '응가한 것 같아', '분유 120 먹었어 잘 모르겠어', '분유 120 먹었어 아니 이유식 80', '3시에 분유 120 먹었어 아니 4시', '아니 100', '분유 120 먹었어 취소', '분유 줄까', '분유 120 줬는데 안 먹었어', '분유 먹는 중이야', '지금 분유 먹고 있어', '지금 왼쪽 먹이고 있어', '원래 분유 160 먹는데',
    '기저귀 갈았는지 알려 줘', '응가했어 아니 안 했어', '분유 120 먹었어 이따 병원 갈 예정', '분유 120 먹었어 왜 이럴까 걱정이네']) none(t);
  for (const t of ['분유 120 먹었어 고마워', '분유 120 먹었어 맞아?', '분유 120 먹었어 맞지', '분유 120 먹었어 요', '분유 120 원샷', '분유 120 해치웠어', '분유 160 뚝딱', '분유 120 다 비웠어', '기저귀 갈았는데 쉬만 했어', '몸무게 7.4킬로 키 67센티였어', '분유 120 했어', '쉬도 했어']) assert.equal(one(t).note, undefined, t);
  assert.equal(one('열이 38.5도라서 걱정이야').note, '걱정이야'); assert.deepEqual(P('열이 38.5도라서 해열제 5ml 먹였어').items.map(i => [i.kind, i.note ?? null]), [['temp', null], ['med', null]]);
  assert.equal(one('2시간째 자는 중').type, 'sleepStart'); assert.equal(one('1시간째 자고 있어').type, 'sleepStart'); assert.equal(one('두 시간 자고 일어났어').note, undefined);
  assert.equal(one('응가 변이 좀 묽어').memo, '묽은 변');   // 동사 없이 이어 말하면 상태 메모로
});

test('같은 뜻 다른 말(동의어): 좌·우, 큰 거·작은 거, 줄임말, 아기말도 같은 기록으로', () => {
  const br = (t, L, R) => { const i = one(t); assert.equal(i.kind, 'breast', t); assert.deepEqual([i.L, i.R], [L, R], t); };
  br('좌20 우10', 20, 10); br('좌 20 우 10', 20, 10); br('L 10 R 15', 10, 15); br('l10 r15', 10, 15); br('왼 10 오른 15 먹였어', 10, 15); br('좌측 10분 우측 5분', 10, 5); br('모수 양쪽 10분씩', 10, 10); br('왼쪽 가슴 10분 오른쪽 가슴 15분', 10, 15); br('양쪽 가슴 10분씩 먹였어', 10, 10);
  ask('양가슴 15분 먹였어', '각각인지');
  for (const t of ['큰 거 쌌어', '방금 큰일 봤어', '큰 거 했어', '똥 지렸어', '푸푸 했어', '응아했어', '끙아 했어', '대변 봤어', '변 봤어', '응가 눴어']) assert.equal(one(t).dia, 'poo', t);
  for (const t of ['작은 거 봤어', '작은 거 쌌어', '쉬아 했어', '쉬야했어', '쉬 쌌어', '오줌 쌌어', '소변 봤어', '기저귀 젖었어', '기저귀 묵직해서 갈았어', '기저귀 갈았어']) assert.equal(one(t).dia, 'pee', t);
  for (const [t, ml] of [['분수 120', 120], ['분유 120 해치웠어', 120], ['분유 160 뚝딱', 160], ['맘마 120 먹었어', 120], ['젖병 120', 120], ['분유 120 다 비웠어', 120], ['3시께 분유 100', 100], ['3시 좀 넘어서 분유 120 먹었어', 120]]) { const i = one(t); assert.equal(i.kind, 'formula', t); assert.equal(i.ml, ml, t); }
  assert.equal(one('3시께 분유 100').start, at(23, 15)); assert.equal(one('2시 반 지나서 응가했어').start, at(23, 14, 30));
  for (const t of ['곯아떨어졌어', '방금 기절했어', '뻗었어', '방금 잠이 들었어', '지금 잠들었어', '재웠어']) assert.equal(one(t).type, 'sleepStart', t);
  assert.equal(one('쪽잠 30분 잤어').kind, 'sleep'); assert.equal(one('모유 100 짰어').kind, 'pump'); assert.equal(one('짜놓은 모유 80 먹였어').kind, 'pumped'); assert.equal(one('냉동 모유 100 데워서 먹였어').kind, 'pumped');
  assert.equal(one('무게 6.5').w, 6.5); for (const [t, v] of [['체온계 37.2', 37.2], ['이마 37.5', 37.5], ['귀로 재니까 38.1', 38.1], ['열 38도', 38]]) assert.equal(one(t).val, v, t);
  for (const t of ['콜대원 먹였어', '락토핏 줬어', '유산균 먹였어', '비타민 디 줬어']) assert.equal(one(t).kind, 'med', t);
  for (const [t, v] of [['38.2', 38.2], ['37.5야', 37.5], ['38.2 나왔어', 38.2], ['방금 38.5', 38.5]]) { const i = one(t); assert.equal(i.kind, 'temp', t); assert.equal(i.val, v, t); } none('120'); assert.equal(one('분유 38').kind, 'formula');
  assert.equal(one('대소변 다 봤어').dia, 'both'); assert.equal(one('이유식 반 먹었어').memo, '반쯤 먹음'); assert.equal(one('이유식 조금 남겼어').memo, '남김'); ask('분유 반만 먹었어', '실제로 먹은 양');
  for (const t of ['이유식 80 흡입했어', '저녁 먹었어 잘 먹네', '아침을 먹였어 80그램', '밥 먹었어', '간식 먹었어']) assert.equal(one(t).kind, 'solid', t);
  ask('아까 응가했어', '몇 시쯤'); ask('점심 먹었어', '몇 시쯤');   // 빠진 정보는 짐작하지 않고 되물음
  // 숫자를 고쳐 말하면 뒤에 말한 숫자로 (단위가 같을 때만)
  for (const [t, ml] of [['분유 120 먹었어 아니 100', 100], ['분유 120 아니 100 먹었어', 100], ['분유 백이십 아니다 백 먹었어', 100], ['분유 120 말고 100', 100], ['분유 120이 아니라 100 먹었어', 100], ['30분 전에 분유 120 먹었어 아니 100', 100]]) assert.equal(one(t).ml, ml, t);
  assert.equal(one('체온 37.5도 아니 38.5도').val, 38.5); assert.deepEqual([one('왼쪽 10분 오른쪽 15분 아니 20분').L, one('왼쪽 10분 오른쪽 15분 아니 20분').R], [10, 20]); assert.equal(one('30분 전에 분유 120 먹었어 아니 100').start, now - 30 * MIN);
  assert.equal(one('배 반 개 먹었어').kind, 'solid'); ask('배 터지게 먹였어 한 200쯤', '무엇을 먹었는지');
  // 달라고 한 것·하기 싫어한 것은 한 일이 아님 (그 말을 빼고도 한 일이 남으면 기록)
  for (const t of ['지아가 쭈쭈 달라고 울었어', '지아 약 먹기 싫어해', '분유 먹기 싫어해', '자고 싶어 하네', '목욕하기 싫어해']) ask(t, '못 알아들었어요');
  assert.equal(one('쭈쭈 달라고 해서 왼쪽 10분 먹였어').L, 10); assert.equal(one('약 먹기 싫어해서 겨우 먹였어').kind, 'med'); assert.equal(one('분유 먹기 싫어해서 80만 먹었어').ml, 80); assert.equal(one('분유 달라고 울어서 120 줬어').ml, 120); assert.equal(one('목욕하기 싫어했는데 했어').kind, 'bath');
});

test('2단계로 넘기기: AI를 부를 말과 부르지 않을 말 · 이름 지우기 · 문장 꼴 · 표준 문장 읽기', () => {
  // 빠진 정보를 되묻는 말, 일부러 기록하지 않는 말은 AI를 부르지 않음
  for (const t of ['아까 응가했어', '어제 분유 100 먹었어', '어제 3시에 분유 100', '모유 20분 먹였어', '양쪽 20분', '잤어 1시간 전에 깼어', '체온 쟀어', '몸무게 쟀어', '분유 반만 먹었어', '분유 120 탔어',
    '분유 안 먹었어', '분유 먹일 거야', '분유 줄까', '분유 얼마나 먹었어', '분유 120 먹은 것 같아', '원래 분유 160 먹는데', '분유 120 먹었어 취소', '지금 분유 먹고 있어', '안녕', '테스트', 'ㅋㅋㅋ', '오늘 많이 보챘어', '날씨 좋다', '응', '분유'])
    assert.equal(aiWorth(P(t)), false, t);
  for (const t of ['분유 120 먹었어', '응가했어', '분유는 안 먹었고 이유식만 80 먹었어']) assert.equal(aiWorth(P(t)), false, t);   // 규칙이 읽은 말
  // 규칙이 못 알아들었거나, 고쳐 말했거나, 한 문장에 여러 번이면 AI에게
  for (const t of ['분유 120 먹었어 아니 이유식 80', '2시에 분유 120 4시에 분유 100 먹었어', '분유 120씩 두 번 먹었어', '곤히 주무시네', '분유 120 먹었어 이따 병원 갈 예정', '분유 100 150'])
    assert.equal(aiWorth(P(t, { bottle: 'formula' })), true, t + ' → ' + JSON.stringify(P(t, { bottle: 'formula' }).fails));
  assert.equal(failCode(P('아까 응가했어').fails[0]), 'vague'); assert.equal(failCode(P('분유 120 먹었어 아니 4시').fails[0]), 'fix'); assert.equal(failCode(P('분유 1200').fails[0]), 'amountCheck'); assert.equal(failCode('모르는 말'), 'other');
  // 이름·전화번호·메일은 지우고 보냄
  assert.equal(maskText('지아가 분유 백이십 타서 사십 남겼어요', ['박지아', '지아']), '아기가 분유 120 타서 40 남겼어요'); assert.equal(maskText('서준이가 방금 응가했어', ['서준']), '아기가 방금 응가했어'); assert.equal(maskText('박지아 분유 120', ['박지아', '지아']), '아기 분유 120');
  assert.ok(!/010|1234|5678/.test(maskText('분유 120 먹었어 010-1234-5678 로 연락', []))); assert.ok(!/@/.test(maskText('분유 120 abc@test.com', []))); assert.ok(maskText('가'.repeat(500), []).length <= 300);
  // 문장 꼴: 숫자만 다르면 같은 꼴, 띄어쓰기·끝의 '요'는 무시
  const a = tplOf(maskText('분유 120 타서 40 남기고 트림 시켰어', [])), b = tplOf(maskText('분유 백육십 타서  이십 남기고 트림시켰어요', []));
  assert.equal(a.key, '분유{1}ml타서{2}남기고트림시켰어'.replace('ml', '')); assert.equal(a.key, b.key); assert.deepEqual(a.nums, ['120', '40']); assert.deepEqual(b.nums, ['160', '20']);
  assert.notEqual(tplOf('분유 120 타서 40 남겼어').key, tplOf('분유 120 타서 40 버렸어').key);
  assert.deepEqual(fillCanon(['분유 {1} 타서 {2} 남겼어, 특이사항 트림 시킴'], b.nums), ['분유 160 타서 20 남겼어, 특이사항 트림 시킴']);
  // AI가 숫자를 셈했거나 지어냈는지
  assert.equal(numbersKept('분유 백이십 타서 사십 남겼어', ['분유 120 타서 40 남겼어']), true); assert.equal(numbersKept('분유 160 중에 3분의 1 남겼어', ['분유 107 먹었어']), false); assert.equal(numbersKept('2시에 분유 먹고 30분 뒤에 응가', ['2시에 분유 먹었어', '2시 30분에 응가했어']), true);
  // 표준 문장은 규칙이 다시 읽음 → 검사가 그대로 적용됨
  let r = parseMany(['2시에 분유 120 먹었어', '4시에 분유 100 먹었어'], { now }); assert.deepEqual(r.fails, []); assert.deepEqual(r.items.map(i => [i.kind, i.ml, i.start]), [['formula', 120, at(23, 14)], ['formula', 100, at(23, 16)]]);
  r = parseMany(['분유 160 타서 40 남겼어, 특이사항 트림 시킴'], { now }); assert.deepEqual([r.items[0].ml, r.items[0].note], [120, '트림 시킴']);
  r = parseMany(['방금 깼어', '분유 120 먹었어', '지금 잠들었어'], { now, sleeping: true }); assert.deepEqual(r.items.map(i => i.type === 'log' ? i.kind : i.type), ['sleepEnd', 'formula', 'sleepStart']);
  assert.equal(parseMany(['분유 5000 먹었어'], { now }).fails.length, 1); assert.equal(parseMany(['아까 응가했어'], { now }).fails.length, 1); assert.equal(parseMany([], { now }).fails.length, 1); assert.equal(parseMany(['체온 50도'], { now }).items.length, 0);
  // AI에게 알려 준 표준 문장 꼴은 모두 규칙이 읽을 수 있어야 함 (supabase/functions/voice-ai 의 안내문과 같은 문장)
  for (const t of CANON) { const x = parseMany([t], { now, sleeping: /깼어/.test(t) }); assert.deepEqual(x.fails, [], t); assert.equal(x.items.length, 1, t); }
});

test('아무 말이나 넣어도 멈추지 않고, 나온 기록은 항상 말이 됨 (무작위 4만 문장)', () => {
  let seed = 20261223; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, pick = a => a[Math.floor(rnd() * a.length)];
  const W = ['분유', '모유', '유축', '이유식', '응가', '쉬', '기저귀', '잤어', '깼어', '낮잠', '목욕', '체온', '열', '해열제', '약', '몸무게', '키', '왼쪽', '오른쪽', '양쪽', '먹었어', '먹였어', '했어', '안', '못', '다', '반만', '남겼어', '더', '또', '탔는데', '줬는데',
    '방금', '지금', '아까', '어제', '오늘', '그저께', '어젯밤', '오전', '오후', '밤', '새벽', '저녁', '전에', '뒤에', '부터', '까지', '동안', '째', '쯤', '정도', '그리고', '먹고', '하고', ',', '지아', '서준이', '메모', '기록해 줘', '특이사항', '특이사항에', '적어 줘', '라고', '비고', '?', '~', '.', '세 시', '열두 시 반', '3시', '15:30', '24시', '0시',
    '묽어', '토했어', '좀', '아프네', '색이', '트림은', '좌', '우', '큰 거', '짰어', '뚝딱', '째', '있어', '알려 줘', '30분', '2시간', '한 시간 반', '10분 전', '120', '80ml', '백이십', '37.5도', '38', '6.2킬로', '62센티', '6800그램', '0', '1200', '40도', '3번', '두 번', '씩', '120g', '5일', '12월 20일', '반 개', '세 숟가락', '분', '시', '도', '점', '이', '오', '십'];
  const ns = [now, Date.UTC(2026, 11, 23, -9, 5), Date.UTC(2026, 11, 23, 14, 58), Date.UTC(2027, 0, 1, -9, 1), Date.UTC(2026, 2, 1, 0, 0)];
  let recs = 0;
  for (let k = 0; k < 40000; k++) {
    const n = 1 + Math.floor(rnd() * 8), t = Array.from({ length: n }, () => pick(W)).join(rnd() < 0.15 ? '' : ' '), nw = pick(ns);
    const r = parseVoice(t, { now: nw, babies, bottle: rnd() < 0.3 ? 'formula' : null, feed: rnd() < 0.2 ? 'breast' : null, bottleMixed: rnd() < 0.1 });
    assert.ok(Array.isArray(r.items) && Array.isArray(r.fails), t);
    assert.ok(r.items.length + r.fails.length >= 1, '아무 답도 없음: ' + t);
    for (const i of r.items) { recs++;
      assert.ok(Number.isFinite(i.start), `시작 없음: ${t}`); assert.ok(i.start <= nw + 5 * MIN, `아직 안 온 시간: ${t}`); assert.ok(i.start > nw - 400 * 24 * HOUR, `너무 옛날: ${t}`);
      assert.ok(typeof i.label === 'string' && i.label && typeof i.when === 'string' && i.when, `이름표 없음: ${t}`);
      if (i.note != null) { assert.ok(typeof i.note === 'string' && i.note.trim() && String(i.memo || '').includes(i.note), `특이사항 이상(${i.note}): ${t}`); assert.ok(i.type !== 'sleepStart', t); }
      if (i.type === 'log') { assert.ok(['breast', 'formula', 'pumped', 'pump', 'solid', 'diaper', 'sleep', 'bath', 'temp', 'med', 'note'].includes(i.kind), t);
        if (i.end != null) { assert.ok(i.end >= i.start && i.end <= nw + 5 * MIN, `끝 시각 이상: ${t}`); assert.ok(i.end - i.start <= 24 * HOUR, `너무 김: ${t}`); }
        if (['formula', 'pumped'].includes(i.kind) && i.ml != null) assert.ok(Number.isInteger(i.ml) && i.ml >= 1 && i.ml <= 500, `양 이상(${i.ml}): ${t}`);
        if (i.kind === 'pump' && i.ml != null) assert.ok(i.ml >= 1 && i.ml <= 1000, t);
        if (i.kind === 'solid') { assert.ok(Array.isArray(i.foods) && ['g', 'ml'].includes(i.unit), t); if (i.ml != null) assert.ok(i.ml >= 1 && i.ml <= 1000, t); }
        if (i.kind === 'temp') assert.ok(i.val >= 34 && i.val <= 43, `체온 이상(${i.val}): ${t}`);
        if (i.kind === 'diaper') assert.ok(['pee', 'poo', 'both'].includes(i.dia), t);
        if (i.kind === 'breast') { assert.ok(i.L >= 0 && i.R >= 0 && i.L <= 120 && i.R <= 120, t); assert.ok([null, 'L', 'R'].includes(i.last), t); }
        if (i.kind === 'sleep') assert.ok(i.end != null && i.end - i.start <= 16 * HOUR, `수면 길이: ${t}`);
      } else if (i.type === 'growth') { assert.ok(i.w != null || i.h != null, t); if (i.w != null) assert.ok(i.w >= 0.3 && i.w <= 150, t); if (i.h != null) assert.ok(i.h >= 20 && i.h <= 250, t); assert.match(i.day, /^\d{4}-\d\d-\d\d$/); }
      else assert.ok(['sleepStart', 'sleepEnd'].includes(i.type), t);
    }
  }
  assert.ok(recs > 3000, '기록이 너무 적게 나옴: ' + recs);
});

// 예전 아이폰(iOS 16.3 이하)은 정규식의 '뒤돌아보기'를 읽지 못해 앱이 통째로 안 켜짐 → 앱 코드 어디에도 쓰지 않기
test('앱 코드에 정규식 뒤돌아보기를 쓰지 않음 (예전 아이폰에서 앱이 안 켜짐)', () => {
  const bad = [], rx = new RegExp('\\(\\?<[=!]');
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p); else if (/\.(js|jsx|html)$/.test(f.name) && rx.test(fs.readFileSync(p, 'utf8'))) bad.push(p); } };
  walk('src'); if (rx.test(fs.readFileSync('app/index.html', 'utf8'))) bad.push('app/index.html');
  assert.deepEqual(bad, []);
});

test('아픈 증상·보챔: 묻지 않고 메모·일기로. 안 한 일·질문·남의 이야기·다른 뜻은 아님', () => {
  const note = (t, memo, start = now) => { const r = P(t); assert.deepEqual(r.fails, [], t); assert.equal(r.items.length, 1, t); const i = r.items[0]; assert.deepEqual([i.kind, i.memo, i.start], ['note', memo, start], t); assert.equal(r.noteOffer, null); };
  for (const t of ['토했어', '콧물 나', '기침해', '배 아파', '기저귀 발진 생겼어', '오른쪽 볼이 빨개', '많이 울어', '두 번 토했어', '넘어져서 머리 부딪혔어', '기운이 없어', '기침 멈췄어', '토 했어', '침대에서 떨어졌어', '코 막혔어']) note(t, t);
  note('방금 게워냈네', '게워냈네'); note('30분 전에 토했어', '토했어', now - 30 * MIN); assert.equal(P('서준이 토했어').babyId, 'b2');
  for (const t of ['안 토했어', '토했나?', '토할 것 같아', '토하면 어떡해', '엄마가 토했어', '나 배 아파', '콧물 없어', '아까 토했어', '어제 토했어', '토요일이야', '아파트 샀어', '아프리카', '울산 가', '빨간 옷 입었어', '분유 떨어졌어', '쭈쭈 달라고 울었어', '열이 좀 있어'])
    { const r = P(t); assert.equal(r.items.length, 0, t); assert.ok(r.fails.length, t); }
  assert.equal(P('열이 좀 있어').noteOffer, '열이 좀 있어');
  const i = one('분유 120 먹고 토했어'); assert.deepEqual([i.kind, i.ml, i.note], ['formula', 120, '토했어']);   // 기록과 같이 말하면 그 기록의 특이사항으로
});

test('놓치기 쉬운 말: 37 5 · 밖에 안 잤어 · 병원/접종/처음 한 일 · 오전오후 추측 표시', () => {
  assert.equal(one('체온 37 5').val, 37.5); assert.equal(one('체온 37도 5').val, 37.5); assert.equal(one('체온 37.5도').val, 37.5); assert.equal(one('체온 38도').val, 38); assert.equal(one('30분 전에 체온 37도').val, 37);
  let i = one('30분밖에 안 잤어'); assert.deepEqual([i.kind, i.end - i.start], ['sleep', 30 * MIN]); assert.equal(P('한숨도 안 잤어').items.length, 0); assert.equal(P('안 잤어').items.length, 0);
  for (const t of ['예방접종 맞았어', '병원 다녀왔어', '뒤집기 성공했어', '처음으로 앉았어', '산책했어', '손톱 깎았어']) { const r = P(t); assert.deepEqual([r.items.length, r.items[0] && r.items[0].kind, r.fails.length], [1, 'note', 0], t); }
  for (const t of ['병원 예약했어', '안 뒤집었어', '엄마가 병원 다녀왔어', '산책할까?']) assert.equal(P(t).items.length, 0, t);
  const at = (hm, t) => parseVoice(t, { now: Date.UTC(2026, 11, 24, +hm.slice(0, 2) - 9, +hm.slice(3)), babies });
  assert.equal(at('14:20', '3시에 분유 120').guess, true); assert.equal(at('14:20', '1시부터 3시까지 잤어').guess, true);
  for (const t of ['새벽 3시에 분유 120', '오전 3시에 분유 120', '1시에 분유 120', '분유 120 먹었어', '10시간 잤어', '어제 저녁 8시에 목욕했어', '30분 전에 응가했어']) assert.ok(!at('14:20', t).guess, t);
});

test('유축 모유 잘못 받아쓴 말', () => {
  for (const t of ['이충무유 50mm', '유충무유 50ml', '유충무로 50mm', '유충무에 50mm', '유축모유 50ml', '유축 무유 50mm', '윤축 모유 오십 미리', '이축모유 50', '유출모유 50미리', '유충 모유 50 먹였어', '유충무유 오십 mm', '유충무로 50mm 유충무에 50mm'])
    assert.deepEqual([one(t).kind, one(t).ml], ['pumped', 50], t);
  for (const t of ['유충 120 했어', '유춘 120했어', '유추 백이십 했어', '유측 120mm 했어']) assert.deepEqual([one(t).kind, one(t).ml], ['pump', 120], t);
  assert.deepEqual([one('분유 120mm').kind, one('분유 120mm').ml], ['formula', 120]);
  assert.deepEqual([one('이유식 50 먹었어').kind, one('이유식 50 먹었어').ml], ['solid', 50]); assert.equal(one('모유 왼쪽 10분').kind, 'breast');
});
