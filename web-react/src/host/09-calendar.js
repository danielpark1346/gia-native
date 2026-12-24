// (← 00-core.js)
/* =========================================================
 *  지아 캘린더: 일정·기념일·권장 예방접종 + 알림
 * ========================================================= */
const EVK = { vaccine: { i: '💉', n: '예방접종', c: '#FF8FA3' }, hospital: { i: '🏥', n: '병원', c: '#7DBDEB' }, checkup: { i: '🩺', n: '건강검진', c: '#8CCB5E' },
  anniv: { i: '🎉', n: '기념일', c: '#F5C84C' }, family: { i: '👨‍👩‍👧', n: '가족', c: '#B58AEB' }, etc: { i: '📌', n: '기타', c: '#C9BBAA' }, todo: { i: '📋', n: '할 일', c: '#9AA7B0' } };
// (← 00-core.js)
// 질병관리청 2026 표준예방접종일정 + 국민건강보험공단 영유아 건강검진(8회)·구강검진(4회) 기준 — 참고용
// m/d = 권장 시작(개월/일), to/dto = 권장 기간 끝(개월/일), info = 이 시기 꼭 알아둘 것
const VAX = [
  { key: 'nbs', kw: ['대사'], d: 2, dto: 7, t: '선천성 대사이상 검사', kind: 'checkup', note: '생후 48시간~7일', info: '발뒤꿈치 채혈로 갑상선기능저하증 등 선천성 질환을 조기 발견해요. 보통 출생 병원에서 해요.' },
  { key: 'hearing', kw: ['청각'], d: 0, dto: 30, t: '신생아 청각선별검사', kind: 'checkup', note: '생후 1개월 이내', info: '재검이 나오면 생후 3개월 안에 확진검사를 받아야 해요.' },
  { key: 'hepb1', m: 0, dto: 7, t: 'B형간염 1차', note: '출생 직후', info: '엄마가 B형간염 보유자면 출생 12시간 안에 면역글로불린과 함께 맞아요.' },
  { key: 'bcg', kw: ['bcg', '결핵'], d: 21, dto: 28, t: '결핵(BCG)', note: '생후 4주 이내', info: '피내용 BCG는 무료예요. 접종 부위가 곪았다 아무는 건 정상 반응이에요.' },
  { key: 'chk1', d: 14, dto: 35, t: '영유아 건강검진 1차', kind: 'checkup', note: '생후 14~35일', info: '키·몸무게·머리둘레 측정과 수유·수면·안전사고 예방 상담을 해요. 기간이 짧아 놓치기 쉬워요.' },
  { key: 'hepb2', m: 1, to: 2, t: 'B형간염 2차', note: '생후 1개월' },
  { key: 'm2', m: 2, to: 3, t: 'DTaP·폴리오·Hib·폐렴구균·로타 1차', note: '생후 2개월', info: '6가 혼합백신(DTaP-IPV-Hib-HepB)을 쓰면 주사 횟수가 줄어요. 로타는 먹는 백신이에요.' },
  { key: 'm4', m: 4, to: 5, t: 'DTaP·폴리오·Hib·폐렴구균·로타 2차', note: '생후 4개월' },
  { key: 'chk2', m: 4, to: 6, t: '영유아 건강검진 2차', kind: 'checkup', note: '생후 4~6개월', info: '신체계측과 시각·청각 문진, 이유식 준비 상담을 해요.' },
  { key: 'm6', m: 6, to: 7, t: 'DTaP·Hib·폐렴구균·B형간염 3차', note: '생후 6개월', info: '5가 로타백신을 쓰는 경우 로타 3차도 이때 맞아요.' },
  { key: 'ipv3', m: 6, to: 18, t: '폴리오 3차', note: '생후 6~18개월' },
  { key: 'flu', m: 6, to: 12, t: '인플루엔자', note: '6개월부터 매년 가을', info: '처음 맞는 해에는 4주 간격으로 2회 맞아요. 만 14세까지 무료예요.' },
  { key: 'chk3', m: 9, to: 12, t: '영유아 건강검진 3차', kind: 'checkup', note: '생후 9~12개월', info: '이번부터 발달선별검사(K-DST)가 들어가요. 문진표를 미리 작성해 가세요.' },
  { key: 'm12', m: 12, to: 15, t: 'MMR·수두 1차, Hib·폐렴구균 4차', note: '생후 12~15개월' },
  { key: 'm12b', m: 12, to: 23, t: 'A형간염 1차·일본뇌염 1차', note: '생후 12~23개월', info: '일본뇌염 사백신은 1·2차를 7~30일 간격으로, 생백신은 1회 맞아요.' },
  { key: 'm15', m: 15, to: 18, t: 'DTaP 4차', note: '생후 15~18개월' },
  { key: 'chk4', m: 18, to: 24, t: '영유아 건강검진 4차', kind: 'checkup', note: '생후 18~24개월', info: '발달선별검사와 대소변 가리기·전자미디어 노출 상담을 해요.' },
  { key: 'oral1', m: 18, to: 29, t: '영유아 구강검진 1차', kind: 'checkup', note: '생후 18~29개월', info: '건강검진과 따로 받아요. 치과에서 받을 수 있어요.' },
  { key: 'hepa2', m: 18, to: 35, t: 'A형간염 2차', note: '1차 후 6~12개월' },
  { key: 'je2', m: 24, to: 35, t: '일본뇌염 추가접종', note: '이전 접종 12개월 후', info: '사백신은 3차, 생백신은 2차예요.' },
  { key: 'chk5', m: 30, to: 36, t: '영유아 건강검진 5차', kind: 'checkup', note: '생후 30~36개월' },
  { key: 'oral2', m: 30, to: 41, t: '영유아 구강검진 2차', kind: 'checkup', note: '생후 30~41개월' },
  { key: 'chk6', m: 42, to: 48, t: '영유아 건강검진 6차', kind: 'checkup', note: '생후 42~48개월', info: '귓속말 청각검사와 시력검사가 추가돼요.' },
  { key: 'oral3', m: 42, to: 53, t: '영유아 구강검진 3차', kind: 'checkup', note: '생후 42~53개월' },
  { key: 'y4', m: 48, to: 72, t: 'DTaP 5차·폴리오 4차·MMR 2차', note: '만 4~6세', info: '초등학교 입학 전에 접종 기록을 확인해요.' },
  { key: 'chk7', m: 54, to: 60, t: '영유아 건강검진 7차', kind: 'checkup', note: '생후 54~60개월' },
  { key: 'oral4', m: 54, to: 65, t: '영유아 구강검진 4차', kind: 'checkup', note: '생후 54~65개월' },
  { key: 'chk8', m: 66, to: 71, t: '영유아 건강검진 8차', kind: 'checkup', note: '생후 66~71개월', info: '마지막 검진이에요. 예방접종 기록도 함께 확인해요.' },
  { key: 'je6', m: 72, to: 83, t: '일본뇌염 사백신 4차', note: '만 6세' },
  { key: 'y11', m: 132, to: 155, t: 'Tdap 6차', note: '만 11~12세' },
  { key: 'y12', m: 144, to: 155, t: 'HPV·일본뇌염 사백신 5차', note: '만 12세' },
];
// 나모: 접종·검진을 '받았어요' → 오늘 날짜로 완료된 일정을 캘린더에 남김. 안 되면 까닭(글)을 돌려줌
async function aiVaxDone(key) {
  const v = VAX.find(x => x.key === key); if (!v) return '일정을 찾지 못했어요';
  if (!S.events || !S.events.length) { try { await loadEvents(); } catch (_) {} }
  const had = (S.events || []).find(e => e.ref === key);
  const r = had ? await DB.babyEvents.updateById({ done: true }, had.id)
    : await DB.babyEvents.insert({ title: v.t, kind: v.kind || 'vaccine', starts_at: fromLocalInput(`${dkey(new Date())}T09:00`).toISOString(), all_day: true, remind_min: null, done: true, ref: v.key, vis_chon: 99, vis_side: null, memo: '나모에서 완료로 남김' });
  if (r.error) return r.error.message;
  try { await loadEvents(); } catch (_) {}
  return null;
}
function aiEvIcon(k) { return (EVK[k] || EVK.etc).i; }
function aiVaxAdd(key) { const v = VAX.find(x => x.key === key); if (v) openEventForm({ vx: v }); }
// 나모(AI)에게 알려 줄 접종·검진 상황: 지난 두 달 ~ 앞으로 석 달. 이름과 날짜, 완료 표시만
async function aiVaxPlan() {
  if (!S.fam.baby_birth) return ''; if (!S.events || !S.events.length) { try { await loadEvents(); } catch (_) {} } const today = dkey(new Date()), a = addDays(today, -62), b = addDays(today, 95), out = [];
  VAX.forEach(v => { const e = vaxEvent(v), k = e ? dkey(e.starts_at) : vaxDate(v); if (k < a || k > b) return; out.push([k, `${v.t}: ${e && e.done ? `완료 표시됨(${k})` : e ? (k < today ? `일정 ${k}, 날짜가 지났는데 완료 표시가 없음` : `${k} 일정으로 넣어 둠`) : `${k} 예정(앱이 계산해 캘린더에 보임, 예약은 아님)`}`]); });
  return out.sort((x, y) => (x[0] < y[0] ? -1 : 1)).slice(0, 9).map(x => '- ' + x[1]).join('\n');
}
// 나모: 앞으로 두 달 안의 예방접종·검진 (캘린더에 넣은 일정 + 표준 일정). [{ t, when }] 가까운 순서
async function aiVaxNext() {
  if (!S.events || !S.events.length) { try { await loadEvents(); } catch (_) {} }
  const today = dkey(new Date()), until = addDays(today, 62), out = [];
  (S.events || []).filter(e => (e.kind === 'vaccine' || e.kind === 'checkup') && !e.done && dkey(e.starts_at) >= today && dkey(e.starts_at) <= until).forEach(e => out.push({ k: dkey(e.starts_at), t: e.title }));
  if (S.fam.baby_birth) VAX.filter(v => !vaxEvent(v) && vaxDate(v) >= today && vaxDate(v) <= until).forEach(v => out.push({ k: vaxDate(v), t: v.t }));
  return out.sort((a, b) => (a.k < b.k ? -1 : 1)).map(x => { const n = Math.round((parseKey(x.k) - parseKey(today)) / 864e5); return { t: x.t, when: `${fmtDate(x.k)} · ${n === 0 ? '오늘' : n + '일 뒤'}` }; });
}

