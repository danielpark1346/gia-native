from playwright.sync_api import sync_playwright
import json, sys
SETUP = r"""() => {
  const me = 'u-me', mom = 'u-mom', gm = 'u-gm';
  S.me = { user_id: me, phone: '01011112222', role: 'parent', chon: 0, family_id: 'f1' };
  S.members = { [me]: { user_id: me, nickname: '아빠', phone: '01011112222', role: 'parent', chon: 0 },
                [mom]: { user_id: mom, nickname: '엄마', phone: '01033334444', role: 'parent', chon: 0 },
                [gm]: { user_id: gm, nickname: '외할머니', phone: '01055556666', role: 'family', chon: 2, side: 'M' } };
  S.fam = { ...S.fam, baby_birth: '2026-12-08' };
  const ph = (i, w, h, kind) => ({ path: 'u/p' + i + '.jpg', sort: i, width: w, height: h, kind: kind || 'image', poster: kind === 'video' ? 'u/p' + i + '-p.jpg' : null, duration: kind === 'video' ? 8 : null });
  S.urls = {}; for (let i = 0; i < 40; i++) { S.urls['u/p' + i + '.jpg'] = { url: 'https://x/p' + i + '.jpg', exp: 9e15 }; S.urls['t800:u/p' + i + '.jpg'] = { url: 'https://x/t' + i + '.jpg', exp: 9e15 }; S.urls['u/p' + i + '-p.jpg'] = { url: 'https://x/v' + i + '.jpg', exp: 9e15 }; }
  const posts = [];
  for (let k = 0; k < 14; k++) {
    const day = String(17 - Math.floor(k / 3)).padStart(2, '0');
    posts.push({ id: 'p' + k, created_by: [me, mom, gm][k % 3], created_at: `2026-12-${day}T0${k % 9}:1${k % 6}:00+00:00`, taken_on: `2026-12-${day}`,
      caption: k % 4 === 0 ? '' : (k === 5 ? '링크 https://example.com 확인 #목욕 #지아' : '오늘 지아 ' + k + ' #일상'), category: k % 5 === 0 ? 'daily' : 'baby',
      tags: k % 3 === 0 ? ['목욕', '첫날'] : [], max_chon: k === 2 ? 1 : 99, vis_side: k === 4 ? 'M' : null,
      post_photos: k === 7 ? [] : (k % 3 === 1 ? [ph(k, 1080, 1350), ph(k + 20, 1080, 1080, 'video')] : [ph(k, 1440, 1080)]),
      post_likes: k % 2 ? [{ user_id: mom }, { user_id: gm }] : [], post_comments: [], _cmtN: k % 3 });
  }
  posts[2].poll = { q: '이름 뭐로?', multi: false, options: [{ id: 'a', text: '지아' }, { id: 'b', text: '하윤' }] }; posts[2].post_votes = [{ user_id: mom, option_id: 'a' }, { user_id: me, option_id: 'b' }];
  S.posts = posts; S.postsRaw = posts; S.postsHasMore = true; S.gg = []; S.cp = [];
}"""
NORM = r"""() => {
  const box = document.getElementById('feed'); const c = box.cloneNode(true);
  c.querySelectorAll('span.rx-raw, div.rx-feed').forEach(sp => sp.replaceWith(...sp.childNodes)); c.querySelectorAll('span.rx-raw').forEach(sp => sp.replaceWith(...sp.childNodes));
  const walk = el => { if (el.nodeType === 3) { return el.textContent.replace(/\s+/g, ' '); } if (el.nodeType !== 1) return '';
    const attrs = [...el.attributes].filter(a => !['onload', 'onerror', 'data-fallback', 'onclick', 'muted'].includes(a.name)).map(a => a.name + '=' + (a.name === 'style' ? (()=>{const d=document.createElement('div');d.setAttribute('style',a.value);const ar=(parseFloat(d.style.aspectRatio)||0).toFixed(4);d.style.removeProperty('aspect-ratio');return 'ar='+ar+';'+d.style.cssText.replace(/\s/g,'')})() : a.value)).sort().join(' ');
    return '<' + el.tagName.toLowerCase() + (attrs ? ' ' + attrs : '') + '>' + [...el.childNodes].map(walk).join('') + '</' + el.tagName.toLowerCase() + '>'; };
  return [...c.childNodes].map(walk).join('').replace(/> </g, '><').replace(/\s+</g, '<').replace(/>\s+/g, '>');
}"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP)
        out = {}
        for view in ['feed', 'grid']:
            for filt in ['all', 'baby']:
                pg.evaluate(f"() => {{ S.albumView = '{view}'; S.albumFilter = '{filt}'; renderAlbum(); }}")
                out[view + '/' + filt] = pg.evaluate(NORM)
        pg.evaluate("() => { S.albumView = 'feed'; S.albumFilter = 'all'; renderAlbum(); }")
        # 좋아요 하나 바뀌었을 때 몇 개 카드 DOM이 교체되는지
        pg.evaluate("() => { window._cards = [...document.querySelectorAll('#feed .card')]; S.posts[3].post_likes.push({ user_id: 'u-me' }); rerenderCard('p3'); }")
        out['replaced'] = pg.evaluate("() => [...document.querySelectorAll('#feed .card')].filter((c, i) => c !== window._cards[i]).map(c => c.dataset.id)")
        out['likeOn'] = pg.evaluate("() => document.querySelector('.card[data-id=p3] .like').className")
        # 빈 상태 → 다시 목록
        pg.evaluate("() => { const sv = S.posts; S.posts = []; S.postsHasMore = false; renderAlbum(); window._empty = document.getElementById('feed').textContent.trim().slice(0, 12); S.posts = sv; S.postsHasMore = true; renderAlbum(); }")
        out['empty'] = pg.evaluate("() => window._empty"); out['afterEmptyCards'] = pg.evaluate("() => document.querySelectorAll('#feed .card').length")
        pg.evaluate('''() => { window._calls = []; const spy = n => (...a) => { window._calls.push(n + ':' + a.filter(x => typeof x !== 'object').join(',')); };
          toggleLike = spy('like'); openPostComments = spy('cmt'); openPostMenu = spy('menu'); openPostShare = spy('share'); sharePostLink = spy('xshare');
          openLikers = spy('likers'); toggleVote = spy('vote'); openPollVoters = spy('voters'); openViewer = (g, o) => window._calls.push('viewer:' + (o && o.idx)); openDateGallery = spy('grid');
          S.albumView = 'feed'; S.albumFilter = 'all'; renderAlbum(); }''')
        def clk(sel):
            pg.evaluate(f"() => document.querySelector({json.dumps(sel)}).dispatchEvent(new MouseEvent('click', {{bubbles: true}}))")
        for sel in ['.card[data-id=p1] [data-act=like]', '.card[data-id=p1] [data-act=cmt]', '.card[data-id=p1] [data-act=menu]', '.card[data-id=p1] [data-act=share]',
                    '.card[data-id=p1] [data-act=xshare]', '.card[data-id=p1] [data-act=likers]', '.card[data-id=p1] [data-act=opencmt]',
                    '.card[data-id=p2] [data-opt=a]', '.card[data-id=p2] [data-act=pollvoters]', '.card[data-id=p1] .vx']:
            clk(sel)
        clk('.card[data-id=p0] .car img'); pg.wait_for_timeout(450)
        clk('.card[data-id=p0] .car img'); clk('.card[data-id=p0] .car img'); pg.wait_for_timeout(450)
        out['calls'] = pg.evaluate("() => window._calls")
        clk('.card[data-id=p5] .cap .hl'); out['filterAfterCapTag'] = pg.evaluate("() => S.albumFilter")
        pg.evaluate("() => { S.albumFilter = 'all'; renderAlbum(); }")
        clk('.card[data-id=p0] .htag'); out['filterAfterHtag'] = pg.evaluate("() => S.albumFilter")
        pg.evaluate("() => { S.albumFilter = 'all'; S.albumView = 'grid'; renderAlbum(); }")
        clk('.acell.shim'); out['gridCall'] = pg.evaluate("() => window._calls.slice(-1)")
        out['errors'] = errs[:3]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in ['feed/all', 'feed/baby', 'grid/all', 'grid/baby']:
    same = o[k] == r[k]
    print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r[k]))
    if not same:
        a, c = o[k], r[k]; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
        print('  orig :', a[max(0, i-150):i+200]); print('  react:', c[max(0, i-150):i+200])
print('replaced cards on 1 like -> orig', len(o['replaced']), 'react', r['replaced'])
print('like class', o['likeOn'], '|', r['likeOn'])
print('empty', o['empty'], '|', r['empty'], ' cards after', o['afterEmptyCards'], r['afterEmptyCards'])
print('errors', o['errors'], r['errors'])
print('calls same:', o['calls'] == r['calls']); print('  orig ', o['calls']); print('  react', r['calls'])
print('cap tag', o['filterAfterCapTag'], r['filterAfterCapTag'], '| htag', o['filterAfterHtag'], r['filterAfterHtag'], '| grid', o['gridCall'], r['gridCall'])
