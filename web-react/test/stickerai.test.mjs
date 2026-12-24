import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPhrases, phraseKey, SUGGEST, MAX_LEN, stickerErr } from '../src/stickerai.js';
test('이모티콘 표현: 여러 개 넣기 · 중복 · 길이 · 28개까지', () => {
  let r = addPhrases([], '사랑해, 밥 먹었니?\n사랑해!!'); assert.deepEqual(r.list, ['사랑해', '밥 먹었니?']); assert.match(r.err, /이미 있어요/);
  assert.match(addPhrases([], '가'.repeat(MAX_LEN + 1)).err, /글자까지/); assert.match(addPhrases([], '!!!').err, /글자가 들어간/); assert.equal(addPhrases([], 'ㅋㅋㅋ').list.length, 1);
  r = addPhrases([], Array.from({ length: 30 }, (_, i) => '말' + i).join(',')); assert.equal(r.list.length, 28); assert.match(r.err, /28개까지/);
  for (const l of Object.values(SUGGEST)) { assert.equal(new Set(l.map(phraseKey)).size, l.length); assert.ok(l.every(x => x.length <= MAX_LEN)); }
  assert.ok(stickerErr('zzz') && stickerErr('daily') !== stickerErr('zzz'));
});
import { splitSheet } from '../src/stickerai.js';
test('4개짜리 한 장 나누기: 칸을 조금 넘은 것은 살리고, 붙은 것·빈 칸은 못 나눔', () => {
  const n = 200, mk = rs => { const a = new Uint8Array(n * n); for (const [x0, y0, x1, y1] of rs) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a[y * n + x] = 255; return a; };
  const four = [[10, 10, 85, 90], [115, 10, 190, 90], [10, 115, 90, 190], [115, 115, 190, 190]];
  assert.deepEqual(splitSheet(mk(four), n).cells.map(Boolean), [true, true, true, true]);
  let r = splitSheet(mk([[10, 10, 85, 90], [85, 40, 106, 46], ...four.slice(1)]), n); assert.deepEqual(r.cells[0].box, [10, 10, 105, 89]); assert.equal(r.own[42 * n + 104], 0); assert.ok(r.cells[1]);   // 팔이 옆 칸으로 조금 넘어감
  r = splitSheet(mk([...four, [85, 40, 115, 50]]), n); assert.deepEqual(r.cells.map(Boolean), [false, false, true, true]);   // 둘이 붙음
  assert.deepEqual(splitSheet(mk(four.slice(0, 3)), n).cells.map(Boolean), [true, true, true, false]);
});
test('스타일 여러 개: 후보 4개가 어떻게 나뉘는지 안내', async () => {
  const { styleTip, STYLES } = await import('../src/stickerai.js');
  assert.match(styleTip([], STYLES), /4가지 스타일을 섞어서/); assert.match(styleTip(['cute'], STYLES), /모두 귀여운/);
  assert.match(styleTip(['cute', '3d'], STYLES), /귀여운 캐릭터 2개, 3D 캐릭터 2개/); assert.match(styleTip(['cute', 'hand', '3d'], STYLES), /귀여운 캐릭터 2개, 손그림 1개, 3D 캐릭터 1개/);
});
test('묶음 순서: 내가 정한 차례 · 새 묶음은 앞 · 기본은 뒤', async () => {
  const { orderPacks } = await import('../src/stickerai.js'), P = ids => ids.map(id => ({ id })), O = (p, o) => orderPacks(P(p), o).map(x => x.id);
  assert.deepEqual(O(['a', 'b', 'base'], []), ['a', 'b', 'base']); assert.deepEqual(O(['a', 'b', 'base'], ['base', 'b', 'a']), ['base', 'b', 'a']);
  assert.deepEqual(O(['new', 'a', 'b', 'base'], ['b', 'base', 'a']), ['new', 'b', 'base', 'a']); assert.deepEqual(O(['a', 'base'], ['gone', 'a']), ['a', 'base']);
});