// (← 00-core.js)
/* ===== 건강기록 ===== */
const HRK = { vaccine:{i:'💉',n:'예방접종'}, checkup:{i:'🩺',n:'영유아 검진'}, hospital:{i:'🏥',n:'병원 진료'}, test:{i:'🧪',n:'검사 결과'}, etc:{i:'📄',n:'기타'} };
// (← 00-core.js)
/* ===== React 캘린더 탭 (web-react/src/Calendar.jsx) ===== */
let CAL_HL = null, _calRev = 0;
// (← 00-core.js)
const REMINDS = [[null, '알림 없음'], [0, '일정 시각'], [30, '30분 전'], [60, '1시간 전'], [120, '2시간 전'], [1440, '하루 전'], [2880, '이틀 전'], [10080, '일주일 전']];




function canEditEv(ev) {
    return isParent() || isMyUid(ev.created_by);
}


function milestones() {
  const b = S.fam.baby_birth; if (!b) return S.fam.due_date ? [{ k: String(S.fam.due_date).slice(0, 10), t: '출산 예정일', i: '🤰', big: true }] : [];
  const out = [50, 100, 200, 300, 500, 1000].map(n => ({ k: addDays(b, n), t: `생후 ${n}일`, i: '🎉', big: true }));
  for (let m = 1; m <= 24; m++) out.push({ k: addMonths(b, m), t: m % 12 === 0 ? (m === 12 ? '첫돌' : `${m / 12}번째 생일`) : `${m}개월`, i: m % 12 === 0 ? '🎂' : '🌙', big: m % 12 === 0 });
  return out;
}

