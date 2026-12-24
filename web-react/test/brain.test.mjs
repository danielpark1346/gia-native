import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookAsk, covered, oneRecord, oneEvent, afterOf, SHOWS } from '../src/brain.js';
import { findIntent } from '../src/find.js';
import { parseEvent } from '../src/talk.js';
const N = ['지아', '지아 아빠', '장모님'], find = s => { const k = findIntent(s); return k && covered(k, s, N) ? k : null; };
test('나모: 뻔한 물음만 앱이 바로 답함', () => {
  for (const [s, k] of [['디가오는 캘린더일정잇니', 'event'], ['내일 일정 뭐야', 'event'], ['이번 주 일정 알려줘', 'event'], ['일정', 'event'], ['오늘도지아사진올라왔나?', 'photo'], ['오늘 찍은 사진 없어?', 'photo'], ['사진 보여줘', 'photo'], ['작년 이맘때 사진 보여줘', 'photo'], ['백일 때 찍은 사진 보여줘', 'photo'], ['50일 때 사진', 'photo'], ['새 댓글 있어?', 'comment'], ['지아 몸무게 몇이야?', 'growth'], ['외할머니 들어왔어?', 'visit'], ['지아 태어난 지 며칠이야', 'age']]) assert.equal(find(s), k, s);
});
test('나모: 다른 말이 섞이면 AI에게', () => {
  for (const s of ['배고프다 저녁메뉴추천점', '배고프다 저녁 추천좀 그리고 내일 일정 뭐야', '오늘 사진이랑 내일 일정 보여줘', '일정 때문에 아내랑 싸웠어', '사진 찍기 좋은 곳 있어?', '일정이 너무 많아서 힘들다', '댓글 달기 귀찮아', '제일 잘 나온 사진 보내줘', '키 크게 하려면 뭐 먹여', '오늘 일정 다 끝냈어 칭찬해줘']) assert.equal(find(s), null, s);
  for (const s of ['분유 80 먹었어', '방금 잠들었어', '2시에 대변 봤어', '분유 80 먹고 바로 잠들었어']) assert.ok(oneRecord(s), s);
  for (const s of ['분유 80 먹었어 근데 왜 자꾸 울지', '분유 80 먹었는데 괜찮아?', '배고프다 분유 80 먹었어 저녁 뭐 먹지']) assert.ok(!oneRecord(s), s);
  const T = Date.parse('2026-12-24T18:00:00+09:00');
  for (const s of ['내일 3시 소아과 넣어줘', '소아과 예약 월요일로 미뤄줘', '모유클리닉 일정 지워줘']) assert.ok(oneEvent(parseEvent(s, T)), s);
  for (const s of ['낼 11시 검진이랑 일요일 모유클리닉 넣어줘', '내일 분유 사야되는데 까먹을거같아 적어줘']) assert.ok(!oneEvent(parseEvent(s, T)), s);
});
test('나모: 몇 분 뒤', () => {
  const T = Date.parse('2026-12-24T18:00:00+09:00'); assert.deepEqual(afterOf('30분 뒤', T), { day: '2026-12-24', time: '18:30' }); assert.deepEqual(afterOf('두 시간 반 있다가', T), { day: '2026-12-24', time: '20:30' }); assert.deepEqual(afterOf('7시간 후에', T), { day: '2026-12-25', time: '01:00' }); assert.equal(afterOf('3시', T), null); assert.equal(afterOf('3일 뒤', T), null);
  assert.equal(Object.keys(SHOWS).length, 28);
});
test('나모: 앨범 만들어 달라는 말', () => { for (const s of ['앨범으로 만들어줘', '이번 달 PDF로 만들어줘', '12월 앨범 만들어줘', '태어나서 지금까지 사진첩으로 만들어줘', '피디에프로 뽑아줘']) assert.ok(bookAsk(s), s); for (const s of ['앨범 보여줘', '앨범 만드는 방법 알려줘', '앨범에 사진 올려줘', '책 추천해줘']) assert.ok(!bookAsk(s), s); });
test('나모: 마음을 말한 것은 기록하지 않음', async () => {
  const { plainRecord } = await import('../src/brain.js'), { parseVoice, isFeel } = await import('../src/voicelog.js'), { isRec } = await import('../src/find.js'), now = Date.parse('2026-12-24T22:54:00+09:00');
  for (const s of ['모유수유 너무 힘을어 ㅠ', '모유수유 너무 힘들어', '수유하기 너무 지친다', '분유로 바꿀까봐', '모유수유 그만하고 싶어', '기저귀 갈기 지겨워', '목욕시키는 거 무서워', '유축 너무 귀찮아', '모유가 잘 안 나와서 속상해', '밤수유 진짜 지옥이다', '모유 먹는 모습 너무 예뻐', '수유 싫다', '모유 수유 하느라 하루가 다 가']) {
    assert.ok(!(isRec(s) && plainRecord(s, N)), s); assert.ok(isFeel(s), s); assert.equal(parseVoice(s, { now }).items.length, 0, s); }
  for (const s of ['분유 80 먹었어', '지아 분유 80 먹었어', '모유수유', '모유 왼쪽 10분 오른쪽 15분 먹었어', '방금 기저귀 갈았어', '2시에 대변 봤어', '방금 잠들었어', '1시부터 3시까지 잤어', '체온 36.8도', '몸무게 4.2kg', '분유 팔십 먹었어', '분유 80 먹고 바로 잠들었어', '분유 80 먹었어 특이사항 조금 토했어', '비타민 먹였어']) {
    assert.ok(plainRecord(s, N), s); assert.ok(!isFeel(s), s); assert.ok(parseVoice(s, { now }).items.length, s); }
  for (const s of ['분유 80 먹였는데 너무 힘들어', '방금 기저귀 갈았는데 지친다']) { assert.ok(!plainRecord(s, N), s); assert.ok(!isFeel(s), s); }
});
