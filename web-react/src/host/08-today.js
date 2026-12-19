/* 오늘(아기의 하루)·수유 탭 */
function devFilter(rows) {
    return S.dev ? (rows || []).filter(r => devVis(r.max_chon, r.vis_side)) : (rows || []);
}

/* =========================================================
 *  오늘의 지아 (육아 기록)
 * ========================================================= */
async function loadDay() {
  const s = parseKey(S.logDate), e = parseKey(addDays(S.logDate, 1));
  const { data } = await byBaby(sb.from('baby_logs').select('*')
    .gte('started_at', s.toISOString()).lt('started_at', e.toISOString()).order('started_at'));
  S.logs = devFilter(data); renderDay();
}

function openTodayCal() {
  // 날짜별 보기 (기록 있는 날)
  S.tcMonth = (S.logDate || dkey(new Date())).slice(0, 7);
  return openReactSheet('todayCal', { key: 'tc' + Date.now(), month: S.tcMonth, today: dkey(new Date()), sel: S.logDate, wd: WD.split('') }, {
    load: async ym => { const [y, m] = ym.split('-').map(Number);
      const { data } = await byBaby(sb.from('baby_logs').select('started_at').gte('started_at', parseKey(`${y}-${pad(m)}-01`).toISOString()).lt('started_at', new Date(y, m, 1).toISOString()));
      const byDay = {}; (data || []).forEach(l => { const k = dkey(l.started_at); byDay[k] = (byDay[k] || 0) + 1; }); return byDay; },
    pick: k => { S.logDate = k; loadDay(); closeModal(); } });
}
async function renderTodayCal() {
  const [y, m] = S.tcMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
  const { data } = await byBaby(sb.from('baby_logs').select('started_at')
    .gte('started_at', parseKey(`${y}-${pad(m)}-01`).toISOString()).lt('started_at', new Date(y, m, 1).toISOString()));
  const byDay = {}; (data || []).forEach(l => { const k = dkey(l.started_at); byDay[k] = (byDay[k] || 0) + 1; });
  let cells = WD.split('').map(w => `<div class="wd">${w}</div>`).join('');
  for (let i = 0; i < first.getDay(); i++) cells += '<div class="d blank"></div>';
  const today = dkey(new Date());
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m)}-${pad(d)}`, n = byDay[k] || 0;
    cells += `<div class="d ${n ? 'has' : ''} ${k === today ? 'today' : ''} ${k === S.logDate ? 'sel' : ''}" data-k="${k}" ${n ? `data-n="${n}건"` : ''}>${d}</div>`;
  }
  $('#tcBox').innerHTML = `<div class="sheet-h"><h3>📋 오늘의 지아 · 날짜별</h3><button data-close>✕</button></div>
    <div class="cal-h"><button id="tcPrev">‹</button><b>${y}년 ${m}월</b><button id="tcNext">›</button></div>
    <div class="cal">${cells}</div><p class="muted" style="text-align:center">기록이 있는 날을 누르면 그 날로 이동해요</p>`;
  const go = dm => { let mm = m - 1 + dm, yy = y; if (mm < 0) { mm = 11; yy--; } if (mm > 11) { mm = 0; yy++; } S.tcMonth = `${yy}-${pad(mm + 1)}`; renderTodayCal(); };
  $$('#tcBox [data-close]').forEach(b => b.onclick = closeModal);   // 내용을 나중에 그려서 닫기 버튼을 여기서 연결
  $('#tcPrev').onclick = () => go(-1); $('#tcNext').onclick = () => go(1);
  $$('#tcBox .d[data-k]').forEach(c => c.onclick = () => { S.logDate = c.dataset.k; loadDay(); closeModal(); });
}

function logVisKey(k) {
    return k === 'note' ? 'jia_note_vis' : PARENT_ONLY_KINDS.includes(k) ? 'jia_' + k + '_vis' : 'jia_log_vis';
}  // 종류별 마지막 공개범위 기억

function logEnd(l) {   // 끝난 시각(없으면 추정)
  if (l.ended_at) return new Date(l.ended_at);
  if (l.kind === 'breast') { const sec = (l.left_sec || 0) + (l.right_sec || 0); return sec ? new Date(new Date(l.started_at).getTime() + sec * 1000) : null; }
  return null;
}

async function loadGrowth() {
  const { data } = await byBaby(sb.from('baby_growth').select('*').order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(60));
  S.growth = data || []; renderGrowth();
}
function renderGrowth() {
  TD.growth = true;return renderTodayR();
}
function whoRef(g) {   // g: 'M' | 'F' | 기타(성별 미입력 → 남녀 평균)
  const one = G => { const r = {}; WHO_H[G].forEach((h, m) => r[m] = [h, WHO_W[G][m]]); Object.assign(r, WHO_LATE[G]); return r; };
  if (g === 'M' || g === 'F') return one(g);
  const a = one('M'), b = one('F'), r = {}; Object.keys(a).forEach(k => r[k] = [(a[k][0] + b[k][0]) / 2, (a[k][1] + b[k][1]) / 2]); return r;
}

function whoAt(m, i, g = S.fam.baby_gender) { const R = whoRef(g), ks = Object.keys(R).map(Number).sort((a, b) => a - b);
  if (m <= ks[0]) return R[ks[0]][i]; if (m >= ks[ks.length - 1]) return R[ks[ks.length - 1]][i];
  for (let j = 0; j < ks.length - 1; j++) if (m >= ks[j] && m <= ks[j + 1]) { const t = (m - ks[j]) / (ks[j + 1] - ks[j]); return R[ks[j]][i] + t * (R[ks[j + 1]][i] - R[ks[j]][i]); }
  return R[ks[ks.length - 1]][i]; }

function openGrowthModal(g) {
  g = g || {};const today = S.logDate || dkey(new Date());
  return openReactSheet('growthForm', { key: 'gf' + Date.now(), edit: !!g.id, date: g.measured_on ? String(g.measured_on).slice(0, 10) : today, h: String(g.height_cm ?? ''), w: String(g.weight_kg ?? '') }, {
    save: async f => { const w = f.w ? +f.w : null, h = f.h ? +f.h : null;
      if (w == null && h == null) return toast('몸무게나 키를 입력해주세요');
      const row = { measured_on: f.date || today, weight_kg: w, height_cm: h };
      if (!g.id && S.babyId) row.baby_id = S.babyId;
      const { error } = g.id ? await sb.from('baby_growth').update(row).eq('id', g.id) : await sb.from('baby_growth').insert(row);
      if (error) return toast('저장 실패: ' + error.message);
      closeModal(); toast('키·몸무게를 기록했어요 📏'); loadGrowth(); },
    del: async () => { if (!confirm('이 기록을 삭제할까요?')) return; await sb.from('baby_growth').delete().eq('id', g.id); closeModal(); toast('삭제했어요'); loadGrowth(); } });
}
function openWeekPattern(endK) {
  pwEnd = endK || dkey(new Date());
  return openReactSheet('weekPattern', { key: 'pw' + Date.now(), end: pwEnd, strip: STRIP, today: dkey(new Date()) }, {
    shift: (e, n) => { const d = parseKey(e); d.setDate(d.getDate() + n); let nk = dkey(d); const t = dkey(new Date()); return nk > t ? t : nk; },
    load: async end => { const e = parseKey(end), st = new Date(e); st.setDate(st.getDate() - 6);
      const days = []; for (let i = 0; i < 7; i++) { const dd = new Date(st); dd.setDate(dd.getDate() + i); days.push(dkey(dd)); }
      const { data } = await byBaby(sb.from('baby_logs').select('*').gte('started_at', parseKey(days[0]).toISOString()).lt('started_at', new Date(parseKey(days[6]).getTime() + 864e5).toISOString()).order('started_at', { ascending: true }));
      const logs = devFilter(data), d0 = new Date(days[0] + 'T00:00:00+09:00'), d6 = new Date(days[6] + 'T00:00:00+09:00');
      return { range: `${d0.getMonth() + 1}/${d0.getDate()} ~ ${d6.getMonth() + 1}/${d6.getDate()}`, atToday: end >= dkey(new Date()),
        days: days.map(k => ({ k, t0: parseKey(k).getTime(), day: new Date(k + 'T00:00:00+09:00').getDate() })),
        logs: logs.map(l => { const en = logEnd(l); return { dk: dkey(l.started_at), s: new Date(l.started_at).getTime(), e: en ? en.getTime() : null, kind: l.kind, detail: l.detail }; }) }; } }, true);
}

function logModal(l) {
  const edit = !!l.id, k = l.kind, K = KINDS[k];
  const defStart = l.started_at || (S.logDate === dkey(new Date()) ? new Date() : new Date(parseKey(S.logDate).getTime() + 12 * 3600e3));
  return logModalR(l, edit, k, K, defStart);
}

function todayModel() {
  let parent = null; try { parent = S.me ? isParent() : null; } catch (_) {}
  const m = { key: 'today', parent, kinds: kindsM(), day: null, growth: null, sum: null, strip: null, tl: null, hl: TD.hl || null };
  if (!S.me) return m;
  const k = S.logDate, par = isParent() || isGod();
  if (TD.growth) { const canRec = par, g = (S.growth || []).find(x => String(x.measured_on).slice(0, 10) === k);
    m.growth = { canRec, h: g && g.height_cm != null ? `${g.height_cm}cm` : '—', w: g && g.weight_kg != null ? `${g.weight_kg}kg` : '—', tap: canRec ? (g ? '탭하면 수정' : '탭하면 기록') : '' }; }
  if (!TD.day) return m;
  const n = ageDays(k), L = S.logs || [];
  m.day = { label: fmtDate(k), age: n != null && n >= 0 ? ageLabel(n) : null, isToday: k >= dkey(new Date()) };
  const feeds = L.filter(l => FEED.includes(l.kind));
  const ml = L.filter(l => ['formula', 'pumped'].includes(l.kind)).reduce((a, l) => a + (l.amount_ml || 0), 0);
  const bfMin = L.filter(l => l.kind === 'breast').reduce((a, l) => a + ((l.left_sec || 0) + (l.right_sec || 0)) / 60, 0);
  const botMin = L.filter(l => ['formula', 'pumped'].includes(l.kind) && l.ended_at).reduce((a, l) => a + (new Date(l.ended_at) - new Date(l.started_at)) / 6e4, 0);
  const sleepMin = L.filter(l => l.kind === 'sleep' && l.ended_at).reduce((a, l) => a + (new Date(l.ended_at) - new Date(l.started_at)) / 6e4, 0);
  const dp = L.filter(l => l.kind === 'diaper');
  m.sum = { feeds: feeds.length, ml, extra: par && (bfMin || botMin) ? [bfMin ? `모유 ${Math.round(bfMin)}분` : '', botMin ? `젖병 ${Math.round(botMin)}분` : ''].filter(Boolean).join(' · ') : null,
    sleep: sleepMin ? hm(sleepMin).replace('시간', 'h').replace('분', 'm') : '-',
    diaper: par || dp.length ? { n: dp.length, pee: dp.filter(l => l.detail !== 'poo').length, poo: dp.filter(l => l.detail !== 'pee').length } : null,
    notes: L.filter(l => l.kind === 'note').length || '-' };
  const day0 = parseKey(k).getTime();
  m.strip = L.map(l => { const s0 = (new Date(l.started_at) - day0) / 864e5 * 100;
    const end = l.ended_at ? new Date(l.ended_at) : (l.kind === 'sleep' && k === dkey(new Date()) ? new Date() : null);
    let w = end ? (end - new Date(l.started_at)) / 864e5 * 100 : 0;
    if (l.kind === 'breast') w = ((l.left_sec || 0) + (l.right_sec || 0)) / 86400 * 100;
    return { title: `${KINDS[l.kind].name} ${fmtTime(l.started_at)}`, left: s0, width: Math.max(0.5, Math.min(w, 100 - s0)), bg: STRIP[l.kind] }; });
  m.tl = [...L].reverse().map(l => { const e = logEnd(l), ds = describe(l);
    return { id: l.id, editable: (isParent() || isGod()) && (l.kind !== 'note' || isMyUid(l.created_by) || isGod()), note: l.kind === 'note', tm: fmtTime(l.started_at), tm2: e ? fmtTime(e) : null,
      color: STRIP[l.kind], name: KINDS[l.kind].name, icon: KINDS[l.kind].icon, lines: ds ? ds.split(' · ') : [], memo: l.memo || '', by: nameOf(l.created_by),
      badge: ((l.max_chon ?? 99) !== 99 || l.vis_side) && (isMyUid(l.created_by) || isGod()) ? cmtBadge(l.max_chon, l.vis_side) : null }; });
  m.empty = { parent: isParent(), name: shortName() };
  return m;
}
function renderTodayR() { const sl = document.getElementById('todaySlot'); if (sl) GiaReact.openSheet(sl, 'todayTab', todayModel(), TODAY_ACT); }
// 성장 곡선 그리기 값 (growthChartSVG와 같은 계산)
function growthChartModel(list, birth) {
  const pts = (list || []).map(g => { const d = String(g.measured_on).slice(0, 10);
      const m = birth ? (Date.parse(d + 'T00:00:00Z') - Date.parse(String(birth).slice(0, 10) + 'T00:00:00Z')) / 864e5 / 30.4375 : null;
      return { m, h: g.height_cm, w: g.weight_kg }; }).filter(p => p.m != null && p.m >= 0 && (p.h != null || p.w != null)).sort((a, b) => a.m - b.m);
  if (!pts.length || birth == null) return { empty: birth == null ? '아기 생일을 설정하면 성장곡선이 보여요.' : '키·몸무게를 기록하면 성장곡선이 그려져요.' };
  const W = 340, H = 268, PL = 32, PR = 32, PT = 14, PB = 30, pw = W - PL - PR, ph = H - PT - PB;
  const maxM = Math.max(3, Math.ceil(Math.max(...pts.map(p => p.m)) + 0.5));
  const hVals = pts.filter(p => p.h != null).map(p => p.h), wVals = pts.filter(p => p.w != null).map(p => p.w);
  const hMin = Math.max(40, Math.floor((Math.min(...(hVals.length ? hVals : [50]), whoAt(0, 0)) - 4) / 5) * 5);
  const hMax = Math.ceil((Math.max(...(hVals.length ? hVals : [60]), whoAt(maxM, 0)) + 4) / 5) * 5;
  const wMax = Math.ceil((Math.max(...(wVals.length ? wVals : [6]), whoAt(maxM, 1)) + 1) / 2) * 2;
  const xF = m => PL + (m / maxM) * pw, yH = cm => PT + ph - ((cm - hMin) / (hMax - hMin)) * ph, yW = kg => PT + ph - (kg / wMax) * ph;
  const path = (yf, key) => pts.filter(p => p[key] != null).map((p, i) => (i ? 'L' : 'M') + xF(p.m).toFixed(1) + ' ' + yf(p[key]).toFixed(1)).join(' ');
  const whoH = [], whoW = []; for (let m = 0; m <= maxM; m += maxM / 24) { whoH.push(xF(m).toFixed(1) + ' ' + yH(whoAt(m, 0)).toFixed(1)); whoW.push(xF(m).toFixed(1) + ' ' + yW(whoAt(m, 1)).toFixed(1)); }
  const step = maxM <= 6 ? 1 : maxM <= 12 ? 2 : maxM <= 24 ? 3 : maxM <= 48 ? 6 : maxM <= 120 ? 12 : 24, ticks = [];
  for (let m = 0; m <= maxM; m += step) ticks.push({ x: xF(m).toFixed(1), label: step >= 12 ? (m / 12) + '세' : String(m) });
  const dots = (yf, key) => pts.filter(p => p[key] != null).map(p => [xF(p.m).toFixed(1), yf(p[key]).toFixed(1)]);
  return { W, H, PL, PR, PT, ph, ticks, whoH: 'M' + whoH.join(' L'), whoW: 'M' + whoW.join(' L'), pathH: path(yH, 'h'), pathW: path(yW, 'w'), dotsH: dots(yH, 'h'), dotsW: dots(yW, 'w'),
    hMax, hMin, wMax, unit: step >= 12 ? '나이' : '개월', gender: S.fam.baby_gender === 'M' ? '남아' : S.fam.baby_gender === 'F' ? '여아' : '남녀' };
}
// 기록 입력 시트 (Today.jsx LogForm) — logModal과 같은 칸·저장 규칙
function logModalR(l, edit, k, K, defStart) {
  const feedAll = FEED_ALL.includes(k);
  let vis = null;
  if (!feedAll) { const vKey = logVisKey(k), def = PARENT_ONLY_KINDS.includes(k) ? 0 : 99; vis = { max: l.max_chon ?? LS.get(vKey, def), side: l.vis_side ?? LS.get(vKey + '_side', null) }; }
  const endInit = ['sleep', 'bath', 'pump'].includes(k) ? (l.ended_at ? toLocalInput(l.ended_at) : '') : ['breast', 'formula', 'pumped'].includes(k) ? (l.ended_at ? toLocalInput(l.ended_at) : (logEnd(l) ? toLocalInput(logEnd(l)) : '')) : '';
  return openReactSheet('logForm', { key: 'lf' + Date.now(), edit, kind: k, icon: K.icon, name: K.name, babyName: shortName(), feedAll, vis, visEnv: VIS_ENV, diaper: Object.entries(DIAPER),
    start: toLocalInput(defStart), end: endInit, L: l.left_sec ? String(Math.round(l.left_sec / 60)) : '', R: l.right_sec ? String(Math.round(l.right_sec / 60)) : '',
    ml: String(l.amount_ml ?? ''), dur: l.started_at && l.ended_at ? String(Math.round((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)) : '',
    dia: l.detail || 'pee', val: String(l.value ?? '36.8'), det: l.detail || '', memo: l.memo || '' }, {
    who: (mx, sd) => mx === -1 ? '나만 볼 수 있어요. 다른 가족에게는 보이지 않아요.' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`,
    save: async f => {
      const st = fromLocalInput(f.start);
      const row = { kind: k, started_at: st.toISOString(), memo: (f.memo || '').trim() || null };
      if (feedAll) { row.max_chon = 99; row.vis_side = null; }
      else { row.max_chon = f.vis.max_chon; row.vis_side = f.vis.vis_side; const vKey = logVisKey(k); LS.set(vKey, row.max_chon); LS.set(vKey + '_side', f.vis.vis_side); }
      const hasEnd = ['sleep', 'bath', 'pump', 'breast', 'formula', 'pumped'].includes(k);
      let endISO = hasEnd && f.end ? fromLocalInput(f.end).toISOString() : null;
      if (k === 'breast') { row.left_sec = (+f.L || 0) * 60; row.right_sec = (+f.R || 0) * 60; const sec = row.left_sec + row.right_sec; if (!endISO && sec) endISO = new Date(st.getTime() + sec * 1000).toISOString(); }
      if (['formula', 'pumped'].includes(k) && !endISO && f.dur) endISO = new Date(st.getTime() + (+f.dur) * 6e4).toISOString();
      row.ended_at = endISO;
      if (['formula', 'pumped', 'pump'].includes(k)) row.amount_ml = f.ml ? +f.ml : null;
      if (k === 'diaper') row.detail = f.dia || 'pee';
      if (k === 'temp') row.value = +f.val;
      if (k === 'med') row.detail = (f.det || '').trim() || null;
      if (row.ended_at && row.ended_at < row.started_at) return '끝난 시간이 시작 시간보다 빨라요.';
      if (!edit && S.babyId) row.baby_id = S.babyId;
      const { error } = await (edit ? sb.from('baby_logs').update(row).eq('id', l.id) : sb.from('baby_logs').insert(row));
      if (error) return error.message;
      closeModal(); toast(edit ? '수정했어요' : `${K.name} 기록 완료`);
      S.logDate = dkey(row.started_at); loadDay(); loadFeeds(); return null; },
    del: async () => { if (!confirm('이 기록을 삭제할까요?')) return; await sb.from('baby_logs').delete().eq('id', l.id); closeModal(); loadDay(); loadFeeds(); } });
}

