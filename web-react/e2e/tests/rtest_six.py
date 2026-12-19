from playwright.sync_api import sync_playwright
import json
src = open('/tmp/rtest_chat.py').read(); exec(src.split('res = {}')[0])
PREP = r"""() => { toast = m => (window._t = (window._t || []).concat(m)); try { loadPostComments = async () => {}; } catch (_) {} try { markRead = () => {}; } catch (_) {} S.chatView = 'inbox'; show('app'); document.getElementById('install')?.classList.add('hidden'); }"""
ST = r"""() => { const main = document.getElementById('main'), chat = document.getElementById('chat');
  const card = id => { const e = document.querySelector(`.card[data-id="${id}"]`); return e ? (e.getAttribute('style') || '') : 'none'; };
  const cs = [...document.querySelectorAll('.cs-ov')].map(e => (e.id || '-') + ':' + e.className).join(' ');
  const up = document.getElementById('upProg'), dev = document.getElementById('devBar');
  return { mainTop: main.scrollTop > 0 ? 1 : 0, card5: card('p5'), card7: card('p7'), grid: document.getElementById('feed').classList.contains('gridmode'),
    chat: chat ? (chat.scrollHeight - chat.scrollTop - chat.clientHeight < 4 ? 'bottom' : chat.scrollTop < 4 ? 'top' : 'mid') : null,
    flash: [...document.querySelectorAll('#chat .mrow.flash')].map(e => e.dataset.id).join(','), cs, sv: document.querySelectorAll('.sv-ov').length, ped: document.querySelectorAll('.ped').length,
    up: up ? up.className + '|' + up.textContent + '|' + (up.querySelector('b') || {}).style?.width : 'none', dev: dev ? dev.textContent : 'none',
    body: ['is-parent', 'god-view', 'dev-on', 'boy', 'kb-open'].filter(c => document.body.classList.contains(c)).join(','),
    modal: document.getElementById('modal').classList.contains('hidden') ? '-' : ((document.querySelector('#sheet h3') || {}).textContent || 'open'),
    cvis: (document.querySelector('#cmtSheet .cvis') || {}).textContent || '', active: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : '', toast: (window._t || []).join('/') }; }"""
STEPS = [
  ('init', "setTab('album'); S.albumView = 'feed'; renderAlbum()", 0),
  ('scroll-then-tab', "document.getElementById('main').scrollTop = 900; setTab('today')", 0),
  ('back-album', "setTab('album'); document.getElementById('main').scrollTop = 0", 0),
  ('goToPost', "goToPost('p5')", 1400),
  ('hl-gone', "", 2200),
  ('grid', "S.albumView = 'grid'; renderAlbum()", 0),
  ('gridText', "document.querySelector('.acell.textcell').click()", 1200),
  ('filter-top', "S.albumView = 'feed'; renderAlbum(); document.getElementById('main').scrollTop = 600; document.querySelector('.card .hl[data-act=\"tag\"]').click()", 300),
  ('filter-all', "S.albumFilter = 'all'; renderAlbum()", 0),
  ('chat-open', "setTab('chat'); openRoom('family')", 600),
  ('chat-up', "document.getElementById('chat').scrollTop = 0", 100),
  ('chat-newmsg', "S.allMsgs.push({ id: 300, room: 'family', created_by: 'u-mom', created_at: new Date().toISOString(), body: '새 메시지' }); pickRoomMsgs(); renderChat()", 300),
  ('chat-force', "renderChat(true)", 400),
  ('chat-newmsg2', "S.allMsgs.push({ id: 301, room: 'family', created_by: 'u-mom', created_at: new Date().toISOString(), body: '또 새 메시지' }); pickRoomMsgs(); renderChat()", 400),
  ('jump', "document.querySelector('#chat .qr').click()", 300),
  ('jump-after', "", 1200),
  ('older', "S.chatLimit = 6; S._x = 1; renderChat(true)", 400),
  ('older-click', "document.getElementById('chat').scrollTop = 0; (document.querySelector('#chat .load-older') || {}).click?.()", 400),
  ('attach', "S.chatLimit = 60; renderChat(true); document.getElementById('chatIn').focus(); document.body.classList.add('kb-open'); document.getElementById('chatPlus').click()", 300),
  ('attach-close', "closeModal(); setTab('album')", 0),
  ('cmt-open', "openPostComments('p1')", 400),
  ('cvis-open', "document.querySelector('#cmtSheet .cvis').click()", 300),
  ('cvis-ok', "document.getElementById('cvVis').value = '1'; document.getElementById('cvVis').dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('cvOk').click()", 400),
  ('cvis-cancel', "document.querySelector('#cmtSheet .cvis').click(); setTimeout(() => document.querySelector('#sheet [data-close]').click(), 100)", 500),
  ('cmt-close', "closeCmtSheet()", 50),
  ('cmt-gone', "", 400),
  ('cmt-reopen-fast', "openPostComments('p1'); setTimeout(() => { closeCmtSheet(); openPostComments('p2'); }, 300)", 450),
  ('cmt-close2', "closeCmtSheet()", 500),
  ('prog', "window._pb = progressBar('올리는 중'); window._pb.set('사진 2/4', 50)", 100),
  ('prog-done', "window._pb.done()", 900),
  ('prog-again', "progressBar('또 올리는 중')", 100),
  ('dev-on', "S.dev = { chon: 1, side: 'P' }; renderDevBar()", 100),
  ('dev-god', "S.dev = { chon: 'god' }; renderDevBar()", 100),
  ('dev-off', "S.dev = null; renderDevBar()", 100),
  ('role', "applyRoleUI()", 50),
  ('boy', "S.fam.baby_gender = 'M'; applyBabyTheme()", 50),
  ('girl', "S.fam.baby_gender = 'F'; applyBabyTheme()", 50),
]
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); out = {}
        for sid, js, w in STEPS:
            try:
                if js: pg.evaluate('() => { ' + js + ' }')
                pg.wait_for_timeout(w or 150)
                out[sid] = pg.evaluate(ST)
            except Exception as e: out[sid] = {'ERR': str(e)[:200]}
        out['errs'] = errs; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for sid, *_ in STEPS:
    a, c = o.get(sid, {}), r.get(sid, {})
    if a == c: print('SAME', sid); continue
    print('DIFF', sid, {k: (a.get(k), c.get(k)) for k in sorted(set(a) | set(c)) if a.get(k) != c.get(k)})
print('errs', o['errs'][:4], r['errs'][:4])
