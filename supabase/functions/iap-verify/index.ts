// 스토어 결제 확인 → 이모티콘 1회 이용권. 앱이 보낸 거래 번호를 애플·구글 서버에 직접 물어 진짜인지 확인함(앱의 말만 믿지 않음).
// 비밀값: APPLE_IAP_KEY(.p8 내용) · APPLE_IAP_KEY_ID · APPLE_IAP_ISSUER · GOOGLE_PLAY_SA(서비스 계정 JSON)
import { createClient } from "npm:@supabase/supabase-js@2";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-family-id", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const APP = "com.giafamily.gia", env = (k: string) => (Deno.env.get(k) || "").trim();
const b64u = (x: Uint8Array | string) => btoa(typeof x === "string" ? Array.from(new TextEncoder().encode(x), (c) => String.fromCharCode(c)).join("") : Array.from(x, (c) => String.fromCharCode(c)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const der = (pem: string) => Uint8Array.from(atob(pem.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
async function jwt(alg: "ES256" | "RS256", pem: string, head: object, claims: object) {
  const k = alg === "ES256" ? { name: "ECDSA", namedCurve: "P-256" } : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("pkcs8", der(pem), k, false, ["sign"]);
  const s = `${b64u(JSON.stringify({ alg, typ: "JWT", ...head }))}.${b64u(JSON.stringify(claims))}`;
  const sig = await crypto.subtle.sign(alg === "ES256" ? { name: "ECDSA", hash: "SHA-256" } : "RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(s));
  return `${s}.${b64u(new Uint8Array(sig))}`;
}
const now = () => Math.floor(Date.now() / 1000), T = () => AbortSignal.timeout(15000);
type V = { ok: boolean; why?: string; retry?: boolean; order?: string; sandbox?: boolean; detail?: string; product?: string };

// products: 우리가 파는 상품 셋. 애플은 거래에 어떤 상품인지 적혀 있으므로 그것을 믿음
async function apple(tx: string, products: string[]): Promise<V> {
  if (!env("APPLE_IAP_KEY") || !env("APPLE_IAP_KEY_ID") || !env("APPLE_IAP_ISSUER")) return { ok: false, why: "nokey", retry: true };
  if (!/^\d{5,30}$/.test(tx)) return { ok: false, why: "bad" };
  const t = await jwt("ES256", env("APPLE_IAP_KEY"), { kid: env("APPLE_IAP_KEY_ID") }, { iss: env("APPLE_IAP_ISSUER"), iat: now(), exp: now() + 600, aud: "appstoreconnect-v1", bid: APP });
  let last = 0;
  for (const host of ["https://api.storekit.itunes.apple.com", "https://api.storekit-sandbox.itunes.apple.com"]) {
    const r = await fetch(`${host}/inApps/v1/transactions/${tx}`, { headers: { Authorization: `Bearer ${t}` }, signal: T() }); last = r.status;
    if (r.status === 404) { await r.body?.cancel(); continue; }
    if (!r.ok) { const d = (await r.text()).slice(0, 120); if (r.status === 401 && host.includes("itunes") && !host.includes("sandbox")) continue; return { ok: false, why: r.status === 401 ? "key" : "store", retry: true, detail: `${r.status} ${d}` }; }
    const s = String((await r.json()).signedTransactionInfo || "").split(".")[1] || ""; const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
    if (p.bundleId !== APP || !products.includes(p.productId) || String(p.transactionId) !== tx || p.revocationDate) return { ok: false, why: "invalid" };
    return { ok: true, order: String(p.transactionId), sandbox: p.environment !== "Production", product: p.productId };
  }
  return last === 401 ? { ok: false, why: "key", retry: true } : { ok: false, why: "notfound", retry: true };
}
async function gtoken() {
  const sa = JSON.parse(env("GOOGLE_PLAY_SA"));
  const a = await jwt("RS256", sa.private_key, {}, { iss: sa.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud: "https://oauth2.googleapis.com/token", iat: now(), exp: now() + 600 });
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", signal: T(), headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: a }) });
  const d = await r.json(); if (!d.access_token) throw new Error("google_token " + String(d.error || r.status)); return d.access_token as string;
}
const G = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${APP}/purchases`;
async function google(tx: string, product: string): Promise<V> {
  if (!env("GOOGLE_PLAY_SA")) return { ok: false, why: "nokey", retry: true };
  if (!/^[\w.\-]{20,2000}$/.test(tx)) return { ok: false, why: "bad" };
  let t = ""; try { t = await gtoken(); } catch (e) { return { ok: false, why: "key", retry: true, detail: String(e).slice(0, 120) }; }
  const r = await fetch(`${G}/products/${product}/tokens/${encodeURIComponent(tx)}`, { headers: { Authorization: `Bearer ${t}` }, signal: T() });
  if (!r.ok) { const d = (await r.text()).slice(0, 160); return { ok: false, why: r.status === 400 || r.status === 404 || r.status === 410 ? "invalid" : r.status === 401 || r.status === 403 ? "key" : "store", retry: r.status === 401 || r.status === 403 || r.status >= 429, detail: `${r.status} ${d}` }; }
  const p = await r.json();
  if (p.purchaseState === 2) return { ok: false, why: "pending", retry: true };
  if ((p.purchaseState ?? 0) !== 0) return { ok: false, why: "invalid" };
  return { ok: true, order: p.orderId || "", sandbox: p.purchaseType === 0 };
}
async function consume(tx: string, product: string) { try { const r = await fetch(`${G}/products/${product}/tokens/${encodeURIComponent(tx)}:consume`, { method: "POST", headers: { Authorization: `Bearer ${await gtoken()}` }, signal: T() }); await r.body?.cancel(); } catch (_e) { /* 앱의 finish가 다시 함 */ } }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const user = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: u } = await user.auth.getUser(), uid = u?.user?.id; if (!uid) return json({ ok: false, why: "auth" }, 401);
    const body = await req.json().catch(() => ({}));
    if (body.test === true) {   // 운영 화면: 키가 맞는지 (없는 거래를 물어서 '없음'이라고 답하면 정상)
      const { data: ok } = await user.rpc("admin_ok"); if (ok !== true) return json({ ok: false, why: "forbidden" }, 403);
      const f = async (g: () => Promise<V>) => { try { const v = await g(); return ["notfound", "invalid"].includes(v.why || "") ? { ok: true } : { ok: false, why: v.why, detail: v.detail }; } catch (e) { return { ok: false, why: "key", detail: String(e).slice(0, 120) }; } };
      return json({ ios: await f(() => apple("1000000000000001", ["sticker_pack_28"])), android: await f(() => google("a".repeat(60), "sticker_pack_28")) });
    }
    const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: allowed } = await admin.rpc("rate_take_srv", { p_key: `iap:${uid}`, p_max: 60, p_window_sec: 600 }); if (allowed !== true) return json({ ok: false, why: "too_many", retry: true });
    const pf = body.platform === "ios" ? "ios" : "android", tx = String(body.tx || ""), { data: c } = await admin.from("sticker_ai_config").select("product_id, product_me, product_up").eq("id", 1).maybeSingle(), products = [c?.product_id || "sticker_pack_28", c?.product_me, c?.product_up].filter(Boolean) as string[], want = products.includes(String(body.product)) ? String(body.product) : products[0];
    const v = pf === "ios" ? await apple(tx, products) : await google(tx, want), product = v.product || want;
    if (!v.ok) { console.log("iap", pf, v.why, v.detail || ""); return json({ ok: false, why: v.why, retry: !!v.retry }); }
    const { data: o, error } = await admin.rpc("sticker_order_add", { p_user: uid, p_platform: pf, p_tx: tx, p_order: v.order || null, p_product: product, p_sandbox: !!v.sandbox });
    if (error) return json({ ok: false, why: "error", retry: true }); if (!o?.ok) return json({ ok: false, why: o?.why });
    if (pf === "android") await consume(tx, product);
    return json({ ok: true, status: o.status, kind: o.kind });
  } catch (_e) { return json({ ok: false, why: "error", retry: true }); }
});
