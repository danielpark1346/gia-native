exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
EX = r"""() => { const L = x => window._log.push(x);
  openProfile = u => L('profile:' + u); sendChatFiles = async () => {}; window._log = []; }"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    for name in ['orig', 'react']:
        ctx = b.new_context(viewport={'width': 420, 'height': 900}); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB); pg.evaluate(EX)
        out = {}
        ev = lambda js: pg.evaluate("async () => { " + js + " }")
        cls = lambda sel: pg.evaluate(f"() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.className : 'NONE'; }}")
        # 1. 프로필 누르기
        ev("S.albumView='feed'; setTab('album'); renderAlbum();"); pg.wait_for_timeout(300)
        ev("window._log=[]; document.querySelector('#feed .card .card-h .av').click(); document.querySelector('#feed .card .card-h [data-act=\"prof\"]:not(.av)').click();")
        ev("openLikers(S.posts[0].id)"); pg.wait_for_timeout(200); ev("const r = document.querySelector('#sheet .prow .av-m'); r && r.click(); closeModal();")
        out['1-profile'] = pg.evaluate("() => window._log.slice()")
        # 3. 바텀시트 틀
        ev("openModal('<div class=\"sheet-h\"><h3>테스트</h3><button data-close>✕</button></div>');"); out['3-open'] = [cls('#modal'), cls('#sheet')]
        ev("typeof sheetTall === 'function' ? sheetTall() : document.getElementById('sheet').classList.add('tall');"); out['3-tall'] = cls('#sheet')
        ev("document.getElementById('modal').click();"); pg.wait_for_timeout(100); out['3-backdrop'] = [cls('#modal'), cls('#sheet')]
        ev("openLikers(S.posts[0].id)"); out['3-react'] = [cls('#modal'), cls('#sheet')]
        ev("document.querySelector('#sheet [data-close]').click()"); out['3-x'] = cls('#modal')
        # 4. 뷰어 틀
        ev("openViewer('https://x/one.jpg', { name: 'a' })"); out['4-open'] = cls('#viewer')
        ev("document.getElementById('viewerBox').click()"); out['4-bg'] = cls('#viewer')
        ev("openViewer('https://x/one.jpg', { name: 'a' }); document.getElementById('viewerX').click()"); out['4-x'] = cls('#viewer')
        # 5·6. 채팅 줄들·채팅 모드
        bars = lambda: [cls('#typingBar'), cls('#replyBar'), cls('#pendBar'), cls('#stkPanel'), cls('#s-app'), cls('#aside')]
        ev("setTab('chat'); S.chatView='inbox'; renderChatAll();"); out['6-inbox'] = bars()
        ev("openRoom('family');"); pg.wait_for_timeout(200); out['6-room'] = bars()
        ev("startReply(S.msgs[S.msgs.length-1].id); S.typing[S.room] = { a: { nick: '엄마', until: Date.now() + 9000 } }; renderTyping();"); out['5-reply+typing'] = bars()
        ev("document.getElementById('stkBtn').click()"); out['5-stk'] = bars()
        ev("document.querySelector('#stkPanel button[data-s=\"02\"]').click()"); out['5-stkpick'] = bars()
        ev("clearReply(); S.typing[S.room] = {}; renderTyping(); document.querySelector('#pendBar button[data-s=\"0\"]').click();"); out['5-clear'] = bars()
        # 2. 붙여넣기·끌어다 놓기
        ev("const b = await (await fetch('a.png')).blob(); const f = new File([b], 'p.png', { type: 'image/png' }); const dt = new DataTransfer(); dt.items.add(f); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));")
        pg.wait_for_timeout(200); out['2-paste'] = pg.evaluate("() => pendImgs.length")
        ev("const b = await (await fetch('a.png')).blob(); const dt = new DataTransfer(); dt.items.add(new File([b], 'd.png', { type: 'image/png' })); dt.items.add(new File([b], 'e.png', { type: 'image/png' })); const z = document.getElementById('aside'); z.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); window._dragCls = z.className; z.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));")
        pg.wait_for_timeout(200); out['2-drop'] = pg.evaluate("() => [pendImgs.length, window._dragCls, document.getElementById('aside').className]")
        ev("pendImgs = []; pendStk = []; renderPendBar();")
        # 11. 뒤로가기·주소
        ev("window.dispatchEvent(new PopStateEvent('popstate'))"); pg.wait_for_timeout(150); out['11-pop'] = [pg.evaluate("() => S.chatView")] + bars()[4:]
        ev("location.hash = '#cal'"); pg.wait_for_timeout(300); out['11-hash'] = pg.evaluate("() => S.tab")
        ev("location.hash = '#album'"); pg.wait_for_timeout(300)
        # 8. 토스트
        ev("toast('안녕 토스트', 400)"); pg.wait_for_timeout(50); out['8-toast'] = pg.evaluate("() => [...document.querySelectorAll('.toast')].map(t => t.textContent)")
        pg.wait_for_timeout(600); out['8-gone'] = pg.evaluate("() => document.querySelectorAll('.toast').length")
        # 9. 키보드
        ev("setTab('chat'); openRoom('family'); document.getElementById('chatIn').focus();"); pg.wait_for_timeout(150); out['9-kb'] = pg.evaluate("() => document.body.classList.contains('kb-open')")
        ev("document.getElementById('chatIn').blur();"); pg.wait_for_timeout(250); out['9-kb-off'] = pg.evaluate("() => document.body.classList.contains('kb-open')")
        pg.set_viewport_size({'width': 420, 'height': 700}); pg.wait_for_timeout(400); out['9-apph'] = pg.evaluate("() => document.documentElement.style.getPropertyValue('--app-h')")
        # 10. 영상 하나만
        ev("const mk = () => { const v = document.createElement('video'); v.src = 't.webm'; v.muted = true; document.body.appendChild(v); return v; }; window._v1 = mk(); window._v2 = mk(); await new Promise(r => setTimeout(r, 400)); await _v1.play().catch(() => {}); await new Promise(r => setTimeout(r, 200)); await _v2.play().catch(() => {}); await new Promise(r => setTimeout(r, 300));")
        out['10-video'] = pg.evaluate("() => [_v1.paused, _v2.paused]")
        # 12. 전화번호
        ev("const i = document.createElement('input'); i.type = 'tel'; i.id = 'telT'; document.body.appendChild(i);")
        pg.click('#telT'); pg.keyboard.type('01012345678'); out['12-tel'] = pg.evaluate("() => document.getElementById('telT').value")
        # 7. 댓글 시트 키보드 맞추기
        ev("closeModal(); setTab('album'); openPostComments(S.posts[0].id);"); pg.wait_for_timeout(500)
        ev("const ov = document.getElementById('cmtSheet'); ov.style.top = 'X'; fitCmtSheet();"); pg.wait_for_timeout(150)
        out['7-fit'] = pg.evaluate("() => { const ov = document.getElementById('cmtSheet'); return [ov.style.top, ov.style.height ? 'h' : '', ov.style.bottom]; }")
        out['errs'] = errs[:3]; res[name] = out; ctx.close()
    b.close()
o, r = res['orig'], res['react']
for k in o: print(k, 'SAME' if o[k] == r[k] else 'DIFF', '|', str(o[k])[:200], '|', '' if o[k] == r[k] else str(r[k])[:200])
