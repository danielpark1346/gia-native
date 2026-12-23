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