function vaxDate(v) {
    return v.m != null ? addMonths(S.fam.baby_birth, v.m) : addDays(S.fam.baby_birth, v.d);
}

function vaxEvent(v) {
    return S.events.find(e => e.ref === v.key) || S.events.find(e => { if (e.ref || !['vaccine', 'checkup', 'hospital'].includes(e.kind)) return false;
      const t = (e.title || '').replace(/\s/g, '').toLowerCase(); return t === v.t.replace(/\s/g, '').toLowerCase() || (v.kw || []).some(k => t.includes(k)); });
}

function vaxEnd(v) {
    return v.to != null ? addMonths(S.fam.baby_birth, v.to) : v.dto != null ? addDays(S.fam.baby_birth, v.dto) : addMonths(vaxDate(v), 1);
}


function itemsOn(k) {
  const ev = S.events.filter(e => evDay(e) === k && e.kind !== 'todo').map(e => ({ type: 'ev', e }));
  const ms = milestones().filter(m => m.k === k).map(m => ({ type: 'ms', m }));
  const vx = S.fam.baby_birth ? VAX.filter(v => !vaxEvent(v) && vaxDate(v) === k).map(v => ({ type: 'vx', v })) : [];
  return [...ms, ...ev, ...vx];
}
async function loadHealth() {
  try { const { data } = await DB.healthRecords.select();
    S.health = Array.isArray(data) ? data : []; } catch (_) { S.health = []; }
  if (S.calView === 'health') renderHealth();
}
function renderHealth() {
  return renderCalTab();
}
async function openHealthFiles(files) {
  files = Array.isArray(files) ? files : []; if (!files.length) return toast('첨부된 서류가 없어요');
  const imgs = files.filter(f => f.type === 'image'), pdfs = files.filter(f => f.type === 'pdf');
  if (imgs.length) { const items = []; for (const f of imgs) { const u = await signPhoto(f.path); if (u) items.push({ src: u, name: f.name || 'gia', video: false }); } if (items.length) openViewer(items); }
  for (const f of pdfs) { const u = await signPhoto(f.path); if (!u) continue; try { if (isNative() && Cap.Plugins && Cap.Plugins.Browser) await Cap.Plugins.Browser.open({ url: u }); else window.open(u, '_blank'); } catch (_) { window.open(u, '_blank'); } }
}
async function openHealthDetail(o) {
  const files = o.files || [];
  return openReactSheet('healthDetail', { key: 'hd' + Date.now(), icon: o.icon, title: o.title, sub: o.sub || '', memo: o.memo || '', files, canEdit: !!o.canEdit },
    { add: () => { closeModal(); o.onAdd && o.onAdd(); }, ...HD_ACT });
}
function openHealthAdd(opt = {}) {
  const r = opt.rec || {}, ev = opt.event;
  const kind0 = r.kind || (ev ? (['vaccine','checkup','hospital'].includes(ev.kind) ? ev.kind : 'etc') : 'vaccine');
  const title0 = r.title || (ev ? ev.title : '');
  const date0 = r.record_date || (ev ? evDay(ev) : (S.calSel || dkey(new Date())));
  const existing = (Array.isArray(r.files) ? r.files : []).slice();
  return openReactSheet('healthAdd', { key: 'ha' + Date.now(), editing: !!r.id, title: title0, kind: kind0, date: date0, files: existing, memo: r.memo || '',
      kinds: Object.entries(HRK).map(([k, v]) => ({ k, i: v.i, n: v.n })), vis: { max: r.max_chon ?? 99, side: r.vis_side || null }, visEnv: VIS_ENV }, {
    toast: t => toast(t),
    save: async (f, step) => { try {
        if (!f.date || !okDate(parseKey(f.date))) { toast('날짜를 골라주세요'); return false; }
        const up = await uploadHealthFiles(f.pend, (i, n) => step(i, n)); step(0);
        const row = { title: f.title, kind: f.kind, record_date: f.date, files: [...f.existing, ...up], memo: f.memo,
          max_chon: f.vis_chon ?? 99, vis_side: f.vis_side || null, baby_id: S.babyId || null };
        if (ev) row.event_id = ev.id;
        if (r.id) { const { error } = await DB.healthRecords.updateById(row, r.id); if (error) throw error; }
        else { row.family_id = ACTIVE_FAM || S.me.family_id; const { error } = await DB.healthRecords.insert(row); if (error) throw error; }
        closeModal(); toast('건강기록을 저장했어요'); await loadHealth(); return true;
      } catch (err) { toast('저장 실패: ' + (err.message || err)); return false; } } });
}
function calItemM(x) {
  if (x.type === 'ms') return { type: 'ms', i: x.m.i, text: `${shortName()} ${x.m.t}` };
  if (x.type === 'vx') return { type: 'vx', key: x.v.key, ic: x.v.kind === 'checkup' ? '🩺' : '💉', t: x.v.t, note: x.v.note || '' };
  const e = x.e, k = EVK[e.kind] || EVK.etc;
  const rm = e.remind_min == null ? '' : ` · 🔔 ${remindLabel(e.remind_min, e.all_day)}`;
  return { type: 'ev', id: e.id, done: !!e.done, i: k.i, bg: k.c + '2e', title: e.title,
    pre: `${e.all_day ? '종일' : fmtTime(e.starts_at)}${rm}${e.remind_min != null && e.notify_scope !== 'all' ? ' · ' + scopeShort(e) : ''}`,
    badge: (e.vis_chon ?? 99) !== 99 || e.vis_side ? cmtBadge(e.vis_chon, e.vis_side) : null,
    post: `${e.memo ? ' · ' + e.memo : ''} · ${nameOf(e.created_by)}` };
}
function calVaxM(now) {
  if (!S.fam.baby_birth) return { noBirth: true, due: S.fam.due_date ? fmtDate(String(S.fam.due_date).slice(0, 10)) : null };
  const b = S.fam.baby_birth, days = Math.round((parseKey(now) - parseKey(b)) / 864e5);
  let mo = 0; while (addMonths(b, mo + 1) <= now) mo++;
  const dIn = Math.round((parseKey(now) - parseKey(addMonths(b, mo))) / 864e5);
  const soon = addDays(now, 90);
  const left = k => { const n = Math.round((parseKey(k) - parseKey(now)) / 864e5); return n <= 0 ? '오늘까지' : `${n}일 남음`; };
  const rows = VAX.map(v => { const e = vaxEvent(v), st = vaxDate(v), en = vaxEnd(v);
    const done = e && (e.done || evDay(e) < now), plan = e && !done;
    const grp = done ? 'done' : plan ? 'plan' : (st <= now && now <= en) ? 'now' : en < now ? 'miss' : st <= soon ? 'soon' : 'later';
    const when = e ? fmtDate(evDay(e)) : grp === 'now' ? `~ ${fmtDate(en)} · ${left(en)}` : grp === 'soon' ? `${fmtDate(st)}부터` : `${fmtDate(st)} ~ ${fmtDate(en)}`;
    return { key: v.key, evId: e ? e.id : null, grp, ic: v.kind === 'checkup' ? '🩺' : '💉', t: v.t, note: v.note || '', when,
      info: v.info && (grp === 'now' || grp === 'soon' || grp === 'plan') ? v.info : null, planSoon: grp === 'plan' && st <= soon }; });
  return { name: shortName(), age: days < 0 ? { main: `출생 ${-days}일 전` } : days < 31 ? { main: `생후 ${days}일` } : { main: `생후 ${mo}개월${dIn ? ` ${dIn}일` : ''}`, small: `(${days}일)` }, rows };
}


