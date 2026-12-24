from playwright.sync_api import sync_playwright
import json, sys
exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
CANON = CANON.replace("['value', 'onerror', 'onclick', 'checked',", "['value', 'onerror', 'onclick', 'checked', 'selected',")
CANON = CANON.replace("const e = e0.cloneNode(true);", "const e = e0.cloneNode(true); e.querySelectorAll('span[id$=\"Slot\"]').forEach(sp => sp.replaceWith(...sp.childNodes)); e.querySelectorAll('.hidden').forEach(h => { h.innerHTML = ''; });")
SETUP = open('/tmp/rtest_run.py').read().split('SETUP = r"""')[1].split('"""')[0]
SEED = "Math.random = () => 0.31;"
MOCK = r"""() => {
  window._log = []; const L = x => window._log.push(x);
  const T = (d, hm) => new Date(`2026-12-${d}T${hm}:00+09:00`).toISOString();
  const logs = [
    { id: 'l1', kind: 'breast', started_at: T(18, '01:00'), ended_at: T(18, '01:20'), left_sec: 600, right_sec: 500, detail: 'L', created_by: 'u-me', max_chon: 99 },
    { id: 'l2', kind: 'formula', started_at: T(18, '03:00'), ended_at: T(18, '03:15'), amount_ml: 80, created_by: 'u-mom', max_chon: 99 },
    { id: 'l3', kind: 'diaper', started_at: T(18, '04:00'), detail: 'pee', created_by: 'u-me', max_chon: 0 },
    { id: 'l4', kind: 'diaper', started_at: T(18, '05:00'), detail: 'both', created_by: 'u-mom', max_chon: 0, vis_side: null },
    { id: 'l5', kind: 'sleep', started_at: T(18, '06:00'), ended_at: T(18, '08:10'), created_by: 'u-me', max_chon: 99 },
    { id: 'l6', kind: 'temp', started_at: T(18, '09:00'), value: 37.2, created_by: 'u-me', max_chon: 0 },
    { id: 'l7', kind: 'med', started_at: T(18, '10:00'), detail: '비타민D 1방울', created_by: 'u-me', max_chon: 0 },
    { id: 'l8', kind: 'note', started_at: T(18, '11:00'), memo: '처음으로 웃었어요 <b>', created_by: 'u-mom', max_chon: 1, vis_side: 'M' },
    { id: 'l9', kind: 'note', started_at: T(18, '11:30'), memo: '내 일기', created_by: 'u-me', max_chon: -1 },
    { id: 'l10', kind: 'bath', started_at: T(18, '12:00'), ended_at: T(18, '12:20'), created_by: 'u-me', max_chon: 99, memo: '물 온도 38도' },
    { id: 'l11', kind: 'pump', started_at: T(18, '13:00'), ended_at: T(18, '13:20'), amount_ml: 120, created_by: 'u-me', max_chon: 99 },
    { id: 'l12', kind: 'pumped', started_at: T(17, '22:00'), ended_at: T(17, '22:10'), amount_ml: 60, created_by: 'u-me', max_chon: 99 },
    { id: 'l13', kind: 'breast', started_at: T(16, '20:00'), left_sec: 300, right_sec: 900, detail: 'R', created_by: 'u-me', max_chon: 99 },
    { id: 'l14', kind: 'sleep', started_at: T(15, '23:00'), ended_at: T(16, '03:00'), created_by: 'u-me', max_chon: 99 },
    { id: 'l15', kind: 'formula', started_at: T(14, '10:00'), amount_ml: 100, created_by: 'u-me', max_chon: 99 }];
  const growth = [{ id: 'g1', measured_on: '2026-12-18', height_cm: 51.5, weight_kg: 3.42 }, { id: 'g2', measured_on: '2026-12-10', height_cm: 50, weight_kg: null }];
  const DATA = { baby_logs: logs, baby_growth: growth };
  const q = (t, f) => new Proxy({}, { get: (o, k) => {
    if (k === 'then') return res => { let r = (DATA[t] || []).slice();
      for (const [op, a, b] of f) { if (op === 'in') r = r.filter(x => b.includes(x[a])); if (op === 'gte') r = r.filter(x => x[a] >= b); if (op === 'lt') r = r.filter(x => x[a] < b); if (op === 'eq' && a !== 'baby_id') r = r.filter(x => x[a] === b);
        if (op === 'order') { const asc = !b || b.ascending !== false; r.sort((x, y) => String(x[a]).localeCompare(String(y[a])) * (asc ? 1 : -1)); } if (op === 'limit') r = r.slice(0, a); }
      const w = f.find(x => ['insert', 'update', 'delete', 'upsert'].includes(x[0])); res({ data: w ? null : r, error: null }); };
    return (...a) => { if (['insert', 'update', 'delete', 'upsert'].includes(k)) L(t + '.' + k + '(' + JSON.stringify(a).slice(0, 220) + ')'); if (k === 'eq' && f.some(x => ['update', 'delete'].includes(x[0]))) L(t + '.eq(' + JSON.stringify(a) + ')');
      return q(t, f.concat([[k, ...a]])); }; } });
  sb = { from: t => q(t, []), rpc: async () => ({ data: null, error: null }), storage: { from: () => ({}) }, functions: { invoke: async (_n, o) => ({ data: o && o.body && o.body.op === 'put' ? { mode: 'supabase' } : null, error: null }) }, auth: {} };
  ask = async m => window.confirm(m); window.confirm = m => { L('confirm:' + m.split('\n')[0]); return true; }; toast = m => L('toast:' + m);
  try { scheduleNotify = () => {}; } catch (_) {}
  S.logDate = '2026-12-18'; S.babyId = null;
  show('app'); document.getElementById('install')?.classList.add('hidden');
  applyRoleUI(); applyBabyTheme();
}"""
STEPS = [
  ('load', "A:await loadDay(); await loadGrowth(); await loadFeeds(); setTab('today')", 'tabs'),
  ('prev', "C:#dPrev", 'tabs'), ('next', "C:#dNext", 'tabs'), ('today', "C:#dToday", 'tabs'),
  ('cal', "C:#dCal|W:500", 'sheet'), ('cal-next', "C:#tcPrev|W:400", 'sheet'), ('cal-pick', "C:#tcBox .d[data-k='2026-11-03']|W:400", 'tabs+sheet'), ('back', "C:#dToday", 'tabs'),
  ('growth-tap', "C:#growthTop .gt-card", 'sheet'), ('growth-edit', "F:#gH:52.3|F:#gW:|C:#gSave", 'log+sheet'),
  ('growth-new', "J:openGrowthModal()|C:#gSave", 'log+sheet'), ('growth-new2', "F:#gW:3.6|C:#gSave", 'log+sheet'),
  ('growth-del', "J:openGrowthModal(S.growth[0])|C:#gDel", 'log+sheet'),
  ('glog', "C:#gtLogBtn", 'sheet'), ('glog-add', "C:#ghAdd", 'sheet'), ('glog-row', "J:closeModal(); openGrowthHistory()|C:#sheet .gh-row[data-id='g2']", 'sheet'),
  ('glog-nobirth', "J:closeModal(); S.fam.baby_birth = null; openGrowthHistory()", 'sheet'), ('glog-boy', "J:closeModal(); S.fam.baby_birth = '2026-12-08'; S.fam.baby_gender = 'M'; openGrowthHistory()", 'sheet'),
  ('pattern', "J:closeModal(); S.fam.baby_gender = 'F'|C:#dPattern|W:500", 'sheet'), ('pattern-prev', "C:#pwPrev|W:400", 'sheet'), ('pattern-next', "C:#pwNext|W:400", 'sheet'), ('pattern-next2', "C:#pwNext|W:400", 'sheet'),
]
KINDS = ['breast', 'formula', 'pumped', 'pump', 'diaper', 'sleep', 'bath', 'temp', 'med', 'note']
for k in KINDS: STEPS.append(('new-' + k, f"J:closeModal(); S.logDate = '2026-12-17'; logModal({{ kind: '{k}' }})", 'sheet'))
STEPS += [
  ('save-formula', "J:closeModal(); logModal({ kind: 'formula' })|F:#lStart:2026-12-17T07:00|C:#mlChips button:nth-child(3)|C:#durChips button:nth-child(2)|C:#lSave|W:300", 'log+sheet+tabs'),
  ('save-breast', "J:logModal({ kind: 'breast' })|F:#lStart:2026-12-18T09:30|F:#lL:7|F:#lR:5|C:#lSave|W:300", 'log+tabs'),
  ('save-diaper', "J:logModal({ kind: 'diaper' })|F:#lStart:2026-12-18T10:30|C:#lDia button[data-v='poo']|S:#lVis:1|S:#lSide:P|C:#lSave|W:300", 'log'),
  ('save-sleep-err', "J:logModal({ kind: 'sleep' })|F:#lStart:2026-12-18T10:30|F:#lEnd:2026-12-18T09:00|C:#lSave|W:300", 'log+sheet'),
  ('save-temp', "J:closeModal(); logModal({ kind: 'temp' })|F:#lStart:2026-12-18T11:30|F:#lVal:38.1|F:#lMemo:열|S:#lVis:-1|C:#lSave|W:300", 'log'),
  ('save-med', "J:logModal({ kind: 'med' })|F:#lStart:2026-12-18T12:30|F:#lDet:해열제|C:#lSave|W:300", 'log'),
  ('tl-edit', "C:#dayTl .it[data-id='l2']", 'sheet'), ('tl-edit-save', "F:#lMl:90|C:#lSave|W:300", 'log'),
  ('tl-note-other', "C:#dayTl .it[data-id='l8']", 'log+sheet'), ('tl-note-mine', "J:closeModal()|C:#dayTl .it[data-id='l9']", 'sheet'), ('tl-del', "C:#lDel|W:300", 'log+sheet'),
  ('short-diaper', "C:#todayShort button[data-k='diaper']", 'sheet'), ('short-breast', "J:closeModal()|C:#todayShort button[data-k='breast']", 'log+tabs'),
  ('logpicker', "J:setTab('today'); openLogPicker()", 'sheet'), ('logpicker-pick', "C:#lpGrid button[data-k='bath']|W:200", 'sheet'),
  ('feed-tab', "J:closeModal(); setTab('feed')|W:200", 'tabs'),
  ('side-L', "C:#sideL", 'tabs'), ('t+90', "T:90|J:renderTimers()", 'tabs'), ('side-R', "C:#sideR|T:30|J:renderTimers()", 'tabs'),
  ('side-B', "C:#sideB", 'sheet'), ('bottle', "C:#bmKind button[data-k='pumped']|C:#bmPlus|C:#bmPlus|C:#bmChips button[data-v='120']|C:#bmMinus|C:#bmStart", 'tabs+sheet'),
  ('t+3700', "T:3700|J:renderTimers(); renderFeedStatus()", 'tabs'), ('bot-edit', "C:#botEdit", 'sheet'), ('bot-edit-save', "C:#bmStart", 'tabs'),
  ('bf-save', "C:#bfSave|W:300", 'log+tabs'),
  ('start-btn', "C:#feedStart", 'tabs'), ('reset', "T:20|C:#bfReset", 'log+tabs'), ('save-empty', "C:#feedStart|C:#bfSave|W:200", 'tabs+sheet'),
  ('feedpicker-formula', "C:#sheet [data-f='formula']|W:200", 'sheet'), ('feedpicker-timer', "J:closeModal(); openFeedPicker()|C:#sheet [data-f='timer']|W:300", 'log+tabs'),
  ('feed-manual', "C:#feedManual", 'sheet'),
  ('sleep', "J:closeModal()|C:#sleepBtn", 'tabs'), ('sleep+', "T:1800|J:renderTimers()", 'tabs'), ('sleep-save', "C:#sleepBtn|W:300", 'log+tabs'), ('sleep-manual', "C:#sleepManual", 'sheet'),
  ('lullaby', "J:closeModal()|C:#lullaGrid button[data-l='white']", 'tabs'), ('lullaby-2', "C:#lullaGrid button[data-l='brahms']", 'tabs'), ('lullaby-off', "C:#lullaGrid button[data-l='brahms']|W:100", 'tabs'),
  ('week-prev', "C:#fwPrev|W:300", 'tabs'), ('week-next', "C:#fwNext|W:300", 'tabs'), ('week-leg', "C:#fwBody .fw-leg[data-k='breast']|C:#fwBody .fw-leg[data-k='count']", 'tabs'),
  ('hungry', "T:14000|J:renderFeedStatus(); renderTimers()", 'tabs'),
  ('family', "J:S.me.role = 'family'; S.me.chon = 2; S.members['u-me'].role = 'family'; S.members['u-me'].chon = 2; applyRoleUI(); renderDay(); renderFeedStatus(); loadFeeds()|W:300", 'tabs'),
  ('family-today', "J:setTab('today')", 'tabs'), ('family-growth', "C:#growthTop .gt-card", 'sheet'),
  ('friend', "J:closeModal(); S.me.chon = 99; S.members['u-me'].chon = 99; applyRoleUI(); setTab('feed'); renderFeedStatus()|W:200", 'tabs'),
]
def snap(pg, kind):
    o = {}
    if 'tabs' in kind: o['today'] = outer(pg, '#p-today'); o['feed'] = outer(pg, '#p-feed'); o['tab'] = pg.evaluate("() => S.tab")
    if 'sheet' in kind: o['modal'] = pg.evaluate("() => document.getElementById('modal').classList.contains('hidden') ? 'closed' : 'open'"); o['sheet'] = outer(pg, '#sheet') if o['modal'] == 'open' else ''; o['tall'] = pg.evaluate("() => document.getElementById('sheet').classList.contains('tall')")
    if 'log' in kind: o['log'] = pg.evaluate("() => { const l = window._log; window._log = []; return l; }")
    return o
