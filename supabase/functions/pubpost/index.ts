// 공개 게시물 API: 비가족도 해당 게시물 하나만 볼 수 있게 JSON 제공 (share.html에서 렌더링)
// 2026-12-20: 저장소가 R2로 바뀌면 R2 서명 주소를 줌 (DB 설정 media_mode)
// 2026-12-19: 아기 이름·글쓴이 이름을 "그 게시물의 가족" 기준으로 가져오게 고침
//   (전에는 첫 번째 가족 설정(family_settings id=1)의 이름을 모든 가족에 썼고,
//    여러 가족에 속한 글쓴이는 이름 대신 "가족"으로 나왔음)
import { createClient } from "npm:@supabase/supabase-js@2";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,OPTIONS" };
const jsonRes = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
// 사진·영상 저장소가 R2면(DB 설정 media_mode=r2) R2 서버 서명 주소를 만듦 — media 함수와 같은 설정·방식
let _cfg: any = null, _cfgAt = 0, _k: CryptoKey | null = null;
async function mediaCfg(sb: any) {
  if (!_cfg || Date.now() - _cfgAt > 30000) { const { data } = await sb.rpc("media_config"); _cfg = data || {}; _cfgAt = Date.now(); _k = null; }
  return _cfg;
}
async function r2Sign(key: string, scope: string, path: string, e: number) {
  if (!_k) _k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", _k, new TextEncoder().encode(`${scope}\n${path}\n${e}`));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 가족의 아기 이름: 아기가 한 명이면 그 아기 이름, 여러 명이면 가족에 적힌 대표 이름
async function babyNameOf(sb: any, familyId: string | null): Promise<string> {
  if (!familyId) return "아기";
  const { data: babies } = await sb.from("babies").select("baby_first,baby_name").eq("family_id", familyId).order("sort").limit(2);
  const { data: fam } = await sb.from("families").select("baby_first,baby_name,name").eq("id", familyId).maybeSingle();
  const pick = (x: any) => String(x?.baby_first || "").trim() || String(x?.baby_name || "").trim();
  if (babies?.length === 1 && pick(babies[0])) return pick(babies[0]);
  return pick(fam) || (babies?.length ? pick(babies[0]) : "") || "아기";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const id = new URL(req.url).searchParams.get("id");
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (!id || !UUID.test(id)) return jsonRes({ ok: false, baby: "아기", error: "no_id" }, 400);
    const { data: post } = await sb.from("posts").select("id,caption,taken_on,created_by,family_id").eq("id", id).maybeSingle();
    if (!post) return jsonRes({ ok: false, baby: "아기", error: "not_found" }, 404);
    const baby = await babyNameOf(sb, post.family_id);
    // 글쓴이 이름은 이 게시물 가족에서의 별명 (없으면 다른 가족에서 쓰는 별명)
    const { data: mems } = await sb.from("members").select("nickname,family_id").eq("user_id", post.created_by);
    const nick = (mems ?? []).find((m: any) => m.family_id === post.family_id && m.nickname)?.nickname
      || (mems ?? []).find((m: any) => m.nickname)?.nickname || "가족";
    const { data: phs } = await sb.from("post_photos").select("*").eq("post_id", id).order("sort");
    const paths = (phs ?? []).flatMap((p: any) => [p.path, p.poster].filter(Boolean));
    const signed: Record<string, string> = {};
    const mc = await mediaCfg(sb);
    if (mc.mode === "r2" && mc.base && mc.sign_key) {   // 저장소가 R2면 R2 서명 주소 (공개 링크도 6~30시간 뒤 만료)
      const e = Math.ceil((Math.floor(Date.now() / 1000) + 6 * 3600) / 86400) * 86400;
      await Promise.all(paths.map(async (p: string) => { signed[p] = `${mc.base}/o/${p.split("/").map(encodeURIComponent).join("/")}?e=${e}&s=${await r2Sign(mc.sign_key, "get", p, e)}`; }));
    } else await Promise.all(paths.map(async (p: string) => { try { const { data } = await sb.storage.from("photos").createSignedUrl(p, 6 * 3600); if (data?.signedUrl) signed[p] = data.signedUrl; } catch (_) {} }));
    const media = (phs ?? []).map((p: any) => ({ kind: p.kind, src: signed[p.path] || "", poster: p.poster ? (signed[p.poster] || "") : "" }));
    const dateTxt = post.taken_on ? String(post.taken_on).replace(/-/g, ". ") : "";
    return jsonRes({ ok: true, baby, nick, date: dateTxt, caption: post.caption || "", media });
  } catch (e) {
    return jsonRes({ ok: false, error: String(e) }, 500);
  }
});
