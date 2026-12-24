// 지금 나오는 것: 방송사 채널은 편성표의 프로그램, BBC는 BBC 편성, 그 밖의 방송은 방송이 스스로 보내는 곡 이름(ICY)
// 한 번 알아본 것은 radio_now 에 잠깐 담아 두고 같이 씀 → 사람이 많아도 방송국에 묻는 횟수는 늘지 않음
// deno-lint-ignore-file no-explicit-any
import { getNowPlaying, META } from "./now_lib.js";
import { CUR } from "./cur.ts";

const UA = { "user-agent": "GiaRadio/1.0 (+https://giafamilysns.com)" };
export type Now = { t: string; k: "p" | "s"; e?: string } | null;   // p 프로그램 · s 곡, e 끝나는 때 HH:MM
const BBC: Record<string, string> = { "bbc-radio-1": "bbc_radio_one", "bbc-radio-2": "bbc_radio_two", "bbc-radio-3": "bbc_radio_three", "bbc-radio-4": "bbc_radio_fourfm", "bbc-5-live": "bbc_radio_five_live", "bbc-6-music": "bbc_6music", "bbc-world": "bbc_world_service" };
const kst = (t: number) => new Date(t + 9 * 3600e3).toISOString().slice(11, 16), tidy = (s: unknown, n = 60) => String(s ?? "").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, n);

async function bbc(id: string): Promise<Now> {
  const r = await fetch(`https://ess.api.bbci.co.uk/schedules?serviceId=${BBC[id]}`, { headers: UA, signal: AbortSignal.timeout(6000) }); if (!r.ok) { await r.body?.cancel(); throw new Error("bbc " + r.status); }
  const j: any = await r.json(), n = Date.now(), x = (j.items || []).find((i: any) => Date.parse(i.published_time?.start) <= n && n < Date.parse(i.published_time?.end)); if (!x) return null;
  const t = tidy(x.brand?.title || x.series?.title || x.episode?.title); return t ? { t, k: "p", e: kst(Date.parse(x.published_time.end)) } : null;
}
// 방송 소리에 섞여 오는 곡 이름 한 번만 읽고 끊음
export async function icy(url: string): Promise<Now> {
  if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?\//i.test(url)) return null;
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 6000);
  try {
    const r = await fetch(url, { headers: { ...UA, "Icy-MetaData": "1" }, signal: ac.signal, redirect: "follow" }), gap = Number(r.headers.get("icy-metaint")); if (!r.ok || !r.body || !(gap > 0 && gap <= 131072)) { ac.abort(); return null; }
    const rd = r.body.getReader(), parts: Uint8Array[] = []; let n = 0, need = gap + 1, len = -1;
    while (n < need) { const { value, done } = await rd.read(); if (done || !value) break; parts.push(value); n += value.length;
      if (len < 0 && n > gap) { const all = join(parts, n); len = all[gap] * 16; need = gap + 1 + len; if (!len) break; } }
    ac.abort(); if (len <= 0 || n < need) return null;
    const b = join(parts, n).slice(gap + 1, gap + 1 + len); let s = new TextDecoder("utf-8", { fatal: false }).decode(b); if (s.includes("\ufffd")) s = new TextDecoder("euc-kr", { fatal: false }).decode(b);
    const t = tidy((/StreamTitle='(.*?)';/.exec(s.replace(/\0+$/, "")) || /StreamTitle='(.*)'/.exec(s) || [])[1], 90).replace(/^[-–\s]+|[-–\s]+$/g, "");
    return t.length > 2 && !/^(?:unknown|advert|spot|n\/a|untitled|https?:)/i.test(t) && !/text="|song_spot|adw_ad/i.test(t) ? { t, k: "s" } : null;
  } catch (_) { return null; } finally { clearTimeout(tm); try { ac.abort(); } catch (_) { /* 끊음 */ } }
}
const join = (p: Uint8Array[], n: number) => { const o = new Uint8Array(n); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
async function rbUrls(ids: string[]): Promise<Record<string, string>> {
  for (const h of ["de1", "fi1"]) { try { const r = await fetch(`https://${h}.api.radio-browser.info/json/stations/byuuid?uuids=${ids.join(",")}`, { headers: UA, signal: AbortSignal.timeout(6000) }); if (!r.ok) { await r.body?.cancel(); continue; } return Object.fromEntries((await r.json()).map((s: any) => [s.stationuuid, String(s.url_resolved || "")])); } catch (_) { /* 다음 서버 */ } }
  return {};
}
/** keys: 'gia:kbs-2fm' · 'rb:<uuid>' · 추천 방송 주소. on: 켜 둔 방송인지 */
export async function nowOf(admin: any, keys: string[], on: (id: string) => boolean): Promise<Record<string, Now>> {
  const ks = [...new Set(keys.map(String))].filter((k) => k.startsWith("gia:") ? on(k.slice(4)) : /^rb:[0-9a-f-]{36}$/.test(k) || CUR.includes(k)).slice(0, 40), out: Record<string, Now> = {}, n = Date.now(); if (!ks.length) return out;
  const { data } = await admin.from("radio_now").select("k, v, until").in("k", ks); for (const r of data || []) if (Date.parse(r.until) > n) out[r.k] = r.v;
  const miss = ks.filter((k) => !(k in out)); if (!miss.length) return out;
  const rb = miss.filter((k) => k.startsWith("rb:")), urls = rb.length ? await rbUrls(rb.map((k) => k.slice(3))) : {}, save: { k: string; v: Now; until: string }[] = [], todo = [...miss], stop = n + 9000;
  await Promise.all(Array.from({ length: 10 }, async () => { for (let k; (k = todo.shift()) && Date.now() < stop; ) {
    let v: Now = null, keep = 60;
    try {
      if (k.startsWith("gia:")) { const id = k.slice(4);
        if (BBC[id]) { v = await bbc(id); keep = 240; }
        else if ((META as any)[id]) { const p = (await getNowPlaying((META as any)[id])).program as any; if (p?.title) { v = { t: tidy(p.title), k: "p", ...(p.end ? { e: p.end } : {}) }; keep = Math.max(30, Math.min(300, p.secondsLeft ?? 180)); } else keep = 180; }
        else keep = 3600; }
      else { v = await icy(k.startsWith("rb:") ? urls[k.slice(3)] || "" : k); keep = v ? 45 : 900; }   // 곡 이름을 안 보내는 방송은 15분 뒤에 다시 봄
    } catch (e) { console.warn("now", k.slice(0, 40), String((e as Error).message).slice(0, 80)); keep = 180; }
    out[k] = v; save.push({ k, v, until: new Date(Date.now() + keep * 1000).toISOString() });
  } }));
  if (save.length) await admin.from("radio_now").upsert(save);
  return out;
}
