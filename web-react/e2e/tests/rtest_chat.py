from playwright.sync_api import sync_playwright
import json
SETUP = open('/tmp/rtest_run.py').read().split('SETUP = r"""')[1].split('"""')[0]
CHAT = r"""() => {
  const chain = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? (res => res({ data: null, error: null })) : chain(), apply: () => chain() }); sb = chain();
  const me = 'u-me', mom = 'u-mom', gm = 'u-gm';
  try { ACTIVE_FAM = homeFam(); } catch (e) {}
  S.posts[2].poll = { q: '이름?', multi: true, options: [{ id: 'a', text: '지아' }, { id: 'b', text: '하윤' }] }; S.posts[2].post_votes = [{ user_id: mom, option_id: 'a' }];
  S.gg = [{ id: 'g1', title: '아기 욕조', brand: '스토케', price: 39000, orig_price: 52000, image_url: 'https://x/g.jpg', descr: '써보니 좋아요', ends_at: new Date(Date.now() + 3 * 864e5).toISOString() }];
  const t0 = Date.parse('2026-12-17T01:00:00Z'), T = n => new Date(t0 + n * 60000).toISOString();
  let id = 100; const M = (by, o, min) => ({ id: id++, room: 'family', created_by: by, created_at: T(min), kind: null, body: '', ...o });
  const ms = [
    M(mom, { body: '안녕 지아 사진 봐 https://example.com/a. 좋다' }, 0), M(mom, { body: '😍😍' }, 1), M(me, { body: '응 너무 귀여워' }, 2),
    M(mom, { kind: 'image', media_path: 'u/p1.jpg', width: 1080, height: 1350 }, 30),
    M(mom, { kind: 'image', media_path: 'u/p2.jpg', grp: 'G1' }, 31), M(mom, { kind: 'image', media_path: 'u/p3.jpg', grp: 'G1' }, 31), M(mom, { kind: 'image', media_path: 'u/p4.jpg', grp: 'G1' }, 31),
    M(gm, { kind: 'video', media_path: 'u/p21.jpg', media_poster: 'u/p21-p.jpg', width: 720, height: 1280 }, 32),
    M(gm, { kind: 'sticker', body: '7' }, 33), M(me, { kind: 'file', media_path: 'u/p5.jpg', file_name: '출생신고서.pdf', file_size: 345678 }, 34),
    M(me, { kind: 'poll', poll: { q: '저녁 뭐 먹지', multi: false, options: [{ id: 'x', text: '치킨' }, { id: 'y', text: '피자' }] }, msg_votes: [{ user_id: mom, option_id: 'x' }, { user_id: me, option_id: 'x' }] }, 35),
    M(mom, { kind: 'post', post_id: 'p1', media_path: 'u/p1.jpg', body: '오늘 지아' }, 90), M(mom, { kind: 'post', post_id: null, body: '' }, 91),
    M(gm, { kind: 'storyreply', media_path: 'u/p6.jpg', body: '이쁘다' }, 92),
    M(mom, { body: '답장이야', reply_to: 102, reply_uid: me, reply_text: '응 너무 귀여워', edited_at: T(95) }, 93),
    M(me, { body: '마지막 내 메시지' }, 94)];
  S.allMsgs = ms; S.room = 'family'; S.chatView = 'room'; S.chatLimit = 60;
  S.rx = { 100: [{ user_id: me, emoji: '❤️' }, { user_id: gm, emoji: '😂' }], 103: [{ user_id: gm, emoji: '👍' }] };
  S.reads = { family: { [mom]: 115, [gm]: 110 } }; S.readsReady = true; S.cleared = {};
  S.rooms = { 'r:abc': { id: 'r:abc', name: '', phones: ['01011112222', '01033334444', '01055556666'] } };
  S.allMsgs.push({ id: 200, room: 'r:abc', created_by: gm, created_at: T(100), body: '단체방 첫 메시지' });
  S.allMsgs.push({ id: 201, room: 'dm:01011112222-01033334444', created_by: mom, created_at: T(101), kind: 'image', media_path: 'u/p7.jpg' });
  S.overview = [{ family_id: 'fx', room: 'family', room_name: '가족 대화방', space_name: '박유나', unread: 3, last_id: 9, last_body: '안녕하세요', last_by: 'zz', last_at: T(50) },
                { family_id: 'fx', room: 'dm:010-011', room_name: '이모', space_name: '박유나', unread: 0, last_id: 8, last_kind: 'image', last_at: T(40) }];
  pickRoomMsgs();
}"""
NORM = open('/tmp/rtest_run.py').read().split('NORM = r"""')[1].split('"""')[0]
NORMC = NORM.replace("getElementById('feed')", "getElementById(arguments[0] || 'feed')").replace("() => {", "(id) => {").replace("getElementById(arguments[0] || 'feed')", "getElementById(id)")
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT)
        out = {}
        pg.evaluate("() => { S.albumView = 'feed'; S.albumFilter = 'all'; renderAlbum(); }"); out['feed'] = pg.evaluate(NORMC, 'feed')
        pg.evaluate("() => { S.albumFilter = 'zzz'; S.postsHasMore = false; renderAlbum(); }"); out['feedEmpty'] = pg.evaluate(NORMC, 'feed')
        pg.evaluate("() => { S.albumFilter = 'all'; S.postsHasMore = true; }")
        for room in ['family', 'r:abc', 'dm:01011112222-01033334444', 'dm:01011112222-01055556666']:
            pg.evaluate(f"() => {{ S.room = {json.dumps(room)}; S.chatView = 'room'; pickRoomMsgs(); document.getElementById('chat')._sig = null; renderChat(true); }}")
            out['room:' + room] = pg.evaluate(NORMC, 'chat')
        for f in ['all', 'unread', 'xspace']:
            pg.evaluate(f"() => {{ S.chatView = 'inbox'; S.inboxFilter = '{f}'; document.getElementById('inbox')._sig = null; renderInbox(); }}")
            out['inbox:' + f] = pg.evaluate(NORMC, 'inbox')
        # 새 메시지 하나 → 기존 말풍선 DOM 유지되는지
        pg.evaluate("() => { S.room = 'family'; S.chatView = 'room'; pickRoomMsgs(); renderChat(true); window._rows = [...document.querySelectorAll('#chat .mrow')]; S.allMsgs.push({ id: 300, room: 'family', created_by: 'u-mom', created_at: new Date(Date.parse('2026-12-17T01:00:00Z') + 96 * 60000).toISOString(), body: '새 메시지' }); pickRoomMsgs(); renderChat(); }")
        out['kept'] = pg.evaluate("() => { const now = [...document.querySelectorAll('#chat .mrow')]; return window._rows.filter(r => now.includes(r)).length + '/' + window._rows.length; }")
        out['errors'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o:
    if k in ('kept', 'errors'): continue
    same = o[k] == r[k]; print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r[k]))
    if not same:
        a, c = o[k], r[k]; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
        print('  orig :', a[max(0, i-200):i+150]); print('  react:', c[max(0, i-200):i+150])
print('rows kept after new msg: orig', o['kept'], 'react', r['kept']); print('errors', o['errors'], r['errors'])
