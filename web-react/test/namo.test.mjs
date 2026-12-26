import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findIntent, findLoose, cantSee, fixTypo, isRec, whenOf, appWhat } from '../src/find.js';
import { STAGE, stageTip, ageText, pickFew } from '../src/stage.js';
test('나모: 앱 자료를 묻는 말 알아듣기', () => {
  const T = { photo: ['오늘도지아사진올라왔나?', '오늘 사진 올라왔어?', '이번 주 사진 몇 장이야', '누가 사진 올렸어', '어제 영상 있어?', '사진'], comment: ['새 댓글 있어?', '오늘 댓글 달렸나'], event: ['내일 일정 뭐야', '이번 주말 뭐 있어?', '일정 알려줘', '26일 뭐 있어'], growth: ['지아 몸무게 몇이야', '키 얼마나 돼?', '얼마나 컸어'], visit: ['할머니 들어왔어?', '오늘 누가 접속했어'], age: ['지아 태어난 지 며칠이야', '지금 몇 개월이야'], health: ['병원 기록 보여줘'], like: ['좋아요 누가 눌렀어'] };
  for (const [k, l] of Object.entries(T)) for (const s of l) assert.equal(findIntent(s), k, s);
  for (const s of ['분유 80 먹었어', '기저귀 갈았어', '밥먹었니?', '몸무게 4.2kg', '100일 사진 추천해줘', '사진 올려줘', '이 시기 몸무게 보통 얼마야', '내일 소아과 일정 추가해줘', '아기가 자꾸 울어', '어젯밤 얼마나 잤어?', '엄마가 분유 먹였어', '밤에 언제부터 통잠 자?']) assert.equal(findIntent(s), null, s);
  assert.equal(appWhat('사진'), 'photo'); assert.equal(appWhat('없는것'), null);
});
test('나모: 언제인지 (한국 시각)', () => {
  const now = Date.parse('2026-12-24T17:00:00+09:00'), iso = t => new Date(t + 9 * 3600e3).toISOString().slice(0, 10), w = (s, n) => { const r = whenOf(s, now, n); return r && [iso(r.from), iso(r.to), r.label]; };
  assert.deepEqual(w('오늘 사진'), ['2026-12-24', '2026-12-25', '오늘']); assert.deepEqual(w('이번주'), ['2026-12-21', '2026-12-28', '이번 주']); assert.deepEqual(w('지난달'), ['2026-11-01', '2026-12-01', '지난달']); assert.deepEqual(w('다음달', true), ['2027-01-01', '2027-02-01', '다음 달']);
  assert.deepEqual(w('12월 20일 사진'), ['2026-12-20', '2026-12-21', '12월 20일']); assert.deepEqual(w('1월 5일 일정', true), ['2027-01-05', '2027-01-06', '1월 5일']); assert.deepEqual(w('토요일 뭐 있어', true), ['2026-12-26', '2026-12-27', '토요일']); assert.equal(w('사진'), null);
  assert.equal(iso(whenOf('오늘', Date.parse('2026-12-24T00:30:00+09:00')).from), '2026-12-24');
});
test('나모: 시기별 정보는 태어난 날부터 여섯 살까지 비는 날이 없음', () => {
  for (let d = 0; d <= 1900; d++) { const t = stageTip(d); assert.ok(t && t.t && t.s, 'day ' + d); }
  assert.equal(stageTip(-1), null); assert.equal(stageTip(14).t, '첫 건강검진을 받을 때예요'); assert.equal(stageTip(90).t, '곧 백일이에요');
  assert.ok(new Set([16, 17, 18, 19, 20, 21].map(d => stageTip(d).t)).size >= 5); for (const [a, z, t, s] of STAGE) assert.ok(a <= z && t.length <= 20 && s.length <= 130, t);
  assert.equal(ageText(16), '생후 16일');
});
test('소식은 다 합쳐 세 개', () => {
  const R = l => l.map((h, i) => ({ h, t: h + i })); assert.deepEqual(pickFew(R(['가', '가', '가', '나', '다', '라'])).map(r => r.t), ['가0', '나3', '다4']); assert.equal(pickFew(R(['가', '가', '가', '가'])).length, 3); assert.equal(pickFew(R(['가', '나', '나'])).length, 3);
});
test('나모: 편하게 쓴 말도 알아듣기', () => {
  for (const s of ['디가오는 캘린더일정잇니', '다가오는 일정 있니', '앞으로 일정 모있어', '캘린더에 뭐 적혀있지', '일정 업나요?', '담주 스케쥴잇어', '남은 일정', '소아과 예약 언제였지', '병원 언제 가', '우리 이번달에 약속 잡힌거 잇낭']) assert.equal(findIntent(s), 'event', s);
  for (const [s, k] of [['사진 올라왓니', 'photo'], ['댓글달렷나', 'comment'], ['할머니 들어왓어?', 'visit']]) assert.equal(findIntent(s), k, s);
  for (const s of ['소아과 언제 열어', '아기 업어줘도 돼?', '일정 넣어줘']) assert.equal(findIntent(s), null, s);
  assert.equal(fixTypo('분유 80 먹엇어'), '분유 80 먹었어'); for (const s of ['잇몸이 부었어', '갓난아기', '아기 업어줬어', '엇나가', '갓 나온', '햇님', '잠을 잘 못 자']) assert.equal(fixTypo(s), s);
  assert.ok(cantSee('일정은 제가 직접 조회할 수 없어요.')); assert.ok(!cantSee('아기가 울 때는 안아 주세요.')); assert.equal(findLoose('캘린더 좀 봐봐'), 'event');
});
test('나모: 기록과 그냥 하는 말 가르기', () => {
  for (const s of ['아니 내가배고파', '나 밥 먹었어', '오늘 너무 힘들다', '심심해', '안녕', '고마워', 'ㅋㅋㅋ', '나 오늘 한숨도 못 잤어', '아내가 화났어', '너는 이름이 뭐야', '졸려']) assert.equal(isRec(s), false, s);
  for (const s of ['분유 80 먹었어', '맘마 먹었어', '방금 잠들었어', '응가했어', '내가 분유 먹였어', '내가 기저귀 갈았어', '낮잠 깼어', '80 먹음', '지아 똥 쌌어', '왼쪽 먹였어']) assert.equal(isRec(s), true, s);
});

