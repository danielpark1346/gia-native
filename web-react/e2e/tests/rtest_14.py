from playwright.sync_api import sync_playwright
import json, itertools, re
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
def norm(s):
    s = re.sub(r' class=(?=[ >])', '', s); s = re.sub(r'(<textarea[^>]*>)[^<]*</textarea>', r'\1</textarea>', s)
    s = s.replace('<input checked= ', '<input ')
    return re.sub(r'blob:http://localhost:8766/[0-9a-f-]+', 'BLOB', s)
STUB = r"""() => {
  const L = x => window._log.push(x);
  sharePostTo = (p, room) => L('share:' + p.id + ':' + room); openProfile = u => L('profile:' + u); pickStory = () => L('pickStory'); openGonggu = i => L('gonggu:' + i);
  saveMedia = () => L('saveMedia:' + S.viewed.idx); shareMedia = () => L('shareMedia:' + S.viewed.idx); openRoomInfo = r => L('roomInfo:' + r); inviteToRoom = r => L('invite:' + r);
  selectBaby = id => L('selectBaby:' + id); settingsNav = (a, b) => L('nav:' + a); openJoinByCode = () => L('joinCode'); openNewChat = () => L('newChat');
  markStorySeen = s => L('seen:' + s.id); storyLike = (s) => { L('like:' + s.id); S.storyLikes.has(s.id) ? S.storyLikes.delete(s.id) : S.storyLikes.add(s.id); };
  storyReact = (s, e) => L('react:' + s.id + e); storyReply = async (s, t) => L('reply:' + s.id + t);
  S.allBabies = [{ id: 'b1', family_id: ACTIVE_FAM, space_name: '지아네', my_role: 'parent', baby_first: '지아', baby_gender: 'F' }, { id: 'b2', family_id: ACTIVE_FAM, space_name: '지아네', my_role: 'parent', baby_first: '하윤', baby_gender: 'M' },
    { id: 'b9', family_id: 'f9', space_name: '조카네', my_role: 'family', baby_first: '서준', baby_gender: 'M' }];
  S.spaces = [{ is_parent: true }, { is_parent: false }];
  const now = Date.now(), uids = Object.keys(S.members);
  S.stories = [{ id: 's1', created_by: uids[1], kind: 'image', media_path: 'u/st1.jpg', caption: '산책 중', created_at: new Date(now - 3600e3).toISOString(), expires_at: new Date(now + 20 * 3600e3).toISOString() },
    { id: 's2', created_by: uids[1], kind: 'image', media_path: 'u/st2.jpg', created_at: new Date(now - 1800e3).toISOString(), expires_at: new Date(now + 20 * 3600e3).toISOString() },
    { id: 's3', created_by: uids[2], kind: 'image', media_path: 'u/st3.jpg', caption: '', created_at: new Date(now - 600e3).toISOString(), expires_at: new Date(now + 20 * 3600e3).toISOString() }];
  S.storySeen = new Set(); S.storyLikes = new Set(); S.storyLikeCnt = { s1: 2 }; S.storyCmtCnt = { s1: 1 };
  S.gg = [{ id: 'g1', title: '기저귀', image_url: 'g.jpg' }]; S.online = new Set([uids[1]]);
  S.posts[0].tags = ['산책']; S.posts[1].tags = ['산책', '외가'];
}"""
CANON = r"""sel => { const e0 = document.querySelector(sel); if (!e0) return 'NONE'; const e = e0.cloneNode(true);
  const walk = n => { [...n.childNodes].forEach(c => { if (c.nodeType === 3) { if (!c.textContent.trim()) c.remove(); else c.textContent = c.textContent.replace(/\s+/g, ' '); } else if (c.nodeType === 1) walk(c); }); };
  walk(e);
  const fix = el => { if (el.hasAttribute('style')) { const t = el.style.cssText; if (t) el.setAttribute('style', t); else el.removeAttribute('style'); }
    if (el.getAttribute('class') === '') el.removeAttribute('class'); else if (el.hasAttribute('class')) el.setAttribute('class', el.getAttribute('class').trim().replace(/\s+/g, ' '));
    ['value', 'onerror', 'onclick', 'checked', ...(el.id === 'meBox' || el.id === 'albumBar' ? ['id'] : [])].forEach(a => el.removeAttribute(a));
    const at = [...el.attributes].map(a => [a.name, a.value]).sort(); [...el.attributes].forEach(a => el.removeAttribute(a.name)); at.forEach(([k, v]) => el.setAttribute(k, v)); };
  fix(e); e.querySelectorAll('*').forEach(fix); return e.outerHTML; }"""
