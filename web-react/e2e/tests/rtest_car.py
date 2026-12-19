exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
PREPF = r"""() => { S.albumView = 'feed'; S.albumFilter = 'all';
  const p = S.posts.find(x => x.post_photos.length >= 1);
  const b0 = p.post_photos[0];
  p.post_photos = [{ ...b0, id: 'x0', sort: 0, kind: 'image' }, { ...b0, id: 'x1', sort: 1, kind: 'video', poster: null }, { ...b0, id: 'x2', sort: 2, kind: 'image' }];
  window._pid = p.id; setTab('album'); renderAlbum(); }"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    for name in ['orig','react']:
        pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB); pg.evaluate(PREPF); pg.wait_for_timeout(500)
        out = {}
        sel = lambda: f'.card[data-id="{pg.evaluate("() => window._pid")}"]'
        card = sel()
        out['init'] = outer(pg, card + ' .car-w')
        state = lambda: pg.evaluate(f"""() => {{ const c = document.querySelector('{card}'); const v = c.querySelector('video');
          return [c.querySelector('.cnt')?.textContent, c.querySelector('.vmute')?.textContent, v ? v.muted : null, v ? v.paused : null]; }}""")
        pg.evaluate(f"() => document.querySelector('{card}').scrollIntoView({{block: 'center'}})"); pg.wait_for_timeout(300)
        for i in [1, 2, 0]:
            pg.evaluate(f"() => {{ const c = document.querySelector('{card} .car'); c.scrollLeft = c.clientWidth * {i}; }}"); pg.wait_for_timeout(300)
            out[f'slide{i}'] = state()
        pg.evaluate(f"() => {{ const c = document.querySelector('{card} .car'); c.scrollLeft = c.clientWidth * 1; }}"); pg.wait_for_timeout(300)
        pg.evaluate(f"() => document.querySelector('{card} .vmute').click()"); pg.wait_for_timeout(300)
        out['unmuted'] = state()
        pg.evaluate(f"() => document.querySelector('{card} .vmute').click()"); pg.wait_for_timeout(300)
        out['muted'] = state()
        pg.evaluate("() => renderAlbum()"); pg.wait_for_timeout(300)
        out['afterRerender'] = state()
        out['errs'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o: print(k, 'SAME' if o[k] == r[k] else 'DIFF', '|', str(o[k])[:200], '|', '' if o[k] == r[k] else str(r[k])[:200])
