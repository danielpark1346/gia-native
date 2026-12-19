/* 캘린더 (일정·할 일·건강 기록) */
function toLocalInput(t) { const d = _k(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; }

function fromLocalInput(v) {
    return new Date((String(v).length <= 16 ? v + ':00' : v) + '+09:00');
} // datetime-local(사용자가 KST로 입력) → 시각

function canEdit(p) {
    return isParent() || p.created_by === S.me.user_id || (S.members[p.created_by]?.phone && S.members[p.created_by].phone === S.me.phone);
}

function renderCal() {
  const [y, m] = S.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
  const byDay = {};
  S.posts.forEach(p => { (byDay[p.taken_on] ||= []).push(p); });
  let cells = WD.split('').map(w => `<div class="wd">${w}</div>`).join('');
  for (let i = 0; i < first.getDay(); i++) cells += '<div class="d blank"></div>';
  const today = dkey(new Date());
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m)}-${pad(d)}`; const ps = byDay[k];
    const ph = ps?.flatMap(p => p.post_photos).find(x => thumbOf(x));
    const n = ps ? ps.reduce((a, p) => a + p.post_photos.length, 0) : 0;
    cells += `<div class="d ${ps ? 'has' : ''} ${k === today ? 'today' : ''}" data-k="${k}" ${n ? `data-n="${n}개"` : ''}
      style="${ph ? `background-image:linear-gradient(rgba(0,0,0,.15),rgba(0,0,0,.25)),url('${thumbOf(ph)}')` : ''}">${d}</div>`;
  }
  $('#calBox').innerHTML = `<div class="sheet-h"><h3>📅 날짜로 보기</h3><button data-close>✕</button></div>
    <div class="cal-h"><button id="cPrev">‹</button><b>${y}년 ${m}월</b><button id="cNext">›</button></div>
    <div class="cal">${cells}</div><p class="muted" style="text-align:center">사진·영상이 있는 날을 누르면 그 날로 이동해요</p>`;
  $$('[data-close]', $('#calBox')).forEach(b => b.onclick = closeModal);
  $('#cPrev').onclick = () => { S.calMonth = dkey(new Date(y, m - 2, 1)).slice(0, 7); renderCal(); };
  $('#cNext').onclick = () => { S.calMonth = dkey(new Date(y, m, 1)).slice(0, 7); renderCal(); };
  $$('.cal .d.has').forEach(c => c.onclick = () => { closeModal(); setTab('album'); S.albumFilter = 'all'; renderAlbum();
    document.getElementById('d-' + c.dataset.k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}

function canEditEv(ev) {
    return isParent() || isMyUid(ev.created_by);
}

function devFilterEvents(rows) {
    return (!S.dev || isGod()) ? (rows || []) : (rows || []).filter(e => (e.vis_chon ?? 99) >= 0 && S.dev.chon <= (e.vis_chon ?? 99) && devSideOK(e.vis_side));
}

async function loadEvents() { const { data } = await sb.from('baby_events').select('*').order('starts_at'); S.events = devFilterEvents(data); renderCalTab(); }
function milestones() {
  const b = S.fam.baby_birth; if (!b) return [];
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

function evDay(e) {
    return dkey(e.starts_at);
}

function itemsOn(k) {
  const ev = S.events.filter(e => evDay(e) === k && e.kind !== 'todo').map(e => ({ type: 'ev', e }));
  const ms = milestones().filter(m => m.k === k).map(m => ({ type: 'ms', m }));
  const vx = S.fam.baby_birth ? VAX.filter(v => !vaxEvent(v) && vaxDate(v) === k).map(v => ({ type: 'vx', v })) : [];
  return [...ms, ...ev, ...vx];
}
async function loadHealth() {
  try { const { data } = await sb.from('health_records').select('*').order('record_date', { ascending:false, nullsFirst:false }).order('created_at', { ascending:false });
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
  let pend = [];const existing = (Array.isArray(r.files) ? r.files : []).slice();
  return openReactSheet('healthAdd', { key: 'ha' + Date.now(), editing: !!r.id, title: title0, kind: kind0, date: date0, files: existing, memo: r.memo || '',
      kinds: Object.entries(HRK).map(([k, v]) => ({ k, i: v.i, n: v.n })), vis: { max: r.max_chon ?? 99, side: r.vis_side || null }, visEnv: VIS_ENV }, {
    toast: t => toast(t),
    save: async (f, step) => { try {
        const up = await uploadHealthFiles(f.pend, (i, n) => step(i, n)); step(0);
        const row = { title: f.title, kind: f.kind, record_date: f.date, files: [...f.existing, ...up], memo: f.memo,
          max_chon: f.vis_chon ?? 99, vis_side: f.vis_side || null, baby_id: S.babyId || null };
        if (ev) row.event_id = ev.id;
        if (r.id) { const { error } = await sb.from('health_records').update(row).eq('id', r.id); if (error) throw error; }
        else { row.family_id = VFAM || ACTIVE_FAM || S.me.family_id; const { error } = await sb.from('health_records').insert(row); if (error) throw error; }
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
  if (!S.fam.baby_birth) return { noBirth: true };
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
  return { name: shortName(), age: days < 31 ? { main: `생후 ${days}일` } : { main: `생후 ${mo}개월${dIn ? ` ${dIn}일` : ''}`, small: `(${days}일)` }, rows };
}
function calModel() {
  const view = S.calView || 'cal', m = { key: 'cal', rev: ++_calRev, view, hl: CAL_HL, cal: null, todo: null, health: null };
  if (view === 'cal') {
    const [y, mm] = S.calYM.split('-').map(Number);
    const first = new Date(y, mm - 1, 1), days = new Date(y, mm, 0).getDate(), today = dkey(new Date()), cells = [];
    for (let d = 1; d <= days; d++) { const k = `${y}-${pad(mm)}-${pad(d)}`, its = itemsOn(k), ms = its.find(x => x.type === 'ms' && x.m.big);
      cells.push({ k, d, today: k === today, sel: k === S.calSel, dow: new Date(y, mm - 1, d).getDay(), ms: ms ? ms.m.i : null,
        dots: its.filter(x => x.type !== 'ms').slice(0, 3).map(x => x.type === 'ev' ? { c: EVK[x.e.kind].c, faded: !!x.e.done } : { vx: 1 }) }); }
    const k = S.calSel, n = ageDays(k);
    const now = dkey(new Date()), until = addDays(now, 60), up = [];
    S.events.filter(e => e.kind !== 'todo' && evDay(e) >= now && evDay(e) <= until && !e.done).forEach(e => up.push({ k: evDay(e), type: 'ev', e }));
    milestones().filter(x => x.big && x.k >= now && x.k <= until).forEach(x => up.push({ k: x.k, type: 'ms', m: x }));
    if (S.fam.baby_birth) VAX.filter(v => !vaxEvent(v) && vaxDate(v) >= now && vaxDate(v) <= until).forEach(v => up.push({ k: vaxDate(v), type: 'vx', v }));
    up.sort((a, b) => a.k.localeCompare(b.k));
    m.cal = { label: `${y}년 ${mm}월`, wd: WD.split(''), blanks: first.getDay(), cells,
      day: { k, date: fmtDate(k), age: n != null && n >= 0 ? ageLabel(n) : null, items: itemsOn(k).map(calItemM),
        todos: S.events.filter(e => e.kind === 'todo' && !e.done).map(t => ({ id: t.id, title: t.title, memo: t.memo || '', badge: todoBadge(t) })),
        done: S.events.filter(e => e.kind === 'todo' && e.done).map(t => ({ id: t.id, title: t.title, canDel: canEditEv(t) })) },
      upcoming: up.map(x => ({ label: dLabel(x.k), item: calItemM(x) })), vax: calVaxM(now) };
  } else if (view === 'todo') {
    const sd = t => { const k = dkey(t); return `${+k.slice(5, 7)}/${+k.slice(8, 10)}`; };
    const all = [...S.events.filter(e => e.kind === 'todo')].sort((a, b) => (a.done - b.done) || (new Date(b.created_at) - new Date(a.created_at)));
    const row = t => ({ id: t.id, title: t.title, done: !!t.done, memo: t.memo || '', badge: todoBadge(t),
      sub: `등록 ${sd(t.created_at)}${t.done ? ` · 완료 ${t.done_at ? sd(t.done_at) : '✓'}` : ' · 진행 중'}` });
    m.todo = { open: all.filter(t => !t.done).map(row), done: all.filter(t => t.done).map(row) };
  } else {
    if (S.health == null) m.health = { loading: true };
    else {
      const canAdd = isParent() || isGod() || (S.me && (S.me.chon ?? 99) <= 2), recs = S.health || [], byEv = {};
      recs.forEach(r => { if (r.event_id) (byEv[r.event_id] ||= []).push(r); });
      const entries = [];
      (S.events || []).filter(e => ['vaccine', 'checkup', 'hospital'].includes(e.kind)).forEach(ev => { const k = EVK[ev.kind] || EVK.etc, nf = (byEv[ev.id] || []).flatMap(d => Array.isArray(d.files) ? d.files : []).length;
        entries.push({ date: evDay(ev), t: 'ev', id: ev.id, i: k.i, title: ev.title, sub: `${k.n} · ${fmtDate(evDay(ev))} · 서류 ${nf}개`, clip: nf > 0, canHold: canAdd }); });
      recs.filter(r => !r.event_id).forEach(r => { const k = HRK[r.kind] || HRK.etc, nf = (Array.isArray(r.files) ? r.files : []).length;
        entries.push({ date: r.record_date || dkey(r.created_at), t: 'rec', id: r.id, i: k.i, title: r.title, sub: `${k.n}${r.record_date ? ' · ' + fmtDate(r.record_date) : ''} · 서류 ${nf}개`, memo: r.memo || '', clip: nf > 0, canHold: canAdd }); });
      entries.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      m.health = { canAdd, entries };
    }
  }
  return m;
}

function evById(id) {
    return (S.events || []).find(x => String(x.id) === String(id));
}

function renderCalR() { const sl = document.getElementById('calSlot'); if (sl) GiaReact.openSheet(sl, 'calTab', calModel(), CAL_ACT); }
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
      const starts_at = fromLocalInput(`${d}T${f.allDay ? '09:00' : (f.time || '10:00')}`).toISOString();
      const row = { title: f.title, kind: f.kind, starts_at, all_day: f.allDay, remind_min: f.remind === '' ? null : +f.remind, ...f.scope, vis_chon: f.vis_chon, vis_side: f.vis_side, memo: f.memo };
      if (editing) row.done = f.done; else if (vx) row.ref = vx.key;
      const { error } = await (editing ? sb.from('baby_events').update(row).eq('id', e.id) : sb.from('baby_events').insert(row));
      if (error) return '저장 실패: ' + error.message;
      closeModal(); S.calSel = d; S.calYM = d.slice(0, 7); await loadEvents();
      toast(editing ? '일정을 수정했어요' : '일정을 추가했어요');
      if (row.remind_min != null && !(await pushActive())) setTimeout(() => toast('🔔 알림을 받으려면 위쪽 종 아이콘에서 알림을 켜주세요', 4000), 1200);
      return null; },
    del: async () => { if (!confirm('이 일정을 삭제할까요?')) return;
      const { error } = await sb.from('baby_events').delete().eq('id', e.id);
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
      const { error } = await (editing ? sb.from('baby_events').update(row).eq('id', t.id) : sb.from('baby_events').insert(row));
      if (error) return '저장 실패: ' + error.message;
      closeModal(); await loadEvents(); toast(editing ? '수정했어요' : '할 일을 추가했어요'); return null; },
    del: async () => { if (!confirm('이 할 일을 삭제할까요?')) return; await sb.from('baby_events').delete().eq('id', t.id); closeModal(); await loadEvents(); } });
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
      toggleDone: async () => { const nd = !ev.done; const { error } = await sb.from('baby_events').update({ done: nd, done_at: nd ? new Date().toISOString() : null }).eq('id', ev.id);
        if (error) return toast('처리 실패: ' + error.message); closeModal(); toast(nd ? (isTodo ? '할 일 완료! 👏' : '완료로 표시했어요') : '다시 예정으로 바꿨어요'); await loadEvents(); },
      edit: () => { closeModal(); isTodo ? openTodoForm(ev) : openEventForm({ ev }); },
      del: async () => { if (!confirm('정말 삭제할까요?')) return; await sb.from('baby_events').delete().eq('id', ev.id); closeModal(); toast('삭제했어요'); await loadEvents(); },
      loadDocs: async () => { try { const { data } = await sb.from('health_records').select('*').eq('event_id', ev.id).order('created_at'); docs = data || [];
          return docs.flatMap(d => (Array.isArray(d.files) ? d.files : []).map(f => ({ ...f, _d: d, canDel: !isGod() && (isParent() || isMyUid(d.created_by)) }))); } catch (_) { return null; } },
      delDoc: async r => { if (!r || !r.canDel || !confirm('이 서류를 삭제할까요?')) return false;
        const d = r._d, next = (d.files || []).filter(f => f.path !== r.path);
        const { error } = await sb.from('health_records').update({ files: next }).eq('id', d.id);
        if (error) { toast('삭제 실패: ' + error.message); return false; }
        d.files = next; try { await sb.storage.from('photos').remove([r.path]); } catch (_) {}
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
