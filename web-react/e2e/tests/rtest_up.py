from playwright.sync_api import sync_playwright
import json, itertools, re
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
def norm(s):
    s = s.replace('class=babytog  ', 'class=babytog ').replace('<input checked= ', '<input '); s = re.sub(r' class=(?=[ >])', '', s); s = re.sub(r'(<textarea[^>]*>)[^<]*</textarea>', r'\1</textarea>', s)
    return re.sub(r'blob:http://localhost:8766/[0-9a-f-]+', 'BLOB', s)
STUB = r"""() => {
  let n = 0; crypto.randomUUID = () => 'uuid' + (++n);
  const L = x => window._log.push(x);
  compress = async f => ({ blob: new Blob(['x']), w: 10, h: 10 }); videoPoster = async () => ({ blob: new Blob(['p']), w: 320, h: 240, duration: 4 });
  uploadResumable = async (path, f, t, prog) => { prog && prog(5, 10); L('tus:' + path + ':' + t); };
  Object.defineProperty(sb, 'functions', { configurable: true, value: { invoke: async (_n, o) => ({ data: o && o.body && o.body.op === 'put' ? { mode: 'supabase' } : null, error: null }) } });
  sb.storage = { from: () => ({ upload: async (p, b, o) => { L('up:' + p); return { error: null }; }, remove: async a => L('rm:' + a.join(',')), download: async p => ({ data: await (await fetch('a.png')).blob(), error: null }) }) };
  sb.from = t => { const ops = []; const q = new Proxy({}, { get: (o, k) => {
      if (k === 'then') return res => res({ data: ops.some(x => x[0] === 'insert') ? { id: 'NEWPOST' } : null, error: null });
      return (...a) => { ops.push([k, a]); L(t + '.' + k + '(' + JSON.stringify(a).replace(/"(created_at|edited_at)":"[^"]*",?/g, '').slice(0, 260) + ')'); return q; }; } }); return q; };
  loadPosts = async () => L('loadPosts'); renderAlbum = () => {}; openViewer = (g, o) => L('viewer:' + g.length + ':' + o.idx); saveMedia = () => L('save:' + S.viewed.name); shareMedia = () => L('share');
  setAvatarFromUrl = s => L('setAv'); renderObBabyList = () => L('obList:' + JSON.stringify(CF.babies.map(b => [b.first, b.sur, b.gender, b.birth, !!b.photo, b.feed]))); cUpdateBtn = () => {};
  openChatPollCompose = () => L('pollCompose'); updateSend = () => {};
  const p = S.posts.find(x => (x.post_photos || []).length >= 2) || S.posts[0];
  S.posts.forEach(x => (x.post_photos || []).forEach((ph, i) => { if (!ph.id) ph.id = x.id + '-ph' + i; })); window._pid = p.id; p.poll = { q: '이름?', multi: true, options: [{ id: 'o0', text: '지아' }, { id: 'o1', text: '하윤' }, { id: 'o2', text: '서아' }] }; p.post_votes = [{ option_id: 'o0', user_id: S.me.user_id }];
  p.tags = ['산책']; p.category = 'daily'; p.max_chon = 2; p.vis_side = 'M'; p.caption = '수정 전 #외가';
  localStorage.setItem('jia_vis', '1'); localStorage.setItem('jia_vis_side', '"P"');
  window.CF = window.CF || {}; try { CF.babies = []; } catch (_) {}
}"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name in ['orig', 'react']:
        pg = b.new_page(viewport={'width': 400, 'height': 1600}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://localhost:8766/{name}.html'); pg.wait_for_timeout(1500)
        pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP); pg.evaluate(STUB)
        out = {}
        def mark(t): pg.evaluate('t => window._log.push("== " + t)', t)
        def dom(i='sheet'): return norm(pg.evaluate(NS, i))
        def clk(sel): pg.evaluate(f"() => {{ const e = document.querySelector({json.dumps(sel)}); if (e) e.click(); else window._log.push('MISSING {sel}'); }}"); pg.wait_for_timeout(250)
        # A 새 게시물
        mark('new post'); pg.evaluate("() => document.getElementById('fab').click()"); pg.wait_for_timeout(300); out['A0'] = dom()
        pg.set_input_files('#upFiles', ['/tmp/rtest/a.png', '/tmp/rtest/t.webm']); pg.wait_for_timeout(400); out['A1'] = dom()
        out['Adate'] = pg.evaluate("() => document.getElementById('upDate').value")
        clk('#upPrev .pv[data-ei="0"]'); pg.wait_for_timeout(700); clk('.ped .ped-tools [data-t="rotate"]'); clk('.ped .ped-top .save'); pg.wait_for_timeout(700)
        out['A2'] = dom()
        pg.fill('#upCap', '첫 나들이 #공원'); pg.fill('#upTags .tin', '외가'); pg.press('#upTags .tin', 'Enter')
        pg.select_option('#upVis', '2'); pg.select_option('#upSide', 'M'); out['Awho1'] = pg.evaluate("() => document.getElementById('upWho').innerHTML")
        pg.select_option('#upVis', 'people'); clk('#upPeople input'); out['Awho2'] = pg.evaluate("() => document.getElementById('upWho').innerHTML")
        pg.click('#upPollOn'); pg.fill('#upPollQ', '어디 갈까?'); ins = pg.query_selector_all('#upPollOpts input'); ins[0].fill('공원'); ins[1].fill('카페')
        out['A3'] = dom()
        clk('#upGo'); pg.wait_for_timeout(800); out['Aclosed'] = pg.evaluate("() => document.getElementById('modal').classList.contains('hidden')")
        # A' 실패: 특정 사람 미선택 (글만)
        mark('new post err'); pg.evaluate("() => document.getElementById('fab').click()"); pg.wait_for_timeout(300)
        pg.fill('#upCap', '글만'); pg.select_option('#upVis', 'people'); clk('#upGo'); pg.wait_for_timeout(400)
        out['Aerr'] = pg.evaluate("() => [document.getElementById('upErr').textContent, document.getElementById('upGo').textContent]")
        # C 게시물 수정
        mark('edit'); pg.evaluate("() => openPostEdit(window._pid)"); pg.wait_for_timeout(300); out['C0'] = dom()
        clk('#sheet .pe-th .pe-x'); out['C1'] = dom()
        pg.set_input_files('#peAdd', ['/tmp/rtest/a.png']); pg.wait_for_timeout(300)
        clk('#peAddPrev .pv-x'); pg.set_input_files('#peAdd', ['/tmp/rtest/a.png', '/tmp/rtest/a.png']); pg.wait_for_timeout(300)
        pg.evaluate("() => { const t = [...document.querySelectorAll('#sheet .pe-th:not(.off)')].find(e => !e.querySelector('i')); t ? t.click() : window._log.push('NO IMG THUMB'); }"); pg.wait_for_timeout(900); clk('.ped .ped-top .save'); pg.wait_for_timeout(700)
        out['C2'] = dom()
        pg.fill('#peCap', '수정 후'); ins = pg.query_selector_all('#pePollOpts .poll-x'); ins[2].click(); pg.wait_for_timeout(100)
        out['C3'] = dom()
        clk('#peSave'); pg.wait_for_timeout(900)
        # D 사진 메뉴
        mark('media'); pg.evaluate("() => { const p = S.posts.find(x => x.id !== window._pid && x.post_photos.length); window._mp = p; const ph = [...p.post_photos].sort((a,b)=>a.sort-b.sort); openMediaSheet(p, ph[ph.length-1] || ph[0]); }"); pg.wait_for_timeout(200)
        out['D0'] = dom(); clk('#msSave'); pg.evaluate("() => { const p = window._mp; openMediaSheet(p, p.post_photos[0]); }"); pg.wait_for_timeout(200); clk('#msView')
        # E 채팅 첨부
        mark('attach'); pg.evaluate("() => document.getElementById('chatPlus').click()"); pg.wait_for_timeout(200); out['E0'] = dom(); clk('#sheet [data-a="poll"]')
        # F 보낼 사진 줄
        mark('pend'); pg.evaluate("async () => { const b = await (await fetch('a.png')).blob(); pendImgs.push(new File([b], 'a.png', { type: 'image/png' }), new File(['x'], '서류.pdf', { type: 'application/pdf' })); pendStk.push('03'); renderPendBar(); }"); pg.wait_for_timeout(200)
        out['F0'] = dom('pendBar'); clk('#pendBar button[data-i="1"]'); out['F1'] = dom('pendBar'); clk('#pendBar button[data-s="0"]'); clk('#pendBar button[data-i="0"]')
        out['F2'] = dom('pendBar') + pg.evaluate("() => document.getElementById('pendBar').className")
        # G 온보딩 아기
        mark('onb'); pg.evaluate("() => openOnbBabyModal(b => window._log.push('obList:' + JSON.stringify([[b.first, b.sur, b.gender, b.birth, !!b.photo, b.feed]])))"); pg.wait_for_timeout(200); out['G0'] = dom()
        if name == 'react': clk('#fBorn [data-b="1"]')
        clk('#fGender [data-g="M"]'); out['Gboy'] = pg.evaluate("() => document.body.classList.contains('boy')"); out['G1'] = dom()
        clk('#obbSave'); pg.fill('#fFirst', '도윤'); pg.fill('#fSur', '김'); pg.fill('#fBirth', '2026-11-30'); pg.select_option('#fInt', '240'); clk('#obbSave')
        out['Gboy2'] = pg.evaluate("() => document.body.classList.contains('boy')")
        out['log'] = pg.evaluate("() => window._log"); out['errors'] = errs[:4]; res[name] = out; pg.close()
    b.close()
o, r = res['orig'], res['react']
for k in o:
    if k == 'log': continue
    same = o[k] == r.get(k)
    if isinstance(o[k], str) and len(o[k]) > 150:
        print(k, 'SAME' if same else 'DIFF', len(o[k]), len(r.get(k) or ''))
        if not same:
            a, c = o[k], r.get(k) or ''; i = next((i for i in range(min(len(a), len(c))) if a[i] != c[i]), min(len(a), len(c)))
            print('  orig :', a[max(0, i-130):i+170]); print('  react:', c[max(0, i-130):i+170])
    else: print(k, 'SAME' if same else 'DIFF', '|', o[k], '|', '' if same else r.get(k))
print('log same:', o['log'] == r['log'])
for a, c in itertools.zip_longest(o['log'], r['log'], fillvalue='∅'):
    print((' = ' if a == c else ' ≠ ') + a[:150] + ('' if a == c else '\n     ' + c[:150]))
