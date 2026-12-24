from playwright.sync_api import sync_playwright
import json
exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
CANON = CANON.replace("['value', 'onerror', 'onclick', 'checked',", "['value', 'onerror', 'onclick', 'checked', 'selected',")
MOCK = r"""() => {
  window._log = [];
  const L = x => window._log.push(x);
  const TBL = { members: { user_id: 'u-new', family_id: 'f1', nickname: null, chon: 2, phone: '01055556666', role: 'family' }, invites: { label: '외할머니' } };
  const q = t => new Proxy({}, { get: (o, k) => {
    if (k === 'then') return res => res({ data: null, error: null });
    if (k === 'maybeSingle') return async () => ({ data: TBL[t] || null, error: null });
    return (...a) => { L(t + '.' + k + '(' + JSON.stringify(a).slice(0, 120) + ')'); return q(t); }; } });
  const RPC = { phone_registered: { has_space: true }, create_family: { family_id: 'fnew' }, add_baby: 'nb2', my_spaces: [] };
  sb = { from: t => { L('from:' + t); return q(t); },
    rpc: async (n, a) => { L('rpc:' + n + ':' + JSON.stringify(a || {})); if (n === 'join_by_code' && a.p_code === 'BADXX1') return { data: null, error: { message: 'bad_code' } }; if (n === 'join_invited' && window._joinInvitedErr) return { data: null, error: { message: window._joinInvitedErr } }; return { data: window._rpcOverride && n in window._rpcOverride ? window._rpcOverride[n] : (RPC[n] ?? null), error: null }; },
    auth: { signInWithOtp: async o => { L('otp:' + o.phone); return { error: null }; },
            verifyOtp: async o => o.token === '123456' ? { data: { session: {} }, error: null } : { data: null, error: { message: 'Token has expired or is invalid' } },
            getSession: async () => ({ data: { session: { user: { id: 'u-new' } } } }) },
    storage: { from: () => ({ upload: async p => { L('upload:' + p.split('/')[1]); return { error: null }; } }) }, functions: { invoke: async (_n, o) => ({ data: o && o.body && o.body.op === 'put' ? { mode: 'supabase' } : null, error: null }) } };
  window._realAfterAuth = afterAuth;
  afterAuth = async () => L('afterAuth'); startApp = () => L('startApp'); setTab = t => L('setTab:' + t);
  const T = f => { try { f(); } catch (e) { L('const:' + e.message.slice(0, 20)); } };
  T(() => { loadFamily = async () => { S.fam = { ...(S.fam || {}), baby_name: '박지아' }; }; }); T(() => { loadBabies = async () => { S.babies = [{ id: 'b1' }]; }; }); T(() => { loadAllBabies = () => {}; });
  T(() => { uploadOnbAvatar = async () => L('avatar'); }); T(() => { cropSquare = async () => new Blob(['x']); }); T(() => { intervalMin = () => 180; });
  toast = m => L('toast:' + m);
  document.getElementById('install')?.classList.add('hidden');
}"""
SNAP = r"""() => { const ids = ['setup', 'gate', 'create', 'welcome', 'baby', 'invite', 'nick'];
  const cur = ids.filter(id => { const e = document.getElementById('s-' + id); return e && !e.classList.contains('hidden'); });
  return { cur: cur.join(','), app: document.getElementById('s-app').classList.contains('hidden') ? 'app-hidden' : 'app-shown',
    modal: document.getElementById('modal').classList.contains('hidden') ? '-' : 'open', boy: document.body.classList.contains('boy') }; }"""
