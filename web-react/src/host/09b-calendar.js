/* 캘린더: 화면·일정 창 */
function calItemM(x) {
  if (x.type === 'ms') return { type: 'ms', i: x.m.i, text: `${shortName()} ${x.m.t}` };
  if (x.type === 'vx') return { type: 'vx', key: x.v.key, ic: x.v.kind === 'checkup' ? '🩺' : '💉', t: x.v.t, note: x.v.note || '' };
  const e = x.e,
    k = EVK[e.kind] || EVK.etc;
  const rm = e.remind_min == null ? '' : ` · 🔔 ${remindLabel(e.remind_min, e.all_day)}`;
  return {
    type: 'ev',
    id: e.id,
    done: !!e.done,
    i: k.i,
    bg: k.c + '2e',
    title: e.title,
    pre: `${e.all_day ? '종일' : fmtTime(e.starts_at)}${rm}${e.remind_min != null && e.notify_scope !== 'all' ? ' · ' + scopeShort(e) : ''}`,
    badge: (e.vis_chon ?? 99) !== 99 || e.vis_side ? cmtBadge(e.vis_chon, e.vis_side) : null,
    post: `${e.memo ? ' · ' + e.memo : ''} · ${nameOf(e.created_by)}`,
  };
}
function calVaxM(now) {
  if (!S.fam.baby_birth) return { noBirth: true, due: S.fam.due_date ? fmtDate(String(S.fam.due_date).slice(0, 10)) : null };
  const b = S.fam.baby_birth,
    days = Math.round((parseKey(now) - parseKey(b)) / 864e5);
  let mo = 0;
  while (addMonths(b, mo + 1) <= now) mo++;
  const dIn = Math.round((parseKey(now) - parseKey(addMonths(b, mo))) / 864e5);
  const soon = addDays(now, 90);
  const left = k => {
    const n = Math.round((parseKey(k) - parseKey(now)) / 864e5);
    return n <= 0 ? '오늘까지' : `${n}일 남음`;
  };
  const rows = VAX.map(v => {
    const e = vaxEvent(v),
      st = vaxDate(v),
      en = vaxEnd(v);
    const done = e && (e.done || evDay(e) < now),
      plan = e && !done;
    const grp = done ? 'done' : plan ? 'plan' : st <= now && now <= en ? 'now' : en < now ? 'miss' : st <= soon ? 'soon' : 'later';
    const when = e
      ? fmtDate(evDay(e))
      : grp === 'now'
        ? `~ ${fmtDate(en)} · ${left(en)}`
        : grp === 'soon'
          ? `${fmtDate(st)}부터`
          : `${fmtDate(st)} ~ ${fmtDate(en)}`;
    return {
      key: v.key,
      evId: e ? e.id : null,
      grp,
      ic: v.kind === 'checkup' ? '🩺' : '💉',
      t: v.t,
      note: v.note || '',
      when,
      info: v.info && (grp === 'now' || grp === 'soon' || grp === 'plan') ? v.info : null,
      planSoon: grp === 'plan' && st <= soon,
    };
  });
  return {
    name: shortName(),
    age:
      days < 0
        ? { main: `출생 ${-days}일 전` }
        : days < 31
          ? { main: `생후 ${days}일` }
          : { main: `생후 ${mo}개월${dIn ? ` ${dIn}일` : ''}`, small: `(${days}일)` },
    rows,
  };
}

