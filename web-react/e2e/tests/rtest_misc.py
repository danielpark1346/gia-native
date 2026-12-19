from playwright.sync_api import sync_playwright
import json, itertools, re
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
def norm(s): return re.sub(r' class=(?=[ >])', '', s)
STUB = r"""() => {
  const ph = Object.values(S.members).map(m => m.phone).filter(p => p !== S.me.phone);
  window._ph = [...new Set(ph)];
  const spy = n => (...a) => { window._log.push(n + ':' + JSON.stringify(a.map(x => typeof x === 'function' ? 'fn' : x)).slice(0, 140)); };
  loadRooms = async () => window._log.push('loadRooms'); openRoom = spy('openRoom'); renderChatAll = () => {}; renderChat = () => {}; pickRoomMsgs = () => {};
  S.famOut = new Set(window._ph.slice(0, 2)); S.rooms = S.rooms || {}; S.rooms['r:x'] = { name: '외가방', phones: [S.me.phone, window._ph[0]] }; S.room = 'r:x';
  openProfile = spy('openProfile'); setPref = async (k, v) => { window._log.push('setPref:' + k + v); return k !== 'news'; }; renderBell = () => {}; renderNoti = () => {};
  unsubscribePush = async () => window._log.push('unsub'); pushActive = async () => true; subscribePush = async () => 'granted';
  const now = Date.now();
  appNotis = () => [{ title: '💬 가족방', body: '엄마: 안녕', timestamp: now - 5 * 6e4, data: { url: './#chat', room: 'family' }, _app: true }];
  notiItems = () => [{ title: '새 사진', body: '아빠가 사진을 올렸어요', timestamp: now - 3 * 36e5, nid: 7, data: { url: './#album', target: 'p1' } }, { title: '댓글', body: '외할머니: 예쁘다', nid: 8, data: {} }];
  markRoomRead = spy('markRoomRead'); readOneNoti = spy('readOneNoti'); clearAllSections = spy('clearAll'); navTarget = spy('navTarget');
  reportUser = spy('reportUser'); toggleBlock = spy('toggleBlock'); loadMembers = async () => {}; renderHeader = () => {}; renderAlbum = () => {}; renderDay = () => {}; refreshPeopleUI = () => {};
  ggOpenLink = (g, pl) => window._log.push('ggOpen:' + g.id + pl); renderStories = () => {};
  S.gg = [{ id: 'g1', title: '하기스 기저귀', brand: '하기스', price: 29900, orig_price: 39900, descr: '역대 최저가', image_url: 'x.jpg', ends_at: new Date(now + 3.5 * 864e5).toISOString() }, { id: 'g2', title: '젖병 세트', price: 15000 }];
  setActiveFam = spy('setActiveFam'); location.reload = () => window._log.push('reload');
  Radio.play = s => window._log.push('play:' + s.name); rbPlayable = async (q, n) => { window._log.push('rb:' + q.slice(0, 30)); return [{ name: 'KBS 클래식', url: 'https://k/1', bitrate: 128 }, { name: 'MBC FM4U', url: 'https://m/2' }]; };
  localStorage.removeItem('jia_radio_favs'); localStorage.removeItem('jia_radio_hidden'); localStorage.removeItem('jia_push_later');
  sb.rpc = (n, a) => { window._log.push('rpc:' + n + ':' + JSON.stringify(a || {}).slice(0, 120));
    const R = { my_pending_invites: [{ family_id: 'f9', baby_name: '박하윤', label: '', role: 'family', chon: 2 }, { family_id: 'f8' }], all_spaces: [{ family_id: 'f1', baby_name: '지아', member_cnt: 7, invite_code: 'AB12CD' }, { family_id: 'f2', baby_name: null, member_cnt: 2, invite_code: 'ZZ' }] };
    if (n === 'join_by_code' && a.p_code === 'BAD123') return Promise.resolve({ data: null, error: { message: 'bad_code' } });
    return Promise.resolve({ data: R[n] ?? null, error: null }); };
  const p0 = S.posts[0]; p0.poll = { q: '이름 뭐가 좋아?', options: [{ id: 'a', text: '지아' }, { id: 'b', text: '하윤' }] };
  const uids = Object.keys(S.members); p0.post_votes = [{ option_id: 'a', user_id: uids[0] }, { option_id: 'a', user_id: uids[1] }];
}"""
STEPS = [
  ('newchat', "openNewChat()"), ('nc-search', "window._fillSearch = 1"),
  ('nc-pick2', "[...document.querySelectorAll('#ncList input')].slice(0,2).forEach(i=>i.click())"),
  ('nc-go', "document.getElementById('ncGo').click()"), ('newchat-pre', "openNewChat([window._ph[1]])"), ('nc-go1', "document.querySelectorAll('#ncList input')[1].click(); document.getElementById('ncGo').click()"),
  ('inv-fam', "inviteToRoom('family')"), ('inv-fam-go', "document.querySelector('#raList input').click(); document.getElementById('raGo').click()"),
  ('inv-room', "inviteToRoom('r:x')"), ('inv-room-pick', "document.querySelector('#raList input').click()"), ('inv-room-go', "document.getElementById('raGo').click()"),
  ('poll', "openChatPollCompose()"), ('poll-voters', "openPollVoters(S.posts[0].id)"),
  ('noti-set', "openNotiSettings()"), ('noti-tog', "document.querySelector('#sheet .sw[data-k=\"msg\"]').click()"), ('noti-tog-fail', "document.querySelector('#sheet .sw[data-k=\"news\"]').click()"),
  ('noti-inbox', "openNotiInbox()"), ('ni-x', "document.querySelector('#sheet .noti-row [data-xi]').click()"), ('ni-open', "document.querySelector('#sheet .noti-row .noti-tx').click()"),
  ('ni2', "openNotiInbox()"), ('ni-clear', "document.getElementById('niClear').click()"),
  ('ua', "openUserActions('01055556666','외할머니')"), ('ua-rep', "document.getElementById('uaReport').click()"),
  ('report', "reportContent('post','p1','01055556666','게시물')"), ('rep-pick', "document.querySelectorAll('#rpReasons .rp-r')[2].click()"),
  ('rename', "openRename()"), ('avatar', "openAvatarChooser()"), ('av-back', "document.querySelector('#sheet [data-close]').click()"),
  ('cvis', "window._f = document.createElement('form'); _f.dataset.vmax='2'; _f.dataset.vside='M'; _f.dataset.replyceil='1'; _f.dataset.ceilmax='2'; _f.dataset.ceilside='M'; _f.innerHTML='<button class=\"cvis\"></button>'; openCommentVis(_f)"),
  ('cvis-ok', "const v=document.getElementById('cvVis'); v.value='1'; v.dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('cvOk').click(); window._log.push('form:'+_f.dataset.vmax+_f.dataset.vside+_f.textContent)"),
  ('gonggu', "openGonggu(0)"), ('gg-buy', "document.querySelectorAll('#ggRail [data-ggbuy]')[1].click()"),
  ('join', "openJoinByCode()"), ('ios', "openIosGuide()"), ('push', "maybeAskPush()"), ('push-later', "document.getElementById('npLater').click()"),
  ('pending', "checkPendingInvites()"), ('visit', "const u=Object.keys(S.members)[1]; openVisitHistory([u], S.members[u])"),
  ('radio', "openRadio()"), ('rd-fav', "document.querySelectorAll('#rdList .rd-fav')[0].click()"), ('rd-kr', "document.querySelector('#rdChips [data-k=\"kr\"]').click()"),
  ('rd-del', "document.querySelectorAll('#rdList .rd-del')[0].click()"), ('rd-favtab', "document.querySelector('#rdChips [data-k=\"fav\"]').click()"), ('rd-play', "document.querySelector('#rdList .rd-st').click()"),
  ('dev', "S.me.phone = DEV_PHONE; openDevPicker()"),
]
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1400}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate('() => { window._ons = openNotiSettings; }'); pg.evaluate(PREP); pg.evaluate(STUB); pg.evaluate('() => { openNotiSettings = window._ons; }')
        out = {}
        for k, js in STEPS:
            pg.evaluate('t => window._log.push("== " + t)', k)
            if k == 'nc-pick2': pg.fill('#ncSearch', '')
            try: pg.evaluate("() => { " + js + " }")
            except Exception as e: out[k + '!'] = 'ERR ' + str(e)[:200]; print(name, k, str(e)[:200])
            pg.wait_for_timeout(350)
            if k == 'poll':   # 투표 만들기 입력
                pg.fill('#cpQ', '주말에 뭐 할까?'); ins = pg.query_selector_all('#cpOpts input'); ins[0].fill('산책'); ins[1].fill('집콕')
                pg.click('#cpAdd'); pg.query_selector_all('#cpOpts input')[2].fill('지울항목'); pg.click('#cpAdd'); out['poll-mid'] = norm(pg.evaluate(NS, 'sheet'))
                pg.query_selector_all('#cpOpts .poll-x')[2].click(); pg.click('#cpMulti'); out['poll-ready'] = pg.evaluate("() => document.getElementById('cpGo').disabled")
                pg.click('#cpGo'); pg.wait_for_timeout(300)
            if k == 'nc-search': pg.fill('#ncSearch', '엄'); pg.wait_for_timeout(150)
            if k == 'nc-pick2': pass
            if k == 'rename': pg.fill('#renIn', '지아아빠'); pg.click('#renOk'); pg.wait_for_timeout(300)
            if k == 'join':
                pg.fill('#jcCode', 'ab'); pg.click('#jcGo'); pg.wait_for_timeout(200); out['join-err1'] = pg.evaluate("() => document.getElementById('jcErr').textContent")
                pg.fill('#jcCode', 'bad123'); pg.click('#jcGo'); pg.wait_for_timeout(300); out['join-err2'] = pg.evaluate("() => document.getElementById('jcErr').textContent")
            if k == 'radio': pg.wait_for_timeout(300)
            if k == 'rd-kr': pg.wait_for_timeout(300)
            out[k] = norm(pg.evaluate(NS, 'sheet')) + ('|hidden' if pg.evaluate("() => document.getElementById('modal').classList.contains('hidden')") else '')
            if k == 'pending': pg.click('#invDecline'); pg.wait_for_timeout(1000); out['pending-again'] = norm(pg.evaluate(NS, 'sheet'))
            if k == 'dev':
                pg.click('#sheet [data-dc="1"]'); pg.wait_for_timeout(300); out['dev-1'] = norm(pg.evaluate(NS, 'sheet'))
                pg.click('#sheet [data-ds="M"]'); pg.wait_for_timeout(300); out['dev-M'] = norm(pg.evaluate(NS, 'sheet'))
                pg.click('#devOff'); pg.wait_for_timeout(300)
        out['log'] = [re.sub(r'"(edited_at|created_at)":"[^"]*"', '', x) for x in pg.evaluate("() => window._log")]; out['errors'] = errs[:5]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o:
    if k == 'log': continue
    same = o[k] == r.get(k)
    if isinstance(o[k], str) and len(o[k]) > 100:
        print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r.get(k) or ''))
        if not same:
            a, c = o[k], r.get(k) or ''; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
            print('  orig :', a[max(0, i-120):i+150]); print('  react:', c[max(0, i-120):i+150])
    else: print(k, 'SAME' if same else 'DIFF', '|', o[k][:200] if isinstance(o[k], str) else o[k], '|', '' if same else r.get(k))
print('log same:', o['log'] == r['log'])
for a, c in itertools.zip_longest(o['log'], r['log'], fillvalue='∅'):
    print((' = ' if a == c else ' ≠ ') + a[:120] + ('' if a == c else '\n     ' + c[:120]))
