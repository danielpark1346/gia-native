// 나모가 만드는 그림과 책(PDF). 모두 이 휴대폰 안에서 그리고, 사진과 기록을 밖으로 보내지 않음
const DAY = 864e5, KST = 9 * 3600e3, FONT = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
const C = { bg: '#FBF8F3', card: '#FFFFFF', ink: '#2A2422', mute: '#8A7F78', line: '#E9E1D8', feed: '#EE3F7C', sleep: '#C9BBF5', dia: '#F0A030' };
const font = (px, w = 500) => `${w} ${px}px ${FONT}`;
const dayMs = k => Date.parse(k + 'T00:00:00+09:00');
async function fonts(text) { try { await Promise.all([500, 700, 800].map(w => document.fonts.load(font(40, w), String(text).slice(0, 400) + '0123456789시월일회번장쪽'))); } catch (_) {} }
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.textBaseline = 'alphabetic'; return [c, g]; };
const blobOf = (c, q = 0.93) => new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('그림을 만들지 못했어요'))), 'image/jpeg', q));
const rr = (g, x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
export function wrap(g, text, w, max = 3) {
  const out = []; for (const para of String(text || '').split('\n')) { let l = ''; for (const ch of para) { if (g.measureText(l + ch).width > w && l) { out.push(l.trim()); l = ch; if (out.length >= max) break; } else l += ch; } if (out.length >= max) break; if (l.trim()) out.push(l.trim()); }
  if (out.length > max) out.length = max; const all = String(text || '').replace(/\s/g, '').length, got = out.join('').replace(/\s/g, '').length; if (got < all && out.length) out[out.length - 1] = out[out.length - 1].replace(/.$/, '…'); return out;
}
/* ----- 하루 리듬: 한 줄이 하루(0~24시). 동그라미=수유, 막대=잠, 마름모=응가 ----- */
export function rhythmRows(logs, days) {
  return days.map(k => { const a = dayMs(k), b = a + DAY, f = [], s = [], d = [];
    for (const l of logs || []) { const t = +new Date(l.started_at); if (l.kind === 'sleep') { const e = l.ended_at ? +new Date(l.ended_at) : null; if (e && e > a && t < b && e - t < 12 * 3600e3) s.push([Math.max(0, (t - a) / DAY), Math.min(1, (e - a) / DAY)]); } else if (t >= a && t < b) { if (['breast', 'formula', 'pumped'].includes(l.kind)) f.push((t - a) / DAY); else if (l.kind === 'diaper' && /poo|both/.test(l.detail || '')) d.push((t - a) / DAY); } }
    return { k, f, s, d }; });
}
export function drawRhythm(g, rows, x, y, w, rh, u) {
  const lw = 118 * u, gx = x + lw, gw = w - lw, h = rows.length * rh, K = k => { const d = new Date(dayMs(k) + KST); return [`${d.getUTCMonth() + 1}/${d.getUTCDate()}`, '일월화수목금토'[d.getUTCDay()]]; };
  g.textAlign = 'center'; g.fillStyle = C.mute; g.font = font(24 * u, 500); for (const hh of [0, 6, 12, 18, 24]) g.fillText(hh + '시', gx + gw * hh / 24, y - 16 * u);
  rows.forEach((r, i) => { const yy = y + i * rh, m = yy + rh / 2, [a, b] = K(r.k);
    g.fillStyle = i % 2 ? '#FFFFFF' : '#FAF6F0'; g.fillRect(gx, yy, gw, rh); g.textAlign = 'left'; g.fillStyle = C.ink; g.font = font(25 * u, 700); g.fillText(a, x, m + 9 * u); g.fillStyle = b === '일' ? '#D9336C' : C.mute; g.font = font(22 * u, 500); g.fillText(b, x + 76 * u, m + 9 * u); });
  g.strokeStyle = C.line; g.lineWidth = 2 * u; for (let hh = 0; hh <= 24; hh += 3) { g.globalAlpha = hh % 6 ? 0.5 : 1; g.beginPath(); g.moveTo(gx + gw * hh / 24, y); g.lineTo(gx + gw * hh / 24, y + h); g.stroke(); } g.globalAlpha = 1;
  rows.forEach((r, i) => { const m = y + i * rh + rh / 2, R = Math.min(rh * 0.27, 13 * u);
    g.fillStyle = C.sleep; for (const [a, b] of r.s) { rr(g, gx + gw * a, m - rh * 0.34, Math.max(6 * u, gw * (b - a)), rh * 0.68, 8 * u); g.fill(); }
    for (const p of r.d) { const X = gx + gw * p, q = R * 1.15; g.beginPath(); g.moveTo(X, m - q); g.lineTo(X + q, m); g.lineTo(X, m + q); g.lineTo(X - q, m); g.closePath(); g.fillStyle = C.dia; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.5 * u; g.stroke(); }
    for (const p of r.f) { g.beginPath(); g.arc(gx + gw * p, m, R, 0, 7); g.fillStyle = C.feed; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.5 * u; g.stroke(); } });
  return h;
}
function legend(g, x, y, u) { g.textAlign = 'left'; g.font = font(26 * u, 500); const T = (t, dx) => { g.fillStyle = C.ink; g.fillText(t, x + dx * u, y + 9 * u); };
  g.fillStyle = C.feed; g.beginPath(); g.arc(x + 12 * u, y, 12 * u, 0, 7); g.fill(); T('수유', 34); g.fillStyle = C.sleep; rr(g, x + 122 * u, y - 13 * u, 46 * u, 26 * u, 8 * u); g.fill(); T('잠', 180); g.fillStyle = C.dia; g.beginPath(); g.moveTo(x + 252 * u, y - 14 * u); g.lineTo(x + 266 * u, y); g.lineTo(x + 252 * u, y + 14 * u); g.lineTo(x + 238 * u, y); g.fill(); T('응가', 276); }
export async function rhythmImage({ title, sub, logs, days }) {
  await fonts(title + sub); const W = 1080, rh = days.length > 8 ? 58 : 72, H = 262 + days.length * rh + 100, [c, g] = canvas(W, H);
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H); g.fillStyle = C.ink; g.font = font(44, 800); g.textAlign = 'left'; g.fillText(title, 56, 88); g.fillStyle = C.mute; g.font = font(27, 500); g.fillText(sub, 56, 134);
  drawRhythm(g, rhythmRows(logs, days), 56, 216, W - 112, rh, 1); legend(g, 56, 216 + days.length * rh + 54, 1); g.textAlign = 'right'; g.fillStyle = C.mute; g.font = font(24, 700); g.fillText('Gia · 나모', W - 56, 216 + days.length * rh + 62);
  const b = await blobOf(c, 0.95); c.width = c.height = 0; return b;
}
/* ----- 책에 넣을 사진 고르기: 날마다 고르게, 좋아요 받은 것 먼저 ----- */
export function pickPhotos(pics, max = 40) {
  const l = (pics || []).filter(p => p && p.p && !p.v); if (l.length <= max) return l;
  const by = new Map(); l.forEach(p => { const k = p.d; (by.get(k) || by.set(k, []).get(k)).push(p); }); for (const a of by.values()) a.sort((x, y) => (y.l || 0) - (x.l || 0)); const got = new Set();
  for (let r = 0; got.size < max; r++) { const lay = [...by.values()].filter(a => a[r]).map(a => a[r]); if (!lay.length) break; const room = max - got.size; (lay.length <= room ? lay : lay.filter((_, i) => Math.floor(i * room / lay.length) !== Math.floor((i - 1) * room / lay.length))).slice(0, room).forEach(p => got.add(p)); }
  return l.filter(p => got.has(p));
}
/* ----- 쪽 나누기: 사진을 자르지 않고 비율대로 줄을 맞춤 ----- */
export const PG = { w: 1654, h: 2339, m: 120, gap: 20, top: 150, bot: 150 };
export function layout(photos) {
  const W = PG.w - PG.m * 2, B = PG.h - PG.bot, pages = [[]]; let y = PG.top; const next = () => { pages.push([]); y = PG.top; }, put = x => pages[pages.length - 1].push(x);
  const capH = c => 30 + Math.min(3, Math.ceil(String(c).length / 42)) * 50, solo = photos.length < 2 ? 1500 : 840;   // 하루에 한 장뿐이면 한 쪽에 이틀씩
  const days = []; for (const p of photos) { const l = days[days.length - 1]; if (l && l.d === p.d) l.a.push(p); else days.push({ d: p.d, a: [p] }); }
  for (const { d, a } of days) {
    const rows = []; let r = []; const asp = p => Math.min(2.2, Math.max(0.5, p.w && p.h ? p.w / p.h : 1)), sum = q => q.reduce((t, p) => t + asp(p), 0);
    for (const p of a) { r.push(p); if (sum(r) >= 1.25) { rows.push(r); r = []; } } if (r.length) { const l = rows[rows.length - 1]; if (l && l.length === 1 && sum(l) < 1.6) l.push(...r); else rows.push(r); }
    let head = true; const caps = new Set();
    for (const q of rows) {
      const inner = W - PG.gap * (q.length - 1), h = Math.min(inner / sum(q), a.length === 1 ? solo : 1000), used = sum(q) * h + PG.gap * (q.length - 1), cap = [...new Set(q.map(p => String(p.c || '').trim()).filter(Boolean))].filter(c => !caps.has(c)).slice(0, 1); cap.forEach(c => caps.add(c));
      const need = (head ? 104 : 0) + h + (cap.length ? capH(cap[0]) : 0); if (y + need > B && y > PG.top) { next(); }
      if (head || y === PG.top) { put({ t: 'head', d, y: y + 44, more: !head }); y += 104; head = false; }
      const hh = Math.min(h, B - y - (cap.length ? capH(cap[0]) : 0)), k = hh / h; let x = PG.m + (W - used * k) / 2; if (sum(q) * h * k + PG.gap >= W - 4) x = PG.m;
      for (const p of q) { const w = asp(p) * hh; put({ t: 'pic', p, x, y, w, h: hh }); x += w + PG.gap; } y += hh;
      if (cap.length) { put({ t: 'cap', c: cap[0], y: y + 56 }); y += capH(cap[0]); } y += PG.gap;
    }
    y += 44;
  }
  // 다듬기: 한 장뿐인 쪽은 사진을 크게, 남는 자리는 위아래로 나눔
  return pages.filter(p => p.length).map(pg => { const pics = pg.filter(x => x.t === 'pic'), cap = pg.find(x => x.t === 'cap'), head = pg.find(x => x.t === 'head');
    if (pics.length === 1) { const x = pics[0], a = x.w / x.h, h = Math.min(W / a, B - PG.top - 104 - (cap ? capH(cap.c) : 0)), w = h * a, dy = h - x.h; x.w = w; x.h = h; x.x = PG.m + (W - w) / 2; if (cap) cap.y += dy; if (w < W - 4 && head) head.x = x.x; if (w < W - 4 && cap) cap.x = x.x; }
    const end = Math.max(...pg.map(x => (x.t === 'pic' ? x.y + x.h : x.t === 'cap' ? x.y - 56 + capH(x.c) : x.y))), off = Math.max(0, Math.min(260, (B - end) / 2)); return pg.map(x => ({ ...x, y: x.y + off })); });
}
/* ----- JPEG 여러 장 → PDF (A4) ----- */
export function pdfOf(pages, title = '') {
  const enc = new TextEncoder(), parts = [], off = []; let n = 0; const add = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); n += b.length; }, obj = (i, x) => { off[i] = n; add(`${i} 0 obj\n`); add(x); add('\nendobj\n'); }, P = pages.length, hex = 'FEFF' + [...String(title)].flatMap(c => [...Array(c.length).keys()].map(i => c.charCodeAt(i).toString(16).padStart(4, '0'))).join('').toUpperCase();
  add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10])); obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${P} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`); obj(3, `<< /Title <${hex}> /Creator (Gia) >>`);
  pages.forEach((p, i) => { const a = 4 + i * 3, W = 595.28, H = Math.round(W * p.h / p.w * 100) / 100, s = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
    obj(a, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /I ${a + 2} 0 R >> >> /Contents ${a + 1} 0 R >>`); obj(a + 1, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
    off[a + 2] = n; add(`${a + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`); add(p.bytes); add('\nendstream\nendobj\n'); });
  const x = n, T = 4 + P * 3; add(`xref\n0 ${T}\n0000000000 65535 f \n` + Array.from({ length: T - 1 }, (_, i) => String(off[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')); add(`trailer\n<< /Size ${T} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
// 사진에서 잘라 쓸 자리(정수). 아이폰(사파리)은 자리가 사진 밖으로 0.0000001픽셀만 나가도 오류 없이 아무것도 안 그림 → 반드시 사진 안의 정수로
export function cropOf(iw, ih, w, h, top = 0.4) {
  const s = Math.max(w / iw, h / ih), sw = Math.max(1, Math.min(iw, Math.round(w / s))), sh = Math.max(1, Math.min(ih, Math.round(h / s)));
  return [Math.max(0, Math.min(iw - sw, Math.round((iw - sw) / 2))), Math.max(0, Math.min(ih - sh, Math.round((ih - sh) * top))), sw, sh];
}
/* ----- 책 만들기. load(p) → Blob. 사진을 먼저 모두 받아 두고(네 장씩), 한 쪽씩 그려서 바로 줄여 담음(휴대폰 메모리) ----- */
export async function makeBook({ title, sub, foot, cover, photos, stats, facts, logs, days, dayText, load }, step = () => {}) {
  await fonts([title, sub, foot, ...(facts || []).flatMap(f => [f.t, f.s]), ...photos.map(p => p.c || '')].join('')); const out = [], W = PG.w, H = PG.h; let bad = 0, thumb = null, done = 0; const got = new Map();
  { const q = [...new Map([...(cover ? [cover] : []), ...photos].map(p => [p.p, p])).values()], n = q.length; await Promise.all([0, 1, 2, 3].map(async () => { for (let p; (p = q.shift()); ) { try { got.set(p.p, await load(p)); } catch (_) {} step(++done, n); } })); }
  const use = photos.filter(p => got.has(p.p)); bad = photos.length - use.length; if (!cover || !got.has(cover.p)) cover = [...use].sort((a, b) => (b.l || 0) - (a.l || 0))[0] || null;   // 끝내 못 받은 사진은 빈칸으로 두지 않고 뺌
  const viaImg = b => new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(b); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 60000); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('decode')); }; i.src = u; });
  const bmp = async (p, plain) => { const b = got.get(p.p); if (!b) return null; if (!plain) try { const m = await createImageBitmap(b, { imageOrientation: 'from-image' }); if (m && m.width > 1) return m; } catch (_) {} try { return await viaImg(b); } catch (_) { return null; } };
  const seen = (g, x, y, w, h) => { try { return [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.3, 0.75], [0.7, 0.7]].some(([a, c]) => { const d = g.getImageData(Math.round(x + w * a), Math.round(y + h * c), 1, 1).data; return Math.abs(d[0] - 251) + Math.abs(d[1] - 248) + Math.abs(d[2] - 243) > 3; }); } catch (_) { return true; } };   // 정말 그려졌는지(바탕색만 남아 있지 않은지)
  const cov = (g, im, x, y, w, h, r) => { const [sx, sy, sw, sh] = cropOf(im.naturalWidth || im.width, im.naturalHeight || im.height, w, h); g.save(); rr(g, x, y, w, h, r); g.clip(); g.drawImage(im, sx, sy, sw, sh, x, y, w, h); g.restore(); };
  // 사진 한 장 그리기: 그려졌는지 확인하고, 비어 있으면 다른 방법으로 한 번 더. 끝내 안 되면 false
  const pic = async (g, p, x, y, w, h, r) => { for (const plain of [false, true]) { const im = await bmp(p, plain); if (!im) continue; let ok = false; try { cov(g, im, x, y, w, h, r); ok = seen(g, x, y, w, h); } catch (_) {} if (im.close) im.close(); if (ok) return true; } return false; };
  const end = async (c, g, no) => { if (no) { g.fillStyle = C.mute; g.font = font(28, 500); g.textAlign = 'center'; g.fillText(String(no), W / 2, H - 66); } const b = await blobOf(c); if (!thumb) { const [t, tg] = canvas(414, 585); tg.drawImage(c, 0, 0, 414, 585); thumb = await blobOf(t, 0.88); } out.push({ bytes: new Uint8Array(await b.arrayBuffer()), w: W, h: H }); c.width = c.height = 0; };
  const page = () => { const [c, g] = canvas(W, H); g.fillStyle = C.bg; g.fillRect(0, 0, W, H); return [c, g]; };
  { const [c, g] = page(), r = cover && cover.w && cover.h ? cover.w / cover.h : 1; if (cover) { const w = W - 240, h = Math.min(1500, Math.max(1000, w / r)); await pic(g, cover, 120, 150, w, h, 36); }
    g.textAlign = 'center'; g.fillStyle = C.ink; g.font = font(104, 800); wrap(g, title, W - 240, 2).forEach((l, i) => g.fillText(l, W / 2, 1850 + i * 120)); g.fillStyle = C.mute; g.font = font(42, 500); g.fillText(sub, W / 2, 2020); g.font = font(30, 500); g.fillText(foot, W / 2, H - 110); await end(c, g); }
  if (days && days.length && logs && logs.length) { const [c, g] = page(); g.textAlign = 'left'; g.fillStyle = C.ink; g.font = font(64, 800); g.fillText('하루 리듬', 120, 210); let y = 290;
    if (stats && stats.length) { const n = stats.length, w = (W - 240 - 24 * (n - 1)) / n; stats.forEach(([a, b], i) => { const x = 120 + i * (w + 24); g.fillStyle = C.card; rr(g, x, y, w, 190, 28); g.fill(); g.textAlign = 'center'; g.fillStyle = C.mute; g.font = font(30, 500); g.fillText(a, x + w / 2, y + 66); g.fillStyle = C.ink; g.font = font(48, 800); g.fillText(b, x + w / 2, y + 136); }); y += 190 + 120; }
    const rh = Math.min(84, 900 / days.length), hh = drawRhythm(g, rhythmRows(logs, days), 120, y, W - 240, rh, 1.25); y += hh + 60; legend(g, 120, y, 1.25); y += 90;
    for (const f of (facts || []).slice(0, 4)) { if (y > H - 300) break; g.fillStyle = C.card; rr(g, 120, y, W - 240, 138, 26); g.fill(); g.textAlign = 'left'; g.fillStyle = C.ink; g.font = font(36, 700); g.fillText(wrap(g, f.t, W - 330, 1)[0] || '', 164, y + 58); g.fillStyle = C.mute; g.font = font(28, 500); g.fillText(wrap(g, f.s, W - 330, 1)[0] || '', 164, y + 104); y += 158; } await end(c, g, out.length + 1); }
  for (const pg of use.length ? layout(use) : []) { const [c, g] = page();
    for (const x of pg) { if (x.t === 'head') { g.textAlign = 'left'; g.fillStyle = C.ink; g.font = font(46, 800); const [a, b] = dayText(x.d); g.fillText(a, x.x || PG.m, x.y); const w = g.measureText(a).width; g.fillStyle = C.feed; g.font = font(32, 700); g.fillText(b || '', (x.x || PG.m) + w + 24, x.y - 2); }
      else if (x.t === 'cap') { g.textAlign = 'left'; g.fillStyle = C.ink; g.font = font(34, 500); wrap(g, x.c, W - (x.x || PG.m) * 2 - 20, 3).forEach((l, i) => g.fillText(l, (x.x || PG.m) + 6, x.y + i * 50)); }
      else if (!await pic(g, x.p, x.x, x.y, x.w, x.h, 22)) { bad++; g.fillStyle = C.line; rr(g, x.x, x.y, x.w, x.h, 22); g.fill(); g.textAlign = 'center'; g.fillStyle = C.mute; g.font = font(30, 500); g.fillText('사진을 불러오지 못했어요', x.x + x.w / 2, x.y + x.h / 2 + 10); } }
    await end(c, g, out.length + 1); }
  return { blob: pdfOf(out, title), pages: out.length, thumb, bad, imgs: out.map(p => new Blob([p.bytes], { type: 'image/jpeg' })) };
}
/* ----- 기록에서 찾은 재미있는 점: 센 값만 말하고, 좋다·나쁘다를 판단하지 않음 ----- */
export function facts(r, name, turn = 0) {
  if (!r || !(r.n >= 20) || !(r.days >= 3)) return []; const l = [], add = (t, s) => l.push({ t, s }), hm = m => (m >= 60 ? `${Math.floor(m / 60)}시간${Math.round(m % 60) ? ` ${Math.round(m % 60)}분` : ''}` : `${Math.round(m)}분`), h12 = h => `${h % 24 < 12 ? '오전' : '오후'} ${h % 12 || 12}시`, sum = a => (a || []).reduce((x, y) => x + y, 0), jong = (name.charCodeAt(name.length - 1) - 44032) % 28 > 0, nm = name + (jong ? '이는' : '는');
  const peak = a => { let b = 0, v = -1; for (let i = 0; i < 24; i++) { const x = a[i] + a[(i + 1) % 24] + a[(i + 2) % 24]; if (x > v) { v = x; b = i; } } return [b, v]; };
  if (r.pooN >= 10 && r.pooF / r.pooN >= 0.5) add(`응가의 ${Math.round(r.pooF / r.pooN * 100)}%는 먹고 한 시간 안에 해요`, `응가 ${r.pooN}번 가운데 ${r.pooF}번이 그랬어요.`);
  if (sum(r.fh) >= 30) { const [b, v] = peak(r.fh); add(`${nm} ${h12(b)}~${h12(b + 3).replace(b < 12 && b + 3 >= 12 ? '' : /^(?:오전|오후) /, '')}에 가장 자주 먹어요`, `지금까지 수유의 ${Math.round(v / sum(r.fh) * 100)}%가 이 세 시간에 있었어요.`); }
  if (r.ml >= 1000) add(`지금까지 젖병으로 ${(r.ml / 1000).toFixed(1)}리터를 먹었어요`, `200ml 우유갑으로 ${Math.round(r.ml / 200)}개쯤 되는 양이에요.`);
  if (r.sleep && r.sleep.n >= 5 && r.sleep.m >= 60) { const d = new Date(+new Date(r.sleep.at) + KST); add(`가장 길게 잔 기록은 ${hm(r.sleep.m)}이에요`, `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${h12(d.getUTCHours())}쯤 잠들었을 때예요.`); }
  if (r.gap && r.gap.nn >= 12 && r.gap.now) add(`요즘은 평균 ${hm(r.gap.now)}마다 먹어요`, r.gap.on >= 20 && r.gap.old && r.gap.now - r.gap.old >= 10 ? `전보다 ${hm(r.gap.now - r.gap.old)}쯤 길어졌어요. 최근 3일 기록이에요.` : '최근 3일 기록으로 셌어요.');
  if (r.top && r.top.length >= 2 && r.top[0].n >= 20) add(`기록을 가장 많이 남긴 사람은 ${r.top[0].name}예요`.replace(/([가-힣])예요$/, (m, c) => c + ((c.charCodeAt(0) - 44032) % 28 > 0 ? '이에요' : '예요')), `${r.top[0].n}번 남겼어요. 고맙다고 한마디 건네 보면 어때요?`);
  if (r.pooN >= 10) { const [b, v] = peak(r.ph); add(`응가는 ${h12(b)}부터 세 시간 사이에 가장 많아요`, `응가 ${r.pooN}번 가운데 ${v}번이 이때였어요.`); }
  if (r.bl + r.br >= 7200) { const p = Math.round(r.br / (r.bl + r.br) * 100); add(p === 50 ? '모유는 양쪽을 똑같이 먹었어요' : `모유는 ${p > 50 ? '오른쪽' : '왼쪽'}을 조금 더 먹었어요`, `왼쪽 ${100 - p}%, 오른쪽 ${p}%예요. 모두 ${hm((r.bl + r.br) / 60)} 동안 먹었어요.`); }
  if (r.night && r.night.c >= 7 && r.night.old - r.night.now >= 0.5) add(`새벽 수유가 하루 ${r.night.old}번에서 ${r.night.now}번으로 줄었어요`, '밤 12시부터 아침 6시까지, 최근 3일과 그 전을 견줬어요.');
  if (r.busy && r.busy.n >= 10) { const [, m, d] = r.busy.d.split('-'); add(`가장 바빴던 날은 ${+m}월 ${+d}일이에요`, `하루에 ${r.busy.n}개나 기록했어요.`); }
  const k = l.length ? ((turn % l.length) + l.length) % l.length : 0; return [...l.slice(k), ...l.slice(0, k)];
}
