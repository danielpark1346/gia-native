// [보관용 — 배포하지 말 것] 사용 중지 전 sms 함수(v11) 원본. 횟수 제한이 번호별로만 있어 다른 번호로 계속 보내는 남용을 못 막음.
// 휴대폰 본인인증 — Vonage Verify v2.
// 심사 전용: REVIEW_PHONE 번호에서만 REVIEW_CODE로 통과(문자 발송 없음). 그 외 모든 번호는 실제 문자 인증.
const REVIEW_PHONE = "01012345678";
const REVIEW_CODE = "1208";
const MIN_INTERVAL = 60000;
const MAX_PER_HOUR = 5;
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const digits = (p: string) => String(p || "").replace(/\D/g, "");
const toE164 = (d: string) => d.startsWith("82") ? d : d.startsWith("0") ? "82" + d.slice(1) : d;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { action, phone, code } = await req.json();
    const d = digits(phone);
    if (d.length < 10) return json({ error: "bad_phone" }, 400);
    const KEY = Deno.env.get("VONAGE_API_KEY"), SEC = Deno.env.get("VONAGE_API_SECRET"), BRAND = Deno.env.get("VONAGE_BRAND") || "Gia";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const markVerified = async () => { await sb.from("phone_verifications").upsert({ phone: d, code: "verified", verified: true, verified_at: new Date().toISOString(), expires_at: new Date(Date.now() + 30 * 60000).toISOString() }, { onConflict: "phone" }); };

    if (d === REVIEW_PHONE) {
      if (action === "send") return json({ ok: true });
      if (action === "check") { if (String(code || "").trim() === REVIEW_CODE) { await markVerified(); return json({ ok: true, verified: true }); } return json({ ok: false, error: "wrong_code" }); }
      return json({ error: "bad_action" }, 400);
    }

    if (!KEY || !SEC) return json({ error: "sms_not_configured" }, 500);
    const auth = "Basic " + btoa(`${KEY}:${SEC}`);
    const to = toE164(d);

    if (action === "send") {
      const { data: trow } = await sb.from("phone_verifications").select("last_sent, sends, sends_window").eq("phone", d).maybeSingle();
      const now = Date.now();
      const last = trow?.last_sent ? new Date(trow.last_sent).getTime() : 0;
      if (now - last < MIN_INTERVAL) return json({ ok: false, error: "too_soon", wait: Math.ceil((MIN_INTERVAL - (now - last)) / 1000) });
      let sends = trow?.sends || 0;
      let winStart = trow?.sends_window ? new Date(trow.sends_window).getTime() : 0;
      if (!winStart || now - winStart > 3600000) { sends = 0; winStart = now; }
      if (sends >= MAX_PER_HOUR) return json({ ok: false, error: "too_many" });
      const res = await fetch("https://api.nexmo.com/v2/verify", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ brand: BRAND, workflow: [{ channel: "sms", to }] }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.request_id) {
        await sb.from("phone_verifications").upsert({ phone: d, code: j.request_id, verified: false, expires_at: new Date(now + 10 * 60000).toISOString(), last_sent: new Date(now).toISOString(), sends: sends + 1, sends_window: new Date(winStart).toISOString() }, { onConflict: "phone" });
        return json({ ok: true });
      }
      if (res.status === 409) { await sb.from("phone_verifications").upsert({ phone: d, last_sent: new Date(now).toISOString(), sends: sends + 1, sends_window: new Date(winStart).toISOString() }, { onConflict: "phone" }); return json({ ok: true }); }
      console.error("vonage send", res.status, JSON.stringify(j));
      return json({ error: "send_failed", detail: j.title || j.detail || "" }, 400);
    }
    if (action === "check") {
      const { data: row } = await sb.from("phone_verifications").select("code").eq("phone", d).maybeSingle();
      const rid = row?.code;
      if (!rid || rid === "verified") return json({ ok: false, error: "wrong_code" });
      const res = await fetch(`https://api.nexmo.com/v2/verify/${rid}`, { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ code: String(code || "") }) });
      if (res.status === 200) { await markVerified(); return json({ ok: true, verified: true }); }
      const j = await res.json().catch(() => ({}));
      if (res.status === 410) return json({ ok: false, error: "expired" });
      console.error("vonage check", res.status, JSON.stringify(j));
      return json({ ok: false, error: "wrong_code" });
    }
    return json({ error: "bad_action" }, 400);
  } catch (e) { return json({ error: String(e) }, 500); }
});
