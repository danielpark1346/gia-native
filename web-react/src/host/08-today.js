// (← 00-core.js)
const DIAPER = { pee:'소변', poo:'대변', both:'소변+대변' };
// (← 01-util.js)
// 직접 스트림 큐레이션(한국에서도 잘 열리는 글로벌 CDN·https 위주, SomaFM 제외)
function RSWISS(s) {
    return `https://stream.srg-ssr.ch/m/${s}/mp3_128`;
}   // 스위스 공영(유럽 CDN, 매우 안정)
// (← 01-util.js)
function RP(s) {
    return `https://stream.radioparadise.com/${s}`;
}          // Radio Paradise(글로벌 CDN)
// (← 00-core.js)
const STRIP = { breast:'#FF8FA3', formula:'#FFB86B', pumped:'#F5C84C', pump:'#7DBDEB', solid:'#F2A65A', diaper:'#8CCB5E', sleep:'#8D88F0', bath:'#4FC7BE', temp:'#EF7F7F', med:'#B58AEB', note:'#C9BBAA' };
// (← 00-core.js)
const PARENT_ONLY_KINDS = ['diaper', 'temp', 'med'];   // 기본 '엄마·아빠만' (이제 변경 가능)
// (← 00-core.js)
const FEED_ALL = ['breast', 'formula', 'pumped', 'pump'];
// (← 00-core.js)
// WHO 아동 성장 기준 50백분위(중앙값) — 성별·개월별 [키cm, 몸무게kg]. 0~24개월 매월, 이후 30·36개월
const WHO_H = { M: [49.9,54.7,58.4,61.4,63.9,65.9,67.6,69.2,70.6,72.0,73.3,74.5,75.7,76.9,78.0,79.1,80.2,81.2,82.3,83.2,84.2,85.1,86.0,86.9,87.8],
                F: [49.1,53.7,57.1,59.8,62.1,64.0,65.7,67.3,68.7,70.1,71.5,72.8,74.0,75.2,76.4,77.5,78.6,79.7,80.7,81.7,82.7,83.7,84.6,85.5,86.4] };
// (← 00-core.js)
const WHO_W = { M: [3.3,4.5,5.6,6.4,7.0,7.5,7.9,8.3,8.6,8.9,9.2,9.4,9.6,9.9,10.1,10.3,10.5,10.7,10.9,11.1,11.3,11.5,11.8,12.0,12.2],
                F: [3.2,4.2,5.1,5.8,6.4,6.9,7.3,7.6,7.9,8.2,8.5,8.7,8.9,9.2,9.4,9.6,9.8,10.0,10.2,10.4,10.6,10.9,11.1,11.3,11.5] };
// (← 00-core.js)
// 주간 생활 패턴 — 최근 7일을 24시간 타임라인 세로 막대로 비교
let pwEnd = null;   // 보고 있는 주의 마지막 날
// (← 00-core.js)
/* ===== React 오늘 탭 (web-react/src/Today.jsx) ===== */
const TD = { day: false, growth: false };
// (← 00-core.js)
const RADIO_LIVE = new Set();   // React: 라디오 버튼(FeedTab.jsx)·라디오 시트의 재생 중 줄(Misc.jsx Radio)
// (← 00-core.js)
const RADIO_BASE = 'https://de1.api.radio-browser.info';
// (← 00-core.js)
const RADIO_CURATED = {
  sleep: [
    { name: 'Radio Paradise · Mellow (잔잔)', url: RP('mellow-128') },
    { name: 'Radio Swiss Classic (클래식)', url: RSWISS('rsc_de') },
    { name: 'Radio Swiss Jazz (잔잔 재즈)', url: RSWISS('rsj') },
    { name: 'Radio Paradise · World/Etc', url: RP('world-etc-128') },
  ],
  classic: [
    { name: 'Radio Swiss Classic', url: RSWISS('rsc_de') },
    { name: 'Venice Classic Radio', url: 'https://uk2.streamingpulse.com/ssl/vcr1' },
    { name: 'Linn Classical (Hi-Fi)', url: 'https://radio.linn.co.uk:8003/autodj' },
    { name: 'Radio Paradise · Mellow', url: RP('mellow-128') },
  ],
  lofi: [
    { name: 'Radio Paradise · Main', url: RP('aac-128') },
    { name: 'Radio Swiss Pop', url: RSWISS('rsp') },
    { name: 'Radio Paradise · Rock', url: RP('rock-128') },
    { name: 'Radio Paradise · Global', url: RP('global-128') },
  ],
};
// (← 00-core.js)
const RADIO_CATS = [
  { k: 'fav',     label: '⭐ 즐겨찾기', fav: true },
  { k: 'sleep',   label: '🌙 수면',    curated: 'sleep' },
  { k: 'classic', label: '🎼 클래식',  curated: 'classic' },
  { k: 'lofi',    label: '🎧 칠·로파이', curated: 'lofi' },
  { k: 'kr',      label: '🇰🇷 한국',   q: 'bycountrycodeexact/KR?limit=120&hidebroken=true&order=votes&reverse=true' },
  { k: 'us',      label: '🇺🇸 미국',   q: 'bycountrycodeexact/US?limit=120&hidebroken=true&order=votes&reverse=true' },
  { k: 'gb',      label: '🇬🇧 영국',   q: 'bycountrycodeexact/GB?limit=120&hidebroken=true&order=votes&reverse=true' },
];


function openTodayCal() {
  // 날짜별 보기 (기록 있는 날)
  S.tcMonth = (S.logDate || dkey(new Date())).slice(0, 7);
  return openReactSheet('todayCal', { key: 'tc' + Date.now(), month: S.tcMonth, today: dkey(new Date()), sel: S.logDate, wd: WD.split('') }, {
    load: async ym => { const [y, m] = ym.split('-').map(Number);
      const { data } = await byBaby(DB.babyLogs.selectByStartedAtGteStartedAtLt2(
        parseKey(`${y}-${pad(m)}-01`).toISOString(),
        parseKey(addMonths(`${y}-${pad(m)}-01`, 1)).toISOString()
      ));
      const byDay = {}; (data || []).forEach(l => { const k = dkey(l.started_at); byDay[k] = (byDay[k] || 0) + 1; }); return byDay; },
    pick: k => { S.logDate = k; loadDay(); closeModal(); } });
}

