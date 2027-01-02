import { feedMin } from './breast.js';
// '지금 지아는'의 진짜 지금: 가족이 남긴 기록으로만 계산(화면과 따로 둠: 시험하기 쉽게)
// x: { name, rows:[{k,s,e,l,r,ml}] 최근 이틀(밀리초), sleep:자기 시작한 시각, feeding:먹기 시작한 시각, gap:수유 간격(분), day0:오늘 0시 }
const MIN = 6e4,
  HOUR = 60 * MIN,
  FEED = ['breast', 'formula', 'pumped'];
export const span = ms => {
  const m = Math.max(0, Math.round(ms / MIN)),
    h = Math.floor(m / 60);
  return h ? `${h}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`;
};
const clock = t => {
  const k = new Date(t + 9 * HOUR),
    h = k.getUTCHours(),
    m = k.getUTCMinutes();
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`;
};
// 먹고 20분 안에 이어 먹인 것(모유 뒤 분유 보충)은 한 끼 (수유 패턴과 같은 기준)
export function meals(rows) {
  let end = -Infinity,
    n = 0;
  rows
    .filter(r => FEED.includes(r.k))
    .sort((a, b) => a.s - b.s)
    .forEach(f => {
      if (f.s - end > 20 * MIN) n++;
      end = Math.max(end, f.s + feedMin(f) * MIN);
    });
  return n;
}
export function liveNow(x, now) {
  const rows = (x.rows || []).filter(r => r.s <= now),
    last = ks => rows.filter(r => ks.includes(r.k)).reduce((m, r) => (!m || r.s > m.s ? r : m), null),
    feed = last(FEED),
    dia = last(['diaper']),
    nap = rows.filter(r => r.k === 'sleep' && r.e && r.e <= now).reduce((m, r) => (!m || r.e > m.e ? r : m), null),
    asleep = x.sleep && now - x.sleep < 14 * HOUR ? x.sleep : null,
    eating = x.feeding && now - x.feeding < 2 * HOUR ? x.feeding : null,
    since = feed ? now - feed.s : null,
    gap = (x.gap || 180) * MIN;
  if (!asleep && !eating && (since == null || since > 12 * HOUR) && (!dia || now - dia.s > 12 * HOUR) && (!nap || now - nap.e > 12 * HOUR))
    return null;
  const fresh = since != null && since <= 12 * HOUR,
    soon = fresh && since >= gap - 20 * MIN;
  let mood = 'awake',
    say;
  if (eating) [mood, say] = ['eat', `지금 먹고 있어요. ${span(now - eating)}째예요.`];
  else if (asleep)
    [mood, say] = ['sleep', `쉿, 지금 자고 있어요. ${span(now - asleep)}째예요.${soon ? ' 먹은 지 꽤 돼서 곧 깨서 찾을 수 있어요.' : ''}`];
  else if (soon) [mood, say] = ['hungry', `먹은 지 ${span(since)} 됐어요. 슬슬 배고플 때예요. 손을 입으로 가져가는지 봐 주세요.`];
  else if (fresh && since < 30 * MIN) [mood, say] = ['full', `${span(since)} 전에 먹었어요. 먹고 나서 20분쯤 세워 안아 주면 덜 게워요.`];
  else if (nap && now - nap.e < 6 * HOUR && (!feed || nap.e > feed.s)) say = `${span(nap.e - nap.s)} 자고 일어난 지 ${span(now - nap.e)} 됐어요.`;
  else if (fresh) say = `먹은 지 ${span(since)} 됐어요. 다음은 ${clock(feed.s + gap)}쯤이에요.`;
  else say = '수유나 잠을 남겨 주시면 지금 모습을 더 잘 알려드릴게요.';
  const tiles = [];
  if (eating) tiles.push({ k: 'feed', i: '🍼', t: '먹는 중', v: span(now - eating) });
  else if (fresh) tiles.push({ k: 'feed', i: '🍼', t: '먹은 지', v: span(since) });
  if (asleep) tiles.push({ k: 'sleep', i: '😴', t: '자는 중', v: span(now - asleep) });
  else if (nap && now - nap.e < 12 * HOUR) tiles.push({ k: 'sleep', i: '👀', t: '깬 지', v: span(now - nap.e) });
  if (dia && now - dia.s < 12 * HOUR) tiles.push({ k: 'diaper', i: '🧷', t: '기저귀 간 지', v: span(now - dia.s) });
  const td = rows.filter(r => r.s >= x.day0),
    n = meals(td),
    di = td.filter(r => r.k === 'diaper').length,
    slept =
      rows.filter(r => r.k === 'sleep' && r.e && r.e > x.day0).reduce((a, r) => a + Math.min(r.e, now) - Math.max(r.s, x.day0), 0) +
      (asleep ? now - Math.max(asleep, x.day0) : 0);
  const today = [n && `수유 ${n}번`, di && `기저귀 ${di}번`, slept > 10 * MIN && `잠 ${span(slept)}`].filter(Boolean);
  return { mood, say, tiles, today: today.length ? `오늘 ${today.join(' · ')}` : '' };
}
// 하루(24시간) 동안 우리 아기가 먹은 기록
export function dayFeeds(x, now) {
  const r = (x.rows || []).filter(f => FEED.includes(f.k) && f.s <= now && f.s > now - 24 * HOUR),
    ml = r.filter(f => f.k !== 'breast' && f.ml > 0).map(f => f.ml);
  return r.length ? { n: meals(r), ml: ml.length ? Math.round(ml.reduce((a, b) => a + b, 0) / ml.length / 5) * 5 : null, bottles: ml.length } : null;
}
