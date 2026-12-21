# v386: 다음 페이지 사진을 화면에 나오기 전에 미리 받아 둠(한 번에 6장, 같은 주소 한 번)
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    out = pg.evaluate("""async () => {
      const seen = []; const OI = window.Image;
      window.Image = function () { const im = new OI(); const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
        Object.defineProperty(im, 'src', { set(v) { seen.push(v); }, get() { return ''; } }); setTimeout(() => im.onerror && im.onerror(), 5); return im; };
      const n = S.posts.reduce((a, p) => a + p.post_photos.length, 0);
      warmPosts(S.posts); warmPosts(S.posts);   // 두 번 불러도 같은 주소는 한 번
      await new Promise(r => setTimeout(r, 300));
      window.Image = OI;
      return { photos: n, warmed: seen.length, uniq: new Set(seen).size, empty: seen.filter(x => !x).length };
    }""")
    print('사진', out['photos'], '| 미리 받은 주소', out['warmed'], '| 중복 없음', out['warmed'] == out['uniq'], '| 빈 주소', out['empty'])
    print('errors', errs[:3]); b.close()
