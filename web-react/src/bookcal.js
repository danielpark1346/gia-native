// 나모가 만드는 사진 달력(A4 13쪽): 표지 + 열두 달. 달마다 그 계절에 맞는 색과 그림
import { PG, FF, asp, tall, says, themeFrom, themeBy, stkOf } from './booktheme.js';
const { w: W, h: H } = PG,
  pad = n => String(n).padStart(2, '0'),
  key = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`,
  addK = (k, n) => new Date(Date.parse(k + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10),
  wd = k => new Date(k + 'T00:00:00Z').getUTCDay();

/* ----- 공휴일 (관공서의 공휴일에 관한 규정, 노동절·제헌절은 2026년부터) ----- */
// 음력으로 정하는 날의 양력 날짜: 설날, 부처님오신날, 추석
const LUNAR = {
  2027: ['02-07', '05-13', '09-15'],
  2028: ['01-27', '05-02', '10-03'],
  2029: ['02-13', '05-20', '09-22'],
  2030: ['02-03', '05-09', '09-12'],
  2031: ['01-23', '05-28', '10-01'],
  2032: ['02-11', '05-16', '09-19'],
  2033: ['01-31', '05-06', '09-08'],
  2034: ['02-19', '05-25', '09-27'],
  2035: ['02-08', '05-15', '09-16'],
  2036: ['01-28', '05-03', '10-04'],
};
export const calYears = Object.keys(LUNAR).map(Number);
// → { '2027-02-07': '설날', … }. 대체공휴일: 설·추석 연휴는 일요일이나 다른 공휴일과 겹칠 때, 국경일·노동절·어린이날·부처님오신날·성탄절은 토·일요일이나 다른 공휴일과 겹칠 때 다음 평일
export function holidays(y) {
  const L = LUNAR[y];
  if (!L) return null;
  const out = {},
    sub = [],
    put = (k, n) => {
      out[k] = out[k] ? out[k] + '·' + n : n;
    },
    twice = k => out[k] && out[k].includes('·');
  const big = [
      [`${y}-${L[0]}`, '설날'],
      [`${y}-${L[2]}`, '추석'],
    ],
    one = [
      ['03-01', '삼일절'],
      ['05-01', '노동절'],
      ['05-05', '어린이날'],
      [L[1], '부처님오신날'],
      ['07-17', '제헌절'],
      ['08-15', '광복절'],
      ['10-03', '개천절'],
      ['10-09', '한글날'],
      ['12-25', '성탄절'],
    ].map(([d, n]) => [`${y}-${d}`, n]);
  put(`${y}-01-01`, '새해 첫날');
  put(`${y}-06-06`, '현충일');
  for (const [k, n] of one) put(k, n);
  for (const [k, n] of big) {
    put(addK(k, -1), n + ' 연휴');
    put(k, n);
    put(addK(k, 1), n + ' 연휴');
  }
  for (const [k, n] of big)
    for (const d of [-1, 0, 1]) {
      const x = addK(k, d);
      if (wd(x) === 0 || twice(x)) sub.push([addK(k, 1), n]);
    }
  for (const [k, n] of one) if ([0, 6].includes(wd(k)) || (twice(k) && !/연휴|설날|추석/.test(out[k]))) sub.push([k, n]);
  for (const [k] of sub.sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    let x = addK(k, 1);
    while (out[x] || [0, 6].includes(wd(x))) x = addK(x, 1);
    out[x] = '대체공휴일';
  }
  return out;
}
// 한 달의 주들: [[null, null, …, 1], [2 … 8] …] (일요일부터)
export function weeks(y, m) {
  const f = wd(key(y, m, 1)),
    n = new Date(Date.UTC(y, m, 0)).getUTCDate(),
    l = [...Array(f).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)];
  while (l.length % 7) l.push(null);
  return Array.from({ length: l.length / 7 }, (_, i) => l.slice(i * 7, i * 7 + 7));
}

/* ----- 열두 달의 색과 그림 ----- */
const R = (n, bg, pal, ink, m, st, o, x = {}) => ({
  n,
  b: 'night',
  f: 'jua',
  bg,
  pal,
  pt: { k: 'none' },
  c: { ink, accent: pal[0] },
  m,
  r: 'round',
  st,
  o,
  ...x,
});
const S = (e, at, s, n, c) => ({ e, at, s, n, ...(c ? { c } : {}) });
const MONTH = [
  R(
    '눈 오는 날',
    ['#D9EAF8', '#F3F9FF'],
    ['#2F7FC1', '#E4626F', '#9CCFEA'],
    '#23405C',
    [S('snow', 'scatter', 60, 24, '#FFFFFF'), S('⛄', 'corner', 130, 3)],
    [101, 119, 110],
    '❄️',
  ),
  R(
    '설날과 사랑',
    ['#FFE9E2', '#FFF6EE'],
    ['#D9483B', '#F2A93B', '#F48C7F'],
    '#54302A',
    [S('heart', 'scatter', 40, 18, '#F9C2B4'), S('🪁', 'corner', 120, 3)],
    [104, 111, 109],
    '🎀',
  ),
  R(
    '새싹',
    ['#E6F4D8', '#FAFCEB'],
    ['#4E9A51', '#F2BE45', '#A7D08A'],
    '#2F4A2F',
    [S('leaf', 'scatter', 60, 16, '#BFE0A2'), S('🌱', 'corner', 120, 4)],
    [127, 101, 119],
    '🦋',
  ),
  R(
    '벚꽃',
    ['#FFE1EA', '#FFF6F5'],
    ['#E0668A', '#9CCB8F', '#F9C6D3'],
    '#5A3340',
    [S('petal', 'rain', 46, 34, '#F9B8CA'), S('🌸', 'corner', 130, 6)],
    [109, 127, 114],
    '🌸',
  ),
  R(
    '어린이날',
    ['#FFF0C9', '#FFFBEA'],
    ['#EE7B30', '#4BA3C7', '#7BB661'],
    '#4E3A1E',
    [S('confetti', 'scatter', 40, 26, '#8CCBE6'), S('🎈', 'corner', 130, 5)],
    [124, 120, 125],
    '🎈',
  ),
  R(
    '비 오는 날',
    ['#DDE5FA', '#F4F6FF'],
    ['#5B76D1', '#8C6BC8', '#7CC4B8'],
    '#2D3760',
    [S('drop', 'rain', 40, 30, '#B5C6F2'), S('🐸', 'corner', 120, 3)],
    [126, 122, 116],
    '☂️',
  ),
  R(
    '바다',
    ['#BFE9F2', '#EAFAFB'],
    ['#1583A8', '#FF8A5B', '#6CCBD6'],
    '#14475A',
    [S('bubble', 'scatter', 56, 18, '#FFFFFF'), S('🐳', 'corner', 140, 3)],
    [107, 124, 113],
    '🐚',
    { pt: { k: 'wave', c: '#D8F2F7' } },
  ),
  R(
    '수박',
    ['#DDF4DC', '#F8FDEF'],
    ['#2F9152', '#E4515B', '#A6DBA0'],
    '#1F4A31',
    [S('sparkle', 'scatter', 44, 18, '#B7E3B2'), S('🍉', 'corner', 130, 4)],
    [105, 119, 102],
    '🍉',
  ),
  R(
    '한가위',
    ['#FBE7C2', '#FFF8E8'],
    ['#B4631F', '#7D5BA6', '#E9B44C'],
    '#4F3418',
    [S('dot', 'scatter', 40, 16, '#F6D596'), S('🌾', 'corner', 130, 5)],
    [125, 111, 104],
    '🌕',
  ),
  R(
    '단풍',
    ['#FBE3CC', '#FFF5EA'],
    ['#C4532A', '#E0A03B', '#8A6A3B'],
    '#532C1B',
    [S('maple', 'scatter', 80, 16, '#F0B48C'), S('🍁', 'corner', 130, 5)],
    [127, 101, 118],
    '🍁',
  ),
  R(
    '낙엽',
    ['#EFE1D2', '#FBF5EE'],
    ['#8C5A33', '#C98A4B', '#A9A37A'],
    '#40291A',
    [S('ginkgo', 'scatter', 70, 16, '#E6C58F'), S('🍂', 'corner', 130, 5)],
    [122, 108, 123],
    '🌰',
  ),
];
const cache = [];
export const monthTheme = m => (m === 12 ? themeBy('xmas') : cache[m] || (cache[m] = themeFrom(MONTH[m - 1])));
const COVER = R(
  '표지',
  ['#FFF3E4', '#FFE9EE'],
  ['#E3557F', '#F2A93B', '#4BA3C7'],
  '#4A2F38',
  [S('confetti', 'scatter', 36, 22, '#F7C6D3'), S('🌼', 'corner', 120, 5)],
  [114, 120, 125],
  '🌼',
);
/* ----- 달력 테마 열 가지: 사계절(달마다 색이 바뀜) + 앨범 테마 아홉 가지 ----- */
export const CALS = ['season', 'polaroid', 'cloud', 'film', 'magazine', 'garden', 'diary', 'candy', 'gallery', 'moon'];
export const calName = k => (k && k !== 'season' && themeBy(k) ? themeBy(k).name : '사계절');
export const calTheme = (k, m) => (k && k !== 'season' && themeBy(k)) || (m ? monthTheme(m) : coverTheme());
// 다음 달력 테마: 열 가지를 다 볼 때까지 겹치지 않게
export function nextCal(seen, r = Math.random()) {
  let u = (Array.isArray(seen) ? seen : []).filter(k => CALS.includes(k)),
    l = CALS.filter(k => !u.includes(k));
  if (!l.length) {
    u = u.slice(-3);
    l = CALS.filter(k => !u.includes(k));
  }
  const k = l[Math.min(l.length - 1, Math.floor(r * l.length))];
  return [k, [...u, k]];
}
// 테마마다 사진을 붙이는 모양
function shot(T, k, p, x, y, w, h, m) {
  x = Math.round(x);
  y = Math.round(y);
  const pic = (o = {}, a = 0) => ({ t: 'pic', p, x: x + a, y: y + a, w: w - a * 2, h: h - a * 2, r: 56, ...o }),
    sh = { sh: [0.2, 46, 16], shc: T.shc || '60,45,40' },
    c = (T.pal || [T.accent])[m % (T.pal || [1]).length];
  if (k === 'polaroid')
    return [
      { t: 'card', p, x: x + 34, y: y + 30, w: w - 68, h: h - 130, pad: 34, ft: 76, s: '', px: 60, rot: m % 2 ? -2 : 2 },
      F(g => {
        g.save();
        g.translate(x + w / 2, y + 6);
        g.rotate(m % 2 ? -0.05 : 0.05);
        g.globalAlpha = 0.85;
        g.fillStyle = T.tapes[m % T.tapes.length];
        g.fillRect(-135, -32, 270, 64);
        g.restore();
      }),
    ];
  if (k === 'film')
    return [
      F(g => {
        g.fillStyle = T.strip;
        g.fillRect(0, y - 74, W, h + 148);
        g.fillStyle = T.paper;
        for (let a = 22; a < W; a += 66) {
          box(g, a, y - 58, 34, 26, 7);
          g.fill();
          box(g, a, y + h + 32, 34, 26, 7);
          g.fill();
        }
      }),
      pic({ r: 8 }),
    ];
  if (k === 'magazine') return [pic({ r: 0 })];
  if (k === 'gallery') return [pic({ r: 0, mat: 46, line: [20, T.frames[m % T.frames.length], 56], sh: [0.28, 46, 22], shc: '60,50,40' }, 66)];
  if (k === 'garden') return [pic({ ...(h > w * 1.1 ? { shape: 'arch' } : {}), r: 44, line: [5, T.line, 20] }, 20)];
  if (k === 'diary') return [pic({ r: 12, mat: 22, line: [8, T.on, 22] }, 22)];
  if (k === 'candy') return [pic({ r: 130, mat: 20, line: [12, c, 20] }, 20)];
  if (k === 'moon') return [pic({ r: 46, line: [4, T.accent, 18], ...sh }, 18)];
  return [pic({ mat: 18, ...sh })];
}
export const coverTheme = () => cache[0] || (cache[0] = themeFrom(COVER));
const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const F = f => ({ t: 'fn', f }),
  txt = (s, x, y, px, o = {}) => (s ? [{ t: 'txt', s: String(s), x, y, px, f: 'sans', wt: 400, al: 'left', max: 1, ...o }] : []);
const box = (g, x, y, w, h, r) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};

// 날짜 칸. marks: { '2027-03-17': [{ t: '지아 백일', c: 'baby'|'ev' }] }
function table(T, y, m, hol, marks, X, Y, w, h) {
  return F(g => {
    const ws = weeks(y, m),
      P = 34,
      cw = (w - P * 2) / 7,
      hd = 84,
      rh = (h - hd - P) / ws.length,
      RED = '#D6323C',
      BLUE = '#2F6FC4',
      fit = (s, max) => {
        s = String(s);
        if (g.measureText(s).width <= max) return s;
        while (s.length > 1 && g.measureText(s + '…').width > max) s = [...s].slice(0, -1).join('');
        return s + '…';
      };
    g.save();
    g.shadowColor = 'rgba(40,30,40,.16)';
    g.shadowBlur = 40;
    g.shadowOffsetY = 12;
    g.fillStyle = T.panel;
    box(g, X, Y, w, h, 44);
    g.fill();
    g.restore();
    g.textAlign = 'center';
    '일월화수목금토'.split('').forEach((c, i) => {
      g.fillStyle = i === 0 ? RED : i === 6 ? BLUE : T.on;
      g.font = `700 32px ${FF.sans}`;
      g.fillText(c, X + P + cw * (i + 0.5), Y + 58);
    });
    ws.forEach((wk, r) => {
      const ry = Y + hd + r * rh;
      g.strokeStyle = T.panelTint;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(X + P, ry);
      g.lineTo(X + w - P, ry);
      g.stroke();
      wk.forEach((d, c) => {
        if (!d) return;
        const k = key(y, m, d),
          cx = X + P + cw * c,
          hn = hol && hol[k],
          ms = (marks && marks[k]) || [],
          baby = ms.find(q => q.c === 'baby');
        if (baby) {
          g.fillStyle = '#FFE1EA';
          box(g, cx + 5, ry + 7, cw - 10, rh - 13, 18);
          g.fill();
        }
        g.textAlign = 'left';
        g.fillStyle = hn || c === 0 ? RED : c === 6 ? BLUE : T.on;
        g.font = `700 42px ${FF.sans}`;
        g.fillText(String(d), cx + 16, ry + 52);
        let ty = ry + 84;
        const line = (s, col, wt = 600) => {
          if (ty > ry + rh - 8) return;
          g.font = `${wt} 23px ${FF.sans}`;
          g.fillStyle = col;
          g.fillText(fit(s, cw - 26), cx + 16, ty);
          ty += 28;
        };
        if (hn) {
          g.font = `600 23px ${FF.sans}`;
          const s = hn,
            r1 = cw - 30 - (d > 9 ? 62 : 38);
          if (g.measureText(s).width <= r1) {
            g.textAlign = 'right';
            g.fillStyle = RED;
            g.fillText(s, cx + cw - 12, ry + 44);
            g.textAlign = 'left';
          } else line(s, RED);
        }
        for (const q of ms.slice(0, 3)) line((q.c === 'baby' ? '🎂 ' : '· ') + q.t, q.c === 'baby' ? '#C22F63' : T.on, q.c === 'baby' ? 700 : 500);
      });
    });
  });
}
// 한 달: 위에는 사진과 달 이름, 아래에는 날짜
export function monthPage(T, { y, m, p, hol, marks, key: K = 'season' }) {
  const n = weeks(y, m).length,
    gh = n > 5 ? 1000 : 930,
    gy = H - 70 - gh,
    top = 110,
    ph = gy - top - (K === 'film' ? 100 : 60),
    it = [],
    L = m % 2 === 1,
    mg = K === 'magazine',
    nf = K === 'season' ? 'jua' : T.f1,
    tf = { f: nf, wt: K === 'season' ? 400 : T.w1 },
    num = T.pal && K === 'candy' ? T.pal[m % T.pal.length] : T.accent;
  const cap = p ? says(p, 40) : '',
    stkId = stkOf({ l: p ? [p] : [] }, m, T.stk);
  if (p && tall(p) && K !== 'film') {
    const w = Math.round(Math.min(860, ph * Math.max(0.72, Math.min(0.86, asp(p))))),
      x = L ? 90 : W - 90 - w,
      tx = L ? x + w + 70 : x - 70,
      al = L ? 'left' : 'right',
      tw = W - w - 90 - 70 - 70;
    it.push(
      ...(mg ? shot(T, K, p, L ? 0 : W - w - 50, 0, w + 50, top + ph, m) : shot(T, K, p, x, top, w, ph, m)),
      ...txt(m, tx, top + 330, 380, { ...tf, col: num, al, w: tw }),
      ...txt(EN[m - 1], tx, top + 440, 96, { f: 'script', col: T.ink, al, w: tw }),
      ...txt(y, tx, top + 528, 44, { ...tf, col: T.mute, al }),
      ...txt(cap, tx, top + 640, 62, { f: 'pen', col: T.ink, al, w: tw, max: 3 }),
      {
        t: 'stk',
        id: stkId,
        x: Math.round(L ? Math.min(W - 390, tx + tw / 2 - 150) : Math.max(90, tx - tw / 2 - 150)),
        y: top + ph - 320,
        s: 300,
        rot: L ? 6 : -6,
      },
    );
  } else {
    const w = W - 180,
      h = p ? Math.min(ph - 210, Math.round(w / Math.max(1.25, Math.min(1.8, asp(p))))) : 0,
      py = top + (ph - 210 - h) / 2;
    if (p)
      it.push(
        ...(mg
          ? shot(T, K, p, 0, 0, W, Math.round(py + h), m)
          : shot(T, K, p, 90, K === 'film' ? Math.max(py, 130) : py, w, K === 'film' ? h - 30 : h, m)),
      );
    const by = gy - 62;
    it.push(
      ...txt(m, 104, by, 230, { ...tf, col: num, w: 290 }),
      ...txt(EN[m - 1], m > 9 ? 400 : 270, by - 84, 100, { f: 'script', col: T.ink, w: 420 }),
      ...txt(y, m > 9 ? 402 : 274, by + 6, 46, { ...tf, col: T.mute }),
      ...txt(cap, W - 420, by - 30, 64, { f: 'pen', col: T.ink, al: 'right', w: W - 420 - (m > 9 ? 790 : 640), max: 2, lh: 1 }),
      { t: 'stk', id: stkId, x: W - 390, y: Math.round(by - 238), s: 290, rot: 6 },
    );
  }
  it.push(table(T, y, m, hol, marks, 90, gy, W - 180, gh));
  return { it };
}
export function calCover(T, { y, p, name, line }) {
  const s = 1130;
  return {
    it: [
      ...(p
        ? [
            {
              t: 'pic',
              p,
              x: (W - s) / 2,
              y: 190,
              w: s,
              h: Math.round(s * 1.12),
              shape: 'arch',
              r: 0,
              mat: 26,
              line: [8, T.accent, 52],
              sh: [0.18, 50, 18],
              shc: '60,45,40',
            },
          ]
        : []),
      ...txt(y, W / 2, 1880, 400, { f: 'jua', al: 'center', col: T.accent, halo: '#FFFFFF', w: W - 200 }),
      ...txt(`${name}의 달력`, W / 2, 2030, 116, { f: 'jua', al: 'center', col: T.ink, w: W - 300 }),
      ...txt(line, W / 2, 2130, 66, { f: 'pen', al: 'center', col: T.ink, w: W - 400 }),
      { t: 'stk', id: 101, x: 70, y: 1270, s: 330, rot: -8 },
      { t: 'stk', id: 125, x: W - 410, y: 1270, s: 340, rot: 8 },
    ],
  };
}
// 사진을 달에 나눔: 그 달에 찍은 것 먼저, 나머지는 차례대로. 모자라면 다시 씀
export function byMonth(photos) {
  const out = Array(12).fill(null),
    left = [...photos];
  for (let m = 0; m < 12; m++) {
    const i = left.findIndex(p => +String(p.d || '').slice(5, 7) === m + 1);
    if (i >= 0) out[m] = left.splice(i, 1)[0];
  }
  for (let m = 0; m < 12; m++) if (!out[m]) out[m] = left.shift() || null;
  const have = photos.length ? photos : [];
  for (let m = 0, k = 0; m < 12; m++) if (!out[m] && have.length) out[m] = have[k++ % have.length];
  return out;
}
