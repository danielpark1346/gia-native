# v397: 화면 테마 '폰 설정' — 직접 고르기 전엔 새 폰·쓰던 폰 모두 폰의 라이트/다크를 따라감
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for scheme in ('light', 'dark'):
        pg = b.new_context(viewport={'width': 400, 'height': 860}, color_scheme=scheme).new_page()
        pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1200)
        print('새 폰, 폰이', scheme, '→', pg.evaluate("() => [themePref(), themeNow(), document.documentElement.classList.contains('light')]"))
        if scheme == 'light':
            pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(200)
            print('  폰을 다크로 바꾸면 →', pg.evaluate("() => [themeNow(), document.documentElement.classList.contains('light')]"))
            pg.evaluate("() => setTheme('light')"); pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(200)
            print('  직접 라이트 고르면 폰이 다크여도 →', pg.evaluate("() => [themePref(), themeNow()]"))
    pg = b.new_context(viewport={'width': 400, 'height': 860}, color_scheme='light').new_page()
    pg.add_init_script("localStorage.setItem('jia_fam_uid', 'u-old'); localStorage.setItem('gia_theme', JSON.stringify('dark'))")
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1200)
    print('이미 쓰던 폰(예전에 다크로 저장됨), 폰이 light →', pg.evaluate("() => [themePref(), themeNow()]"))
    b.close()