function shiftFwWeek(delta) {
  const d = parseKey(fwEnd); d.setDate(d.getDate() + delta); let nk = dkey(d); const today = dkey(new Date());
  if (nk > today) nk = today; fwEnd = nk; loadFwWeek();
}
async function loadFwWeek() {
  const myEnd = fwEnd;   // 빠른 연속 이동 시 오래된 응답이 덮어쓰지 않도록
  const end = parseKey(fwEnd), start = new Date(end);start.setDate(start.getDate() - 6);
  const days = [];for (let i = 0; i < 7; i++) { const dd = new Date(start); dd.setDate(dd.getDate() + i); days.push(dkey(dd)); }
  const startISO = parseKey(days[0]).toISOString(), endISO = new Date(parseKey(days[6]).getTime() + 864e5).toISOString();
  const { data } = await byBaby(sb.from('baby_logs').select('*').in('kind', FEED).gte('started_at', startISO).lt('started_at', endISO).order('started_at', { ascending: false }));
  if (fwEnd !== myEnd) return;   // 그새 다른 주로 이동했으면 무시
  const feeds = devFilter(data);
  FW = { days, feeds };return renderFeedR();
}
async function sleepBtnFn() {
  if (!SL.start) { SL = { start: Date.now() }; LS.set('jia_sleep', SL);
    if (Lullaby.current && Lullaby.isMelody(Lullaby.current)) Lullaby.stop();   // 멜로디 자장가는 잠들면 서서히 끄기(백색소음류는 유지)
    renderTimers(); return; }
  const { error } = await sb.from('baby_logs').insert({ max_chon: LS.get('jia_log_vis', 99), kind: 'sleep', started_at: new Date(SL.start).toISOString(), ended_at: new Date().toISOString(), baby_id: S.babyId || null });
  if (error) return toast('저장 실패: ' + error.message);
  toast(`수면 ${hm((Date.now() - SL.start) / 6e4)} 기록 완료 😴`); SL = { start: null }; LS.set('jia_sleep', SL); renderTimers(); loadDay();
}

