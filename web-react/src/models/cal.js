// 화면 계산: cal — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.
 
export function createCal(deps) {
  const D = deps; // 바깥 이름: D.이름 (getter라 늘 지금 값)
  function calModel() {
    const view = D.S.calView || 'cal',
      m = { key: 'cal', rev: ++D._calRev, view, hl: D.CAL_HL, cal: null, todo: null, health: null };
    if (view === 'cal') {
      const [y, mm] = D.S.calYM.split('-').map(Number);
      const first = new Date(y, mm - 1, 1),
        days = new Date(y, mm, 0).getDate(),
        today = D.dkey(new Date()),
        cells = [];
      for (let d = 1; d <= days; d++) {
        const k = `${y}-${D.pad(mm)}-${D.pad(d)}`,
          its = D.itemsOn(k),
          ms = its.find(x => x.type === 'ms' && x.m.big);
        cells.push({
          k,
          d,
          today: k === today,
          sel: k === D.S.calSel,
          dow: new Date(y, mm - 1, d).getDay(),
          ms: ms ? ms.m.i : null,
          dots: its
            .filter(x => x.type !== 'ms')
            .slice(0, 3)
            .map(x => (x.type === 'ev' ? { c: D.EVK[x.e.kind].c, faded: !!x.e.done } : { vx: 1 })),
        });
      }
      const k = D.S.calSel,
        n = D.ageDays(k);
      const now = D.dkey(new Date()),
        until = D.addDays(now, 60),
        up = [];
      D.S.events
        .filter(e => e.kind !== 'todo' && D.evDay(e) >= now && D.evDay(e) <= until && !e.done)
        .forEach(e => up.push({ k: D.evDay(e), type: 'ev', e }));
      D.milestones()
        .filter(x => x.big && x.k >= now && x.k <= until)
        .forEach(x => up.push({ k: x.k, type: 'ms', m: x }));
      if (D.S.fam.baby_birth)
        D.VAX.filter(v => !D.vaxEvent(v) && D.vaxDate(v) >= now && D.vaxDate(v) <= until).forEach(v => up.push({ k: D.vaxDate(v), type: 'vx', v }));
      up.sort((a, b) => a.k.localeCompare(b.k));
      m.cal = {
        label: `${y}년 ${mm}월`,
        wd: D.WD.split(''),
        blanks: first.getDay(),
        cells,
        day: {
          k,
          date: D.fmtDate(k),
          age: n != null && n >= 0 ? D.ageLabel(n) : null,
          items: D.itemsOn(k).map(D.calItemM),
          todos: D.S.events
            .filter(e => e.kind === 'todo' && !e.done)
            .map(t => ({ id: t.id, title: t.title, memo: t.memo || '', badge: D.todoBadge(t) })),
          done: D.S.events.filter(e => e.kind === 'todo' && e.done).map(t => ({ id: t.id, title: t.title, canDel: D.canEditEv(t) })),
        },
        upcoming: up.map(x => ({ label: D.dLabel(x.k), item: D.calItemM(x) })),
        vax: D.calVaxM(now),
      };
    } else if (view === 'todo') {
      const sd = t => {
        const k = D.dkey(t);
        return `${+k.slice(5, 7)}/${+k.slice(8, 10)}`;
      };
      const all = [...D.S.events.filter(e => e.kind === 'todo')].sort((a, b) => a.done - b.done || new Date(b.created_at) - new Date(a.created_at));
      const row = t => ({
        id: t.id,
        title: t.title,
        done: !!t.done,
        memo: t.memo || '',
        badge: D.todoBadge(t),
        sub: `등록 ${sd(t.created_at)}${t.done ? ` · 완료 ${t.done_at ? sd(t.done_at) : '✓'}` : ' · 진행 중'}`,
      });
      m.todo = { open: all.filter(t => !t.done).map(row), done: all.filter(t => t.done).map(row) };
    } else {
      if (D.S.health == null) m.health = { loading: true };
      else {
        const canAdd = D.isParent() || D.isGod() || (D.S.me && (D.S.me.chon ?? 99) <= 2),
          recs = D.S.health || [],
          byEv = {};
        recs.forEach(r => {
          if (r.event_id) (byEv[r.event_id] ||= []).push(r);
        });
        const entries = [];
        (D.S.events || [])
          .filter(e => ['vaccine', 'checkup', 'hospital'].includes(e.kind))
          .forEach(ev => {
            const k = D.EVK[ev.kind] || D.EVK.etc,
              nf = (byEv[ev.id] || []).flatMap(d => (Array.isArray(d.files) ? d.files : [])).length;
            entries.push({
              date: D.evDay(ev),
              t: 'ev',
              id: ev.id,
              i: k.i,
              title: ev.title,
              sub: `${k.n} · ${D.fmtDate(D.evDay(ev))} · 서류 ${nf}개`,
              clip: nf > 0,
              canHold: canAdd,
            });
          });
        recs
          .filter(r => !r.event_id)
          .forEach(r => {
            const k = D.HRK[r.kind] || D.HRK.etc,
              nf = (Array.isArray(r.files) ? r.files : []).length;
            entries.push({
              date: r.record_date || D.dkey(r.created_at),
              t: 'rec',
              id: r.id,
              i: k.i,
              title: r.title,
              sub: `${k.n}${r.record_date ? ' · ' + D.fmtDate(r.record_date) : ''} · 서류 ${nf}개`,
              memo: r.memo || '',
              clip: nf > 0,
              canHold: canAdd,
            });
          });
        entries.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        m.health = { canAdd, entries };
      }
    }
    return m;
  }
  return { calModel };
}
