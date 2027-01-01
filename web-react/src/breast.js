// 수유 패턴 계산 (화면과 따로 둠: 시험하기 쉽게)
// logs: [{ kind, s, e, l, r }] — s·e는 밀리초, l·r은 왼쪽·오른쪽 초. from~to: 보는 7일
const MIN = 6e4,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR;
const BOTTLE = ['formula', 'pumped'];
const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export const feedMin = f => {
  const lr = (f.l + f.r) / 60;
  if (lr > 0) return lr;
  return f.e && f.e > f.s ? (f.e - f.s) / MIN : 0;
};

export function breastStats(logs, from, to, now) {
  const all = logs.filter(x => x.kind === 'breast' || BOTTLE.includes(x.kind)).sort((a, b) => a.s - b.s);
  const feeds = all.filter(x => x.s >= from && x.s < to),
    bf = feeds.filter(x => x.kind === 'breast'),
    bot = feeds.filter(x => x.kind !== 'breast' && x.ml > 0);
  // 하루 평균은 끝난 날만(오늘은 아직 덜 채워져서 평균을 깎음). 끝난 날이 없으면 오늘이라도 씀
  const byDay = {};
  feeds.forEach(f => {
    const d = Math.floor((f.s - from) / DAY);
    byDay[d] = (byDay[d] || 0) + 1;
  });
  const ds = Object.keys(byDay).map(Number),
    full = ds.filter(d => from + (d + 1) * DAY <= now),
    use = full.length ? full : ds;
  // 간격: 끼니 시작 → 다음 끼니 시작. 먹고 20분 안에 이어 먹인 것(모유 뒤 분유 보충)은 한 끼, 12시간 넘게 비면 기록이 빠진 것
  const meals = [];
  let end = -Infinity;
  all.forEach(f => {
    if (f.s - end > 20 * MIN) meals.push(f.s);
    end = Math.max(end, f.s + feedMin(f) * MIN);
  });
  const gaps0 = [];
  for (let i = 1; i < meals.length; i++) {
    const a = meals[i - 1],
      b = meals[i];
    if (b - a <= 12 * HOUR) gaps0.push({ a, b, min: (b - a) / MIN });
  }
  const gaps = gaps0.filter(g => g.b >= from && g.b < to);
  const l = bf.reduce((x, f) => x + f.l, 0),
    r = bf.reduce((x, f) => x + f.r, 0);
  // 밤 = 밤 9시 ~ 아침 7시(앱의 다른 화면과 같음). d번째 날 아침에 끝난 밤을 그날 칸에 둠
  const nights = Array.from({ length: 7 }, (_, d) => {
    const a = from + d * DAY - 3 * HOUR,
      b = a + 10 * HOUR;
    if (b > now) return null;
    // 절반 넘게 밤에 걸친 간격 중 가장 긴 것. 하나도 없으면 그날 밤은 기록이 없는 것
    const g = gaps0.filter(x => Math.min(x.b, b) - Math.max(x.a, a) >= (x.b - x.a) / 2).reduce((m, x) => (!m || x.min > m.min ? x : m), null);
    return g ? { d, rest: g.min, a: g.a, b: g.b, n: all.filter(x => x.s >= a && x.s < b).length } : null;
  }).filter(Boolean);
  return {
    n: feeds.length,
    days: use.length,
    perDay: avg(use.map(d => byDay[d])),
    gap: avg(gaps.map(g => g.min)),
    nights,
    nightN: avg(nights.map(x => x.n)),
    nightRest: avg(nights.map(x => x.rest)),
    each: avg(bf.map(feedMin).filter(x => x > 0)),
    eachMl: avg(bot.map(f => f.ml)),
    lMin: l / 60,
    rMin: r / 60,
    lPct: l + r > 0 ? Math.round((l / (l + r)) * 100) : null,
    mix: ['breast', ...BOTTLE].map(k => {
      const a = feeds.filter(x => x.kind === k);
      return { k, n: a.length, ml: a.reduce((x, f) => x + (f.ml || 0), 0) };
    }),
  };
}

// 맨 위 한 줄: 지난주와 가장 많이 달라진 것 두 가지까지. 좋다·나쁘다는 말하지 않음
export function feedNews(st, pv, hm) {
  if (pv.days < 3 || st.days < 1) return [];
  const n1 = v => String(Math.round(v * 10) / 10),
    share = x => {
      const t = x.mix.reduce((a, y) => a + y.n, 0);
      return t ? (x.mix[0].n / t) * 100 : null;
    },
    nightOk = st.nights.length >= 3 && pv.nights.length >= 3;
  return [
    [nightOk ? st.nightRest : null, pv.nightRest, 15, 1.5, d => `밤에 ${hm(Math.abs(d))} 더 ${d > 0 ? '길게' : '짧게'} 쉬었어요`],
    [nightOk ? st.nightN : null, pv.nightN, 0.4, 1.3, d => `밤 수유가 하루 ${n1(Math.abs(d))}번 ${d > 0 ? '늘었어요' : '줄었어요'}`],
    [st.gap, pv.gap, 12, 1, d => `먹는 간격이 ${hm(Math.abs(d))} ${d > 0 ? '길어졌어요' : '짧아졌어요'}`],
    [st.perDay, pv.perDay, 0.6, 1, d => `하루 ${n1(Math.abs(d))}번 ${d > 0 ? '더' : '덜'} 먹었어요`],
    [share(st), share(pv), 8, 1, d => `모유 비율이 ${Math.round(Math.abs(d))}%p ${d > 0 ? '늘었어요' : '줄었어요'}`],
  ]
    .filter(([a, b, min]) => a != null && b != null && Math.abs(a - b) >= min)
    .map(([a, b, min, w, say]) => ({ score: (Math.abs(a - b) / min) * w, text: say(a - b) }))
    .sort((x, y) => y.score - x.score)
    .slice(0, 2)
    .map(x => x.text);
}

// 24시간 그림: 자정을 넘긴 수유는 다음 날 칸으로 이어서
export function breastBars(logs, from) {
  const out = [];
  logs
    .filter(x => x.kind === 'breast' || BOTTLE.includes(x.kind))
    .forEach(f => {
      const end = f.s + Math.max(1, feedMin(f)) * MIN;
      let s = f.s;
      while (s < end) {
        const d = Math.floor((s - from) / DAY),
          stop = from + (d + 1) * DAY,
          e = Math.min(end, stop);
        if (d >= 0 && d < 7)
          out.push({ k: f.kind, d, a: (s - from - d * DAY) / DAY, b: (e - from - d * DAY) / DAY, l: f.l + f.r > 0 ? f.l / (f.l + f.r) : null });
        s = e;
      }
    });
  return out;
}
