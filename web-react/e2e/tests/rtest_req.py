# 메시지 요청 (v413): 보낼 때 확인 · 받은 쪽 요청 칸/허용·거절 · 허용 전 첫 메시지만+사진 가림 · 보낸 쪽 '요청 보냄'
from playwright.sync_api import sync_playwright
import json
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/tmp/rtest/chrome.sh', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 900}, color_scheme='light'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500)
    pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    info = pg.evaluate("""() => { window._rows = []; window._conf = []; window._ans = []; let n = 9000;
      ask = async m => window.confirm(m); window.confirm = m => { window._conf.push(m.split('\\n')[0]); return window._yes !== false; };
      DB.messages.insertSingle = async row => { window._rows.push(row); return { data: { ...row, id: ++n, created_by: S.me.user_id, created_at: new Date().toISOString() }, error: null }; };
      DB.rpc.chatAnswer = async a => { window._ans.push(a); if (window._srv) { const c = window._srv.find(x => x.room === a.p_room && x.phone === S.me.phone); if (c) c.status = a.p_ok ? 'accepted' : 'declined'; } return { error: null }; };
      DB.rpc.myChatConsents = async () => ({ data: window._srv || [], error: null });
      loadMessages = async () => { pickRoomMsgs(); };
      signMsgMedia = async () => {};
      S.me.parent_kind = 'dad'; Object.values(S.members).forEach(m => { if (m.phone === S.me.phone) m.parent_kind = 'dad'; else if (m.role === 'parent') m.parent_kind = 'mom'; else m.side = 'M'; });   // 아빠 → 엄마쪽 가족 = 요청
      const others = Object.values(S.members).filter(m => m.phone !== S.me.phone);
      return { me: { phone: S.me.phone, role: S.me.role }, others: others.map(m => ({ phone: m.phone, role: m.role, nick: m.nickname })) }; }""")
    print('me', info['me'], 'others', [(o['nick'], o['role']) for o in info['others']])
    par = next((o for o in info['others'] if o['role'] == 'parent'), None); non = [o for o in info['others'] if o['role'] != 'parent']
    A, B = non[0], non[1] if len(non) > 1 else non[0]
    # 1) 엄마·아빠끼리: 확인 없이 바로
    if par:
        pg.evaluate(f"() => {{ S.allMsgs = S.allMsgs.filter(m => !String(m.room).startsWith('dm:')); S.consents = {{}}; setTab('chat'); openRoom(dmRoom('{par['phone']}')); }}"); pg.wait_for_timeout(200)
        r = pg.evaluate("async () => { const ok = await chatSend('안녕'); return { ok, conf: window._conf.slice(), need: needsRequest(S.room) }; }")
        print('1 parent↔parent  sent', r['ok'], 'confirm', r['conf'])
    # 2) 그 외: 확인 창 → 취소하면 안 보냄, 확인하면 보냄
    pg.evaluate(f"() => {{ window._conf = []; window._rows = []; openRoom(dmRoom('{A['phone']}')); }}"); pg.wait_for_timeout(200)
    ph = pg.evaluate("() => document.querySelector('#chatFormSlot textarea')?.placeholder")
    r = pg.evaluate("async () => { window._yes = false; const no = await chatSend('처음 뵙겠습니다'); const n1 = window._rows.length; window._yes = true; const ok = await chatSend('처음 뵙겠습니다'); return { no, n1, ok, n2: window._rows.length, conf: window._conf.slice() }; }")
    print('2 request  placeholder:', ph, '| cancel→', r['no'], r['n1'], '| ok→', r['ok'], r['n2'], '| confirm:', r['conf'][0])
    # 서버가 만든 상태: 나=허용, 상대=요청중 → '요청 보냄' 줄
    pg.evaluate(f"async () => {{ window._srv = [{{ room: S.room, phone: S.me.phone, status: 'accepted', requested_by: null }}, {{ room: S.room, phone: '{A['phone']}', status: 'pending', requested_by: S.me.phone }}]; await loadConsents(); renderChatAll(); }}"); pg.wait_for_timeout(200)
    print('3 sender bar:', pg.evaluate("() => document.querySelector('#reqBar')?.innerText"), '| input', pg.evaluate("() => !!document.querySelector('#chatFormSlot textarea')"))
    pg.screenshot(path='/tmp/req_sent.png')
    # 4) 받는 쪽: B가 나에게 요청 (첫 메시지 사진 + 두 번째 글) → 요청 칸, 첫 메시지만·사진 가림, 입력창 없음
    pg.evaluate(f"""async () => {{ const room = dmRoom('{B['phone']}'), uid = Object.values(S.members).find(m => m.phone === '{B['phone']}').user_id, t = new Date().toISOString();
      S.allMsgs = S.allMsgs.filter(m => m.room !== room); window._srv = []; window._ans = [];
      S.allMsgs.push({{ id: 9501, room, kind: 'image', media_path: 'x/y.jpg', body: '', created_by: uid, created_at: t }}, {{ id: 9502, room, body: '두번째', created_by: uid, created_at: t }});
      window._srv.push({{ room, phone: S.me.phone, status: 'pending', requested_by: '{B['phone']}' }}, {{ room, phone: '{B['phone']}', status: 'accepted', requested_by: null }});
      await loadConsents(); S.readsReady = true; S.chatView = 'inbox'; const ib = document.querySelector('#inbox'); if (ib) ib._sig = null; renderChatAll(); window._reqRoom = room; }}"""); pg.wait_for_timeout(300)
    print('4 inbox req:', pg.evaluate("() => (document.querySelector('#inboxReq')?.innerText || '').replace(/\\n/g, ' | ')"), '| unread', pg.evaluate("() => unreadIn(window._reqRoom)"),
          '| in normal list', pg.evaluate("() => [...document.querySelectorAll('#inbox > .irow')].some(e => e.dataset.room === window._reqRoom)"))
    pg.screenshot(path='/tmp/req_inbox.png')
    pg.evaluate("() => openRoom(window._reqRoom)"); pg.wait_for_timeout(300)
    print('5 room:', pg.evaluate("() => ({ msgs: S.msgs.map(m => [m.kind || 'text', m.body, m.media_path]), bar: document.querySelector('#reqBar')?.innerText.replace(/\\n/g, ' | '), input: !!document.querySelector('#chatFormSlot textarea') })"))
    pg.screenshot(path='/tmp/req_room.png')
    print('  send blocked:', pg.evaluate("async () => { const n = window._rows.length; const r = await chatSend('답장'); return [r, window._rows.length - n]; }"))
    # 6) 허용
    pg.evaluate("() => document.querySelector('#reqYes').click()"); pg.wait_for_timeout(400)
    print('6 accept:', pg.evaluate("() => ({ ans: window._ans, st: myConsent(window._reqRoom), bar: !!document.querySelector('#reqBar'), input: !!document.querySelector('#chatFormSlot textarea') })"))
    # 7) 거절: 다른 요청을 만들고 거절 → 목록에서 사라짐
    pg.evaluate(f"""async () => {{ const c = window._srv.find(x => x.room === window._reqRoom && x.phone === S.me.phone); c.status = 'pending';
      S.allMsgs.push({{ id: 9601, room: window._reqRoom, body: '요청', created_by: Object.values(S.members).find(m => m.phone === '{B['phone']}').user_id, created_at: new Date().toISOString() }});
      await loadConsents(); openRoom(window._reqRoom); }}"""); pg.wait_for_timeout(300)
    pg.evaluate("() => document.querySelector('#reqNo').click()"); pg.wait_for_timeout(400)
    print('7 decline:', pg.evaluate("() => ({ ans: window._ans[window._ans.length - 1], conf: window._conf[window._conf.length - 1], st: myConsent(window._reqRoom), view: S.chatView, listed: inboxRooms().some(r => r.room === window._reqRoom), targets: sendTargetRows().some(r => r.target === window._reqRoom) })"))
    print('errors', errs[:3])
    b.close()
