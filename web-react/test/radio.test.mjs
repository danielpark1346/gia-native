import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MOODS, koGroups, areaList, bbcList, findKo, cleanStations, station } from '../src/radio.js';
const ts = fs.readFileSync(new URL('../../supabase/functions/gia-radio/stations.ts', import.meta.url), 'utf8'), ST = ts.split('\n').filter(l => /^  \[/.test(l)).map(l => JSON.parse(l.trim().replace(/,$/, ''))), L = ST.map(x => x.slice(0, 5));
test('라디오: 방송 목록이 온전함', () => {
  assert.ok(ST.length > 170); assert.equal(new Set(ST.map(x => x[0])).size, ST.length);
  for (const s of ST) { assert.equal(s.length, 6); assert.match(s[5], /^(?:https:\/\/|kbs:|mbc:|sbs:|bmbc:|ebs:https:\/\/|afn:)/, s[0]); }
});
test('라디오: 한국 탭은 큰 방송사부터, 대표 채널이 앞에', () => {
  const g = koGroups(L); assert.deepEqual(g.slice(0, 5).map(x => x.name), ['KBS', 'MBC', 'SBS', 'CBS', 'EBS']);
  assert.deepEqual(g[0].l.slice(0, 2).map(x => x.name), ['KBS 쿨FM', 'KBS 클래식FM']); assert.equal(g[1].l[0].name, 'MBC FM4U'); assert.equal(g[2].l[0].name, 'SBS 파워FM');
  assert.ok(g.flatMap(x => x.l).every(s => ['seoul', '*'].includes(s.area))); assert.equal(bbcList(L).length, 7);
  for (const a of ['busan', 'daegu', 'gwangju', 'jeonbuk', 'daejeon', 'chungbuk', 'gangwon', 'jeju', 'seoul']) assert.ok(areaList(L, a).length >= 2, a);
});
test('라디오: 추천의 방송사 채널은 목록에 있고, 나머지는 https 주소', () => { for (const m of MOODS) { assert.ok(m.l.length); for (const s of m.l) /^gia:/.test(s.url) ? assert.ok(ST.some(x => 'gia:' + x[0] === s.url), s.url) : assert.match(s.url, /^https:\/\//); } });
test('라디오: 찾기', () => { assert.equal(findKo(L, '쿨fm')[0].id, 'kbs-2fm'); assert.ok(findKo(L, 'KBS 2FM').some(s => s.id === 'kbs-2fm')); assert.ok(findKo(L, '파워').some(s => s.id === 'sbs-powerfm')); assert.equal(findKo(L, 'zzz').length, 0); assert.equal(station(L.find(x => x[0] === 'mbc-chm')).name, 'MBC 올댓뮤직'); });
test('라디오: 전 세계 목록에서 앱에서 못 트는 것과 어른용은 뺌', () => {
  const s = (name, url, o = {}) => ({ name, url_resolved: url, codec: 'MP3', lastcheckok: 1, hls: 0, tags: 'pop,hits', stationuuid: 'u', ...o });
  const r = cleanStations([s('Good FM', 'https://a.com/1'), s('good fm 128k', 'https://a.com/2'), s('Http FM', 'http://a.com/3'), s('Sexy Radio', 'https://a.com/4'), s('Late', 'https://a.com/5', { tags: 'erotic' }), s('Dead', 'https://a.com/6', { lastcheckok: 0 }), s('List', 'https://a.com/7.m3u8'), s('Hls', 'https://a.com/8', { hls: 1 }), s('KBS Cool FM', 'https://a.com/9'), s('Signed', 'https://a.com/10?token=abc'), s('Essex FM', 'https://a.com/11'), s('Adult Contemporary Hits', 'https://a.com/12')]);
  assert.deepEqual(r.map(x => x.name), ['Good FM', 'Essex FM', 'Adult Contemporary Hits']); assert.equal(r[0].desc, 'pop · hits');
});
test('라디오: 지금 프로그램은 모아서 한 번에, 1분 안에는 다시 묻지 않음', async () => {
  const { setup, askNow, nowOf } = await import('../src/radio.js'), calls = []; setup({ api: async b => { calls.push(b); return { data: { now: Object.fromEntries((b.keys || []).map(k => [k, { t: 'x ' + k, k: 'p' }])) } }; } });
  askNow([{ url: 'gia:a' }, { url: 'gia:b' }]); askNow([{ url: 'gia:c' }, { url: 'https://s/1', uuid: 'u1' }, null]); await new Promise(r => setTimeout(r, 180)); askNow([{ url: 'gia:a' }]); await new Promise(r => setTimeout(r, 180));
  assert.equal(calls.length, 1); assert.deepEqual(calls[0].keys, ['gia:a', 'gia:b', 'gia:c', 'rb:u1']); assert.equal(nowOf({ url: 'gia:b' }).t, 'x gia:b');
});
