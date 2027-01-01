// 화면 계산: today — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.

import { growPlan } from '../grow.js';
export function createToday(deps) {
  const D = deps; // 바깥 이름: D.이름 (getter라 늘 지금 값)
  function todayModel() {
    let parent = null;
    try {
      parent = D.S.me ? D.isParent() : null;
    } catch (_) {}
    const m = { key: 'today', parent, kinds: D.kindsM(), day: null, growth: null, sum: null, strip: null, tl: null, hl: D.TD.hl || null };
    if (!D.S.me) return m;
    const k = D.S.logDate,
      par = D.isParent() || D.isGod();
    if (D.TD.growth) {
      const canRec = par,
        g = (D.S.growth || []).find(x => String(x.measured_on).slice(0, 10) === k);
      m.growth = {
        canRec,
        h: g && g.height_cm != null ? `${g.height_cm}cm` : '—',
        w: g && g.weight_kg != null ? `${g.weight_kg}kg` : '—',
        tap: canRec ? (g ? '탭하면 수정' : '탭하면 기록') : '',
      };
    }
    if (!D.TD.day) return m;
    const n = D.ageDays(k),
      L = D.S.logs || [];
    m.day = { label: D.fmtDate(k), age: n != null && n >= 0 ? D.ageLabel(n) : null, isToday: k >= D.dkey(new Date()) };
    const feeds = L.filter(l => D.FEED.includes(l.kind));
    const ml = L.filter(l => ['formula', 'pumped'].includes(l.kind)).reduce((a, l) => a + (l.amount_ml || 0), 0);
    const bfMin = L.filter(l => l.kind === 'breast').reduce((a, l) => a + ((l.left_sec || 0) + (l.right_sec || 0)) / 60, 0);
    const botMin = L.filter(l => ['formula', 'pumped'].includes(l.kind) && l.ended_at).reduce(
      (a, l) => a + (new Date(l.ended_at) - new Date(l.started_at)) / 6e4,
      0,
    );
    const sleepMin = L.filter(l => l.kind === 'sleep' && l.ended_at).reduce((a, l) => a + (new Date(l.ended_at) - new Date(l.started_at)) / 6e4, 0);
    const dp = L.filter(l => l.kind === 'diaper');
    // 지금 지아는: 오늘을 볼 때만. 곧 만날 모습 하나를 날마다 바꿔 보여줌
    if (n != null && n >= 0 && m.day.isToday) {
      const g = growPlan(n).soon[0];
      m.now = { soon: g ? g.rows[n % g.rows.length] : null };
    }
    m.sum = {
      feeds: feeds.length,
      ml,
      extra:
        par && (bfMin || botMin)
          ? [bfMin ? `모유 ${Math.round(bfMin)}분` : '', botMin ? `젖병 ${Math.round(botMin)}분` : ''].filter(Boolean).join(' · ')
          : null,
      sleep: sleepMin ? D.hm(sleepMin).replace('시간', 'h').replace('분', 'm') : '-',
      diaper:
        par || dp.length
          ? {
              n: dp.length,
              pee: dp.filter(l => l.detail === 'pee' || l.detail === 'both').length,
              poo: dp.filter(l => l.detail === 'poo' || l.detail === 'both').length,
            }
          : null,
      notes: L.filter(l => l.kind === 'note').length || '-',
    };
    const day0 = D.parseKey(k).getTime();
    m.strip = L.map(l => {
      const s0 = ((new Date(l.started_at) - day0) / 864e5) * 100;
      const end = l.ended_at ? new Date(l.ended_at) : l.kind === 'sleep' && k === D.dkey(new Date()) ? new Date() : null;
      let w = end ? ((end - new Date(l.started_at)) / 864e5) * 100 : 0;
      if (l.kind === 'breast') w = (((l.left_sec || 0) + (l.right_sec || 0)) / 86400) * 100;
      return {
        title: `${D.KINDS[l.kind].name} ${D.fmtTime(l.started_at)}`,
        left: s0,
        width: Math.max(0.5, Math.min(w, 100 - s0)),
        bg: D.STRIP[l.kind],
      };
    });
    m.tl = [...L].reverse().map(l => {
      const e = D.logEnd(l),
        ds = D.describe(l);
      return {
        id: l.id,
        editable: (D.isParent() || D.isGod()) && (l.kind !== 'note' || D.isMyUid(l.created_by) || D.isGod()),
        note: l.kind === 'note',
        tm: D.fmtTime(l.started_at),
        tm2: e ? D.fmtTime(e) : null,
        color: D.STRIP[l.kind],
        name: D.KINDS[l.kind].name,
        icon: D.KINDS[l.kind].icon,
        lines: ds ? ds.split(' · ') : [],
        memo: l.memo || '',
        by: D.nameOf(l.created_by),
        badge: ((l.max_chon ?? 99) !== 99 || l.vis_side) && (D.isMyUid(l.created_by) || D.isGod()) ? D.cmtBadge(l.max_chon, l.vis_side) : null,
      };
    });
    m.empty = { parent: D.isParent(), name: D.shortName() };
    return m;
  }
  function growthChartModel(list, birth) {
    const pts = (list || [])
      .map(g => {
        const d = String(g.measured_on).slice(0, 10);
        const m = birth ? (Date.parse(d + 'T00:00:00Z') - Date.parse(String(birth).slice(0, 10) + 'T00:00:00Z')) / 864e5 / 30.4375 : null;
        return { m, h: g.height_cm, w: g.weight_kg };
      })
      .filter(p => p.m != null && p.m >= 0 && (p.h != null || p.w != null))
      .sort((a, b) => a.m - b.m);
    if (!pts.length || birth == null)
      return { empty: birth == null ? '아기 생일을 설정하면 성장곡선이 보여요.' : '키·몸무게를 기록하면 성장곡선이 그려져요.' };
    const W = 340,
      H = 268,
      PL = 32,
      PR = 32,
      PT = 14,
      PB = 30,
      pw = W - PL - PR,
      ph = H - PT - PB;
    const maxM = Math.max(3, Math.ceil(Math.max(...pts.map(p => p.m)) + 0.5));
    const hVals = pts.filter(p => p.h != null).map(p => p.h),
      wVals = pts.filter(p => p.w != null).map(p => p.w);
    const hMin = Math.max(40, Math.floor((Math.min(...(hVals.length ? hVals : [50]), D.whoAt(0, 0)) - 4) / 5) * 5);
    const hMax = Math.ceil((Math.max(...(hVals.length ? hVals : [60]), D.whoAt(maxM, 0)) + 4) / 5) * 5;
    const wMax = Math.ceil((Math.max(...(wVals.length ? wVals : [6]), D.whoAt(maxM, 1)) + 1) / 2) * 2;
    const xF = m => PL + (m / maxM) * pw,
      yH = cm => PT + ph - ((cm - hMin) / (hMax - hMin)) * ph,
      yW = kg => PT + ph - (kg / wMax) * ph;
    const path = (yf, key) =>
      pts
        .filter(p => p[key] != null)
        .map((p, i) => (i ? 'L' : 'M') + xF(p.m).toFixed(1) + ' ' + yf(p[key]).toFixed(1))
        .join(' ');
    const whoH = [],
      whoW = [];
    for (let m = 0; m <= maxM; m += maxM / 24) {
      whoH.push(xF(m).toFixed(1) + ' ' + yH(D.whoAt(m, 0)).toFixed(1));
      whoW.push(xF(m).toFixed(1) + ' ' + yW(D.whoAt(m, 1)).toFixed(1));
    }
    const step = maxM <= 6 ? 1 : maxM <= 12 ? 2 : maxM <= 24 ? 3 : maxM <= 48 ? 6 : maxM <= 120 ? 12 : 24,
      ticks = [];
    for (let m = 0; m <= maxM; m += step) ticks.push({ x: xF(m).toFixed(1), label: step >= 12 ? m / 12 + '세' : String(m) });
    const dots = (yf, key) => pts.filter(p => p[key] != null).map(p => [xF(p.m).toFixed(1), yf(p[key]).toFixed(1)]);
    return {
      W,
      H,
      PL,
      PR,
      PT,
      ph,
      ticks,
      whoH: 'M' + whoH.join(' L'),
      whoW: 'M' + whoW.join(' L'),
      pathH: path(yH, 'h'),
      pathW: path(yW, 'w'),
      dotsH: dots(yH, 'h'),
      dotsW: dots(yW, 'w'),
      hMax,
      hMin,
      wMax,
      unit: step >= 12 ? '나이' : '개월',
      gender: D.S.fam.baby_gender === 'M' ? '남아' : D.S.fam.baby_gender === 'F' ? '여아' : '남녀',
    };
  }
  return { todayModel, growthChartModel };
}
