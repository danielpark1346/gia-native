from playwright.sync_api import sync_playwright
import json
MOCK = r"""() => {
  window._q = [];
  const rows = (n0, n1, room) => { const a = []; for (let i = n1; i >= n0; i--) a.push({ id: i, room, body: 'm' + i, created_by: 'u-mom', created_at: new Date(1.7e12 + i * 6e4).toISOString(), kind: 'text' }); return a; };
  window._srv = { family: rows(1, 130, 'family'), 'dm:a': rows(200, 210, 'dm:a') };
  const B = (tbl) => { const st = { tbl, f: [] }; const o = {
    select() { return o; }, eq(k, v) { st.f.push(['eq', k, v]); return o; }, lt(k, v) { st.f.push(['lt', k, v]); return o; }, gte(k, v) { st.f.push(['gte', k, v]); return o; },
    in(k, v) { st.f.push(['in', k, v]); return o; }, order(k, x) { st.order = x; return o; }, limit(n) { st.limit = n; return o; },
    then(res, rej) { _q.push(tbl + ':' + JSON.stringify(st.f) + ':' + st.limit);
      let d = [];
      if (tbl === 'messages') { const room = (st.f.find(f => f[0] === 'eq' && f[1] === 'room') || [])[2];
        d = room ? (_srv[room] || []) : [].concat(_srv.family, _srv['dm:a']).sort((a, b) => b.id - a.id);
        st.f.forEach(([op, k, v]) => { if (op === 'lt') d = d.filter(r => r[k] < v); if (op === 'gte') d = d.filter(r => r[k] >= v); if (op === 'in') d = d.filter(r => v.includes(r[k])); });
        if (st.limit) d = d.slice(0, st.limit); }
      return Promise.resolve({ data: d, error: null }).then(res, rej); } }; return o; };
  sb = { from: B, rpc: (fn, args) => { _q.push('rpc:' + fn + ':' + JSON.stringify(args));
    if (fn === 'msgs_bootstrap') return Promise.resolve({ data: { now: '2026-12-19T00:00:00Z', n: 50, msgs: [..._srv.family.slice(0, 50), ..._srv['dm:a']].sort((a, b) => a.id - b.id) }, error: null });
    if (fn === 'msgs_sync') return Promise.resolve({ data: window._syncResp, error: null });
    return Promise.resolve({ data: null, error: null }); },
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [] }) }) } };
  S.me = { user_id: 'u-me', phone: '01011112222', role: 'parent', chon: 0, family_id: 'f1' };
  S.members = { 'u-me': { user_id: 'u-me', nickname: '아빠', phone: '01011112222', chon: 0 }, 'u-mom': { user_id: 'u-mom', nickname: '엄마', phone: '01033334444', chon: 0 } };
}"""
out = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500)
    pg.evaluate(MOCK)
    # 1) 처음 (폰에 저장된 것 없음) → bootstrap
    r = pg.evaluate("""async () => { S.allMsgs = []; S.msgCursor = null; S.roomMore = {}; _q = []; await syncMsgs();
      return { n: S.allMsgs.length, cur: S.msgCursor, more: S.roomMore, q: _q }; }""")
    out.append(('1 bootstrap', r['n'] == 61 and r['cur'] == '2026-12-19T00:00:00Z' and r['more'] == {'family': True, 'dm:a': False} and r['q'] == ['rpc:msgs_bootstrap:{"p_n":50}'], r))
    # 2) 다시 열기: 수정 1 + 새 글 1 + 삭제 1
    r = pg.evaluate("""async () => { window._syncResp = { now: '2026-12-19T01:00:00Z', truncated: false, msgs: [{ id: 130, room: 'family', body: '수정됨', created_by: 'u-mom', created_at: new Date().toISOString(), kind: 'text', edited_at: new Date().toISOString() }, { id: 131, room: 'family', body: '새 글', created_by: 'u-mom', created_at: new Date().toISOString(), kind: 'text' }], deleted: [129] };
      _q = []; await syncMsgs(); const f = S.allMsgs.filter(m => m.room === 'family');
      return { n: S.allMsgs.length, last2: f.slice(-2).map(m => m.id + m.body), has129: S.allMsgs.some(m => m.id === 129), cur: S.msgCursor, q: _q }; }""")
    out.append(('2 delta sync', r['n'] == 61 and r['last2'] == ['130수정됨', '131새 글'] and not r['has129'] and r['cur'] == '2026-12-19T01:00:00Z' and r['q'] == ['rpc:msgs_sync:{"p_since":"2026-12-19T00:00:00Z"}'], r))
    # 3) 바뀐 게 너무 많음 → 처음처럼
    r = pg.evaluate("""async () => { window._syncResp = { now: 'x', truncated: true, msgs: [], deleted: [] }; _q = []; await syncMsgs(); return { n: S.allMsgs.length, q: _q }; }""")
    out.append(('3 truncated->bootstrap', r['n'] == 61 and r['q'] == ['rpc:msgs_sync:{"p_since":"2026-12-19T01:00:00Z"}', 'rpc:msgs_bootstrap:{"p_n":50}'], r))
    # 4) 옛 버전 저장분(커서 없음) → 한 번 옛 방식 + 커서 받기
    r = pg.evaluate("""async () => { S.allMsgs = _srv.family.slice(0, 20).reverse(); S.msgCursor = null; S.roomMore = {}; window._syncResp = { now: '2026-12-19T02:00:00Z', truncated: false, msgs: [], deleted: [] };
      _q = []; await syncMsgs(); return { n: S.allMsgs.length, cur: S.msgCursor, more: S.roomMore, q: _q.map(x => x.slice(0, 60)) }; }""")
    out.append(('4 legacy once', r['n'] == 141 and r['cur'] == '2026-12-19T02:00:00Z' and r['more'].get('family') is False, r))
    # 5) 방 위로: 서버에서 이전 메시지 (키셋)
    r = pg.evaluate("""async () => { const b = await msgsBootstrap(); S.allMsgs = b.msgs; S.roomMore = b.more; S.room = 'family'; S.chatView = 'room'; S.chatLimit = 60; pickRoomMsgs();
      const before = S.msgs.length; _q = []; await loadOlderChat(); const after1 = S.msgs.length; await loadOlderChat(); const after2 = S.msgs.length; const m1 = S.roomMore.family;
      return { before, after1, after2, more: m1, q: _q, model: chatRoomModel().hasOlder }; }""")
    out.append(('5 older keyset', r['before'] == 50 and r['after1'] == 110 and r['after2'] == 130 and r['more'] is False and r['model'] is False and 'lt' in r['q'][0], r))
    # 6) 답장 원본이 아직 없음 → 그 구간 받아서 보이게
    r = pg.evaluate("""async () => { const b = await msgsBootstrap(); S.allMsgs = b.msgs; S.roomMore = b.more; S.room = 'family'; S.chatLimit = 60; pickRoomMsgs(); _q = [];
      const ok = await jumpLoadMsg(5); const lim = S.chatLimit, has = S.msgs.some(m => m.id === 5);
      const ok2 = await jumpLoadMsg(99999); return { ok, has, lim, n: S.msgs.length, ok2, q: _q }; }""")
    out.append(('6 reply jump load', r['ok'] and r['has'] and r['lim'] >= 126 and r['n'] == 126 and r['ok2'] is False and 'gte' in r['q'][0], r))
    # 7) 안 읽은 수: 폰엔 50개뿐인데 서버 요약은 80 → 80
    r = pg.evaluate("""() => { const b = { msgs: _srv.family.slice(0, 50).reverse() }; S.allMsgs = b.msgs; S.roomMore = { family: true }; S.readsReady = true; S.reads = {}; ACTIVE_FAM = 'f1';
      S.overview = [{ family_id: 'f1', room: 'family', unread: 80 }]; const a = unreadIn('family'); S.roomMore = { family: false }; const c = unreadIn('family'); return { a, c }; }""")
    out.append(('7 unread uses server count', r['a'] == 80 and r['c'] == 50, r))
    # 8) 옛 저장분 방(모름) → 한 번만 물어보고 버튼 정리
    r = pg.evaluate("""async () => { S.allMsgs = _srv['dm:a'].slice().reverse(); S.roomMore = {}; S.room = 'dm:a'; S.chatLimit = 60; pickRoomMsgs(); _q = [];
      const h1 = chatRoomModel().hasOlder; await new Promise(r => setTimeout(r, 50)); const h2 = chatRoomModel().hasOlder; chatRoomModel(); return { h1, h2, more: S.roomMore['dm:a'], q: _q }; }""")
    out.append(('8 probe unknown room once', r['h1'] is True and r['h2'] is False and r['more'] is False and len(r['q']) == 1, r))
    print('pageerrors', errs[:3])
    b.close()
for name, ok, r in out: print('OK ' if ok else 'FAIL', name, '' if ok else json.dumps(r, ensure_ascii=False)[:600])
