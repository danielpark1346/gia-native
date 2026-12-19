from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_chat.py').read(); exec(src.split('res = {}')[0])
ADD = r"""() => { const t0 = Date.now(); S.allMsgs = S.allMsgs.filter(m => m.room !== 'family');
  const V = (id, by, w, h, min) => ({ id, room: 'family', created_by: by, created_at: new Date(t0 - min * 60000).toISOString(), kind: 'video', media_path: 'u/p21.jpg', media_poster: 'u/p21-p.jpg', width: w, height: h, body: '' });
  S.allMsgs.push(V(500, 'u-mom', 720, 1280, 44), V(501, 'u-mom', 720, 1280, 43), V(502, 'u-mom', 1080, 1920, 42), V(503, 'u-mom', null, null, 41), V(510, 'u-me', 720, 1280, 40), V(511, 'u-me', 720, 1280, 39));
  show('app'); document.getElementById('install')?.classList.add('hidden'); pickRoomMsgs(); S.chatView = 'room'; S.room = 'family'; setTab('chat'); renderChat(true); }"""
M = r"""() => [...document.querySelectorAll('#chat .mrow')].filter(r => r.querySelector('video')).map(r => { const v = r.querySelector('video').getBoundingClientRect(); return r.dataset.id + ':' + Math.round(v.width) + 'x' + Math.round(v.height) + (r.querySelector('.minfo') ? ' (time)' : ''); })"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for W in [390, 320]:
        pg = b.new_page(viewport={'width': W, 'height': 800})
        pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(ADD); pg.wait_for_timeout(800)
        print(W, pg.evaluate(M))
        pg.screenshot(path=f'/tmp/vid_{W}.png')
        pg.close()
    b.close()
