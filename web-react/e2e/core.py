"""핵심 흐름 검사: 배포 직전(release.sh)마다 실제 앱 묶음(app/)을 진짜 브라우저에서 처음부터 켜서 해 봄.
 1) 새 폰에서 문자 인증으로 로그인  2) 사진 올리기  3) 수유 기록  4) 서버가 저장을 거절하면 알리고 오류 기록에 남기기
 5) 앱을 다시 켜도 로그인 유지  6) 약관·초대 페이지를 앱 화면이 가로채지 않기
서버는 가짜(이 파일 안) — 실제 서버·실제 사진은 건드리지 않음. 하나라도 틀리면 종료 코드 1."""
import http.server, io, json, os, re, socketserver, sys, threading, time, urllib.parse
from playwright.sync_api import sync_playwright
APP = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'app'))
UID, FAM, BABY, PHONE = '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', '01000000000'
NOW = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()); BORN = time.strftime('%Y-%m-%d', time.gmtime(time.time() - 20 * 86400))
b64 = lambda o: __import__('base64').urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
def session():
    ex = int(time.time()) + 3600; user = {'id': UID, 'aud': 'authenticated', 'role': 'authenticated', 'phone': '821000000000', 'app_metadata': {}, 'user_metadata': {}, 'created_at': NOW}
    return {'access_token': f"{b64({'alg': 'HS256', 'typ': 'JWT'})}.{b64({'sub': UID, 'exp': ex, 'role': 'authenticated'})}.x", 'refresh_token': 'r', 'expires_in': 3600, 'expires_at': ex, 'token_type': 'bearer', 'user': user}
MEMBER = {'id': 'm1', 'user_id': UID, 'family_id': FAM, 'phone': PHONE, 'nickname': '엄마', 'real_name': '김엄마', 'chon': 0, 'side': 'm', 'is_parent': True, 'role': 'parent', 'avatar_path': None, 'created_at': NOW, 'last_seen': NOW}
FAMILY = {'id': FAM, 'name': '검사네', 'baby_name': '검사', 'baby_first': '검사', 'baby_birth': BORN, 'feed_interval_min': 180, 'created_at': NOW}
BABYROW = {'id': BABY, 'family_id': FAM, 'name': '검사', 'baby_name': '검사', 'birth': BORN, 'baby_birth': BORN, 'gender': 'f', 'sort': 0, 'created_at': NOW}
class Server:
    def __init__(s): s.rows = {'members': [MEMBER], 'families': [FAMILY], 'babies': [BABYROW]}; s.log = []; s.errs = []; s.reject = set(); s.files = []; s.n = 0
    def rpc(s, name, a):
        if name == 'log_client_errors': s.errs += a['p_items']; return None
        if name == 'my_spaces': return [{'family_id': FAM, 'name': '검사네', 'space_name': '검사네', 'is_parent': True, 'chon': 0}]
        if name == 'my_consents': return {'terms_at': NOW, 'privacy_at': NOW, 'agreed': True}
        if name == 'my_phone': return PHONE
        return None
    def handle(s, route):
        q = route.request; u = urllib.parse.urlparse(q.url); m = q.method; cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*'}
        J = lambda o, st=200, h={}: route.fulfill(status=st, headers={**cors, 'Content-Type': 'application/json', **h}, body=json.dumps(o))
        if m == 'OPTIONS': return route.fulfill(status=200, headers=cors, body='')
        p = u.path
        if '/auth/v1/otp' in p: s.log.append(('otp', '')); return J({'message_id': 'x'})
        if '/auth/v1/verify' in p: s.log.append(('verify', q.post_data_json.get('token'))); return J(session())
        if '/auth/v1/user' in p: return J(session()['user'])
        if '/auth/v1/' in p: return J(session())
        if '/realtime/' in p: return route.abort()
        if '/functions/v1/media' in p:
            b = q.post_data_json
            if b['op'] == 'put': return J({'mode': 'r2', 'base': 'https://media.test', 'path': b['path'], 'e': 9999999999, 's': 'sig'})
            if b['op'] == 'sign': return J({'mode': 'r2', 'urls': {x: f'https://media.test/o/{x}?e=9999999999&s=sig' for x in b['paths']}})
            return J({'ok': True})
        if '/functions/v1/' in p: return J({'ok': True})
        r = re.search(r'/rest/v1/rpc/(\w+)', p)
        if r: a = q.post_data_json or {}; s.log.append(('rpc ' + r[1], a)); return J(s.rpc(r[1], a))
        t = re.search(r'/rest/v1/(\w+)', p)[1]; one = 'vnd.pgrst.object' in (q.headers.get('accept') or '')
        if m == 'GET' or m == 'HEAD':
            rows = s.rows.get(t, []); return J((rows[0] if rows else None) if one else rows, 200 if rows or not one else 406, {'Content-Range': f'0-{max(0, len(rows) - 1)}/{len(rows)}'})
        b = q.post_data_json if q.post_data else {}
        if t in s.reject: s.log.append(('거절 ' + t, b)); return J({'code': '42501', 'message': 'new row violates row-level security policy for table "%s"' % t}, 403)
        out = []
        for x in (b if isinstance(b, list) else [b]) if m == 'POST' else []:
            s.n += 1; x = {'id': f'00000000-0000-4000-8000-{s.n:012d}', 'created_at': NOW, 'created_by': UID, 'user_id': UID, 'family_id': FAM, **x}
            if t == 'posts': x.setdefault('post_photos', []), x.setdefault('post_comments', []), x.setdefault('post_likes', [])
            if t == 'post_photos': [po['post_photos'].append(x) for po in s.rows.get('posts', []) if po['id'] == x.get('post_id')]
            s.rows.setdefault(t, []).insert(0, x); out.append(x)
        s.log.append((m + ' ' + t, b)); return J(out[0] if one and out else out, 201 if m == 'POST' else 200)
    def media(s, route):
        q = route.request; cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
        if q.method == 'PUT': s.files.append((urllib.parse.urlparse(q.url).path, len(q.post_data_buffer or b''))); return route.fulfill(status=200, headers=cors, body='{}')
        if q.method == 'OPTIONS': return route.fulfill(status=200, headers=cors, body='')
        if 'old-t.jpg' in q.url: return route.fulfill(status=404, headers=cors, body='{}')
        return route.fulfill(status=200, headers={**cors, 'Content-Type': 'image/jpeg'}, body=JPG)
    def did(s, k): return [x for x in s.log if x[0] == k]
