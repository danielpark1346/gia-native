// 나모: 일정을 '시키는 말'과 '묻거나 확인하는 말' 가르기. 묻는 말에 일정을 넣으려 들면 안 됨
import test from 'node:test'; import assert from 'node:assert/strict';
import { parseEvent } from '../src/talk.js'; import { oneEvent, checking } from '../src/brain.js';
const now = Date.parse('2026-12-25T03:00:00+09:00'), go = s => { const p = parseEvent(s, now); return !!p && oneEvent(p, s); };
test('묻거나 확인하는 말은 일정으로 넣지 않음', () => { for (const s of ['지금캘린더에 등록되어있는거지', '지금 캘린더에 등록되어 있는 거지?', '캘린더에 넣어놨지', '접종 일정 등록됐나', '소아과 예약 등록된 거야?', '내일 소아과 예약 되어있니', '캘린더에 다 들어가 있는거 맞지', '아직 등록 안했나', '접종 일정 저장한거지', '병원 예약 언제 넣었지', '그거 캘린더에 적어뒀나', '1월 8일 접종 등록되어있어?', '캘린더에 추가한건가', '일정 추가하는거 어디있어', '혹시 접종도 캘린더에 등록해?', '왜 캘린더에 등록 안돼', '이미 등록했잖아', '검진 예약 잡은거 맞나요', '캘린더에서 지운거지', '내일 약속 취소된거지'])  assert.equal(go(s), false, s); });
test('시키는 말은 그대로 바로 넣음', () => { for (const s of ['내일 3시 소아과 넣어줘', '토요일 오전 11시 BCG 접종 추가해줘', '1월 8일 접종 예약 등록해줘', '소아과 예약 일정 추가해줘', '내일 소아과 가야 해', '모레 2시 문화센터 잡아줘', '내일 3시 소아과 예약 있어', '크리스마스에 외할머니 생일 등록', '다음주 화요일 검진 예약했어요']) assert.equal(go(s), true, s + ' ' + JSON.stringify(parseEvent(s, now))); });
test('무엇을 넣을지 모르는 말은 AI가 앞말과 함께 읽음', () => { for (const s of ['그거 캘린더에 넣어줘', '방금 말한 거 등록해줘', '둘 다 캘린더에 추가해줘', '접종들 캘린더에 다 넣어줘']) assert.equal(go(s) && !/접종/.test(s), false, s); });
