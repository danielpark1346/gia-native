# v380: 백그라운드 중에 새 가족이 들어와도 — 좋아요 목록에 보임 / 다시 연결되면 명단 다시 받음 / R2 주소가 깨지면 다시 받음
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 1400}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    # 새 가족(명단에 아직 없음)이 좋아요를 누른 상황
    pg.evaluate("""() => { window._loads = 0; const NEW = 'new-grandma';
      loadMembers = async () => { window._loads++; S.members[NEW] = { user_id: NEW, nickname: '외할머니', role: 'family', chon: 1, side: 'M', phone: '01099990000' }; };
      const p0 = S.posts[0]; p0.post_likes = [{ user_id: Object.keys(S.members)[0] }, { user_id: NEW }]; }""")
    pg.evaluate("() => openLikers(S.posts[0].id)"); pg.wait_for_timeout(500)
    print('좋아요 목록     :', pg.evaluate("() => (document.querySelector('#sheet') || {}).innerText"), '| 명단 다시 받음', pg.evaluate("() => window._loads"), '번')
    # 가족이 아닌 계정(손님)의 좋아요는 세지도 보이지도 않음 + 카드 문구
    pg.evaluate("() => { closeModal(); const p0 = S.posts[0]; p0.post_likes.push({ user_id: 'stray-guest' }); S.albumView = 'feed'; renderAlbum(); }"); pg.wait_for_timeout(800)
    print('카드 좋아요 줄  :', pg.evaluate("() => { const c = document.querySelector('#feed .card'); return c ? [...c.querySelectorAll('*')].map(e => e.childElementCount ? '' : e.textContent).filter(t => /좋아합니다/.test(t)).join(' / ') : '' }"))
    pg.evaluate("() => openLikers(S.posts[0].id)"); pg.wait_for_timeout(500)
    print('손님 포함 목록  :', pg.evaluate("() => (document.querySelector('#sheet') || {}).innerText"))
    pg.evaluate("() => { closeModal(); delete S.members['new-grandma']; window._loads = 0; onFamRejoin(ACTIVE_FAM); }"); pg.wait_for_timeout(900)
    print('다시 연결 후    : 명단 다시 받음', pg.evaluate("() => window._loads"), '번')
    pg.evaluate("""() => { window._resign = []; DB.storage.createSignedUrl = async (path) => { window._resign.push(path); return { data: { signedUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, error: null }; };
      const img = document.createElement('img'); img.src = 'https://gia-media.example.invalid/o/fam%2F2026-12-20%2Fabc.jpg?e=1797811200&s=xyz'; document.body.appendChild(img); }""")
    pg.wait_for_timeout(1500)
    print('R2 주소 깨짐    : 다시 받은 경로', pg.evaluate("() => window._resign"))
    print('errors', errs[:3]); b.close()
