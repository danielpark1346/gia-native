/* 말로 기록 2: 시각·걸린 시간 알아듣기 */
import { DAY, HOUR, KST, MER, MIN } from './words.js';

const kparts = ms => {
  const d = new Date(ms + KST);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
};
export const kday0 = ms => {
  const p = kparts(ms);
  return Date.UTC(p.y, p.m, p.d) - KST;
};
export const dayKey = ms => {
  const p = kparts(ms);
  return `${p.y}-${String(p.m + 1).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
};
export const hm = min => {
  min = Math.max(0, Math.round(min));
  const h = Math.floor(min / 60),
    m = min % 60;
  return h ? (m ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`;
};
const clockLabel = ms => {
  const p = kparts(ms),
    h = p.h % 12 || 12;
  return `${p.h < 12 ? '오전' : '오후'} ${h}:${String(p.mi).padStart(2, '0')}`;
};
export function whenLabel(ms, now) {
  if (Math.abs(now - ms) < 90e3) return '지금';
  const dd = Math.round((kday0(now) - kday0(ms)) / DAY);
  return (dd === 1 ? '어제 ' : dd === 2 ? '그저께 ' : dd > 2 ? `${dd}일 전 ` : '') + clockLabel(ms);
}
export const dayLabel = (ms, now) => {
  const dd = Math.round((kday0(now) - kday0(ms)) / DAY),
    p = kparts(ms);
  return dd <= 0 ? '오늘' : dd === 1 ? '어제' : dd === 2 ? '그저께' : `${p.m + 1}월 ${p.d}일`;
};
export const num = n => String(Math.round(n * 10) / 10);

/* ---------- 시간 읽기 ---------- */
// 시계 시각 → 가능한 '시'(0~23) 목록. next: '밤 12시·밤 2시'처럼 말한 날의 다음 날 새벽 / bare: 오전·오후를 말하지 않음
function hours24(c) {
  const h = c.h,
    mer = c.mer;
  if (mer) {
    if (/오전|아침|새벽/.test(mer)) return { H: [h === 12 ? 0 : h] };
    if (/밤|한밤중/.test(mer)) return h === 12 || h <= 5 ? { H: [h % 12], next: true } : { H: [h < 12 ? h + 12 : h] };
    if (mer === '저녁') return h === 12 ? { H: [0], next: true } : { H: [h < 12 ? h + 12 : h] };
    if (/낮|점심/.test(mer)) return { H: [h >= 1 && h <= 6 ? h + 12 : h] };
    return { H: [h < 12 ? h + 12 : h] }; // 오후
  }
  if (h === 24) return { H: [0], next: true };
  if (h === 0 || h >= 13) return { H: [h] };
  return { H: [h % 12, (h % 12) + 12], bare: true };
}
function cands(c, now) {
  const { H, next, bare } = hours24(c),
    base = kday0(now),
    out = [];
  const days = c.day != null ? [c.day + (next ? 1 : 0)] : c.float ? c.float.map(d => d + (next ? 1 : 0)) : next ? [1, 0, -1] : [0, -1];
  for (const d of days) for (const h of H) out.push(base + d * DAY + h * HOUR + c.m * MIN - c.minus * MIN);
  return { list: out, bare: !!bare };
}
function resolve1(c, now) {
  const { list, bare } = cands(c, now),
    ok = list.filter(t => t <= now + 5 * MIN);
  if (c.day != null && c.day < 0 && bare) return { ask: 'ampm' };
  if (!ok.length) return { ask: 'future' };
  return { t: Math.max(...ok) };
}
// "1시부터 3시까지": 끝이 지금보다 뒤가 아니고, 길이가 가장 짧고, 그중 가장 최근인 짝
function resolve2(a, b, now) {
  if (b.day == null && a.day != null) b.float = [a.day, a.day + 1];
  const A = cands(a, now),
    B = cands(b, now),
    lim = now + 5 * MIN;
  let best = null,
    tie = false;
  for (const x of A.list)
    for (const y of B.list) {
      if (y > lim || y <= x || y - x > DAY) continue;
      if (!best || y - x < best.d) {
        best = { x, y, d: y - x };
        tie = false;
      } else if (y - x === best.d) {
        if (kparts(x).h !== kparts(best.x).h) tie = true;
        if (y > best.y) best = { x, y, d: y - x };
      }
    }
  if (!best) return { ask: 'future' };
  if (tie && a.day != null && a.day < 0 && A.bare) return { ask: 'ampm' };
  return { t: best.x, t2: best.y };
}
const NOW_PERIOD = {
  새벽: [0, 7],
  아침: [5, 12],
  오전: [0, 13],
  낮: [11, 18],
  점심: [11, 15],
  오후: [12, 24],
  저녁: [17, 23],
  밤: [19, 24],
  한밤중: [22, 24],
};

