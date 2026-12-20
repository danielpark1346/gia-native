// Gia 사진·영상 서버 (Cloudflare Worker + R2)
// - 파일은 R2 비공개 저장소(MEDIA)에 둠. 주소에 서명(e=만료, s=서명)이 있어야만 열림 → 가족 사진이 공개되지 않음
// - 서명은 Supabase 함수(media)가 '이 사람이 이 파일을 볼 수 있는지' 확인한 뒤에만 만들어 줌 (Worker와 같은 비밀키 SIGN_KEY)
// - 화질: 올린 원본 그대로 저장·전달 (변환 없음)
// - R2에 아직 없는 옛 파일은 Supabase 저장소에서 가져와 R2에 저장하고 보여줌(자동 이전) — 이전 중에도 안 깨짐
// - 큰 영상은 여러 조각으로 나눠 올림(multipart) — 한 번에 100MB 제한을 피하고, 끊겨도 조각만 다시 보냄
// - CDN 캐시(Workers Cache): 앞단(default)은 매번 서명을 확인하고 캐시 안 함 → 통과한 요청만 안쪽(Media)을 부름.
//   안쪽은 파일 경로로 1년 캐시(사람마다 같은 사진을 한 번만 R2에서 가져옴). 안쪽은 앞단을 거쳐서만 닿음(인터넷에서 직접 못 부름).
//   영상 건너뛰기(Range)는 캐시가 전체 파일에서 잘라서 줌. 파일을 지우면 캐시에서도 지움(Cache-Tag)
//
// 주소
//   GET|HEAD /o/<path>?e&s              파일 보기 (Range 지원: 영상 앞부분만·건너뛰기)
//   PUT      /u/<path>?e&s              작은 파일 올리기 (100MB 미만)
//   POST     /mp/create/<path>?e&s      큰 파일 올리기 시작 → { uploadId }
//   PUT      /mp/part/<path>?e&s&id&n   조각 올리기 (n=1부터) → { etag }
//   POST     /mp/done/<path>?e&s&id     조각 합치기 (본문: [{n, etag}])
//   POST     /mp/abort/<path>?e&s&id    올리기 취소
//   POST     /admin/delete              파일 지우기 (본문: {paths}) — 서버(Supabase 함수)만, X-Admin 비밀키
//   POST     /admin/copy                옛 파일 미리 옮기기 (본문: {paths}) — 서버만
//   GET      /admin/stat                저장 용량 (서버만)
//
// 서명: s = base64url(HMAC-SHA256(SIGN_KEY, `${scope}\n${path}\n${e}`)), scope는 get 또는 put
// 비밀값: SIGN_KEY, ADMIN_KEY / 설정값: SUPABASE_FN (Supabase 함수 주소)
// 연결: MEDIA = R2 버킷

import { WorkerEntrypoint } from 'cloudflare:workers';