function renderCalR() { GiaReact.live(document.getElementById('calSlot'), 'calTab', { topic: 'cal', get: calModel, isOn: () => S.tab === 'cal' }, CAL_ACT); }
// 일정 추가·수정 시트 (Calendar.jsx EventForm)
function openEventFormR({ e, editing, day, time, allDay, kind, rmin, vx }) {
  if (editing && !canEditEv(e)) { const k = EVK[e.kind] || EVK.etc;
    return openReactSheet('calEvent', { key: 'ef' + Date.now(), ro: true, icon: k.i, title: e.title, when: `${fmtDate(day)} ${e.all_day ? '종일' : fmtTime(e.starts_at)}`, memo: e.memo || '', owner: nameOf(e.created_by) }, {}); }
  const scopes = [['all', '👨‍👩‍👧 가족 모두'], ['me', '🙋 나만'], ['parents', '👑 엄마·아빠만'], ...[1, 2].map(c => ['chon:' + c, `${CHON[c].n}까지 (${CHON[c].who})`]), ['people', '✅ 사람 직접 선택…']];
  const cur = e.notify_scope === 'chon' ? 'chon:' + e.notify_chon : (e.notify_scope || 'all');
  const phones = otherPhonesAll();
  const people = phones.map(p => { const mm = personByPhone(p); return { phone: p, uid: mm.user_id, url: avUrl(mm.user_id) || '', avName: nameOf(mm.user_id), name: mm.nickname || '가족', me: p === S.me.phone, chon: CHON[mm.chon ?? 99]?.n || '' }; });
  const readScope = (v, picked) => v.startsWith('chon:') ? { notify_scope: 'chon', notify_chon: +v.slice(5), notify_phones: [] }
    : v === 'people' ? { notify_scope: 'people', notify_chon: null, notify_phones: phones.filter(p => picked.includes(p)) } : { notify_scope: v, notify_chon: null, notify_phones: [] };
  openReactSheet('calEvent', { key: 'ef' + Date.now(), editing, title: e.title || vx?.t || '', kind, kinds: Object.entries(EVK).map(([k, v]) => ({ k, i: v.i, n: v.n })),
    day, time, allDay: !!allDay, remind0: REMINDS.some(r => r[0] === rmin) ? String(rmin ?? '') : '', reminds: REMINDS,
    scope: scopes.some(o => o[0] === cur) ? cur : 'all', scopes, people, picked: e.notify_phones || [S.me.phone],
    memo: e.memo || (vx?.note ? '권장 시기: ' + vx.note : ''), done: !!e.done, vis: { max: e.vis_chon ?? 99, side: e.vis_side || null }, visEnv: VIS_ENV }, {
    readScope,
    visWho: (mx, sd) => mx === -1 ? '나만 볼 수 있어요 (다른 가족에게 숨김)' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`,
    hint: (v, all, sc) => { const who = notifyWho(sc); return v === '' ? '알림 없이 캘린더에만 표시돼요.' : `🔔 ${remindLabel(+v, all)}에 알림 → ${who.length ? who.join(', ') : '아무도 없음'}`; },
    save: async f => {
      const d = f.day || day;
      const sd = fromLocalInput(`${d}T${f.allDay ? '09:00' : (f.time || '10:00')}`);
      if (!okDate(sd)) return '날짜를 확인해 주세요.';
      const starts_at = sd.toISOString();
      const row = { title: f.title, kind: f.kind, starts_at, all_day: f.allDay, remind_min: f.remind === '' ? null : +f.remind, ...f.scope, vis_chon: f.vis_chon, vis_side: f.vis_side, memo: f.memo };
      if (editing) row.done = f.done; else if (vx) row.ref = vx.key;
      const { error } = await (editing ? DB.babyEvents.updateById(row, e.id) : DB.babyEvents.insert(row));
      if (error) return '저장 실패: ' + error.message;
      closeModal(); S.calSel = d; S.calYM = d.slice(0, 7); await loadEvents();
      toast(editing ? '일정을 수정했어요' : '일정을 추가했어요');
      if (row.remind_min != null && !(await pushActive())) setTimeout(() => toast('🔔 알림을 받으려면 위쪽 종 아이콘에서 알림을 켜주세요', 4000), 1200);
      return null; },
    del: async () => { if (!await ask('이 일정을 삭제할까요?', { ok: '삭제', bad: true })) return;
      const { error } = await DB.babyEvents.deleteById(e.id);
      if (error) return toast('삭제 실패: ' + error.message);
      closeModal(); await loadEvents(); toast('일정을 삭제했어요'); } });
}
function renderCalTab() {
  if (!$('#p-cal') || !S.me) return;
  S.calView ||= 'cal';
  if (S.calView === 'health' && S.health == null) loadHealth();return renderCalR();
}
function dLabel(k) { const t = dkey(new Date()), diff = Math.round((parseKey(k) - parseKey(t)) / 864e5);
  return `${fmtDate(k)} · ${diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === 2 ? '모레' : `D-${diff}`}`; }

function remindLabel(m, allDay) {
    return allDay ? (m === 0 ? '당일 오전 9시' : m === 1440 ? '전날 오전 9시' : m === 2880 ? '이틀 전 오전 9시' : m === 10080 ? '일주일 전 오전 9시' : REMINDS.find(r => r[0] === m)?.[1] || '') : (REMINDS.find(r => r[0] === m)?.[1] || `${m}분 전`);
}

function openTodoForm(todo) {
  const t = todo || {}, editing = !!todo, vv = t.vis_chon ?? 99;
  return openReactSheet('calTodo', { key: 'td' + Date.now(), editing, title: t.title || '', memo: t.memo || '', vis: { max: vv, side: t.vis_side || null }, visEnv: VIS_ENV }, {
    who: (mx, sd) => mx === -1 ? '나만 볼 수 있어요' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`,
    save: async r => {
      const row = { title: r.title, kind: 'todo', all_day: true, starts_at: editing ? t.starts_at : new Date().toISOString(), memo: r.memo, vis_chon: r.vis_chon, vis_side: r.vis_side, remind_min: null, notify_scope: 'all' };
      if (editing) row.done = t.done;
      const { error } = await (editing ? DB.babyEvents.updateById(row, t.id) : DB.babyEvents.insert(row));
      if (error) return '저장 실패: ' + error.message;
      closeModal(); await loadEvents(); toast(editing ? '수정했어요' : '할 일을 추가했어요'); return null; },
    del: async () => { if (!await ask('이 할 일을 삭제할까요?', { ok: '삭제', bad: true })) return; const { error } = await DB.babyEvents.deleteById(t.id); if (error) return toast('삭제 실패: ' + error.message); closeModal(); await loadEvents(); } });
}
function openEventDetail(ev) {
  if (!ev) return;
  const isTodo = ev.kind === 'todo', k = EVK[ev.kind] || EVK.etc;
  const when = isTodo ? `등록 ${fmtDate(dkey(ev.created_at))}` : (ev.all_day ? `${fmtDate(evDay(ev))} · 종일` : `${fmtDate(evDay(ev))} · ${fmtTime(ev.starts_at)}`);
  const rows = [['📅', isTodo ? '등록일' : '일시', esc(when)]];
  if (!isTodo && ev.remind_min != null) rows.push(['🔔', '알림', esc(remindLabel(ev.remind_min, ev.all_day) + (ev.notify_scope !== 'all' ? ' · ' + scopeShort(ev) : ''))]);
  rows.push(['👁️', '공개 범위', esc(((ev.vis_chon ?? 99) !== 99 || ev.vis_side) ? whoCanSee(ev.vis_chon, ev.vis_side).join(', ') : '가족 모두')]);
  if (ev.memo) rows.push(['📝', '메모', esc(ev.memo)]);
  rows.push(['🙋', '만든 사람', esc(nameOf(ev.created_by))]);
  if (isTodo) rows.push(['✅', '상태', ev.done ? `완료${ev.done_at ? ' · ' + fmtDate(dkey(ev.done_at)) : ''}` : '진행 중']);
  else if (ev.done) rows.push(['✅', '상태', '완료']);
  const canEdit = canEditEv(ev);
  {   // React 상세 시트 (Calendar.jsx EventDetail)
    const rr = [['📅', isTodo ? '등록일' : '일시', when]];
    if (!isTodo && ev.remind_min != null) rr.push(['🔔', '알림', remindLabel(ev.remind_min, ev.all_day) + (ev.notify_scope !== 'all' ? ' · ' + scopeShort(ev) : '')]);
    rr.push(['👁️', '공개 범위', ((ev.vis_chon ?? 99) !== 99 || ev.vis_side) ? whoCanSee(ev.vis_chon, ev.vis_side).join(', ') : '가족 모두']);
    if (ev.memo) rr.push(['📝', '메모', ev.memo]);
    rr.push(['🙋', '만든 사람', nameOf(ev.created_by)]);
    if (isTodo) rr.push(['✅', '상태', ev.done ? `완료${ev.done_at ? ' · ' + fmtDate(dkey(ev.done_at)) : ''}` : '진행 중']);
    else if (ev.done) rr.push(['✅', '상태', '완료']);
    let docs = null;
    return openReactSheet('calDetail', { key: 'ed' + ev.id + Date.now(), icon: k.i, kindName: k.n || '일정', color: k.c, title: ev.title, done: !!ev.done,
      rows: rr.map(([ic, l, v]) => ({ ic, l, v })), canEdit, hasDocs: ['vaccine', 'checkup', 'hospital'].includes(ev.kind),
      doneLabel: ev.done ? '↩️ ' + (isTodo ? '다시 할 일로' : '완료 취소') : (isTodo ? '✅ 완료' : '✅ 완료로 표시') }, {
      toggleDone: async () => { const nd = !ev.done; const { error } = await DB.babyEvents.updateById({ done: nd, done_at: nd ? new Date().toISOString() : null }, ev.id);
        if (error) return toast('처리 실패: ' + error.message); closeModal(); toast(nd ? (isTodo ? '할 일 완료! 👏' : '완료로 표시했어요') : '다시 예정으로 바꿨어요'); await loadEvents(); },
      edit: () => { closeModal(); isTodo ? openTodoForm(ev) : openEventForm({ ev }); },
      del: async () => { if (!await ask('이 일정을 삭제할까요?', { ok: '삭제', bad: true })) return; const { error } = await DB.babyEvents.deleteById(ev.id); if (error) return toast('삭제 실패: ' + error.message); closeModal(); toast('삭제했어요'); await loadEvents(); },
      loadDocs: async () => { try { const { data } = await DB.healthRecords.selectByEventId(ev.id); docs = data || [];
          return docs.flatMap(d => (Array.isArray(d.files) ? d.files : []).map(f => ({ ...f, _d: d, canDel: !isGod() && (isParent() || isMyUid(d.created_by)) }))); } catch (_) { return null; } },
      delDoc: async r => { if (!r || !r.canDel || !await ask('이 서류를 삭제할까요?', { ok: '삭제', bad: true })) return false;
        const d = r._d, next = (d.files || []).filter(f => f.path !== r.path);
        const { error } = await DB.healthRecords.updateById({ files: next }, d.id);
        if (error) { toast('삭제 실패: ' + error.message); return false; }
        d.files = next; removeUnshared([r.path]);   // 다른 데서 안 쓰는 파일만 지움
        toast('서류를 삭제했어요'); loadHealth && loadHealth(); return true; },
      addDoc: () => { closeModal(); const d = docs && (docs.find(x => (x.files || []).length) || docs[0]); d ? openHealthAdd({ rec: d }) : openHealthAdd({ event: ev }); },
      ...HD_ACT });
  }
}
function openEventForm({ ev, date, vx } = {}) {
  const e = ev || {}, editing = !!ev;
  const day = editing ? evDay(e) : (vx ? vaxDate(vx) : date || S.calSel);
  const time = editing && !e.all_day ? toLocalInput(e.starts_at).slice(11, 16) : '10:00';
  const allDay = editing ? e.all_day : !!vx;
  const kind = e.kind || (vx ? (vx.kind || 'vaccine') : 'etc');
  const rmin = editing ? e.remind_min : (vx ? 1440 : 60);
  return openEventFormR({ e, editing, day, time, allDay, kind, rmin, vx });
}