import { nightSay, briefPick, briefMore } from '../src/brief.js';
test('아침 브리핑: 한마디 + 하나만', () => {
  const c = (feeds, sleep_max, x) => ({ baby: 'b', name: '지아', night: { feeds, sleep_max }, ...x });
  assert.equal(nightSay(c(6, 267), c(7, 187)), '밤새 6번 먹고, 제일 길게 4시간 27분 잤어요. 어제보다 1시간 20분 더 길게 잤네요!');
  assert.equal(nightSay(c(6, 187), c(7, 267)), '밤새 6번 먹고, 제일 길게 3시간 7분 잤어요.');
  assert.equal(nightSay(c(3, 900)), '밤새 3번 먹었어요.');
  assert.equal(nightSay(c(0, 0)), '밤사이 남긴 기록은 없어요.');
  assert.equal(nightSay(c(0, 0, { dday: 12 })), '만날 날까지 12일 남았어요.');
  assert.equal(nightSay(c(2, 60), null, true), '지아: 밤새 2번 먹고, 제일 길게 1시간 잤어요.');
  const vax = [{ done: true }, { done: false }], due = { left: 41 };
  assert.deepEqual(briefPick({ vax, due }), { k: 'vax', i: 1 });
  assert.equal(briefPick({ due, tips: [{}] }), null);
  assert.equal(briefPick({ due: { left: 14 }, gov: [{}] }).k, 'due');
  assert.equal(briefPick({ gov: [{}], home: [{}] }).k, 'gov');
  assert.deepEqual(briefMore({ vax, gov: null, home: [{}], tips: [{}], due }, { k: 'vax', i: 1 }), ['접종·검진 1개', '혜택 1개', '청약 1개', '신청 기한']);
});
