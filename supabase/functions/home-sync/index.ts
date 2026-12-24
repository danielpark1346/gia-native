// 청약·분양 공고 받아 오기 (하루 한 번, DB의 gia-home-sync 가 깨움)
// - LH 분양임대공고문 조회(공공분양 05 · 임대 06 · 신혼희망타운 39)
// - 한국부동산원 청약홈 분양정보(아파트 상세 + 주택형별 신혼부부 특별공급 세대수). 활용신청 전이면 이쪽만 건너뜀
// 두 곳은 따로 처리함: 한쪽이 안 되면 그쪽 자료는 그대로 두고 다른 쪽만 새로 넣음. 목록에서 빠진 것은 지우지 않고 gone 표시.
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const SHORT: [RegExp, string][] = [[/전남광주/, "전남"], [/^서울/, "서울"], [/^부산/, "부산"], [/^대구/, "대구"], [/^인천/, "인천"], [/^광주/, "광주"], [/^대전/, "대전"], [/^울산/, "울산"], [/^세종/, "세종"], [/^경기/, "경기"], [/^강원/, "강원"],
  [/^(충청북|충북)/, "충북"], [/^(충청남|충남)/, "충남"], [/^(전북|전라북)/, "전북"], [/^(전남|전라남)/, "전남"], [/^(경상북|경북)/, "경북"], [/^(경상남|경남)/, "경남"], [/^제주/, "제주"]];
