// 나모: 우리 동네 소아과 (국립중앙의료원 전국 병·의원 찾기 + 달빛어린이병원)
// - 사는 곳(ai_prefs 의 시·군·구)으로만 찾음. 위치 권한은 쓰지 않고, 사는 곳 말고는 아무것도 보내지 않음
// - 같은 동네는 하루 한 번만 받아 오고(hosp_cache) 그 뒤로는 저장한 것을 씀
// - 후기·별점은 다루지 않음(네이버 약관). 앱이 네이버 검색으로 연결만 함
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-family-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const API = "https://apis.data.go.kr/B552657/HsptlAsembySearchService/";
const un = (s: string) => s.replace(/^<!\[CDATA\[|\]\]>$/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").trim();
export const parse = (x: string) => [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => Object.fromEntries([...m[1].matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)].map((f) => [f[1], un(f[2])])) as Record<string, string>);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const raw = (Deno.env.get("DATA_GO_KR_KEY") || "").trim(), key = raw.includes("%") ? raw : encodeURIComponent(raw);
  const hide = (s: string) => s.split(raw).join("***").split(key).join("***").slice(0, 300);
  const URL_ = Deno.env.get("SUPABASE_URL")!, admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const get = async (op: string, q: Record<string, string | number>) => {
    let err = "";
    for (let i = 0; i < 2; i++) {
      try { const r = await fetch(`${API}${op}?ServiceKey=${key}&${new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)]))}`, { signal: AbortSignal.timeout(12000) }); const t = await r.text();
        if (r.ok && /<resultCode>0*<\/resultCode>/.test(t)) return t; err = `http ${r.status} ${t}`; } catch (e) { err = String(e); }
    }
    throw new Error(hide(err));
  };
  const hs = req.headers.get("x-push-secret"); let test: { sido: string; sgg: string } | null = null;
  if (hs) {   // 점검용
    const { data: cfg } = await admin.from("push_config").select("hook_secret").eq("id", 1).single();
    if (!cfg || hs !== cfg.hook_secret) return json({ off: "forbidden" }, 403);
    const b = await req.json().catch(() => ({})); const out: Record<string, unknown> = {}; if (b.sido) test = { sido: String(b.sido), sgg: String(b.sgg || ""), on: b.on } as any;
    for (const [n, op, q] of b.probe || []) { try { const t = await get(op, q); const it = parse(t); out[n] = { total: (t.match(/<totalCount>(\d+)/) || [])[1], n: it.length, first: it.slice(0, 2), names: it.slice(0, 12).map((x) => x.dutyName) }; } catch (e) { out[n] = String((e as Error).message); } }
    if (!test) return json(out);
  }
  try {
    if (!raw) return json({ off: "nokey" });
    let p: any = test, on = test ? String((test as any).on || "") : "";
    if (!p) {
    const auth = req.headers.get("Authorization") ?? "", fam = req.headers.get("x-family-id") ?? "";
    const { data: u } = await createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } }).auth.getUser(), uid = u?.user?.id;
    if (!uid) return json({ off: "auth" }, 401);
    if (!/^[0-9a-f-]{36}$/i.test(fam)) return json({ off: "family" }, 400);
    const q = await req.json().catch(() => ({})), SD = /^(?:서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|충청북도|충청남도|전북특별자치도|전라남도|경상북도|경상남도|제주특별자치도)$/;
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(q.on || ""))) on = String(q.on);
    if (SD.test(String(q.sido || "")) && /^[가-힣 ]{2,24}[시군구]$/.test(String(q.sgg || ""))) p = { sido: String(q.sido), sgg: String(q.sgg) };   // 대화에서 말한 다른 동네. 저장하지 않음
    else p = (await admin.from("ai_prefs").select("sido, sgg").eq("user_id", uid).eq("family_id", fam).maybeSingle()).data;
    }
    if (!p?.sido) return json({ off: "region" });
    const sido = String(p.sido), sgg = String(p.sgg || "").startsWith(sido) ? String(p.sgg).slice(sido.length).trim() : String(p.sgg || "").trim();
    if (!sgg && !/^세종/.test(sido)) return json({ off: "sgg", sido });

    // 동네 소아 진료 병원 + 시·도의 달빛어린이병원. 하루에 한 번만 새로 받고, 못 받으면 저장해 둔 것을 씀
    const cached = async (k: string, load: () => Promise<unknown[]>): Promise<{ items: any[]; at: string } | null> => {
      const { data: c } = await admin.from("hosp_cache").select("items, at").eq("key", k).maybeSingle();
      if (c && Date.now() - Date.parse(c.at) < 24 * 3600e3) return c;
      try { const items = await load(), at = new Date().toISOString(); await admin.from("hosp_cache").upsert({ key: k, items, at }); return { items: items as any[], at }; }
      catch (e) { console.error("gia-hosp", String((e as Error).message)); return c || null; }
    };
    const slim = (x: Record<string, string>) => ({ id: x.hpid, name: (x.dutyName || "").slice(0, 60), addr: (x.dutyAddr || "").slice(0, 120), tel: (x.dutyTel1 || "").replace(/[^0-9-]/g, "").slice(0, 16), t: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].filter((n) => x[`dutyTime${n}s`] && x[`dutyTime${n}c`]).map((n) => [n, [x[`dutyTime${n}s`], x[`dutyTime${n}c`]]])) });
    const all = async (op: string, q: Record<string, string>) => { const out: Record<string, string>[] = []; for (let page = 1; page <= 3; page++) { const t = await get(op, { ...q, numOfRows: 300, pageNo: page }), it = parse(t); out.push(...it); if (it.length < 300) break; } return out.filter((x) => x.hpid && x.dutyName).map(slim); };
    const [near, moon] = await Promise.all([cached(`ped|${sido}|${sgg}`, () => all("getHsptlMdcncListInfoInqire", { Q0: sido, ...(sgg ? { Q1: sgg } : {}), QD: "D002" })), cached(`moon|${sido}`, () => all("getBabyListInfoInqire", { Q0: sido }))]);
    if (!near && !moon) return json({ off: "error" });

    // 지금 여는지: 한국 시각. 날짜가 정해진 공휴일만 앎(설·추석 같은 날은 모름 → 앱이 전화로 확인하라고 안내)
    const k = new Date(on ? Date.parse(on + "T00:00:00Z") : Date.now() + 9 * 3600e3), md = `${k.getUTCMonth() + 1}-${k.getUTCDate()}`, hol = ["1-1", "3-1", "5-5", "6-6", "8-15", "10-3", "10-9", "12-25"].includes(md), wd = hol ? 8 : k.getUTCDay() || 7, now = k.getUTCHours() * 60 + k.getUTCMinutes();
    const mins = (v: string) => { const m = /^(\d{2})(\d{2})$/.exec(v); return m ? +m[1] * 60 + +m[2] : null; };
    const show = (m: number) => `${m >= 1440 ? "다음 날 " : ""}${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const today = (x: any) => { const t = (x.t || {})[wd]; if (!t) return { now: false, hours: "", left: 0 }; const a = mins(t[0]); let b = mins(t[1]); if (a === null || b === null) return { now: false, hours: "", left: 0 }; if (b <= a) b += 1440; return { now: !on && now >= a && now < b, hours: b === 1440 ? `${show(a)}~24:00` : `${show(a)}~${show(b)}`, left: on ? b : b - now }; };
    const ids = new Set((moon?.items || []).map((x) => x.id)), kid = (n: string) => /소아|어린이병원|아동병원/.test(n);
    const row = (x: any) => ({ name: x.name, addr: x.addr, tel: x.tel, moon: ids.has(x.id), kid: kid(x.name), ...today(x) });
    const list = (near?.items || []).map(row).filter((x) => x.kid || x.moon).sort((a, b) => +b.now - +a.now || +b.kid - +a.kid || (b.hours ? 1 : 0) - (a.hours ? 1 : 0) || b.left - a.left || a.name.localeCompare(b.name, "ko"));
    const here = new Set((near?.items || []).map((x) => x.id)), far = (moon?.items || []).filter((x) => !here.has(x.id)).map(row).filter((x) => x.now).sort((a, b) => b.left - a.left);
    return json({ region: [sido, sgg].filter(Boolean).join(" "), hol, at: near?.at || moon?.at, now: `${k.getUTCHours()}:${String(k.getUTCMinutes()).padStart(2, "0")}`, items: list.slice(0, 12), total: list.length, open: list.filter((x) => x.now).length, moon: on ? [] : far.slice(0, 3) });
  } catch (e) { console.error("gia-hosp", String((e as Error)?.name || e)); return json({ off: "error" }); }
});