function renderCalR() {
  GiaReact.live(document.getElementById('calSlot'), 'calTab', { topic: 'cal', get: calModel, isOn: () => S.tab === 'cal' }, CAL_ACT);
}
// 일정 추가·수정 시트 (Calendar.jsx EventForm)
function openEventFormR({ e, editing, day, time, allDay, kind, rmin, vx }) {
  if (editing && !canEditEv(e)) {
    const k = EVK[e.kind] || EVK.etc;
    return openReactSheet(
      'calEvent',
      {
        key: 'ef' + Date.now(),
        ro: true,
        icon: k.i,
        title: e.title,
        when: `${fmtDate(day)} ${e.all_day ? '종일' : fmtTime(e.starts_at)}`,
        memo: e.memo || '',
        owner: nameOf(e.created_by),
      },
      {},
    );
  }
  const scopes = [
    ['all', '👨‍👩‍👧 가족 모두'],
    ['me', '🙋 나만'],
    ['parents', '👑 엄마·아빠만'],
    ...[1, 2].map(c => ['chon:' + c, `${CHON[c].n}까지 (${CHON[c].who})`]),
    ['people', '✅ 사람 직접 선택…'],
  ];
  const cur = e.notify_scope === 'chon' ? 'chon:' + e.notify_chon : e.notify_scope || 'all';
  const phones = otherPhonesAll();
  const people = phones.map(p => {
    const mm = personByPhone(p);
    return {
      phone: p,
      uid: mm.user_id,
      url: avUrl(mm.user_id) || '',
      avName: nameOf(mm.user_id),
      name: mm.nickname || '가족',
      me: p === S.me.phone,
      chon: CHON[mm.chon ?? 99]?.n || '',
    };
  });
  const readScope = (v, picked) =>
    v.startsWith('chon:')
      ? { notify_scope: 'chon', notify_chon: +v.slice(5), notify_phones: [] }
      : v === 'people'
        ? { notify_scope: 'people', notify_chon: null, notify_phones: phones.filter(p => picked.includes(p)) }
        : { notify_scope: v, notify_chon: null, notify_phones: [] };
  openReactSheet(
    'calEvent',
    {
      key: 'ef' + Date.now(),
      editing,
      title: e.title || vx?.t || '',
      kind,
      kinds: Object.entries(EVK).map(([k, v]) => ({ k, i: v.i, n: v.n })),
      day,
      time,
      allDay: !!allDay,
      remind0: REMINDS.some(r => r[0] === rmin) ? String(rmin ?? '') : '',
      reminds: REMINDS,
      scope: scopes.some(o => o[0] === cur) ? cur : 'all',
      scopes,
      people,
      picked: e.notify_phones || [S.me.phone],
      memo: e.memo || (vx?.note ? '권장 시기: ' + vx.note : ''),
      done: !!e.done,
      vis: { max: e.vis_chon ?? 99, side: e.vis_side || null },
      visEnv: VIS_ENV,
    },
    {
      readScope,
      visWho: (mx, sd) => (mx === -1 ? '나만 볼 수 있어요 (다른 가족에게 숨김)' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`),
      hint: (v, all, sc) => {
        const who = notifyWho(sc);
        return v === '' ? '알림 없이 캘린더에만 표시돼요.' : `🔔 ${remindLabel(+v, all)}에 알림 → ${who.length ? who.join(', ') : '아무도 없음'}`;
      },
      save: async f => {
        const d = f.day || day;
        const sd = fromLocalInput(`${d}T${f.allDay ? '09:00' : f.time || '10:00'}`);
        if (!okDate(sd)) return '날짜를 확인해 주세요.';
        const starts_at = sd.toISOString();
        const row = {
          title: f.title,
          kind: f.kind,
          starts_at,
          all_day: f.allDay,
          remind_min: f.remind === '' ? null : +f.remind,
          ...f.scope,
          vis_chon: f.vis_chon,
          vis_side: f.vis_side,
          memo: f.memo,
        };
        if (editing) row.done = f.done;
        else if (vx) row.ref = vx.key;
        const { error } = await (editing ? DB.babyEvents.updateById(row, e.id) : DB.babyEvents.insert(row));
        if (error) return '저장 실패: ' + error.message;
        closeModal();
        S.calSel = d;
        S.calYM = d.slice(0, 7);
        await loadEvents();
        toast(editing ? '일정을 수정했어요' : '일정을 추가했어요');
        if (row.remind_min != null && !(await pushActive()))
          setTimeout(() => toast('🔔 알림을 받으려면 위쪽 종 아이콘에서 알림을 켜주세요', 4000), 1200);
        return null;
      },
      del: async () => {
        if (!(await ask('이 일정을 삭제할까요?', { ok: '삭제', bad: true }))) return;
        const { error } = await DB.babyEvents.deleteById(e.id);
        if (error) return toast('삭제 실패: ' + error.message);
        closeModal();
        await loadEvents();
        toast('일정을 삭제했어요');
      },
    },
  );
}
function renderCalTab() {
  if (!$('#p-cal') || !S.me) return;
  S.calView ||= 'cal';
  if (S.calView === 'health' && S.health == null) loadHealth();
  return renderCalR();
}
function dLabel(k) {
  const t = dkey(new Date()),
    diff = Math.round((parseKey(k) - parseKey(t)) / 864e5);
  return `${fmtDate(k)} · ${diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === 2 ? '모레' : `D-${diff}`}`;
}

function remindLabel(m, allDay) {
  return allDay
    ? m === 0
      ? '당일 오전 9시'
      : m === 1440
        ? '전날 오전 9시'
        : m === 2880
          ? '이틀 전 오전 9시'
          : m === 10080
            ? '일주일 전 오전 9시'
            : REMINDS.find(r => r[0] === m)?.[1] || ''
    : REMINDS.find(r => r[0] === m)?.[1] || `${m}분 전`;
}

function openTodoForm(todo) {
  const t = todo || {},
    editing = !!todo,
    vv = t.vis_chon ?? 99;
  return openReactSheet(
    'calTodo',
    { key: 'td' + Date.now(), editing, title: t.title || '', memo: t.memo || '', vis: { max: vv, side: t.vis_side || null }, visEnv: VIS_ENV },
    {
      who: (mx, sd) => (mx === -1 ? '나만 볼 수 있어요' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`),
      save: async r => {
        const row = {
          title: r.title,
          kind: 'todo',
          all_day: true,
          starts_at: editing ? t.starts_at : new Date().toISOString(),
          memo: r.memo,
          vis_chon: r.vis_chon,
          vis_side: r.vis_side,
          remind_min: null,
          notify_scope: 'all',
        };
        if (editing) row.done = t.done;
        const { error } = await (editing ? DB.babyEvents.updateById(row, t.id) : DB.babyEvents.insert(row));
        if (error) return '저장 실패: ' + error.message;
        closeModal();
        await loadEvents();
        toast(editing ? '수정했어요' : '할 일을 추가했어요');
        return null;
      },
      del: async () => {
        if (!(await ask('이 할 일을 삭제할까요?', { ok: '삭제', bad: true }))) return;
        const { error } = await DB.babyEvents.deleteById(t.id);
        if (error) return toast('삭제 실패: ' + error.message);
        closeModal();
        await loadEvents();
      },
    },
  );
}
function openEventDetail(ev) {
  if (!ev) return;
  const isTodo = ev.kind === 'todo',
    k = EVK[ev.kind] || EVK.etc;
  const when = isTodo
    ? `등록 ${fmtDate(dkey(ev.created_at))}`
    : ev.all_day
      ? `${fmtDate(evDay(ev))} · 종일`
      : `${fmtDate(evDay(ev))} · ${fmtTime(ev.starts_at)}`;
  const rows = [['📅', isTodo ? '등록일' : '일시', esc(when)]];
  if (!isTodo && ev.remind_min != null)
    rows.push(['🔔', '알림', esc(remindLabel(ev.remind_min, ev.all_day) + (ev.notify_scope !== 'all' ? ' · ' + scopeShort(ev) : ''))]);
  rows.push(['👁️', '공개 범위', esc((ev.vis_chon ?? 99) !== 99 || ev.vis_side ? whoCanSee(ev.vis_chon, ev.vis_side).join(', ') : '가족 모두')]);
  if (ev.memo) rows.push(['📝', '메모', esc(ev.memo)]);
  rows.push(['🙋', '만든 사람', esc(nameOf(ev.created_by))]);
  if (isTodo) rows.push(['✅', '상태', ev.done ? `완료${ev.done_at ? ' · ' + fmtDate(dkey(ev.done_at)) : ''}` : '진행 중']);
  else if (ev.done) rows.push(['✅', '상태', '완료']);
  const canEdit = canEditEv(ev);
  {
    // React 상세 시트 (Calendar.jsx EventDetail)
    const rr = [['📅', isTodo ? '등록일' : '일시', when]];
    if (!isTodo && ev.remind_min != null)
      rr.push(['🔔', '알림', remindLabel(ev.remind_min, ev.all_day) + (ev.notify_scope !== 'all' ? ' · ' + scopeShort(ev) : '')]);
    rr.push(['👁️', '공개 범위', (ev.vis_chon ?? 99) !== 99 || ev.vis_side ? whoCanSee(ev.vis_chon, ev.vis_side).join(', ') : '가족 모두']);
    if (ev.memo) rr.push(['📝', '메모', ev.memo]);
    rr.push(['🙋', '만든 사람', nameOf(ev.created_by)]);
    if (isTodo) rr.push(['✅', '상태', ev.done ? `완료${ev.done_at ? ' · ' + fmtDate(dkey(ev.done_at)) : ''}` : '진행 중']);
    else if (ev.done) rr.push(['✅', '상태', '완료']);
    let docs = null;
    return openReactSheet(
      'calDetail',
      {
        key: 'ed' + ev.id + Date.now(),
        icon: k.i,
        kindName: k.n || '일정',
        color: k.c,
        title: ev.title,
        done: !!ev.done,
        rows: rr.map(([ic, l, v]) => ({ ic, l, v })),
        canEdit,
        hasDocs: ['vaccine', 'checkup', 'hospital'].includes(ev.kind),
        doneLabel: ev.done ? '↩️ ' + (isTodo ? '다시 할 일로' : '완료 취소') : isTodo ? '✅ 완료' : '✅ 완료로 표시',
      },
      {
        toggleDone: async () => {
          const nd = !ev.done;
          const { error } = await DB.babyEvents.updateById({ done: nd, done_at: nd ? new Date().toISOString() : null }, ev.id);
          if (error) return toast('처리 실패: ' + error.message);
          closeModal();
          toast(nd ? (isTodo ? '할 일 완료! 👏' : '완료로 표시했어요') : '다시 예정으로 바꿨어요');
          await loadEvents();
        },
        edit: () => {
          closeModal();
          isTodo ? openTodoForm(ev) : openEventForm({ ev });
        },
        del: async () => {
          if (!(await ask('이 일정을 삭제할까요?', { ok: '삭제', bad: true }))) return;
          const { error } = await DB.babyEvents.deleteById(ev.id);
          if (error) return toast('삭제 실패: ' + error.message);
          closeModal();
          toast('삭제했어요');
          await loadEvents();
        },
        loadDocs: async () => {
          try {
            const { data } = await DB.healthRecords.selectByEventId(ev.id);
            docs = data || [];
            return docs.flatMap(d =>
              (Array.isArray(d.files) ? d.files : []).map(f => ({ ...f, _d: d, canDel: !isGod() && (isParent() || isMyUid(d.created_by)) })),
            );
          } catch (_) {
            return null;
          }
        },
        delDoc: async r => {
          if (!r || !r.canDel || !(await ask('이 서류를 삭제할까요?', { ok: '삭제', bad: true }))) return false;
          const d = r._d,
            next = (d.files || []).filter(f => f.path !== r.path);
          const { error } = await DB.healthRecords.updateById({ files: next }, d.id);
          if (error) {
            toast('삭제 실패: ' + error.message);
            return false;
          }
          d.files = next;
          removeUnshared([r.path]); // 다른 데서 안 쓰는 파일만 지움
          toast('서류를 삭제했어요');
          loadHealth && loadHealth();
          return true;
        },
        addDoc: () => {
          closeModal();
          const d = docs && (docs.find(x => (x.files || []).length) || docs[0]);
          d ? openHealthAdd({ rec: d }) : openHealthAdd({ event: ev });
        },
        ...HD_ACT,
      },
    );
  }
}
function openEventForm({ ev, date, vx } = {}) {
  const e = ev || {},
    editing = !!ev;
  const day = editing ? evDay(e) : vx ? vaxDate(vx) : date || S.calSel;
  const time = editing && !e.all_day ? toLocalInput(e.starts_at).slice(11, 16) : '10:00';
  const allDay = editing ? e.all_day : !!vx;
  const kind = e.kind || (vx ? vx.kind || 'vaccine' : 'etc');
  const rmin = editing ? e.remind_min : vx ? 1440 : 60;
  return openEventFormR({ e, editing, day, time, allDay, kind, rmin, vx });
}

