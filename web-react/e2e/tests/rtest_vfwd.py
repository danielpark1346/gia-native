# v384: 크게 보기에서 전달 — 지금 보는 사진·영상을 고른 방으로 (원본 파일 그대로)
from playwright.sync_api import sync_playwright
import json
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 1200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    pg.evaluate("""() => { window._rows = []; let n = 9100;
      DB.messages.insertSingle = async row => { window._rows.push(row); return { data: { ...row, id: ++n, created_by: S.me.user_id, created_at: new Date().toISOString() }, error: null }; };
      signMsgMedia = async () => {}; }""")
    def run(open_js, label):
        pg.evaluate(open_js); pg.wait_for_timeout(500)
        has = pg.evaluate("() => !!document.querySelector('#viewerFwd')")
        if not has: print(f'{label:14s} 전달 버튼 없음'); return
        pg.evaluate("() => document.querySelector('#viewerFwd').click()"); pg.wait_for_timeout(400)
        title = pg.evaluate(H3); viewer_closed = pg.evaluate("() => document.getElementById('viewer').classList.contains('hidden')")
        pg.evaluate("() => document.querySelectorAll('#psList .ps-t')[0].click()"); pg.wait_for_timeout(400)
        r = pg.evaluate("() => window._rows[window._rows.length - 1]")
        print(f'{label:14s}', title, '| 뷰어 닫힘', viewer_closed, '|', json.dumps({k: r.get(k) for k in ('kind', 'media_path', 'media_poster', 'body')}, ensure_ascii=False)[:150])
    run("() => { const p = S.posts.find(x => (x.post_photos || []).some(ph => ph.kind !== 'video')); const ph = [...p.post_photos].sort((a, b) => a.sort - b.sort); const i = ph.findIndex(x => x.kind !== 'video'); window._exp = ph[i].path; openViewer(postGallery(p), { idx: i }); }", '게시물 사진')
    print('  보낸 경로 = 원본 경로:', pg.evaluate("() => window._rows[window._rows.length - 1].media_path === window._exp"))
    run("() => { const p = S.posts.find(x => (x.post_photos || []).some(ph => ph.kind === 'video')); const ph = [...p.post_photos].sort((a, b) => a.sort - b.sort); const i = ph.findIndex(x => x.kind === 'video'); openViewer(postGallery(p), { idx: i }); }", '게시물 영상')
    run("() => { setTab('chat'); openRoom('family'); const m = S.allMsgs.find(x => x.kind === 'image' && x.media_path); window._exp = m.media_path; CHAT_M().openImage ? CHAT_M().openImage(m.id) : openViewer([{ src: urlOf(m.media_path), fwd: msgFwd(m) }]); }", '채팅 사진')
    run("() => { closeModal(); openViewer('https://x/y.jpg', { name: 'profile' }); }", '프로필 사진')
    print('errors', errs[:3]); b.close()