const enc = new TextEncoder();
let _key = null;
async function hmacKey(env) {
  if (!_key) _key = await crypto.subtle.importKey('raw', enc.encode(env.SIGN_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return _key;
}
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };

async function verify(env, scope, path, e, s) {
  if (!e || !s || !/^\d+$/.test(e) || Number(e) * 1000 < Date.now()) return false;
  try { return await crypto.subtle.verify('HMAC', await hmacKey(env), unb64u(s), enc.encode(`${scope}\n${path}\n${e}`)); } catch { return false; }
}
// 경로 검사: 가족폴더/... 형태, 상위 폴더 이동(..)·이상한 글자 금지
const okPath = p => !!p && p.length < 400 && !p.includes('..') && !p.startsWith('/') && /^[\w\-./%가-힣]+$/.test(p);

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,HEAD,PUT,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Range,X-Admin', 'Access-Control-Expose-Headers': 'Content-Length,Content-Range,Accept-Ranges,ETag,X-Media-Cache', 'Access-Control-Max-Age': '86400' };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (st, msg) => json({ error: msg }, st);

function typeOf(path, fallback) {
  const x = path.toLowerCase().split('.').pop();
  return { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', webm: 'video/webm', pdf: 'application/pdf' }[x] || fallback || 'application/octet-stream';
}

// R2에 없을 때: 옛 저장소(Supabase)에서 가져와 R2에 저장.
// Supabase 서버 열쇠를 여기 두지 않고, Supabase 함수(media)에 관리자 키로 '잠깐 쓰는 다운로드 주소'를 받아서 가져옴
async function pullFromSupabase(env, path) {
  if (!env.SUPABASE_FN || !env.ADMIN_KEY) return null;
  const r0 = await fetch(`${env.SUPABASE_FN}/media`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin': env.ADMIN_KEY }, body: JSON.stringify({ op: 'src', path }) });
  if (!r0.ok) return null;
  const { url } = await r0.json(); if (!url) return null;
  const r = await fetch(url);
  if (!r.ok || !r.body) return null;
  const ct = r.headers.get('content-type') || typeOf(path);
  await env.MEDIA.put(path, r.body, { httpMetadata: { contentType: ct, cacheControl: 'private, max-age=31536000, immutable' } });
  return env.MEDIA.head(path);
}

// 영상의 진짜 촬영 시각 읽기(옛 영상 날짜 고치기용): 앞 1MB·뒤 4MB만 읽음. 아이폰 메타데이터 우선, 없으면 mvhd
const MIN_T = Date.UTC(2000, 0, 1), okT = t => (Number.isFinite(t) && t >= MIN_T && t <= Date.now() + 2 * 864e5 ? t : null);
const L1 = new TextDecoder('utf-8');   // 바이트 → 글자 (내장 기능이라 빠름: 무료 요금제 CPU 한도 안에서 처리. 찾는 건 영문·숫자뿐이라 utf-8로 충분)
function qtDate(buf) {
  const s = L1.decode(buf), k = s.indexOf('com.apple.quicktime.creationdate'); if (k < 0) return null;
  const re = /(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|[+-]\d{2}:?\d{2})/g; re.lastIndex = k; let m;
  while ((m = re.exec(s)) && m.index < k + 65536) { const [y, mo, d, h, mi, se] = m.slice(1, 7).map(Number), z = m[7]; let t;
    if (z === 'Z') t = Date.UTC(y, mo - 1, d, h, mi, se); else { const o = /^([+-])(\d{2}):?(\d{2})$/.exec(z); t = Date.UTC(y, mo - 1, d, h, mi, se) - (o[1] === '-' ? -1 : 1) * (+o[2] * 60 + +o[3]) * 60000; }
    if (okT(t)) return t; }
  return null;
}
function mvhdDate(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  for (let i = 4; i + 24 < buf.length; i++) if (buf[i] === 0x6d && buf[i + 1] === 0x76 && buf[i + 2] === 0x68 && buf[i + 3] === 0x64) {
    const v = buf[i + 4], secs = v === 1 ? Number(dv.getBigUint64(i + 8)) : dv.getUint32(i + 8), t = okT((secs - 2082844800) * 1000); if (t) return t; }
  return null;
}
// 아이폰 영상 찍은 위치: com.apple.quicktime.location.ISO6709 = "+37.5123+127.1012+030.000/"
function qtLoc(buf) {
  const s = L1.decode(buf), k = s.indexOf('com.apple.quicktime.location.ISO6709'); if (k < 0) return null;
  const re = /([+-]\d{1,2}\.\d{3,})([+-]\d{1,3}\.\d{3,})/g; re.lastIndex = k; const m = re.exec(s); if (!m || m.index > k + 65536) return null;
  const lat = +m[1], lng = +m[2]; return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : null;
}
async function videoTaken(env, path) {
  const part = async opt => { const o = await env.MEDIA.get(path, opt); return o ? new Uint8Array(await o.arrayBuffer()) : null; };
  const head = await part({ range: { offset: 0, length: 1 << 20 } }); if (!head) return { error: 'not_found' };
  let t = qtDate(head), src = 'qt', tail = null;
  if (!t) { tail = await part({ range: { suffix: 4 << 20 } }); t = tail && qtDate(tail); }
  if (!t) { t = mvhdDate(head) || (tail && mvhdDate(tail)); src = 'mvhd'; }
  let loc = qtLoc(head); if (!loc && !t) loc = tail && qtLoc(tail);   // 앞에서 날짜를 찾았으면 위치도 앞(같은 메타데이터)에 있음
  return { at: t ? new Date(t).toISOString() : null, src: t ? src : null, ...(loc || {}) };
}

// 파일 경로 → 캐시 표(tag): 지울 때 이걸로 캐시에서 빼냄
async function tagOf(path) { const h = await crypto.subtle.digest('SHA-1', enc.encode(path)); return 'f' + [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); }

// 안쪽(캐시됨): R2에서 파일 전체를 줌. 없으면 옛 저장소에서 가져옴. 응답은 경로 기준으로 1년 캐시
export class Media extends WorkerEntrypoint {
  async fetch(req) {
    const path = decodeURIComponent(new URL(req.url).pathname.replace(/^\/+/, ''));
    if (!okPath(path)) return new Response('bad_path', { status: 400, headers: { 'Cache-Control': 'no-store' } });
    let obj = await this.env.MEDIA.get(path);
    if (!obj && await pullFromSupabase(this.env, path)) obj = await this.env.MEDIA.get(path);
    if (!obj) return new Response('not_found', { status: 404, headers: { 'Cache-Control': 'no-store' } });   // 없는 건 캐시 안 함(곧 올라올 수 있음)
    return new Response(obj.body, { headers: {
      'Content-Type': obj.httpMetadata?.contentType || typeOf(path), 'Content-Length': String(obj.size), ETag: obj.httpEtag,
      'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable', 'Cache-Tag': await tagOf(path) } });
  }
  // 캐시 지우기는 캐시를 가진 이 안쪽에서 불러야 효과가 있음(앞단에서 부르면 아무 일도 안 일어남)
  async purge(paths) {
    const r = await this.ctx.cache.purge({ tags: await Promise.all(paths.map(tagOf)) });
    return { success: !!r?.success, errors: r?.errors || [] };
  }
}

// 앞단: 서명 확인 → 안쪽 호출(캐시 거침) → 폰에는 '나만 1년 보관'으로
async function serve(req, env, ctx, path, url) {
  if (!(await verify(env, 'get', path, url.searchParams.get('e'), url.searchParams.get('s')))) return fail(403, 'bad_sig');
  const fwd = new Headers(); const range = req.headers.get('range'); if (range) fwd.set('Range', range);
  const r = await ctx.exports.Media.fetch(new Request('https://media.internal/' + path.split('/').map(encodeURIComponent).join('/'), { method: req.method === 'HEAD' ? 'HEAD' : 'GET', headers: fwd }));
  if (r.status === 404) return fail(404, 'not_found');
  const h = new Headers(r.headers);
  for (const [k, v] of Object.entries(CORS)) h.set(k, v);
  h.set('Cache-Control', 'private, max-age=31536000, immutable'); h.delete('Cache-Tag');
  h.set('Accept-Ranges', 'bytes');   // 캐시가 잘라 준 답(206)에는 빠져 있음 → 아이폰 영상 컨트롤이 '오류'를 띄우지 않게 항상 붙임
  h.set('X-Media-Cache', r.headers.get('cf-cache-status') || 'NONE');   // 확인용: HIT면 캐시에서 줌
  return new Response(req.method === 'HEAD' ? null : r.body, { status: r.status, headers: h });
}

async function needPut(env, path, url) { return verify(env, 'put', path, url.searchParams.get('e'), url.searchParams.get('s')); }

export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const seg = url.pathname.split('/').filter(Boolean);
    const route = seg[0], sub = route === 'mp' ? seg[1] : null;
    const path = decodeURIComponent(seg.slice(route === 'mp' ? 2 : 1).join('/'));
    try {
      if (route === 'o' && (req.method === 'GET' || req.method === 'HEAD')) { if (!okPath(path)) return fail(400, 'bad_path'); return await serve(req, env, ctx, path, url); }
      if (route === 'u' && req.method === 'PUT') {
        if (!okPath(path)) return fail(400, 'bad_path');
        if (!(await needPut(env, path, url))) return fail(403, 'bad_sig');
        await env.MEDIA.put(path, req.body, { httpMetadata: { contentType: req.headers.get('content-type') || typeOf(path), cacheControl: 'private, max-age=31536000, immutable' } });
        return json({ ok: true });
      }
      if (route === 'mp') {
        if (!okPath(path)) return fail(400, 'bad_path');
        if (!(await needPut(env, path, url))) return fail(403, 'bad_sig');
        const id = url.searchParams.get('id');
        if (sub === 'create' && req.method === 'POST') {
          const up = await env.MEDIA.createMultipartUpload(path, { httpMetadata: { contentType: req.headers.get('content-type') || typeOf(path), cacheControl: 'private, max-age=31536000, immutable' } });
          return json({ uploadId: up.uploadId });
        }
        if (!id) return fail(400, 'no_id');
        const up = env.MEDIA.resumeMultipartUpload(path, id);
        if (sub === 'part' && req.method === 'PUT') { const n = Number(url.searchParams.get('n')); if (!(n >= 1 && n <= 10000)) return fail(400, 'bad_n'); const p = await up.uploadPart(n, req.body); return json({ etag: p.etag }); }
        if (sub === 'done' && req.method === 'POST') { const parts = (await req.json()).map(p => ({ partNumber: Number(p.n), etag: String(p.etag) })); await up.complete(parts); return json({ ok: true }); }
        if (sub === 'abort' && req.method === 'POST') { await up.abort(); return json({ ok: true }); }
        return fail(405, 'method');
      }
      if (route === 'admin') {
        if (!env.ADMIN_KEY || req.headers.get('X-Admin') !== env.ADMIN_KEY) return fail(403, 'forbidden');
        if (seg[1] === 'delete' && req.method === 'POST') {
          const { paths } = await req.json(); const ok = (paths || []).filter(okPath).slice(0, 1000);
          let purged = null;
          if (ok.length) {
            await env.MEDIA.delete(ok);
            purged = { success: true, errors: [] };   // 캐시에서도 지움 (태그는 한 번에 30개씩)
            for (let i = 0; i < ok.length; i += 30) {
              try { const r = await ctx.exports.Media.purge(ok.slice(i, i + 30)); if (!r.success) { purged = r; console.error('purge_fail', JSON.stringify(r.errors)); } }
              catch (e) { purged = { success: false, errors: [String(e && e.message || e)] }; console.error('purge_fail', String(e)); }
            }
          }
          return json({ deleted: ok.length, purged });
        }
        if (seg[1] === 'copy' && req.method === 'POST') {
          const { paths } = await req.json(); const res = { copied: 0, had: 0, missing: [] };
          for (const p of (paths || []).filter(okPath).slice(0, 20)) {   // 무료 요금제: 요청 하나당 바깥 호출 약 50번 → 파일당 2번이라 20개씩
            if (await env.MEDIA.head(p)) { res.had++; continue; }
            if (await pullFromSupabase(env, p)) res.copied++; else res.missing.push(p);
          }
          return json(res);
        }
        if (seg[1] === 'taken' && req.method === 'POST') {   // 영상 촬영 시각 (최대 25개씩)
          const { paths } = await req.json(); const out = {};
          for (const p of (paths || []).filter(okPath).slice(0, 25)) { try { out[p] = await videoTaken(env, p); } catch (e) { out[p] = { error: String(e && e.message || e) }; } }
          return json(out);
        }
        if (seg[1] === 'stat' && req.method === 'GET') {
          let n = 0, bytes = 0, cursor; do { const l = await env.MEDIA.list({ cursor, limit: 1000 }); l.objects.forEach(o => { n++; bytes += o.size; }); cursor = l.truncated ? l.cursor : null; } while (cursor);
          return json({ files: n, bytes });
        }
      }
      return fail(404, 'no_route');
    } catch (e) { return fail(500, String(e && e.message || e)); }
  },
};