only = sys.argv[1] if len(sys.argv) > 1 else None
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.add_init_script(SEED); now = [1797571800000]   # 2026-12-18 14:30 KST
        pg.clock.set_fixed_time(now[0] / 1000)
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate("() => { localStorage.removeItem('jia_bf'); localStorage.removeItem('jia_sleep'); BT = T0(); SL = { start: null }; }"); pg.evaluate(MOCK); pg.evaluate("() => { window._log = []; }")
        out = {}
        for sid, js, kind in STEPS:
            if only and sid != only and not out: pass
            try:
                for part in js.split('|'):
                    op, rest = part[0], part[2:]
                    if op == 'C': pg.evaluate("s => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }", rest)
                    elif op == 'F': sel, v = rest.split(':', 1); pg.fill(sel, v, timeout=3000)
                    elif op == 'S': sel, v = rest.split(':', 1); pg.select_option(sel, v, timeout=3000)
                    elif op == 'J': pg.evaluate('() => { ' + rest + ' }')
                    elif op == 'A': pg.evaluate('async () => { ' + rest + ' }')
                    elif op == 'W': pg.wait_for_timeout(int(rest))
                    elif op == 'T': now[0] += int(rest) * 1000; pg.clock.set_fixed_time(now[0] / 1000)
                pg.wait_for_timeout(150)
                out[sid] = snap(pg, kind)
            except Exception as e: out[sid] = {'ERR': str(e)[:300]}
        out['errs'] = errs; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for sid, *_ in STEPS:
    a, c = o.get(sid, {}), r.get(sid, {})
    if a == c: print('SAME', sid); continue
    print('DIFF', sid)
    for k in sorted(set(a) | set(c)):
        if a.get(k) != c.get(k):
            x, y = str(a.get(k)), str(c.get(k)); i = next((j for j in range(min(len(x), len(y))) if x[j] != y[j]), min(len(x), len(y)))
            print('   ', k, 'at', i); print('      O:', x[max(0, i - 150):i + 220]); print('      R:', y[max(0, i - 150):i + 220])
print('errs', o['errs'][:5], r['errs'][:5])
