// iOS 등 푸시 구독 자동 교체(pushsubscriptionchange) 처리:
// 서비스워커가 새 구독으로 다시 등록한 뒤 호출. 기존 endpoint(old)와 일치하는 구독 행을
// 새 endpoint/keys 로 옮겨서 user_id 와 알림설정(pref)을 그대로 유지한다.
// 보안: 기존 구독(old)이 실제로 존재할 때만 이전한다(임의 삽입 불가).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...cors } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { old, endpoint, p256dh, auth } = await req.json();
    if (!endpoint || !p256dh || !auth) return json({ error: "missing fields" }, 400);

    // 1) 새 endpoint 가 이미 있으면 키만 갱신
    const { data: existNew } = await sb.from("push_subscriptions").select("endpoint").eq("endpoint", endpoint).maybeSingle();
    if (existNew) {
      await sb.from("push_subscriptions").update({ p256dh, auth }).eq("endpoint", endpoint);
      return json({ ok: true, mode: "updated" });
    }

    // 2) old 구독이 있으면 새 endpoint 로 이전(user_id/pref 유지)
    if (old) {
      const { data: prev } = await sb.from("push_subscriptions").select("*").eq("endpoint", old).maybeSingle();
      if (prev) {
        await sb.from("push_subscriptions").update({ endpoint, p256dh, auth }).eq("endpoint", old);
        return json({ ok: true, mode: "rotated" });
      }
    }

    // 3) 매칭되는 기존 구독이 없으면 아무것도 하지 않음(임의 삽입 방지)
    return json({ ok: false, mode: "no-match" });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

