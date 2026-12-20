# 메시지 전달하기 (v373): 메뉴에 '↪ 전달' → 방 고르기 → 원본 파일 그대로 새 메시지
from playwright.sync_api import sync_playwright
import json
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 1600}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500)
    pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    pg.evaluate("""() => { window._rows = []; let n = 9000;
      DB.messages.insertSingle = async row => { window._rows.push(row); return { data: { ...row, id: ++n, created_by: S.me.user_id, created_at: new Date().toISOString() }, error: null }; };
      signMsgMedia = async () => {}; S.room = 'family'; pickRoomMsgs(); }""")
    def fwd(mid):
        pg.evaluate(f"() => {{ S.room = 'family'; pickRoomMsgs(); openMsgSheet({mid}); }}"); pg.wait_for_timeout(150)
        has = pg.evaluate("() => !!document.querySelector('#mFwd')")
        if not has: return {'btn': False}
        pg.evaluate("() => document.querySelector('#mFwd').click()"); pg.wait_for_timeout(200)
        h3 = pg.evaluate(H3)
        targets = pg.evaluate("() => [...document.querySelectorAll('#psList .ps-t')].map(e => e.dataset.room || ('dm:' + e.dataset.phone))")
        pg.evaluate("() => document.querySelectorAll('#psList .ps-t')[0].click()"); pg.wait_for_timeout(250)
        row = pg.evaluate("() => window._rows[window._rows.length - 1]")
        return {'btn': True, 'title': h3, 'hasFamily': 'family' in targets, 'n': len(targets), 'row': row,
                'closed': pg.evaluate("() => document.getElementById('modal').classList.contains('hidden')")}
    out = {}
    for mid in [115, 100, 103, 108, 109]:
        m = pg.evaluate(f"() => {{ const m = S.allMsgs.find(x => x.id === {mid}); return m && {{ kind: m.kind || 'text', path: m.media_path || null, body: m.body || '' }}; }}")
        r = fwd(mid); out[mid] = r
        ok = r.get('btn') and not r['hasFamily'] and r['closed'] and r['row']['room'] != 'family' and (r['row'].get('kind') or 'text') == m['kind'] \
             and (r['row'].get('media_path') or None) == m['path'] and r['row'].get('body', '') == m['body'] and 'reply_to' not in r['row'] and 'grp' not in r['row']
        print(mid, m['kind'], 'OK' if ok else 'BAD', r.get('title'), r.get('n'), json.dumps(r.get('row'), ensure_ascii=False)[:160])
    # 투표·다른 스페이스 방 보는 중에는 전달 버튼 없음
    pg.evaluate("() => { S.allMsgs.push({ id: 777, room: 'family', kind: 'poll', body: '', poll: { q: '점심?' }, created_by: S.me.user_id, created_at: new Date().toISOString(), msg_votes: [] }); }")
    print('poll btn', fwd(777)['btn'])
    pg.evaluate("() => { VFAM = 'other-fam'; }"); print('vfam btn', fwd(115)['btn']); pg.evaluate("() => { VFAM = null; }")
    print('errors', errs[:3])
    b.close()
