// Gia 라디오: 방송 목록과 '지금 열리는 주소'를 앱에 알려 줌. 소리는 지나가지 않음(휴대폰이 방송국 서버에 바로 연결).
// - 방송사마다 켜고 끄는 스위치는 DB(radio_groups.on_air). 끄면 앱 업데이트 없이 바로 안 보이고 안 열림
// - 주소에 유효기간이 있는 방송사(KBS·MBC·SBS·EBS)는 방송사 재생 API에 물어보고, 받은 주소를 유효기간의 절반까지만 나눠 씀
// - 누가 무엇을 들었는지는 남기지 않음
//
// 채널 목록과 주소 알아내는 방법은 K-iRadio 를 바탕으로 함:
//   MIT License — Copyright (c) 2026 blomdhal22
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"),
//   to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
//   and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
//   The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
//   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
//   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import { createClient } from "npm:@supabase/supabase-js@2";
import { ST } from "./stations.ts";
import { nowOf } from "./now.ts";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-family-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function text(url: string, ms = 6000) {
  const r = await fetch(url, { headers: { "accept-language": "ko-KR,ko;q=0.9" }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) { await r.body?.cancel(); throw new Error(`${new URL(url).host} ${r.status}`); }
  return r.text();
}
const BUSAN = "qhsagbjcpd";   // 부산MBC 주소의 날짜 글자: 0→q, 1→h, …
async function resolve(src: string): Promise<string> {
  if (src.startsWith("https://")) return src;
  const i = src.indexOf(":"), k = src.slice(0, i), v = src.slice(i + 1);
  if (k === "kbs") return JSON.parse(await text(`https://cfpwwwapi.kbs.co.kr/api/v1/landing/live/channel_code/${v}`)).channel_item?.[0]?.service_url || "";
  if (k === "mbc") {   // 이 API는 옛 암호 방식만 받아서 https 연결이 안 되면 http로 다시 부름. 바뀐 주소를 막으려고 imbc.com 의 https 주소만 받음
    const u = `https://sminiplay.imbc.com/aacplay.ashx?agent=webapp&channel=${v}`; let t = ""; try { t = await text(u, 4000); } catch (_) { t = await text(u.replace("https:", "http:")); }
    return /^https:\/\/[\w-]+(?:\.[\w-]+)*\.imbc\.com\//.test(t.trim()) ? t.trim() : "";
  }
  if (k === "sbs") return (await text(`https://apis.sbs.co.kr/play-api/1.0/livestream/${v}?protocol=hls&ssl=Y`)).trim();
  if (k === "bmbc") { const d = new Date(Date.now() + 9 * 3600e3).toISOString(); return `https://brook.bsmbc.com/live/BusanMBC_${v}_onairstream.${[...(d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10))].map((x) => BUSAN[+x]).join("")}/playlist.m3u8`; }
  if (k === "ebs") { try { const m = (await text("https://www.ebs.co.kr/onair?channelCodeString=radio")).match(/https:\/\/liveotu\.ebs\.co\.kr\/[^'"\s<>]+/); if (m) return m[0].replaceAll("&amp;", "&"); } catch (_) { /* 고정 주소 */ } return v; }
  if (k === "afn") return `https://playerservices.streamtheworld.com/api/livestream-redirect/${v}.mp3`;
  return "";
}
// 주소에 적힌 만료 시각(초). KBS·EBS = Policy, SBS = token(JWT)
function expiry(url: string): number | null {
  try {
    const q = new URL(url).searchParams, p = q.get("Policy"), t = q.get("token");
    if (p) { const e = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "=").replace(/~/g, "/"))).Statement?.[0]?.Condition?.DateLessThan?.["AWS:EpochTime"]; return Number.isFinite(e) ? e : null; }
    if (t) { const e = JSON.parse(atob((t.split(".")[1] || "").replace(/-/g, "+").replace(/_/g, "/"))).exp; return Number.isFinite(e) ? e : null; }
  } catch (_) { /* 모름 */ }
  return null;
}
const HALF_DAY = 12 * 3600e3, keepMs = (src: string, url: string) => { if (src.startsWith("bmbc")) return 0; const e = expiry(url); return e != null ? Math.max(0, Math.min(HALF_DAY, (e * 1000 - Date.now()) / 2)) : new URL(url).search ? 30 * 60e3 : HALF_DAY; };

// 라디오 표: 앱을 꺼도 도는 라디오 부품이 다음 방송으로 넘길 때 씀. 로그인 정보가 아니라 '방송 주소만 물어볼 수 있는 표'(30일). 누구 것인지는 적혀 있지 않음
async function sig(t: string) { const k = await crypto.subtle.importKey("raw", new TextEncoder().encode("gia-radio|" + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(t))), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40); }
async function newPass() { const t = `${Math.floor(Date.now() / 1000) + 30 * 86400}.${crypto.randomUUID().slice(0, 8)}`; return `${t}.${await sig(t)}`; }
async function passOk(p: unknown) { const m = /^(\d{10})\.([0-9a-f]{8})\.([0-9a-f]{40})$/.exec(String(p || "")); return !!m && +m[1] * 1000 > Date.now() && (await sig(`${m[1]}.${m[2]}`)) === m[3]; }

const mem = new Map<string, { url: string; until: number }>();
let sw: { at: number; on: Set<string> } = { at: 0, on: new Set() };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ off: "method" }, 405);
  try {
    const URL_ = Deno.env.get("SUPABASE_URL")!, admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), body = await req.json().catch(() => ({}));
    const open = async (id: string, fresh: boolean): Promise<string> => {
      const s = ST.find((x) => x[0] === id); if (!s) return ""; if (s[5].startsWith("https://")) return s[5];
      const m = mem.get(id); if (!fresh && m && m.until > Date.now()) return m.url;
      if (!fresh) { const { data } = await admin.from("radio_src").select("url, until").eq("id", id).maybeSingle(); if (data && Date.parse(data.until) > Date.now()) { mem.set(id, { url: data.url, until: Date.parse(data.until) }); return data.url; } }
      const url = (await resolve(s[5])).trim(); if (!/^https:\/\/\S+$/.test(url)) return "";
      const k = keepMs(s[5], url); if (k > 60e3) { const until = Date.now() + k; mem.set(id, { url, until }); await admin.from("radio_src").upsert({ id, url, until: new Date(until).toISOString() }); }
      return url;
    };
    const hs = req.headers.get("x-push-secret");
    if (hs) {   // 점검용: 방송마다 주소를 받아 정말 열리는지 확인
      const { data: cfg } = await admin.from("push_config").select("hook_secret").eq("id", 1).single(); if (!cfg || hs !== cfg.hook_secret) return json({ off: "forbidden" }, 403);
      if (Array.isArray(body.now)) { const t = Date.now(), o = await nowOf(admin, body.now, () => true); return json({ ms: Date.now() - t, now: o }); }
      const ids: string[] = Array.isArray(body.ids) ? body.ids : ST.filter((x) => !body.grp || x[3] === body.grp).map((x) => x[0]), out: Record<string, string> = {}, todo = [...ids];
      await Promise.all(Array.from({ length: 8 }, async () => { for (let id; (id = todo.shift()); ) { try { const u = await open(id, !!body.fresh); if (!u) { out[id] = "주소 없음"; continue; }
        const r = await fetch(u, { signal: AbortSignal.timeout(8000) }), ct = r.headers.get("content-type") || "", cors = r.headers.get("access-control-allow-origin") || "-"; let h = ""; if (/m3u8|mpegurl/i.test(u + ct)) h = (await r.text()).slice(0, 7); else await r.body?.cancel(); out[id] = `${r.status} ${h || ct} cors:${cors}`; } catch (e) { out[id] = String((e as Error).message || e).slice(0, 80); } } }));
      return json({ n: ids.length, bad: Object.fromEntries(Object.entries(out).filter(([, v]) => !/^200 /.test(v) || (/mpegurl|m3u8/i.test(v)))), out: body.all ? out : undefined });
    }
    if (!((body.op === "url" || body.op === "now") && await passOk(body.pass))) {
    const { data: u } = await createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } }).auth.getUser();
    if (!u?.user?.id) return json({ off: "auth" }, 401);
    }
    if (Date.now() - sw.at > 60e3) { const { data } = await admin.from("radio_groups").select("grp").eq("on_air", true); if (data) sw = { at: Date.now(), on: new Set(data.map((x: any) => x.grp)) }; }
    if (body.op === "now") return json({ now: await nowOf(admin, Array.isArray(body.keys) ? body.keys.slice(0, 40) : [], (id) => { const s = ST.find((x) => x[0] === id); return !!s && sw.on.has(s[3]); }) });
    if (body.op === "url") {
      const s = ST.find((x) => x[0] === String(body.id || "")); if (!s || !sw.on.has(s[3])) return json({ off: "closed" });
      try { const url = await open(s[0], body.fresh === true); return url ? json({ url }) : json({ off: "none" }); } catch (e) { console.error("gia-radio", s[0], String((e as Error).message)); return json({ off: "none" }); }
    }
    return json({ items: ST.filter((x) => sw.on.has(x[3])).map((x) => x.slice(0, 5)), pass: await newPass() });
  } catch (e) { console.error("gia-radio", String((e as Error)?.name || e)); return json({ off: "error" }); }
});
