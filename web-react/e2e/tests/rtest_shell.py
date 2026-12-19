exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
EX = r"""() => { const L = x => window._log.push(x);
  openSettings = () => L('settings'); openNotiInbox = () => L('bell'); openProfile = u => L('profile:' + u);
  pushActive = async () => true; window._log = []; }"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig','react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1400}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB); pg.evaluate(EX)
        out = {}
        def step(k, js, sels, wait=250):
            try: pg.evaluate("async () => { " + js + " }")
            except Exception as e: out[k + '!'] = str(e)[:150]
            pg.wait_for_timeout(wait)
            for s_ in sels: out[k + ' ' + s_] = outer(pg, s_)
        step('init', "S.albumView = 'feed'; renderHeader(); setTab('album'); renderAlbum(); renderBadge(); renderSectionDots(); await renderBell();", ['#tabs', '.me', '.bar', '#fab'])
        step('tab-today', "document.querySelector('#tabs [data-tab=\"today\"]').click()", ['#tabs', '#btnAdd'])
        step('tab-chat', "document.querySelector('#tabs [data-tab=\"chat\"]').click()", ['#tabs', '#btnAdd'])
        step('dots', "S.unseen = { today: 2, cal: 0, album: 1, feed: 0 }; renderSectionDots(); S.allMsgs.forEach(m => m.created_by = Object.keys(S.members)[1]); S.reads = {}; renderBadge();", ['#tabs'])
        step('tab-album', "document.querySelector('#tabs [data-tab=\"album\"]').click()", ['#tabs', '#btnAdd'])
        step('bell', "S.notis = [{ id: 1 }]; await renderBell();", ['#btnBell'])
        step('clicks', "document.getElementById('btnSettings').click(); document.getElementById('btnBell').click(); document.getElementById('btnName').click();", [])
        step('grid', "document.querySelector('#albumView [data-v=\"grid\"]').click()", ['.bar'])
        step('feed', "document.querySelector('#albumView [data-v=\"feed\"]').click()", ['.bar'])
        step('cal', "document.getElementById('btnCal').click()", [])
        out['calOpen'] = pg.evaluate("() => (document.querySelector('#sheet h3') || {}).textContent"); pg.evaluate("() => closeModal()")
        step('add', "document.getElementById('btnAdd').click()", [])
        out['addOpen'] = pg.evaluate("() => (document.querySelector('#sheet h3') || {}).textContent"); pg.evaluate("() => closeModal()")
        step('fab', "document.getElementById('fab').click()", ['#fab'])
        out['fabOpen'] = pg.evaluate("() => (document.querySelector('#sheet h3') || {}).textContent")
        out['view'] = pg.evaluate("() => S.albumView"); out['log'] = pg.evaluate("() => window._log.filter(x => !x.startsWith('toast'))"); out['errs'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o:
    same = o[k] == r.get(k)
    if not same and isinstance(o[k], str) and len(o[k]) > 150:
        a, c = o[k], r.get(k) or ''; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
        print(k, 'DIFF', len(a), len(c)); print('  orig :', a[max(0, i-120):i+160]); print('  react:', c[max(0, i-120):i+160])
    else: print(k, 'SAME' if same else 'DIFF', '|', str(o[k])[:150], '|', '' if same else str(r.get(k))[:150])
