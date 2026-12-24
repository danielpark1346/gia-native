// 혜택 원문(공개된 정부 자료)을 '받는 것 · 조건 · 기한'으로 짧게 정리. 가족 정보는 전혀 보내지 않음.
// - 하루 한 번 새로 바뀐 것만. 한 번 정리한 것은 모든 가족이 같이 씀
// - 원문에 없는 숫자가 들어 있으면 그 칸은 버림(지어낸 금액을 보여주지 않게)
import { createClient } from "npm:@supabase/supabase-js@2";
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const MODEL = "claude-haiku-5-5";
const SYSTEM = `정부·지자체 혜택 안내문을 부모가 한눈에 알아보게 정리해. 원문에 있는 내용만 쓰고, 금액·날짜·횟수는 원문 그대로 옮겨. 모르면 null. 추측 금지.
혜택마다 아래 키를 가진 객체 하나씩, JSON 배열만 출력해(설명·코드블록 금지).
- id: 받은 id 그대로
- get: 무엇을 받는지 한 문장, 45자 안, "~줘요/~받아요/~빌려줘요/~깎아줘요"로 끝냄. 금액이 있으면 꼭 넣고, 지급 방식(현금, 바우처, 물품 등)도 넣어. 아이 순서마다 금액이 다르면 첫째 금액으로 쓰고 per에 모두 적어(per 값은 "30만 원"처럼 금액만). 제도 이름만 되풀이하지 마.
- per: 아이 순서마다 금액이 다를 때만 {"1":"30만 원","2":"50만 원","3":"100만 원"} 꼴. 아니면 null
- won: 첫째 기준으로 받는 돈의 숫자(원 단위 정수). 매달 받으면 한 달 금액. 돈이 아니거나 대출·보험 한도면 null
- monthly: 매달 받으면 true, 아니면 false
- who: 꼭 맞아야 하는 조건, 40자 안(사는 기간, 아이 나이, 소득 등). 그 지역에 사는 것 말고 조건이 없으면 null
- until: 신청 기한, 25자 안(예: "출생신고 후 1년 안"). 언제든 되거나("상시") 없으면 null
- how: 어떻게 신청하는지 그대로 따라 할 수 있게 친절한 "~요" 말로 1~2문장, 90자 안(예: "출생신고를 한 뒤 주민센터에 가거나 정부24에서 신청하면 돼요."). "직접입력" 같은 말은 쓰지 마. 모르면 null
- docs: 가져갈 서류나 준비물, 50자 안. 원문에 없으면 null
- when: 임신 중에만 받을 수 있으면 "임신", 아니면 "모두"
- min_child: 둘째부터만 되면 2, 셋째부터만 되면 3, 아니면 1
- narrow: 장애·저소득(기초·차상위)·한부모·다문화·난임·미숙아·쌍둥이·군인·농어민·특정 직업처럼 일부 가정만 되는 것이면 true, 아니면 false. 소득 기준이 중위소득 150% 이상이면 false`;

const nums = (s: string) => { const out = new Set<number>(); const t = s.replace(/,/g, "");
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(억|천만|백만|만|천|백)?/g)) { const n = +m[1], u = ({ 억: 1e8, 천만: 1e7, 백만: 1e6, 만: 1e4, 천: 1e3, 백: 100 } as any)[m[2] || ""] || 1; out.add(n); out.add(Math.round(n * u)); } return out; };
const okNum = (v: unknown, src: Set<number>) => { const t = String(v ?? "").replace(/,/g, ""); for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(억|천만|백만|만|천|백)?/g)) { const n = +m[1], u = ({ 억: 1e8, 천만: 1e7, 백만: 1e6, 만: 1e4, 천: 1e3, 백: 100 } as any)[m[2] || ""] || 1; if (!(m[2] ? src.has(Math.round(n * u)) : src.has(n))) return false; } return true; };
const str = (v: unknown, n: number, src: Set<number>) => { const s = typeof v === "string" ? v.replace(/\s+/g, " ").replace(/[<>]/g, "").trim() : ""; return s && s.length <= n && okNum(s, src) ? s : null; };