// 캘린더 일정 알림 → 캘린더 탭 열고 그 날짜·일정으로
function goToCalEvent(id) {
  setTab('cal');
  const ev = (S.events || []).find(e => String(e.id) === String(id));
  if (ev) { S.calSel = evDay(ev); S.calYM = S.calSel.slice(0, 7); }
  CAL_HL = { id, n: (CAL_HL ? CAL_HL.n : 0) + 1 };renderCalTab();return;
}

/* 화면 계산 cal → src/models/cal.js (처음 쓸 때 한 번 만듦) */
var _CAL_M = null;   // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function CAL_M() { return _CAL_M || (_CAL_M = GiaReact.models.createCal({
    get S() { return S; },
    get _calRev() { return _calRev; }, set _calRev(v) { _calRev = v; },
    get CAL_HL() { return CAL_HL; }, set CAL_HL(v) { CAL_HL = v; },
    get dkey() { return dkey; },
    get pad() { return pad; },
    get itemsOn() { return itemsOn; },
    get EVK() { return EVK; },
    get ageDays() { return ageDays; },
    get addDays() { return addDays; },
    get evDay() { return evDay; },
    get milestones() { return milestones; },
    get VAX() { return VAX; },
    get vaxEvent() { return vaxEvent; },
    get vaxDate() { return vaxDate; },
    get WD() { return WD; },
    get fmtDate() { return fmtDate; },
    get ageLabel() { return ageLabel; },
    get calItemM() { return calItemM; },
    get todoBadge() { return todoBadge; },
    get canEditEv() { return canEditEv; },
    get dLabel() { return dLabel; },
    get calVaxM() { return calVaxM; },
    get isParent() { return isParent; },
    get isGod() { return isGod; },
    get HRK() { return HRK; } })); }
