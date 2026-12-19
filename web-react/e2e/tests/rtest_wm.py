exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig','react']:
        pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB)
        pg.evaluate("() => { setDev = async d => { window._log.push('setDev:' + JSON.stringify(d)); S.dev = d; }; openDevPicker = () => window._log.push('devPicker'); window._log = []; }")
        out = {}
        pg.evaluate("() => { S.me.phone = '01099990000'; renderHeader(); for (let i = 0; i < 5; i++) document.getElementById('babyName').click(); }")
        pg.evaluate("() => { S.me.phone = DEV_PHONE; renderHeader(); for (let i = 0; i < 4; i++) document.getElementById('babyName').click(); }"); pg.wait_for_timeout(1700)
        pg.evaluate("() => { document.getElementById('babyName').click(); }")
        pg.evaluate("() => { for (let i = 0; i < 5; i++) document.getElementById('babyName').click(); }")
        pg.evaluate("() => { S.dev = { chon: 1 }; for (let i = 0; i < 5; i++) document.getElementById('babyName').click(); }")
        out['wm'] = outer(pg, '.baby'); out['log'] = pg.evaluate("() => window._log"); out['errs'] = errs[:3]; res[name] = out; pg.close()
    b.close()
for k in res['orig']: print(k, 'SAME' if res['orig'][k] == res['react'][k] else 'DIFF', '|', res['orig'][k], '|', res['react'][k])
