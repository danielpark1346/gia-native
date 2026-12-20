# 아이폰 사진 찍은 날짜 (v378): 아이폰 앱(iOS17+)만 원본(HEIC) 요청 / 편집해도 찍은 시각 유지
from playwright.sync_api import sync_playwright
import base64
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
heic = base64.b64encode(open('/tmp/rtest/taken.heic', 'rb').read()).decode()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def page(ua=None):
        pg = b.new_page(viewport={'width': 400, 'height': 1200}, user_agent=ua) if ua else b.new_page(viewport={'width': 400, 'height': 1200})
        pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); return pg
    acc = "() => [document.querySelector('#upFiles')?.accept, document.querySelector('#peAdd')?.accept].filter(Boolean).join(' | ')"
    for label, ua, plat in [('웹', None, None), ('안드로이드 앱', None, 'android'), ('아이폰 앱 iOS18', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 'ios'),
                            ('아이폰 앱 iOS16', 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 'ios')]:
        pg = page(ua)
        if plat: pg.evaluate(f"() => {{ window.Capacitor = {{ isNativePlatform: () => true, getPlatform: () => '{plat}' }}; }}")
        pg.evaluate("() => openNewPost()"); pg.wait_for_timeout(400); a1 = pg.evaluate(acc)
        pg.evaluate("() => { closeModal(); openPostEdit('p0'); }"); pg.wait_for_timeout(400); a2 = pg.evaluate(acc)
        print(f'{label:16s} 새 글: {a1:40s} 수정: {a2}'); pg.close()
    pg = page()
    out = pg.evaluate("""async (h) => { const bin = Uint8Array.from(atob(h), c => c.charCodeAt(0));
      const orig = new File([bin], 'IMG_1.HEIC', { type: 'image/heic' });
      const edited = await keepTaken(orig, editedFile(new Blob([new Uint8Array(50)], { type: 'image/jpeg' })));
      const plain = editedFile(new Blob([new Uint8Array(50)], { type: 'image/jpeg' }));
      return { original: await takenAtOf(orig), edited: await takenAtOf(edited), editedWithoutKeep: await takenAtOf(plain) }; }""", heic)
    print('찍은 시각 →', out)
    b.close()
# 원본(HEIC)을 못 그리는 폰 → 안내 + 다음부터 예전 방식 (크롬은 HEIC를 못 그려서 그 상황을 그대로 재현)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 1200}, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148')
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    pg.evaluate("() => { LS.set('gia_noheic', false); window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' }; }")
    before = pg.evaluate("() => mediaAccept()")
    err = pg.evaluate("""async (h) => { const bin = Uint8Array.from(atob(h), c => c.charCodeAt(0));
      try { await compress(new File([bin], 'IMG_1.HEIC', { type: 'image/heic' })); return 'ok'; } catch (e) { return e.message; } }""", heic)
    print('못 그림 →', err); print('accept 전:', before, '/ 후:', pg.evaluate("() => mediaAccept()"))
    pg.evaluate("() => LS.set('gia_noheic', false)"); b.close()
# 게시물 수정에서 날짜를 직접 바꾸면 → 사진별 찍은 시각을 비움(서버 clear_post_taken) → 앨범도 고른 날짜
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 1400}); pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500)
    pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    pg.evaluate("() => { const p = S.posts.find(x => x.id === 'p0'); (p.post_photos || []).forEach(ph => ph.taken_at = '2026-12-19T11:57:43Z'); window._log = []; openPostEdit('p0'); }"); pg.wait_for_timeout(400)
    def save(change):
        pg.evaluate("() => { window._log = []; }")
        if change:
            pg.evaluate("() => document.querySelector('#peDateLine')?.click()"); pg.wait_for_timeout(150)
            pg.fill('#peDate', '2026-12-15', force=True)
        pg.evaluate("() => { const x = document.querySelector('#peSave') || [...document.querySelectorAll('#sheet button.primary')].pop(); x && x.click(); }"); pg.wait_for_timeout(500)
        return [l for l in pg.evaluate("() => window._log") if 'clear_post_taken' in l]
    print('날짜 안 바꾸고 저장 →', save(False))
    pg.evaluate("() => { closeModal(); const p = S.posts.find(x => x.id === 'p0'); (p.post_photos || []).forEach(ph => ph.taken_at = '2026-12-19T11:57:43Z'); openPostEdit('p0'); }"); pg.wait_for_timeout(400)
    print('날짜 직접 바꾸고 저장 →', save(True))
    b.close()
