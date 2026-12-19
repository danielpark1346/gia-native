// 사용 중지됨 (2026-12-19).
// 예전 Vonage 문자 인증 함수. 앱은 v356 이전부터 Supabase Auth 문자 인증(signInWithOtp)을 쓰고 이 함수는 부르지 않음.
// 로그인 없이 아무 번호로나 문자를 보낼 수 있어 비용 남용 구멍이라 막아 둠.
// 다시 켜야 하면 git 기록의 sms/index.orig.ts 를 보고, 반드시 IP·전체 횟수 제한을 넣고 배포할 것.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  return new Response(JSON.stringify({ error: "gone" }), { status: 410, headers: { ...cors, "Content-Type": "application/json" } });
});