// 시간 표현을 떼어내고 { t(시각), t2(끝 시각), since(…부터), until(…까지), marked(범위를 분명히 말함), nowWord, vague, ask, dayOff, dayOnly, future, rest(나머지 글) }
export function takeTime(src, now) {
  let s = src;
  const toks = [];
  const eat = (rx, fn, pre) => {
    s = s.replace(rx, (...a) => {
      const m = a[0],
        i = a[a.length - 2],
        p = pre ? a[1] || '' : '',
        tok = fn(a, a[a.length - 1].slice(i + m.length));
      if (!tok) return m;
      tok.i = i + p.length + (m.length - p.length - m.slice(p.length).trimStart().length);
      toks.push(tok);
      const keep = tok.keep || '';
      return p + ' '.repeat(m.length - p.length - keep.length) + keep;
    });
  };
  const today0 = kday0(now),
    P0 = kparts(now);
  eat(/(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:날)?(?:에)?/g, a => {
    const mo = +a[1],
      d = +a[2];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    let base = Date.UTC(P0.y, mo - 1, d) - KST;
    if (base > today0) base = Date.UTC(P0.y - 1, mo - 1, d) - KST;
    return { type: 'day', off: Math.round((base - today0) / DAY) };
  });
  eat(/(\d+)\s*일\s*전(?:에)?/g, a => ({ type: 'day', off: -a[1] }));
  eat(
    /(^|[^\d.])(\d{1,2})\s*일(?:날)?(?:에는|에|엔)?(?=\s|,|$)(?!\s*(?:동안|째|간|만에|됐|된|지났|차|정도|쯤))/g,
    a => {
      const d = +a[2];
      if (d < 1 || d > 31) return null;
      let base = Date.UTC(P0.y, P0.m, d) - KST;
      if (base > today0) base = Date.UTC(P0.y, P0.m - 1, d) - KST;
      return { type: 'day', off: Math.round((base - today0) / DAY) };
    },
    true,
  );
  eat(/(?:지난|저번|이번)?\s*(?:주\s*)?[월화수목금토일]요일(?:에|날)?|주말(?:에)?/g, () => ({ type: 'vague' }));
  eat(/그저께|그제|엊그제|그끄저께/g, () => ({ type: 'day', off: -2 }));
  eat(/어젯밤|어제\s*밤|간밤|지난\s*밤/g, () => ({ type: 'day', off: -1, keep: '밤' }));
  eat(/어제|어저께/g, () => ({ type: 'day', off: -1 }));
  eat(/오늘/g, () => ({ type: 'day', off: 0 }));
  eat(/내일|모레|다음\s*(?:주|달)/g, () => ({ type: 'future' }));
  eat(/지난\s*주|저번\s*주|지난\s*달|저번\s*달|며칠\s*전(?:에)?|몇\s*일\s*전(?:에)?/g, () => ({ type: 'vague' }));
  const POST = '(?:\\s*(?:조금|좀)?\\s*(?:넘어서?|지나서?))?\\s*(부터|에서|까지|쯤|경|즈음|께)?(?:에는|에|엔)?';
  eat(
    new RegExp(
      `(${MER})?\\s*(?:에\\s*)?(\\d{1,2})\\s*시(?!간|작)\\s*(?:(\\d{1,2})\\s*분\\s*전(?!부|혀|체)|(\\d{1,2})\\s*분(?!유)|(반))?\\s*(?:정각)?\\s*${POST}`,
      'g',
    ),
    a => {
      const h = +a[2],
        minus = a[3] ? +a[3] : 0,
        mi = a[4] ? +a[4] : a[5] ? 30 : 0;
      if (h > 24 || mi > 59 || minus > 59) return null;
      return { type: 'clock', mer: a[1] || '', h, m: mi, minus, post: a[6] || '' };
    },
  );
  eat(new RegExp(`(${MER})?\\s*(\\d{1,2}):(\\d{2})\\s*${POST}`, 'g'), a => {
    const h = +a[2],
      mi = +a[3];
    if (h > 24 || mi > 59) return null;
    return { type: 'clock', mer: a[1] || '', h, m: mi, minus: 0, post: a[4] || '' };
  });
  eat(new RegExp(`정오\\s*${POST}`, 'g'), a => ({ type: 'clock', mer: '낮', h: 12, m: 0, minus: 0, post: a[1] || '' }));
  eat(new RegExp(`자정\\s*${POST}`, 'g'), a => ({ type: 'clock', mer: '밤', h: 12, m: 0, minus: 0, post: a[1] || '' }));
  const FZ = '(?:쯤|정도|가량|여)?',
    AGO = '(?:이나\\s*)?(?:됐|되었|됨|지났|지남|넘었|넘음|이야|째)';
  eat(new RegExp(`지\\s*(?:벌써\\s*)?(\\d+)\\s*시간\\s*(?:(\\d+)\\s*분|(반))?\\s*${FZ}\\s*${AGO}`, 'g'), a => ({
    type: 'rel',
    min: +a[1] * 60 + (a[2] ? +a[2] : a[3] ? 30 : 0),
    post: '',
  }));
  eat(new RegExp(`지\\s*(?:벌써\\s*)?(\\d+)\\s*분\\s*${FZ}\\s*${AGO}`, 'g'), a => ({ type: 'rel', min: +a[1], post: '' }));
  eat(
    new RegExp(`(\\d+)\\s*시간\\s*(?:(\\d+)\\s*분|(반))?\\s*${FZ}\\s*전(?!부|혀|체|반|화|자)\\s*(?:쯤)?\\s*(부터|까지)?(?:에는|에|엔)?`, 'g'),
    a => ({ type: 'rel', min: +a[1] * 60 + (a[2] ? +a[2] : a[3] ? 30 : 0), post: a[4] || '' }),
  );
  eat(new RegExp(`(\\d+)\\s*분\\s*${FZ}\\s*전(?!부|혀|체|반|화|자)\\s*(?:쯤)?\\s*(부터|까지)?(?:에는|에|엔)?`, 'g'), a => ({
    type: 'rel',
    min: +a[1],
    post: a[2] || '',
  }));
  s = s.replace(/\d+\s*(?:시간|분)\s*(?:반\s*)?(?:뒤|후|있다가|이따가|지나서)(?:에)?/g, m => ' '.repeat(m.length));
  eat(/(?:지금|방금|현재)\s*까지/g, () => ({ type: 'untilNow' }));
  eat(/(?:조금|좀|방금)\s*전(?!부|혀|체)(?:에)?|방금|지금\s*막|지금|금방/g, () => ({ type: 'now' }));
  eat(/(^|[^가-힣])(이제\s*막|막|이제)(?=\s)/g, () => ({ type: 'now' }), true);
  eat(/아까|한참\s*전(?:에)?|얼마\s*전(?:에)?/g, () => ({ type: 'vague' }));
  eat(
    new RegExp(`(^|[^가-힣])(${MER})(?:에는|에|엔|때|쯤)?(?=\\s|,|$)`, 'g'),
    (a, after) => ({ type: 'period', w: a[2], meal: /^\s*(?:이유식|유아식|밥|맘마|간식|식사|분유|수유|약|우유|먹|줬)/.test(after) }),
    true,
  );

  toks.sort((x, y) => x.i - y.i);
  const of = t => toks.filter(x => x.type === t),
    clocks = of('clock'),
    days = of('day'),
    rels = of('rel'),
    periods = of('period');
  const R = {
    t: null,
    t2: null,
    since: false,
    until: false,
    marked: false,
    nowWord: of('now').length > 0,
    vague: false,
    ask: null,
    dayOff: days.length ? days[0].off : null,
    dayOnly: false,
    future: of('future').length > 0,
    rest: s.replace(/\s+/g, ' ').trim(),
  };
  clocks.forEach((c, k) => {
    const prevI = k ? clocks[k - 1].i : -1,
      own = days.filter(d => d.i > prevI && d.i < c.i).pop();
    if (own) c.day = own.off;
  });
  if (clocks.length && clocks[0].day == null && days.length && days[0].i > clocks[clocks.length - 1].i) clocks[0].day = days[0].off; // "3시에 먹었어 어제"
  for (const p of periods) {
    const free = x => !x.mer && x.h >= 1 && x.h <= 12,
      tail = !/\S/.test(s.slice(p.i).replace(new RegExp(`^(?:${MER})(?:에는|에|엔|때|쯤)?`), '')),
      c = clocks.find(x => x.i > p.i && free(x)) || (tail ? [...clocks].reverse().find(x => x.i < p.i && free(x)) : null);
    if (c) {
      c.mer = p.w;
      p.used = true;
    }
  } // 맨 끝에 덧붙인 "… 오후"는 앞 시각의 것
  const lim = now + 5 * MIN;
  if (clocks.length >= 2) {
    const [a, b] = clocks,
      r = resolve2(a, b, now);
    if (r.ask) R.ask = r.ask;
    else {
      R.t = r.t;
      R.t2 = r.t2;
    }
    R.marked = /부터|에서/.test(a.post) || b.post === '까지';
    if (clocks.length > 2) R.ask = 'many';
  } else if (clocks.length === 1) {
    const c = clocks[0],
      r = resolve1(c, now),
      relEnd = rels.find(x => x.post === '까지');
    if (r.ask) R.ask = r.ask;
    else if (c.post === '까지') {
      R.t2 = r.t;
      R.until = true;
      if (rels.length && rels[0].post === '부터') {
        R.t = now - rels[0].min * MIN;
        R.until = false;
        R.marked = true;
      }
    } else {
      R.t = r.t;
      if (/부터|에서/.test(c.post)) R.since = true;
      if (relEnd) {
        R.t2 = now - relEnd.min * MIN;
        R.since = false;
        R.marked = true;
      }
    }
  } else if (rels.length) {
    const r0 = rels[0],
      tt = now - r0.min * MIN;
    if (r0.post === '까지') {
      R.t2 = tt;
      R.until = true;
    } else {
      R.t = tt;
      if (r0.post === '부터') R.since = true;
    }
    if (rels.some(x => x.min !== r0.min)) {
      const end = rels.find(x => x !== r0 && x.post === '까지');
      if (end && r0.post === '부터') {
        R.t2 = now - end.min * MIN;
        R.since = false;
        R.marked = true;
      } else R.ask = 'many';
    }
  }
  if (of('untilNow').length) {
    if (R.t != null && R.t2 == null) {
      R.t2 = now;
      R.since = false;
      R.marked = true;
    } else if (R.t == null && R.t2 == null) {
      R.t2 = now;
      R.until = true;
    }
  }
  if (R.t != null && R.t2 != null && R.t2 <= R.t) R.ask = 'future';
  if (!R.ask && ((R.t != null && R.t > lim) || (R.t2 != null && R.t2 > lim))) R.ask = 'future';
  if (!clocks.length && !rels.length && R.dayOff != null && R.dayOff !== 0) R.dayOnly = true;
  const h0 = P0.h,
    loose = periods.filter(p => !p.used),
    fits = p => {
      const w = NOW_PERIOD[p.w];
      return p.meal && w && h0 >= w[0] && h0 < w[1];
    };
  R.vague =
    (R.t == null && R.t2 == null && !R.nowWord && (of('vague').length > 0 || loose.some(p => !fits(p)))) ||
    loose.some(p => clocks.some(c => c.i < p.i)); // "3시에 자서 저녁에 깼어"의 저녁은 몇 시인지 모름
  R.has = R.t != null || R.t2 != null || R.nowWord || R.vague || R.dayOnly || !!R.ask || R.future;
  return R;
}
export function takeDur(s) {
  let dur = null,
    ongoing = false,
    many = false;
  const H = /(\d+)\s*시간\s*(?:(\d+)\s*분(?!유)|(반))?\s*(동안|정도|쯤|가량|째|간)?/,
    M = /(\d+)\s*분(?!유)\s*(동안|정도|쯤|가량|째|간)?/;
  s = s.replace(H, (m, h, mi, half, suf) => {
    dur = +h * 60 + (mi ? +mi : half ? 30 : 0);
    if (suf === '째') ongoing = true;
    return ' ';
  });
  if (dur == null)
    s = s.replace(M, (m, mi, suf) => {
      dur = +mi;
      if (suf === '째') ongoing = true;
      return ' ';
    });
  if (dur != null && (H.test(s) || M.test(s))) many = true;
  return { dur, ongoing, many, rest: s };
}
