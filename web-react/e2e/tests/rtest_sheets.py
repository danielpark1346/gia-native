from playwright.sync_api import sync_playwright
import json, itertools
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
SPY2 = r"""() => { const spy = n => (...a) => window._log.push(n + ':' + a.filter(x => typeof x !== 'object').join(','));
  openPostEdit = spy('postEdit'); deletePost = spy('delPost'); reportContent = spy('report'); toggleBlock = spy('block'); openProfile = spy('profile');
  react = spy('react'); startReply = spy('startReply'); inviteToRoom = spy('inviteToRoom'); loadRooms = async () => {}; navigator.clipboard.writeText = async t => window._log.push('copy:' + t); }"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1600}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
        pg.evaluate("() => { S.rooms['r:abc'].created_by = 'u-me'; S.room = 'family'; pickRoomMsgs(); }")
        out = {}
        cases = [('pm:mine', "openPostMenu('p0')"), ('pm:other', "openPostMenu('p1')"), ('likers:p1', "openLikers('p1')"), ('likers:p0', "openLikers('p0')"),
                 ('msg:text-mine', "openMsgSheet(115)"), ('msg:text-other', "openMsgSheet(100, 'rx')"), ('msg:image', "openMsgSheet(103)"), ('msg:sticker', "openMsgSheet(108)"), ('msg:file', "openMsgSheet(109)"),
                 ('room:family', "openRoomInfo('family')"), ('room:grp', "openRoomInfo('r:abc')"), ('room:dm', "openRoomInfo('dm:01011112222-01033334444')")]
        for k, js in cases:
            pg.evaluate(f"() => {{ S.room = '{'r:abc' if 'r:abc' in js else 'family'}'; pickRoomMsgs(); {js}; }}"); pg.wait_for_timeout(150)
            out['dom:' + k] = pg.evaluate(NS, 'sheet')
        pg.evaluate(SPY2); pg.evaluate("() => { window._log = []; S.room = 'family'; pickRoomMsgs(); }")
        def clk(sel): pg.evaluate(f"() => {{ const e = document.querySelector({json.dumps(sel)}); if (e) e.click(); else window._log.push('MISSING {sel}'); }}"); pg.wait_for_timeout(200)
        def mark(t): pg.evaluate('t => window._log.push("== " + t)', t)
        for js, sels in [("openPostMenu('p0')", ['#pmEdit']), ("openPostMenu('p0')", ['#pmDel']), ("openPostMenu('p1')", ['#pmReport']), ("openPostMenu('p1')", ['#pmBlock']),
                         ("openLikers('p1')", ['#sheet .prow']), ("openMsgSheet(115)", ['#sheet .rxbar button']), ("openMsgSheet(115)", ['#mReply']), ("openMsgSheet(115)", ['#mCopy']),
                         ("openMsgSheet(115)", ['#mDel']), ("openRoomInfo('r:abc')", ['#sheet [data-kick]']), ("openRoomInfo('r:abc')", ['#riAdd']), ("openRoomInfo('r:abc')", ['#riLeave']),
                         ("openRoomInfo('dm:01011112222-01033334444')", ['#riDel']), ("openRoomInfo('family')", ['#riClear'])]:
            mark(js + ' ' + sels[0]); pg.evaluate(f"() => {{ S.room = '{'r:abc' if 'r:abc' in js else 'family'}'; S.rooms['r:abc'] = S.rooms['r:abc'] || {{ id: 'r:abc', name: '', phones: ['01011112222','01033334444','01055556666'], created_by: 'u-me' }}; pickRoomMsgs(); {js}; }}"); pg.wait_for_timeout(120)
            for s_ in sels: clk(s_)
            out.setdefault('hidden', []).append(pg.evaluate("() => document.getElementById('modal').classList.contains('hidden')"))
        # 메시지 수정
        pg.evaluate("() => { S.cleared = {}; S.room = 'family'; pickRoomMsgs(); openMsgSheet(102); }"); clk('#mEdit'); out['editDom'] = pg.evaluate(NS, 'sheet')
        out['editExists'] = pg.evaluate("() => [!!document.querySelector('#meIn'), document.getElementById('modal').className, S.msgs.map(m=>m.id).join(',').slice(0,80)]")
        if out['editExists'][0]: pg.fill('#meIn', '수정된 메시지', force=True)
        clk('#meOk'); pg.wait_for_timeout(200); out['afterEdit'] = pg.evaluate("() => S.allMsgs.find(m => m.id === 102).body")
        pg.evaluate("() => { S.room = 'r:abc'; openRoomInfo('r:abc'); }"); pg.fill('#riName', '우리끼리', force=True); clk('#riNameOk')
        out['log'] = pg.evaluate("() => window._log"); out['errors'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in [k for k in o if k.startswith('dom:')] + ['editDom']:
    same = o[k] == r[k]; print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r[k]))
    if not same:
        a, c = o[k], r[k]; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
        print('  orig :', a[max(0, i-120):i+140]); print('  react:', c[max(0, i-120):i+140])
for k in ['editExists', 'hidden', 'afterEdit', 'errors']: print(k, '|', o[k], '|', r[k])
print('log same:', o['log'] == r['log'])
for a, c in itertools.zip_longest(o['log'], r['log'], fillvalue='∅'):
    print((' = ' if a == c else ' ≠ ') + f'{a[:70]:72s} {c[:70] if a != c else ""}')
