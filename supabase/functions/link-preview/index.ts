// 채팅 URL 미리보기(Open Graph) 메타데이터 가져오기
// 보호: 로그인한 사용자만(앱은 항상 로그인 상태로 부름), 사람당 10분 60건,
//       내부망·로컬 주소(서버 안쪽 자원) 접근 금지, 리다이렉트도 매번 같은 검사.
import { createClient } from "npm:@supabase/supabase-js@2";
const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const decode = (s: string) => (s || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '\"').replace(/&#0?39;/g, "'").replace(/&#x27;/gi, "'").replace(/&#x2F;/gi, "/").replace(/&nbsp;/g, " ").trim();
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

// 내부 주소 판별 (IP 직접 입력 + 이름이 내부 주소로 풀리는 경우)
function privateIp(ip: string): boolean {
  const v = ip.replace(/^\[|\]$/g, "").toLowerCase();
  if (v.includes(":")) {
    if (v === "::1" || v === "::" ) return true;
    if (/^(fc|fd|fe8|fe9|fea|feb)/.test(v)) return true;
    if (v.startsWith("::ffff:") || v.startsWith("64:ff9b:") || v.startsWith("::")) return true;   // IPv4를 감싼 주소 등은 전부 막음
    return false;
  }
  const p = v.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !(n >= 0 && n <= 255))) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
async function safeUrl(raw: string): Promise<URL | null> {
  let u: URL; try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  if (u.port && !["80", "443", ""].includes(u.port)) return null;
  const h = u.hostname.toLowerCase();
  if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".") && !h.includes(":")) return null;
  if (/^[\d.]+$/.test(h) || h.includes(":")) return privateIp(h) ? null : u;
  // 이름이 내부 주소로 풀리면 막음. (DNS 조회를 못 하는 환경이면 위의 이름 검사만으로 통과)
  try {
    const addrs = [...await Deno.resolveDns(h, "A").catch(() => []), ...await Deno.resolveDns(h, "AAAA").catch(() => [])];
    if (addrs.some((a) => privateIp(String(a)))) return null;
  } catch { /* resolveDns 미지원 */ }
  return u;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await user.auth.getUser();
    const uid = u?.user?.id;
    if (!uid) return json({ error: "unauthorized" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: allowed } = await admin.rpc("rate_take_srv", { p_key: `og:${uid}`, p_max: 60, p_window_sec: 600 });
    if (allowed !== true) return json({ error: "too_many" }, 429);

    const { url } = await req.json();
    if (!/^https?:\/\//i.test(url || "")) return json({ error: "bad_url" });

    // 리다이렉트를 직접 따라가며 매 단계 주소 검사 (최대 5번)
    let cur = String(url); let res: Response | null = null;
    for (let hop = 0; hop < 6; hop++) {
      const safe = await safeUrl(cur);
      if (!safe) return json({ error: "bad_url" });
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      try {
        res = await fetch(safe.href, { headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8" }, redirect: "manual", signal: ctrl.signal });
      } finally { clearTimeout(t); }
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        cur = new URL(res.headers.get("location")!, safe.href).href; res.body?.cancel(); res = null; continue;
      }
      break;
    }
    if (!res) return json({ error: "too_many_redirects" });
    const finalUrl = cur;
    const host = (() => { try { return new URL(finalUrl).hostname.replace(/^www\./, ""); } catch { return ""; } })();
    const ct = res.headers.get("content-type") || "";
    if (ct.startsWith("image/")) { res.body?.cancel(); return json({ url, image: finalUrl, title: "", description: "", site: host }); }
    if (!ct.includes("html")) { res.body?.cancel(); return json({ url, title: "", description: "", image: "", site: host }); }
    // 앞부분 400KB만 읽음 (큰 파일로 메모리 채우기 방지)
    const reader = res.body!.getReader(); const chunks: Uint8Array[] = []; let n = 0;
    while (n < 400000) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); n += value.length; }
    reader.cancel().catch(() => {});
    const buf = new Uint8Array(Math.min(n, 400000)); let off = 0;
    for (const c of chunks) { const part = c.subarray(0, Math.min(c.length, buf.length - off)); buf.set(part, off); off += part.length; if (off >= buf.length) break; }
    const html = new TextDecoder("utf-8").decode(buf);
    const meta = (prop: string) => {
      const re1 = new RegExp(`<meta[^>]+(?:property|name)=[\"']${prop}[\"'][^>]+content=[\"']([^\"']*)[\"']`, "i");
      const re2 = new RegExp(`<meta[^>]+content=[\"']([^\"']*)[\"'][^>]+(?:property|name)=[\"']${prop}[\"']`, "i");
      const m = html.match(re1) || html.match(re2);
      return m ? m[1] : "";
    };
    let title = meta("og:title") || meta("twitter:title");
    if (!title) { const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i); title = m ? m[1] : ""; }
    let image = meta("og:image:secure_url") || meta("og:image:url") || meta("og:image") || meta("twitter:image") || meta("twitter:image:src");
    if (!image) { const lk = html.match(/<link[^>]+rel=[\"'](?:image_src|apple-touch-icon[^\"']*)[\"'][^>]+href=[\"']([^\"']+)[\"']/i); if (lk) image = lk[1]; }
    const desc = meta("og:description") || meta("twitter:description") || meta("description");
    const site = meta("og:site_name") || host;
    if (image && !/^https?:\/\//i.test(image)) { try { image = new URL(image, finalUrl).href; } catch { image = ""; } }
    if (image && !/^https:\/\//i.test(image)) image = "";
    return json({ url, title: decode(title).slice(0, 120), description: decode(desc).slice(0, 170), image, site: decode(site) });
  } catch (e) {
    return json({ error: String(e) });
  }
});