const region = (s: unknown) => { const t = String(s ?? "").trim(); for (const [rx, v] of SHORT) if (rx.test(t)) return v; return "전국"; };
const day = (v: unknown) => { const m = String(v ?? "").match(/^(\d{4})[.\-]?(\d{2})[.\-]?(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
const cut = (v: unknown, n: number) => { const s = String(v ?? "").replace(/\s+/g, " ").trim(); return s ? s.slice(0, n) : null; };
const https = (v: unknown) => { const s = String(v ?? "").trim(); return /^https:\/\//.test(s) ? s.slice(0, 400) : null; };

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await sb.from("push_config").select("hook_secret").eq("id", 1).single();
  if (!cfg || req.headers.get("x-push-secret") !== cfg.hook_secret) return json({ error: "forbidden" }, 403);
  const raw = (Deno.env.get("DATA_GO_KR_KEY") || "").trim();
  if (!raw) return json({ skipped: "no_key" });
  const key = raw.includes("%") ? raw : encodeURIComponent(raw);
  const hide = (s: string) => s.split(raw).join("***").split(key).join("***").slice(0, 160);
  const now = new Date().toISOString(), kst = (n: number) => new Date(Date.now() + 324e5 + n * 864e5).toISOString().slice(0, 10), today = kst(0);
  const get = async (u: string) => {
    let err = "";
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); const t = await r.text(); if (r.ok) return JSON.parse(t); err = `http ${r.status} ${t}`; if (r.status === 401 || r.status === 403) break; }
      catch (e) { err = String(e); }
      await new Promise((ok) => setTimeout(ok, 1200));
    }
    throw new Error(hide(err));
  };
  const save = async (src: string, rows: any[]) => {
    for (let i = 0; i < rows.length; i += 200) { const { error } = await sb.from("home_notices").upsert(rows.slice(i, i + 200), { onConflict: "id" }); if (error) throw new Error("upsert " + error.message); }
    const { error } = await sb.from("home_notices").update({ gone: true }).eq("src", src).lt("seen_at", now).eq("gone", false); if (error) throw new Error("gone " + error.message);
    return rows.length;
  };
  const out: Record<string, unknown> = {};

  // ① LH
  try {
    const m = new Map<string, any>();
    for (const tp of ["39", "05", "06"]) {
      for (let page = 1; page <= 10; page++) {
        const j = await get(`https://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1?PG_SZ=100&PAGE=${page}&UPP_AIS_TP_CD=${tp}&PAN_ST_DT=${kst(-120).replaceAll("-", "")}&PAN_ED_DT=${today.replaceAll("-", "")}&ServiceKey=${key}`);
        const block = (Array.isArray(j) ? j : []).find((x: any) => Array.isArray(x?.dsList));
        if (!block) throw new Error("lh shape");
        const list: any[] = block.dsList;
        for (const x of list) {
          const name = cut(x.PAN_NM, 160), close = day(x.CLSG_DT); if (!name || !close || !x.PAN_ID || close < today || /마감/.test(String(x.PAN_SS || ""))) continue;
          const kind = cut(x.AIS_TP_CD_NM, 60);
          // 같은 공고의 정정공고가 따로 올라옴 → 이름(머리표 뺀 것)이 같으면 나중 것 하나만
          const k = name.replace(/^\s*(?:\[[^\]]*\]\s*)+/, "").replace(/\s/g, "") + "|" + region(x.CNP_CD_NM), had = m.get(k), row = { id: "lh:" + x.PAN_ID, src: "lh", name: name.replace(/^\s*(?:\[[^\]]*\]\s*)+/, ""), kind, region: region(x.CNP_CD_NM), addr: cut(x.CNP_CD_NM, 60), url: https(x.DTL_URL_MOB) || https(x.DTL_URL),
            notice_on: day(x.PAN_NT_ST_DT), open_on: null, close_on: close, sp_from: null, sp_to: null, wed_n: null, wed: tp === "39" || /신혼|신생아/.test(name + " " + (kind || "")), seen_at: now, gone: false };
          if (!had || String(row.notice_on) >= String(had.notice_on)) m.set(k, row);
        }
        if (list.length < 100) break;
      }
    }
    out.lh = await save("lh", [...m.values()]);
  } catch (e) { out.lh_err = hide(String((e as Error).message || e)); }

  // ② 청약홈
  try {
    const base = "https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/", c = (f: string, op: string, v: string) => `&cond%5B${f}%3A%3A${op}%5D=${encodeURIComponent(v)}`;
    const all: any[] = [];
    for (let page = 1; page <= 10; page++) {
      const j = await get(`${base}getAPTLttotPblancDetail?page=${page}&perPage=100&returnType=JSON${c("RCRIT_PBLANC_DE", "GTE", kst(-60))}&serviceKey=${key}`);
      const d: any[] = Array.isArray(j?.data) ? j.data : []; all.push(...d); if (d.length < 100) break;
    }
    const open = all.filter((x) => { const e = day(x.RCEPT_ENDDE); return x.HOUSE_NM && x.PBLANC_NO && e && e >= today; }).slice(0, 150);
    const rows: any[] = [];
    for (let i = 0; i < open.length; i += 6) {   // 주택형별에서 신혼부부 특별공급 세대수를 더함
      rows.push(...await Promise.all(open.slice(i, i + 6).map(async (x) => {
        let wed_n: number | null = null;
        try { const j = await get(`${base}getAPTLttotPblancMdl?page=1&perPage=100&returnType=JSON${c("HOUSE_MANAGE_NO", "EQ", String(x.HOUSE_MANAGE_NO))}${c("PBLANC_NO", "EQ", String(x.PBLANC_NO))}&serviceKey=${key}`);
          if (Array.isArray(j?.data) && j.data.length) wed_n = j.data.reduce((s: number, t: any) => s + (Number(t.NWWDS_HSHLDCO) || 0), 0); } catch (_) { /* 세대수만 모름 */ }
        return { id: "ah:" + x.PBLANC_NO, src: "ah", name: cut(x.HOUSE_NM, 160), kind: cut(x.HOUSE_DTL_SECD_NM || x.HOUSE_SECD_NM, 60), region: region(x.SUBSCRPT_AREA_CODE_NM), addr: cut(x.HSSPLY_ADRES, 160), url: https(x.PBLANC_URL) || https(x.HMPG_ADRES),
          notice_on: day(x.RCRIT_PBLANC_DE), open_on: day(x.RCEPT_BGNDE), close_on: day(x.RCEPT_ENDDE), sp_from: day(x.SPSPLY_RCEPT_BGNDE), sp_to: day(x.SPSPLY_RCEPT_ENDDE), wed_n, wed: (wed_n || 0) > 0, seen_at: now, gone: false };
      })));
    }
    out.ah = await save("ah", [...new Map(rows.map((r) => [r.id, r])).values()]);
  } catch (e) { out.ah_err = hide(String((e as Error).message || e)); }

  const ok = out.lh !== undefined || out.ah !== undefined;
  await sb.from("gov_sync_log").insert({ ok: false, total: null, kept: Number(out.lh || 0) + Number(out.ah || 0), note: ("home " + JSON.stringify(out)).slice(0, 300) });   // ok=false: 혜택 자료의 '받아온 날짜' 셈에 섞이지 않게
  return json(out, ok ? 200 : 502);
});
