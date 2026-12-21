// 사용 안 함 (2026-12-21): 솔라피 초대 문자 기능을 없앰. 초대는 앱의 공유 시트로 보냄.
// 예전 앱이 불러도 '설정 안 됨'으로 답해서 공유 시트로 넘어가게 함. 대시보드에서 지워도 됨.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  return new Response(JSON.stringify({ configured: false }), { headers: { ...cors, "Content-Type": "application/json" } });
});