function renderRadioState(loading) {
  { RADIO_LOADING = !!loading; const t = Radio.current ? (loading ? '여는 중…' : '▶ ' + Radio.current.name) : ''; RADIO_LIVE.forEach(fn => fn(t)); try { renderFeedR(); } catch (_) {} return; }
}

// 재생 가능한 방송만 선별: https + 비-HLS + mp3/aac 계열, 최근 체크 통과
function rdPlayable(s) {
    return s.https && !s.hls && (s.codec === 'MP3' || s.codec === 'AAC' || s.codec === 'AAC+' || s.codec === 'OGG');
}

function mapStations(data) {
    return (data || []).filter(s => s.url_resolved && s.lastcheckok !== 0).map(s => ({
      name: s.name.trim().replace(/\s+/g, ' ').slice(0, 40), url: s.url_resolved, bitrate: s.bitrate,
      codec: (s.codec || '').toUpperCase(), https: /^https:/i.test(s.url_resolved), hls: /\.m3u8/i.test(s.url_resolved) || /HLS/i.test(s.codec || '')
    }));
}

async function rbFetch(qs) { const r = await fetch(`${RADIO_BASE}/json/stations/${qs}`); return mapStations(await r.json()); }
async function rbPlayable(qs, n = 12) {
  const list = await rbFetch(qs); const seen = new Set(); const out = [];
  for (const s of list.filter(rdPlayable)) { const k = s.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(s); if (out.length >= n) break; }
  return out;
}

