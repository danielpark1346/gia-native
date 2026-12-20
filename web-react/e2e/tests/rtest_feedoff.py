# 아기 프로필 수유 알림 '알림 없음' (v376): 고르면 간격 0으로 저장(서버가 알림만 끔), 다시 열면 '알림 없음'으로 보임, 앱 안 알림 예약도 안 함
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 1200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500)
    pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    pg.evaluate("""() => { window._rpc = []; DB.rpc.updateBaby = async a => { window._rpc.push(a); const bb = S.babies.find(x => x.id === a.p_id);
        if (bb && a.p_feed_interval_min != null) { bb.feed_alarm = a.p_feed_interval_min !== 0; if (a.p_feed_interval_min) bb.feed_interval_min = a.p_feed_interval_min; } return { error: null }; };
      loadBabies = async () => {}; loadAllBabies = () => {}; renderAlbum = () => {}; }""")
    opts = lambda: pg.evaluate("() => [...document.querySelectorAll('#fInt option')].map(o => o.textContent).join(',')")
    val = lambda: pg.evaluate("() => document.querySelector('#fInt').value")
    pg.evaluate("() => settingsNav('baby', 'b1')"); pg.wait_for_timeout(300)
    print('options      :', opts()); print('before       :', val())
    pg.select_option('#fInt', '0'); pg.evaluate("() => document.querySelector('#fSave').click()"); pg.wait_for_timeout(300)
    print('sent         :', pg.evaluate("() => JSON.stringify(window._rpc.map(a => a.p_feed_interval_min))"))
    pg.evaluate("() => settingsNav('baby', 'b1')"); pg.wait_for_timeout(300); print('reopen       :', val())
    print('alarm on?    :', pg.evaluate("() => feedAlarmOn()"), '| 간격 표시용', pg.evaluate("() => intervalMin()"))
    pg.select_option('#fInt', '210'); pg.evaluate("() => document.querySelector('#fSave').click()"); pg.wait_for_timeout(300)
    pg.evaluate("() => settingsNav('baby', 'b1')"); pg.wait_for_timeout(300)
    print('back on      :', val(), '| sent', pg.evaluate("() => JSON.stringify(window._rpc.map(a => a.p_feed_interval_min))"), '| alarm', pg.evaluate("() => feedAlarmOn()"))
    print('errors', errs[:3]); b.close()
