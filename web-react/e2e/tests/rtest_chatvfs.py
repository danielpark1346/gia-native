# v403: 대화방 영상의 휴대폰 전체화면(⛶) → 우리 크게 보기로 열림(보낸 날짜·시간, 저장·전달)
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    out = pg.evaluate("""async () => {
      const m = { id: 990001, room: S.room || 'family', kind: 'video', media_path: 'u/v1.mp4', media_poster: 'u/v1-poster.jpg', created_at: '2026-12-18T07:19:00Z', created_by: S.me.user_id, family_id: S.me.family_id, body: '' };
      S.msgs.push(m); S.allMsgs.push(m);
      const box = document.createElement('div'); box.className = 'b media'; box.dataset.mid = '990001';
      box.innerHTML = '<video></video><button class="vx"></button>'; document.body.appendChild(box);
      box.querySelector('.vx').onclick = () => chatActions.openVideo('x', 990001);   // 대화방 ⤢ 버튼이 하는 일
      const v = box.querySelector('video');
      _nativeFsToViewer(v); await new Promise(r => setTimeout(r, 500));
      const vw = document.querySelector('.viewer');
      return { open: !!vw && getComputedStyle(vw).display !== 'none', date: (document.querySelector('.viewer-date') || {}).textContent || '', video: !!document.querySelector('.viewer video'), fwd: !!(S.viewed.items[0] && S.viewed.items[0].fwd) };
    }""")
    print(out); print('errors', errs[:3]); b.close()
