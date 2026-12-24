// 정부·지자체 혜택 받아 오기 (하루 한 번, DB의 gia-gov-sync 가 깨움)
// 공공데이터포털 '행정안전부_대한민국 공공서비스(혜택) 정보' 목록을 끝까지 넘겨 받아,
// 임신·출산·영유아와 관련된 것만 gov_benefits 표에 넣음. 원문에서 빠진 것은 지우지 않고 gone 표시만 함.
// 필요한 비밀값: DATA_GO_KR_KEY (공공데이터포털 일반 인증키). 없으면 아무것도 하지 않고 기록만 남김.
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const API = "https://api.odcloud.kr/api/gov24/v3/serviceList";
const API_COND = "https://api.odcloud.kr/api/gov24/v3/supportConditions";   // 지원조건: 나이 범위(JA0110~JA0111)만 씀
const PER = 500, MAX_PAGES = 60;

// 어느 시기의 혜택인지: 이름·대상·분야에 나오는 낱말로 가림 (지원조건 코드는 대부분 '모두 해당'으로 채워져 있어 쓰지 않음)
const RX = {
  preg: /임신|임산부|임부|산모|난임|태아|산전/,
  birth: /출산|출생|첫만남|산후|신생아|해산|분만/,
  infant: /영아|영유아|유아|기저귀|분유|부모급여|양육수당|가정양육|아동수당|보육료|어린이집|아이돌봄|아이돌보미|육아|예방접종|이유식|돌봄.*영|장난감/,
  wed: /신혼|혼인신고|결혼|예비부부|(?:^|[^일])부부(?!담)/,   // 신혼부부·부부 (주거·결혼 지원 등). '본인일부부담'의 '부부'는 아님
};
const STRONG = /부모급여|아동수당|첫만남|출산지원금|출산장려금|출산축하|산후조리|기저귀|분유|산모.*신생아|양육수당|출생축하/;
const NOT_BABY = /초등|중학|고등|대학|청소년|노인|어르신|경로|65세|HPV|성인|장병|군인|농업인|어업인|소상공인|중소기업|창업|귀농|귀어|노숙|장례|화장장려/;
const YOUTH = /청년/;   // 청년 대상은 아기 혜택에서는 빼고, 신혼부부 혜택에서는 둠(청년·신혼부부 주거 지원처럼 함께 묶인 것이 많음)
// 일부 가정만 해당하는 것(뒤로 보냄) / 아기 키우는 집이면 대부분 해당하는 것(앞으로)
const TARGETED = /장애|입양|건설노동자|건설근로자|공무원|교직원|선원|다문화|한부모|위기|의료급여|예술인|미적용자|보호출산|북한이탈|난청|미숙아|저소득|기초생활|기초수급|차상위|조손|미혼모|미혼부|이주|외국인|보훈|결혼이민|국제결혼|저체중|선천성|희귀|암환자|고위험|난임|유산|사산|다태아|쌍둥이|셋째|넷째|다자녀/;
const COMMON = /부모급여|아동수당|첫만남|산모.{0,3}신생아\s*건강관리|임신.{0,3}출산\s*진료비|출산전후|육아휴직|가정양육수당|양육수당|보육료|아이돌봄|출산\\S{0,4}지원금|양육지원금|출산장려금|출산축하|출생축하|산후조리|영유아\s*건강검진|국가예방접종/;

