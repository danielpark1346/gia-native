# 아이폰 앱 카메라 권한 확인 (v375): 허용 → 바로 열기 / 거부 → 설정 안내 / 통화 중 → 안내 / 안드로이드·웹 → 그대로
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500)
    pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    pg.evaluate("""() => { setTab('chat'); openRoom('family');
      window._ev = []; const cam = document.getElementById('chatCam'); cam.click = () => window._ev.push('camera-open');
      toast = (m) => window._ev.push('toast:' + m); ask = async m => window.confirm(m); window.confirm = (m) => { window._ev.push('confirm'); return window._yes; };
      window._plat = 'ios'; window.Capacitor = { isNativePlatform: () => true, getPlatform: () => window._plat };
      window._gum = 'ok'; window._gumCalls = 0;
      Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => { window._gumCalls++; if (window._gum === 'ok') return { getTracks: () => [{ stop() { window._ev.push('track-stop'); } }] };
        const e = new Error('x'); e.name = window._gum; throw e; } }, configurable: true }); }""")
    def run(setup, label):
        pg.evaluate(f"async () => {{ window._ev = []; window._gumCalls = 0; {setup}; await openChatCam(); }}"); pg.wait_for_timeout(100)
        print(f'{label:34s}', pg.evaluate("() => window._ev.join(' ')"), '| 권한확인', pg.evaluate('() => window._gumCalls'), '번')
    run("_camOk = false; window._gum = 'NotAllowedError'; window._yes = false", '아이폰 · 거부됨 · 취소')
    run("_camOk = false; window._gum = 'NotAllowedError'; window._yes = true; window._href = null", '아이폰 · 거부됨 · 설정 열기')
    run("_camOk = false; window._gum = 'NotReadableError'", '아이폰 · 통화 중')
    run("_camOk = false; window._gum = 'ok'", '아이폰 · 허용됨(처음)')
    run("window._gum = 'NotAllowedError'", '아이폰 · 두 번째 누름(확인 생략)')
    run("_camOk = false; window._plat = 'android'; window._gum = 'NotAllowedError'", '안드로이드 · 그대로 열기')
    print('errors', errs[:3]); b.close()