function logVisKey(k) {
    return k === 'note' ? 'jia_note_vis' : PARENT_ONLY_KINDS.includes(k) ? 'jia_' + k + '_vis' : 'jia_log_vis';
}  // 종류별 마지막 공개범위 기억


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
    save: async f => { const num = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : null; }, w = num(f.w), h = num(f.h);
      if (w == null && h == null) return toast('몸무게나 키를 입력해주세요');
      if ((w != null && w > 150) || (h != null && h > 250)) return toast('숫자를 다시 확인해 주세요 (몸무게 kg, 키 cm)');
      const row = { measured_on: f.date || today, weight_kg: w, height_cm: h };
      if (!g.id && S.babyId) row.baby_id = S.babyId;
      const { error } = g.id ? await DB.babyGrowth.updateById(row, g.id) : await DB.babyGrowth.insert(row);
      if (error) return toast('저장 실패: ' + error.message);
      closeModal(); toast('키·몸무게를 기록했어요 📏'); loadGrowth(); },
    del: async () => { if (!await ask('이 기록을 삭제할까요?', { ok: '삭제', bad: true })) return; const { error } = await DB.babyGrowth.deleteById(g.id); if (error) return toast('삭제 실패: ' + error.message); closeModal(); toast('삭제했어요'); loadGrowth(); } });
}
function openWeekPattern(endK) {
  pwEnd = endK || dkey(new Date());
  return openReactSheet('weekPattern', { key: 'pw' + Date.now(), end: pwEnd, strip: STRIP, today: dkey(new Date()) }, {
    shift: (e, n) => { const d = parseKey(e); d.setDate(d.getDate() + n); let nk = dkey(d); const t = dkey(new Date()); return nk > t ? t : nk; },
    load: async end => { const e = parseKey(end), st = new Date(e); st.setDate(st.getDate() - 6);
      const days = []; for (let i = 0; i < 7; i++) { const dd = new Date(st); dd.setDate(dd.getDate() + i); days.push(dkey(dd)); }
      const { data } = await byBaby(DB.babyLogs.selectByStartedAtGteStartedAtLt3(
        parseKey(days[0]).toISOString(),
        new Date(parseKey(days[6]).getTime() + 864e5).toISOString()
      ));
      const logs = devFilter(data), d0 = new Date(days[0] + 'T00:00:00+09:00'), d6 = new Date(days[6] + 'T00:00:00+09:00');
      return { range: `${d0.getMonth() + 1}/${d0.getDate()} ~ ${d6.getMonth() + 1}/${d6.getDate()}`, atToday: end >= dkey(new Date()),
        days: days.map(k => ({ k, t0: parseKey(k).getTime(), day: new Date(k + 'T00:00:00+09:00').getDate() })),
        logs: logs.map(l => { const en = logEnd(l); return { dk: dkey(l.started_at), s: new Date(l.started_at).getTime(), e: en ? en.getTime() : null, kind: l.kind, detail: l.detail }; }) }; } }, true);
}

/* 이유식: 먹은 재료·단위·반응은 detail 에 JSON 으로 {"f":["소고기"],"u":"ml|g","r":"like|ok|no"} (양은 amount_ml 칸에 숫자) */
const SOLID_FOODS = ['쌀미음', '소고기', '닭고기', '애호박', '브로콜리', '단호박', '고구마', '감자', '당근', '양배추', '시금치', '사과', '배', '바나나', '달걀노른자', '두부'];
const SOLID_REACT = { like: '😋 잘 먹었어요', ok: '🙂 보통', no: '😣 안 먹었어요' };
function solidParse(l) {
  let o = null; try { o = l.detail ? JSON.parse(l.detail) : null; } catch (_) { o = null; }
  if (!o || typeof o !== 'object') o = { f: l.detail ? String(l.detail).split(/[,·]\s*/).filter(Boolean) : [] };
  return { f: Array.isArray(o.f) ? o.f.map(String).slice(0, 20) : [], u: o.u === 'g' ? 'g' : 'ml', r: SOLID_REACT[o.r] ? o.r : '' };
}
function solidOpen(l) {
  const p = solidParse(l), recent = LS.get('gia_solid_recent', []);
  const pick = [...new Set([...recent, ...SOLID_FOODS])].slice(0, 18);
  return { foods: p.f, unit: l.id ? p.u : LS.get('gia_solid_unit', 'ml'), react: p.r, pick, reacts: Object.entries(SOLID_REACT) };
}
function solidSave(row, f, st) {
  const foods = (f.foods || []).map(x => String(x).trim()).filter(Boolean).slice(0, 20);
  const unit = f.unit === 'g' ? 'g' : 'ml';
  row.detail = JSON.stringify({ f: foods, u: unit, ...(f.react ? { r: f.react } : {}) });
  row.amount_ml = f.ml ? Math.max(0, Math.round(+f.ml)) : null;
  row.ended_at = f.dur ? new Date(st.getTime() + (+f.dur) * 6e4).toISOString() : null;
  if (!foods.length && !row.amount_ml && !row.memo) return '무엇을 먹었는지 하나 이상 골라주세요.';
  LS.set('gia_solid_unit', unit);
  LS.set('gia_solid_recent', [...new Set([...foods, ...LS.get('gia_solid_recent', [])])].slice(0, 10));
  return null;
}
function solidDescribe(l) {
  const p = solidParse(l), out = [];
  if (p.f.length) out.push(p.f.join(', '));
  if (l.amount_ml) out.push(`${l.amount_ml}${p.u}`);
  if (l.ended_at) out.push(`${Math.round((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)}분`);
  if (p.r) out.push(SOLID_REACT[p.r]);
  return out;
}
function logModal(l) {
  const edit = !!l.id, k = l.kind, K = KINDS[k];
  const defStart = l.started_at || (S.logDate === dkey(new Date()) ? new Date() : new Date(parseKey(S.logDate).getTime() + 12 * 3600e3));
  return logModalR(l, edit, k, K, defStart);
}

