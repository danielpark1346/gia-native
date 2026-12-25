/* Gia 서버 감시: Netlify에서 5분마다 돎. DB 서버(Supabase)와 떨어져 있어서 DB가 멈춰도 알릴 수 있음.
   알림은 ntfy 앱으로 (채널 이름은 Netlify 환경변수 NTFY_TOPIC — 이 파일에 적지 않음). 가족 정보는 전혀 안 보냄.
   사진 파일은 절대 받지 않음(살아 있는지만 봄). 빌드: node monitor/build.mjs */
import { getStore } from '@netlify/blobs';
import { decide, grade, verdict } from './core.mjs';
const SB = 'https://xrnlmqfcojiupshfuhdc.supabase.co', KEY = 'sb_publishable_AXQOw9r_tUMBPuqk10EFcw_qNgg24zo';   // 앱에도 들어 있는 공개용 키
const wait = ms => new Promise(r => setTimeout(r, ms));
async function hit(u, o, good) {
  const t = Date.now();
  try { const r = await fetch(u, { ...o, signal: AbortSignal.timeout(5500) }); const b = await r.text(); return { ok: good(r, b), ms: Date.now() - t, b, st: r.status }; }
  catch (e) { return { ok: false, ms: Date.now() - t, b: '', st: String(e && e.name) }; }
}
const PROBE = {
  db: () => hit(SB + '/rest/v1/rpc/health', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: '{}' }, (r, b) => r.ok && /"ok": ?true/.test(b)),
  login: () => hit(SB + '/auth/v1/health', { headers: { apikey: KEY } }, r => r.ok),
  photo: () => hit('https://media.giafamilysns.com/', { method: 'OPTIONS' }, r => r.status < 500),
  site: () => hit('https://giafamilysns.com/ota/version.json', { headers: { 'Cache-Control': 'no-cache' } }, (r, b) => r.ok && /gia-v\d+/.test(b)),
};
async function send(m) {
  const topic = process.env.NTFY_TOPIC; if (!topic) throw new Error('NTFY_TOPIC 없음');
  for (let i = 0; ; i++) {
    let st = 0; try { st = (await fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic, title: m.title, message: m.body, priority: m.pr, ...(m.tag ? { tags: [m.tag] } : {}) }), signal: AbortSignal.timeout(3000) })).status; } catch (_) {}
    if (st >= 200 && st < 300) return; if (i >= 1) throw new Error('알림 실패 ' + st); await wait(400);
  }
}
export default async () => {
  const seen = {}, note = {}; let late = false;
  for (let i = 0; i < 3; i++) {
    const ks = Object.keys(PROBE).filter(k => !i || seen[k][0] !== 'ok'); if (!ks.length) break; if (i) await wait(2000);
    await Promise.all(ks.map(async k => { const r = await PROBE[k](); (seen[k] ||= []).push(grade(r)); (note[k] ||= []).push(`${r.st}/${r.ms}`); if (k === 'db' && r.ok) late = /"push_late": ?true/.test(r.b); }));
  }
  const res = Object.fromEntries(Object.keys(seen).map(k => [k, verdict(seen[k])])); if (res.db === 'ok') res.push = late ? 'slow' : 'ok';
  const store = getStore('gia-watch'); let st = null, lost = false;
  try { st = await store.get('state', { type: 'json' }); } catch (e) { lost = true; console.log('state', String(e)); }
  const { state, out } = decide(lost ? { first: 0, bad: {}, week: null } : st, res, Date.now());
  console.log(JSON.stringify({ res, note, out: out.map(x => x.title), lost }));
  for (const m of out) await send(m);   // 못 보내면 여기서 멈춰 상태를 저장하지 않음 → 5분 뒤 다시 보냄
  if (!lost) await store.setJSON('state', state);
};
export const config = { schedule: '*/5 * * * *' };
