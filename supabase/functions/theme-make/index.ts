// 나모 앨범 테마: 매달 말, 다음 달 테마 10개를 만들어 넣음 (DB의 gia-theme-make 가 하루 한 번 깨우고, 모자랄 때만 일함)
// - AI는 '조리법'(색·무늬·그림 이름·이모티콘 번호)만 고름. 그림 코드나 사진·가족 자료는 오가지 않음
// - 시즌(새해·설날·벚꽃·추석 …)의 이름과 날짜는 여기 달력이 정함. AI가 날짜를 짓지 않음
import { createClient } from "npm:@supabase/supabase-js@2";
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const BASES = ["bubble", "night", "card", "arch", "tag", "mag", "diary", "wall", "film"], FONTS = ["jua", "gowun", "gaegu", "pen", "sans"], PT = ["none", "dots", "stripe", "check", "grid", "heart", "star", "speckle", "wave", "rib"], AT = ["scatter", "corner", "top", "bottom", "rain"], RAD = ["round", "soft", "square"];
const SHAPE = ["snow", "star", "sparkle", "heart", "flower", "petal", "leaf", "maple", "ginkgo", "bubble", "drop", "cloud", "dot", "confetti", "balloon", "tree"];
const STK: Record<number, string> = { 101: "까꿍", 102: "최고", 103: "헉", 104: "사랑해", 105: "맘마 줘", 107: "목욕 중", 108: "쌔근쌔근 잠", 109: "뽀뽀", 110: "출동(망토)", 111: "고마워요(꽃다발)", 113: "ㅋㅋㅋ", 114: "두근두근", 116: "오케이", 117: "찰칵(카메라)", 118: "어디야(돋보기)", 119: "힘내(응원)", 120: "축하해(케이크)", 122: "안아 줘", 123: "쉿", 124: "놀자(목마)", 125: "짝(하이파이브)", 126: "토닥토닥", 127: "같이 가자(자동차)", 128: "여보세요" };
// 설날·추석 (한국 기준 양력 날짜)
const SEOL = ["2027-02-07", "2028-01-27", "2029-02-13", "2030-02-03", "2031-01-23", "2032-02-11", "2033-01-31", "2034-02-19", "2035-02-08", "2036-01-28"], CHU = ["2027-09-15", "2028-10-03", "2029-09-22", "2030-09-12", "2031-10-01", "2032-09-19", "2033-09-08", "2034-09-27", "2035-09-16", "2036-10-04"];
const add = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10), near = (l: string[], ym: string) => l.filter((d) => d >= ym).map((d) => [add(d, -9), add(d, 2)]);
type Ev = { n: string; w: string[][]; hint: string };
function events(ym: string): Ev[] {
  const m = +ym.slice(5), F: Record<number, Ev[]> = {
    1: [{ n: "새해", w: [["12-29", "01-07"]], hint: "해돋이, 복주머니, 새해 인사" }, { n: "겨울 놀이", w: [["01-08", "01-31"]], hint: "눈사람, 눈송이, 털장갑" }],
    2: [{ n: "밸런타인", w: [["02-08", "02-14"]], hint: "하트, 초콜릿, 사랑 고백" }], 3: [{ n: "봄맞이", w: [["03-01", "03-21"]], hint: "새싹, 나비, 병아리" }], 4: [{ n: "벚꽃", w: [["03-22", "04-15"]], hint: "벚꽃잎, 봄 소풍" }],
    5: [{ n: "어린이날", w: [["04-28", "05-05"]], hint: "풍선, 장난감, 놀이공원" }, { n: "어버이날", w: [["05-06", "05-09"]], hint: "카네이션, 고마운 마음" }], 6: [{ n: "초여름 비", w: [["06-10", "07-05"]], hint: "수국, 우산, 물방울, 개구리" }], 7: [{ n: "여름 바다", w: [["07-08", "08-05"]], hint: "파도, 조개, 고래" }], 8: [{ n: "한여름 밤", w: [["08-06", "08-28"]], hint: "수박, 별, 반딧불" }],
    9: [{ n: "가을 하늘", w: [["09-03", "09-30"]], hint: "코스모스, 잠자리, 높은 하늘" }], 10: [{ n: "단풍", w: [["10-08", "11-08"]], hint: "단풍잎, 은행잎, 도토리" }, { n: "할로윈", w: [["10-23", "10-31"]], hint: "호박, 귀여운 유령, 사탕" }], 11: [{ n: "첫눈 기다리는 날", w: [["11-09", "11-30"]], hint: "낙엽, 첫눈, 따뜻한 코코아" }], 12: [{ n: "크리스마스", w: [["12-13", "12-26"]], hint: "트리, 선물, 산타 모자" }, { n: "연말", w: [["12-27", "12-31"]], hint: "불꽃놀이, 한 해 마무리" }],
  };
  const out = [...(F[m] || [])]; if (SEOL.some((d) => d.startsWith(ym))) out.unshift({ n: "설날", w: near(SEOL, ym), hint: "한복, 복주머니, 연, 떡국. 고운 전통 색" }); if (CHU.some((d) => d.startsWith(ym))) out.unshift({ n: "추석", w: near(CHU, ym), hint: "보름달, 송편, 감, 억새. 고운 전통 색" }); return out;
}
const obj = (p: Record<string, unknown>) => ({ type: "object", properties: p, required: Object.keys(p), additionalProperties: false }), S = (d: string) => ({ type: "string", description: d });
const SCHEMA = obj({ themes: { type: "array", description: "부탁한 칸 수만큼, 칸 번호 차례대로", items: obj({ no: { type: "integer" }, n: S("테마 이름. 한국어 8자 안, 다정하고 그림이 떠오르게"), bg: { type: "array", description: "바탕색 1~3개(위에서 아래로 번짐). #RRGGBB. 서로 비슷한 밝기", items: { type: "string" } }, pal: { type: "array", description: "꾸밈 색 3~5개 #RRGGBB. 첫 번째가 대표 색", items: { type: "string" } }, accent: S("날짜·제목 글자 색 #RRGGBB. 바탕에서 또렷하게"), ink: S("본문 글자 색 #RRGGBB. 바탕에서 아주 또렷하게"), pk: { type: "string", enum: PT }, pc: S("무늬 색 #RRGGBB. 바탕과 살짝만 다르게"),
  m: { type: "array", description: "바탕에 놓을 그림 2~3가지", items: obj({ e: S("그림 이름(" + SHAPE.join(", ") + ") 가운데 하나, 또는 이모지 한 글자"), c: S("그림 색 #RRGGBB (이모지면 아무 색)"), s: { type: "integer", description: "크기 30~140" }, n: { type: "integer", description: "개수 3~40" }, at: { type: "string", enum: AT } }) }, f: { type: "string", enum: FONTS }, r: { type: "string", enum: RAD }, st: { type: "array", description: "어울리는 이모티콘 번호 5개", items: { type: "integer" } }, o: S("사진 모서리에 붙일 이모지 한 글자. 안 어울리면 빈 글"), hi: S("표지 인사말 14자 안. 한국어나 쉬운 영어"), end: S("마지막 쪽 제목 10자 안. 예: 봄날의 하루하루") }) } });
