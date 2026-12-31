// 모유 패턴 계산 (화면과 따로 둠: 시험하기 쉽게)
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
  const feeds = all.filter(x => x.kind === 'breast' && x.s >= from && x.s < to);
  // 하루 평균은 끝난 날만(오늘은 아직 덜 채워져서 평균을 깎음). 끝난 날이 없으면 오늘이라도 씀
  const byDay = {};
  feeds.forEach(f => {
    const d = Math.floor((f.s - from) / DAY);
    (byDay[d] = byDay[d] || []).push(f);
  });
  const ds = Object.keys(byDay).map(Number),
    full = ds.filter(d => from + (d + 1) * DAY <= now),
    use = full.length ? full : ds;
  // 간격: 시작 → 다음 시작. 사이에 젖병을 먹었거나 12시간 넘게 비면(기록이 빠진 것) 뺌
  const gaps = [];
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1],
      b = all[i];
    if (a.kind === 'breast' && b.kind === 'breast' && b.s >= from && b.s < to && b.s - a.s <= 12 * HOUR)
      gaps.push({ a: a.s, b: b.s, min: (b.s - a.s) / MIN });
  }
  const mins = feeds.map(feedMin).filter(x => x > 0),
    l = feeds.reduce((x, f) => x + f.l, 0),
    r = feeds.reduce((x, f) => x + f.r, 0);
  const slots = Array(8).fill(0);
  feeds.forEach(f => slots[Math.floor(((f.s - from) % DAY) / (3 * HOUR))]++);
  return {
    n: feeds.length,
    days: use.length,
    perDay: avg(use.map(d => byDay[d].length)),
    dayMin: avg(use.map(d => byDay[d].reduce((x, f) => x + feedMin(f), 0))),
    gap: avg(gaps.map(g => g.min)),
    long: gaps.reduce((m, g) => (!m || g.min > m.min ? g : m), null),
    each: avg(mins),
    lMin: l / 60,
    rMin: r / 60,
    lPct: l + r > 0 ? Math.round((l / (l + r)) * 100) : null,
    slots,
    mix: ['breast', ...BOTTLE].map(k => {
      const a = all.filter(x => x.kind === k && x.s >= from && x.s < to);
      return { k, n: a.length, ml: a.reduce((x, f) => x + (f.ml || 0), 0) };
    }),
  };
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
