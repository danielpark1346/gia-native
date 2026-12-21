import re, json
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_run.py').read()
SETUP = re.search(r'SETUP = r"""(.*?)"""', src, re.S).group(1)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []
    pg.route('**/*', lambda r: r.abort() if not r.request.url.startswith(('http://localhost','http://127.0.0.1')) else r.continue_())
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500)
    pg.evaluate(SETUP)
    pg.evaluate("() => { document.querySelectorAll('.screen').forEach(e => e.classList.add('hidden')); const a = document.getElementById('s-app'); a.classList.remove('hidden'); a.style.display = ''; }")
    # 영상: 썸네일 없음(p21) / 썸네일 주소가 깨짐(p24)
    pg.evaluate("""() => { const V = 'http://127.0.0.1:8771/v.webm';
      S.posts.forEach(p => p.post_photos.forEach(ph => { if (ph.kind === 'video') { S.urls[ph.path] = { url: V + '?k=' + ph.path, exp: 9e15 }; if (ph.path === 'u/p21.jpg') ph.poster = null; else S.urls[ph.poster] = { url: 'http://127.0.0.1:8771/nope.jpg', exp: 9e15 }; } }));
      S.albumView = 'grid'; S.albumFilter = 'all'; renderAlbum(); }""")
    pg.wait_for_timeout(500)
    for _ in range(3): pg.mouse.wheel(0, 600); pg.wait_for_timeout(300)
    pg.wait_for_timeout(6000)
    r = pg.evaluate("""async () => { const cells = [...document.querySelectorAll('.vcell')];
      const info = await Promise.all(cells.map(c => { const im = c.querySelector('img'); if (!im) return Promise.resolve(null);
        return new Promise(res => { const t = new Image(); t.onload = () => res({ data: im.src.startsWith('data:image/jpeg'), w: t.naturalWidth, h: t.naturalHeight }); t.onerror = () => res({ bad: im.src.slice(0, 40) }); t.src = im.src; }); }));
      return { n: cells.length, info }; }""")
    print('grid', json.dumps(r))
    pg.evaluate("() => { S.posts = S.posts.filter(p => p.post_photos.some(ph => ph.kind === 'video')).slice(0, 2); S.posts.forEach(p => { p.post_photos = p.post_photos.filter(ph => ph.kind === 'video'); }); S.postsRaw = S.posts; S.postsHasMore = false; S.albumView = 'feed'; renderAlbum(); }")
    pg.wait_for_timeout(6000)
    r2 = pg.evaluate("() => [...document.querySelectorAll('video.feedvid')].map(v => (v.getAttribute('poster') || 'none').slice(0, 22))")
    print('feed posters', r2)
    n = pg.evaluate("""() => new Promise(res => { const rq = indexedDB.open('gia_frames2', 1); rq.onsuccess = () => { const g = rq.result.transaction('f').objectStore('f').getAll(); g.onsuccess = () => res(g.result.map(x => x.d.length)); }; rq.onerror = () => res(-1); })""")
    print('stored frames', n, 'pageerrors', errs[:3])
    b.close()
