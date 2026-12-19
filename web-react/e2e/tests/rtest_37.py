exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
EX = r"""() => { const L = x => window._log.push(x);
  ggOpenLink = (g, pl) => L('ggOpen:' + (g && (g.id || g.title)) + ':' + pl); openGonggu = i => L('gonggu:' + i); openMediaSheet = (p, ph) => L('media:' + p.id + ':' + (ph.id || ph.path));
  S.gg = [{ id: 'g1', title: '하기스', image_url: 'g.jpg', price: 1000 }]; S.cp = [{ id: 'c1', title: '쿠팡 기저귀', url: 'https://c' }];
  S.albumView = 'feed'; S.albumFilter = 'all'; setTab('album'); renderAlbum(); window._log = []; }"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig','react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1400}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB); pg.evaluate(EX); pg.wait_for_timeout(400)
        out = {}
        out['hasAds'] = pg.evaluate("() => [!!document.querySelector('#feed .gg-card'), !!document.querySelector('#feed .cp-row')]")
        def clk(sel): pg.evaluate(f"() => {{ const e = document.querySelector({json.dumps(sel)}); e ? e.click() : window._log.push('MISSING {sel}'); }}"); pg.wait_for_timeout(200)
        clk('#feed .gg-card .gg-buy'); clk('#feed .gg-card .gg-b b'); clk('#feed .cp-row .cp-t')
        # 길게 누르기 (사진 있는 카드, 두 번째 사진으로 넘긴 뒤)
        cid = pg.evaluate("() => { const c = [...document.querySelectorAll('#feed .card')].find(c => c.querySelectorAll('.car > *').length > 1) || [...document.querySelectorAll('#feed .card')].find(c => c.querySelector('.car')); c.scrollIntoView({block:'center'}); const car = c.querySelector('.car'); car.scrollLeft = car.clientWidth; return c.dataset.id; }")
        pg.wait_for_timeout(300)
        bx = pg.evaluate(f"() => {{ const r = document.querySelector('.card[data-id=\"{cid}\"] .card-h').getBoundingClientRect(); return [r.left + 60, r.top + r.height/2]; }}")
        pg.mouse.move(*bx); pg.mouse.down(); pg.wait_for_timeout(700); pg.mouse.up(); pg.wait_for_timeout(200)
        # 고정 틀
        pg.evaluate("() => { renderHeader(); renderBadge(); updateAddBtn(); }"); pg.wait_for_timeout(200)
        out['shell'] = [outer(pg, s) for s in ['#babyName', '#myName', '.js-today', '#btnAdd', '#chatBadge']] + [pg.evaluate("() => [...document.querySelectorAll('.js-baby')].map(e => e.textContent).join(',')")]
        for t in ['chat', 'today', 'feed', 'cal', 'album']:
            pg.evaluate(f"() => {{ setTab('{t}'); updateAddBtn(); }}"); pg.wait_for_timeout(150)
            out['add-' + t] = outer(pg, '#btnAdd')
        pg.evaluate("() => { S.allMsgs.forEach(m => m.created_by = Object.keys(S.members)[1]); S.reads = {}; renderBadge(); }"); pg.wait_for_timeout(150)
        out['badge-n'] = outer(pg, '#chatBadge')
        pg.evaluate("() => { setTab('album'); document.getElementById('btnAdd').click(); }"); pg.wait_for_timeout(300)
        out['addClick'] = pg.evaluate("() => (document.querySelector('#sheet h3') || {}).textContent")
        out['log'] = pg.evaluate("() => window._log.filter(x => !x.startsWith('toast'))"); out['errs'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o: print(k, 'SAME' if o[k] == r[k] else 'DIFF', '|', str(o[k])[:260], '|', '' if o[k] == r[k] else str(r[k])[:260])