function classify(r: any) {
  const name = String(r["서비스명"] || ""), field = String(r["서비스분야"] || "");
  const head = name + " " + String(r["서비스목적요약"] || ""), body = String(r["지원대상"] || "") + " " + String(r["지원내용"] || "").slice(0, 300);
  const st: string[] = []; let score = 0;
  for (const k of ["birth", "infant", "preg"] as const) {
    const inHead = RX[k].test(head), inBody = RX[k].test(body);
    if (inHead || (inBody && /임신·출산|보육·교육/.test(field))) { st.push(k); score += inHead ? 3 : 1; }
  }
  const baby = st.length > 0 && !(NOT_BABY.test(name) || YOUTH.test(name)) || (st.length > 0 && /영아|영유아|신생아|임산부|부모급여|아동수당|첫만남/.test(name));
  // 신혼부부·부부: 이름이나 요약에 나올 때만 (본문에만 스치듯 나오는 것은 뺌)
  const wed = RX.wed.test(head) && !/결혼이민|국제결혼|이혼|부부싸움|가정폭력/.test(head) && !NOT_BABY.test(name);
  if (!baby && !wed) return null;
  const stages = baby ? st.slice() : [];
  // 가장 뚜렷한 시기를 맨 앞에
  stages.sort((a, b) => Number(RX[b as keyof typeof RX].test(name)) - Number(RX[a as keyof typeof RX].test(name)));
  if (wed) { stages.push("wed"); score += RX.wed.test(name) ? 3 : 1; }
  if (STRONG.test(head)) score += 5;
  if (COMMON.test(head)) score += 6;
  if (TARGETED.test(name)) score -= 10; else if (TARGETED.test(head)) score -= 5;   // 일부 가정만 해당 → 뒤로
  if (/현금|이용권|바우처/.test(String(r["지원유형"] || ""))) score += 2;
  if (/임신·출산/.test(field)) score += 2;
  if (wed && /주거|주택|전세|월세|대출|이자|특별공급|행복주택|임대/.test(head)) score += 3;
  return { stages, score };
}
const cut = (v: unknown, n: number) => { const s = String(v ?? "").replace(/\s+/g, " ").trim(); return s ? s.slice(0, n) : null; };

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const log = (ok: boolean, total: number | null, kept: number | null, note: string) => sb.from("gov_sync_log").insert({ ok, total, kept, note: note.slice(0, 300) });
  try {
    const { data: cfg } = await sb.from("push_config").select("hook_secret").eq("id", 1).single();
    if (!cfg || req.headers.get("x-push-secret") !== cfg.hook_secret) return json({ error: "forbidden" }, 403);
    const raw = (Deno.env.get("DATA_GO_KR_KEY") || "").trim();
    if (!raw) { await log(false, null, null, "no_key"); return json({ skipped: "no_key" }); }
    const key = raw.includes("%") ? raw : encodeURIComponent(raw);   // 인코딩된 키를 넣었으면 그대로

    const started = new Date().toISOString();
    let total = 0, kept = 0, expect = -1; const rows: any[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      let res: Response | null = null, lastErr = "";
      for (let tryN = 0; tryN < 3 && !res; tryN++) {
        try {
          const r = await fetch(`${API}?page=${page}&perPage=${PER}&returnType=JSON&serviceKey=${key}`, { signal: AbortSignal.timeout(25000) });
          if (r.ok) res = r; else { lastErr = "http " + r.status + " " + (await r.text()).slice(0, 120); if (r.status === 401 || r.status === 403) break; }
        } catch (e) { lastErr = String(e).slice(0, 120); }
        if (!res) await new Promise((ok) => setTimeout(ok, 1500));
      }
      if (!res) { await log(false, total, kept, `page ${page}: ${lastErr}`); return json({ error: lastErr, page }, 502); }
      const j = await res.json();
      const data: any[] = Array.isArray(j?.data) ? j.data : [];
      if (expect < 0) expect = Number(j?.totalCount ?? j?.matchCount ?? 0);
      if (!data.length) break;
      total += data.length;
      for (const r of data) {
        const id = String(r["서비스ID"] || "").trim(); if (!id) continue;
        const c = classify(r); if (!c) continue;
        rows.push({ id, name: cut(r["서비스명"], 200) || id, field: cut(r["서비스분야"], 60), summary: cut(r["서비스목적요약"], 400), target: cut(r["지원대상"], 800),
          content: cut(r["지원내용"], 1200), kind: cut(r["지원유형"], 80), period: cut(r["신청기한"], 300), how: cut(r["신청방법"], 400),
          org: cut(r["소관기관명"], 80), org_type: cut(r["소관기관유형"], 40), url: cut(r["상세조회URL"], 300), src_updated: cut(r["수정일시"], 40),
          stages: c.stages, score: c.score, seen_at: started, gone: false, updated_at: started });
      }
      if (data.length < PER) break;
    }
    // 다 받지 못했으면(중간에 끊김·건수가 크게 모자람) 아무것도 바꾸지 않음
    if (!total || (expect > 0 && total < expect * 0.9)) { await log(false, total, rows.length, `incomplete ${total}/${expect}`); return json({ error: "incomplete", total, expect }, 502); }
    // 나이 조건 (못 받으면 나이 칸은 건드리지 않음 → 예전 값 유지)
    let ages = 0, ageNote = "";
    try {
      const want = new Map(rows.map((r) => [r.id, r]));
      for (let page = 1; page <= MAX_PAGES; page++) {
        const r = await fetch(`${API_COND}?page=${page}&perPage=${PER}&returnType=JSON&serviceKey=${key}`, { signal: AbortSignal.timeout(25000) });
        if (!r.ok) throw new Error("http " + r.status);
        const data: any[] = (await r.json())?.data ?? [];
        if (!data.length) break;
        for (const c of data) {
          const row = want.get(String(c["서비스ID"] || "").trim()); if (!row) continue;
          const lo = Number(c["JA0110"]), hi = Number(c["JA0111"]);
          row.age_min = Number.isFinite(lo) && lo > 0 && lo < 100 ? Math.round(lo) : null;    // 0 = 아래 제한 없음
          row.age_max = Number.isFinite(hi) && hi > 0 && hi < 100 ? Math.round(hi) : null;    // 100 이상 = 위 제한 없음
          ages++;
        }
        if (data.length < PER) break;
      }
      if (ages) for (const r of rows) { if (!("age_min" in r)) { r.age_min = null; r.age_max = null; } }   // 한 번에 넣는 줄은 칸이 같아야 함
    } catch (e) { ageNote = " (나이 조건 못 받음: " + String(e).slice(0, 60) + ")"; for (const r of rows) { delete r.age_min; delete r.age_max; } }
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from("gov_benefits").upsert(rows.slice(i, i + 200), { onConflict: "id" });
      if (error) { await log(false, total, kept, "upsert " + error.message); return json({ error: error.message }, 500); }
      kept += Math.min(200, rows.length - i);
    }
    // 이번 목록에 없던 것은 '빠짐' 표시 (지우지 않음)
    const { error: gErr } = await sb.from("gov_benefits").update({ gone: true }).lt("seen_at", started).eq("gone", false);
    await log(true, total, kept, (gErr ? "gone-mark " + gErr.message : "ok") + ageNote);
    return json({ ok: true, total, kept });
  } catch (e) {
    try { await log(false, null, null, "crash " + String(e)); } catch (_) { /* 기록 실패는 무시 */ }
    return json({ error: String(e) }, 500);
  }
});
