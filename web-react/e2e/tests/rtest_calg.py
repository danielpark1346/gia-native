from playwright.sync_api import sync_playwright
import json
src = open('/tmp/rtest_cal.py').read(); exec(src.split('\nres = {}\n')[0])
T = r"""([sel, dx, dy]) => { const el = document.querySelector(sel); const r = el.getBoundingClientRect(), x = r.left + 30, y = r.top + 10;
  const t = (X, Y) => new Touch({ identifier: 1, target: el, clientX: X, clientY: Y });
  el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(x, y)], changedTouches: [t(x, y)], bubbles: true }));
  el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(x + dx, y + dy)], bubbles: true }));
  el.dispatchEvent(new MouseEvent('click', { bubbles: true })); }"""
HOLD = r"""async sel => { const el = document.querySelector(sel); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await new Promise(r => setTimeout(r, 700));
  el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); }"""
ST = r"""() => S.calView + '|' + (document.getElementById('modal').classList.contains('hidden') ? '-' : (document.querySelector('#sheet h3') || {}).textContent)"""
G = [('swipe-left', 'T', '#cmGrid', -120, 5), ('swipe-left2', 'T', '#cmTodoView', -120, 5), ('swipe-left3', 'T', '#cmHealth .hr-h', -120, 5),
     ('swipe-right', 'T', '#cmHealth .hr-h', 120, 5), ('swipe-vert', 'T', '#cmTodoView', -70, 60), ('to-health', 'T', '#cmTodoView', -120, 5),
     ('card-noswipe', 'T', '.hr-card[data-id="h1"] .hr-open', 120, 5), ('close', 'C', 0, 0, 0),
     ('card-swipe-edit', 'T', '.hr-card[data-id="h1"] .hr-open', -120, 5), ('close2', 'C', 0, 0, 0),
     ('hold-rec', 'H', '.hr-card[data-id="h1"] .hr-open', 0, 0), ('close3', 'C', 0, 0, 0),
     ('hold-ev', 'H', '.hr-card[data-ev="e2"] .hr-open', 0, 0), ('close4', 'C', 0, 0, 0),
     ('hold-other', 'H', '.hr-card[data-id="h3"] .hr-open', 0, 0), ('close5', 'C', 0, 0, 0),
     ('tap-other', 'K', '.hr-card[data-id="h3"] .hr-open', 0, 0)]
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 900}, has_touch=True); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CAL); pg.evaluate("() => { S.members['u-gm'].chon = 2; setTab('cal'); }"); pg.wait_for_timeout(300); out = {}
        for sid, k, sel, dx, dy in G:
            try:
                if k == 'T': pg.evaluate(T, [sel, dx, dy])
                elif k == 'H': pg.evaluate(HOLD, sel)
                elif k == 'K': pg.click(sel)
                else: pg.evaluate("() => closeModal()")
                pg.wait_for_timeout(350); out[sid] = pg.evaluate(ST)
            except Exception as e: out[sid] = 'ERR ' + str(e)[:150]
        out['errs'] = errs; res[name] = out; pg.close()
    b.close()
for sid, *_ in G: print('SAME' if res['orig'][sid] == res['react'][sid] else 'DIFF', sid, res['orig'][sid], '|', res['react'][sid])
print(res['orig']['errs'], res['react']['errs'])
