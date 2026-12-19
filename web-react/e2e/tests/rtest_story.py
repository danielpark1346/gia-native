from playwright.sync_api import sync_playwright
import json, itertools, re, hashlib
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
def norm(s):
    s = re.sub(r' class=(?=[ >])', '', s); s = re.sub(r'(<textarea[^>]*>)[^<]*</textarea>', r'\1</textarea>', s)
    s = re.sub(r'blob:http://localhost:8766/[0-9a-f-]+', 'BLOB', s)
    return re.sub(r'data:image/[a-z]+;base64,[A-Za-z0-9+/=]+', lambda m: 'DATA#' + hashlib.md5(m.group(0).encode()).hexdigest()[:8], s)
STUB = r"""() => {
  window._log = [];
  const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 600, 400); g.addColorStop(0, '#f39'); g.addColorStop(1, '#39f'); x.fillStyle = g; x.fillRect(0, 0, 600, 400);
  x.fillStyle = '#fff'; x.fillRect(250, 150, 100, 100);
  window._imgP = new Promise(ok => c.toBlob(b => ok(new File([b], 'a.png', { type: 'image/png' })), 'image/png'));
  window._vidP = fetch('t.webm').then(r => r.blob()).then(b => new File([b], 't.webm', { type: 'video/webm' }));
  const hash = async b => { const a = new Uint8Array(await b.arrayBuffer()); let h = 0; for (let i = 0; i < a.length; i++) h = (h * 31 + a[i]) | 0; return b.type + ':' + b.size + ':' + h; };
  window._hash = hash;
  uploadStory = async (f, vis, cap, ko) => window._log.push('uploadStory:' + f.type + ':' + (f.name.startsWith('edit_') ? 'edit' : f.name) + ':' + (f.name === 'text.jpg' ? '' : await hash(f)) + '|' + JSON.stringify([vis, cap, ko]));
  S.posts.forEach((p, i) => { p.tags = i % 2 ? ['산책', '외가'] : ['산책']; });
}"""
PEDID = "() => { const e = document.querySelector('.ped'); if (e) e.id = 'PED'; return !!e; }"
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 820}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB)
        out = {}
        def mark(t): pg.evaluate('t => window._log.push("== " + t)', t)
        def dom(i='sheet'): return norm(pg.evaluate(NS, i))
        def clk(sel): pg.evaluate(f"() => {{ const e = document.querySelector({json.dumps(sel)}); if (e) e.click(); else window._log.push('MISSING {sel}'); }}"); pg.wait_for_timeout(200)
        # ---- A: 글 스토리
        mark('text story'); pg.evaluate("() => storyCompose()"); pg.wait_for_timeout(300)
        out['A0'] = dom()
        clk('#txstBg'); clk('#txstBg'); out['Abg'] = pg.evaluate("() => document.getElementById('txstPrev').style.background")
        pg.fill('#txstTxt', '오늘 첫 산책\n날씨 좋음'); pg.select_option('#stVis', '1'); pg.select_option('#stSide', 'P')
        out['Awho'] = pg.evaluate("() => document.getElementById('stWho').textContent")
        pg.click('#stKeepPost'); pg.wait_for_timeout(100)
        pg.fill('#stTags .tin', '외가'); pg.press('#stTags .tin', 'Enter'); pg.fill('#stTags .tin', '공원,'); pg.wait_for_timeout(100)
        clk('#stTags-sug [data-s]'); clk('#stTags [data-baby]')
        out['A1'] = dom()
        clk('#stGo'); pg.wait_for_timeout(500)
        out['Aclosed'] = pg.evaluate("() => document.getElementById('modal').classList.contains('hidden')")
        # ---- B: 사진 스토리 + 편집기
        mark('photo story'); pg.evaluate("async () => storyCompose(await window._imgP)"); pg.wait_for_timeout(300)
        out['B0'] = dom()
        clk('#stEdit'); pg.wait_for_timeout(600); pg.evaluate(PEDID)
        out['E0'] = dom('PED')
        def box(sel): return pg.evaluate(f"() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }}")
        clk('.ped-tools [data-t="filter"]'); clk('#pedPal [data-f="grayscale(1) contrast(1.08)"]')
        clk('.ped-tools [data-t="emoji"]'); clk('#pedPal [data-e="🍼"]')
        x, y, w, h = box('.pe-ov.emoji'); pg.mouse.move(x + w/2, y + h/2); pg.mouse.down(); pg.mouse.move(x + w/2 + 40, y + h/2 + 30, steps=4); pg.mouse.up()
        clk('.ped-tools [data-t="shape"]'); clk('#pedSw [data-c="#4fc7be"]'); clk('#pedPal [data-sh="circle"]')
        x, y, w, h = box('.pe-ov.shape .rs'); pg.mouse.move(x + w/2, y + h/2); pg.mouse.down(); pg.mouse.move(x + w/2 + 30, y + h/2 + 10, steps=4); pg.mouse.up()
        clk('.ped-tools [data-t="shape"]'); clk('#pedPal [data-sh="draw"]')
        sx, sy, sw, sh = box('.pe-stage'); pg.mouse.move(sx + 20, sy + 20); pg.mouse.down(); pg.mouse.move(sx + 120, sy + 80, steps=5); pg.mouse.up()
        out['E1'] = dom('PED')
        clk('.ped-tools [data-t="pen"]'); clk('#pedSw [data-c="#ffd23f"]')
        pg.mouse.move(sx + 50, sy + sh - 30); pg.mouse.down(); pg.mouse.move(sx + sw - 50, sy + sh - 60, steps=6); pg.mouse.up(); clk('.ped-tools [data-t="pen"]')
        clk('.ped-tools [data-t="text"]'); pg.fill('.ped-ta', '지아 💕'); pg.press('.ped-ta', 'Enter'); pg.wait_for_timeout(150)
        out['E2'] = dom('PED')
        clk('.ped-tools [data-t="rotate"]'); pg.wait_for_timeout(200)
        out['E3'] = dom('PED')
        clk('.ped-top .undo'); pg.wait_for_timeout(200); out['E4'] = dom('PED')
        clk('.ped-tools [data-t="crop"]'); x, y, w, h = box('.pe-ch.tl'); pg.mouse.move(x + w/2, y + h/2); pg.mouse.down(); pg.mouse.move(x + w/2 + 30, y + h/2 + 20, steps=3); pg.mouse.up()
        out['E5'] = dom('PED'); clk('#pedCrop .ap'); pg.wait_for_timeout(200)
        out['E6'] = dom('PED')
        clk('.ped-top .save'); pg.wait_for_timeout(800)
        out['Egone'] = pg.evaluate("() => !document.querySelector('.ped')")
        out['B1'] = dom()
        pg.fill('#stCap', '목욕 후 #목욕'); pg.click('#stKeepPost'); clk('#stGo'); pg.wait_for_timeout(500)
        # ---- C: 영상 스토리 + 자르기
        mark('video story'); pg.evaluate("async () => storyCompose(await window._vidP)"); pg.wait_for_timeout(500)
        out['C0'] = dom()
        clk('#stTrim'); pg.wait_for_timeout(1500); pg.evaluate(PEDID)
        out['T0'] = dom('PED')
        x, y, w, h = box('.vt-hs'); pg.mouse.move(x + w/2, y + h/2); pg.mouse.down(); pg.mouse.move(x + w/2 + 90, y + h/2, steps=4); pg.mouse.up()
        x, y, w, h = box('.vt-he'); pg.mouse.move(x + w/2, y + h/2); pg.mouse.down(); pg.mouse.move(x + w/2 - 90, y + h/2, steps=4); pg.mouse.up()
        pg.wait_for_timeout(300)
        out['T1'] = re.sub(r'class=vt-play style=left:[0-9.]+%', 'class=vt-play', dom('PED'))
        clk('.vt-prev'); pg.wait_for_timeout(300); out['Tprev'] = pg.evaluate("() => document.querySelector('.vt-prev').textContent"); clk('.vt-prev'); pg.wait_for_timeout(200)
        out['Tprev2'] = pg.evaluate("() => document.querySelector('.vt-prev').textContent")
        clk('.ped-top .ap'); pg.wait_for_timeout(5000)
        out['Tgone'] = pg.evaluate("() => !document.querySelector('.ped')")
        out['C1'] = re.sub(r'<video [^>]*>', '<video>', dom())
        out['C1vid'] = pg.evaluate("() => { const v = document.querySelector('#sheet video'); return v ? 'video' : 'none'; }")
        clk('#stGo'); pg.wait_for_timeout(400)
        # ---- D: 영상 자르기 취소·불러오기 실패
        mark('trimmer cancel'); pg.evaluate("async () => openVideoTrimmer(await window._vidP, f => window._log.push('trimSave:' + f))"); pg.wait_for_timeout(1200)
        clk('.ped-top .x'); out['Dgone'] = pg.evaluate("() => !document.querySelector('.ped')")
        pg.evaluate("() => openVideoTrimmer(async () => null, f => window._log.push('trimSave:' + f))"); pg.wait_for_timeout(400); pg.evaluate(PEDID)
        out['Derr'] = dom('PED'); clk('.vt-fallback'); pg.wait_for_timeout(200)
        pg.evaluate("async () => openVideoTrimmer(await window._vidP, f => window._log.push('trimSave:' + f))"); pg.wait_for_timeout(1200); clk('.ped-top .ap'); pg.wait_for_timeout(300)
        # ---- F: 스토리를 게시물로
        mark('story to post'); pg.evaluate("() => openStoryToPost({ id: 's1', kind: 'image', media_path: 'u/story/s1.jpg', caption: '첫 걸음 #걸음마', max_chon: 2, vis_side: 'M', created_at: '2026-12-17T05:00:00Z', width: 1080, height: 1920 })"); pg.wait_for_timeout(300)
        out['F0'] = dom()
        pg.evaluate("() => { loadPosts = async () => window._log.push('loadPosts'); svClose = () => window._log.push('svClose'); }")
        pg.fill('#spTags .tin', '외할머니'); pg.select_option('#spVis', '99'); out['Fwho'] = pg.evaluate("() => document.getElementById('spWho').textContent")
        clk('#spGo'); pg.wait_for_timeout(500)
        out['log'] = [re.sub(r'"(edited_at|created_at)":"[^"]*"', '', x) for x in pg.evaluate("() => window._log")]; out['errors'] = errs[:4]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o:
    if k == 'log': continue
    same = o[k] == r[k]
    if isinstance(o[k], str) and len(o[k]) > 120:
        print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r[k]))
        if not same:
            a, c = o[k], r[k]; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
            print('  orig :', a[max(0, i-140):i+160]); print('  react:', c[max(0, i-140):i+160])
    else: print(k, 'SAME' if same else 'DIFF', '|', o[k], '|', '' if same else r[k])
print('log same:', o['log'] == r['log'])
for a, c in itertools.zip_longest(o['log'], r['log'], fillvalue='∅'):
    if a != c: print(' ≠ ' + a[:200] + '\n     ' + c[:200])
