// 사진·영상 주소 발급 (Supabase 저장소 → Cloudflare R2 이전용)
// 앱은 파일 주소가 필요할 때 이 함수를 부름. 이 함수가 '이 사람이 이 파일을 볼/올릴/지울 수 있는지'를 DB 규칙으로 확인한 뒤
//  - media_mode=r2      : R2 서버(Cloudflare Worker) 서명 주소를 줌
//  - 그 외(supabase)    : 지금처럼 Supabase 저장소 서명 주소를 줌 (전환 전·되돌리기용)
// 권한 확인은 저장소 규칙과 똑같은 DB 함수(can_see_photos / can_upload_photo / can_delete_photos)를 사용자 본인 자격으로 부름
// (앱이 보낸 x-family-id 머리말도 그대로 넘김 → 지금 보고 있는 가족 기준)
//
// 요청(POST, 로그인 필요): { op: 'sign', paths } → { mode, urls: {path: url} }
//                          { op: 'put', path }   → { mode, base, e, s }  (R2: base/u/<path>?e&s 또는 base/mp/...)
//                          { op: 'delete', paths } → { mode, deleted }
// 서버 전용(X-Admin = MEDIA_ADMIN_KEY): { op: 'copy_all', after? } → 옛 파일을 R2로 미리 옮김(20개씩)
//                                       { op: 'src', path } → 옛 저장소 파일의 10분짜리 주소 (R2 Worker용)
// 로그인 확인은 함수 안에서 함 (verify_jwt 끔: Worker·DB 예약작업도 관리자 키로 부를 수 있게)
// 설정: DB private.app_secrets 의 media_mode / media_base(Worker 주소) / media_sign_key / media_admin_key (media_config()로 읽음)
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-family-id, x-admin", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (k: string) => Deno.env.get(k) || "";
const enc = new TextEncoder();
// 저장소 설정(모드·Worker 주소·키)은 DB의 서버 전용 표에서 읽음 → 앱·함수 다시 배포 없이 전환. 30초마다 새로 읽음
type Cfg = { mode: string; base: string; sign_key: string; admin_key: string };
let _cfg: Cfg | null = null, _cfgAt = 0, _key: CryptoKey | null = null, _keyFor = "";
async function cfgOf(admin: any): Promise<Cfg> {
  if (!_cfg || Date.now() - _cfgAt > 30000) {
    const { data } = await admin.rpc("media_config");
    _cfg = { mode: data?.mode || "supabase", base: data?.base || "", sign_key: data?.sign_key || "", admin_key: data?.admin_key || "" }; _cfgAt = Date.now();
  }
  return _cfg;
}
let C: Cfg = { mode: "supabase", base: "", sign_key: "", admin_key: "" };
async function sign(scope: string, path: string, e: number) {
  if (!_key || _keyFor !== C.sign_key) { _key = await crypto.subtle.importKey("raw", enc.encode(C.sign_key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); _keyFor = C.sign_key; }
  const sig = await crypto.subtle.sign("HMAC", _key, enc.encode(`${scope}\n${path}\n${e}`));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
// 보기 주소 만료: 하루 단위로 맞춤 → 같은 날엔 주소가 같아서 폰이 저장해 둔 걸 다시 씀(다시 안 받음). 최소 6시간 남게
const DAY = 86400;
const getExpiry = () => { const now = Math.floor(Date.now() / 1000); return Math.ceil((now + 6 * 3600) / DAY) * DAY; };
const encPath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    const op = String(body.op || "");
    const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    C = await cfgOf(admin);
    const mode = C.mode === "r2" && C.base && C.sign_key ? "r2" : "supabase";
    const isAdmin = !!C.admin_key && req.headers.get("x-admin") === C.admin_key;

    // 서버 전용(R2 Worker): 옛 저장소의 파일을 잠깐 받을 수 있는 주소 (R2에 없는 파일을 처음 볼 때 Worker가 가져감)
    if (op === "src") {
      if (!isAdmin) return json({ error: "forbidden" }, 403);
      const { data } = await admin.storage.from("photos").createSignedUrl(String(body.path || ""), 600);
      return json({ url: data?.signedUrl || null });
    }
    // 서버 전용: 옛 파일 미리 옮기기 (Worker가 Supabase에서 직접 가져감)
    if (op === "copy_all") {
      if (!isAdmin) return json({ error: "forbidden" }, 403);
      const after = String(body.after || "");
      const { data, error } = await admin.rpc("media_list_objects", { p_after: after, p_n: 20 });
      if (error) return json({ error: error.message }, 500);
      const paths: string[] = (data || []).map((r: any) => (typeof r === "string" ? r : r.media_list_objects));
      if (!paths.length) return json({ done: true });
      const r = await fetch(`${C.base}/admin/copy`, { method: "POST", headers: { "Content-Type": "application/json", "X-Admin": C.admin_key }, body: JSON.stringify({ paths }) });
      return json({ ...(await r.json()), next: paths[paths.length - 1], n: paths.length });
    }

    // 사용자 본인 자격으로 권한 확인
    const auth = req.headers.get("authorization") || "";
    if (!auth.startsWith("Bearer ")) return json({ error: "no_auth" }, 401);
    const fam = req.headers.get("x-family-id") || "";
    const user = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth, ...(fam ? { "x-family-id": fam } : {}) } }, auth: { persistSession: false } });

    if (op === "sign") {
      const paths = [...new Set((Array.isArray(body.paths) ? body.paths : []).map(String).filter(Boolean))].slice(0, 500);
      if (!paths.length) return json({ mode, urls: {} });
      const { data: okPaths, error } = await user.rpc("can_see_photos", { p_paths: paths });
      if (error) return json({ error: error.message }, 400);
      const ok: string[] = okPaths || [];
      const urls: Record<string, string> = {};
      if (mode === "r2") {
        const e = getExpiry();
        await Promise.all(ok.map(async (p) => { urls[p] = `${C.base}/o/${encPath(p)}?e=${e}&s=${await sign("get", p, e)}`; }));
      } else if (ok.length) {
        const { data } = await admin.storage.from("photos").createSignedUrls(ok, 6 * 3600);
        (data || []).forEach((d: any) => { if (d.signedUrl && d.path) urls[d.path] = d.signedUrl; });
      }
      return json({ mode, urls });
    }
    if (op === "put") {
      const path = String(body.path || "");
      const { data: ok } = await user.rpc("can_upload_photo", { p_path: path });
      if (!ok) return json({ error: "forbidden" }, 403);
      if (mode !== "r2") return json({ mode });   // 지금처럼 Supabase 저장소에 직접 올림
      const e = Math.floor(Date.now() / 1000) + 6 * 3600;   // 큰 영상도 넉넉히 6시간
      return json({ mode, base: C.base, path: encPath(path), e, s: await sign("put", path, e) });
    }
    if (op === "delete") {
      const paths = (Array.isArray(body.paths) ? body.paths : []).map(String).filter(Boolean).slice(0, 500);
      const { data: okPaths } = await user.rpc("can_delete_photos", { p_paths: paths });
      const ok: string[] = okPaths || [];
      if (!ok.length) return json({ mode, deleted: 0 });
      // 두 곳 모두에서 지움 (이전 중엔 양쪽에 있을 수 있음)
      await admin.storage.from("photos").remove(ok).catch(() => {});
      if (C.base && C.admin_key) {
        await fetch(`${C.base}/admin/delete`, { method: "POST", headers: { "Content-Type": "application/json", "X-Admin": C.admin_key }, body: JSON.stringify({ paths: ok }) }).catch(() => {});
      }
      return json({ mode, deleted: ok.length });
    }
    return json({ error: "bad_op" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