function calModel(...a) { return CAL_M().calModel(...a); }
// (← 00-core.js)
// 서류 묶음: 주소 받기 / 누르면 크게 보기(사진) 또는 열기(PDF)
const HD_ACT = {
  sign: p => signPhoto(p),
  openDoc: async (files, i, urls) => { const f = files[i]; if (!f) return; if (f.type === 'pdf') return openHealthFiles([f]);
    const list = []; for (let j = 0; j < files.length; j++) { const x = files[j]; if (x.type === 'pdf') continue; const u = (urls && urls[x.path]) || (await signPhoto(x.path)); if (u) list.push({ src: u, name: x.name || 'gia', video: false, _i: j }); }
    if (!list.length) return toast('서류를 불러오지 못했어요');
    openViewer(list, { idx: Math.max(0, list.findIndex(x => x._i === i)) }); } };
// (← 00-core.js)
const CAL_ACT = {
  setView: (v, top) => { S.calView = v; renderCalTab(); updateAddBtn(); if (top) mainTop(); },
  month: d => { S.calYM = addMonths(S.calYM + '-01', d).slice(0, 7); renderCalTab(); },
  today: () => { S.calSel = dkey(new Date()); S.calYM = S.calSel.slice(0, 7); renderCalTab(); },
  select: k => { S.calSel = k; renderCalTab(); },
  addEvent: k => openEventForm({ date: k }), addTodo: () => openTodoForm(), addVx: key => openEventForm({ vx: VAX.find(v => v.key === key) }),
  detail: id => { const ev = evById(id); if (ev) openEventDetail(ev); },
  todoDone: async (id, v) => { const { error } = await DB.babyEvents.updateById(
    v ? { done: true, done_at: new Date().toISOString() } : { done: false, done_at: null },
    id
  );
    if (error) { toast('처리 실패: ' + error.message); return false; } toast(v ? '할 일 완료! 👏' : '다시 할 일로 옮겼어요'); await loadEvents(); return true; },
  todoDel: async id => { if (!await ask('이 완료 항목을 삭제할까요?', { ok: '삭제', bad: true })) return; const { error } = await DB.babyEvents.deleteById(id); if (error) return toast('삭제 실패: ' + error.message); await loadEvents(); },
  healthAdd: () => openHealthAdd(),
  healthOpen: (t, id) => { const recs = S.health || [];
    if (t === 'ev') { const ev = evById(id); if (!ev) return; const docs = recs.filter(r => r.event_id === ev.id), d = docs.find(x => (x.files || []).length) || docs[0], k = EVK[ev.kind] || EVK.etc;
      return openHealthDetail({ icon: k.i, title: ev.title, sub: `${k.n} · ${fmtDate(evDay(ev))}`, memo: docs.map(x => x.memo).filter(Boolean).join('\n'), files: docs.flatMap(x => Array.isArray(x.files) ? x.files : []),
        canEdit: isParent() || isGod() || (S.me && (S.me.chon ?? 99) <= 2), onAdd: () => d ? openHealthAdd({ rec: d }) : openHealthAdd({ event: ev }) }); }
    const rr = recs.find(x => x.id === id); if (!rr) return; const k = HRK[rr.kind] || HRK.etc, canAdd = isParent() || isGod() || (S.me && (S.me.chon ?? 99) <= 2);
    openHealthDetail({ icon: k.i, title: rr.title, sub: `${k.n}${rr.record_date ? ' · ' + fmtDate(rr.record_date) : ''}`, memo: rr.memo, files: Array.isArray(rr.files) ? rr.files : [],
      canEdit: canAdd && (isMyUid(rr.created_by) || isParent() || isGod()), onAdd: () => openHealthAdd({ rec: rr }) }); },
  healthEdit: (t, id) => { const recs = S.health || [];
    if (t === 'ev') { const ev = evById(id); const d = recs.find(r => r.event_id === id); return d ? openHealthAdd({ rec: d }) : openHealthAdd({ event: ev }); }
    const rr = recs.find(x => x.id === id); if (rr && (isMyUid(rr.created_by) || isParent() || isGod())) openHealthAdd({ rec: rr }); },
};
// (← 03-boot.js)
// 알림 받을 사람: 모두 / 나만 / 엄마·아빠 / n촌까지 / 사람 선택
function otherPhonesAll() {
    return [S.me.phone, ...otherPhones()];
}
// (← 04-family.js)
function scopeShort(e) {
    return e.notify_scope === 'me' ? '나만' : e.notify_scope === 'parents' ? '엄마·아빠' : e.notify_scope === 'chon' ? `${visShort(e.notify_chon)}까지`
      : e.notify_scope === 'people' ? `${(e.notify_phones || []).length}명` : '모두';
}
// (← 04c-media.js)
// (← 05-feed.js)
async function uploadHealthFiles(pend, onStep) {
  const out = [];
  for (let i = 0; i < pend.length; i++) {
    const p = pend[i]; onStep && onStep(i + 1, pend.length);
    if (p.type === 'pdf') {
      const path = `${S.me.user_id}/health/${crypto.randomUUID()}.pdf`;
      await uploadResumable(path, p.file, 'application/pdf');
      out.push({ path, name: p.name, type: 'pdf' });
    } else {
      const { blob } = await compress(p.file, 2048, 0.9);
      const path = `${S.me.user_id}/health/${crypto.randomUUID()}.jpg`;
      const { error } = await DB.storage.upload(path, blob);
      if (error) throw error;
      out.push({ path, name: p.name, type: 'image' });
    }
  }
  return out;
}
// (← 04c-media.js)
// (← 05-feed.js)
async function signPhoto(path, ttl = 6 * 3600) { try { const { data } = await DB.storage.createSignedUrl(path, ttl); return data?.signedUrl || ''; } catch (_) { return ''; } }
// (← 04f-daydata.js)
// (← 09-calendar.js)
function evDay(e) {
    return dkey(e.starts_at);
}
// (← 04f-daydata.js)
// (← 09-calendar.js)
function evById(id) {
    return (S.events || []).find(x => String(x.id) === String(id));
}
// (← 10-push.js)
function todoBadge(t) {
    return (t.vis_chon ?? 99) !== 99 || t.vis_side ? cmtBadge(t.vis_chon, t.vis_side) : null;
}
// (← 10-push.js)
function notifyWho(sc) {
  const people = {}; Object.values(S.members).forEach(m => { people[m.phone] ||= m; });
  const fr = m => m.role !== 'parent' && (m.chon ?? 99) >= 99;   // 친구에게는 일정 알림이 안 감(서버와 같게)
  return Object.values(people).filter(m => m.phone !== S.me.phone && fr(m) ? false : sc.notify_scope === 'me' ? m.phone === S.me.phone : sc.notify_scope === 'parents' ? m.role === 'parent'
    : sc.notify_scope === 'chon' ? (m.role === 'parent' || m.chon <= sc.notify_chon) : sc.notify_scope === 'people' ? sc.notify_phones.includes(m.phone) : true)
    .map(m => m.phone === S.me.phone ? '나' : (m.nickname || '가족'));
}
