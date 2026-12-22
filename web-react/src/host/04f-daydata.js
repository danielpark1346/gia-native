// (← 08-today.js)
/* 오늘(아기의 하루)·수유 탭 */
function devFilter(rows) {
    return S.dev ? (rows || []).filter(r => devVis(r.max_chon, r.vis_side)) : (rows || []);
}
// (← 08-today.js)
/* =========================================================
 *  오늘의 지아 (육아 기록)
 * ========================================================= */
async function loadDay() {
  const day = S.logDate, s = parseKey(day), e = parseKey(addDays(day, 1));
  const { data } = await byBaby(DB.babyLogs.selectByStartedAtGteStartedAtLt(s.toISOString(), e.toISOString()));
  if (S.logDate !== day) return;   // 날짜를 빠르게 넘기면 늦게 온 예전 날짜 결과가 덮어쓰지 않게
  S.logs = devFilter(data); renderDay();
}
// (← 08-today.js)
async function loadGrowth() {
  const { data } = await byBaby(DB.babyGrowth.select());
  S.growth = data || []; renderGrowth();
}
// (← 08-today.js)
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
// (← 08-today.js)
function petState() {
  if (BT.side) return 'eating';
  const sleepingLog = S.logs?.some(l => l.kind === 'sleep' && !l.ended_at) || !!SL.start;
  if (sleepingLog) return 'sleeping';
  const last = S.feeds[0]; if (!last) return 'none';
  const r = (Date.now() - new Date(last.started_at)) / 6e4 / intervalMin();
  return r < 0.35 ? 'full' : r < 0.8 ? 'ok' : r < 1 ? 'peckish' : 'hungry';
}
// (← 09-calendar.js)
/* 캘린더 (일정·할 일·건강 기록) */
function toLocalInput(t) { const d = _k(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; }
// (← 09-calendar.js)
// 비어 있거나 말이 안 되는 날짜(예: 20262년)인지 — 저장 전에 확인
const okDate = d => { const y = d && +d ? d.getFullYear() : 0; return y >= 1950 && y <= 2100; };
function fromLocalInput(v) {
    return new Date((String(v).length <= 16 ? v + ':00' : v) + '+09:00');
} // datetime-local(사용자가 KST로 입력) → 시각
// (← 09-calendar.js)
async function loadEvents() { const { data } = await DB.babyEvents.select(); S.events = devFilterEvents(data); renderCalTab(); }
// (← 09-calendar.js)
function devFilterEvents(rows) {
    return (!S.dev || isGod()) ? (rows || []) : (rows || []).filter(e => (e.vis_chon ?? 99) >= 0 && S.dev.chon <= (e.vis_chon ?? 99) && devSideOK(e.vis_side));
}
