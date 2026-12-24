from playwright.sync_api import sync_playwright
import json, itertools
src = open('/tmp/rtest_chat.py').read(); exec(src.split('res = {}')[0])
PREP = r"""() => {
  window._log = [];
  const DATA = { invites: [{ phone: '01011112222', label: null, chon: 0, side: 'B', role: 'parent', created_at: '2026-12-01' },
                           { phone: '01055556666', label: '외할머니', chon: 2, side: 'M', role: 'family', created_at: '2026-12-02' },
                           { phone: '01099998888', label: '큰삼촌', chon: 2, side: 'P', role: 'family', created_at: '2026-12-03' }] };
  const RPC = { list_invite_codes: [{ code: 'A4DB99', chon: 2, side: 'M', label: '이모' }, { code: 'Q7XK21', chon: 1, side: 'P', label: null }], issue_invite_code: { code: 'NEW123' } };
  const mk = (path) => { const h = { get: (t, k) => {
      if (k === 'then') { const tbl = path[0]; const d = path[1] === 'select' ? (DATA[tbl] || []) : null; return res => res({ data: d, error: null }); }
      return (...a) => { window._log.push(path.concat(k).join('.') + '(' + JSON.stringify(a).slice(0, 80) + ')'); return mk(path.length ? path.concat(k) : [a[0], k]); }; } };
    return new Proxy({}, h); };
  sb = { from: t => { window._log.push('from:' + t); return mk([t]); }, rpc: (n, a) => { window._log.push('rpc:' + n + ':' + JSON.stringify(a || {})); return Promise.resolve({ data: RPC[n] ?? null, error: null }); },
         storage: { from: () => ({ upload: async () => ({ error: null }) }) }, functions: { invoke: async (_n, o) => ({ data: o && o.body && o.body.op === 'put' ? { mode: 'supabase' } : null, error: null }) }, auth: { signOut: async () => {} } };
  S.babies = [{ id: 'b1', baby_first: '지아', baby_surname: '박', baby_gender: 'F', baby_birth: '2026-12-08', baby_photo: '', feed_interval_min: 180 },
              { id: 'b2', baby_first: '하윤', baby_surname: '박', baby_gender: 'M', baby_birth: '', baby_photo: '', feed_interval_min: 240 }];
  S.babyId = 'b1'; S.spaces = [{ is_parent: false }]; S.blocked = new Set(['01077778888']);
  S.me.nickname = '아빠'; S.me.chon = 0; S.me.role = 'parent';
  getSwVersion = async () => 'gia-v350'; loadBlocks = async () => {}; ask = async m => window.confirm(m); window.confirm = () => true; window.prompt = () => '탈퇴';
  const spy = n => (...a) => window._log.push(n + ':' + a.filter(x => typeof x !== 'object').join(','));
  openNotiSettings = spy('noti'); startNewSpace = spy('newSpace'); shareInvite = spy('shareInvite'); loadMembers = async () => {}; renderPeople = () => {};
  loadBabies = async () => {}; loadAllBabies = () => {}; selectBaby = spy('selectBaby'); scheduleNotify = () => {}; renderGuide = () => {}; renderDay = () => {}; renderFeedStatus = () => {};
  toast = spy('toast'); location.reload = () => {};
  show('app'); document.getElementById('install')?.classList.add('hidden');
}"""
NS = NORMC.replace("['onload', 'onerror', 'data-fallback', 'onclick', 'muted']", "['onload', 'onerror', 'data-fallback', 'onclick', 'muted', 'selected', 'value']")
FORM = r"""() => [...document.querySelectorAll('#sheet input, #sheet select, #sheet textarea')].map(e => (e.id || e.dataset.a || e.tagName) + '=' + (e.type === 'file' ? '' : e.value) + (e.style.display === 'none' ? '(hidden)' : '')).join(' | ')"""
H3 = "() => (document.querySelector('#sheet h3') || {}).textContent"
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1600}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
        out = {}
        for page, arg in [('menu', None), ('babies', None), ('baby', 'b1'), ('baby', 'b2'), ('baby', 'new'), ('invite', None), ('invitecode', None), ('broadcast', None), ('blocks', None), ('install', None)]:
            pg.evaluate(f"() => settingsNav({json.dumps(page)}, {json.dumps(arg)})"); pg.wait_for_timeout(350)
            k = page + (':' + arg if arg else '')
            out['dom:' + k] = pg.evaluate(NS, 'sheet'); out['form:' + k] = pg.evaluate(FORM)
        # 동작
        def clk(sel): pg.evaluate(f"() => {{ const e = document.querySelector({json.dumps(sel)}); if (e) e.click(); else window._log.push('MISSING {sel}'); }}"); pg.wait_for_timeout(250)
        def step(t): pg.evaluate(f"() => window._log.push('== {t} @' + ((document.querySelector('#sheet h3') || {{}}).textContent || ''))")
        pg.evaluate("() => { window._log = []; settingsNav('menu'); }"); pg.wait_for_timeout(300)
        for sel in ['#mBaby', '#smBack', '#mInvite', '#smBack', '#mCode', '#smBack', '#mBlocks', '#smBack', '#mBroadcast', '#smBack', '#mNoti']:
            clk(sel); step(sel)
        pg.evaluate("() => settingsNav('babies')"); pg.wait_for_timeout(200); clk('.smrow[data-bid="b2"]'); step('b2'); clk('#smBack'); step('back'); clk('#newSpace'); step('newSpace')
        # 아기 수정 저장
        pg.evaluate("() => settingsNav('baby', 'b2')"); pg.wait_for_timeout(200)
        clk('#fGender [data-g="F"]'); pg.fill('#fFirst', '하윤이'); pg.select_option('#fInt', '150'); pg.fill('#fBirth', '2026-11-30'); out['boyClass'] = pg.evaluate("() => document.body.classList.contains('boy')")
        clk('#fSave'); step('saved')
        # 새 아기 이름 없이 저장 → 경고
        pg.evaluate("() => settingsNav('baby', 'new')"); pg.wait_for_timeout(200); clk('#fSave'); step('newNoName')
        # 초대: 잘못된 번호 → 경고, 정상 번호 → 저장+공유
        pg.evaluate("() => settingsNav('invite')"); pg.wait_for_timeout(300)
        pg.fill('#iPhone', '0101'); clk('#iAdd'); pg.fill('#iPhone', '010-1234-5678'); pg.fill('#iLabel', '이모'); pg.select_option('#iChon', '1'); pg.select_option('#iSide', 'M'); clk('#iAdd'); pg.wait_for_timeout(300); step('invited')
        pg.select_option('#iChon', '0'); out['sideHidden'] = pg.evaluate("() => getComputedStyle(document.getElementById('iSideBox')).display")
        pg.evaluate("() => { const s = document.querySelector('#invList .inv[data-p=\"01055556666\"] select[data-a=\"chon\"]'); s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); }"); pg.wait_for_timeout(250); step('scope')
        clk('#invList .inv[data-p="01055556666"] [data-a="share"]'); clk('#invList .inv[data-p="01099998888"] [data-a="del"]'); pg.wait_for_timeout(300); step('deleted')
        # 초대코드
        pg.evaluate("() => settingsNav('invitecode')"); pg.wait_for_timeout(300); pg.fill('#cdLabel', '고모'); pg.select_option('#cdSide', 'M'); clk('#cdMake'); pg.wait_for_timeout(300); step('issued')
        clk('#cdList .inv[data-code="Q7XK21"] .ic-del'); pg.wait_for_timeout(300); step('revoked')
        # 공지
        pg.evaluate("() => settingsNav('broadcast')"); pg.wait_for_timeout(200); clk('#bcSend'); out['bcErr'] = pg.evaluate("() => document.getElementById('bcErr').textContent")
        pg.fill('#bcTitle', '공지'); pg.fill('#bcBody', '내용'); clk('#bcSend'); pg.wait_for_timeout(300); step('broadcast')
        # 차단 해제
        pg.evaluate("() => settingsNav('blocks')"); pg.wait_for_timeout(300); clk('.blk-un'); pg.wait_for_timeout(300); step('unblocked')
        out['log'] = pg.evaluate("() => window._log"); out['errors'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in [k for k in o if k.startswith(('dom:', 'form:'))]:
    same = o[k] == r[k]; print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r[k]))
    if not same:
        a, c = o[k], r[k]; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
        print('  orig :', a[max(0, i-140):i+160]); print('  react:', c[max(0, i-140):i+160])
for k in ['boyClass', 'sideHidden', 'bcErr', 'errors']: print(k, '|', o[k], '|', r[k])
print('log same:', o['log'] == r['log'])
for a, c in itertools.zip_longest(o['log'], r['log'], fillvalue='∅'):
    if a != c: print(' ≠ ' + f'{a[:75]:77s} {c[:75]}')