// 라디오 즐겨찾기 / 숨김 (기기 저장)
function radioFavs() {
    return LS.get('jia_radio_favs', []);
}

function isRadioFav(url) {
    return radioFavs().some(f => f.url === url);
}

function toggleRadioFav(st) {
  let favs = radioFavs();
  if (favs.some(f => f.url === st.url)) { favs = favs.filter(f => f.url !== st.url); toast('즐겨찾기에서 뺐어요'); }
  else { favs = [...favs, { name: st.name, url: st.url }]; toast('즐겨찾기에 담았어요 ⭐'); }
  LS.set('jia_radio_favs', favs);
}

function radioHidden() {
    return LS.get('jia_radio_hidden', []);
}

function isRadioHidden(url) {
    return radioHidden().includes(url);
}

function hideRadio(url) {
    return LS.set('jia_radio_hidden', [...new Set([...radioHidden(), url])]);
}

function openRadio() {
  {
    const msg = { fav: 'FAV', list: '목록이 비었어요.' };
    return openReactSheet('radio', { key: 'rd', cats: RADIO_CATS.map(c => ({ k: c.k, label: c.label })), initial: (radioFavs().length ? RADIO_CATS[0] : RADIO_CATS[1]).k }, {
      mounted: () => renderRadioState(RADIO_LOADING), onLive: fn => { RADIO_LIVE.add(fn); return () => RADIO_LIVE.delete(fn); },
      load: k => { const cat = RADIO_CATS.find(c => c.k === k); if (!cat) return { items: [], empty: msg.list };
        if (cat.fav) return { items: radioFavs(), empty: msg.fav };
        if (cat.curated) return { items: RADIO_CURATED[cat.curated].filter(s => !isRadioHidden(s.url)), empty: msg.list };
        const pins = (cat.pin || []).filter(s => !isRadioHidden(s.url));
        return rbPlayable(cat.q, 18).then(l => ({ items: [...pins, ...l.filter(s => !isRadioHidden(s.url) && !pins.some(p => p.url === s.url)).slice(0, 14)], empty: '지금 재생 가능한 방송이 없어요. 검색을 이용해보세요.' }),
          () => ({ items: pins, empty: '목록을 불러오지 못했어요. 잠시 후 다시 시도해주세요.' })); },
      search: q => rbPlayable(`search?limit=60&hidebroken=true&order=votes&reverse=true&name=${encodeURIComponent(q)}`, 25)
        .then(l => ({ items: l.filter(s => !isRadioHidden(s.url)).slice(0, 15), empty: '재생 가능한 결과가 없어요.' }), () => ({ items: [], empty: '검색에 실패했어요.' })),
      isFav: isRadioFav, toggleFav: toggleRadioFav, play: s => Radio.play(s),
      hide: s => { hideRadio(s.url); toast('목록에서 삭제했어요'); } });
  }
}

