// 나모가 만드는 그림과 책(PDF). 모두 이 휴대폰 안에서 그리고, 사진과 기록을 밖으로 보내지 않음
import { PG, FF, asp, tall, mark, hello, themeBy, nextTheme, themeName, addThemes, THEMES } from './booktheme.js';
import { calCover, calTheme, calName, nextCal, monthPage, holidays, calYears, byMonth } from './bookcal.js';
export { holidays, calYears, calName, nextCal };
export { PG, nextTheme, themeName, themeBy, addThemes, THEMES };
const DAY = 864e5,
  KST = 9 * 3600e3,
  FONT = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
const C = { bg: '#FBF8F3', card: '#FFFFFF', ink: '#2A2422', mute: '#8A7F78', line: '#E9E1D8', feed: '#EE3F7C', sleep: '#C9BBF5', dia: '#F0A030' };
const font = (px, w = 500) => `${w} ${px}px ${FONT}`;
const dayMs = k => Date.parse(k + 'T00:00:00+09:00');
async function fonts(text) {
  try {
    await Promise.all([500, 700, 800].map(w => document.fonts.load(font(40, w), String(text).slice(0, 400) + '0123456789시월일회번장쪽')));
  } catch (_) {}
}
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.textBaseline = 'alphabetic';
  return [c, g];
};
const blobOf = (c, q = 0.93) => new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('그림을 만들지 못했어요'))), 'image/jpeg', q));
const rr = (g, x, y, w, h, r) => {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};
export function wrap(g, text, w, max = 3) {
  const out = [];
  for (const para of String(text || '').split('\n')) {
    let l = '';
    for (const ch of para) {
      if (g.measureText(l + ch).width > w && l) {
        out.push(l.trim());
        l = ch;
        if (out.length >= max) break;
      } else l += ch;
    }
    if (out.length >= max) break;
    if (l.trim()) out.push(l.trim());
  }
  if (out.length > max) out.length = max;
  const all = String(text || '').replace(/\s/g, '').length,
    got = out.join('').replace(/\s/g, '').length;
  if (got < all && out.length) out[out.length - 1] = out[out.length - 1].replace(/.$/, '…');
  return out;
}
// 낱말을 쪼개지 않는 줄바꿈 (한 낱말이 너무 길면 글자로)
export function wrapWords(g, text, w, max = 2) {
  const out = [];
  let l = '';
  for (const word of String(text || '')
    .split(/\s+/)
    .filter(Boolean)) {
    const t = l ? l + ' ' + word : word;
    if (g.measureText(t).width <= w) l = t;
    else {
      if (l) out.push(l);
      l = word;
    }
  }
  if (l) out.push(l);
  if (out.length > 1 && [...out[out.length - 1]].length <= 3) {
    const x = out.pop();
    out[out.length - 1] += ' ' + x;
    return out.slice(0, max);
  } // 그림 글자 하나만 다음 줄로 떨어지지 않게
  if (out.some(x => g.measureText(x).width > w)) return wrap(g, text, w, max);
  if (out.length > max) {
    out.length = max;
    out[max - 1] += '…';
  }
  return out;
}
/* ----- 하루 리듬: 한 줄이 하루(0~24시). 동그라미=수유, 막대=잠, 마름모=응가 ----- */
export function rhythmRows(logs, days) {
  return days.map(k => {
    const a = dayMs(k),
      b = a + DAY,
      f = [],
      s = [],
      d = [];
    for (const l of logs || []) {
      const t = +new Date(l.started_at);
      if (l.kind === 'sleep') {
        const e = l.ended_at ? +new Date(l.ended_at) : null;
        if (e && e > a && t < b && e - t < 12 * 3600e3) s.push([Math.max(0, (t - a) / DAY), Math.min(1, (e - a) / DAY)]);
      } else if (t >= a && t < b) {
        if (['breast', 'formula', 'pumped'].includes(l.kind)) f.push((t - a) / DAY);
        else if (l.kind === 'diaper' && /poo|both/.test(l.detail || '')) d.push((t - a) / DAY);
      }
    }
    return { k, f, s, d };
  });
}
export function drawRhythm(g, rows, x, y, w, rh, u) {
  const lw = 118 * u,
    gx = x + lw,
    gw = w - lw,
    h = rows.length * rh,
    K = k => {
      const d = new Date(dayMs(k) + KST);
      return [`${d.getUTCMonth() + 1}/${d.getUTCDate()}`, '일월화수목금토'[d.getUTCDay()]];
    };
  g.textAlign = 'center';
  g.fillStyle = C.mute;
  g.font = font(24 * u, 500);
  for (const hh of [0, 6, 12, 18, 24]) g.fillText(hh + '시', gx + (gw * hh) / 24, y - 16 * u);
  rows.forEach((r, i) => {
    const yy = y + i * rh,
      m = yy + rh / 2,
      [a, b] = K(r.k);
    g.fillStyle = i % 2 ? '#FFFFFF' : '#FAF6F0';
    g.fillRect(gx, yy, gw, rh);
    g.textAlign = 'left';
    g.fillStyle = C.ink;
    g.font = font(25 * u, 700);
    g.fillText(a, x, m + 9 * u);
    g.fillStyle = b === '일' ? '#D9336C' : C.mute;
    g.font = font(22 * u, 500);
    g.fillText(b, x + 76 * u, m + 9 * u);
  });
  g.strokeStyle = C.line;
  g.lineWidth = 2 * u;
  for (let hh = 0; hh <= 24; hh += 3) {
    g.globalAlpha = hh % 6 ? 0.5 : 1;
    g.beginPath();
    g.moveTo(gx + (gw * hh) / 24, y);
    g.lineTo(gx + (gw * hh) / 24, y + h);
    g.stroke();
  }
  g.globalAlpha = 1;
  rows.forEach((r, i) => {
    const m = y + i * rh + rh / 2,
      R = Math.min(rh * 0.27, 13 * u);
    g.fillStyle = C.sleep;
    for (const [a, b] of r.s) {
      rr(g, gx + gw * a, m - rh * 0.34, Math.max(6 * u, gw * (b - a)), rh * 0.68, 8 * u);
      g.fill();
    }
    for (const p of r.d) {
      const X = gx + gw * p,
        q = R * 1.15;
      g.beginPath();
      g.moveTo(X, m - q);
      g.lineTo(X + q, m);
      g.lineTo(X, m + q);
      g.lineTo(X - q, m);
      g.closePath();
      g.fillStyle = C.dia;
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 2.5 * u;
      g.stroke();
    }
    for (const p of r.f) {
      g.beginPath();
      g.arc(gx + gw * p, m, R, 0, 7);
      g.fillStyle = C.feed;
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 2.5 * u;
      g.stroke();
    }
  });
  return h;
}
function legend(g, x, y, u) {
  g.textAlign = 'left';
  g.font = font(26 * u, 500);
  const T = (t, dx) => {
    g.fillStyle = C.ink;
    g.fillText(t, x + dx * u, y + 9 * u);
  };
  g.fillStyle = C.feed;
  g.beginPath();
  g.arc(x + 12 * u, y, 12 * u, 0, 7);
  g.fill();
  T('수유', 34);
  g.fillStyle = C.sleep;
  rr(g, x + 122 * u, y - 13 * u, 46 * u, 26 * u, 8 * u);
  g.fill();
  T('잠', 180);
  g.fillStyle = C.dia;
  g.beginPath();
  g.moveTo(x + 252 * u, y - 14 * u);
  g.lineTo(x + 266 * u, y);
  g.lineTo(x + 252 * u, y + 14 * u);
  g.lineTo(x + 238 * u, y);
  g.fill();
  T('응가', 276);
}
export async function rhythmImage({ title, sub, logs, days }) {
  await fonts(title + sub);
  const W = 1080,
    rh = days.length > 8 ? 58 : 72,
    H = 262 + days.length * rh + 100,
    [c, g] = canvas(W, H);
  g.fillStyle = C.bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = C.ink;
  g.font = font(44, 800);
  g.textAlign = 'left';
  g.fillText(title, 56, 88);
  g.fillStyle = C.mute;
  g.font = font(27, 500);
  g.fillText(sub, 56, 134);
  drawRhythm(g, rhythmRows(logs, days), 56, 216, W - 112, rh, 1);
  legend(g, 56, 216 + days.length * rh + 54, 1);
  g.textAlign = 'right';
  g.fillStyle = C.mute;
  g.font = font(24, 700);
  g.fillText('Gia · 나모', W - 56, 216 + days.length * rh + 62);
  const b = await blobOf(c, 0.95);
  c.width = c.height = 0;
  return b;
}
/* ----- 책에 넣을 사진 고르기: 날마다 고르게, 좋아요 받은 것 먼저 ----- */
export function pickPhotos(pics, max = 40) {
  const l = (pics || []).filter(p => p && p.p && !p.v);
  if (l.length <= max) return l;
  const by = new Map();
  l.forEach(p => {
    const k = p.d;
    (by.get(k) || by.set(k, []).get(k)).push(p);
  });
  for (const a of by.values()) a.sort((x, y) => (y.l || 0) - (x.l || 0));
  const got = new Set();
  for (let r = 0; got.size < max; r++) {
    const lay = [...by.values()].filter(a => a[r]).map(a => a[r]);
    if (!lay.length) break;
    const room = max - got.size;
    (lay.length <= room ? lay : lay.filter((_, i) => Math.floor((i * room) / lay.length) !== Math.floor(((i - 1) * room) / lay.length)))
      .slice(0, room)
      .forEach(p => got.add(p));
  }
  return l.filter(p => got.has(p));
}
/* ----- 예쁜 사진 고르기(휴대폰 안에서): 흐림·어두움을 재고, 같은 장면은 좋은 한 장만 ----- */
// 사진을 작게 그려 잰 값. sharp 또렷함, light 밝기(0~255), hash 같은 장면인지 견주는 지문
export function gauge(px, w, h) {
  // px: 회색 값 배열 (w*h)
  let s = 0,
    s2 = 0,
    lap = 0,
    n = 0;
  for (const v of px) {
    s += v;
    s2 += v * v;
  }
  const m = s / px.length,
    sd = Math.sqrt(Math.max(0, s2 / px.length - m * m));
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        d = 4 * px[i] - px[i - 1] - px[i + 1] - px[i - w] - px[i + w];
      lap += d * d;
      n++;
    }
  let hash = '';
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const at = (a, b) => px[Math.min(h - 1, Math.floor(((b + 0.5) * h) / 8)) * w + Math.min(w - 1, Math.floor(((a + 0.5) * w) / 9))];
      hash += at(x, y) > at(x + 1, y) ? 1 : 0;
    }
  return { sharp: Math.sqrt(lap / n) / Math.max(12, sd), light: m, hash };
}
export async function small(blob) {
  let im;
  try {
    im = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch (_) {
    im = await new Promise((ok, no) => {
      const i = new Image(),
        u = URL.createObjectURL(blob);
      i.onload = () => {
        URL.revokeObjectURL(u);
        ok(i);
      };
      i.onerror = no;
      i.src = u;
    });
  }
  const W = im.naturalWidth || im.width,
    H = im.naturalHeight || im.height,
    k = Math.min(1, 448 / Math.max(W, H)),
    w = Math.max(8, Math.round(W * k)),
    h = Math.max(8, Math.round(H * k)),
    [c, g] = canvas(w, h);
  g.drawImage(im, 0, 0, w, h);
  const q = Math.min(1, 200 / Math.max(w, h)),
    gw = Math.max(9, Math.round(w * q)),
    gh = Math.max(8, Math.round(h * q)),
    [c2, g2] = canvas(gw, gh);
  g2.drawImage(c, 0, 0, gw, gh);
  const d = g2.getImageData(0, 0, gw, gh).data,
    px = new Float32Array(gw * gh);
  for (let i = 0; i < px.length; i++) px[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  const b64 = c.toDataURL('image/jpeg', 0.72).split(',')[1];
  if (im.close) im.close();
  c.width = c.height = c2.width = c2.height = 0;
  return { g: gauge(px, gw, gh), b64 };
}
const hamming = (a, b) => {
  let n = 0;
  for (let i = 0; i < 64; i++) if (a[i] !== b[i]) n++;
  return n;
};
const worth = p =>
  Math.min(1, (p.g ? p.g.sharp : 0.3) / 0.5) + (p.g && (p.g.light < 45 || p.g.light > 238) ? -1 : 0) + Math.min(1, (p.l || 0) * 0.25);
// 같은 날 거의 같은 장면이면 나은 것 하나만 남김. 아주 어둡거나 흐린 것은 다른 사진이 넉넉할 때 뺌
export function sift(list, want) {
  const keep = [];
  for (const p of [...list].sort((a, b) => worth(b) - worth(a)))
    if (!keep.some(q => q.d === p.d && q.g && p.g && hamming(q.g.hash, p.g.hash) <= 9)) keep.push(p);
  const good = keep.filter(p => !p.g || (p.g.light >= 45 && p.g.light <= 238 && p.g.sharp >= 0.06)),
    use = good.length >= want ? good : keep;
  return list.filter(p => use.includes(p));
}
// AI 없이 고를 때: 날마다 고르게, 또렷하고 좋아요 받은 것 먼저
export const pickLocal = (list, want) =>
  pickPhotos(
    list.map(p => ({ ...p, l: worth(p) })),
    want,
  ).map(p => list.find(q => q.p === p.p));
/* ----- 쪽 꾸미기: 사진 수와 모양에 맞춰 여섯 가지 쪽을 섞음 ----- */
export const themeOf = g =>
  g === 'M'
    ? { paper: '#F6F7F8', tint: '#DFE9F3', accent: '#4A7DBB', pen: '#4D6E93', ink: '#26303B', mute: '#8391A0' }
    : g === 'F'
      ? { paper: '#FCF7F3', tint: '#F9E3E1', accent: '#E3557F', pen: '#B25A70', ink: '#3A2B2B', mute: '#9B8883' }
      : { paper: '#FBF8F1', tint: '#F6E8CC', accent: '#D58A34', pen: '#A17439', ink: '#38301F', mute: '#97896F' };
const cut = (s, n) => {
  const t = [
    ...String(s || '')
      .replace(/\s+/g, ' ')
      .trim(),
  ];
  return t.length > n ? t.slice(0, n - 1).join('') + '…' : t.join('');
};
const says = (p, n = 22) => cut(p.c || p.cap, n);
// 고른 사진을 차례대로 쪽에 나눔 → [{ kind, l:[사진] }]
export function plan(photos) {
  const out = [];
  let i = 0,
    last = '',
    size = 3;
  const n = photos.length;
  while (i < n) {
    const left = n - i,
      p = photos[i];
    if ((p.star && last !== 'solo') || left === 1) {
      out.push({ kind: p.star || last === 'solo' ? (tall(p) ? 'full' : 'wide') : 'frame', l: [p] });
      last = 'solo';
      i++;
      continue;
    }
    let k = Math.min(left, left === 4 ? 2 : size);
    if (left === 3) k = 3;
    const st = photos.slice(i + 1, i + 4).findIndex(q => q.star) + 1;
    if (st >= 2 && st < k) k = st; // 특히 좋은 사진은 다음 쪽을 혼자 쓰게
    out.push({ kind: k === 2 ? 'duo' : 'trio', l: photos.slice(i, i + k) });
    size = size === 3 ? 2 : 3;
    last = 'group';
    i += k;
  }
  return out;
}
// 쪽 하나에 놓을 것들. t: pic 사진 · shade 아래 그늘 · blob 연한 동그라미 · script 영어 날짜 · ko 한글 날짜 · pen 손글씨
export function lay(pg, T, D) {
  const { w: W, h: H, m } = PG,
    [a, b, c] = pg.l,
    d = D(a.d, pg.l[pg.l.length - 1].d),
    pen = (p, x, y, w, al = 'left', px = 66, max = 2) => (says(p, 60) ? [{ t: 'pen', s: says(p, 60), x, y, w, al, px, max }] : []),
    date = (x, y, al = 'left', px = 120, w = W - m * 2, col) => [
      { t: 'script', s: d.en, x, y, px, al, w, col },
      { t: 'ko', s: [d.ko, d.age].filter(Boolean).join('  ·  '), x, y: y + 62, px: 34, al, col },
    ];
  if (pg.kind === 'full')
    return {
      bg: '#000',
      full: true,
      it: [
        { t: 'pic', p: a, x: 0, y: 0, w: W, h: H, r: 0 },
        { t: 'shade' },
        ...(says(a, 60) ? [{ t: 'pen', s: says(a, 60), x: m, y: H - 260, w: W - m * 2, al: 'left', px: 92, max: 2, col: '#fff', up: true }] : []),
        { t: 'script', s: d.en, x: m, y: H - 150, px: 88, al: 'left', col: '#fff' },
        { t: 'ko', s: [d.ko, d.age].filter(Boolean).join('  ·  '), x: W - m, y: H - 152, px: 34, al: 'right', col: '#fff' },
      ],
    };
  if (pg.kind === 'wide') {
    const h = Math.min(1300, W / Math.max(0.9, asp(a))),
      y = 620;
    return {
      bg: T.tint,
      it: [...date(m, 380, 'left', 190), { t: 'pic', p: a, x: 0, y, w: W, h, r: 0 }, ...pen(a, W - m, y + h + 150, W - m * 2, 'right', 88)],
    };
  }
  if (pg.kind === 'frame') {
    const w = tall(a) ? 1040 : 1240,
      h = Math.round(w / Math.min(1.45, Math.max(0.76, asp(a)))),
      x = (W - w) / 2,
      y = (H - h) / 2 - 120;
    return { bg: T.tint, it: [{ t: 'card', p: a, x, y, w, h, s: says(a, 26), rot: -1.8 }, ...date(W / 2, H - 230, 'center', 120)] };
  }
  if (pg.kind === 'duo') {
    if (tall(a) && tall(b))
      return {
        bg: T.paper,
        it: [
          { t: 'blob', x: W - 120, y: 330, r: 470 },
          { t: 'pic', p: a, x: m, y: 170, w: 760, h: 1014, r: 18 },
          { t: 'pic', p: b, x: W - m - 760, y: 1110, w: 760, h: 1014, r: 18, mat: 20 },
          ...date(W - m, 430, 'right', 170, 600),
          ...pen(a, W - m, 660, 560, 'right', 86),
          ...pen(b, m, 1500, 560, 'left', 86),
        ],
      };
    if (!tall(a) && !tall(b))
      return {
        bg: T.paper,
        it: [
          { t: 'blob', x: 60, y: H - 200, r: 460 },
          ...date(m, 230, 'left', 130, 660),
          { t: 'pic', p: a, x: m, y: 360, w: W - m * 2, h: 850, r: 18 },
          { t: 'pic', p: b, x: m, y: 1240, w: W - m * 2, h: 850, r: 18 },
          ...pen(b, W - m, 2186, W - m * 2, 'right', 84, 1),
          ...pen(a, W - m, 292, 720, 'right', 84, 1),
        ],
      };
    const L = tall(a) ? b : a,
      P = tall(a) ? a : b;
    return {
      bg: T.paper,
      it: [
        { t: 'pic', p: L, x: 0, y: 0, w: W, h: 1160, r: 0 },
        { t: 'pic', p: P, x: W - m - 800, y: 1040, w: 800, h: 1067, r: 6, mat: 24 },
        ...date(m, 1420, 'left', 150, 570),
        ...pen(says(L) ? L : P, m, 1640, 570, 'left', 92, 3),
      ],
    };
  }
  const wide = pg.l.find(p => !tall(p));
  if (wide) {
    const o = pg.l.filter(p => p !== wide),
      w = (W - m * 2 - 28) / 2;
    return {
      bg: T.paper,
      it: [
        { t: 'pic', p: wide, x: 0, y: 0, w: W, h: 1080, r: 0 },
        { t: 'pic', p: o[0], x: m, y: 1108, w, h: 860, r: 18 },
        { t: 'pic', p: o[1], x: m + w + 28, y: 1108, w, h: 860, r: 18 },
        ...date(m, 2146, 'left', 130, 700),
        ...pen(pg.l.find(p => says(p)) || a, W - m, 2150, 700, 'right', 92, 1),
      ],
    };
  }
  return {
    bg: T.paper,
    it: [
      { t: 'blob', x: W - 200, y: 300, r: 430 },
      { t: 'pic', p: a, x: m, y: 170, w: 880, h: 1174, r: 18 },
      { t: 'pic', p: b, x: m + 908, y: 642, w: 526, h: 702, r: 18 },
      { t: 'pic', p: c, x: m + 354, y: 1372, w: 526, h: 702, r: 18 },
      ...date(W - m, 390, 'right', 150, 500),
      ...pen(pg.l.find(p => says(p)) || a, m + 912, 1480, 520, 'left', 92, 3),
    ],
  };
}
/* ----- JPEG 여러 장 → PDF (A4) ----- */
export function pdfOf(pages, title = '') {
  const enc = new TextEncoder(),
    parts = [],
    off = [];
  let n = 0;
  const add = x => {
      const b = typeof x === 'string' ? enc.encode(x) : x;
      parts.push(b);
      n += b.length;
    },
    obj = (i, x) => {
      off[i] = n;
      add(`${i} 0 obj\n`);
      add(x);
      add('\nendobj\n');
    },
    P = pages.length,
    hex =
      'FEFF' +
      [...String(title)]
        .flatMap(c => [...Array(c.length).keys()].map(i => c.charCodeAt(i).toString(16).padStart(4, '0')))
        .join('')
        .toUpperCase();
  add('%PDF-1.4\n');
  add(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${P} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`);
  obj(3, `<< /Title <${hex}> /Creator (Gia) >>`);
  pages.forEach((p, i) => {
    const a = 4 + i * 3,
      W = 595.28,
      H = Math.round(((W * p.h) / p.w) * 100) / 100,
      s = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
    obj(a, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /I ${a + 2} 0 R >> >> /Contents ${a + 1} 0 R >>`);
    obj(a + 1, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
    off[a + 2] = n;
    add(
      `${a + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`,
    );
    add(p.bytes);
    add('\nendstream\nendobj\n');
  });
  const x = n,
    T = 4 + P * 3;
  add(`xref\n0 ${T}\n0000000000 65535 f \n` + Array.from({ length: T - 1 }, (_, i) => String(off[i + 1]).padStart(10, '0') + ' 00000 n \n').join(''));
  add(`trailer\n<< /Size ${T} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
// 사진에서 잘라 쓸 자리(정수). 아이폰(사파리)은 자리가 사진 밖으로 0.0000001픽셀만 나가도 오류 없이 아무것도 안 그림 → 반드시 사진 안의 정수로
export function cropOf(iw, ih, w, h, fx, fy) {
  const s = Math.max(w / iw, h / ih),
    sw = Math.max(1, Math.min(iw, Math.round(w / s))),
    sh = Math.max(1, Math.min(ih, Math.round(h / s))),
    cx = fx == null ? iw / 2 : (iw * fx) / 100,
    cy = fy == null ? null : (ih * fy) / 100,
    fit = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
  return [fit(cx - sw / 2, iw - sw), fit(cy == null ? (ih - sh) * 0.4 : cy - sh * 0.45, ih - sh), sw, sh];
}
async function paper(b) {
  // 긴 쪽 2600픽셀(A4 한 쪽은 2339)로. 안 되면 원본 그대로
  let im;
  try {
    im = await createImageBitmap(b, { imageOrientation: 'from-image' });
    const k = 2600 / Math.max(im.width, im.height);
    if (!(k < 1)) return b;
    const [c, g] = canvas(Math.round(im.width * k), Math.round(im.height * k));
    g.drawImage(im, 0, 0, c.width, c.height);
    const o = await blobOf(c, 0.95);
    c.width = c.height = 0;
    return o.size > 2000 && o.size < b.size ? o : b;
  } catch (_) {
    return b;
  } finally {
    if (im && im.close) im.close();
  }
}
/* ----- 테마가 정한 것을 그리기 ----- */
// 사진 모양: 아치 창문 · 동그라미 · 꽃잎 테두리. 그 밖은 모서리가 둥근 네모
const SHAPE = {
  arch: (g, x, y, w, h) => {
    const r = w / 2;
    g.beginPath();
    g.moveTo(x, y + h);
    g.lineTo(x, y + r);
    g.arc(x + r, y + r, r, Math.PI, 0);
    g.lineTo(x + w, y + h);
    g.closePath();
  },
  round: (g, x, y, w, h) => {
    g.beginPath();
    g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    g.closePath();
  },
  scallop: (g, x, y, w, h) => {
    const n = 18,
      R = Math.min(w, h) / 2,
      k = R / (1 + Math.sin(Math.PI / n)),
      q = k * Math.sin(Math.PI / n),
      cx = x + w / 2,
      cy = y + h / 2;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      g.arc(cx + Math.cos(a) * k, cy + Math.sin(a) * k, q, a - Math.PI / 2 - Math.PI / n, a + Math.PI / 2 + Math.PI / n);
    }
    g.closePath();
  },
};
const SITE = 'https://jia-family-album-me6i.netlify.app/',
  KO = 'U+3131-318E,U+AC00-D7A3',
  _face = new Map();
const FACE = {
  jua: [
    ['GiaJua', 'jua-ko', 400, KO],
    ['GiaJua', 'jua-la', 400, 'U+20-7E'],
  ],
  gowun: [
    ['GiaGowun', 'gowun-400', 400],
    ['GiaGowun', 'gowun-700', 700],
  ],
  gaegu: [['GiaGaegu', 'gaegu-700', 700]],
};
// 테마 글꼴(모두 무료 글꼴)은 그 테마가 나왔을 때만 받음. 못 받으면 앱 글씨체로 그림
function fontsOf(l) {
  return Promise.all(
    (l || [])
      .flatMap(k => FACE[k] || [])
      .map(([n, f, w, u]) => {
        const id = f;
        if (!_face.has(id)) {
          const q = new FontFace(n, `url(${SITE}fonts/${f}.woff2)`, { weight: String(w), ...(u ? { unicodeRange: u } : {}) });
          _face.set(
            id,
            Promise.race([
              q.load().then(x => {
                document.fonts.add(x);
              }),
              new Promise((_, no) => setTimeout(() => no(new Error('font')), 12000)),
            ]).catch(() => {
              _face.delete(id);
            }),
          );
        }
        return _face.get(id);
      }),
  );
}
async function stkImg(id, viaImg) {
  for (const u of [`stickers/${id}.webp`, `${SITE}stickers/${id}.webp`])
    try {
      const f = await fetch(u);
      if (!f.ok) continue;
      const b = await f.blob();
      if (b.size > 200 && !/^text/.test(b.type)) return await viaImg(b);
    } catch (_) {}
  return null;
}
function painter(TH, { pic, bad }, viaImg, imgs = new Map()) {
  const tx = (g, x) => {
    // 글: 한 줄이면 자리에 맞게 줄이고, 여러 줄이면 낱말에서 바꿈. halo: 무늬 위에서도 읽히게 둘레를 칠함
    let px = Math.round(x.px * ((TH.scale && TH.scale[x.f]) || 1));
    const f = () => {
      g.font = `${x.wt || 400} ${px}px ${FF[x.f] || FF.sans}`;
    };
    f();
    g.textAlign = x.al;
    g.fillStyle = x.col;
    const put = (s, y) => {
      if (x.halo) {
        g.save();
        g.strokeStyle = x.halo;
        g.lineWidth = px * 0.24;
        g.lineJoin = 'round';
        g.strokeText(s, x.x, y);
        g.restore();
      }
      g.fillText(s, x.x, y);
    };
    if ((x.max || 1) === 1) {
      while (x.w && g.measureText(x.s).width > x.w && px > 26) {
        px -= 3;
        f();
      }
      let s = x.s;
      if (x.w) while (g.measureText(s).width > x.w && s.length > 2) s = s.replace(/.…?$/u, '…');
      return put(s, x.y);
    }
    let l = wrapWords(g, x.s, x.w, x.max);
    while (px > x.px * 0.55 && l.some(s => g.measureText(s).width > x.w + 2)) {
      px -= 3;
      f();
      l = wrapWords(g, x.s, x.w, x.max);
    }
    l.forEach((s, i) => put(s, x.y + i * px * (x.lh || 1.1)));
  };
  const draw = async (g, it) => {
    for (const x of it) {
      if (x.t === 'fn') {
        g.save();
        x.f(g);
        g.restore();
      } else if (x.t === 'txt') {
        g.save();
        tx(g, x);
        g.restore();
      } else if (x.t === 'stk') {
        if (!imgs.has(x.id)) imgs.set(x.id, await stkImg(x.id, viaImg));
        const im = imgs.get(x.id);
        if (im) {
          const k = x.s / Math.max(im.naturalWidth, im.naturalHeight),
            w = im.naturalWidth * k,
            h = im.naturalHeight * k;
          g.save();
          g.translate(x.x + x.s / 2, x.y + x.s / 2);
          g.rotate(((x.rot || 0) * Math.PI) / 180);
          g.shadowColor = 'rgba(40,30,30,.20)';
          g.shadowBlur = 16;
          g.shadowOffsetY = 6;
          g.drawImage(im, -w / 2, -h / 2, w, h);
          g.restore();
        }
      } else if (x.t === 'pic') {
        const P = SHAPE[x.shape] || rr,
          at = o => P(g, x.x - o, x.y - o, x.w + o * 2, x.h + o * 2, x.r ? x.r + o : 0),
          mat = x.mat || 0;
        if (mat || x.sh) {
          const [a, b, dy] = x.sh || [0.14, 30, 8];
          g.save();
          g.shadowColor = `rgba(${x.shc || '60,40,35'},${a})`;
          g.shadowBlur = b;
          g.shadowOffsetY = dy;
          g.fillStyle = x.matCol || '#fff';
          at(mat);
          g.fill();
          g.restore();
        }
        if (!(await pic(g, x.p, x.x, x.y, x.w, x.h, x.r, x.shape))) {
          bad();
          g.fillStyle = TH.tint;
          at(0);
          g.fill();
        }
        if (x.line) {
          g.strokeStyle = x.line[1];
          g.lineWidth = x.line[0];
          at(x.line[2]);
          g.stroke();
        }
      } else if (x.t === 'card') {
        const [cc, cg] = canvas(x.w + x.pad * 2, x.h + x.pad + x.ft);
        cg.fillStyle = '#FFFEFB';
        cg.fillRect(0, 0, cc.width, cc.height);
        if (!(await pic(cg, x.p, x.pad, x.pad, x.w, x.h, 0))) bad();
        if (x.s) tx(cg, { s: x.s, x: cc.width / 2, y: x.pad + x.h + x.ft * 0.66, w: x.w, al: 'center', px: x.px, f: 'pen', col: TH.on });
        g.save();
        g.translate(x.x + x.w / 2, x.y + x.h / 2 + (x.ft - x.pad) / 2);
        g.rotate((x.rot * Math.PI) / 180);
        g.shadowColor = 'rgba(80,55,35,.28)';
        g.shadowBlur = 46;
        g.shadowOffsetY = 18;
        g.drawImage(cc, -cc.width / 2, -cc.height / 2);
        g.restore();
        cc.width = cc.height = 0;
      }
    }
  };
  return { tx, draw };
}
async function themed(TH, kit, { photos, cover, title, sub, foot, line, stats, facts, logs, days, D, viaImg }) {
  const { page, end, W, H } = kit,
    { tx, draw } = painter(TH, kit, viaImg);
  {
    const [c, g] = page('#fff');
    TH.bg(g, 0);
    await draw(g, TH.cover({ p: cover, title, sub, foot, line }, TH).it);
    if (TH.hi && TH.b) await draw(g, hello(TH));
    await end(c, g);
  }
  const inside = photos.length > 2 && cover ? photos.filter(p => p.p !== cover.p) : photos;
  let i = 1;
  for (const pg of plan(inside)) {
    const [c, g] = page('#fff');
    TH.bg(g, i);
    const { it } = TH.lay(pg, i, D(pg.l[0].d, pg.l[pg.l.length - 1].d), TH);
    await draw(g, it);
    if (TH.over)
      it.filter(x => x.t === 'pic' && !x.shape).forEach((x, k) =>
        mark(g, TH.over, (k + i) % 2 ? x.x + 14 : x.x + x.w - 14, x.y + (k % 2 ? x.h - 10 : 14), 58, '#000', (k + i) % 2 ? -0.25 : 0.25),
      );
    await end(c, g, i + 1);
    i++;
  }
  // 마지막 쪽: 숫자와 하루 리듬. 어떤 바탕에서도 읽히게 흰 판 위에
  if (days && days.length && logs && logs.length) {
    const [c, g] = page('#fff');
    TH.bg(g, i);
    const Q = { ink: TH.on, mute: TH.onMu, accent: TH.onAc, tint: TH.panelTint },
      x0 = 90,
      w0 = W - 180,
      x = x0 + 56,
      w = w0 - 112,
      h1 = TH.head;
    let y = 420;
    tx(g, { s: TH.end || '우리의 하루하루', x: x0 + 14, y: 250, px: h1.px, f: h1.f, wt: h1.wt, al: 'left', col: TH.accent, w: 1000 });
    tx(g, { s: sub, x: x0 + 18, y: 326, px: 34, f: 'sans', wt: 600, al: 'left', col: TH.mute, w: 1000 });
    g.save();
    g.shadowColor = 'rgba(40,30,40,.16)';
    g.shadowBlur = 40;
    g.shadowOffsetY = 12;
    g.fillStyle = TH.panel;
    rr(g, x0, 390, w0, H - 390 - 120, 44);
    g.fill();
    g.restore();
    await draw(g, [{ t: 'stk', id: TH.stk[1], x: W - 400, y: 120, s: 300, rot: 6 }]);
    y = 450;
    if (stats && stats.length) {
      const n = stats.length,
        gap = 20,
        bw = (w - gap * (n - 1)) / n;
      stats.forEach(([a, b], k) => {
        const bx = x + k * (bw + gap);
        g.fillStyle = Q.tint;
        rr(g, bx, y, bw, 170, 26);
        g.fill();
        g.textAlign = 'center';
        g.fillStyle = Q.mute;
        g.font = font(28, 600);
        g.fillText(a, bx + bw / 2, y + 60);
        g.fillStyle = Q.accent;
        g.font = font(48, 800);
        g.fillText(b, bx + bw / 2, y + 126);
      });
      y += 170 + 110;
    } else y += 60;
    const fs = (facts || []).slice(0, 3),
      rh = Math.min(108, (H - y - 310 - fs.length * 142) / days.length);
    y += drawRhythm(g, rhythmRows(logs, days), x, y, w, rh, 1.2) + 54;
    legend(g, x, y, 1.2);
    y += 70;
    for (const f of fs) {
      g.fillStyle = Q.tint;
      rr(g, x, y, w, 124, 24);
      g.fill();
      g.textAlign = 'left';
      g.fillStyle = Q.ink;
      g.font = font(34, 700);
      g.fillText(wrap(g, f.t, w - 80, 1)[0] || '', x + 40, y + 54);
      g.fillStyle = Q.mute;
      g.font = font(27, 500);
      g.fillText(wrap(g, f.s, w - 80, 1)[0] || '', x + 40, y + 96);
      y += 142;
    }
    await end(c, g, i + 1);
  }
}
// 사진 달력: 표지와 열두 달. 달마다 테마가 달라서 붓도 달마다 새로 (받아 둔 이모티콘은 같이 씀)
async function calendar({ y, name, line, marks, th = 'season' }, kit, { photos, cover, viaImg }) {
  const imgs = new Map(),
    hol = holidays(y),
    put = async (T, i, it) => {
      const [c, g] = kit.page('#fff');
      T.bg(g, i);
      await painter(T, kit, viaImg, imgs).draw(g, it);
      await kit.end(c, g);
    };
  const T0 = calTheme(th);
  await put(
    T0,
    0,
    th === 'season'
      ? calCover(T0, { y, p: cover, name, line }).it
      : T0.cover(
          { p: cover, title: `${name}의 ${y}년 달력`, sub: `${y}년 1월 ~ 12월`, foot: '우리 가족의 달력', line },
          th === 'diary' ? { ...T0, hi: String(y) } : T0,
        ).it,
  );
  const l = byMonth(photos.length > 12 && cover ? photos.filter(p => p.p !== cover.p) : photos);
  for (let m = 1; m <= 12; m++) {
    const T = calTheme(th, m);
    await put(T, m, monthPage(T, { y, m, key: th, p: l[m - 1], hol, marks }).it);
  }
}
/* ----- 책 만들기. load(p) → Blob. 사진을 먼저 모두 받아 두고(네 장씩), 한 쪽씩 그려서 바로 줄여 담음(휴대폰 메모리) ----- */
const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  SCRIPT = '"Grand Hotel","Nanum Pen Script",cursive',
  PEN = '"Nanum Pen Script","Grand Hotel",cursive';
export async function makeBook(
  { title, sub, foot, line, gender, cover, photos, stats, facts, logs, days, dayText, load, theme, cal },
  step = () => {},
) {
  const words = [title, sub, foot, line, ...photos.flatMap(p => [p.c, p.cap])].filter(Boolean).join('').slice(0, 1200);
  await fonts([words, ...(facts || []).flatMap(f => [f.t, f.s])].join(''));
  try {
    await Promise.all([document.fonts.load(`60px ${PEN}`, words), document.fonts.load(`60px ${SCRIPT}`, EN.join(''))]);
  } catch (_) {}
  const H2 = themeBy(theme),
    T = H2 || themeOf(gender),
    out = [],
    W = PG.w,
    H = PG.h,
    m = PG.m;
  let bad = 0,
    thumb = null,
    done = 0;
  const got = new Map(),
    D = (k, k2 = k) => {
      const [ko, age] = dayText(k),
        en = x => `${EN[+x.slice(5, 7) - 1]} ${+x.slice(8)}`;
      if (k2 === k) return { md: [k.slice(5, 7), k.slice(8)], ko, age, en: en(k) };
      const same = k.slice(0, 7) === k2.slice(0, 7);
      return {
        md: [k.slice(5, 7), k.slice(8)],
        ko: `${ko} ~ ${same ? dayText(k2)[0].replace(/^.*월 /, '') : dayText(k2)[0]}`,
        age: '',
        en: same ? `${en(k)} – ${+k2.slice(8)}` : en(k),
      };
    };
  {
    const q = [...new Map([...(cover ? [cover] : []), ...photos].map(p => [p.p, p])).values()],
      n = q.length;
    let one = Promise.resolve();
    await Promise.all(
      [0, 1, 2, 3].map(async () => {
        for (let p; (p = q.shift());) {
          try {
            let b = await load(p);
            if (n > 24 && b.size > 12e5)
              b = await (one = one.then(
                () => paper(b),
                () => paper(b),
              ));
            got.set(p.p, b);
          } catch (_) {}
          step(++done, n);
        }
      }),
    );
  }
  const use = photos.filter(p => got.has(p.p));
  bad = photos.length - use.length;
  if (!cover || !got.has(cover.p)) cover = use.find(p => p.star && tall(p)) || use.find(tall) || use[0] || null; // 끝내 못 받은 사진은 빈칸으로 두지 않고 뺌
  const viaImg = b =>
    new Promise((ok, no) => {
      const i = new Image(),
        u = URL.createObjectURL(b);
      i.onload = () => {
        ok(i);
        setTimeout(() => URL.revokeObjectURL(u), 60000);
      };
      i.onerror = () => {
        URL.revokeObjectURL(u);
        no(new Error('decode'));
      };
      i.src = u;
    });
  const bmp = async (p, plain) => {
    const b = got.get(p.p);
    if (!b) return null;
    if (!plain)
      try {
        const x = await createImageBitmap(b, { imageOrientation: 'from-image' });
        if (x && x.width > 1) return x;
      } catch (_) {}
    try {
      return await viaImg(b);
    } catch (_) {
      return null;
    }
  };
  // 사진 한 장 그리기: 먼저 회색을 깔고 그 위에 그린 뒤, 정말 그려졌는지 보고 비어 있으면 다른 방법으로 한 번 더
  const seen = (g, x, y, w, h) => {
    try {
      return [
        [0.5, 0.5],
        [0.25, 0.3],
        [0.75, 0.3],
        [0.3, 0.75],
        [0.7, 0.7],
      ].some(([a, c]) => {
        const d = g.getImageData(Math.round(x + w * a), Math.round(y + h * c), 1, 1).data;
        return Math.abs(d[0] - 211) + Math.abs(d[1] - 207) + Math.abs(d[2] - 203) > 3;
      });
    } catch (_) {
      return true;
    }
  };
  const pic = async (g, p, x, y, w, h, r, shape) => {
    for (const plain of [false, true]) {
      const im = await bmp(p, plain);
      if (!im) continue;
      let ok = false;
      try {
        const [sx, sy, sw, sh] = cropOf(im.naturalWidth || im.width, im.naturalHeight || im.height, w, h, p.x, p.y);
        g.save();
        (SHAPE[shape] || rr)(g, x, y, w, h, r);
        g.clip();
        g.fillStyle = 'rgb(211,207,203)';
        g.fillRect(x, y, w, h);
        g.drawImage(im, sx, sy, sw, sh, x, y, w, h);
        g.restore();
        ok = seen(g, x, y, w, h);
      } catch (_) {}
      if (im.close) im.close();
      if (ok) return true;
    }
    return false;
  };
  const page = bg => {
    const [c, g] = canvas(W, H);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    return [c, g];
  };
  const end = async (c, g, no) => {
    if (no && theme !== 'film') {
      g.fillStyle = T.mute;
      g.font = font(26, 500);
      g.textAlign = 'center';
      g.fillText(String(no), W / 2, H - 58);
    }
    const b = await blobOf(c);
    if (!thumb) {
      const [t, tg] = canvas(414, 585);
      tg.drawImage(c, 0, 0, 414, 585);
      thumb = await blobOf(t, 0.88);
    }
    out.push({ bytes: new Uint8Array(await b.arrayBuffer()), w: W, h: H });
    c.width = c.height = 0;
  };
  const script = (g, s, x, y, px, al = 'left', col = T.accent, w = 9999) => {
    g.textAlign = al;
    g.fillStyle = col;
    do {
      g.font = `400 ${px}px ${SCRIPT}`;
      px -= 4;
    } while (g.measureText(s).width > w && px > 40);
    g.fillText(s, x, y);
  };
  const ko = (g, s, x, y, px, al = 'left', col = T.mute, w = 600) => {
    g.textAlign = al;
    g.fillStyle = col;
    g.font = font(px, w);
    g.fillText(s, x, y);
  };
  const penText = (g, { s, x, y, w, al, px, max, col, up }) => {
    g.textAlign = al;
    g.fillStyle = col || T.pen;
    g.font = `400 ${px}px ${PEN}`;
    const l = wrapWords(g, s, w, max),
      lh = px * 1.08;
    l.forEach((t, i) => g.fillText(t, x, y + (up ? i - l.length + 1 : i) * lh));
  };
  const shade = (g, y0, a = 0.62) => {
    const q = g.createLinearGradient(0, y0, 0, H);
    q.addColorStop(0, 'rgba(24,14,12,0)');
    q.addColorStop(1, `rgba(24,14,12,${a})`);
    g.fillStyle = q;
    g.fillRect(0, y0, W, H - y0);
  };
  const blob = (g, x, y, r) => {
    g.fillStyle = T.tint;
    g.globalAlpha = 0.75;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.globalAlpha = 1;
  };
  const kit = {
    pic,
    page,
    end,
    T,
    m,
    W,
    H,
    bad: () => {
      bad++;
    },
  };
  if (cal) {
    await fontsOf(['jua', 'gowun', ...(cal.th === 'diary' ? ['gaegu'] : [])]);
    await calendar({ ...cal, line }, kit, { photos: use, cover, viaImg });
    return {
      blob: pdfOf(out, title),
      pages: out.length,
      thumb,
      bad,
      n: use.length,
      theme: 'cal',
      imgs: out.map(p => new Blob([p.bytes], { type: 'image/jpeg' })),
    };
  }
  if (H2) {
    await fontsOf(H2.font);
    await themed(H2, kit, { photos: use, cover, title, sub, foot, line, stats, facts, logs, days, D, viaImg });
    return {
      blob: pdfOf(out, title),
      pages: out.length,
      thumb,
      bad,
      n: use.length,
      theme,
      imgs: out.map(p => new Blob([p.bytes], { type: 'image/jpeg' })),
    };
  }
  // 표지: 세로 사진이면 한 쪽을 가득, 가로 사진이면 위에 크게
  {
    const big = cover && tall(cover),
      [c, g] = page(T.paper);
    if (big) {
      await pic(g, cover, 0, 0, W, H, 0);
      shade(g, H * 0.42, 0.74);
    } else if (cover) {
      blob(g, 160, H - 160, 520);
      await pic(g, cover, 0, 0, W, 1420, 0);
    }
    const w1 = big ? '#fff' : T.ink,
      w2 = big ? 'rgba(255,255,255,.88)' : T.mute,
      y = big ? H - 400 : 1760;
    script(g, 'Gia', W - m, y + 236, 100, 'right', big ? 'rgba(255,255,255,.95)' : T.accent);
    if (line) penText(g, { s: line, x: m, y: y - 170, w: W - m * 2, al: 'left', px: 100, max: 1, col: big ? '#fff' : T.pen });
    g.textAlign = 'left';
    g.fillStyle = w1;
    let px = 124;
    do {
      g.font = font(px, 800);
      px -= 6;
    } while (g.measureText(title).width > W - m * 2 && px > 60);
    g.fillText(title, m, y);
    ko(g, sub, m, y + 92, 42, 'left', w2, 500);
    g.fillStyle = big ? 'rgba(255,255,255,.5)' : T.accent;
    g.fillRect(m, y + 150, 90, 5);
    ko(g, foot, m, y + 230, 30, 'left', w2, 500);
    await end(c, g);
  }
  const inside = use.length > 2 && cover ? use.filter(p => p.p !== cover.p) : use;
  for (const pg of plan(inside)) {
    const L = lay(pg, T, D),
      [c, g] = page(L.bg);
    for (const x of L.it) {
      if (x.t === 'blob') blob(g, x.x, x.y, x.r);
      else if (x.t === 'shade') shade(g, H * 0.6);
      else if (x.t === 'script') script(g, x.s, x.x, x.y, x.px, x.al, x.col, x.w);
      else if (x.t === 'ko') ko(g, x.s, x.x, x.y, x.px, x.al, x.col);
      else if (x.t === 'pen') penText(g, x);
      else if (x.t === 'pic') {
        if (x.mat) {
          g.save();
          g.shadowColor = 'rgba(60,40,35,.18)';
          g.shadowBlur = 50;
          g.shadowOffsetY = 16;
          g.fillStyle = '#fff';
          rr(g, x.x - x.mat, x.y - x.mat, x.w + x.mat * 2, x.h + x.mat * 2, x.r + 6);
          g.fill();
          g.restore();
        }
        if (!(await pic(g, x.p, x.x, x.y, x.w, x.h, x.r))) {
          bad++;
          g.fillStyle = T.tint;
          rr(g, x.x, x.y, x.w, x.h, x.r);
          g.fill();
        }
      } else if (x.t === 'card') {
        const pad = 46,
          ft = x.s ? 170 : pad,
          [cc, cg] = canvas(x.w + pad * 2, x.h + pad + ft);
        cg.fillStyle = '#fff';
        cg.fillRect(0, 0, cc.width, cc.height);
        if (!(await pic(cg, x.p, pad, pad, x.w, x.h, 0))) bad++;
        if (x.s) penText(cg, { s: x.s, x: cc.width / 2, y: pad + x.h + 112, w: x.w, al: 'center', px: 84, max: 1, col: T.ink });
        g.save();
        g.translate(x.x + x.w / 2, x.y + x.h / 2);
        g.rotate((x.rot * Math.PI) / 180);
        g.shadowColor = 'rgba(60,40,35,.22)';
        g.shadowBlur = 70;
        g.shadowOffsetY = 26;
        g.drawImage(cc, -cc.width / 2, -cc.height / 2);
        g.restore();
        cc.width = cc.height = 0;
      }
    }
    await end(c, g, L.full ? 0 : out.length + 1);
  }
  // 마지막 쪽: 숫자와 하루 리듬
  if (days && days.length && logs && logs.length) {
    const [c, g] = page(T.paper);
    blob(g, W - 80, 160, 420);
    script(g, 'our little days', m, 290, 170);
    ko(g, sub, m, 356, 34);
    let y = 440;
    if (stats && stats.length) {
      const n = stats.length,
        gap = 22,
        w = (W - m * 2 - gap * (n - 1)) / n;
      stats.forEach(([a, b], i) => {
        const x = m + i * (w + gap);
        g.fillStyle = '#fff';
        rr(g, x, y, w, 186, 30);
        g.fill();
        g.strokeStyle = T.tint;
        g.lineWidth = 4;
        g.stroke();
        ko(g, a, x + w / 2, y + 66, 30, 'center');
        ko(g, b, x + w / 2, y + 136, 50, 'center', T.accent, 800);
      });
      y += 186 + 130;
    }
    const fs = (facts || []).slice(0, 3),
      rh = Math.min(118, (H - y - 330 - fs.length * 154) / days.length),
      hh = drawRhythm(g, rhythmRows(logs, days), m, y, W - m * 2, rh, 1.25);
    y += hh + 60;
    legend(g, m, y, 1.25);
    y += 90;
    for (const f of fs) {
      g.fillStyle = T.tint;
      rr(g, m, y, W - m * 2, 134, 26);
      g.fill();
      g.textAlign = 'left';
      g.fillStyle = T.ink;
      g.font = font(36, 700);
      g.fillText(wrap(g, f.t, W - 330, 1)[0] || '', m + 44, y + 58);
      g.fillStyle = T.mute;
      g.font = font(28, 500);
      g.fillText(wrap(g, f.s, W - 330, 1)[0] || '', m + 44, y + 102);
      y += 154;
    }
    await end(c, g, out.length + 1);
  }
  return {
    blob: pdfOf(out, title),
    pages: out.length,
    thumb,
    bad,
    n: use.length,
    theme: 'classic',
    imgs: out.map(p => new Blob([p.bytes], { type: 'image/jpeg' })),
  };
}
/* ----- 기록에서 찾은 재미있는 점: 센 값만 말하고, 좋다·나쁘다를 판단하지 않음 ----- */
export function facts(r, name, turn = 0) {
  if (!r || !(r.n >= 20) || !(r.days >= 3)) return [];
  const l = [],
    add = (t, s) => l.push({ t, s }),
    hm = m => (m >= 60 ? `${Math.floor(m / 60)}시간${Math.round(m % 60) ? ` ${Math.round(m % 60)}분` : ''}` : `${Math.round(m)}분`),
    h12 = h => `${h % 24 < 12 ? '오전' : '오후'} ${h % 12 || 12}시`,
    sum = a => (a || []).reduce((x, y) => x + y, 0),
    jong = (name.charCodeAt(name.length - 1) - 44032) % 28 > 0,
    nm = name + (jong ? '이는' : '는');
  const peak = a => {
    let b = 0,
      v = -1;
    for (let i = 0; i < 24; i++) {
      const x = a[i] + a[(i + 1) % 24] + a[(i + 2) % 24];
      if (x > v) {
        v = x;
        b = i;
      }
    }
    return [b, v];
  };
  if (r.pooN >= 10 && r.pooF / r.pooN >= 0.5)
    add(`응가의 ${Math.round((r.pooF / r.pooN) * 100)}%는 먹고 한 시간 안에 해요`, `응가 ${r.pooN}번 가운데 ${r.pooF}번이 그랬어요.`);
  if (sum(r.fh) >= 30) {
    const [b, v] = peak(r.fh);
    add(
      `${nm} ${h12(b)}~${h12(b + 3).replace(b < 12 && b + 3 >= 12 ? '' : /^(?:오전|오후) /, '')}에 가장 자주 먹어요`,
      `지금까지 수유의 ${Math.round((v / sum(r.fh)) * 100)}%가 이 세 시간에 있었어요.`,
    );
  }
  if (r.ml >= 1000)
    add(`지금까지 젖병으로 ${(r.ml / 1000).toFixed(1)}리터를 먹었어요`, `200ml 우유갑으로 ${Math.round(r.ml / 200)}개쯤 되는 양이에요.`);
  if (r.sleep && r.sleep.n >= 5 && r.sleep.m >= 60) {
    const d = new Date(+new Date(r.sleep.at) + KST);
    add(`가장 길게 잔 기록은 ${hm(r.sleep.m)}이에요`, `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${h12(d.getUTCHours())}쯤 잠들었을 때예요.`);
  }
  if (r.gap && r.gap.nn >= 12 && r.gap.now)
    add(
      `요즘은 평균 ${hm(r.gap.now)}마다 먹어요`,
      r.gap.on >= 20 && r.gap.old && r.gap.now - r.gap.old >= 10
        ? `전보다 ${hm(r.gap.now - r.gap.old)}쯤 길어졌어요. 최근 3일 기록이에요.`
        : '최근 3일 기록으로 셌어요.',
    );
  if (r.top && r.top.length >= 2 && r.top[0].n >= 20)
    add(
      `기록을 가장 많이 남긴 사람은 ${r.top[0].name}예요`.replace(
        /([가-힣])예요$/,
        (m, c) => c + ((c.charCodeAt(0) - 44032) % 28 > 0 ? '이에요' : '예요'),
      ),
      `${r.top[0].n}번 남겼어요. 고맙다고 한마디 건네 보면 어때요?`,
    );
  if (r.pooN >= 10) {
    const [b, v] = peak(r.ph);
    add(`응가는 ${h12(b)}부터 세 시간 사이에 가장 많아요`, `응가 ${r.pooN}번 가운데 ${v}번이 이때였어요.`);
  }
  if (r.bl + r.br >= 7200) {
    const p = Math.round((r.br / (r.bl + r.br)) * 100);
    add(
      p === 50 ? '모유는 양쪽을 똑같이 먹었어요' : `모유는 ${p > 50 ? '오른쪽' : '왼쪽'}을 조금 더 먹었어요`,
      `왼쪽 ${100 - p}%, 오른쪽 ${p}%예요. 모두 ${hm((r.bl + r.br) / 60)} 동안 먹었어요.`,
    );
  }
  if (r.night && r.night.c >= 7 && r.night.old - r.night.now >= 0.5)
    add(`새벽 수유가 하루 ${r.night.old}번에서 ${r.night.now}번으로 줄었어요`, '밤 12시부터 아침 6시까지, 최근 3일과 그 전을 견줬어요.');
  if (r.busy && r.busy.n >= 10) {
    const [, m, d] = r.busy.d.split('-');
    add(`가장 바빴던 날은 ${+m}월 ${+d}일이에요`, `하루에 ${r.busy.n}개나 기록했어요.`);
  }
  const k = l.length ? ((turn % l.length) + l.length) % l.length : 0;
  return [...l.slice(k), ...l.slice(0, k)];
}