// 오늘 탭: 살아 있는 화면(한 번 붙이고 그 뒤로는 '바뀜' 신호만). 탭이 안 보이면 계산 안 함
function renderTodayR() { GiaReact.live(document.getElementById('todaySlot'), 'todayTab', { topic: 'today', get: todayModel, isOn: () => S.tab === 'today' }, TODAY_ACT); }
// 성장 곡선 그리기 값 (growthChartSVG와 같은 계산)
// 기록 입력 시트 (Today.jsx LogForm) — logModal과 같은 칸·저장 규칙
function logModalR(l, edit, k, K, defStart) {
  const feedAll = FEED_ALL.includes(k);
  let vis = null;
  if (!feedAll) { const vKey = logVisKey(k), def = PARENT_ONLY_KINDS.includes(k) ? 0 : 99; vis = { max: l.max_chon ?? LS.get(vKey, def), side: l.vis_side ?? LS.get(vKey + '_side', null) }; }
  const endInit = ['sleep', 'bath', 'pump'].includes(k) ? (l.ended_at ? toLocalInput(l.ended_at) : '') : ['breast', 'formula', 'pumped'].includes(k) ? (l.ended_at ? toLocalInput(l.ended_at) : (logEnd(l) ? toLocalInput(logEnd(l)) : '')) : '';
  return openReactSheet('logForm', { key: 'lf' + Date.now(), edit, kind: k, icon: K.icon, name: K.name, babyName: shortName(), feedAll, vis, visEnv: VIS_ENV, diaper: Object.entries(DIAPER),
    start: toLocalInput(defStart), end: endInit, L: l.left_sec ? String(Math.round(l.left_sec / 60)) : '', R: l.right_sec ? String(Math.round(l.right_sec / 60)) : '',
    ml: String(l.amount_ml ?? ''), dur: l.started_at && l.ended_at ? String(Math.round((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)) : '',
    dia: l.detail || 'pee', val: String(l.value ?? '36.8'), det: k === 'solid' ? '' : (l.detail || ''), memo: l.memo || '',
    solid: k === 'solid' ? solidOpen(l) : null }, {
    who: (mx, sd) => mx === -1 ? '나만 볼 수 있어요. 다른 가족에게는 보이지 않아요.' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`,
    save: async f => {
      const st = fromLocalInput(f.start);
      if (!okDate(st)) return '시작 시간을 확인해 주세요.';
      if (f.end && !okDate(fromLocalInput(f.end))) return '끝난 시간을 확인해 주세요.';
      if (!(+f.dur >= 0 && +f.dur <= 1440)) f = { ...f, dur: '' };
      if (st.getTime() > Date.now() + 5 * 6e4) return '아직 오지 않은 시간이에요. 시작 시간을 확인해 주세요.';
      const inRange = (v, max) => { const n = +v; return Number.isFinite(n) && n >= 0 && n <= max; };
      if (k === 'breast' && !(inRange(f.L || 0, 600) && inRange(f.R || 0, 600))) return '수유 시간(분)을 확인해 주세요.';
      if (['formula', 'pumped', 'pump'].includes(k) && f.ml && !inRange(f.ml, 2000)) return '양(ml)을 확인해 주세요.';
      if (k === 'temp' && !(+f.val >= 30 && +f.val <= 45)) return '체온을 확인해 주세요. (30~45℃)';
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
      if (k === 'solid') { const e = solidSave(row, f, st); if (e) return e; }
      if (row.ended_at && row.ended_at < row.started_at) return '끝난 시간이 시작 시간보다 빨라요.';
      if (!edit && S.babyId) row.baby_id = S.babyId;
      const { error } = await (edit ? DB.babyLogs.updateById(row, l.id) : DB.babyLogs.insert(row));
      if (error) return error.message;
      closeModal(); toast(edit ? '수정했어요' : `${K.name} 기록 완료`);
      S.logDate = dkey(row.started_at); loadDay(); loadFeeds(); return null; },
    del: async () => { if (!await ask('이 기록을 삭제할까요?', { ok: '삭제', bad: true })) return; const { error } = await DB.babyLogs.deleteById(l.id); if (error) return toast('삭제 실패: ' + error.message); closeModal(); loadDay(); loadFeeds(); } });
}

// ===== 말로 기록: 문장을 규칙으로 읽어(src/voicelog.js) 바로 저장. 저장 직후 토스트의 '취소'로 되돌릴 수 있음 =====
// 이 집이 최근에 쓴 수유 기록으로 "120 먹었어"(무엇을?) 같은 말을 읽음: 최근 12번이 모두 분유면 분유, 섞여 있으면 되물음
function voiceOpts() {
  const fs = (S.feeds || []).slice(0, 12), bot = [...new Set(fs.filter(l => l.kind === 'formula' || l.kind === 'pumped').map(l => l.kind))], all = [...new Set(fs.map(l => l.kind))];
  return { now: Date.now(), foods: [...SOLID_FOODS, ...LS.get('gia_solid_recent', [])], bottle: bot.length === 1 ? bot[0] : null, bottleMixed: bot.length > 1, feed: all.length === 1 ? all[0] : null, solidUnit: LS.get('gia_solid_unit', 'ml'), sleeping: !!SL.start,
    babies: (S.babies || []).map(b => ({ id: b.id, names: [b.baby_name, b.baby_first] })).concat(S.babies && S.babies.length ? [] : [{ id: null, names: [S.fam.baby_name, S.fam.baby_first] }]) };
}
/* 2단계: 규칙이 못 읽은 말은 ① 배운 규칙(운영 대시보드에서 '규칙에 추가'한 문장 꼴) → ② 이 폰이 기억해 둔 AI의 답 → ③ AI(voice-ai 함수) 차례로.
   AI는 문장을 '표준 문장'으로만 바꿔 주고 기록거리는 언제나 규칙(parseMany)이 만듦 → 양·시간 검사가 똑같이 적용됨.
   AI에는 이름·번호를 지운 글만 보냄. 빠진 정보를 되묻는 말, 일부러 기록하지 않는 말(안 한 일·질문 등)은 AI를 부르지 않음(aiWorth). */
const VX = { rules: null, ai: null, upd: null, at: 0, res: new Map(), ticked: new Set(), last: null, limit: false };
function voiceNames() {
  const out = [S.fam && S.fam.baby_name, S.fam && S.fam.baby_first];
  for (const b of S.babies || []) out.push(b.baby_name, b.baby_first, b.name);
  for (const m of Object.values(S.members || {})) out.push(m && m.nickname, m && m.real_name);
  return out.filter(x => x && String(x).trim().length >= 2 && !/^(?:엄마|아빠|아기|애기|할머니|할아버지|외할머니|외할아버지|이모|고모|삼촌|가족)$/.test(String(x).trim()));   // 호칭은 이름이 아님
}
function voiceRulesLoad() {   // 배운 규칙 받아 두기 (시트를 열 때, 10분에 한 번)
  if (!VX.rules) { const c = LS.get('gia_vl_rules', null); VX.rules = new Map((c && c.r) || []); if (c) { VX.ai = c.ai !== false; VX.upd = c.upd || null; } }
  if (Date.now() - VX.at < 600e3) return; VX.at = Date.now();
  try { DB.rpc.voiceRules().then(({ data, error }) => { if (error || !data || !Array.isArray(data.rules)) return;
    VX.rules = new Map(data.rules.map(x => [x.t, x.c])); VX.ai = data.ai !== false; VX.upd = data.upd || null; LS.set('gia_vl_rules', { r: [...VX.rules], ai: VX.ai, upd: VX.upd }); }, () => {}); } catch (_) {}
}
// 예전 앱 빌드(음성 인식이 안 들어 있음)에서 '말로 기록'을 열었고, 스토어에 새 버전이 올라가 있으면(운영 대시보드에서 켬) → "업데이트가 필요해요" + 스토어로
const VL_STORE = { android: /^https:\/\/play\.google\.com\//, ios: /^https:\/\/apps\.apple\.com\// };
function voiceUpdate() {
  try { const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform() || (C.Plugins && C.Plugins.SpeechRecognition)) return null;   // speech.js 와 같은 기준
    const pf = C.getPlatform && C.getPlatform(), url = VX.upd && VX.upd[pf];
    return url && VL_STORE[pf] && VL_STORE[pf].test(url) ? { url, pf } : null; } catch (_) { return null; }
}
function voiceGoUpdate() { const u = voiceUpdate(); if (!u) return; try { window.open(u.url, '_blank'); } catch (_) { try { location.href = u.url; } catch (_) {} } }
const voiceAiOn = () => VX.ai !== false && !VX.limit && navigator.onLine !== false && Date.now() - LS.get('gia_vl_aioff', 0) > 600e3;   // 서버가 'AI 꺼짐·키 없음'이라고 답하면 10분 동안은 부르지 않음
const vxMem = () => LS.get('gia_vl_ai', {});   // 이 폰이 기억해 둔 AI의 답: 문장 꼴 → { c: 표준 문장(칸), sure, n: 기록 아님, a: 되물을 말, t }
function vxMemSet(key, v) {
  const c = vxMem(); if (v) c[key] = { ...v, t: Date.now() }; else delete c[key];
  const ks = Object.keys(c); if (ks.length > 150) ks.sort((a, b) => (c[a].t || 0) - (c[b].t || 0)).slice(0, ks.length - 150).forEach(k => { delete c[k]; });
  LS.set('gia_vl_ai', c);
}
function voiceTick(src, tpl) { try { DB.rpc.voiceTick({ p_src: src, p_tpl: tpl || null }).then(() => {}, () => {}); } catch (_) {} }
// 수상한 값은 바로 저장하지 않고 확인받음(confirm): 양 없는 분유 · 평소와 크게 다른 양 · 드문 체온 · 오전/오후를 추측한 시간. 아기가 둘 이상이면 누구 기록인지(who)도 알려줌
function voiceCheck(r) {
  if (!r || !r.items || !r.items.length || r.fails.length) return r;
  const bid = r.babyId || S.babyId || null, why = [], bs = S.babies || [];
  if (bs.length > 1) { const b = bs.find(x => x.id === bid); if (b) r.who = b.baby_first || b.baby_name || null; }
  for (const it of r.items) {
    if (it.type === 'log' && (it.kind === 'formula' || it.kind === 'pumped')) {
      if (it.ml == null) why.push('먹은 양 없이 기록해요.');
      else { const xs = (S.feeds || []).filter(l => (l.kind === 'formula' || l.kind === 'pumped') && l.amount_ml > 0 && (!bid || !l.baby_id || l.baby_id === bid)).sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).slice(0, 9).map(l => +l.amount_ml).sort((a, b) => a - b), med = xs.length >= 3 ? xs[xs.length >> 1] : null;
        if (med ? (it.ml < med * 0.5 || it.ml > med * 2) : (it.ml < 10 || it.ml > 350)) why.push(med ? `평소(${med}ml쯤)와 많이 달라요.` : `${it.ml}ml가 맞는지 봐 주세요.`); }
    }
    if (it.type === 'log' && it.kind === 'temp' && (it.val < 35.5 || it.val >= 40)) why.push(`체온 ${it.val}도가 맞는지 봐 주세요.`);
  }
  if (r.guess) why.push(`읽은 시간: ${r.items[0].when}.`);
  if (why.length && !r.confirm) { r.confirm = true; r.why = why[0]; }
  return r;
}
function voiceParse(text) {
  const V = GiaReact.voice, o = voiceOpts(), r = V.parseVoice(text, o), raw = String(text || '').trim(); r.src = 'rule';
  if (!raw || (r.items.length && !r.fails.length) || !V.maskText) return voiceCheck(r);
  const masked = V.maskText(raw, voiceNames()), T = V.tplOf(masked);
  const via = (sentences, src, more) => { const x = V.parseMany(sentences, o); return x.items.length && !x.fails.length ? voiceCheck({ ...x, text: r.text, babyId: r.babyId || x.babyId, src, tpl: T.key, ...more }) : null; };
  const stay = (src, more) => ({ ...r, src, tpl: T.key, noAi: true, ...more });
  // ① 배운 규칙
  const rule = VX.rules && VX.rules.get(T.key);
  if (rule) { if (!rule.length) return stay('learned'); const x = via(V.fillCanon(rule, T.nums), 'learned'); if (x) return x; }
  // ② 방금 AI가 답한 것
  const hit = VX.res.get(raw);
  if (hit) {
    if (hit.sentences && hit.sentences.length) { const x = via(hit.sentences, 'ai', { caseId: hit.id, confirm: !(hit.sure && V.numbersKept(raw, hit.sentences)) }); return x || stay('ai', { caseId: hit.id }); }
    return hit.ask ? stay('ai', { fails: [hit.ask], asked: true, caseId: hit.id }) : stay('ai', { caseId: hit.id });
  }
  // ③ 이 폰이 기억해 둔 답 (같은 꼴의 말을 전에 AI가 읽었음)
  const mem = vxMem()[T.key];
  if (mem) {
    if (mem.c) { const x = via(V.fillCanon(mem.c, T.nums), 'cache', { confirm: !mem.sure }); if (x) return x; }
    else if (mem.a) return stay('cache', { fails: [mem.a], asked: true });
    else if (mem.n) return stay('cache');
  }
  r.tpl = T.key; r.masked = masked; r.aiOk = voiceAiOn() && V.aiWorth(r);
  return r;
}
// 다 말한(쓴) 문장 하나를 마무리: 규칙이 못 읽었고 AI가 볼 만하면 AI를 부름(true를 돌려주면 화면을 다시 그림). 아니면 '되물음/못 읽음'으로 셈
async function voiceFinal(text) {
  const raw = String(text || '').trim(); if (!raw) return false;
  const r = voiceParse(raw);
  if (r.items.length && !r.fails.length) return false;
  if (!r.aiOk) { if (!VX.ticked.has(raw) && r.src !== 'ai') { VX.ticked.add(raw); voiceTick(r.src !== 'rule' ? r.src : GiaReact.voice.failCode(r.fails[0] || '') === 'what' ? 'none' : 'ask', r.src === 'learned' ? r.tpl : null); } return false; }
  if (voiceFinal.busy) return false; voiceFinal.busy = true;
  try {
    const res = await Promise.race([DB.rpc.voiceAi({ text: r.masked }), new Promise(ok => setTimeout(() => ok({ error: new Error('timeout') }), 15000))]);
    const d = res && !res.error ? res.data : null;
    if (!d || d.off || !Array.isArray(d.sentences)) {
      const why = (d && d.off) || 'error'; VX.res.set(raw, { off: why });
      if (why === 'nokey' || why === 'disabled') { VX.ai = false; LS.set('gia_vl_aioff', Date.now()); } else if (/limit/.test(why)) VX.limit = true;
      voiceTick('off'); return true;
    }
    VX.res.set(raw, d); voiceTick('ai');
    if (d.sentences.length) { VX.last = { id: d.id, text: raw, tpl: r.tpl };
      if (d.canon) vxMemSet(r.tpl, { c: d.canon, sure: !!d.sure && GiaReact.voice.numbersKept(raw, d.sentences) }); }   // 같은 꼴이면 다음엔 AI를 부르지 않음
    else if (d.ask) vxMemSet(r.tpl, { a: d.ask }); else vxMemSet(r.tpl, { n: 1 });
    return true;
  } catch (_) { VX.res.set(raw, { off: 'error' }); return true; } finally { voiceFinal.busy = false; }
}
function voiceFeedback(id, outcome, recorded) { if (!id) return; try { DB.rpc.voiceAiFeedback({ p_id: id, p_outcome: outcome, p_recorded: recorded || null }).then(() => {}, () => {}); } catch (_) {} }
function uuid4() {
  try { return crypto.randomUUID(); } catch (_) {}
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function openVoiceLog(opt) {
  if (!(isParent() || isGod())) return;
  VX.res = new Map(); VX.ticked = new Set(); VX.last = null; VX.dupAsk = null; voiceRulesLoad();
  return openReactSheet('voiceLog', { key: 'vl' + Date.now(), autoMs: 1600, mic: !!(opt && opt.mic === true), touch: !(window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches),
    examples: ['분유 120 먹었어', '방금 응가했어', '30분 전에 쉬했어', '왼쪽 10분 오른쪽 15분 먹였어', '2시간 잤어', '체온 37.5도', '응가했어 변이 좀 묽어'] },
    { parse: t => voiceParse(t), parseAlts: a => GiaReact.voice.parseBest(a, voiceOpts()), save: async t => {   // 나모 방에서 연 창이면 결과를 그 방에 카드로 남김
      if (!(S.tab === 'chat' && S.chatView === 'room' && S.room === 'ai')) return voiceSave(t);
      const r = await voiceSave(t, { card: true }); if (!r || typeof r === 'string') return r; closeModal(); aiVoiceDone(t, r); return null; }, final: t => voiceFinal(t), update: () => voiceUpdate(), goUpdate: () => voiceGoUpdate() });
}
// opt.card: 나모 방에서 부름 → 토스트 대신 결과(무엇을 기록했는지 + 되돌리는 함수)를 돌려줌
async function voiceSave(text, opt) {
  const card = !!(opt && opt.card);
  if (voiceSave.busy) return '저장하고 있어요.';
  const r = voiceParse(text);
  if (r.fails.length) return r.fails[0];
  if (!r.items.length) return '무엇을 기록할지 말해 주세요.';
  const other = r.babyId && r.babyId !== S.babyId && S.babies.some(b => b.id === r.babyId) ? S.babies.find(b => b.id === r.babyId) : null;
  const bid = other ? other.id : (S.babyId || null), iso = ms => new Date(ms).toISOString();
  const vis = k => { if (FEED_ALL.includes(k)) return { max_chon: 99, vis_side: null };
    const vKey = logVisKey(k), mx = LS.get(vKey, PARENT_ONLY_KINDS.includes(k) ? 0 : 99); return { max_chon: mx, vis_side: (mx === 0 || mx === -1) ? null : (LS.get(vKey + '_side', null) || null) }; };
  const rows = []; let growth = null, slStart = null, slEnd = null;
  for (const it of r.items) {
    if (it.type === 'growth') { growth = it; continue; }
    if (it.type === 'sleepStart') { if (SL.start && !slEnd) return '수면 타이머가 이미 켜져 있어요. 깼으면 "방금 깼어"라고 말해 주세요.'; slStart = it; continue; }   // "깨서 … 다시 잤어": 끝내고 새로 시작
    if (it.type === 'sleepEnd') {
      if (!SL.start) return '수면 타이머가 꺼져 있어요. "2시간 잤어"처럼 얼마나 잤는지 말해 주세요.';
      if (SL.fam && SL.fam !== ACTIVE_FAM) return '이 수면 타이머는 다른 스페이스에서 시작했어요.';
      if (it.start <= SL.start) return '깬 시간이 잠든 시간보다 빨라요.';
      slEnd = it; continue; }
    const k = it.kind, row = { id: uuid4(), kind: k, started_at: iso(it.start), ended_at: it.end ? iso(it.end) : null, memo: it.memo || null, ...vis(k) };
    if (bid) row.baby_id = bid;
    if (k === 'breast') { row.left_sec = it.L * 60; row.right_sec = it.R * 60; row.detail = it.last || null; }
    if (['formula', 'pumped', 'pump'].includes(k)) row.amount_ml = it.ml ?? null;
    if (k === 'diaper') row.detail = it.dia;
    if (k === 'temp') row.value = it.val;
    if (k === 'med') row.detail = it.det || null;
    if (k === 'solid') { row.detail = JSON.stringify({ f: it.foods, u: it.unit, ...(it.react ? { r: it.react } : {}) }); row.amount_ml = it.ml ?? null;
      if (it.foods.length) LS.set('gia_solid_recent', [...new Set([...it.foods, ...LS.get('gia_solid_recent', [])])].slice(0, 10)); }
    rows.push(row);
  }
  // 방금(2분 안) 똑같은 기록을 했으면 한 번 물어봄 (저장됐는지 몰라 다시 말한 경우)
  const sig = JSON.stringify([bid, r.items.map(it => [it.type, it.kind, it.ml ?? null, it.val ?? null, it.dia ?? null, it.L ?? null, it.R ?? null, it.w ?? null, it.h ?? null, it.memo ?? null])]);
  if (VX.dup && VX.dup.sig === sig && Date.now() - VX.dup.at < 120e3 && VX.dupAsk !== sig) { VX.dupAsk = sig; return card ? '방금 같은 기록을 했어요. 한 번 더 기록하려면 같은 말을 다시 보내 주세요.' : '방금 같은 기록을 했어요. 한 번 더 기록하려면 ‘기록하기’를 눌러 주세요.'; }
  const undo = [], prevSL = SL; let gErr = null;
  voiceSave.busy = true;
  try {
    const slRow = slEnd ? SL.row : null;
    if (slEnd && slRow) { const { error } = await DB.babyLogs.endSleep(slRow, { ended_at: iso(slEnd.start), ...(slEnd.memo ? { memo: slEnd.memo } : {}) }); if (error) return '저장 실패: ' + error.message;
      undo.push(() => DB.babyLogs.updateById({ ended_at: null }, slRow)); }
    else if (slEnd) rows.push({ id: uuid4(), kind: 'sleep', max_chon: LS.get('jia_log_vis', 99), started_at: iso(SL.start), ended_at: iso(slEnd.start), memo: slEnd.memo || null, ...(timerBaby(SL) ? { baby_id: timerBaby(SL) } : {}) });
    if (rows.length) { const { error } = await DB.babyLogs.insert(rows); if (error) return '저장 실패: ' + error.message;
      undo.push(async () => { for (const x of rows) await DB.babyLogs.deleteById(x.id); }); }
    if (slEnd) { SL = { start: null }; LS.set('jia_sleep', SL); undo.push(() => { SL = prevSL; LS.set('jia_sleep', SL); }); }
    if (slStart) { SL = { start: slStart.start, baby: bid, fam: ACTIVE_FAM }; LS.set('jia_sleep', SL); undo.push(() => { SL = { start: null }; LS.set('jia_sleep', SL); });
      const sid = await sleepRowStart(SL); if (sid) undo.push(() => DB.babyLogs.deleteById(sid)); }
    if (growth) {
      const old = other ? null : (S.growth || []).find(x => String(x.measured_on).slice(0, 10) === growth.day), patch = {};
      if (growth.w != null) patch.weight_kg = growth.w; if (growth.h != null) patch.height_cm = growth.h; if (growth.memo) patch.memo = growth.memo;
      if (old) { const { error } = await DB.babyGrowth.updateById(patch, old.id); gErr = error;
        if (!error) undo.push(() => DB.babyGrowth.updateById({ weight_kg: old.weight_kg, height_cm: old.height_cm, ...(growth.memo ? { memo: old.memo ?? null } : {}) }, old.id)); }
      else { const g = { id: uuid4(), measured_on: growth.day, weight_kg: growth.w, height_cm: growth.h, ...(growth.memo ? { memo: growth.memo } : {}), ...(bid ? { baby_id: bid } : {}) };
        const { error } = await DB.babyGrowth.insert(g); gErr = error; if (!error) undo.push(() => DB.babyGrowth.deleteById(g.id)); }
      if (gErr && !undo.length) return '저장 실패: ' + gErr.message;
    }
  } catch (e) { return '저장 실패: ' + ((e && e.message) || e); } finally { voiceSave.busy = false; }
  VX.dup = { sig, at: Date.now() }; VX.dupAsk = null;
  if (!card) closeModal();
  renderTimers();
  const done = r.items.filter(it => !(it.type === 'growth' && gErr)), whens = [...new Set(done.map(it => it.when))];
  // 어느 단계에서 읽었는지 셈 + AI가 읽은 문장이면 결과(그대로/확인 후/고쳐서 저장)와 무엇으로 기록됐는지 남김
  const recd = done.map(it => `${it.icon} ${it.label} · ${it.when}`).join(', ').slice(0, 300), raw = String(text || '').trim(), aiCase = r.src === 'ai' ? r.caseId : null, was = VX.last;
  if (r.src !== 'ai') voiceTick(r.src, r.src === 'learned' ? r.tpl : null);
  if (aiCase) voiceFeedback(aiCase, r.confirm ? 'confirmed' : 'saved', recd);
  else if (was && was.text !== raw) { voiceFeedback(was.id, 'edited', recd); vxMemSet(was.tpl, null); }   // AI가 읽은 걸 고쳐서 저장 → 그 답은 잊음
  VX.last = null;
  const undoAll = async () => { VX.dup = null; try { for (const u of undo.reverse()) await u(); if (!card) toast('기록을 취소했어요'); } catch (e) { if (card) throw e; toast('취소하지 못했어요: ' + ((e && e.message) || e)); }
      if (aiCase) { voiceFeedback(aiCase, 'undone'); const m0 = vxMem()[r.tpl]; if (m0 && m0.c) vxMemSet(r.tpl, { ...m0, sure: false }); } else if (r.src === 'cache') { const m0 = vxMem()[r.tpl]; if (m0 && m0.c) vxMemSet(r.tpl, { ...m0, sure: false }); }   // 취소했으면 다음엔 바로 저장하지 않고 확인받음
      renderTimers(); loadDay(); loadFeeds(); if (growth) loadGrowth(); };
  const doneLabel = `${other ? (other.baby_first || other.baby_name) + ' · ' : ''}${done.map(it => `${it.icon} ${it.label}`).join(', ')}`;
  if (!card) toast(`${doneLabel}${whens.length === 1 ? ' · ' + whens[0] : ''} 기록했어요`, 7000, { label: '취소', fn: undoAll });
  if (gErr) toast('키·몸무게 저장 실패: ' + gErr.message, 4000);
  if (rows.length && !other) S.logDate = dkey(rows[0].started_at);
  loadDay(); loadFeeds(); if (growth) loadGrowth();
  if (card) { const fd = done.filter(it => it.type === 'log' && FEED.includes(it.kind)).sort((a, b) => b.start - a.start)[0];
    return { ok: true, label: doneLabel, icon: (done[0] && done[0].icon) || '📝', undo: undoAll,
      sub: [whens.length === 1 ? whens[0] : '', fd ? `다음 수유는 ${fmtTime(new Date(fd.start + intervalMin() * 6e4).toISOString())}쯤` : ''].filter(Boolean).join(' · ') }; }
  return null;
}

function shiftFwWeek(delta) {
  const d = parseKey(fwEnd); d.setDate(d.getDate() + delta); let nk = dkey(d); const today = dkey(new Date());
  if (nk > today) nk = today; fwEnd = nk; loadFwWeek();
}
// 타이머는 시작할 때의 아기·스페이스에 묶어 둠 (쌍둥이·여러 스페이스에서 다른 아기로 저장되지 않게)
function timerBaby(t) { return (t.baby && S.babies.some(b => b.id === t.baby)) ? t.baby : (S.babyId || null); }
// 친척의 타이머: 내 스페이스에 남기거나(home) 남기지 않음(none). 끝냈으면 true
async function timerAway(to, rows, what) {
  if (to === 'none') { toast(`${what} · 기록은 남기지 않았어요`, 3500); return true; }
  const b = homeBaby(); let error; try { ({ error } = await DB.rpc.logHome({ p_baby: b.id, p_rows: rows })); } catch (e) { error = e; }
  if (error) { toast('저장하지 못했어요. 다시 눌러 주세요.'); return false; }
  toast(`${what} · ${babyNm(b)}에게 기록했어요`, 3500); return true;
}
function timerElsewhere(t) { if (t.fam && t.fam !== ACTIVE_FAM) { toast('이 타이머는 다른 스페이스에서 시작했어요. 그 스페이스로 가서 저장하거나 취소해 주세요', 4500); return true; } return false; }
async function sleepBtnFn() {
  if (sleepBtnFn.busy) return;
  if (!SL.start) { SL = { start: Date.now(), baby: S.babyId || null, fam: ACTIVE_FAM }; LS.set('jia_sleep', SL);
    if (Lullaby.current && Lullaby.isMelody(Lullaby.current)) Lullaby.stop();   // 멜로디 자장가는 잠들면 서서히 끄기(백색소음류는 유지)
    renderTimers(); if (isParent()) sleepRowStart(SL); return; }
  if (timerElsewhere(SL)) return;
  const mins = (Date.now() - SL.start) / 6e4;
  const long = mins > 16 * 60 ? await ask(`수면 타이머가 ${hm(mins)} 동안 켜져 있었어요\n그대로 기록할까요?`, { ok: '기록하기', no: '기록 없이 끄기' }) : true;
  if (long === null) return;   // 그냥 닫으면 타이머는 계속
  if (!long) { const row = SL.row; SL = { start: null }; LS.set('jia_sleep', SL); renderTimers();
    if (row) { try { await DB.babyLogs.deleteById(row); } catch (_) {} loadDay(); }   // 서버에 남겨 둔 '자는 중'도 지움
    return; }
  const to = timerTo(true);
  if (to !== 'here') { sleepBtnFn.busy = true; try { if (await timerAway(to, [{ kind: 'sleep', started_at: new Date(SL.start).toISOString(), ended_at: new Date().toISOString() }], `수면 ${hm(mins)}`)) { SL = { start: null }; LS.set('jia_sleep', SL); renderTimers(); } } finally { sleepBtnFn.busy = false; } return; }
  sleepBtnFn.busy = true; let error, gone = false;
  try {
    if (SL.row) { const r = await DB.babyLogs.endSleep(SL.row, { ended_at: new Date().toISOString() }); error = r.error; gone = !error && !(r.data || []).length; }   // 재울 때 남긴 기록에 깬 시각만 채움
    else ({ error } = await DB.babyLogs.insert(
      { max_chon: LS.get('jia_log_vis', 99), kind: 'sleep', started_at: new Date(SL.start).toISOString(), ended_at: new Date().toISOString(), baby_id: timerBaby(SL) }
    )); } catch (e) { error = e; } finally { sleepBtnFn.busy = false; }
  if (error) return toast('저장 실패: ' + error.message);
  if (gone) { SL = { start: null }; LS.set('jia_sleep', SL); renderTimers(); loadDay(); return toast('다른 곳에서 이미 깬 걸로 기록했어요'); }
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
  return openReactSheet('bottle', { key: 'bm' + Date.now(), kind, ml, running }, { go: (k2, m2) => { BT.botKind = k2; BT.botMl = m2; BT.botOn = true; btSave(); closeModal();
    if (!running && BT.side !== 'B') tapSide('B'); else { renderBottleUI(); renderTimers(); } } });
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

/* 화면 계산 today → src/models/today.js (처음 쓸 때 한 번 만듦) */
var _TODAY_M = null;   // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function TODAY_M() { return _TODAY_M || (_TODAY_M = GiaReact.models.createToday({
    get S() { return S; },
    get isParent() { return isParent; },
    get kindsM() { return kindsM; },
    get TD() { return TD; },
    get isGod() { return isGod; },
    get ageDays() { return ageDays; },
    get fmtDate() { return fmtDate; },
    get ageLabel() { return ageLabel; },
    get dkey() { return dkey; },
    get FEED() { return FEED; },
    get hm() { return hm; },
    get parseKey() { return parseKey; },
    get KINDS() { return KINDS; },
    get fmtTime() { return fmtTime; },
    get STRIP() { return STRIP; },
    get logEnd() { return logEnd; },
    get describe() { return describe; },
    get isMyUid() { return isMyUid; },
    get nameOf() { return nameOf; },
    get cmtBadge() { return cmtBadge; },
    get shortName() { return shortName; },
    get whoAt() { return whoAt; } })); }
function todayModel(...a) { return TODAY_M().todayModel(...a); }
// (← 00-core.js)
const TODAY_ACT = {
  prev: () => { S.logDate = addDays(S.logDate, -1); loadDay(); }, next: () => { S.logDate = addDays(S.logDate, 1); loadDay(); }, today: () => { S.logDate = dkey(new Date()); loadDay(); },
  cal: () => openTodayCal(), pattern: () => openWeekPattern(), growthLog: () => openGrowthHistory(),
  growthTap: () => { const day = S.logDate, g = (S.growth || []).find(x => String(x.measured_on).slice(0, 10) === day); (isParent() || isGod()) ? openGrowthModal(g || { measured_on: day }) : openGrowthHistory(); },
  voice: () => openVoiceLog(),
  shortcut: async k => { if (k === 'breast' && S.logDate === dkey(new Date())) { const t = await ask('모유수유를 어떻게 기록할까요?', { ok: '타이머로', no: '직접 입력' }); if (t === null) return; if (t) return setTab('feed'); } logModal({ kind: k }); },
  tlTap: id => { if (!isParent()) return; const lg = S.logs.find(l => l.id === id);
    if (lg?.kind === 'note' && !isMyUid(lg.created_by) && !isGod()) return toast(`메모·일기는 쓴 사람(${nameOf(lg.created_by)})만 고칠 수 있어요`); logModal(lg); },
};
// (← 00-core.js)
const FEED_ACT = {
  side: s => { if (s === 'B') { if (BT.side === 'B' || BT.botOn) tapSide('B'); else openBottleModal(); } else tapSide(s); },
  start: () => feedStartFn(), reset: () => feedResetFn(), save: () => feedSaveFn(), manual: () => openFeedPicker(), bottle: () => openBottleModal(),
  homeNext: () => { const l = homeBabies(), at = l.findIndex(b => b === homeBaby()); if (l.length > 1) { LS.set('gia_home_baby', l[(at + 1) % l.length].id); renderFeedR(); } },
  sleep: () => sleepBtnFn(), sleepManual: () => logModal({ kind: 'sleep' }),
  lullaby: id => { Lullaby.toggle(id); renderLullaby(); }, radio: () => { if (Radio.current) Radio.stop(); else openRadio(); },
  week: d => shiftFwWeek(d), alarm: () => openFeedAlarm(),
};
// (← 02-ui.js)
// 기록 추가: 종류 고르기
function openLogPicker() {
  return openReactSheet('logPicker', { key: 'lp', kinds: kindsM() }, { pick: k => { closeModal(); setTimeout(() => logModal({ kind: k }), 60); } });
}
// (← 02-ui.js)
// 수유 기록: 모유는 타이머로, 나머지는 바로 입력
function openFeedPicker() {
  return openReactSheet('feedPicker', { key: 'fp' }, { pick: f => { closeModal();
    if (f === 'timer') { setTab('feed'); mainScroll({ sel: '#sideL', block: 'center' }); toast('왼쪽/오른쪽을 눌러 시작하세요'); return; }
    S.logDate = dkey(new Date()); setTimeout(() => logModal({ kind: f }), 60); } });
}
// (← 02-ui.js)
function renderDay() {
  TD.day = true;TD.growth = true;return renderTodayR();
}
// (← 02-ui.js)
// 수유 탭 메인 = 일주일 정리표 (인라인). 수유 기록이 바뀌면 현재 보는 주를 다시 불러옴
function renderFeedList() {
  if (!fwEnd) fwEnd = dkey(new Date());
  loadFwWeek();
}
// (← 02-ui.js)
function renderFeedR() { GiaReact.live(document.getElementById('feedSlot'), 'feedTab', { topic: 'feedTab', get: feedTabModel, isOn: () => S.tab === 'feed' }, FEED_ACT); }
// (← 05-feed.js)
function feedStartFn() { btHome(); if (!BT.start) { BT.start = Date.now(); BT.baby = S.babyId || null; BT.fam = ACTIVE_FAM; BT.lastAt = Date.now(); btSave(); renderTimers(); renderBottleUI(); } }
// (← 05-feed.js)
async function feedResetFn() { if (BT.start && !await ask('진행 중인 수유를 취소할까요?', { ok: '수유 취소', no: '계속하기', bad: true })) return; BT = T0(); btSave(); renderTimers(); renderBottleUI(); }
// (← 05-feed.js)
async function feedSaveFn() {
  btHome(); if (feedSaveFn.busy || timerElsewhere(BT)) return;
  commitSide();
  const total = BT.L + BT.R + BT.B;
  if (total > 2 * 3600 && !await ask(`수유 시간이 ${hm(total / 60)}(으)로 기록돼요.\n타이머 끄는 걸 잊으신 건 아닌가요?\n저장하지 않고 '직접 입력'으로 고쳐 넣을 수도 있어요.`, { ok: '그대로 저장' })) { renderTimers(); renderBottleUI(); return; }
  const hasBreast = BT.L + BT.R >= 5, hasBottle = BT.botOn || BT.B >= 5;
  if (!hasBreast && !hasBottle) { BT = T0(); btSave(); renderTimers(); renderBottleUI(); if (canFeed()) openFeedPicker(); return; }
  const started_at = new Date(BT.start).toISOString(), ended_at = new Date().toISOString(), vis = 99; // 수유는 가족 모두 공개(상세만 비공개)
  const rows = [];
  if (hasBreast) rows.push({ max_chon: vis, kind: 'breast', started_at, ended_at, left_sec: Math.round(BT.L), right_sec: Math.round(BT.R), detail: BT.last });
  if (hasBottle) { const botEnd = BT.B > 0 ? new Date(BT.start + Math.round(BT.B) * 1000).toISOString() : ended_at;
    rows.push({ max_chon: vis, kind: BT.botKind || 'formula', amount_ml: BT.botMl || null, started_at, ended_at: botEnd }); }
  const parts = []; if (hasBreast) parts.push(`모유 ${hm((BT.L + BT.R) / 60)}`); if (hasBottle) parts.push(`${KINDS[BT.botKind || 'formula'].name}${BT.botMl ? ' ' + BT.botMl + 'ml' : ''}`);
  const to = timerTo(false);
  if (to !== 'here') { feedSaveFn.busy = true; try { if (await timerAway(to, rows, `수유 ${parts.join(' + ')}`)) { BT = T0(); btSave(); } renderTimers(); renderBottleUI(); } finally { feedSaveFn.busy = false; } return; }
  const bid = timerBaby(BT); if (bid) rows.forEach(r => r.baby_id = bid);
  feedSaveFn.busy = true; let error;
  try { ({ error } = await DB.babyLogs.insert(rows)); } catch (e) { error = e; } finally { feedSaveFn.busy = false; }
  if (error) return toast('저장 실패: ' + error.message);
  toast(`수유 완료 · ${parts.join(' + ')} 🍼`); BT = T0(); btSave(); renderTimers(); renderBottleUI(); loadFeeds(); loadDay();
}
// (← 05-feed.js)
function feedTabModel(...a) {
  const m = FEED_M().feedTabModel(...a);
  try { if (S.me) { m.canTimer = canTimer(); m.to = timerTo(false); m.sleepTo = timerTo(true); const b = m.to === 'home' || m.sleepTo === 'home' ? homeBaby() : null; m.home = b ? { name: babyNm(b), many: homeBabies().length > 1 } : null; } } catch (_) {}
  try { const b = currentBaby(); if (S.me && b && (isParent() || isGod())) m.alarm = { on: feedAlarmOn(), t: hm(intervalMin()) }; } catch (_) {}
  return m;
}
// 수유 탭에서 바로 수유 알림 간격 바꾸기 — 아기 프로필(update_baby)과 같은 칸에 저장
function openFeedAlarm() {
  const b = currentBaby(); if (!b) return;
  const cur = b.feed_alarm === false ? '0' : String(b.feed_interval_min || intervalMin());
  const opts = feedIntervals(); if (!opts.some(o => o.v === cur)) opts.push({ v: cur, t: hm(+cur) });
  return openReactSheet('feedAlarm', { key: 'fa' + Date.now(), name: shortName(), cur, opts }, { pick: async v => {
    const { error } = await DB.rpc.updateBaby({ p_id: b.id, p_feed_interval_min: v });
    if (error) return toast(error.message.includes('forbidden') ? '엄마·아빠만 바꿀 수 있어요' : error.message);
    closeModal(); await loadBabies(); renderFeedStatus(); renderFeedR(); scheduleNotify();
    toast(v ? `수유 알림: ${hm(v)}마다` : '수유 알림을 껐어요'); } });
}
// (← 06-story.js)
function openGrowthHistory() {
  const list = S.growth || [], canRec = isParent() || isGod();
  const birth = S.fam.baby_birth;
  return openReactSheet('growthHistory', { key: 'gh' + Date.now(), canRec, chart: growthChartModel(list, birth), rows: list.map(g => { const d = String(g.measured_on).slice(0, 10);
      const age = birth ? Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(String(birth).slice(0, 10) + 'T00:00:00Z')) / 864e5) : null;
      return { id: g.id, date: fmtDate(d), age: age != null && age >= 0 ? age : null,
        v: `${g.height_cm != null ? `📏 ${g.height_cm}cm` : ''}${g.weight_kg != null && g.height_cm != null ? ' · ' : ''}${g.weight_kg != null ? `⚖️ ${g.weight_kg}kg` : ''}` }; }) },
    { add: () => { closeModal(); openGrowthModal(); }, edit: id => { const g = (S.growth || []).find(x => x.id === id); closeModal(); openGrowthModal(g); } }, true);
}
// (← 04f-daydata.js)
// (← 08-today.js)
function growthChartModel(...a) { return TODAY_M().growthChartModel(...a); }
// (← 03-boot.js)
function describe(l) {   // 상세 내용 (수유 상세는 부모만)
  const parts = [];
  const feedDetail = isParent() || isGod();
  if (l.kind === 'breast' && feedDetail) { const L = Math.round((l.left_sec || 0) / 60), R = Math.round((l.right_sec || 0) / 60);
    if (L + R > 0 || l.left_sec != null || l.right_sec != null) { parts.push(`왼쪽 ${L}분, 오른쪽 ${R}분`); parts.push(`총 ${L + R}분`); } }
  if (['formula', 'pumped', 'pump'].includes(l.kind)) {
    const e = logEnd(l); if (feedDetail && e && l.kind !== 'pump') parts.push(`총 ${hm((e - new Date(l.started_at)) / 6e4)}`);
    if (l.amount_ml) parts.push(`총 ${l.amount_ml}ml`); // ml은 가족 모두 공개
  }
  if (['sleep', 'bath'].includes(l.kind)) parts.push(l.ended_at ? `${fmtTime(l.started_at)} ~ ${fmtTime(l.ended_at)} (${hm((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)})` : (l.kind === 'sleep' ? '자는 중 💤' : ''));
  if (l.kind === 'pump' && feedDetail) parts.push(l.ended_at ? `${fmtTime(l.started_at)} ~ ${fmtTime(l.ended_at)}` : '');
  if (l.kind === 'diaper') parts.push(DIAPER[l.detail] || '');
  if (l.kind === 'temp' && l.value) parts.push(`${l.value}℃`);
  if (l.kind === 'med' && l.detail) parts.push(l.detail);
  if (l.kind === 'solid') parts.push(...solidDescribe(l));
  return parts.filter(Boolean).join(' · ');
}
// (← 04-family.js)
function kindsM() {
    return Object.entries(KINDS).map(([k, v]) => ({ k, icon: v.icon, name: v.name, short: v.name.replace('·일기', '') }));
}
// (← 04-family.js)
function tapSide(s) {
  btHome();
  if (!BT.side && BT.start && Date.now() - (BT.lastAt || BT.start) > 3 * 3600e3) BT = T0(); // 오래 멈춰있던 타이머면 새 수유로 시작
  if (BT.side === s) commitSide();
  else { commitSide(); BT.side = s; BT.sideAt = Date.now(); if (s !== 'B') BT.last = s; BT.lastAt = Date.now(); if (!BT.start) { BT.start = Date.now(); BT.baby = S.babyId || null; BT.fam = ACTIVE_FAM; } }
  if (s === 'B') BT.botOn = true;
  btSave(); renderTimers(); renderBottleUI();
}
// (← 04f-daydata.js)
// (← 08-today.js)
async function loadFwWeek() {
  const myEnd = fwEnd;   // 빠른 연속 이동 시 오래된 응답이 덮어쓰지 않도록
  const end = parseKey(fwEnd), start = new Date(end);start.setDate(start.getDate() - 6);
  const days = [];for (let i = 0; i < 7; i++) { const dd = new Date(start); dd.setDate(dd.getDate() + i); days.push(dkey(dd)); }
  const startISO = parseKey(days[0]).toISOString(), endISO = new Date(parseKey(days[6]).getTime() + 864e5).toISOString();
  const { data } = await byBaby(DB.babyLogs.selectByKindInStartedAtGteStartedAtLt(FEED, startISO, endISO));
  if (fwEnd !== myEnd) return;   // 그새 다른 주로 이동했으면 무시
  const feeds = devFilter(data);
  FW = { days, feeds };return renderFeedR();
}
// (← 04-family.js)
function commitSide() { if (BT.side) { BT[BT.side] += (Date.now() - BT.sideAt) / 1000; BT.lastAt = Date.now(); BT.side = null; BT.sideAt = null; } }
// (← 04f-daydata.js)
// (← 08-today.js)
function logEnd(l) {   // 끝난 시각(없으면 추정)
  if (l.ended_at) return new Date(l.ended_at);
  if (l.kind === 'breast') { const sec = (l.left_sec || 0) + (l.right_sec || 0); return sec ? new Date(new Date(l.started_at).getTime() + sec * 1000) : null; }
  return null;
}
