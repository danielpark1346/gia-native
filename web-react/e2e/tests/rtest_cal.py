from playwright.sync_api import sync_playwright
import json
exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
CANON = CANON.replace("['value', 'onerror', 'onclick', 'checked',", "['value', 'onerror', 'onclick', 'checked', 'selected',")
SETUP = open('/tmp/rtest_run.py').read().split('SETUP = r"""')[1].split('"""')[0]
CAL = r"""() => {
  window._log = [];
  const today = dkey(new Date()), d = n => addDays(today, n), at = (k, hm) => fromLocalInput(`${k}T${hm}`).toISOString();
  S.events = [
    { id: 'e1', kind: 'hospital', title: '소아과 <진료>', starts_at: at(today, '10:30'), all_day: false, remind_min: 60, notify_scope: 'all', created_by: 'u-me', memo: '예방접종 상담', vis_chon: 99, created_at: at(d(-3), '09:00') },
    { id: 'e2', kind: 'vaccine', title: 'BCG 접종', starts_at: at(d(3), '09:00'), all_day: true, remind_min: 1440, notify_scope: 'parents', created_by: 'u-mom', vis_chon: 1, vis_side: 'M', created_at: at(d(-3), '09:00') },
    { id: 'e3', kind: 'etc', title: '외할머니 방문', starts_at: at(d(-2), '15:00'), all_day: false, remind_min: null, created_by: 'u-gm', done: true, created_at: at(d(-3), '09:00') },
    { id: 'e4', kind: 'checkup', title: '1차 검진', starts_at: at(d(20), '11:00'), all_day: false, remind_min: 30, notify_scope: 'people', notify_phones: ['01011112222', '01033334444'], created_by: 'u-me', created_at: at(d(-3), '09:00') },
    { id: 'e5', kind: 'etc', title: '같은 날 두 번째', starts_at: at(d(3), '13:00'), all_day: false, remind_min: 15, notify_scope: 'chon', notify_chon: 2, created_by: 'u-gm', vis_chon: -1, created_at: at(d(-3), '09:00') },
    { id: 't1', kind: 'todo', title: '기저귀 주문', starts_at: at(d(-1), '09:00'), all_day: true, created_at: at(d(-1), '09:00'), done: false, memo: '대형', vis_chon: -1, created_by: 'u-me' },
    { id: 't2', kind: 'todo', title: '출생신고', starts_at: at(d(-5), '09:00'), all_day: true, created_at: at(d(-5), '09:00'), done: true, done_at: at(d(-2), '10:00'), created_by: 'u-mom' },
    { id: 't3', kind: 'todo', title: '젖병 소독', starts_at: at(today, '08:00'), all_day: true, created_at: at(today, '08:00'), done: false, created_by: 'u-gm', vis_chon: 1, vis_side: 'P' }];
  S.health = [{ id: 'h1', kind: 'test', title: '청력 검사', record_date: d(-3), created_at: at(d(-3), '09:00'), files: [{ path: 'u/p1.jpg', name: 'a.jpg', type: 'image' }, { path: 'u/doc.pdf', name: '결과.pdf', type: 'pdf' }], memo: '정상', created_by: 'u-me' },
              { id: 'h2', event_id: 'e2', kind: 'vaccine', title: 'BCG', created_at: at(d(-1), '09:00'), files: [{ path: 'u/p2.jpg', name: 'b', type: 'image' }], created_by: 'u-mom', memo: '왼팔' },
              { id: 'h3', kind: 'etc', title: '남의 기록', created_at: at(d(-8), '09:00'), files: [], created_by: 'u-gm' }];
  S.calYM = today.slice(0, 7); S.calSel = today; S.calView = 'cal'; S.vxAll = false;
  const DATA = { health_records: S.health.filter(h => h.event_id === 'e2') };
  const mk = path => new Proxy({}, { get: (t, k) => {
      if (k === 'then') { const d0 = path[1] === 'select' ? (DATA[path[0]] || []) : null; return res => res({ data: d0, error: null }); }
      return (...a) => { window._log.push(path.concat(k).join('.') + '(' + JSON.stringify(a).slice(0, 160) + ')'); return mk(path.length ? path.concat(k) : [a[0], k]); }; } });
  sb = { from: t => { window._log.push('from:' + t); return mk([t]); }, rpc: async () => ({ data: null, error: null }),
         storage: { from: () => ({ remove: async p => { window._log.push('rm:' + JSON.stringify(p)); return { error: null }; }, upload: async () => ({ error: null }), createSignedUrl: async p => ({ data: { signedUrl: 'https://x/s/' + p } }) }) } };
  ask = async m => window.confirm(m); window.confirm = () => true; toast = (m) => window._log.push('toast:' + m); pushActive = async () => true;
  loadEvents = async () => { window._log.push('loadEvents'); renderCalTab(); }; loadHealth = async () => { window._log.push('loadHealth'); if (S.calView === 'health') renderHealth(); };
  signPhoto = async p => 'https://x/s/' + p; uploadHealthFiles = async (p, st) => { p.forEach((x, i) => st && st(i + 1, p.length)); return p.map((x, i) => ({ path: 'up/' + i, name: x.name, type: x.type })); };
  openViewer = (items, o) => window._log.push('viewer:' + JSON.stringify(items.map(x => x.src)) + ':' + JSON.stringify(o || {}));
  openHealthFiles = fs => window._log.push('hfiles:' + JSON.stringify(fs.map(f => f.path)));
  show('app'); document.getElementById('install')?.classList.add('hidden');
}"""
BOXES = ['#calView', '#cmHead', '#cmGrid', '#cmDay', '#cmTodoView', '#cmHealth', '#cmUpcoming', '#cmVax']
VIS = r"""sel => { const e = document.querySelector(sel); return !e ? 'NONE' : e.classList.contains('hidden') ? 'HIDDEN' : 'SHOW'; }"""
SHEET = r"""() => document.getElementById('modal').classList.contains('hidden') ? 'CLOSED' : 'OPEN'"""
STEPS = [
  ('tab', "setTab('cal')", 'boxes'),
  ('sel+3', "document.querySelector(`.cd[data-k='${addDays(dkey(new Date()),3)}']`).click()", 'boxes'),
  ('next', "document.getElementById('cmNext').click()", 'boxes'),
  ('prev', "document.getElementById('cmPrev').click()", 'boxes'),
  ('today', "document.getElementById('cmToday').click()", 'boxes'),
  ('detail-e1', "document.querySelector('#cmDay .evr[data-ev=\"e1\"] b').click()", 'sheet'),
  ('edit', "document.getElementById('evdEdit').click()", 'sheet'),
  ('kind+allday', "document.querySelector('#evK button[data-v=\"vaccine\"]').click(); document.getElementById('evAll').click()", 'sheet'),
  ('scope-people', "PW:select:#evS:people", 'sheet'),
  ('uncheck', "document.querySelector('#evPeople input[value=\"01033334444\"]').click()", 'sheet'),
  ('remind-none', "PW:select:#evR:", 'sheet'),
  ('vis-me', "PW:select:#evVis:-1", 'sheet'),
  ('title-empty', "PW:fill:#evT:", 'sheet'),
  ('save-err', "document.getElementById('evSave').click()", 'sheet'),
  ('save', "PW:fill:#evT:새 제목|document.getElementById('evSave').click()", 'log'),
  ('detail-e2', "S.calSel = addDays(dkey(new Date()),3); renderCalTab(); document.querySelector('#cmDay .evr[data-ev=\"e2\"]').click()", 'sheet'),
  ('doc-open', "document.querySelector('#evdFiles [data-hi=\"0\"]').click()", 'log'),
  ('doc-del', "document.querySelector('#evdFiles [data-hx=\"0\"]').click()", 'sheet+log'),
  ('adddoc', "document.getElementById('evdAddDoc').click()", 'sheet'),
  ('close', "document.querySelector('#sheet [data-close]').click()", 'state'),
  ('e2-ro', "S.me.role = 'family'; S.members['u-me'].role = 'family'; openEventForm({ ev: S.events.find(e => e.id === 'e2') })", 'sheet'),
  ('e2-ro-back', "S.me.role = 'parent'; S.members['u-me'].role = 'parent'; closeModal(); S.calSel = dkey(new Date()); renderCalTab()", 'boxes'),
  ('todo-check', "document.querySelector('#cmDay .tdck[data-td=\"t1\"]').click()", 'log+boxes'),
  ('todo-row', "document.querySelector('#cmDay .todo[data-td=\"t3\"] .ttx b').click()", 'sheet'),
  ('todo-done-btn', "document.getElementById('evdDone').click()", 'log'),
  ('todo-new', "document.getElementById('cmTodo').click()", 'sheet'),
  ('todo-err', "document.getElementById('tdSave').click()", 'sheet'),
  ('todo-vis', "PW:select:#tdVis:1|PW:select:#tdSide:M", 'sheet'),
  ('todo-save', "PW:fill:#tdT:분유 사기|PW:fill:#tdM:3통|document.getElementById('tdSave').click()", 'log'),
  ('todo-edit', "openTodoForm(S.events.find(e => e.id === 't1'))", 'sheet'),
  ('todo-del', "document.getElementById('tdDel').click()", 'log'),
  ('done-del', "document.querySelector('#cmDay details.done-todos').open = true; document.querySelector('#cmDay [data-tddel=\"t2\"]').click()", 'log'),
  ('vx-all', "document.getElementById('vxAllBtn').click()", 'boxes'),
  ('vx-all2', "document.getElementById('vxAllBtn').click()", 'boxes'),
  ('vx-add', "document.querySelector('#cmVax [data-vxadd]').click()", 'sheet'),
  ('vx-save', "document.getElementById('evSave').click()", 'log'),
  ('up-click', "document.querySelector('#cmUpcoming .evr[data-ev=\"e4\"]').click()", 'sheet'),
  ('e4-edit', "document.getElementById('evdEdit').click()", 'sheet'),
  ('e4-del', "document.getElementById('evDel').click()", 'log'),
  ('seg-todo', "document.querySelector('#calView button[data-v=\"todo\"]').click()", 'boxes'),
  ('tv-check', "document.querySelector('.tvck[data-td=\"t3\"]').click()", 'log'),
  ('tv-uncheck', "document.querySelector('.tvck-done[data-td=\"t2\"]').click()", 'log'),
  ('tv-row', "document.querySelector('#cmTodoView .todo[data-td=\"t1\"] small').click()", 'sheet'),
  ('tv-add', "closeModal(); document.getElementById('tvAdd').click()", 'sheet'),
  ('seg-health', "closeModal(); document.querySelector('#calView button[data-v=\"health\"]').click()", 'boxes'),
  ('hr-open', "document.querySelector('.hr-card[data-id=\"h1\"] .hr-open').click()", 'sheet'),
  ('hd-img', "document.querySelector('#hdGrid [data-hi=\"0\"]').click()", 'log'),
  ('hd-pdf', "document.querySelector('#hdGrid [data-hi=\"1\"]').click()", 'log'),
  ('hd-edit', "document.getElementById('hdEdit').click()", 'sheet'),
  ('ha-chip', "document.querySelector('#hrK button[data-v=\"hospital\"]').click(); document.querySelector('#hrFiles [data-rmx=\"0\"]').click()", 'sheet'),
  ('ha-save', "document.getElementById('hrSave').click()", 'log'),
  ('hr-ev', "document.querySelector('.hr-card[data-ev=\"e2\"] .hr-open').click()", 'sheet'),
  ('hr-ev-add', "document.getElementById('hdAdd').click()", 'sheet'),
  ('hr-new', "closeModal(); document.getElementById('hrAdd').click()", 'sheet'),
  ('hr-new-err', "document.getElementById('hrSave').click()", 'log'),
  ('hr-new-save', "PW:fill:#hrT:새 기록|PW:file:#hrFile|document.getElementById('hrSave').click()", 'log'),
  ('hr-empty', "S.health = []; renderCalTab()", 'boxes'),
  ('hr-load', "S.health = null; S.calView = 'health'; loadHealth = async () => { window._log.push('loadHealth'); }; renderCalTab()", 'boxes'),
  ('seg-cal', "S.health = []; document.querySelector('#calView button[data-v=\"cal\"]').click()", 'boxes'),
  ('nobirth', "S.fam.baby_birth = null; renderCalTab()", 'boxes'),
  ('birth', "S.fam.baby_birth = '2026-12-08'; renderCalTab()", 'boxes'),
  ('goto', "goToCalEvent('e4')", 'hl'),
]
HL = r"""() => { const e = document.querySelector('#cmDay .evr[data-ev="e4"]') || document.querySelector('#cmUpcoming .evr[data-ev="e4"]'); return e ? (e.closest('[id]').id + ':' + e.style.boxShadow) : 'none'; }"""
def snap(pg, kind):
    o = {}
    if 'boxes' in kind:
        for b in BOXES:
            v = pg.evaluate(VIS, b); o[b] = outer(pg, b) if v == 'SHOW' else v
    if 'sheet' in kind: o['modal'] = pg.evaluate(SHEET); o['sheet'] = outer(pg, '#sheet') if o['modal'] == 'OPEN' else ''
    if 'log' in kind: o['log'] = pg.evaluate("() => { const l = window._log; window._log = []; return l; }")
    if kind == 'state': o['modal'] = pg.evaluate(SHEET); o['log'] = pg.evaluate("() => { const l = window._log; window._log = []; return l; }")
    if kind == 'hl': pg.wait_for_timeout(600); o['hl'] = pg.evaluate(HL); o['tab'] = pg.evaluate("() => S.tab + ':' + S.calSel")
    return o
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CAL); out = {}
        for sid, js, kind in STEPS:
            try:
                for part in js.split('|'):
                    if part.startswith('PW:'):
                        _, op, sel, *v = part.split(':', 3); v = v[0] if v else ''
                        if op == 'select': pg.select_option(sel, v)
                        elif op == 'fill': pg.fill(sel, v)
                        elif op == 'file': pg.set_input_files(sel, '/tmp/rtest/a.png')
                    else: pg.evaluate('() => { ' + part + ' }')
                pg.wait_for_timeout(350)
                out[sid] = snap(pg, kind)
            except Exception as e: out[sid] = {'ERR': str(e)[:200]}
        out['errs'] = errs; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for sid, _, _ in STEPS:
    a, c = o.get(sid, {}), r.get(sid, {})
    if a == c: print('SAME', sid); continue
    print('DIFF', sid)
    for k in sorted(set(a) | set(c)):
        if a.get(k) != c.get(k):
            x, y = str(a.get(k)), str(c.get(k)); i = next((j for j in range(min(len(x), len(y))) if x[j] != y[j]), min(len(x), len(y)))
            print('   ', k, 'at', i); print('      O:', x[max(0, i - 150):i + 250]); print('      R:', y[max(0, i - 150):i + 250])
print('errs', o['errs'], r['errs'])
