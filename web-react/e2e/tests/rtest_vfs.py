# v382: 영상의 휴대폰 자체 전체화면 대신 우리 크게 보기(날짜·위치·저장)로
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 1400}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    pg.evaluate("() => { S.albumView = 'feed'; renderAlbum(); }"); pg.wait_for_timeout(600)
    n = pg.evaluate("() => document.querySelectorAll('#feed video.feedvid').length")
    print('피드 영상 수:', n, '| 피드 전체화면 버튼 살아있음:', pg.evaluate("() => [...document.querySelectorAll('#feed video.feedvid')].every(v => !(v.getAttribute('controlslist') || '').includes('nofullscreen'))"))
    if n:
        pg.evaluate("async () => { const v = document.querySelector('#feed video.feedvid'); try { await v.requestFullscreen(); } catch (e) { window._fsErr = String(e); } }")
        pg.wait_for_timeout(900)
        print('전체화면 눌림 → 크게 보기 열림:', pg.evaluate("() => !document.getElementById('viewer').classList.contains('hidden')"), '| 휴대폰 전체화면 남음:', pg.evaluate("() => !!document.fullscreenElement"), pg.evaluate("() => window._fsErr || ''"))
        print('크게 보기 영상도 전체화면 버튼 숨김:', pg.evaluate("() => { const v = document.querySelector('#viewer video'); return v ? (v.getAttribute('controlslist') || '').includes('nofullscreen') : 'no-video' }"))
    print('errors', errs[:3]); b.close()
