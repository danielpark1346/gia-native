from playwright.sync_api import sync_playwright
import json, re
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
STUB = r"""() => {
  window._calls = [];
  const o2 = Object.create(sb); sb = o2; Object.defineProperty(o2, 'functions', { value: { invoke: async (n, o) => { window._calls.push(o.body.url); await new Promise(r => setTimeout(r, 150));
    const D = { 'https://ok.com/a': { title: '좋은 글 <b>', description: '설명입니다', image: 'https://ok.com/i.jpg', site: '' }, 'https://noimg.kr/x': { title: '사진 없는 링크', site: '노이미지' } };
    return { data: D[o.body.url] ?? null, error: null }; } } });
  S.posts[0].caption = '여기 보세요 https://ok.com/a'; S.posts[1].caption = '없는 링크 https://dead.com/z'; S.posts[2].caption = 'https://noimg.kr/x 이거';
  S.albumView = 'feed'; S.albumFilter = 'all'; setTab('album'); renderAlbum();
}"""
CARDS = "() => [...document.querySelectorAll(SEL)].map(c => c.outerHTML.replace(/ data-(done|r)=\"[^\"]*\"/g, '').replace(/ onclick=\"[^\"]*\"/g, '').replace(/ onerror=\"[^\"]*\"/g, ''))"
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1600}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(STUB); pg.wait_for_timeout(1200)
        out = {'feed': pg.evaluate(CARDS.replace('SEL', "'#feed .lp-card'"))}
        # 다시 그리기: 좋아요 눌러 카드 갱신 + 전체 다시 그리기
        pg.evaluate("() => { renderAlbum(); }"); pg.wait_for_timeout(400)
        out['feed-rerender'] = pg.evaluate(CARDS.replace('SEL', "'#feed .lp-card'"))
        # 채팅
        pg.evaluate("""() => { const room = S.room || 'family'; const base = S.allMsgs[S.allMsgs.length - 1];
          [['https://ok.com/a 봐봐', 9001], ['https://dead.com/z', 9002], ['링크 https://noimg.kr/x', 9003]].forEach(([body, id], i) => S.allMsgs.push({ ...base, id, body, kind: null, room, media_path: null, created_at: new Date(Date.now() - (3 - i) * 1000).toISOString(), edited_at: null, reply_to: null }));
          setTab('chat'); openRoom(room); pickRoomMsgs(); renderChat(true); }""")
        pg.wait_for_timeout(1200)
        out['chat'] = pg.evaluate(CARDS.replace('SEL', "'#chat .lp-card'"))
        pg.evaluate("() => renderChat(true)"); pg.wait_for_timeout(400)
        out['chat-rerender'] = pg.evaluate(CARDS.replace('SEL', "'#chat .lp-card'"))
        out['calls'] = sorted(set(pg.evaluate("() => window._calls"))); out['errors'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o:
    print(k, 'SAME' if o[k] == r[k] else 'DIFF')
    if o[k] != r[k]:
        print('  orig :', json.dumps(o[k], ensure_ascii=False)[:900]); print('  react:', json.dumps(r[k], ensure_ascii=False)[:900])
print('counts', {k: len(v) for k, v in r.items() if isinstance(v, list)})
