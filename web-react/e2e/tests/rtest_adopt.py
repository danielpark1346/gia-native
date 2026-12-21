# v401 서버 이전: 예전 서버 로그인을 새 서버 로그인으로 넘겨받기
from playwright.sync_api import sync_playwright
import json
exec(open('/tmp/rtest_14.py').read().split('\nres = {}\n')[0])
OLDK = 'sb-nisdhfbrswznycpozprl-auth-token'
RUN = """async (c) => {
  const log = []; const oldSess = c.sess; if (oldSess) localStorage.setItem('%s', JSON.stringify(oldSess)); else localStorage.removeItem('%s');
  const realFetch = window.fetch;
  window.fetch = async (u, o = {}) => { u = String(u);
    if (u.includes('nisdhfbrswznycpozprl') && u.includes('grant_type=refresh_token')) { log.push('옛서버 갱신'); if (c.oldRefresh === 'dead') return new Response('{}', { status: 400 }); if (c.oldRefresh === 'down') return new Response('', { status: 503 }); return new Response(JSON.stringify({ access_token: 'AT2', refresh_token: 'RT2', expires_in: 3600 }), { status: 200 }); }
    if (u.includes('/functions/v1/adopt-session')) { log.push('넘겨받기 요청 ' + JSON.parse(o.body).access_token + (u.includes('xrnlmqfcojiupshfuhdc') ? ' (서울)' : ' (?)')); if (c.adopt === 'nouser') return new Response('{}', { status: 404 }); if (c.adopt === 'down') return new Response('', { status: 500 }); return new Response(JSON.stringify({ refresh_token: 'NEWRT' }), { status: 200 }); }
    return realFetch(u, o); };
  DB.auth.getSession = async () => ({ data: { session: c.hasNew ? { user: { id: 'u' } } : null } });
  sb = { auth: { refreshSession: async a => { log.push('새 로그인 받음 ' + a.refresh_token); return { error: null }; } } };
  await adoptOldSession(); window.fetch = realFetch;
  return log.join(' → ') + ' | 옛 로그인 기록 ' + (localStorage.getItem('%s') ? '남음' : '지움');
}""" % (OLDK, OLDK, OLDK)
import time
now = int(time.time())
CASES = [
  ('옛 로그인 없음', dict(sess=None)),
  ('옛 토큰 유효', dict(sess=dict(access_token='AT1', refresh_token='RT1', expires_at=now + 3000))),
  ('옛 토큰 만료 → 갱신 후', dict(sess=dict(access_token='AT1', refresh_token='RT1', expires_at=now - 10))),
  ('옛 로그인이 끝남', dict(sess=dict(access_token='AT1', refresh_token='RT1', expires_at=now - 10), oldRefresh='dead')),
  ('옛 서버 잠깐 안 됨', dict(sess=dict(access_token='AT1', refresh_token='RT1', expires_at=now - 10), oldRefresh='down')),
  ('새 서버에 회원 없음', dict(sess=dict(access_token='AT1', refresh_token='RT1', expires_at=now + 3000), adopt='nouser')),
  ('새 서버 잠깐 안 됨', dict(sess=dict(access_token='AT1', refresh_token='RT1', expires_at=now + 3000), adopt='down')),
  ('이미 새 서버 로그인 있음', dict(sess=dict(access_token='AT1', refresh_token='RT1', expires_at=now + 3000), hasNew=True)),
]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(); pg.goto('http://localhost:8766/react.html'); pg.wait_for_timeout(1500)
    print('앱 서버 주소:', pg.evaluate("() => SUPABASE_URL"))
    for name, c in CASES: print(name, ':', pg.evaluate(RUN, c))
    b.close()