PAGE = '<!doctype html><title>약관 원본</title>TERMS-PAGE'
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=APP, **k)
    def log_message(s, *a): pass
    def translate_path(s, path):   # 아이콘·이모티콘 그림은 app/ 에 없고 ../www 에 있음
        f = super().translate_path(path); w = os.path.join(APP, '..', '..', 'www', os.path.relpath(f, APP)); return f if os.path.exists(f) or not os.path.exists(w) else w
    def do_GET(s):
        if s.path.split('?')[0] in ('/terms.html', '/join', '/admin/'):
            d = PAGE.encode(); s.send_response(200); s.send_header('Content-Type', 'text/html; charset=utf-8'); s.send_header('Content-Length', str(len(d))); s.end_headers(); s.wfile.write(d); return
        super().do_GET()
class TS(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True
srv = TS(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); BASE = f'http://localhost:{srv.server_port}'
bad = []
def ok(name, cond, more=''):
    print(('  ✓ ' if cond else '  ✗ ') + name + ('' if cond else f'  → {more}')); cond or bad.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    tmp = b.new_page(); JPG = __import__('base64').b64decode(tmp.evaluate("() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#fa8'; g.fillRect(0, 0, 1200, 900); g.fillStyle = '#48f'; g.fillRect(200, 200, 500, 400); return c.toDataURL('image/jpeg', .9).split(',')[1]; }")); tmp.close()
    S = Server(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='ko-KR', timezone_id='Asia/Seoul', service_workers='block')
    ctx.route(re.compile(r'https://[^/]*supabase\.co/'), S.handle); ctx.route('https://media.test/**', S.media)
    ctx.route(re.compile(r'https://(?!media\.test)(?![^/]*supabase\.co)'), lambda r: r.abort())
    # 실시간 연결(웹소켓)도 가짜: 들어오기·나가기에 '됐음'으로 답하고, 열고 닫은 횟수를 셈
    ctx.add_init_script("""(() => { window.WSN = { open: 0, closed: 0 }; window.WebSocket = class extends EventTarget {
      static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
      constructor(u) { super(); this.url = u; this.readyState = 0; setTimeout(() => { if (this.readyState) return; this.readyState = 1; WSN.open++; this.fire('open', {}); }, 20); }
      fire(k, o) { const e = Object.assign(new Event(k), o); this['on' + k] && this['on' + k](e); this.dispatchEvent(e); }
      send(t) { const j = JSON.parse(t), ok = { status: 'ok', response: { postgres_changes: [] } }; const r = Array.isArray(j) ? [j[0], j[1], j[2], 'phx_reply', ok] : { ref: j.ref, topic: j.topic, event: 'phx_reply', payload: ok }; setTimeout(() => this.readyState === 1 && this.fire('message', { data: JSON.stringify(r) }), 5); }
      close(code = 1000, reason = '') { if (this.readyState > 1) return; if (this.readyState === 1) WSN.closed++; this.readyState = 3; setTimeout(() => this.fire('close', { code, reason, wasClean: true }), 5); } }; })()""")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200])); E = pg.evaluate
    def wait(js, ms=9000):
        try: pg.wait_for_function(js, timeout=ms); return True
        except Exception: return False
    try:
        print('1) 로그인'); pg.goto(BASE + '/index.html')
        ok('첫 화면이 뜸', wait("() => document.querySelector('#gPhone') && document.querySelector('#gPhone').offsetParent"))
        pg.fill('#gPhone', '010-0000-0000'); pg.tap('#gSend'); ok('인증번호 요청이 감', wait("() => document.querySelector('#gCodeNum') && document.querySelector('#gCodeNum').offsetParent") and S.did('otp'), S.log)
        pg.fill('#gCodeNum', '123456'); pg.wait_for_timeout(300)
        if not S.did('verify') and pg.query_selector('#gVerify'): pg.tap('#gVerify')
        ok('인증하면 앱 화면으로 들어감', wait("() => SCR.cur === 'app' && S.me && S.me.nickname === '엄마'", 12000), E("() => [SCR.cur, document.querySelector('#gErr') && document.querySelector('#gErr').textContent]"))
        pg.wait_for_timeout(2500)
        print('2) 사진 올리기'); E("() => { document.querySelectorAll('.modal-bg, #consentBox').length; setTab('album'); openNewPost(); }")
        if not pg.query_selector('#upFiles'): wait("() => document.querySelector('#upFiles')")
        pg.set_input_files('#upFiles', {'name': 'a.jpg', 'mimeType': 'image/jpeg', 'buffer': JPG}); ok('고른 사진이 미리 보임', wait("() => document.querySelector('#upGo') && !document.querySelector('#upGo').disabled"))
        pg.fill('#upCap', '핵심 검사 글'); pg.tap('#upGo')
        for _ in range(40):
            if S.did('POST post_photos') or S.did('rpc create_post'): break
            pg.wait_for_timeout(250)
        ok('글이 저장됨', bool(S.did('POST posts')) and S.did('POST posts')[0][1].get('caption', '') == '핵심 검사 글' if S.did('POST posts') and isinstance(S.did('POST posts')[0][1], dict) else False, [x[0] for x in S.log][-12:])
        ok('사진 원본과 작은 사진이 저장소에 올라감', len(S.files) >= 2 and all(n > 500 for _, n in S.files), S.files); ok('사진이 글에 연결됨', bool(S.did('POST post_photos')), [x[0] for x in S.log][-12:])
        ok('앨범에 새 글이 보임', wait("() => document.body.innerText.includes('핵심 검사 글')"))
        print('3) 수유 기록'); n0 = len(S.did('POST baby_logs'))
        E("() => { BT = { ...T0(), start: Date.now() - 6e5, B: 600, botOn: true, botKind: 'formula', botMl: 120 }; setTab('feed'); }"); pg.wait_for_timeout(600); pg.tap('#bfSave'); pg.wait_for_timeout(1500)
        l = S.did('POST baby_logs')[n0:]; row = (l[0][1][0] if isinstance(l[0][1], list) else l[0][1]) if l else {}
        ok('분유 120ml가 저장됨', row.get('kind') == 'formula' and row.get('amount_ml') == 120, l)
        print('4) 서버가 저장을 거절할 때'); S.reject.add('baby_logs'); S.errs.clear()
        E("() => { BT = { ...T0(), start: Date.now() - 6e5, B: 600, botOn: true, botKind: 'formula', botMl: 90 }; renderTimers(); }"); pg.wait_for_timeout(300); pg.tap('#bfSave'); pg.wait_for_timeout(500)
        ok('화면에 알려줌', wait("() => /실패|못했/.test(document.body.innerText)", 4000)); ok('타이머 기록을 잃지 않음', E("() => BT.start > 0 && BT.botMl === 90"), E('() => BT')); pg.wait_for_timeout(3500)
        e = [x for x in S.errs if x['k'] == 'save']; ok('오류 기록에 남음 (내용 없이 표 이름과 번호만)', any(x['w'] == 'POST baby_logs' and '42501' in x['m'] for x in e), S.errs); S.reject.clear()
        print('4-1) 앱을 켜 둔 채 자정이 지났을 때'); E("() => { BT = T0(); btSave(); const y = addDays(dkey(new Date()), -1); DAY.now = y; S.logDate = y; loadDay(); }")
        ok("'하루' 화면이 오늘로 넘어감", wait("() => S.logDate === dkey(new Date())", 3000), E('() => S.logDate'))
        E("() => { S.logDate = addDays(dkey(new Date()), -3); return loadDay(); }"); ok('일부러 보던 지난 날짜는 그대로', E("() => S.logDate === addDays(dkey(new Date()), -3)"))
        E("() => { BT = { ...T0(), start: Date.now() - 6e4, B: 60, botOn: true, botKind: 'formula', botMl: 70 }; setTab('feed'); renderTimers(); }"); pg.wait_for_timeout(400); pg.tap('#bfSave'); pg.wait_for_timeout(1500)
        ok('저장하면 그 기록이 있는 날로', E("() => S.logDate === dkey(new Date(Date.now() - 6e4))"), E('() => S.logDate'))
        k = E("async () => { const real = DB.babyLogs.selectByStartedAtGteStartedAtLt; await loadDay(); const n = S.logs.length; const q = { eq: () => q, or: () => q, then: r => r({ data: null, error: { message: 'x' } }) }; DB.babyLogs.selectByStartedAtGteStartedAtLt = () => q; await loadDay(); const m = S.logs.length; DB.babyLogs.selectByStartedAtGteStartedAtLt = real; return [n, m, !!DAY.t]; }")
        ok('못 받아 와도 보던 기록이 사라지지 않음', k[0] > 0 and k[0] == k[1] and k[2], k)
        print('4-2) 자는 중에 수유 타이머를 누르면 깬 걸로'); nz = len(S.log)
        k = E("""async () => { BT = T0(); btSave(); const t0 = Date.now() - 80 * 6e4, w = ms => new Promise(r => setTimeout(r, ms)), got = []; const ri = DB.babyLogs.insert, re = DB.babyLogs.endSleep;
          DB.babyLogs.insert = r => (got.push(['new', r.kind, r.started_at, r.ended_at]), Promise.resolve({ error: null })); DB.babyLogs.endSleep = (id, x) => (got.push(['end', id, x.ended_at]), Promise.resolve({ data: [{ id }], error: null }));
          SL = { start: t0, baby: S.babyId, fam: ACTIVE_FAM }; tapSide('L'); const at = BT.sideAt; await w(300); const one = [SL.start, BT.side, got.splice(0)];
          SL = { start: t0, baby: S.babyId, fam: ACTIVE_FAM, row: 'r1' }; tapSide('L'); await w(200); const pause = [SL.start === t0, got.length]; tapSide('R'); const at2 = BT.sideAt; await w(300); const two = [SL.start, got.splice(0)];
          SL = { start: t0, baby: 'other', fam: ACTIVE_FAM }; tapSide('L'); await w(200); const other = [SL.start === t0, got.length];
          DB.babyLogs.insert = ri; DB.babyLogs.endSleep = re; SL = { start: null }; LS.set('jia_sleep', SL); BT = T0(); btSave(); renderTimers(); return { one, pause, two, other, iso: [new Date(t0).toISOString(), new Date(at).toISOString(), new Date(at2).toISOString()] }; }""")
        ok('수면이 끝나고 누른 시각으로 기록됨, 수유 타이머는 돎', k['one'] == [None, 'L', [['new', 'sleep', k['iso'][0], k['iso'][1]]]], k); ok('서버에 있던 자는 중 기록에 깬 시각만 채움', k['two'] == [None, [['end', 'r1', k['iso'][2]]]], k)
        ok('잠깐 멈출 때는 그대로', k['pause'] == [True, 0], k); ok('다른 아기의 수면은 그대로', k['other'] == [True, 0], k)
        print('5) 다시 켜기'); pg.reload(); ok('로그인이 그대로', wait("() => typeof SCR !== 'undefined' && SCR.cur === 'app' && S.me", 12000)); pg.wait_for_timeout(1500)
        print('5-1) 작은 미리보기가 없는 옛 사진'); S.errs.clear(); S.miss = True
        n = E('''async () => { const mk = () => { const i = new Image(); i.src = 'https://media.test/o/u/old-t.jpg?e=1&s=x'; document.body.append(i); return i; }, w = ms => new Promise(r => setTimeout(r, ms)); const a = mk(); await w(900); const b = mk(); await w(900); return [a, b].map(i => i.naturalWidth); }''')
        ok('원본으로 바꿔 보여줌 (같은 사진이 두 군데여도)', n == [1200, 1200], n); pg.wait_for_timeout(3500); ok("'파일 없음'으로 잘못 적지 않음", not [x for x in S.errs if x['k'] == 'media'], S.errs)
        print('5-2) 앱을 내렸다 다시 열 때 실시간 연결')
        ST = "() => Object.values(FAM_CH).map(c => c.state).join()"
        ok('켜져 있을 때 연결됨', wait("() => Object.values(FAM_CH).some(c => c.state === 'joined')", 8000), [E(ST), E('() => WSN')]); w0 = E('() => WSN')
        E("() => { window._hid = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => window._hid }); rtSleep(); }"); pg.wait_for_timeout(2500)
        ok('내리면 연결이 실제로 끊김', E('() => WSN')['closed'] > w0['closed'] and not E("() => sb.realtime.isConnected()"), E('() => WSN'))
        E("() => { window._hid = false; document.dispatchEvent(new Event('visibilitychange')); }")
        ok('다시 열면 새로 붙음', wait("() => Object.values(FAM_CH).some(c => c.state === 'joined')", 8000) and E('() => WSN')['open'] > w0['open'], [E(ST), E('() => WSN')])
        ok('화면 오류 없음', not errs, errs[:4]); un = [x for x in S.errs if x['k'] in ('error', 'promise', 'react')]; ok('숨은 오류 없음', not un, un[:4])
    except Exception as ex: ok('끝까지 진행됨', False, str(ex)[:500]); print('   ', errs[:4], [x[0] for x in S.log][-15:])
    ctx.close()
    print('6) 다른 페이지'); c2 = b.new_context(); c2.route(re.compile(r'https://'), lambda r: r.abort()); q = c2.new_page(); q.goto(BASE + '/index.html')
    try: q.wait_for_function('() => navigator.serviceWorker.controller', timeout=15000); live = True
    except Exception: live = False
    ok('오프라인 준비가 끝남', live)
    for u in ('/terms.html', '/join', '/admin/'): q.goto(BASE + u); ok(u + ' 는 원래 페이지가 뜸', 'TERMS-PAGE' in q.content(), q.title())
    c2.set_offline(True)
    try: q.goto(BASE + '/index.html'); off = q.evaluate('() => !!window.GiaReact')
    except Exception as ex: off = False
    ok('인터넷이 없어도 앱이 켜짐', off); b.close()
print('핵심 흐름: ' + ('모두 통과' if not bad else f'{len(bad)}개 실패 — ' + ', '.join(bad))); sys.exit(1 if bad else 0)
