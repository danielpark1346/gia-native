# v388: 크게 보기 위쪽 — 날짜·위치(왼쪽)와 장수 표시(오른쪽 ✕ 옆)가 안 겹침
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 860})
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    pg.evaluate("""() => { const p = S.posts.find(x => x.post_photos.length > 1) || S.posts.find(x => x.post_photos.length); const g = postGallery(p); const it = [...g, ...g].map(x => ({ ...x, taken: '2026-12-18T07:19:00Z', place: '서울 송파구 석촌동' })); openViewer(it, { idx: 0 }); }""")
    pg.wait_for_timeout(600)
    o = pg.evaluate("""() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; }; return { date: r('.viewer-date'), count: r('.vcount'), x: r('.viewer-x') }; }""")
    print('날짜 있음', bool(o['date']), '| 장수 있음', bool(o['count']), '| 날짜-장수 안 겹침', bool(o['date'] and o['count'] and o['date'][1] <= o['count'][0]), '| 장수-닫기 안 겹침', bool(o['count'] and o['x'] and o['count'][1] <= o['x'][0]))
    pg.screenshot(path='/tmp/vshot.png', clip={'x':0,'y':0,'width':400,'height':110}); b.close()