STEPS = [
  ('gate', "show('gate')"),
  ('g-send-empty', "C:#gSend"),
  ('g-send', "F:#gPhone:01012345678|C:#gSend"),
  ('g-wrong', "F:#gCodeNum:111111"),
  ('g-ok', "F:#gCodeNum:123456"),
  ('g-badcode', "C:#gHaveCode|F:#gCode:badxx1|C:#gateForm button.primary"),
  ('g-join', "J:document.querySelector('#gateForm button.primary').disabled = false|F:#gCode:|C:#gateForm button.primary"),
  ('g-notinvited', "J:window._rpcOverride = null; window._joinInvitedErr = 'not_invited'|C:#gateForm button.primary"),
  ('g-notinvited-off', "J:window._joinInvitedErr = null"),
  ('legal-p', "C:#lgPriv"),
  ('legal-t', "J:closeModal()|C:#lgTerms"),
  ('create', "J:closeModal()|C:#goCreate"),
  ('c-empty', "C:#cNext1"),
  ('c-norole', "F:#cReal:박지훈|C:#cNext1"),
  ('c-noverify', "C:#cRole .spk[data-r='dad']|C:#cNext1"),
  ('c-verify', "F:#cPhone:01011112222|C:#cSend|W|F:#cCode:123456"),
  ('c-noagree', "C:#cNext1"),
  ('welcome', "C:#agPriv|C:#agTerms|C:#cNext1"),
  ('w-empty', "F:#wcNick:|C:#welcomeForm button.primary"),
  ('baby', "F:#wcNick:지아아빠|C:#welcomeForm button.primary"),
  ('b-sheet', "C:#obAddBaby"),
  ('b-add1', "C:#fBorn [data-b='1']|F:#fFirst:지아|F:#fSur:박|C:#fGender .spk[data-g='F']|F:#fBirth:2026-12-08|C:#obbSave"),
  ('b-add2', "C:#obAddBaby|C:#fBorn [data-b='1']|F:#fFirst:하준|F:#fBirth:2026-12-08|C:#fGender .spk[data-g='M']|C:#obbSave"),
  ('b-add3', "C:#obAddBaby|C:#fBorn [data-b='0']|F:#fFirst:셋째|J:const e = document.querySelector('#fDue'); if (e) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '2027-03-01'); e.dispatchEvent(new Event('input', { bubbles: true })); }|C:#fGender [data-g='']|C:#obbSave"),
  ('b-rm', "C:#obBabyList .cbDel[data-i='2']"),
  ('b-back', "C:#cBabyBack"),
  ('b-again', "C:#welcomeForm button.primary"),
  ('create-go', "C:#cGo"),
  ('i-empty', "C:#obAdd"),
  ('i-parent', "S:#obChon:0"),
  ('i-add', "F:#obPhone:01033334444|F:#obLabel:엄마|C:#obAdd"),
  ('i-add2', "S:#obChon:2|S:#obSide:M|F:#obPhone:01055556666|F:#obLabel:외할머니|C:#obAdd"),
  ('i-dup', "F:#obPhone:01055556666|C:#obAdd"),
  ('i-rm', "C:#obList [data-rm='0']"),
  ('i-done', "C:#obDone"),
  ('nick', "J:window._rpcOverride = { my_spaces: [{ family_id: 'f1', is_parent: false }] }|A:window._realAfterAuth()"),
  ('n-noreal', "C:#nickForm button.primary"),
  ('n-save', "F:#nickReal:김순자|C:#nickForm button.primary"),
  ('newspace', "J:startNewSpace()"),
]
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1800)
        pg.evaluate(MOCK); pg.evaluate("() => { window._log = []; }"); out = {}
        for sid, js in STEPS:
            try:
                for part in js.split('|'):
                    if part == 'W': pg.wait_for_timeout(300); continue
                    op, rest = part[0], part[2:]
                    if op == 'C': pg.evaluate("s => { const e = document.querySelector(s); if (!e && /fBorn|data-g=''/.test(s)) return; e.click(); }", rest)   # 옛 앱엔 '태어나기 전' 칸이 없음
                    elif op == 'F':
                        sel, v = rest.split(':', 1)
                        try: pg.fill(sel, v, timeout=3000)
                        except Exception: pg.evaluate("([s, v]) => { const e = document.querySelector(s); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }", [sel, v]); out.setdefault('_jsfill', []).append(sid)
                    elif op == 'S': sel, v = rest.split(':', 1); pg.select_option(sel, v)
                    elif op == 'J': pg.evaluate('() => { ' + rest + ' }')
                    elif op == 'A': pg.evaluate('async () => { await ' + rest + ' }')
                    else: pg.evaluate('() => { ' + part + ' }')
                pg.wait_for_timeout(350)
                st = pg.evaluate(SNAP); o = dict(st)
                if st['cur']: o['dom'] = outer(pg, '#s-' + st['cur'].split(',')[0])
                if st['modal'] == 'open': o['sheet'] = outer(pg, '#sheet')
                o['log'] = pg.evaluate("() => { const l = window._log; window._log = []; return l; }")
                out[sid] = o
            except Exception as e: out[sid] = {'ERR': str(e)[:200]}
        out['errs'] = errs; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for sid, _ in STEPS:
    a, c = o.get(sid, {}), r.get(sid, {})
    if a == c: print('SAME', sid); continue
    print('DIFF', sid)
    for k in sorted(set(a) | set(c)):
        if a.get(k) != c.get(k):
            x, y = str(a.get(k)), str(c.get(k)); i = next((j for j in range(min(len(x), len(y))) if x[j] != y[j]), min(len(x), len(y)))
            print('   ', k, 'at', i); print('      O:', x[max(0, i - 120):i + 200]); print('      R:', y[max(0, i - 120):i + 200])
print('errs', o['errs'], r['errs'])