// 캘린더 일정 알림 → 캘린더 탭 열고 그 날짜·일정으로
function goToCalEvent(id) {
  setTab('cal');
  const ev = (S.events || []).find(e => String(e.id) === String(id));
  if (ev) {
    S.calSel = evDay(ev);
    S.calYM = S.calSel.slice(0, 7);
  }
  CAL_HL = { id, n: (CAL_HL ? CAL_HL.n : 0) + 1 };
  renderCalTab();
  return;
}

/* 화면 계산 cal → src/models/cal.js (처음 쓸 때 한 번 만듦) */
var _CAL_M = null; // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function CAL_M() {
  return (
    _CAL_M ||
    (_CAL_M = GiaReact.models.createCal({
      get S() {
        return S;
      },
      get _calRev() {
        return _calRev;
      },
      set _calRev(v) {
        _calRev = v;
      },
      get CAL_HL() {
        return CAL_HL;
      },
      set CAL_HL(v) {
        CAL_HL = v;
      },
      get dkey() {
        return dkey;
      },
      get pad() {
        return pad;
      },
      get itemsOn() {
        return itemsOn;
      },
      get EVK() {
        return EVK;
      },
      get ageDays() {
        return ageDays;
      },
      get addDays() {
        return addDays;
      },
      get evDay() {
        return evDay;
      },
      get milestones() {
        return milestones;
      },
      get VAX() {
        return VAX;
      },
      get vaxEvent() {
        return vaxEvent;
      },
      get vaxDate() {
        return vaxDate;
      },
      get WD() {
        return WD;
      },
      get fmtDate() {
        return fmtDate;
      },
      get ageLabel() {
        return ageLabel;
      },
      get calItemM() {
        return calItemM;
      },
      get todoBadge() {
        return todoBadge;
      },
      get canEditEv() {
        return canEditEv;
      },
      get dLabel() {
        return dLabel;
      },
      get calVaxM() {
        return calVaxM;
      },
      get isParent() {
        return isParent;
      },
      get isGod() {
        return isGod;
      },
      get HRK() {
        return HRK;
      },
    }))
  );
}
function calModel(...a) {
  return CAL_M().calModel(...a);
}
// (← 00-core.js)
// 서류 묶음: 주소 받기 / 누르면 크게 보기(사진) 또는 열기(PDF)
const HD_ACT = {
  sign: p => signPhoto(p),
  openDoc: async (files, i, urls) => {
    const f = files[i];
    if (!f) return;
    if (f.type === 'pdf') return openHealthFiles([f]);
    const list = [];
    for (let j = 0; j < files.length; j++) {
      const x = files[j];
      if (x.type === 'pdf') continue;
      const u = (urls && urls[x.path]) || (await signPhoto(x.path));
      if (u) list.push({ src: u, name: x.name || 'gia', video: false, _i: j });
    }
    if (!list.length) return toast('서류를 불러오지 못했어요');
    openViewer(list, {
      idx: Math.max(
        0,
        list.findIndex(x => x._i === i),
      ),
    });
  },
};
// (← 00-core.js)
const CAL_ACT = {
  setView: (v, top) => {
    S.calView = v;
    renderCalTab();
    updateAddBtn();
    if (top) mainTop();
  },
  month: d => {
    S.calYM = addMonths(S.calYM + '-01', d).slice(0, 7);
    renderCalTab();
  },
  today: () => {
    S.calSel = dkey(new Date());
    S.calYM = S.calSel.slice(0, 7);
    renderCalTab();
  },
  select: k => {
    S.calSel = k;
    renderCalTab();
  },
  addEvent: k => openEventForm({ date: k }),
  addTodo: () => openTodoForm(),
  addVx: key => openEventForm({ vx: VAX.find(v => v.key === key) }),
  detail: id => {
    const ev = evById(id);
    if (ev) openEventDetail(ev);
  },
  todoDone: async (id, v) => {
    const { error } = await DB.babyEvents.updateById(v ? { done: true, done_at: new Date().toISOString() } : { done: false, done_at: null }, id);
    if (error) {
      toast('처리 실패: ' + error.message);
      return false;
    }
    toast(v ? '할 일 완료! 👏' : '다시 할 일로 옮겼어요');
    await loadEvents();
    return true;
  },
  todoDel: async id => {
    if (!(await ask('이 완료 항목을 삭제할까요?', { ok: '삭제', bad: true }))) return;
    const { error } = await DB.babyEvents.deleteById(id);
    if (error) return toast('삭제 실패: ' + error.message);
    await loadEvents();
  },
  healthAdd: () => openHealthAdd(),
  healthOpen: (t, id) => {
    const recs = S.health || [];
    if (t === 'ev') {
      const ev = evById(id);
      if (!ev) return;
      const docs = recs.filter(r => r.event_id === ev.id),
        d = docs.find(x => (x.files || []).length) || docs[0],
        k = EVK[ev.kind] || EVK.etc;
      return openHealthDetail({
        icon: k.i,
        title: ev.title,
        sub: `${k.n} · ${fmtDate(evDay(ev))}`,
        memo: docs
          .map(x => x.memo)
          .filter(Boolean)
          .join('\n'),
        files: docs.flatMap(x => (Array.isArray(x.files) ? x.files : [])),
        canEdit: isParent() || isGod() || (S.me && (S.me.chon ?? 99) <= 2),
        onAdd: () => (d ? openHealthAdd({ rec: d }) : openHealthAdd({ event: ev })),
      });
    }
    const rr = recs.find(x => x.id === id);
    if (!rr) return;
    const k = HRK[rr.kind] || HRK.etc,
      canAdd = isParent() || isGod() || (S.me && (S.me.chon ?? 99) <= 2);
    openHealthDetail({
      icon: k.i,
      title: rr.title,
      sub: `${k.n}${rr.record_date ? ' · ' + fmtDate(rr.record_date) : ''}`,
      memo: rr.memo,
      files: Array.isArray(rr.files) ? rr.files : [],
      canEdit: canAdd && (isMyUid(rr.created_by) || isParent() || isGod()),
      onAdd: () => openHealthAdd({ rec: rr }),
    });
  },
  healthEdit: (t, id) => {
    const recs = S.health || [];
    if (t === 'ev') {
      const ev = evById(id);
      const d = recs.find(r => r.event_id === id);
      return d ? openHealthAdd({ rec: d }) : openHealthAdd({ event: ev });
    }
    const rr = recs.find(x => x.id === id);
    if (rr && (isMyUid(rr.created_by) || isParent() || isGod())) openHealthAdd({ rec: rr });
  },
};
// (← 03-boot.js)
// 알림 받을 사람: 모두 / 나만 / 엄마·아빠 / n촌까지 / 사람 선택
function otherPhonesAll() {
  return [S.me.phone, ...otherPhones()];
}
// (← 04-family.js)
function scopeShort(e) {
  return e.notify_scope === 'me'
    ? '나만'
    : e.notify_scope === 'parents'
      ? '엄마·아빠'
      : e.notify_scope === 'chon'
        ? `${visShort(e.notify_chon)}까지`
        : e.notify_scope === 'people'
          ? `${(e.notify_phones || []).length}명`
          : '모두';
}
// (← 04c-media.js)
// (← 05-feed.js)
async function uploadHealthFiles(pend, onStep) {
  const out = [];
  for (let i = 0; i < pend.length; i++) {
    const p = pend[i];
    onStep && onStep(i + 1, pend.length);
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
async function signPhoto(path, ttl = 6 * 3600) {
  try {
    const { data } = await DB.storage.createSignedUrl(path, ttl);
    return data?.signedUrl || '';
  } catch (_) {
    return '';
  }
}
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
  const people = {};
  Object.values(S.members).forEach(m => {
    people[m.phone] ||= m;
  });
  const fr = m => m.role !== 'parent' && (m.chon ?? 99) >= 99; // 친구에게는 일정 알림이 안 감(서버와 같게)
  return Object.values(people)
    .filter(m =>
      m.phone !== S.me.phone && fr(m)
        ? false
        : sc.notify_scope === 'me'
          ? m.phone === S.me.phone
          : sc.notify_scope === 'parents'
            ? m.role === 'parent'
            : sc.notify_scope === 'chon'
              ? m.role === 'parent' || m.chon <= sc.notify_chon
              : sc.notify_scope === 'people'
                ? sc.notify_phones.includes(m.phone)
                : true,
    )
    .map(m => (m.phone === S.me.phone ? '나' : m.nickname || '가족'));
}