def outer(pg, sel): return norm(pg.evaluate(CANON, sel))
STEPS = [
  ('header', "renderHeader()", ['#babyChip', '#babyAge', '#myAv']),
  ('babymenu', "document.getElementById('babyChip').click()", ['#babyMenu']),
  ('babysel', "document.querySelector('#babyMenu .bm[data-bid=\"b2\"]').click()", ['#babyMenu']),
  ('stories', "renderStories()", ['#stories']),
  ('story-click', "document.querySelector('#stories .story[data-mine=\"1\"] .plus').click(); document.querySelector('#stories .gg-story').click(); [...document.querySelectorAll('#stories .story')].find(b => !b.dataset.story && !b.dataset.mine && !b.dataset.gg)?.click()", []),
  ('filter', "S.albumView='feed'; S.albumFilter='all'; setTab('album'); renderAlbum()", ['#albumFilter']),
  ('filter-pick', "document.querySelector('#albumFilter [data-f=\"t:산책\"]').click()", ['#albumFilter']),
  ('cal', "S.albumFilter='all'; renderAlbum(); document.getElementById('btnCal').click()", ['#sheet']),
  ('cal-prev', "document.getElementById('cPrev').click()", ['#sheet']),
  ('share', "openPostShare(S.posts[0].id)", ['#sheet']),
  ('share-send', "document.querySelectorAll('#psList .ps-t')[1].click()", []),
  ('prog', "window._pb = progressBar('올리는 중…'); _pb.set('올리는 중 · 42%', 42)", ['#upProg']),
  ('devbar', "S.dev = { chon: 1, side: 'M' }; renderDevBar()", ['#devBar']),
  ('devbar-god', "S.dev = { chon: 'god' }; renderDevBar()", ['#devBar']),
  ('devbar-off', "S.dev = null; renderDevBar()", ['#devBar']),
  ('inbox-head', "closeModal(); setTab('chat'); S.chatView='inbox'; renderChatAll()", ['#chatHead']),
  ('inbox-tab', "document.querySelector('#inboxTabs [data-if=\"unread\"]').click()", ['#chatHead']),
  ('room-head', "document.querySelector('#inboxTabs [data-if=\"all\"]').click(); openRoom('family')", ['#chatHead']),
  ('room-info', "document.getElementById('chInfo').click(); document.getElementById('chInfo3') && document.getElementById('chInfo3').click()", []),
  ('reply', "startReply(S.msgs[S.msgs.length-1].id)", ['#replyBar']),
  ('reply-x', "document.getElementById('rbX').click()", ['#replyBar']),
  ('typing', "S.typing[S.room] = { a: { nick: '엄마', until: Date.now() + 9000 }, b: { nick: '외할머니', until: Date.now() + 9000 }, c: { nick: '이모', until: Date.now() + 9000 } }; renderTyping()", ['#typingBar']),
  ('typing-off', "S.typing[S.room] = {}; renderTyping()", ['#typingBar']),
  ('stk', "document.getElementById('stkBtn').click()", ['#stkPanel']),
  ('stk-pick', "document.querySelector('#stkPanel button[data-s=\"05\"]').click()", ['#stkPanel', '#pendBar']),
  ('dm-head', "openRoom(Object.keys(S.rooms).find(r => r.startsWith('dm:')) || ('dm:' + [S.me.phone, Object.values(S.members).find(m => m.phone !== S.me.phone).phone].sort().join('-')))", ['#chatHead']),
  ('viewer', "setTab('album'); openViewer(postGallery(S.posts.find(p => p.post_photos.length > 1)), { idx: 0 })", ['#viewer']),
  ('viewer-next', "document.getElementById('vNext').click()", ['#viewer']),
  ('viewer-save', "document.getElementById('viewerSave').click(); document.getElementById('viewerShare').click()", []),
  ('viewer-x', "document.getElementById('viewerX').click()", ['#viewer']),
  ('viewer2', "openViewer('https://x/one.jpg', { name: 'a' })", ['#viewer']),
  ('viewer-bg', "document.getElementById('viewerBox').click()", ['#viewer']),
  ('sv', "openStoryViewer(Object.values(S.members)[1].phone)", ['.sv-ov']),
]
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1400}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB)
        out = {}
        for k, js, sels in STEPS:
            pg.evaluate('t => window._log.push("== " + t)', k)
            try: pg.evaluate("() => { " + js + " }")
            except Exception as e: out[k + '!'] = 'ERR ' + str(e)[:160]
            pg.wait_for_timeout(300)
            for sel in sels: out[k + ' ' + sel] = outer(pg, sel)
        # 스토리 보기 동작
        def sv(js): pg.evaluate("() => { " + js + " }"); pg.wait_for_timeout(250)
        sv("document.querySelector('.sv-like').click()"); out['sv-liked'] = outer(pg, '.sv-foot')
        sv("document.querySelector('.sv-rx[data-e=\"🔥\"]').click()")
        sv("document.querySelector('[data-nav=\"next\"]').click()"); out['sv-next'] = re.sub(r'width: [0-9.]+%', 'W', outer(pg, '.sv-ov'))
        sv("document.querySelector('[data-nav=\"next\"]').click()"); out['sv-next2'] = re.sub(r'width: [0-9.]+%', 'W', outer(pg, '.sv-ov'))
        sv("document.querySelector('[data-nav=\"prev\"]').click()"); out['sv-prev'] = re.sub(r'width: [0-9.]+%', 'W', outer(pg, '.sv-ov'))
        sv("document.querySelector('.sv-x').click()"); out['sv-closed'] = pg.evaluate("() => !document.querySelector('.sv-ov')")
        out['log'] = pg.evaluate("() => window._log.filter(x => !x.startsWith('toast'))"); out['errors'] = errs[:4]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o:
    if k == 'log': continue
    same = o[k] == r.get(k)
    if isinstance(o[k], str) and len(o[k]) > 120:
        print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r.get(k) or ''))
        if not same:
            a, c = o[k], r.get(k) or ''; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
            print('  orig :', a[max(0, i-110):i+150]); print('  react:', c[max(0, i-110):i+150])
    else: print(k, 'SAME' if same else 'DIFF', '|', o[k] if isinstance(o[k], (bool, list)) else str(o[k])[:150], '|', '' if same else str(r.get(k))[:150])
print('log same:', o['log'] == r['log'])
for a, c in itertools.zip_longest(o['log'], r['log'], fillvalue='∅'):
    if a != c: print(' ≠ ' + a[:110] + '\n     ' + c[:110])
