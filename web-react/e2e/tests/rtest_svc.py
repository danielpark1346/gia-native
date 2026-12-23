exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
EXTRA = r"""() => {
  const rows = [{ id: 'c1', story_id: 's3', body: '예쁘다', created_by: Object.keys(S.members)[1], created_at: new Date(Date.now() - 120e3).toISOString(), max_chon: 99, vis_side: null },
                { id: 'c2', story_id: 's3', body: '외가만', created_by: S.me.user_id, created_at: new Date(Date.now() - 60e3).toISOString(), max_chon: 2, vis_side: 'M' }];
  const realFrom = sb.from;
  sb.from = t => { const st = []; const q = new Proxy({}, { get: (o, k) => {
      if (k === 'then') return res => res({ data: t === 'story_comments' && st[0] === 'select' ? rows : null, error: null });
      return (...a) => { st.push(k); window._log.push(t + '.' + k + '(' + JSON.stringify(a).slice(0, 90) + ')'); return q; }; } }); return q; };
  sb.storage = { from: () => ({ remove: async a => window._log.push('rm:' + a.join(',')) }) };
  ask = async m => window.confirm(m); window.confirm = () => true;
  S.stories.push({ id: 's4', created_by: S.me.user_id, kind: 'image', media_path: 'u/mine.jpg', created_at: new Date(Date.now() - 100e3).toISOString(), expires_at: new Date(Date.now() + 9e7).toISOString() });
  window._log = [];
}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    res = {}
    for name in ['orig','react']:
        pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB); pg.evaluate(EXTRA)
        out = {}
        pg.evaluate("() => openStoryViewer(Object.values(S.members)[2].phone)"); pg.wait_for_timeout(300)
        pg.evaluate("() => document.querySelector('.sv-cmtbtn').click()"); pg.wait_for_timeout(400)
        out['cmts'] = outer(pg, '.sv-cmts')
        pg.fill('#scIn', '새 댓글'); pg.select_option('#scVis', '1'); pg.press('#scIn', 'Enter'); pg.wait_for_timeout(400)
        pg.evaluate("() => document.querySelector('.sc-del[data-cd=\"c2\"]').click()"); pg.wait_for_timeout(400)
        pg.evaluate("() => document.querySelector('.sc-x').click()"); pg.wait_for_timeout(300)
        out['closedPanel'] = pg.evaluate("() => !document.querySelector('.sv-cmts') && !!document.querySelector('.sv-ov')")
        pg.evaluate("() => document.querySelector('.sv-x').click()"); pg.wait_for_timeout(200)
        pg.evaluate("() => openStoryViewer(S.me.phone)"); pg.wait_for_timeout(300)
        out['mine'] = outer(pg, '.sv-foot')
        if name == 'react':   # 앱 확인 창: 취소하면 그대로 이어 보고, 묻는 동안엔 다음 스토리로 안 넘어감
            pg.evaluate("() => document.querySelector('.sv-del').click()"); pg.wait_for_timeout(300); w = lambda: pg.evaluate("() => [...document.querySelectorAll('.sv-bar i')].map(i => i.style.width).join()")
            w0 = w(); pg.wait_for_timeout(500); print('ask pauses', w0 == w()); pg.evaluate("() => document.querySelector('#askNo').click()"); pg.wait_for_timeout(300); w1 = w(); pg.wait_for_timeout(500)
            print('ask no -> resumes', w1 != w(), 'open', pg.evaluate("() => !!document.querySelector('.sv-ov') && !document.querySelector('.ask')"))
        pg.evaluate("() => document.querySelector('.sv-del').click()"); pg.wait_for_timeout(300); pg.evaluate("() => document.querySelector('#askOk')?.click()"); pg.wait_for_timeout(500)
        out['afterDel'] = pg.evaluate("() => !document.querySelector('.sv-ov')")
        out['log'] = [x for x in pg.evaluate("() => window._log") if not x.startswith('seen')]; out['errs'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o:
    same = o[k] == r[k]; print(k, 'SAME' if same else 'DIFF')
    if not same:
        a, c = str(o[k]), str(r[k]); i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), 0); print('  orig :', a[max(0,i-150):i+200]); print('  react:', c[max(0,i-150):i+200])