const SYSTEM = `너는 아기 사진 앨범(A4)의 디자이너야. 부모가 인쇄해서 간직하고 싶을 만큼 예쁘고 서로 전혀 다른 테마를 만들어.

색
- 한 테마 안에서는 색이 서로 어울리게. 바탕은 사진을 살리는 차분한 색, 꾸밈 색은 그보다 또렷한 색. 형광색이나 탁한 색은 쓰지 마.
- 테마끼리는 대표 색이 겹치지 않게: 분홍, 하늘, 초록, 노랑, 보라, 갈색, 남색, 주황 등 고르게.
- '어두움'이라고 적힌 칸만 바탕을 어두운 색으로, 나머지는 모두 밝은 색으로.
그림
- scatter 온통 흩뿌림(크기 30~70, 10~26개), rain 작게 많이(20~44, 30~40개), corner 두 구석에 모음(90~140, 5~7개), top 위에 줄로 매닮(70~96, 7~11개), bottom 아래에 줄 세움(90~140, 5~8개).
- 한 테마에 같은 자리(at)를 두 번 쓰지 마. 이모지는 흔하고 귀여운 것 하나만(네모난 풍경 그림 말고 물건·동물·꽃·음식처럼 모양이 또렷한 것). 사람 얼굴, 술, 담배, 무기, 종교 상징, 국기, 상표, 유명 캐릭터는 안 돼.
말
- 이름·인사말·제목에 아기 이름, 나이, 건강 이야기, 날짜는 쓰지 마.
- '시즌'이 적힌 칸은 그 시즌이 한눈에 느껴지게 만들어. 나머지 칸은 그 달의 계절과 어울리되 시즌 행사 이야기는 하지 말고, 숲·장난감·빵집·우주·동물 친구·비 오는 날·이불 속·과일 가게·기차 여행처럼 소재를 저마다 다르게 해.
틀(칸마다 정해져 있음): bubble 말풍선, night 위에 큰 날짜와 얇은 테두리, card 폴라로이드, arch 아치 창문, tag 알약 모양 이름표와 이모티콘, mag 잡지, diary 그림일기, wall 액자, film 필름. 틀에 어울리는 색과 글꼴을 골라(jua 동글동글, gowun 단정한 바탕체, gaegu 아이 손글씨, pen 펜글씨, sans 또렷한 고딕).
이모티콘 번호: ${Object.entries(STK).map(([k, v]) => `${k} ${v}`).join(", ")}`;
const HEX = /^#[0-9a-fA-F]{6}$/, EMO = /^\p{Extended_Pictographic}/u, SCENE = /[\u{1F303}-\u{1F307}\u{1F309}\u{1F30C}\u{1F391}\u{1F3D9}\u{1F3DE}\u{1F5BC}\u{1F5FE}\u{1F3B4}]/u, emo = (e: string) => EMO.test(e) && !SCENE.test(e) && [...e].length <= 7, cut = (s: unknown, n: number) => [...String(s ?? "").replace(/[\u0000-\u001f<>"“”]/g, " ").replace(/\s+/g, " ").trim()].slice(0, n).join("");
const lum = (c: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
type Slot = { no: number; b: string; dark: boolean; ev: Ev | null };
// AI가 준 것을 확인하고 앱이 읽는 모양으로. 못 쓰면 까닭을 돌려줌
function clean(t: any, s: Slot, used: Set<string>): { d?: unknown; why?: string } {
  const n = cut(t.n, 12), bg = (t.bg || []).filter((c: string) => HEX.test(c)).slice(0, 3), pal = (t.pal || []).filter((c: string) => HEX.test(c)).slice(0, 5); if (!n || used.has(n)) return { why: "name" }; if (!bg.length || pal.length < 2) return { why: "color" };
  const L = bg.reduce((a: number, c: string) => a + lum(c), 0) / bg.length; if (s.dark ? L > 0.2 : L < 0.35) return { why: "light" };
  const m = (t.m || []).filter((q: any) => q && (SHAPE.includes(q.e) || emo(String(q.e || ""))) && AT.includes(q.at)).filter((q: any, i: number, a: any[]) => a.findIndex((z) => z.at === q.at) === i).slice(0, 3).map((q: any) => ({ e: q.e, s: Math.min(150, Math.max(24, +q.s || 70)), n: Math.min(44, Math.max(3, +q.n || 8)), at: q.at, ...(HEX.test(q.c) ? { c: q.c } : {}) })); if (!m.length) return { why: "mark" };
  const st = [...new Set((t.st || []).map(Number).filter((x: number) => STK[x]))].slice(0, 6), o = emo(String(t.o || "")) ? t.o : "";
  return { d: { n, b: s.b, f: FONTS.includes(t.f) ? t.f : "jua", bg, pal, pt: { k: PT.includes(t.pk) ? t.pk : "none", ...(HEX.test(t.pc) ? { c: t.pc } : {}) }, c: { ...(HEX.test(t.accent) ? { accent: t.accent } : {}), ...(HEX.test(t.ink) ? { ink: t.ink } : {}) }, m, r: RAD.includes(t.r) ? t.r : "round", st, ...(o ? { o } : {}), hi: cut(t.hi, 16), end: cut(t.end, 12) } };
}
Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { data: cfg } = await sb.from("push_config").select("hook_secret").eq("id", 1).single(); if (!cfg || req.headers.get("x-push-secret") !== cfg.hook_secret) return json({ error: "forbidden" }, 403);
  const KEY = Deno.env.get("ANTHROPIC_API_KEY") || ""; if (!KEY) return json({ skipped: "nokey" });
  const body = await req.json().catch(() => ({})), ym = String(body.month || ""); if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(ym)) return json({ error: "month" }, 400);
  const { data: c } = await sb.from("ai_chat_config").select("album_model, album_in, album_out").eq("id", 1).single(), { data: have } = await sb.from("album_themes").select("k, month, d").order("created_at", { ascending: false }).limit(60);
  const mine = (have || []).filter((x: any) => x.month === ym), used = new Set<string>((have || []).map((x: any) => x.d?.n)), done = new Set(mine.map((x: any) => +String(x.k).split("-").pop()!)), mi = (+ym.slice(0, 4)) * 12 + +ym.slice(5), evs = events(ym);
  const slots: Slot[] = Array.from({ length: 10 }, (_, i) => ({ no: i + 1, b: BASES[(mi * 10 + i) % 9], dark: i === 4 || i === 8, ev: evs[i] || null })).filter((s) => !done.has(s.no)); let left = slots, tin = 0, tout = 0; const bad: string[] = [], t0 = Date.now(); let n = 0;
  for (let round = 0; round < 3 && left.length && Date.now() - t0 < 75_000; round++) {
    const ask = `${ym.slice(0, 4)}년 ${+ym.slice(5)}월에 새로 나올 테마야. 아래 칸마다 하나씩, 모두 ${left.length}개를 만들어 줘.\n${left.map((s) => `- 칸 ${s.no}: 틀 ${s.b}${s.dark ? ", 어두움" : ""}${s.ev ? `, 시즌 "${s.ev.n}" (${s.ev.hint})` : ""}`).join("\n")}\n\n이미 있는 이름이라 쓰면 안 되는 것: ${["폴라로이드", "구름 하늘", "필름", "잡지", "꽃밭", "그림일기", "사탕 가게", "미술관", "달밤", "크리스마스", ...used].filter(Boolean).join(", ")}`;
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model: c!.album_model, max_tokens: 12000, system: SYSTEM, output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } }, messages: [{ role: "user", content: ask }] }), signal: AbortSignal.timeout(120_000) }).catch((e) => { bad.push(String(e?.name || e)); return null; });
    if (!r) break; const d: any = await r.json().catch(() => null); if (!r.ok || !d) { bad.push(`api_${r.status} ${String(d?.error?.message || "").slice(0, 160)}`); break; }
    tin += d.usage?.input_tokens || 0; tout += d.usage?.output_tokens || 0; let l: any[] = []; try { l = JSON.parse((d.content || []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("")).themes || []; } catch (_) { bad.push("json"); }
    const items: unknown[] = [], ok = new Set<number>(); for (const t of l) { const s = left.find((x) => x.no === t?.no); if (!s || ok.has(s.no)) continue; const x = clean(t, s, used); if (!x.d) { bad.push(`${s.no}:${x.why}`); continue; } ok.add(s.no); used.add((x.d as any).n); items.push({ k: `${ym}-${s.no}`, d: x.d, w: s.ev ? s.ev.w : null }); }
    if (items.length && !body.dry) { const { error } = await sb.rpc("theme_put", { p_month: ym, p_items: items }); if (error) { bad.push(error.message); break; } } n += items.length; left = left.filter((s) => !ok.has(s.no)); if (body.dry) return json({ items, bad, tin, tout });
  }
  const cost = (tin * Number(c!.album_in) + tout * Number(c!.album_out)) / 1e6; if (tin) await sb.rpc("theme_cost", { p_model: c!.album_model, p_in: tin, p_out: tout, p_cost: cost }); console.log("theme-make", JSON.stringify({ ym, n, left: left.length, bad, tin, tout, cost })); return json({ ym, n, left: left.length, bad, tin, tout, cost });
});
