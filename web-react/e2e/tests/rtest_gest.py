from playwright.sync_api import sync_playwright
import json
src = open('/tmp/rtest_chat.py').read()
SETUP = src.split('SETUP = ')[0]  # unused
exec(src.split('res = {}')[0])   # SETUP, CHAT, NORMC 정의 재사용
SPY = r"""() => { window._c = []; const spy = n => (...a) => { window._c.push(n + ':' + a.filter(x => typeof x !== 'object' || x === null).map(String).join(',')); };
  openMsgSheet = spy('sheet'); react = spy('react'); startReply = spy('reply'); goToPost = spy('post'); toggleChatVote = spy('vote'); openChatPollVoters = spy('voters');
  openViewer = (g, o) => window._c.push('viewer:' + (typeof g === 'string' ? 'url' : 'gal' + g.length) + ':' + ((o && o.idx) ?? '') + (o && o.video ? ':video' : ''));
  openRoom = spy('openRoom'); openRoomInfo = spy('roomInfo'); openXRoom = spy('xroom'); toast = spy('toast');
  S.room = 'family'; S.chatView = 'room'; pickRoomMsgs(); document.getElementById('chat')._sig = null; renderChat(true); }"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        ctx = b.new_context(viewport={'width': 400, 'height': 2600}, has_touch=True); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT)
        pg.evaluate("() => { show('app'); document.getElementById('install')?.classList.add('hidden'); setTab('chat'); }")
        pg.evaluate(SPY); pg.wait_for_timeout(200)
        def ctr(sel, idx=0):
            return pg.evaluate("([s, i]) => { const el = document.querySelectorAll(s)[i]; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }", [sel, idx])
        def tap(sel, idx=0, wait=420):
            x, y = ctr(sel, idx); pg.mouse.click(x, y); pg.wait_for_timeout(wait)
        def dbl(sel, idx=0):
            x, y = ctr(sel, idx); pg.mouse.click(x, y); pg.wait_for_timeout(120); pg.mouse.click(x, y); pg.wait_for_timeout(420)
        def longp(sel, idx=0):
            x, y = ctr(sel, idx); pg.mouse.move(x, y); pg.mouse.down(); pg.wait_for_timeout(650); pg.mouse.up(); pg.wait_for_timeout(420)
        def mark(t): pg.evaluate(f"() => window._c.push('--{t}')")
        mark('text tap'); tap('#chat .mrow[data-id="102"] .b')
        mark('text long'); longp('#chat .mrow[data-id="102"] .b')
        mark('img tap'); tap('#chat .mrow[data-id="103"] .b img')
        mark('img dbl'); dbl('#chat .mrow[data-id="103"] .b img')
        mark('grid cell2'); tap('#chat .mediagrid .gcell', 2)
        mark('video vx'); tap('#chat .b.media .vx')
        mark('post'); tap('#chat .b.post-share')
        mark('link'); pg.evaluate("() => document.querySelectorAll('#chat a.chat-link').forEach(a => a.addEventListener('click', e => e.preventDefault()))"); tap('#chat a.chat-link')
        mark('poll opt'); tap('#chat .cpoll .poll-opt-b', 1)
        mark('voters'); tap('#chat .cpoll .poll-total')
        mark('rx'); tap('#chat .rx')
        mark('seen'); tap('#chat .seen')
        mark('qr'); tap('#chat .qr'); out = {'flash': pg.evaluate("() => !!document.querySelector('#chat .mrow.flash')")}
        mark('swipe')
        x, y = ctr('#chat .mrow[data-id="102"] .b')
        cdp = ctx.new_cdp_session(pg)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        for k in range(1, 8): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + 9 * k, 'y': y}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(450)
        pg.evaluate("() => { S.chatView = 'inbox'; S.inboxFilter = 'all'; renderChatAll(); }"); pg.wait_for_timeout(200)
        mark('inbox tap'); tap('#inbox .irow[data-room="r:abc"]')
        mark('inbox long'); longp('#inbox .irow[data-room="r:abc"]')
        mark('xspace tap'); tap('#inbox .irow.xspace')
        out['calls'] = pg.evaluate("() => window._c"); out['errors'] = errs[:3]; res[name] = out; ctx.close()
    b.close()
o, r = res['orig'], res['react']
print('same calls:', o['calls'] == r['calls'], '| flash', o['flash'], r['flash'], '| errors', o['errors'], r['errors'])
import itertools
for a, c in itertools.zip_longest(o['calls'], r['calls'], fillvalue='∅'):
    print(('   ' if a == c else ' ≠ ') + f'{a:40s} {c}')
