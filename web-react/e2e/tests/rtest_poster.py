# v385: 썸네일 없는 영상 → 폰이 첫 장면을 뜨면 내 폴더에 올리고 서버에 썸네일로 저장(한 번만)
import re
from playwright.sync_api import sync_playwright
src = open('/tmp/rtest_set.py').read(); exec(src.split('\nres = {}\n')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 400, 'height': 1200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500); pg.evaluate(SETUP); pg.evaluate(CHAT); pg.evaluate(PREP)
    out = pg.evaluate("""async () => {
      const log = []; DB.storage.upload = async (path, blob) => { log.push('upload ' + path + ' ' + blob.type + ' ' + blob.size + 'B'); return { error: null }; };
      DB.rpc.setVideoPoster = async a => { log.push('rpc ' + a.p_path + ' -> ' + a.p_poster); return { data: 1, error: null }; };
      signUrls = async () => {};
      const p = S.posts.find(x => (x.post_photos || []).some(ph => ph.kind === 'video'));
      const ph = p.post_photos.find(x => x.kind === 'video'); ph.poster = null;
      const src = 'https://gia-media.example/o/' + ph.path.split('/').map(encodeURIComponent).join('/') + '?e=1&s=x';
      const d = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
      fixMissingPoster(src, d); fixMissingPoster(src, d);   // 두 번 불러도 한 번만
      await _posterQ; await new Promise(r => setTimeout(r, 100));
      const before = log.length; fixMissingPoster(src, d); await _posterQ;   // 이미 썸네일이 생김 → 다시 안 함
      return { log, poster: ph.poster, again: log.length - before, me: S.me.user_id };
    }""")
    for l in out['log']: print(' ', re.sub(r'-poster-[0-9a-z]+\.jpg', '-poster-<시각>.jpg', l.replace(out['me'], '<나>')))
    print('썸네일 저장됨:', re.sub(r'-poster-[0-9a-z]+\.jpg', '-poster-<시각>.jpg', (out['poster'] or '').replace(out['me'], '<나>')), '| 세 번째 호출 추가 작업:', out['again'])
    print('훅 연결:', pg.evaluate("() => typeof GiaReact.setFrameHook"))
    print('errors', errs[:3]); b.close()
