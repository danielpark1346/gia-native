from playwright.sync_api import sync_playwright
import json
SETUP = open('/tmp/rtest_run.py').read().split('SETUP = r"""')[1].split('"""')[0]
CAP = r"""
window._capL = {}; window._exit = 0;
const pl = () => ({ addListener: (ev, fn) => { (window._capL[ev] ||= []).push(fn); return Promise.resolve({ remove() {} }); } });
window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { App: { ...pl(), exitApp: () => { window._exit++; } }, Keyboard: pl() } };
"""
PREP = r"""() => { const chain = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? (res => res({ data: null, error: null })) : chain(), apply: () => chain() }); sb = chain();
  toast = () => {}; renderChatAll = (() => { const f = renderChatAll; return (...a) => { try { f(...a); } catch (e) {} }; })(); refreshSections = () => { window._rs = (window._rs || 0) + 1; }; setNativeBadge = () => { window._nb = (window._nb || 0) + 1; };
  show('app'); document.getElementById('install')?.classList.add('hidden'); S.allMsgs = []; S.chatView = 'inbox'; }"""
FIRE = "ev => { (window._capL[ev] || []).forEach(f => f({ keyboardHeight: 300, isActive: ev === 'appStateChange' ? window._act : undefined })); }"
STATE = r"""() => ({ tab: S.tab, cv: S.chatView, modal: !document.getElementById('modal').classList.contains('hidden'), viewer: !document.getElementById('viewer').classList.contains('hidden'),
  cmt: !!document.querySelector('.cs-ov.open'), ped: !!document.querySelector('.ped'), pin: !!document.querySelector('.ped-input:not(.hidden)'), sv: typeof svState !== 'undefined' && !!svState, exit: window._exit,
  kb: document.documentElement.style.getPropertyValue('--kb'), body: ['kb-open', 'kb-android', 'kb-sub'].filter(c => document.body.classList.contains(c)).join(','), rs: window._rs || 0, nb: window._nb || 0,
  listeners: Object.keys(window._capL).sort().map(k => k + ':' + window._capL[k].length).join(' ') })"""
STEPS = [
  ('init', ""),
  ('back-home', "BACK"),
  ('today', "setTab('today')"), ('back-today', "BACK"),
  ('room', "setTab('chat'); S.chatView = 'room'; S.room = 'family'; renderChatAll()"), ('back-room', "BACK"), ('back-chatinbox', "BACK"),
  ('sheet', "openTodoForm()"), ('viewer-over', "openViewer(['https://x/a.jpg'])"), ('back-v', "BACK"), ('back-s', "BACK"), ('back-exit', "BACK"),
  ('cmt', "openPostComments('p1')"), ('back-cmt', "BACK"),
  ('ped', "PED"), ('ped-text', "[...document.querySelectorAll('.ped button')].find(b => b.textContent.includes('글자'))?.click()"), ('back-ped1', "BACK"), ('back-ped2', "BACK"),
  ('kb-show', "KB:keyboardWillShow"), ('kb-did', "KB:keyboardDidShow"), ('kb-hide', "KB:keyboardWillHide"),
  ('app-bg', "window._act = false; KB:appStateChange"), ('app-fg', "window._act = true; KB:appStateChange"),
  ('pop-room', "setTab('chat'); S.chatView = 'room'; renderChatAll(); window.dispatchEvent(new PopStateEvent('popstate'))"),
  ('hash-cal', "location.hash = 'cal'"), ('hash-room', "location.hash = 'room=family'"),
]
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.add_init_script(CAP)
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1800)
        pg.evaluate(SETUP); pg.evaluate(PREP); out = {}
        for sid, js in STEPS:
            try:
                for part in [x.strip() for x in js.split(';')] if js.startswith('window._act') else [js]:
                    if not part: continue
                    if part == 'BACK': pg.evaluate("ev => { (window._capL[ev] || []).forEach(f => f()); }", 'backButton')
                    elif part.startswith('KB:'): pg.evaluate("(" + FIRE + ")", part[3:])
                    elif part == 'PED': pg.evaluate("async () => { const r = await fetch('/a.png'); const bl = await r.blob(); openPhotoEditor(new File([bl], 'a.png', { type: 'image/png' }), () => {}); }")
                    else: pg.evaluate('() => { ' + part + ' }')
                pg.wait_for_timeout(400)
                out[sid] = pg.evaluate(STATE)
            except Exception as e: out[sid] = {'ERR': str(e)[:200]}
        out['errs'] = errs; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for sid, _ in STEPS:
    a, c = o.get(sid), r.get(sid)
    print('SAME' if a == c else 'DIFF', sid, '' if a == c else '\n   O: ' + json.dumps(a, ensure_ascii=False) + '\n   R: ' + json.dumps(c, ensure_ascii=False))
print("errs O", o["errs"][:5]); [print(s, json.dumps(r[s], ensure_ascii=False)) for s, _ in STEPS]
