# v389: 큰 글씨 모드(로고·메뉴 줄은 그대로, 글만 커짐) · 밝은 화면 · 폰 글자 배율 되돌리기
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    fs = lambda sel: pg.evaluate("s => { const e = document.querySelector(s); return e ? Math.round(parseFloat(getComputedStyle(e).fontSize) * 10) / 10 : null; }", sel)
    print('기본: 큰 글씨', pg.evaluate("() => bigTextOn()"), '| 테마', pg.evaluate("() => themeNow()"), '| 본문', fs('body'), '| 로고', fs('.wordmark'), '| 아래 탭', fs('#tabs button span'))
    pg.screenshot(path='/tmp/disp_dark.png')
    pg.evaluate("() => openSettings()"); pg.wait_for_timeout(500)
    print('설정 줄:', pg.evaluate("() => ['mBig0','mBig1','mBig2','mThemeSys','mThemeLight','mThemeDark'].map(i => document.getElementById(i) ? i + '=' + document.getElementById(i).getAttribute('aria-checked') : i + ' 없음').join(' ')"))
    for i, nm in ((1, '크게'), (2, '더 크게')):
        pg.click('#mBig%d' % i); pg.wait_for_timeout(200)
        print(nm + ':', pg.evaluate("i => document.getElementById('mBig' + i).getAttribute('aria-checked')", i), '| 본문', fs('body'), '| 로고', fs('.wordmark'), '| 아래 탭', fs('#tabs button span'))
    pg.click('#mThemeLight'); pg.wait_for_timeout(200)
    print('밝은 화면 켬:', pg.evaluate("() => document.documentElement.classList.contains('light')"), '| 배경', pg.evaluate("() => getComputedStyle(document.body).backgroundColor"))
    pg.screenshot(path='/tmp/disp_set.png')
    pg.evaluate("() => closeModal()"); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/disp_light_big.png')
    pg.evaluate("() => setBigText(0)"); pg.wait_for_timeout(200); pg.screenshot(path='/tmp/disp_light.png')
    pg.evaluate("() => setTab('chat')"); pg.wait_for_timeout(500); pg.screenshot(path='/tmp/disp_light_chat.png')
    pg.evaluate("() => setTab('today')"); pg.wait_for_timeout(500); pg.screenshot(path='/tmp/disp_light_today.png')
    # 폰 글자 배율 1.5배를 흉내: 되돌리는 값이 1/1.5 로 들어가는지
    print('배율 1.5 흉내 → --inv', pg.evaluate("() => { const o = sysTextZoom; sysTextZoom = () => 1.5; LS.set('gia_bigtext', null); localStorage.removeItem('gia_bigtext'); applyDisplay(); const r = [getComputedStyle(document.documentElement).getPropertyValue('--inv').trim(), bigTextOn()]; sysTextZoom = o; return r; }"))
    pg.reload(); pg.wait_for_timeout(1200)
    print('다시 열어도 밝은 화면 유지:', pg.evaluate("() => document.documentElement.classList.contains('light')"))
    print('errors', errs[:3]); b.close()
