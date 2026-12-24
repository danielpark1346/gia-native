// 은행 상품 공시 받아 오기 (하루 한 번, DB의 gia-fin-sync 가 깨움) — 금융감독원 '금융상품한눈에' 공개 API
// - 전세자금대출 · 주택담보대출 · 적금(아이·출산·신혼 조건이 있는 것 표시). 은행(020000)과 저축은행(030300, 적금만)
// - 공시된 값을 그대로 보여 주기만 함. 추천·가능 여부 판단·신청 연결은 하지 않음
// 상품 종류마다 따로 처리: 한쪽이 안 되면 그쪽 자료는 그대로 둠. 목록에서 빠진 것은 지우지 않고 gone 표시.
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const cut = (v: unknown, n: number) => { const s = String(v ?? "").replace(/\s+/g, " ").trim(); return s ? s.slice(0, n) : null; };
const num = (v: unknown) => { const n = Number(v); return v === null || v === undefined || v === "" || !isFinite(n) || n <= 0 || n > 30 ? null : n; };
const FAMILY = /아이|아기|어린이|자녀|출산|임신|임산부|육아|다둥이|다자녀|신생아|신혼|아동|맘|우리아이|키즈|영유아|미취학/;
const KINDS: [string, string, string[]][] = [["rent", "rentHouseLoanProductsSearch", ["020000"]], ["mortgage", "mortgageLoanProductsSearch", ["020000"]], ["saving", "savingProductsSearch", ["020000", "030300"]]];

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await sb.from("push_config").select("hook_secret").eq("id", 1).single();
  if (!cfg || req.headers.get("x-push-secret") !== cfg.hook_secret) return json({ error: "forbidden" }, 403);
  const names = Object.keys(Deno.env.toObject()).filter((k) => /FIN|FSS/i.test(k)), key = (Deno.env.get("FINLIFE_KEY") || (names[0] && Deno.env.get(names[0])) || "").trim();
  if (!key) return json({ skipped: "no_key", names: Object.keys(Deno.env.toObject()).filter((k) => /KEY|SECRET|TOKEN/i.test(k) && !/SUPABASE/.test(k)) });   // 이름만
  const hide = (s: string) => s.split(key).join("***").slice(0, 160);
  const body = await req.json().catch(() => ({}));
  const get = async (op: string, grp: string, page: number) => {
    let err = "";
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(`https://finlife.fss.or.kr/finlifeapi/${op}.json?auth=${encodeURIComponent(key)}&topFinGrpNo=${grp}&pageNo=${page}`, { signal: AbortSignal.timeout(20000) });
        const t = await r.text(); if (r.ok) { const j = JSON.parse(t)?.result; if (j?.err_cd === "000") return j; throw new Error(`err ${j?.err_cd} ${j?.err_msg}`); } err = `http ${r.status}`; }
      catch (e) { err = String((e as Error).message || e); if (/^err 01/.test(err)) break; }
      await new Promise((ok) => setTimeout(ok, 1200));
    }
    throw new Error(hide(err));
  };
  if (body.probe) { const j = await get(KINDS[Number(body.probe) - 1][1], "020000", 1); return json({ names, max: j.max_page_no, base: (j.baseList || []).slice(0, 2), opt: (j.optionList || []).slice(0, 4) }); }

  const now = new Date().toISOString(), out: Record<string, unknown> = {};
  for (const [kind, op, grps] of KINDS) {
    try {
      const rows = new Map<string, any>();
      for (const grp of grps) for (let page = 1, max = 1; page <= max && page <= 20; page++) {
        const j = await get(op, grp, page); max = Number(j.max_page_no) || 1;
        const opts = new Map<string, any[]>();
        for (const o of j.optionList || []) { const k = o.fin_co_no + "|" + o.fin_prdt_cd; opts.set(k, [...(opts.get(k) || []), o]); }
        for (const b of j.baseList || []) {
          const o = opts.get(b.fin_co_no + "|" + b.fin_prdt_cd) || [], id = `${kind}:${b.fin_co_no}:${b.fin_prdt_cd}`.slice(0, 160), name = cut(b.fin_prdt_nm, 120), bank = cut(b.kor_co_nm, 60);
          if (!name || !bank) continue;
          const all = (f: string) => o.map((x) => num(x[f])).filter((x): x is number => x !== null);
          let lo: number | null, hi: number | null, detail: string | null = null, term: number | null = null;
          if (kind === "saving") {
            // 12개월 기준(없으면 가장 짧은 기간): 기본 금리 ~ 우대까지 다 받았을 때
            const terms = [...new Set(o.map((x) => Number(x.save_trm)).filter(Boolean))].sort((a, c) => a - c); term = terms.includes(12) ? 12 : terms[0] ?? null;
            const t = o.filter((x) => Number(x.save_trm) === term), v = (f: string) => t.map((x) => num(x[f])).filter((x): x is number => x !== null);
            lo = v("intr_rate").length ? Math.max(...v("intr_rate")) : null; hi = v("intr_rate2").length ? Math.max(...v("intr_rate2")) : lo; detail = cut(b.join_member, 160);
            if (String(b.join_deny) === "3" && !FAMILY.test(`${name} ${b.join_member}`)) continue;   // 가입 제한 상품(특정 직업·계층)은 뺌
          } else { lo = all("lend_rate_min").length ? Math.min(...all("lend_rate_min")) : null; hi = all("lend_rate_max").length ? Math.max(...all("lend_rate_max")) : null; detail = cut(b.loan_lmt, 160); }
          if (lo === null) continue;
          rows.set(id, { id, kind, bank: bank.replace(/주식회사|\(주\)|㈜/g, "").trim(), name, rate_lo: lo, rate_hi: hi, term, detail, note: kind === "saving" ? cut(b.spcl_cnd, 400) : null, month: cut(b.dcls_month, 6),
            family: kind === "saving" ? FAMILY.test(`${name} ${b.join_member} ${b.spcl_cnd} ${b.etc_note}`) : /신혼|신생아|출산|다자녀/.test(`${name} ${b.loan_lmt}`), family_name: FAMILY.test(name + " " + (kind === "saving" ? b.join_member : "")), seen_at: now, gone: false });
        }
      }
      const list = [...rows.values()]; if (!list.length) throw new Error("empty");
      for (let i = 0; i < list.length; i += 200) { const { error } = await sb.from("fin_products").upsert(list.slice(i, i + 200), { onConflict: "id" }); if (error) throw new Error("upsert " + error.message); }
      const { error } = await sb.from("fin_products").update({ gone: true }).eq("kind", kind).lt("seen_at", now).eq("gone", false); if (error) throw new Error("gone " + error.message);
      out[kind] = list.length;
    } catch (e) { out[kind + "_err"] = hide(String((e as Error).message || e)); }
  }
  await sb.from("gov_sync_log").insert({ ok: false, total: null, kept: KINDS.reduce((s, k) => s + Number(out[k[0]] || 0), 0), note: ("fin " + JSON.stringify(out)).slice(0, 300) });
  return json(out, KINDS.some((k) => out[k[0]]) ? 200 : 502);
});
