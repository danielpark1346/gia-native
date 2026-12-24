// 위젯에서 말로 기록: 휴대폰이 글로 바꾼 말을 앱과 같은 규칙(voicelog.js)으로 읽어 기록거리로 만듦.
// - 로그인 대신 위젯 열쇠(widget_token)로 확인. 엄마·아빠만
// - 말한 글은 저장하거나 로그에 남기지 않음. AI를 쓰지 않음
// - 빠진 것이 있으면 되묻고(ask), 평소와 다른 값이면 확인받음(confirm)
import { createClient } from "npm:@supabase/supabase-js@2";
import { joinFollowUp, parseBest, parseVoice } from "https://raw.githubusercontent.com/danielpark1346/gia-native/30abe5158bdbd5ddca42e3a6390647add72d70ea/fn/voicelog-v1.js";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const FOODS = ["쌀미음", "소고기", "닭고기", "애호박", "브로콜리", "단호박", "고구마", "감자", "당근", "양배추", "시금치", "사과", "배", "바나나", "달걀노른자", "두부"];
const isId = (s: unknown) => /^[0-9a-f-]{36}$/i.test(String(s || ""));
const clean = (s: unknown) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);

function doubt(r: any, feeds: any[]) {   // 앱의 voiceCheck 와 같은 기준
  for (const it of r.items) {
    if (it.type === "log" && (it.kind === "formula" || it.kind === "pumped")) {
      if (it.ml == null) return "ml";
      const xs = feeds.filter((l) => (l.kind === "formula" || l.kind === "pumped") && l.ml > 0).slice(0, 9).map((l) => +l.ml).sort((a, b) => a - b), med = xs.length >= 3 ? xs[xs.length >> 1] : null;
      if (med ? it.ml < med * 0.5 || it.ml > med * 2 : it.ml < 10 || it.ml > 350) return med ? `평소(${med}ml쯤)와 많이 달라요` : `${it.ml}ml가 맞나요?`;
    }
    if (it.type === "log" && it.kind === "temp" && (it.val < 35.5 || it.val >= 40)) return `체온 ${it.val}도가 맞나요?`;
  }
  return r.confirm || r.guess ? (r.why || `${r.items[0].when} 기록이 맞나요?`) : "";
}
const row = (it: any) => it.type === "growth" ? { t: "growth", at: it.start, day: it.day, w: it.w, h: it.h, memo: it.memo || null }
  : it.type === "sleepStart" || it.type === "sleepEnd" ? { t: it.type, kind: "sleep", at: it.start }
  : { t: "log", kind: it.kind, at: it.start, end: it.end || null, memo: it.memo || null, left: it.kind === "breast" ? it.L * 60 : null, right: it.kind === "breast" ? it.R * 60 : null,
    ml: ["formula", "pumped", "pump", "solid"].includes(it.kind) ? it.ml ?? null : null, val: it.kind === "temp" ? it.val : null,
    detail: it.kind === "breast" ? it.last || null : it.kind === "diaper" ? it.dia : it.kind === "med" ? it.det || null : it.kind === "solid" ? JSON.stringify({ f: it.foods, u: it.unit, ...(it.react ? { r: it.react } : {}) }) : null };

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ why: "method" }, 405);
  try {
    const b = await req.json().catch(() => ({})), alts = (Array.isArray(b.alts) ? b.alts : [b.text]).map(clean).filter(Boolean).slice(0, 5), prev = clean(b.prev);
    if (!alts.length || !isId(b.id) || !isId(b.baby) || String(b.token || "").length < 40) return json({ ok: false, why: "bad" }, 400);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: c, error } = await db.rpc("widget_say_ctx", { p_token: b.token, p_baby: b.baby });
    if (error || !c) return json({ ok: false, why: "error" });
    if (!c.ok) return json(c);
    const feeds: any[] = c.feeds || [], bot = [...new Set(feeds.filter((l) => l.kind !== "breast").map((l) => l.kind))], all = [...new Set(feeds.map((l) => l.kind))];
    const o = { now: Date.now(), foods: FOODS, bottle: bot.length === 1 ? bot[0] : null, bottleMixed: bot.length > 1, feed: all.length === 1 ? all[0] : null, solidUnit: "ml", sleeping: !!c.sleeping, babies: c.babies || [] };
    const full = alts.map((t) => prev ? joinFollowUp(prev, t) : t);   // 음성 인식이 준 후보 중 빠짐없이 읽히는 첫 문장 → 없으면 규칙에 맞는 첫 문장
    const fine = full.find((t) => { const x: any = parseVoice(t, o); return x.items.length && !x.fails.length && !doubt(x, feeds); });
    const text = fine || (parseBest(full, o) as any).text || full[0];
    const r: any = parseVoice(text, o);
    if (r.fails.length || !r.items.length) return json({ ok: true, did: false, text, ask: r.items.length || prev || !/못 알아들었/.test(r.fails[0] || "") ? r.fails[0] || "" : "", none: !r.items.length && /못 알아들었/.test(r.fails[0] || "못 알아들었") });
    const label = r.items.map((it: any) => `${it.icon} ${it.type === "sleepStart" ? "잠든 시각" : it.type === "sleepEnd" ? "깬 시각" : it.label}`).join(", "), whens = [...new Set(r.items.map((it: any) => it.when))], when = whens.length === 1 ? whens[0] : "";
    const d = doubt(r, feeds);
    if (d === "ml" && !b.sure) return json({ ok: true, did: false, text, ask: "몇 ml 먹었나요?" });
    if (d && d !== "ml" && !b.sure) return json({ ok: true, did: false, text, confirm: d, label, when });
    const { data: p, error: e2 } = await db.rpc("widget_say_put", { p_token: b.token, p_baby: r.babyId || b.baby, p_id: b.id, p_items: r.items.map(row) });
    if (e2 || !p?.ok) return json({ ok: false, why: p?.why || "error" });
    const who = (c.babies || []).length > 1 ? ((c.babies.find((x: any) => x.id === (r.babyId || b.baby)) || {}).names || []).filter(Boolean).pop() || "" : "";
    return json({ ok: true, did: true, label, when, who, baby: r.babyId || b.baby });
  } catch (e) { console.error("widget-voice", String((e as Error)?.name || e)); return json({ ok: false, why: "error" }); }
});
