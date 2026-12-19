from playwright.sync_api import sync_playwright
import json, itertools
src = open('/tmp/rtest_chat.py').read(); exec(src.split('res = {}')[0])
PREP = r"""() => { const chain = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? (res => res({ data: null, error: null })) : chain(), apply: () => chain() }); sb = chain();
  S.online = new Set(['u-mom']); S.members['u-gm'].last_seen = Date.now() - 9 * 864e5; S.members['u-me'].bio = ''; S.members['u-mom'].bio = '지아 엄마예요 🌸';
  S.members['u-me'].visit_count = 40; S.members['u-me'].active_sec = 9000; Date.now = (n => () => n)(Date.now());
  show('app'); document.getElementById('install')?.classList.add('hidden'); }"""
SPY = r"""() => { window._c = []; const spy = n => (...a) => { window._c.push(n + ':' + a.filter(x => typeof x !== 'object' || x === null).map(String).join(',')); };
  openViewer = (u, o) => window._c.push('viewer'); openVisitHistory = spy('visits'); openDM = spy('dm'); openUserActions = spy('more'); openAvatarChooser = spy('photo'); openRename = spy('rename');
  setTab = spy('tab'); }"""
NS = NORMC.replace("getElementById(id)", "getElementById(id)")
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1400}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
        out = {}
        for u in ['u-me', 'u-mom', 'u-gm']:
            pg.evaluate(f"() => openProfile('{u}')"); out['dom:' + u] = pg.evaluate(NS, 'sheet'); out['tall:' + u] = pg.evaluate("() => document.getElementById('sheet').classList.contains('tall')")
        pg.evaluate(SPY)
        def clk(sel): pg.evaluate(f"() => {{ const e = document.querySelector({json.dumps(sel)}); if (e) e.click(); else window._c && window._c.push('missing'); }}"); pg.wait_for_timeout(50)
        pg.evaluate("() => openProfile('u-mom')")
        for sel in ['#prVhist', '#prDM', '#prMore', '#sheet .prof-av img', '#sheet .gi']: pg.evaluate(f"() => window._c.push('--{sel}')"); clk(sel)
        out['modalHiddenAfterGoPost'] = pg.evaluate("() => document.getElementById('modal').classList.contains('hidden')")
        pg.evaluate("() => openProfile('u-me')")
        for sel in ['#prPhoto', '#prPhoto2', '#prName']: pg.evaluate(f"() => window._c.push('--{sel}')"); clk(sel)
        clk('#prBio'); out['bioEditor'] = pg.evaluate("() => !!document.querySelector('#bioIn') && !!document.querySelector('#bioOk')")
        pg.fill('#bioIn', '새 소개'); 
        pg.evaluate("() => { window._rpc = null; sb = new Proxy(function(){}, { get: (t, k) => k === 'rpc' ? ((n, a) => { window._rpc = n + ':' + JSON.stringify(a); return Promise.resolve({ error: null }); }) : (() => ({ then: r => r({ data: [], error: null }) })) }); loadMembers = async () => {}; }")
        clk('#bioOk'); pg.wait_for_timeout(200); out['bioRpc'] = pg.evaluate("() => window._rpc")
        # 닫기, 기존 문자열 시트와 번갈아 열기
        clk('#sheet [data-close]'); out['closed'] = pg.evaluate("() => document.getElementById('modal').classList.contains('hidden') && document.getElementById('sheet').innerHTML === ''")
        pg.evaluate("() => openProfile('u-mom')"); pg.evaluate("() => openModal('<div class=sheet-h><h3>예전 시트</h3><button data-close>✕</button></div>')")
        out['legacyAfterReact'] = pg.evaluate("() => document.querySelector('#sheet h3').textContent")
        pg.evaluate("() => openProfile('u-gm')"); out['reactAfterLegacy'] = pg.evaluate("() => document.querySelector('#sheet h3').textContent.trim().slice(0, 10)")
        out['calls'] = pg.evaluate("() => window._c"); out['errors'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in [k for k in o if k.startswith('dom:')]:
    same = o[k] == r[k]; print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r[k]))
    if not same:
        a, c = o[k], r[k]; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
        print('  orig :', a[max(0, i-160):i+160]); print('  react:', c[max(0, i-160):i+160])
for k in ['tall:u-me', 'modalHiddenAfterGoPost', 'bioEditor', 'bioRpc', 'closed', 'legacyAfterReact', 'reactAfterLegacy', 'errors']: print(k, '|', o[k], '|', r[k])
print('calls same:', o['calls'] == r['calls'])
for a, c in itertools.zip_longest(o['calls'], r['calls'], fillvalue='∅'): print(('   ' if a == c else ' ≠ ') + f'{a:32s} {c}')
