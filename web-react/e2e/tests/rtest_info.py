# v379: 피드 날짜 머리줄 없음(카드에 날짜) / 앨범 연도 구분선 / 뷰어 위에 찍은 날짜(연도·시각)+위치
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 1600}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    # 해를 넘는 게시물 하나 추가 + 사진에 찍은 시각·위치
    pg.evaluate("""() => { const p0 = S.posts[0];
      const old = JSON.parse(JSON.stringify(p0)); old.id = 'pold'; old.taken_on = '2025-12-31'; old.created_at = '2025-12-31T03:00:00Z';
      old.post_photos = (old.post_photos || []).map((ph, i) => ({ ...ph, id: 'o' + i, path: 'x/old' + i + '.jpg' }));
      S.posts.push(old);
      (p0.post_photos || []).forEach(ph => { ph.taken_at = '2026-12-19T11:57:43Z'; ph.place = '서울 송파구 석촌동'; });
      S.albumView = 'feed'; renderAlbum(); }""")
    pg.wait_for_timeout(500)
    print('피드 날짜 머리줄 수 :', pg.evaluate("() => document.querySelectorAll('#feed .dayhead').length"))
    print('피드 카드 시각들   :', pg.evaluate("() => [...new Set([...document.querySelectorAll('#feed .card')].map(c => (c.querySelector('.meta, .when, small') || {}).textContent || '').map(t => t.split('·')[0].trim()))].slice(0, 6)"))
    pg.evaluate("() => { S.albumView = 'grid'; renderAlbum(); }"); pg.wait_for_timeout(500)
    print('앨범 연도 구분선   :', pg.evaluate("() => [...document.querySelectorAll('#feed .yearsep')].map(e => e.textContent)"))
    print('앨범 날짜 머리줄 수 :', pg.evaluate("() => document.querySelectorAll('#feed .dayhead').length"))
    pg.evaluate("() => { const p0 = S.posts[0]; openViewer(postGallery(p0), { idx: 0 }); }"); pg.wait_for_timeout(400)
    print('뷰어 위 정보       :', pg.evaluate("() => (document.querySelector('.viewer-date') || {}).innerText"))
    pg.evaluate("() => { closeViewer(); const o = S.posts.find(x => x.id === 'pold'); openViewer(postGallery(o), { idx: 0 }); }"); pg.wait_for_timeout(400)
    print('정보 없는 사진     :', pg.evaluate("() => (document.querySelector('.viewer-date') || {}).innerText"))
    pg.screenshot(path='/tmp/info_viewer.png')
    print('errors', errs[:3]); b.close()