function tidy(x: any, r: any) {
  const src = nums([r.name, r.summary, r.target, r.content, r.period, r.how].join(" ")); src.add(1);
  const per: Record<string, string> = {}; if (x.per && typeof x.per === "object") for (const k of ["1", "2", "3", "4"]) { const v = str(x.per[k], 24, src); if (v) per[k] = v; }
  const won = Number.isInteger(x.won) && x.won >= 1000 && x.won <= 5e7 && src.has(x.won) ? x.won : null;
  return { get: str(x.get, 70, src), per: Object.keys(per).length > 1 ? per : null, won, monthly: x.monthly === true, who: str(x.who, 60, src), until: str(x.until, 40, src), how: str(x.how, 130, src), docs: str(x.docs, 70, src),
    when: x.when === "임신" ? "임신" : "모두", min_child: [2, 3].includes(x.min_child) ? x.min_child : 1, narrow: x.narrow === true };
}
async function ask(key: string, rows: any[]) {
  const input = rows.map((r) => ({ id: r.id, 이름: r.name, 요약: r.summary, 대상: r.target, 내용: r.content, 유형: r.kind, 기한: r.period, 방법: r.how }));
  const post = (h: Record<string, string>) => fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(60000), headers: { ...h, "anthropic-version": "2026-10-21", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 6000, thinking: { type: "disabled" }, system: SYSTEM, messages: [{ role: "user", content: JSON.stringify(input) }] }) });
  let r = await post({ Authorization: `Bearer ${key}` }); if (r.status === 401) { await r.body?.cancel(); r = await post({ "x-api-key": key }); }
  const d: any = await r.json().catch(() => null); if (!r.ok || !d) throw new Error("api_" + r.status);
  const t = (d.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join(""), a = JSON.parse(t.slice(t.indexOf("["), t.lastIndexOf("]") + 1));
  return { list: a as any[], tin: d.usage?.input_tokens || 0, tout: d.usage?.output_tokens || 0 };
}
Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const { data: cfg } = await sb.from("push_config").select("hook_secret").eq("id", 1).single();
    if (!cfg || req.headers.get("x-push-secret") !== cfg.hook_secret) return json({ error: "forbidden" }, 403);
    const key = Deno.env.get("ANTHROPIC_API_KEY") || ""; if (!key) return json({ skipped: "no_key" });
    const { data: todo, error } = await sb.rpc("gov_brief_todo", { p_n: 90 }); if (error) return json({ error: error.message }, 500);
    const rows: any[] = todo || [], groups: any[][] = []; for (let i = 0; i < rows.length; i += 6) groups.push(rows.slice(i, i + 6));
    let done = 0, bad = 0, tin = 0, tout = 0, next = 0; const errs: string[] = [];
    await Promise.all(Array.from({ length: 6 }, async () => { while (next < groups.length) { const g = groups[next++];
      try { const r = await ask(key, g); tin += r.tin; tout += r.tout; const by = new Map(r.list.map((x) => [String(x?.id), x])), out: any[] = [];
        for (const x of g) { const y = by.get(String(x.id)); if (!y) { bad++; continue; } const b = tidy(y, x); if (!b.get) bad++; out.push({ id: x.id, key: x.key, brief: b }); }
        if (out.length) { const { error: e } = await sb.rpc("gov_brief_put", { p_rows: out }); if (e) throw new Error(e.message); done += out.length; } }
      catch (e) { bad += g.length; errs.push(String((e as Error).message).slice(0, 80)); } } }));
    return json({ ok: true, got: rows.length, done, bad, tin, tout, usd: +((tin * 0.1 + tout * 0.5) / 1e6).toFixed(4), errs: errs.slice(0, 5) });
  } catch (e) { return json({ error: String(e).slice(0, 200) }, 500); }
});