/* 젖병 (수유 타이머에 통합 — 젖병 버튼으로 먹은 시간 카운트, 종류·ml은 시작 시 선택) */
function renderBottleUI() {
  FT.bot = true;return renderFeedR();
}
function openBottleModal() {
  let kind = BT.botKind || 'formula', ml = BT.botMl || 60;
  const running = BT.botOn;
  return openReactSheet('bottle', { key: 'bm' + Date.now(), kind, ml, running }, { go: (k2, m2) => { BT.botKind = k2; BT.botMl = m2; BT.botOn = true; LS.set('jia_bf', BT); closeModal();
    if (!running && BT.side !== 'B') tapSide('B'); else { renderBottleUI(); renderTimers(); } } });
}
function tempBand(t) {
  if (t >= 80) return { i: '🌋', t: '활활 타올라요', c: '#FF3D3D' };
  if (t >= 65) return { i: '🔥', t: '뜨거워요', c: '#FF5A2E' };
  if (t >= 50) return { i: '💗', t: '후끈해요', c: '#FF5FA2' };
  if (t >= 40) return { i: '🙂', t: '따뜻해요', c: '#FF9F40' };
  if (t >= 33) return { i: '😊', t: '포근해요', c: '#30C39E' };   // 기본 36.5°
  if (t >= 20) return { i: '🌤️', t: '미지근해요', c: '#F2C14E' };
  if (t >= 1) return { i: '❄️', t: '쌀쌀해요', c: '#5AA9FF' };
  return { i: '🧊', t: '차가워요', c: '#7FB5FF' };
}
function petState() {
  if (BT.side) return 'eating';
  const sleepingLog = S.logs?.some(l => l.kind === 'sleep' && !l.ended_at) || !!SL.start;
  if (sleepingLog) return 'sleeping';
  const last = S.feeds[0]; if (!last) return 'none';
  const r = (Date.now() - new Date(last.started_at)) / 6e4 / intervalMin();
  return r < 0.35 ? 'full' : r < 0.8 ? 'ok' : r < 1 ? 'peckish' : 'hungry';
}
function petPoke() {
  const box = $('#pet'), st = petState();
  const lines = st === 'hungry' ? ['응애~ 맘마!!', '쓰다듬어도 배고파요 😭'] : st === 'sleeping' ? ['쉿… 자고 있어요 🤫', '음냐음냐…'] :
    ['까꿍! 👶', '헤헤 간지러워요', `${nameOf(S.me.user_id)} 좋아요 💕`, '안아주세요~', '꺄르르~'];
  box.querySelector('.bubble').textContent = lines[Math.floor(Math.random() * lines.length)];
  const c = box.querySelector('.pet-char'); c.classList.remove('poke'); void c.offsetWidth; c.classList.add('poke');
  const fx = box.querySelector('.fx'); for (let i = 0; i < 4; i++) { const h = document.createElement('i'); h.className = 'pop'; h.textContent = st === 'sleeping' ? 'z' : '♥';
    h.style.left = (35 + Math.random() * 30) + '%'; h.style.animationDelay = (i * 0.12) + 's'; fx.appendChild(h); setTimeout(() => h.remove(), 1600); }
  navigator.vibrate?.(12);
}

// 지아의 하루 기록 알림 → 오늘 탭 열고 해당 기록으로
function goToLog(id) {
  setTab('today');S.logDate = dkey(new Date());
  TD.hl = { id, n: (TD.hl ? TD.hl.n : 0) + 1 };loadDay();return;
}
