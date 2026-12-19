// 가족 초대 문자 자동 발송 (SOLAPI). 부모(0촌)만 호출 가능.
// 필요한 Secret: SOLAPI_API_KEY, SOLAPI_API_SECRET, SOLAPI_SENDER(솔라피에 등록한 발신번호)
// 남용 제한(문자 1건마다 비용): 같은 번호 10분 1건·하루 3건, 보내는 사람 하루 20건, 가족 하루 30건, 전체 1시간 200건.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function hmacHex(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: isParent } = await sb.rpc("is_parent");
    if (!isParent) return json({ error: "forbidden" }, 403);
    const { data: u } = await sb.auth.getUser();
    const uid = u?.user?.id;
    if (!uid) return json({ error: "forbidden" }, 403);

    const { phone, url } = await req.json();
    const to = String(phone ?? "").replace(/\D/g, "");
    if (!/^01\d{8,9}$/.test(to)) return json({ error: "bad_phone" }, 400);

    // 초대 명단에 있는 번호만 (RLS: 부모만 조회 가능)
    const { data: inv } = await sb.from("invites").select("phone,label,family_id").eq("phone", to).maybeSingle();
    if (!inv) return json({ error: "not_invited" }, 400);
    const { data: fam } = await sb.rpc("get_family");

    // 횟수 제한 — 하나라도 넘으면 보내지 않음 (앞의 것이 통과해 기록돼도 문자 비용은 안 나감)
    const take = async (k: string, max: number, sec: number) => {
      const { data, error } = await admin.rpc("rate_take_srv", { p_key: k, p_max: max, p_window_sec: sec });
      return !error && data === true;
    };
    const ok =
      (await take(`invite:to10m:${to}`, 1, 600)) &&
      (await take(`invite:to1d:${to}`, 3, 86400)) &&
      (await take(`invite:by:${uid}`, 20, 86400)) &&
      (await take(`invite:fam:${inv.family_id ?? "-"}`, 30, 86400)) &&
      (await take(`invite:all`, 200, 3600));
    if (!ok) return json({ error: "too_many", configured: true, sent: false }, 429);

    const key = Deno.env.get("SOLAPI_API_KEY"), secret = Deno.env.get("SOLAPI_API_SECRET"), from = Deno.env.get("SOLAPI_SENDER");
    if (!key || !secret || !from) return json({ configured: false });

    const baby = String(fam?.baby_first || fam?.baby_name || "아기");   // 저장된 이름 그대로 (성 떼기 같은 추측 안 함)
    const appUrl = typeof url === "string" && /^https:\/\//.test(url) ? url : (Deno.env.get("APP_URL") ?? "");
    const text = `[${baby} 가족 앨범] 👶\n${inv.label ? inv.label + "님, " : ""}${baby}의 사진과 하루를 함께 봐요!\n\n${appUrl}\n\n접속 후 이 전화번호와 가족 비밀번호를 입력해주세요. (비밀번호는 엄마·아빠에게 물어보세요)`;

    const date = new Date().toISOString();
    const salt = crypto.randomUUID().replace(/-/g, "");
    const signature = await hmacHex(secret, date + salt);
    const r = await fetch("https://api.solapi.com/messages/v4/send-many/detail", {
      method: "POST",
      headers: {
        Authorization: `HMAC-SHA256 apiKey=${key}, date=${date}, salt=${salt}, signature=${signature}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messages: [{ to, from: from.replace(/\D/g, ""), text, subject: `${baby} 가족 앨범 초대`, type: "LMS" }] }),
    });
    const out = await r.json().catch(() => ({}));
    const failed = out?.failedMessageList?.length;
    if (!r.ok || failed) return json({ configured: true, sent: false, detail: out?.failedMessageList?.[0]?.statusMessage ?? out?.errorMessage ?? r.status }, 502);
    return json({ configured: true, sent: true });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
