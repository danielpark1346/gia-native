from playwright.sync_api import sync_playwright
import json, itertools
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
DATA = r"""() => {
  const T = n => new Date(Date.parse('2026-12-17T03:00:00Z') + n * 60000).toISOString();
  const C = [
    { id: 'c1', post_id: 'p1', body: '너무 귀엽다 https://ex.com/a', created_by: 'u-mom', created_at: T(1), max_chon: 99, vis_side: null },
    { id: 'c2', post_id: 'p1', body: '@엄마 그치', created_by: 'u-me', created_at: T(2), max_chon: 99, vis_side: null, parent_id: 'c1' },
    { id: 'c3', post_id: 'p1', body: '답글2', created_by: 'u-gm', created_at: T(3), max_chon: 99, vis_side: null, parent_id: 'c1' },
    { id: 'c4', post_id: 'p1', body: '답글3', created_by: 'u-mom', created_at: T(4), max_chon: 1, vis_side: 'M', parent_id: 'c1', edited_at: T(5) },
    { id: 'c5', post_id: 'p1', body: '외가에만', created_by: 'u-me', created_at: T(6), max_chon: 2, vis_side: 'M' },
    { id: 'c6', post_id: 'p1', body: '할머니 댓글', created_by: 'u-gm', created_at: T(7), max_chon: 99, vis_side: null }];
  let nid = 100;
  sb.from = t => { window._log.push('from:' + t); const st = { t, ops: [] }; const q = new Proxy({}, { get: (o, k) => {
      if (k === 'then') return res => { const ins = st.ops.find(x => x[0] === 'insert');
        if (st.t === 'post_comments' && st.ops[0][0] === 'select') return res({ data: C.slice(), error: null });
        if (ins) { const r = { id: 'n' + (nid++), created_at: T(50), created_by: 'u-me', ...ins[1][0] }; return res({ data: r, error: null }); }
        return res({ data: null, error: null }); };
      return (...a) => { st.ops.push([k, a]); window._log.push(t + '.' + k + '(' + JSON.stringify(a).replace(/"created_at":"[^"]*",?/g, '').slice(0, 110) + ')'); return q; }; } }); return q; };
  S.posts[1].post_comments = []; S.posts[1]._cmtLoaded = false; S.posts[1]._cmtN = 6; S.posts[1].max_chon = 99; S.openReplies = new Set();
  localStorage.removeItem('jia_cmt_vis'); localStorage.removeItem('jia_cmt_vis_side'); S.albumView = 'feed'; S.albumFilter = 'all'; setTab('album'); renderAlbum();
}"""
CS = NS.replace("getElementById(id)", "getElementById(id)")
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1600}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(DATA)
        pg.evaluate("() => { window._log = []; openPostComments('p1'); }"); pg.wait_for_timeout(400)
        out = {'dom0': pg.evaluate(CS, 'cmtSheet'), 'open': pg.evaluate("() => document.getElementById('cmtSheet').classList.contains('open')")}
        def clk(sel): pg.evaluate(f"() => {{ const e = document.querySelector({json.dumps(sel)}); if (e) e.click(); else window._log.push('MISSING {sel}'); }}"); pg.wait_for_timeout(250)
        def mark(t): pg.evaluate('t => window._log.push("== " + t)', t)
        def typ(v): pg.fill('#cmtSheet .cmt-f input', v, force=True)
        def send(): pg.evaluate("() => { const f = document.querySelector('#cmtSheet .cmt-f'); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }"); pg.wait_for_timeout(400)
        mark('more'); clk('#cmtSheet .more-r'); out['domMore'] = pg.evaluate(CS, 'cmtSheet')
        mark('top comment'); typ('첫 댓글'); send(); out['domAfterTop'] = pg.evaluate(CS, 'cmtSheet')
        mark('reply'); clk('#cmtSheet .cm[data-cid="c4"] [data-ca="reply"]'); out['replyBar'] = pg.evaluate("() => [document.querySelector('#cmtSheet .replying').className, document.querySelector('#cmtSheet .replying').textContent, document.querySelector('#cmtSheet .cmt-f input').value, document.querySelector('#cmtSheet .cmt-f input').placeholder, document.querySelector('#cmtSheet .cvis').textContent]")
        typ(pg.evaluate("() => document.querySelector('#cmtSheet .cmt-f input').value") + '답장이에요'); send()
        out['afterReply'] = pg.evaluate("() => [document.querySelector('#cmtSheet .replying').className, document.querySelector('#cmtSheet .cvis').textContent, document.querySelector('#cmtSheet .cmt-f input').placeholder]")
        mark('reply cancel'); clk('#cmtSheet .cm[data-cid="c6"] [data-ca="reply"]'); clk('#cmtSheet [data-ca="cancel"]'); out['afterCancel'] = pg.evaluate("() => [document.querySelector('#cmtSheet .replying').className, document.querySelector('#cmtSheet .cmt-f input').value]")
        mark('vis'); clk('#cmtSheet .cmt-f .cvis'); out['visSheet'] = pg.evaluate(NS, 'sheet')
        pg.select_option('#cvVis', '1'); pg.select_option('#cvSide', 'P'); clk('#cvOk'); out['chipAfterVis'] = pg.evaluate("() => document.querySelector('#cmtSheet .cmt-f .cvis').textContent")
        typ('친가 가족만'); send()
        mark('edit'); clk('#cmtSheet .cm[data-cid="c5"] [data-ca="edit"]'); out['editDom'] = pg.evaluate("() => document.querySelector('#cmtSheet .cm[data-cid=\"c5\"] .ctx').innerHTML.replace(/ data-[a-z]+=\"[^\"]*\"/g,'')")
        pg.fill('#cmtSheet .cm[data-cid="c5"] .cedit input', '외가에만 (수정)', force=True); clk('#cmtSheet .cm[data-cid="c5"] [data-ca="save"]')
        mark('edit cancel'); clk('#cmtSheet .cm[data-cid="c6"] [data-ca="edit"]'); clk('#cmtSheet .cm[data-cid="c6"] [data-ca="rerender"]')
        mark('delete'); clk('#cmtSheet .cm[data-cid="c1"] [data-ca="del"]')
        out['domEnd'] = pg.evaluate(CS, 'cmtSheet')
        mark('close'); clk('#cmtSheet .cs-x'); pg.wait_for_timeout(400); out['closed'] = pg.evaluate("() => !document.getElementById('cmtSheet') && !document.querySelector('.cs-ov')")
        out['log'] = pg.evaluate("() => window._log.filter(x => !x.startsWith('toast:') || true)"); out['errors'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in ['dom0', 'domMore', 'domAfterTop', 'visSheet', 'domEnd']:
    same = o[k] == r[k]; print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r[k]))
    if not same:
        a, c = o[k], r[k]; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
        print('  orig :', a[max(0, i-150):i+170]); print('  react:', c[max(0, i-150):i+170])
for k in ['open', 'replyBar', 'afterReply', 'afterCancel', 'chipAfterVis', 'editDom', 'closed', 'errors']: print(k, '|', o[k], '|', r[k])
print('log same:', o['log'] == r['log'])
for a, c in itertools.zip_longest(o['log'], r['log'], fillvalue='∅'):
    print((' = ' if a == c else ' ≠ ') + f'{a[:95]:97s}' + ('' if a == c else '\n     ' + c[:95]))
