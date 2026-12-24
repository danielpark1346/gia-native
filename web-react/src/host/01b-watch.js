/* 서버 요청 지켜보기: 앱의 모든 서버 요청이 여기를 지나감(03a-login.js의 createClient).
   화면 코드가 오류를 조용히 넘기더라도, 저장·올리기가 거절되면 반드시 오류 기록(client_errors)에 남게 함.
   내용(글·전화번호·이름)은 남기지 않음: 어느 표에 무엇을 하다가 어떤 오류 번호가 났는지만. */
const NW_SKIP = new Set(['23505', 'P0001', 'PGRST116']); // 이미 있음 · 서버가 일부러 거절(안내 문구가 따로 있음) · 한 줄이 없음 → 정상 흐름
function netWhat(u, method) {
  // 'POST posts' · 'rpc ai_find' · '함수 media' (로그인·저장소 주소는 짧게)
  const p = String(u).split('?')[0],
    m = /\/rest\/v1\/rpc\/(\w+)/.exec(p);
  if (m) return { w: 'rpc ' + m[1], save: false };
  const t = /\/rest\/v1\/(\w+)/.exec(p);
  if (t) return { w: `${method} ${t[1]}`, save: method !== 'GET' && method !== 'HEAD' };
  const f = /\/functions\/v1\/([\w-]+)/.exec(p);
  if (f) return { w: '함수 ' + f[1], save: false };
  return /\/auth\/v1\//.test(p) ? { w: '로그인', save: false, auth: true } : { w: '저장소 ' + method, save: method !== 'GET' };
}
const netClean = s =>
  String(s || '')
    .replace(/"[^"]{25,}"/g, '"…"')
    .replace(/[\w.+-]+@[\w.-]+/g, '…')
    .replace(/\+?\d[\d -]{5,}\d/g, '#')
    .slice(0, 200);
function netLog(kind, w, msg) {
  try {
    window.giaLogError && giaLogError(kind, msg, '', w);
  } catch (_) {}
}
async function netBad(u, method, r) {
  // 응답이 거절일 때 (응답 내용은 복사본에서 읽음)
  const x = netWhat(u, method);
  if (x.auth && r.status < 500) return; // 로그인 만료 등은 로그인 화면이 알려줌
  if (r.status === 404 && !x.save && x.w.startsWith('저장소')) return;
  let c = '',
    m = '';
  try {
    const j = JSON.parse(await r.text());
    c = String(j.code || '');
    m = typeof j.error === 'string' ? j.error : j.message || '';
  } catch (_) {}
  if (NW_SKIP.has(c)) return;
  netLog(x.save ? 'save' : 'api', x.w, `${r.status} ${c} ${netClean(m)}`.trim());
}
async function netWatch(u, opts, go) {
  const method = String((opts && opts.method) || 'GET').toUpperCase();
  try {
    const r = await go();
    if (r.status >= 400) netBad(u, method, r.clone());
    return r;
  } catch (e) {
    // 연결 끊김: 읽기는 다시 시도하므로 두고, 저장만 남김
    const x = netWhat(u, method);
    if (x.save && navigator.onLine !== false && !(opts && opts.signal && opts.signal.aborted && !/Timeout/.test(e && e.name)))
      netLog('save', x.w, '연결 끊김: ' + ((e && e.name) || ''));
    throw e;
  }
}
