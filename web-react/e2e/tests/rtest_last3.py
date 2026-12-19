exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
EX = r"""() => { const L = x => window._log.push(x);
  sendChatFiles = async (imgs, rf) => L('files:' + imgs.length + ':' + JSON.stringify(rf)); sendTyping = () => L('typing');
  let fail = false; window._fail = v => fail = v;
  sb.from = t => { const ops = []; const q = new Proxy({}, { get: (o, k) => {
      if (k === 'then') return res => res(fail && ops[0][0] === 'insert' ? { data: null, error: { message: 'boom' } } : { data: ops[0] && ops[0][0] === 'insert' ? { id: 9000 + window._log.length, ...ops[0][1][0], created_at: new Date().toISOString(), created_by: S.me.user_id } : null, error: null });
      return (...a) => { ops.push([k, a]); if (k === 'insert') L(t + '.insert(' + JSON.stringify(a[0]) + ')'); return q; }; } }); return q; };
  reloadPostsCalls = 0; window._log = []; }"""
def chatstate(pg): return pg.evaluate("() => { const i = document.getElementById('chatIn'), b = document.getElementById('sendBtn'); return [i.value, i.placeholder, b.style.display || 'shown', document.getElementById('pendBar').className]; }")
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig','react']:
        ctx = b.new_context(viewport={'width': 1100, 'height': 900}, has_touch=True); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB); pg.evaluate(EX)
        out = {}
        out['form0'] = outer(pg, '#chatForm')
        pg.evaluate("() => { setTab('album'); openRoom('family'); }"); pg.wait_for_timeout(200)
        out['ph'] = chatstate(pg)
        pg.click('#chatIn'); pg.keyboard.type('안녕 가족'); pg.wait_for_timeout(100); out['typed'] = chatstate(pg)
        pg.keyboard.press('Enter'); pg.wait_for_timeout(400); out['sent'] = chatstate(pg)
        pg.keyboard.type('줄1'); pg.keyboard.press('Shift+Enter'); pg.keyboard.type('줄2'); out['multiline'] = chatstate(pg)
        pg.click('#sendBtn'); pg.wait_for_timeout(400); out['sent2'] = chatstate(pg)
        pg.evaluate("() => window._fail(true)"); pg.keyboard.type('실패할 글'); pg.keyboard.press('Enter'); pg.wait_for_timeout(400); out['failed'] = chatstate(pg)
        pg.evaluate("() => { window._fail(false); document.getElementById('chatIn').value; }")
        pg.fill('#chatIn', ''); pg.wait_for_timeout(100)
        pg.set_input_files('#chatFile', ['/tmp/rtest/a.png']); pg.wait_for_timeout(300); out['withFile'] = chatstate(pg)
        pg.click('#stkBtn'); pg.wait_for_timeout(200); pg.evaluate("() => document.querySelector('#stkPanel button[data-s=\"03\"]').click()"); pg.wait_for_timeout(200)
        out['withStk'] = chatstate(pg)
        pg.evaluate("() => startReply(S.msgs[S.msgs.length - 1].id)"); pg.click('#sendBtn'); pg.wait_for_timeout(400); out['sentPend'] = chatstate(pg)
        pg.click('#chatPlus'); pg.wait_for_timeout(200); out['attach'] = pg.evaluate("() => (document.querySelector('#sheet h3') || {}).textContent"); pg.evaluate("() => closeModal()")
        pg.evaluate("() => openRoom(Object.keys(S.rooms).find(r => r.startsWith('r:')) || 'family')"); pg.wait_for_timeout(200); out['ph2'] = chatstate(pg)
        # 탭 화면 전환
        panes = "() => [...document.querySelectorAll('#main > .pane')].map(p => p.id + (p.classList.contains('hidden') ? ':h' : ':v')).join(',')"
        out['panes0'] = pg.evaluate(panes)
        for t in ['today', 'cal', 'feed', 'album']:
            pg.evaluate(f"() => setTab('{t}')"); pg.wait_for_timeout(150); out['panes-' + t] = pg.evaluate(panes)
        out['todayInner'] = pg.evaluate("() => document.getElementById('p-today').children.length > 0 && !!document.getElementById('daySum')")
        # 앨범 좌우 밀기
        pg.evaluate("() => { S.albumView = 'feed'; renderAlbum(); }")
        def swipe(x0, x1, y=650):
            pg.evaluate(f"""() => {{ const el = document.querySelector('#p-album .bar') || document.getElementById('p-album');
              const mk = (type, x) => {{ const t = new Touch({{ identifier: 1, target: el, clientX: x, clientY: {y} }}); el.dispatchEvent(new TouchEvent(type, {{ bubbles: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] }})); }};
              mk('touchstart', {x0}); mk('touchend', {x1}); }}""")
            pg.wait_for_timeout(250)
        swipe(300, 150); out['swipeLeft'] = pg.evaluate("() => S.albumView")
        swipe(150, 300); out['swipeRight'] = pg.evaluate("() => S.albumView")
        swipe(300, 270); out['shortSwipe'] = pg.evaluate("() => S.albumView")
        out['log'] = [re.sub(r'"(created_at|id)":[^,}]*,?', '', x) for x in pg.evaluate("() => window._log")]; out['errs'] = errs[:3]; res[name] = out; ctx.close()
    b.close()
o, r = res['orig'], res['react']
for k in o:
    same = o[k] == r[k]
    if not same and isinstance(o[k], str) and len(o[k]) > 150:
        a, c = o[k], r[k]; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
        print(k, 'DIFF'); print('  orig :', a[max(0, i-120):i+160]); print('  react:', c[max(0, i-120):i+160])
    else: print(k, 'SAME' if same else 'DIFF', '|', str(o[k])[:230], '|', '' if same else str(r[k])[:230])
