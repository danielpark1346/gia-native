// 나모가 만드는 앨범의 테마 열 가지. 여기서는 '무엇을 어디에 놓을지'만 정하고(글자·숫자로 된 목록), 그리는 일은 book.js 가 함
// 놓는 것 → pic 사진 · card 폴라로이드 · txt 글 · stk 이모티콘 · fn 장식 그림
export const PG = { w: 1654, h: 2339, m: 110 };
const { w: W, h: H, m: M } = PG;
export const FF = {
  sans: '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Noto Sans KR",sans-serif',
  script: '"Grand Hotel","Nanum Pen Script",cursive',
  pen: '"Nanum Pen Script","Grand Hotel",cursive',
  jua: 'GiaJua,"Pretendard Variable",Pretendard,"Apple SD Gothic Neo",sans-serif',
  gowun: 'GiaGowun,"Apple SD Gothic Neo","Noto Serif KR",serif',
  gaegu: 'GiaGaegu,"Nanum Pen Script",cursive',
};
export const asp = p => (p.w && p.h ? p.w / p.h : 1),
  tall = p => asp(p) < 0.95;
const lim = (v, a, b) => Math.max(a, Math.min(b, v)),
  cut = (s, n) => {
    const t = [
      ...String(s || '')
        .replace(/\s+/g, ' ')
        .trim(),
    ];
    return t.length > n ? t.slice(0, n - 1).join('') + '…' : t.join('');
  };
export const says = (p, n = 60) => cut(p.c || p.cap, n);
const capOf = l => says(l.find(p => says(p)) || l[0]);
// 쪽마다 늘 같은 모양이 나오는 난수
export const rnd = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ----- 사진 1~3장을 덜 잘리게 놓기: 여러 모양을 다 재 보고 가장 덜 잘리는 것 ----- */
const loss = (a, w, h) => {
  const b = w / h;
  return 1 - Math.min(a / b, b / a);
};
export function grid(l, w, max, gap = 28) {
  // → { b: [[x, y, w, h]…], h: 쓴 높이 }
  const a = l.map(asp),
    n = l.length;
  let best = null;
  const tryIt = (b, h) => {
    if (b.some(r => r[2] < w * 0.28 || r[3] < 300)) return;
    const c = b.reduce((s, r, i) => s + loss(a[i], r[2], r[3]) ** 1.4, 0) / n + 0.22 * (1 - h / max);
    if (!best || c < best.c) best = { c, h, b: b.map(r => r.map(Math.round)) };
  };
  for (let k = 1; k >= 0.44; k -= 0.07) {
    const h = max * k;
    if (n === 1) {
      tryIt([[0, 0, w, h]], h);
      continue;
    }
    for (let s = 0.34; s <= 0.67; s += 0.055) {
      const h1 = (h - gap) * s,
        h2 = h - gap - h1,
        w1 = (w - gap) * s,
        w2 = w - gap - w1;
      if (n === 2) {
        tryIt(
          [
            [0, 0, w, h1],
            [0, h1 + gap, w, h2],
          ],
          h,
        );
        tryIt(
          [
            [0, 0, w1, h],
            [w1 + gap, 0, w2, h],
          ],
          h,
        );
        continue;
      }
      for (let q = 0.38; q <= 0.63; q += 0.06) {
        const a1 = (w - gap) * q,
          a2 = w - gap - a1,
          b1 = (h - gap) * q,
          b2 = h - gap - b1;
        tryIt(
          [
            [0, 0, w, h1],
            [0, h1 + gap, a1, h2],
            [a1 + gap, h1 + gap, a2, h2],
          ],
          h,
        );
        tryIt(
          [
            [0, 0, a1, h1],
            [a1 + gap, 0, a2, h1],
            [0, h1 + gap, w, h2],
          ],
          h,
        );
        tryIt(
          [
            [0, 0, w1, h],
            [w1 + gap, 0, w2, b1],
            [w1 + gap, b1 + gap, w2, b2],
          ],
          h,
        );
        tryIt(
          [
            [0, 0, w1, b1],
            [0, b1 + gap, w1, b2],
            [w1 + gap, 0, w2, h],
          ],
          h,
        );
      }
    }
  }
  return best;
}
// 한 장: 사진 모양 그대로 (너무 길쭉하면 조금만 자름)
const one = (p, w, h, lo = 0.72, hi = 1.6) => {
  const a = lim(asp(p), lo, hi),
    k = Math.min(w, h * a);
  return [Math.round(k), Math.round(k / a)];
};
const diag = l => l.length === 2 && l.every(tall); // 세로 사진 둘은 어긋나게 놓아야 안 잘림

/* ----- 이모티콘: 글에 맞는 것을 먼저, 없으면 테마에 어울리는 것을 번갈아 ----- */
const WORDS = [
  [/백일|생일|첫돌|돌잔치|축하|파티/, 120],
  [/목욕|씻|물놀이|수영/, 107],
  [/잠|자는|코~|쿨쿨|쌔근|꿈|새근|낮잠/, 108],
  [/맘마|분유|수유|먹|냠|이유식|우유/, 105],
  [/뽀뽀/, 109],
  [/사랑|하트|이쁜|예쁜/, 104],
  [/안아|품에|꼭 안/, 122],
  [/까꿍|짜잔|안녕/, 101],
  [/산책|나들이|여행|외출|드라이브|바다|공원/, 127],
  [/놀|장난감|신나/, 124],
  [/웃|까르르|미소|ㅋ/, 113],
  [/꽃|선물|고마/, 111],
  [/함께|같이|가족|할머니|할아버지|이모|삼촌|엄마|아빠/, 125],
  [/최고|멋|대단|첫 ?걸음|뒤집/, 102],
  [/사진|찰칵/, 117],
];
export function stkOf(pg, i, set) {
  const s = pg.l.map(p => says(p)).join(' '),
    w = WORDS.filter(([r]) => r.test(s)).map(x => x[1]);
  return w.length ? w[i % w.length] : set[i % set.length];
}

/* ----- 장식 그림 ----- */
const TAU = Math.PI * 2,
  dot = (g, x, y, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
const star = (g, x, y, r, c, n = 5, k = 0.45, a = -Math.PI / 2) => {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const q = i % 2 ? r * k : r,
      t = a + (i * Math.PI) / n;
    g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q);
  }
  g.closePath();
  g.fill();
};
const heart = (g, x, y, r, c) => {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x, y + r * 0.95);
  g.bezierCurveTo(x - r * 1.7, y - r * 0.15, x - r * 0.8, y - r * 1.25, x, y - r * 0.4);
  g.bezierCurveTo(x + r * 0.8, y - r * 1.25, x + r * 1.7, y - r * 0.15, x, y + r * 0.95);
  g.fill();
};
const cloud = (g, x, y, s, c) => {
  g.fillStyle = c;
  g.beginPath();
  for (const [a, b, r] of [
    [-1.1, 0.12, 0.52],
    [-0.45, -0.32, 0.68],
    [0.4, -0.22, 0.6],
    [1.05, 0.14, 0.5],
    [0, 0.2, 0.6],
  ]) {
    g.moveTo(x + (a + r) * s, y + b * s);
    g.arc(x + a * s, y + b * s, r * s, 0, TAU);
  }
  g.rect(x - 1.1 * s, y + 0.1 * s, 2.15 * s, 0.54 * s);
  g.fill();
};
const flower = (g, x, y, r, c, mid = '#FFD66B', n = 5, a = 0) => {
  for (let i = 0; i < n; i++) {
    const t = a + (i * TAU) / n;
    g.save();
    g.translate(x + Math.cos(t) * r * 0.62, y + Math.sin(t) * r * 0.62);
    g.rotate(t);
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(0, 0, r * 0.56, r * 0.42, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  dot(g, x, y, r * 0.3, mid);
};
const leaf = (g, x, y, r, a, c) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(r * 0.5, -r * 0.42, r, 0);
  g.quadraticCurveTo(r * 0.5, r * 0.42, 0, 0);
  g.fill();
  g.restore();
};
const vine = (g, x, y, n, step, a, c, R) => {
  let t = a;
  g.strokeStyle = c;
  g.lineWidth = 5;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const nx = x + Math.cos(t) * step,
      ny = y + Math.sin(t) * step;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(nx, ny);
    g.stroke();
    leaf(g, nx, ny, step * 0.95, t - 0.9, c);
    leaf(g, nx, ny, step * 0.85, t + 0.9, c);
    x = nx;
    y = ny;
    t += (R() - 0.5) * 0.34;
  }
  leaf(g, x, y, step, t, c);
};
const tape = (g, x, y, w, h, rot, c, kind = 0) => {
  g.save();
  g.translate(x, y);
  g.rotate((rot * Math.PI) / 180);
  g.globalAlpha = 0.82;
  g.beginPath();
  const z = 9,
    n = Math.round(h / z / 2);
  g.moveTo(-w / 2, -h / 2);
  g.lineTo(w / 2, -h / 2);
  for (let i = 0; i < n; i++) {
    g.lineTo(w / 2 - z, -h / 2 + ((i + 0.5) * h) / n);
    g.lineTo(w / 2, -h / 2 + ((i + 1) * h) / n);
  }
  g.lineTo(-w / 2, h / 2);
  for (let i = 0; i < n; i++) {
    g.lineTo(-w / 2 + z, h / 2 - ((i + 0.5) * h) / n);
    g.lineTo(-w / 2, h / 2 - ((i + 1) * h) / n);
  }
  g.closePath();
  g.fillStyle = c;
  g.fill();
  g.clip();
  g.globalAlpha = 0.5;
  if (kind === 1) {
    g.strokeStyle = '#fff';
    g.lineWidth = 9;
    for (let i = -w; i < w; i += 30) {
      g.beginPath();
      g.moveTo(i, h);
      g.lineTo(i + h * 1.6, -h);
      g.stroke();
    }
  } else if (kind === 2) {
    for (let i = -w / 2 + 16, k = 0; i < w / 2; i += 27, k++) dot(g, i, k % 2 ? -h * 0.2 : h * 0.2, 6, '#fff');
  } else if (kind === 3) {
    for (let i = -w / 2 + 24; i < w / 2; i += 48) heart(g, i, 0, 10, '#fff');
  }
  g.restore();
};
const F = f => ({ t: 'fn', f }),
  txt = (s, x, y, px, o = {}) => (s ? [{ t: 'txt', s: String(s), x, y, px, f: 'sans', wt: 400, al: 'left', max: 1, ...o }] : []),
  stk = (id, x, y, s = 270, rot = 0) => ({ t: 'stk', id, x: Math.round(lim(x, 0, W - s)), y: Math.round(lim(y, 0, H - s)), s, rot }),
  pic = (p, [x, y, w, h], o = {}) => ({ t: 'pic', p, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), r: 0, ...o });
const fill = (g, c) => {
    g.fillStyle = c;
    g.fillRect(0, 0, W, H);
  },
  down = (g, ...c) => {
    const q = g.createLinearGradient(0, 0, 0, H);
    c.forEach((x, i) => q.addColorStop(i / (c.length - 1), x));
    g.fillStyle = q;
    g.fillRect(0, 0, W, H);
  };
const box = (g, x, y, w, h, r) => {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};
const kid = d => [d.ko, d.age].filter(Boolean).join('  ·  ');

/* ----- 사진 자리 + 글 자리: 여러 테마가 같이 쓰는 뼈대. up 이면 글이 위 ----- */
// → { b: 사진 칸들, r: 글 자리 [x, y, w, h], c: 어긋난 두 장일 때 남는 구석 둘 }
function frame(l, { x = M, w = W - M * 2, top = 130, bot = 150, text = 420, gap = 30, up = false, lo, hi } = {}) {
  const max = H - top - bot - text;
  if (diag(l)) {
    const pw = Math.round(w * 0.565),
      ph = l.map(p => Math.round(pw / lim(asp(p), 0.7, 0.86))),
      y2 = H - bot - 40 - ph[1];
    return {
      b: [
        [x, top + 20, pw, ph[0]],
        [x + w - pw, y2, pw, ph[1]],
      ],
      c: [
        [x + pw + 40, top + 20, w - pw - 40, y2 - top - 60],
        [x, top + 60 + ph[0], w - pw - 40, H - bot - 80 - top - ph[0]],
      ],
    };
  }
  let b, h;
  if (l.length === 1) {
    const [pw, ph] = one(l[0], w, max, lo, hi);
    b = [[(w - pw) / 2, 0, pw, ph]];
    h = ph;
  } else ({ b, h } = grid(l, w, max, gap));
  const free = H - top - bot - h,
    y0 = up ? H - bot - h : top;
  return { b: b.map(([a, c, d, e]) => [x + a, y0 + c, d, e]), r: up ? [x, top, w, free - 50] : [x, top + h + 50, w, free - 50] };
}

/* ===== 테마 열 가지 ===== */
const PASTEL = [
  ['#FFE3EA', '#FF8FAB'],
  ['#DDF3EA', '#4DBB95'],
  ['#FFF1CF', '#F2A93B'],
  ['#E6E2FB', '#8B7BE0'],
  ['#DDEEFB', '#4F9BDD'],
];
const TH = {
  /* 2. 폴라로이드: 갈색 종이 위에 비스듬히 붙인 사진과 마스킹 테이프 */
  polaroid: {
    name: '폴라로이드',
    ink: '#4A3B30',
    mute: '#94806E',
    accent: '#D9704F',
    pen: '#5B4636',
    tint: '#F3E7D6',
    panel: '#FFFDF8',
    head: { f: 'pen', px: 150 },
    tapes: ['#F4A3A8', '#8FC7D9', '#F6CF7A', '#A9CF9E', '#C5B2E6'],
    stk: [117, 104, 102, 122, 125, 114],
    bg(g, i) {
      fill(g, '#E8D8C3');
      const R = rnd(91 + i);
      for (let k = 0; k < 2600; k++) {
        g.fillStyle = R() > 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(120,85,55,.10)';
        g.fillRect(R() * W, R() * H, 2 + R() * 4, 2);
      }
    },
    lay(pg, i, d, T) {
      const l = pg.l,
        n = l.length,
        f = i % 2 ? -1 : 1,
        TC = T.tapes,
        card = (p, cx, cy, mw, mh, rot, k) => {
          const [w, h] = one(p, mw, mh, 0.76, 1.4),
            ft = says(p) ? 150 : 86;
          return [
            { t: 'card', p, x: Math.round(cx - w / 2), y: Math.round(cy - h / 2 - ft / 4), w, h, pad: 38, ft, s: says(p, 22), px: 80, rot },
            F(g =>
              tape(
                g,
                cx + (k % 2 ? 60 : -50) + (Math.sin((rot * Math.PI) / 180) * h) / 2,
                cy - h / 2 - ft / 4 - 40,
                250,
                62,
                rot + (k % 2 ? 5 : -6),
                TC[(i + k) % 5],
                1 + ((i + k) % 3),
              ),
            ),
          ];
        };
      const label = (x, y, al) => [
        F(g => {
          g.font = `400 104px ${FF.pen}`;
          const a = Math.min(700, g.measureText(d.ko).width + 90),
            z = al === 'left' ? x : al === 'right' ? x - a : x - a / 2;
          g.save();
          g.shadowColor = 'rgba(90,60,40,.18)';
          g.shadowBlur = 18;
          g.shadowOffsetY = 6;
          g.fillStyle = T.panel;
          g.fillRect(z, y - 96, a, 134);
          g.restore();
        }),
        ...txt(d.ko, al === 'left' ? x + 45 : al === 'right' ? x - 45 : x, y, 104, { f: 'pen', al, col: T.on, w: 620 }),
        ...txt(d.age, al === 'left' ? x + 6 : al === 'right' ? x - 6 : x, y + 108, 62, { f: 'pen', al, col: T.mute }),
      ];
      if (n === 1)
        return {
          it: [
            ...card(l[0], W / 2, 1010, 1180, 1400, -2.4 * f, 0),
            ...label(W / 2, 2010, 'center'),
            stk(stkOf(pg, i, T.stk), f > 0 ? W - 400 : 110, 1820, 290, 8 * f),
          ],
        };
      if (n === 2)
        return {
          it: [
            ...card(l[1], W / 2 + 190 * f, 1640, 940, 940, 3.6 * f, 1),
            ...card(l[0], W / 2 - 190 * f, 660, 940, 940, -4.5 * f, 0),
            ...label(f > 0 ? 96 : W - 96, 2110, f > 0 ? 'left' : 'right'),
            stk(stkOf(pg, i, T.stk), f > 0 ? W - 370 : 90, 130, 270, 10 * f),
          ],
        };
      return {
        it: [
          ...card(l[2], W / 2 - 290 * f, 1790, 780, 780, -2.5 * f, 2),
          ...card(l[1], W / 2 + 320 * f, 1160, 760, 780, 4.5 * f, 1),
          ...card(l[0], W / 2 - 300 * f, 540, 780, 780, -5 * f, 0),
          ...label(f > 0 ? W - 96 : 96, 1920, f > 0 ? 'right' : 'left'),
          stk(stkOf(pg, i, T.stk), f > 0 ? W - 400 : 120, 170, 280, 9 * f),
        ],
      };
    },
    cover({ p, title, sub, foot, line }, T) {
      const [w, h] = p ? one(p, 1120, 1240, 0.78, 1.4) : [0, 0],
        y = 930 - h / 2;
      return {
        it: [
          ...(p
            ? [
                { t: 'card', p, x: Math.round((W - w) / 2), y: Math.round(y), w, h, pad: 46, ft: 170, s: line, px: 92, rot: -2.2 },
                F(g => {
                  tape(g, W / 2 - w / 2 + 40, y - 30, 300, 74, -38, T.tapes[0], 3);
                  tape(g, W / 2 + w / 2 - 30, y - 70, 300, 74, 34, T.tapes[1], 1);
                }),
              ]
            : []),
          ...txt(title, W / 2, 1930, T.f1 === 'pen' ? 178 : 124, { f: T.f1, wt: T.w1, al: 'center', col: T.ink, w: W - 200 }),
          ...txt(sub, W / 2, 2024, 40, { al: 'center', col: T.mute, wt: 600 }),
          ...txt(foot, W / 2, 2210, 30, { al: 'center', col: T.mute, wt: 500 }),
          stk(T.stk[1], 90, 1560, 300, -8),
          stk(T.stk[0], W - 390, 1560, 300, 8),
        ],
      };
    },
  },

  /* 3. 구름 하늘 */
  cloud: {
    name: '구름 하늘',
    puff: true,
    shc: '60,120,180',
    ink: '#28456B',
    mute: '#6E8CAF',
    accent: '#3E8EDE',
    pen: '#3F6592',
    tint: '#DDEFFC',
    panel: '#FFFFFF',
    head: { f: 'jua', px: 104 },
    font: ['jua'],
    stk: [110, 101, 127, 104, 119, 102],
    bg(g, i) {
      down(g, '#AEDBFA', '#DDF1FE', '#FFF7E8');
      const R = rnd(17 + i * 7);
      for (let k = 0; k < 9; k++) cloud(g, R() * W, R() * H, 60 + R() * 120, `rgba(255,255,255,${0.35 + R() * 0.4})`);
      for (let k = 0; k < 16; k++) star(g, R() * W, R() * H, 8 + R() * 12, 'rgba(255,214,107,.75)', 5, 0.5);
    },
    lay(pg, i, d, T) {
      const f = frame(pg.l, { up: i % 2 === 1, text: 440, top: 140, bot: 140 }),
        st = { ...T.fr({ r: 64 }), mat: 20, sh: [0.2, 46, 16], shc: T.shc },
        it = f.b.map((b, k) => pic(pg.l[k], b, st)),
        id = stkOf(pg, i, T.stk),
        cap = capOf(pg.l);
      const say = (x, y, w, h) => [
        F(g => {
          if (T.puff) {
            cloud(g, x + 90, y + h - 6, 84, T.panel);
            cloud(g, x + w - 110, y + 14, 92, T.panel);
          }
          g.fillStyle = T.panel;
          box(g, x, y, w, h, 90);
          g.fill();
        }),
        ...txt(d.ko, x + 70, y + 108, 84, { f: T.f1, wt: T.w1, col: T.onAc, w: d.age ? w * 0.6 : w - 140 }),
        ...txt(d.age, x + w - 70, y + 104, 40, { f: T.f1, col: T.onMu, al: 'right', w: w * 0.3 }),
        ...txt(cap, x + 70, y + 196, 58, { f: T.f1, col: T.on, w: w - 140, max: 2, lh: 1.24 }),
      ];
      if (f.c) {
        const [a, b] = f.c,
          v = (x, y, w) => [
            F(g => {
              if (T.puff) cloud(g, x + w * 0.3, y - 20, 90, T.panel);
              g.fillStyle = T.panel;
              box(g, x - 16, y - 10, w + 16, cap ? 420 : 230, 60);
              g.fill();
            }),
            ...txt(d.ko, x + w / 2, y + 100, 72, { f: T.f1, wt: T.w1, col: T.onAc, al: 'center', w: w - 50 }),
            ...txt(d.age, x + w / 2, y + 164, 38, { f: T.f1, col: T.onMu, al: 'center', w: w - 50 }),
            ...txt(cap, x + w / 2, y + 256, 52, { f: T.f1, col: T.on, al: 'center', w: w - 60, max: 2, lh: 1.3 }),
          ];
        return { it: [...it, ...v(a[0], a[1] + 90, a[2]), stk(id, b[0] + b[2] / 2 - 150, b[1] + b[3] / 2 - 130, 300, -6)] };
      }
      const [x, y, w, h] = f.r,
        hh = cap ? ([...cap].length > 17 ? 320 : 250) : 170,
        yy = y + Math.max(0, (h - hh) / 2);
      return {
        it: [
          ...it,
          ...say(x + (i % 4 < 2 ? 0 : 330), yy, w - 330, hh),
          stk(id, i % 4 < 2 ? x + w - 290 : x, yy + hh / 2 - 145, 290, i % 4 < 2 ? 7 : -7),
        ],
      };
    },
    cover({ p, title, sub, foot, line }, T) {
      const [w, h] = p ? one(p, 1240, 1280, 0.8, 1.4) : [0, 0],
        y = 200 + (1280 - h) / 2;
      return {
        it: [
          ...(p ? [pic(p, [(W - w) / 2, y, w, h], { r: 90, mat: 28, sh: [0.24, 70, 24], shc: T.shc })] : []),
          F(g => {
            g.fillStyle = T.panel;
            if (T.puff) {
              cloud(g, 250, 1590, 210, T.panel);
              cloud(g, W - 280, 1610, 230, T.panel);
              cloud(g, W / 2, 1640, 200, T.panel);
            } else for (let x = W / 24; x < W; x += W / 12) dot(g, x, 1700, W / 24 + 1, T.panel);
            const q = g.createLinearGradient(0, 1700, 0, H);
            q.addColorStop(0, T.panel);
            q.addColorStop(1, T.tint);
            g.fillStyle = q;
            g.fillRect(0, 1699, W, H - 1699);
          }),
          ...txt(title, W / 2, 1850, 136, { f: T.f1, wt: T.w1, al: 'center', col: T.onAc, w: W - 240 }),
          ...txt(line, W / 2, 1950, 62, { f: T.f1, al: 'center', col: T.on, w: W - 300 }),
          ...txt(sub, W / 2, 2040, 40, { al: 'center', col: T.onMu, wt: 600 }),
          ...txt(foot, W / 2, 2230, 30, { al: 'center', col: T.onMu, wt: 500 }),
          stk(T.stk[0], 96, 1420, 300, -6),
          stk(T.stk[1], W - 400, 1420, 300, 6),
        ],
      };
    },
  },

  /* 4. 필름: 까만 필름 띠에 끼운 사진 */
  film: {
    name: '필름',
    paper: '#F5EFE4',
    strip: '#191715',
    edge: '#F0A23A',
    ink: '#23201D',
    mute: '#8C8276',
    accent: '#E08A1E',
    pen: '#4B443C',
    tint: '#EDE4D5',
    panel: '#FFFFFF',
    head: { f: 'sans', px: 92, wt: 800 },
    stk: [117, 102, 114, 113, 116],
    bg(g) {
      fill(g, '#F5EFE4');
    },
    lay(pg, i, d, T) {
      const l = pg.l,
        n = l.length,
        id = stkOf(pg, i, T.stk),
        cap = capOf(l),
        no = 12 + i * 3;
      const strip = (x, y, w, h, v) =>
        F(g => {
          g.fillStyle = T.strip;
          g.fillRect(x, y, w, h);
          g.fillStyle = T.paper;
          const s = 34,
            q = 26;
          if (v)
            for (let k = y + 22; k < y + h - 20; k += 66) {
              box(g, x + 22, k, q, s, 7);
              g.fill();
              box(g, x + w - 22 - q, k, q, s, 7);
              g.fill();
            }
          else
            for (let k = x + 22; k < x + w - 20; k += 66) {
              box(g, k, y + 22, s, q, 7);
              g.fill();
              box(g, k, y + h - 22 - q, s, q, 7);
              g.fill();
            }
        });
      const edge = (s, x, y, al = 'left') => txt(s, x, y, 24, { wt: 700, col: T.edge, al }),
        day = (x, y, al, w) => [
          ...txt(d.ko, x, y, 104, { wt: 800, col: T.ink, al, w }),
          ...txt(d.age, x, y + 62, 38, { wt: 600, col: T.accent, al, w }),
        ];
      if (n === 1) {
        const [w, h] = one(l[0], W - 240, 1540, 0.74, 1.5),
          sh = h + 190,
          x = (W - w) / 2,
          y = 190;
        return {
          it: [
            strip(0, y, W, sh),
            ...edge('GIA 400', 40, y + 80),
            ...edge(`▸ ${no}`, W - 40, y + 80, 'right'),
            ...edge(`${no}A`, 40, y + sh - 62),
            pic(l[0], [x, y + 95, w, h], { r: 8 }),
            ...day(M, y + sh + 170, 'left', 900),
            ...txt(cap, M, y + sh + 330, 66, { f: 'pen', col: T.pen, w: 980, max: 2 }),
            stk(id, W - 400, Math.min(H - 360, y + sh + 70), 290, 6),
          ],
        };
      }
      if (n === 2 && l.every(p => !tall(p))) {
        const w = W - 380,
          h = 760;
        return {
          it: [
            strip(0, 170, W, h + 150),
            pic(l[0], [60, 245, w, h], { r: 8 }),
            ...edge(`▸ ${no}`, W - 60, 640, 'right'),
            ...edge('GIA 400', W - 60, 600, 'right'),
            strip(0, 1180, W, h + 150),
            pic(l[1], [W - 60 - w, 1255, w, h], { r: 8 }),
            ...edge(`▸ ${no + 1}`, 60, 1650),
            ...edge('GIA 400', 60, 1610),
            ...day(M, 2180, 'left', 620),
            ...txt(cap, W - M, 2190, 68, { f: 'pen', col: T.pen, al: 'right', w: 640 }),
          ],
        };
      }
      const left = i % 2 === 0,
        sw = n === 3 ? 900 : 1010,
        x = left ? 90 : W - 90 - sw,
        pw = sw - 150,
        gap = 26,
        ph = Math.floor((H - gap * (n + 1)) / n),
        tx = left ? x + sw + 60 : x - 60,
        al = left ? 'left' : 'right',
        tw = W - sw - 90 - 60 - 70;
      return {
        it: [
          strip(x, 0, sw, H, true),
          ...l.map((p, k) => pic(p, [x + 75, gap + k * (ph + gap), pw, ph], { r: 8 })),
          ...day(tx, 420, al, tw),
          ...txt(cap, tx, 620, 84, { f: 'pen', col: T.pen, al, w: tw, max: 4 }),
          F(g => {
            g.fillStyle = T.accent;
            g.fillRect(left ? tx : tx - 90, 250, 90, 10);
          }),
          stk(id, left ? tx + tw / 2 - 140 : tx - tw / 2 - 140, H - 520, 290, left ? 6 : -6),
        ],
      };
    },
    cover({ p, title, sub, foot, line }, T) {
      const h = 1300;
      return {
        it: [
          F(g => {
            g.fillStyle = T.strip;
            g.fillRect(0, 210, W, h + 200);
            g.fillStyle = T.paper;
            for (let k = 22; k < W - 20; k += 66) {
              box(g, k, 236, 34, 28, 7);
              g.fill();
              box(g, k, 210 + h + 200 - 54, 34, 28, 7);
              g.fill();
            }
          }),
          ...(p ? [pic(p, [60, 310, W - 120, h], { r: 10 })] : []),
          ...txt('GIA 400', 66, 296, 24, { wt: 700, col: T.edge }),
          ...txt('▸ 1', W - 66, 296, 24, { wt: 700, col: T.edge, al: 'right' }),
          ...txt(title, M, 1910, 128, { wt: 800, col: T.ink, w: W - M * 2 - 320 }),
          ...txt(line, M, 2010, 84, { f: 'pen', col: T.pen, w: W - M * 2 - 320 }),
          ...txt(sub, M, 2096, 40, { wt: 500, col: T.mute }),
          ...txt(foot, M, 2230, 30, { wt: 500, col: T.mute }),
          stk(T.stk[0], W - 420, 1810, 310, 6),
        ],
      };
    },
  },

  /* 5. 잡지: 하얀 종이, 아주 큰 날짜, 넓은 사진 */
  magazine: {
    name: '잡지',
    ink: '#141414',
    mute: '#8A8A8A',
    accent: '#E5412F',
    pen: '#2B2B2B',
    tint: '#F1F1EF',
    panel: '#FFFFFF',
    head: { f: 'gowun', px: 108, wt: 700 },
    f2: 'gowun',
    w1: 700,
    font: ['gowun'],
    stk: [102, 114, 116, 125],
    bg(g) {
      fill(g, '#FFFFFF');
    },
    lay(pg, i, d, T) {
      const l = pg.l,
        cap = capOf(l),
        [mm, dd] = d.md,
        big = `${mm}.${dd}`,
        rule = (x, y, w) =>
          F(g => {
            g.fillStyle = T.ink;
            g.fillRect(x, y, w, 4);
          });
      if (l.length === 1 && tall(l[0])) {
        const w = 1290,
          h = 1760,
          x = i % 2 ? 0 : W - w;
        return {
          it: [
            pic(l[0], [x, 0, w, h]),
            F(g => {
              g.save();
              g.translate(i % 2 ? W - 96 : 236, 130);
              g.rotate(Math.PI / 2);
              g.fillStyle = T.mute;
              g.font = `600 30px ${FF.sans}`;
              g.textAlign = 'left';
              g.fillText(kid(d), 0, 0);
              g.restore();
            }),
            ...txt(big, i % 2 ? W - M : M, h + 210, 380, { wt: 800, col: T.accent, al: i % 2 ? 'right' : 'left', w: W - M * 2 }),
            rule(M, h + 270, W - M * 2),
            ...txt(cap || d.ko, M, h + 370, 66, { f: T.f2, wt: T.w1, col: T.ink, w: W - M * 2, max: 2, lh: 1.4 }),
          ],
        };
      }
      if (l.length === 1) {
        const h = Math.round(lim(W / asp(l[0]), 980, 1330));
        return {
          it: [
            ...txt(big, M, 460, 420, { wt: 800, col: T.ink, w: W - M * 2 }),
            ...txt(kid(d), M, 550, 36, { wt: 600, col: T.mute }),
            pic(l[0], [0, 640, W, h]),
            rule(M, 640 + h + 90, 140),
            ...txt(cap, M, 640 + h + 190, 70, { f: T.f2, wt: T.w1, col: T.ink, w: W - M * 2, max: 2, lh: 1.4 }),
          ],
        };
      }
      if (diag(l)) {
        const w = 800,
          h = 1066;
        return {
          it: [
            pic(l[0], [0, 0, w, h]),
            pic(l[1], [W - w, H - 180 - h, w, h]),
            ...txt(big, W - 70, 300, 250, { wt: 800, col: T.accent, al: 'right', w: W - w - 130 }),
            rule(w + 60, 360, W - w - 130),
            ...txt(d.ko, w + 60, 440, 44, { wt: 700, col: T.ink }),
            ...txt(d.age, w + 60, 500, 34, { wt: 500, col: T.mute }),
            ...txt(says(l[0]) || cap, 70, h + 150, 58, { f: T.f2, wt: T.w1, col: T.ink, w: W - w - 130, max: 4, lh: 1.42 }),
            ...(says(l[1]) && says(l[0]) ? txt(says(l[1]), w + 60, 640, 46, { f: T.f2, col: T.ink, w: W - w - 130, max: 3, lh: 1.5 }) : []),
          ],
        };
      }
      const g0 = grid(l, W, 1660, 14);
      return {
        it: [
          ...g0.b.map((b, k) => pic(l[k], b)),
          ...txt(big, M - 8, g0.h + 260, 280, { wt: 800, col: T.accent, w: 640 }),
          F(g => {
            g.fillStyle = T.ink;
            g.fillRect(810, g0.h + 70, 4, 220);
          }),
          ...txt(kid(d), 860, g0.h + 106, 34, { wt: 600, col: T.mute, w: W - 860 - M }),
          ...txt(cap || d.ko, 860, g0.h + 186, 54, { f: T.f2, wt: T.w1, col: T.ink, w: W - 860 - M, max: 3, lh: 1.4 }),
        ],
      };
    },
    cover({ p, title, sub, foot, line }, T) {
      const big = p && tall(p);
      return {
        it: [
          ...(p ? [pic(p, big ? [0, 0, W, H] : [0, 560, W, 1180])] : []),
          ...(big
            ? [
                F(g => {
                  const q = g.createLinearGradient(0, 0, 0, 620);
                  q.addColorStop(0, 'rgba(0,0,0,.42)');
                  q.addColorStop(1, 'rgba(0,0,0,0)');
                  g.fillStyle = q;
                  g.fillRect(0, 0, W, 620);
                  const z = g.createLinearGradient(0, H * 0.58, 0, H);
                  z.addColorStop(0, 'rgba(0,0,0,0)');
                  z.addColorStop(1, 'rgba(0,0,0,.72)');
                  g.fillStyle = z;
                  g.fillRect(0, H * 0.58, W, H * 0.42);
                }),
              ]
            : []),
          ...txt('GIA', W / 2, 430, 480, { wt: 800, al: 'center', col: big ? '#fff' : T.accent, w: W - 120 }),
          F(g => {
            g.fillStyle = big ? '#fff' : T.ink;
            g.fillRect(M, 484, W - M * 2, 4);
          }),
          ...txt(T.hi, W - M, 548, 46, { f: T.f2, wt: T.w1, al: 'right', col: big ? '#fff' : T.ink, w: W - M * 2 }),
          ...txt(title, M, 1990, 116, { f: T.f2, wt: T.w1, col: big ? '#fff' : T.ink, w: W - M * 2 }),
          ...txt(line, M, 2084, 56, { f: T.f2, col: big ? '#fff' : T.ink, w: W - M * 2 }),
          ...txt(sub, M, 2180, 38, { wt: 600, col: big ? 'rgba(255,255,255,.85)' : T.mute }),
          ...txt(foot, W - M, 2180, 30, { wt: 500, al: 'right', col: big ? 'rgba(255,255,255,.75)' : T.mute }),
        ],
      };
    },
  },

  /* 6. 꽃밭: 아치 창문 모양 사진과 꽃 */
  garden: {
    name: '꽃밭',
    line: '#B9CFA4',
    shape: 'arch',
    row(g, x, y, w) {
      const R = rnd(5),
        P = ['#F3A9A0', '#F7C9B8', '#F2B8CC', '#F6D58A'];
      for (let k = 0; k < 13; k++) {
        const a = x + (k * w) / 12;
        leaf(g, a, y + 6, 70, -1.2 + R() * 1.2, '#9DBB8C');
        flower(g, a, y + R() * 30, 34 + R() * 26, P[k % 4], '#F2C14E', 5, R() * 6);
      }
    },
    ink: '#3C4A3A',
    mute: '#8A9683',
    accent: '#D9756B',
    pen: '#5A6B55',
    tint: '#EAF0DF',
    panel: '#FFFFFF',
    head: { f: 'gowun', px: 100, wt: 700 },
    font: ['gowun'],
    stk: [111, 104, 101, 109, 122],
    bg(g, i) {
      fill(g, '#FBF8EE');
      const R = rnd(7 + i * 13),
        P = ['#F3A9A0', '#F7C9B8', '#F2B8CC', '#FFFFFF', '#F6D58A'],
        G = ['#9DBB8C', '#B9CFA4', '#7FA678'];
      const bunch = (x, y, sx, sy) => {
        for (let k = 0; k < 5; k++) vine(g, x, y, 4, 58 + R() * 24, Math.atan2(sy, sx) + (R() - 0.5) * 1.5, G[k % 3], R);
        for (let k = 0; k < 10; k++) {
          const a = R() * 300,
            b = R() * 300,
            r = 26 + R() * 34;
          flower(g, x + sx * a * 0.9, y + sy * b * 0.9, r, P[Math.floor(R() * 5)], '#F2C14E', 5 + Math.floor(R() * 2), R() * 6);
        }
      };
      if (i % 2) {
        bunch(W, 0, -1, 1);
        bunch(0, H, 1, -1);
      } else {
        bunch(0, 0, 1, 1);
        bunch(W, H, -1, -1);
      }
    },
    lay(pg, i, d, T) {
      const l = pg.l,
        id = stkOf(pg, i, T.stk),
        cap = capOf(l),
        st = { line: [5, T.line, 22] },
        day = (x, y, al, w) => [
          ...txt(d.ko, x, y, 92, { f: T.f1, wt: T.w1, col: T.accent, al, w }),
          ...txt(d.age, x, y + 62, 36, { f: T.f2, col: T.mute, al, w }),
        ];
      if (l.length === 1) {
        const [w, h] = one(l[0], tall(l[0]) ? 1080 : 1250, 1440, 0.74, 1.35);
        return {
          it: [
            pic(l[0], [(W - w) / 2, 270, w, h], { shape: T.shape, r: 60, ...st }),
            ...day(W / 2, 270 + h + 180, 'center', 900),
            ...txt(cap, W / 2, 270 + h + 340, 54, { f: T.f2, al: 'center', col: T.ink, w: 960, max: 2, lh: 1.45 }),
            stk(id, i % 2 ? 130 : W - 400, 270 + h - 60, 270, i % 2 ? -7 : 7),
          ],
        };
      }
      if (diag(l)) {
        const w = 760,
          h = 1000;
        return {
          it: [
            pic(l[0], [M + 20, 250, w, h], { shape: T.shape, r: 60, ...st }),
            pic(l[1], [W - M - 20 - w, 1130, w, h], { shape: T.shape, r: 60, ...st, mat: 18 }),
            ...day(M + w + 90, 560, 'left', 500),
            ...txt(cap, M + w + 90, 730, 48, { f: T.f2, col: T.ink, w: 480, max: 4, lh: 1.5 }),
            stk(id, 200, 1400, 300, -6),
          ],
        };
      }
      const f = frame(l, { x: 150, w: W - 300, top: 210, bot: 230, text: 420, gap: 56, up: i % 2 === 1 }),
        [x, y, w, h] = f.r,
        cy = y + h / 2;
      return {
        it: [
          ...f.b.map((b, k) => pic(l[k], b, { ...(b[3] > b[2] * 1.12 ? { shape: T.shape, r: 40 } : { r: 40 }), line: [5, T.line, 18] })),
          ...day(x + (i % 2 ? 260 : 0), cy - (cap ? 60 : 0), 'left', w - 340),
          ...txt(cap, x + (i % 2 ? 260 : 0), cy + 90, 50, { f: T.f2, col: T.ink, w: w - 360, max: 2, lh: 1.45 }),
          stk(id, i % 2 ? x - 40 : x + w - 270, cy - 140, 270, i % 2 ? -6 : 6),
        ],
      };
    },
    cover({ p, title, sub, foot, line }, T) {
      const [w, h] = p ? one(p, 1080, 1330, 0.78, 1) : [0, 0];
      return {
        it: [
          ...(p ? [pic(p, [(W - w) / 2, 250, w, h], { shape: T.shape, r: 90, mat: 22, line: [6, T.line, 44] })] : []),
          F(g => T.row(g, (W - w) / 2 - 40, 250 + h + 14, w + 80)),
          ...txt(title, W / 2, 1900, 118, { f: T.f1, wt: T.w1, al: 'center', col: T.ink, w: W - 280 }),
          ...txt(line, W / 2, 1992, 56, { f: T.f2, al: 'center', col: T.accent, w: W - 340 }),
          ...txt(sub, W / 2, 2078, 38, { f: T.f2, al: 'center', col: T.mute }),
          ...txt(foot, W / 2, 2210, 30, { f: T.f2, al: 'center', col: T.mute }),
        ],
      };
    },
  },

  /* 7. 그림일기: 날짜 칸, 그림(사진) 칸, 원고지 */
  diary: {
    name: '그림일기',
    line: '#E9A79F',
    cov: ['#F7D774', '#EFC552', '#4E7F6A', '#6B5A24'],
    ink: '#3B3A44',
    mute: '#8E8B9B',
    accent: '#E2685C',
    pen: '#3B3A44',
    tint: '#EFEBDD',
    panel: '#FFFFFF',
    head: { f: 'gaegu', px: 130, wt: 700 },
    font: ['gaegu'],
    stk: [102, 113, 124, 104, 120, 101],
    bg(g) {
      fill(g, '#FFFCF1');
      g.strokeStyle = 'rgba(120,170,210,.20)';
      g.lineWidth = 2;
      for (let y = 60; y < H; y += 60) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(W, y);
        g.stroke();
      }
      for (let x = 47; x < W; x += 60) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, H);
        g.stroke();
      }
    },
    lay(pg, i, d, T) {
      const l = pg.l,
        id = stkOf(pg, i, T.stk),
        cap = capOf(l) || `${d.ko}${d.age ? `, ${d.age}` : ''}`,
        X = 120,
        w = W - 240,
        cols = 12,
        cs = w / cols,
        rows = Math.min(3, Math.max(2, Math.ceil([...cap].length / cols))),
        gy = H - 170 - rows * (cs + 26),
        wob = (g, x, y, a, b, k) => {
          const R = rnd(k);
          g.lineWidth = 7;
          g.lineJoin = 'round';
          g.beginPath();
          for (const [px, py] of [
            [x, y],
            [x + a / 2, y],
            [x + a, y],
            [x + a, y + b / 2],
            [x + a, y + b],
            [x + a / 2, y + b],
            [x, y + b],
            [x, y + b / 2],
          ])
            g.lineTo(px + (R() - 0.5) * 9, py + (R() - 0.5) * 9);
          g.closePath();
          g.stroke();
        };
      const top = 330,
        ph = gy - top - 60,
        { b, h } =
          l.length === 1
            ? (() => {
                const [a, c] = one(l[0], w - 60, ph - 60, 0.72, 1.7);
                return { b: [[(w - 60 - a) / 2, (ph - 60 - c) / 2, a, c]], h: ph - 60 };
              })()
            : diag(l)
              ? {
                  b: [
                    [0, 0, (w - 90) / 2, Math.min(ph - 60, (w - 90) / 2 / 0.72)],
                    [(w - 90) / 2 + 30, 0, (w - 90) / 2, Math.min(ph - 60, (w - 90) / 2 / 0.72)],
                  ],
                  h: Math.min(ph - 60, (w - 90) / 2 / 0.72),
                }
              : grid(l, w - 60, ph - 60, 26),
        oy = top + 30 + (ph - 60 - h) / 2;
      return {
        it: [
          F(g => {
            g.strokeStyle = T.on;
            g.fillStyle = T.panel;
            g.fillRect(X, 130, w, 150);
            wob(g, X, 130, w, 150, 3 + i);
            g.beginPath();
            g.moveTo(X + 700, 134);
            g.lineTo(X + 704, 276);
            g.stroke();
            g.fillRect(X, top, w, ph);
            wob(g, X, top, w, ph, 9 + i);
            g.lineWidth = 4;
            g.strokeStyle = T.line;
            for (let r = 0; r < rows; r++) {
              const y = gy + r * (cs + 26);
              g.fillStyle = T.panel;
              g.fillRect(X, y, w, cs);
              g.strokeRect(X, y, w, cs);
              for (let c = 1; c < cols; c++) {
                g.beginPath();
                g.moveTo(X + c * cs, y);
                g.lineTo(X + c * cs, y + cs);
                g.stroke();
              }
            }
          }),
          ...txt(d.ko, X + 40, 232, 92, { f: 'gaegu', wt: 700, col: T.on, w: 620 }),
          ...txt(d.age ? `태어나서 ${d.age}` : '오늘의 그림일기', X + 744, 228, 68, { f: 'gaegu', wt: 700, col: T.onAc, w: w - 790 }),
          ...b.map((r, k) => pic(l[k], [X + 30 + r[0], oy + r[1], r[2], r[3]], { r: 10 })),
          F(g => {
            g.font = `700 ${Math.round(cs * 0.72)}px ${FF.gaegu}`;
            g.textAlign = 'center';
            g.fillStyle = T.on;
            [...cap].slice(0, rows * cols).forEach((ch, k) => {
              const r = Math.floor(k / cols);
              g.fillText(ch, X + ((k % cols) + 0.5) * cs, gy + r * (cs + 26) + cs * 0.76);
            });
          }),
          stk(id, i % 2 ? 40 : W - 330, gy - 250, 280, i % 2 ? -8 : 8),
        ],
      };
    },
    cover({ p, title, sub, foot, line }, T) {
      const [w, h] = p ? one(p, 1200, 1060, 0.8, 1.5) : [0, 0];
      return {
        it: [
          F(g => {
            fill(g, T.cov[0]);
            g.fillStyle = T.cov[1];
            for (let k = 0; k < 40; k++) g.fillRect(0, k * 60, W, 4);
            g.fillStyle = T.cov[2];
            g.fillRect(0, 0, 120, H);
            g.fillStyle = 'rgba(255,255,255,.45)';
            for (let y = 60; y < H; y += 120) g.fillRect(104, y, 8, 60);
            g.fillStyle = T.panel;
            box(g, 250, 190, W - 380, 420, 30);
            g.fill();
            g.strokeStyle = T.on;
            g.lineWidth = 8;
            box(g, 250, 190, W - 380, 420, 30);
            g.stroke();
          }),
          ...txt(T.hi || '그림일기', 250 + (W - 380) / 2, 330, 96, { f: 'gaegu', wt: 700, al: 'center', col: T.onAc, w: W - 480 }),
          ...txt(title, 250 + (W - 380) / 2, 500, 150, { f: 'gaegu', wt: 700, al: 'center', col: T.on, w: W - 500 }),
          ...(p ? [pic(p, [250 + (W - 380 - w) / 2, 720 + (1060 - h) / 2, w, h], { r: 24, mat: 24, line: [8, T.on, 24], sh: [0.18, 30, 12] })] : []),
          ...txt(line, 250 + (W - 380) / 2, 1950, 92, { f: 'gaegu', wt: 700, al: 'center', col: T.cov[3], w: W - 460 }),
          ...txt(sub, 250 + (W - 380) / 2, 2050, 40, { al: 'center', col: T.cov[3], wt: 600 }),
          ...txt(foot, 250 + (W - 380) / 2, 2210, 30, { al: 'center', col: T.cov[3], wt: 500 }),
          stk(T.stk[0], 170, 1600, 300, -8),
          stk(T.stk[1], W - 400, 1600, 300, 8),
        ],
      };
    },
  },

  /* 8. 사탕 가게: 파스텔 물방울·줄무늬, 동글동글한 사진 */
  candy: {
    name: '사탕 가게',
    pal: PASTEL.map(x => x[1]),
    halo: '#fff',
    ink: '#4B3A4A',
    mute: '#9A8597',
    accent: '#FF6F91',
    pen: '#6B4F68',
    tint: '#FFE9EF',
    panel: '#FFFFFF',
    head: { f: 'jua', px: 108 },
    font: ['jua'],
    stk: [101, 114, 109, 124, 119, 104, 113],
    bg(g, i) {
      const [a, b] = PASTEL[i % 5];
      fill(g, a);
      g.globalAlpha = 0.5;
      if (i % 3 === 0) {
        for (let y = 0, k = 0; y < H + 90; y += 90, k++) for (let x = k % 2 ? 60 : 0; x < W + 60; x += 120) dot(g, x, y, 15, '#fff');
      } else if (i % 3 === 1) {
        g.strokeStyle = '#fff';
        g.lineWidth = 44;
        for (let x = -H; x < W + 200; x += 130) {
          g.beginPath();
          g.moveTo(x, H + 60);
          g.lineTo(x + H, -60);
          g.stroke();
        }
      } else {
        for (let y = 40, k = 0; y < H; y += 150, k++) for (let x = k % 2 ? 100 : 20; x < W; x += 170) heart(g, x, y, 22, '#fff');
      }
      g.globalAlpha = 1;
      const R = rnd(33 + i);
      for (let k = 0; k < 26; k++) {
        g.save();
        g.translate(R() * W, R() * H);
        g.rotate(R() * 6);
        g.fillStyle = PASTEL[k % 5][1];
        g.globalAlpha = 0.6;
        box(g, -16, -6, 32, 12, 6);
        g.fill();
        g.restore();
      }
      g.fillStyle = b;
    },
    lay(pg, i, d, T) {
      const l = pg.l,
        c = T.pal[i % T.pal.length],
        id = stkOf(pg, i, T.stk),
        sn = T.stk.length,
        id2 = T.stk[(i + 3) % sn] === id ? T.stk[(i + 4) % sn] : T.stk[(i + 3) % sn],
        cap = capOf(l),
        st = { mat: 22, line: [10, c, 22] };
      const tag = (x, y, w, al = 'center') => [
          F(g => {
            g.fillStyle = c;
            box(g, x - w / 2, y - 84, w, 124, 62);
            g.fill();
          }),
          ...txt([d.ko, d.age].filter(Boolean).join(' · '), x, y, 62, { f: T.f1, wt: T.w1, al, col: '#fff', w: w - 90 }),
        ],
        say = (x, y, w) => txt(cap, x, y, 66, { f: T.f1, al: 'center', col: T.ink, w, max: 2, lh: 1.26, halo: T.halo });
      if (l.length === 1) {
        const s = 1260;
        return {
          it: [
            pic(l[0], [(W - s) / 2, 230, s, s], { shape: i % 2 ? 'scallop' : 'round', mat: 30, line: [14, c, 30] }),
            ...tag(W / 2, 1720, 900),
            ...say(W / 2, 1880, 1000),
            stk(id, 80, 1830, 300, -8),
            stk(id2, W - 380, 1830, 300, 8),
          ],
        };
      }
      if (diag(l)) {
        const w = 800,
          h = 1040;
        return {
          it: [
            pic(l[0], [90, 150, w, h], { r: 150, ...st }),
            pic(l[1], [W - 90 - w, 1130, w, h], { r: 150, ...st }),
            ...tag(W - 90 - 300, 330, 600),
            ...say(W - 90 - 300, 500, 540),
            stk(id, W - 90 - 440, 700, 300, 7),
            stk(id2, 260, 1430, 310, -7),
          ],
        };
      }
      const f = frame(l, { x: 120, w: W - 240, top: 170, bot: 160, text: 480, gap: 70, up: i % 2 === 0 }),
        [x, y, w, h] = f.r,
        cy = y + h / 2 - (cap ? 40 : 0);
      return {
        it: [
          ...f.b.map((b, k) => pic(l[k], b, { r: 110, ...st })),
          ...tag(x + w / 2, cy, 820),
          ...say(x + w / 2, cy + 150, 800),
          stk(id, x - 30, cy - 140, 290, -8),
          stk(id2, x + w - 260, cy - 140, 290, 8),
        ],
      };
    },
    cover({ p, title, sub, foot, line }, T) {
      const s = 1220;
      return {
        it: [
          ...(p ? [pic(p, [(W - s) / 2, 220, s, s], { shape: 'scallop', mat: 40, line: [18, T.pal[0], 40] })] : []),
          F(g => {
            g.fillStyle = T.pal[0];
            box(g, 150, 1610, W - 300, 230, 115);
            g.fill();
            g.strokeStyle = '#fff';
            g.lineWidth = 8;
            g.setLineDash([26, 20]);
            box(g, 172, 1632, W - 344, 186, 93);
            g.stroke();
            g.setLineDash([]);
          }),
          ...txt(title, W / 2, 1768, 124, { f: T.f1, wt: T.w1, al: 'center', col: '#fff', w: W - 460 }),
          ...txt(line, W / 2, 1940, 70, { f: T.f1, al: 'center', col: T.ink, w: 900, halo: T.halo }),
          ...txt(sub, W / 2, 2040, 40, { al: 'center', col: T.mute, wt: 600 }),
          ...txt(foot, W / 2, 2220, 30, { al: 'center', col: T.mute, wt: 500 }),
          stk(T.stk[1], 80, 1890, 310, -8),
          stk(T.stk[2], W - 390, 1890, 310, 8),
        ],
      };
    },
  },

  /* 9. 미술관: 벽에 걸린 액자와 작은 이름표 */
  gallery: {
    name: '미술관',
    frames: ['#26221E', '#8A6440', '#C9A262'],
    ink: '#2B2926',
    mute: '#8B867D',
    accent: '#A4783F',
    pen: '#3A3733',
    tint: '#E6E1D7',
    panel: '#FFFFFF',
    head: { f: 'gowun', px: 96, wt: 700 },
    font: ['gowun'],
    stk: [114, 118, 102, 125],
    bg(g) {
      down(g, '#EFEBE3', '#F4F1EA', '#E9E4DA');
      g.fillStyle = '#D9D1C3';
      g.fillRect(0, H - 150, W, 150);
      g.fillStyle = '#C9BFAE';
      g.fillRect(0, H - 150, W, 8);
    },
    lay(pg, i, d, T) {
      const l = pg.l,
        id = stkOf(pg, i, T.stk),
        cap = capOf(l),
        fr = T.frames[i % T.frames.length],
        art = (p, x, y, w, h, mat = 70) =>
          pic(p, [x + mat + 22, y + mat + 22, w - (mat + 22) * 2, h - (mat + 22) * 2], {
            mat,
            line: [22, fr, mat + 11],
            sh: [0.28, 50, 26],
            shc: '60,50,40',
          }),
        size = (p, mw, mh, mat = 70) => {
          const [w, h] = one(p, mw - (mat + 22) * 2, mh - (mat + 22) * 2, 0.74, 1.5);
          return [w + (mat + 22) * 2, h + (mat + 22) * 2];
        };
      const plate = (x, y, w) => [
        F(g => {
          g.save();
          g.shadowColor = 'rgba(60,50,40,.22)';
          g.shadowBlur = 16;
          g.shadowOffsetY = 5;
          g.fillStyle = T.panel;
          g.fillRect(x, y, w, cap ? 250 : 160);
          g.restore();
        }),
        ...txt(cap || d.ko, x + 36, y + 74, 40, { f: T.f2, wt: T.w1, col: T.on, w: w - 72, max: 2, lh: 1.4 }),
        ...txt(cap ? kid(d) : d.age, x + 36, y + (cap ? 206 : 124), 28, { f: T.f2, col: T.onMu, w: w - 72 }),
      ];
      if (l.length === 1) {
        const [w, h] = size(l[0], 1320, 1620, 90),
          y = 150 + (1620 - h) / 2;
        return {
          it: [art(l[0], (W - w) / 2, y, w, h, 90), ...plate(W / 2 - 290, 1870, 580), ...(i % 3 === 0 ? [stk(id, W - 390, H - 420, 300, 0)] : [])],
        };
      }
      if (diag(l)) {
        const [w, h] = size(l[0], 800, 1120),
          [w2, h2] = size(l[1], 800, 1120);
        return {
          it: [art(l[0], 90, 150, w, h), art(l[1], W - 90 - w2, 2060 - h2, w2, h2), ...plate(W - 90 - 520, 380, 520), stk(id, 210, H - 480, 320, 0)],
        };
      }
      const f = grid(l, W - 180, 1600, 60),
        y0 = 140 + (1600 - f.h) / 2;
      return {
        it: [...f.b.map(([x, y, w, h], k) => art(l[k], 90 + x, y0 + y, w, h, 46)), ...plate(110, 1850, 620), stk(id, W - 430, H - 440, 320, 0)],
      };
    },
    cover({ p, title, sub, foot, line }, T) {
      const [w, h] = p ? one(p, 980, 1080, 0.76, 1.4) : [0, 0],
        y = 260 + (1080 - h) / 2;
      return {
        it: [
          ...(p
            ? [pic(p, [(W - w) / 2, y, w, h], { mat: 110, line: [30, T.frames[T.frames.length - 1], 125], sh: [0.3, 70, 34], shc: '60,50,40' })]
            : []),
          ...txt(title, W / 2, 1790, 112, { f: T.f1, wt: T.w1, al: 'center', col: T.ink, w: W - 260 }),
          F(g => {
            g.fillStyle = T.accent;
            g.fillRect(W / 2 - 45, 1838, 90, 5);
          }),
          ...txt(line, W / 2, 1930, 52, { f: T.f2, al: 'center', col: T.pen, w: W - 300 }),
          ...txt(sub, W / 2, 2020, 36, { f: T.f2, al: 'center', col: T.mute }),
          ...txt(foot, W / 2, 2110, 30, { f: T.f2, al: 'center', col: T.mute }),
        ],
      };
    },
  },

  /* 10. 달밤 */
  moon: {
    name: '달밤',
    dark: true,
    shc: '5,8,30',
    ink: '#FDF6E3',
    mute: '#A9B2DC',
    accent: '#F6D58A',
    pen: '#FDF6E3',
    tint: '#2E3670',
    panel: '#FFFDF7',
    head: { f: 'gowun', px: 100, wt: 700 },
    font: ['gowun'],
    stk: [108, 104, 122, 123, 109],
    bg(g, i) {
      down(g, '#141A3D', '#262E66', '#4A4785');
      const R = rnd(3 + i * 11);
      for (let k = 0; k < 130; k++) dot(g, R() * W, R() * H, 1.5 + R() * 3, `rgba(255,246,214,${0.25 + R() * 0.6})`);
      for (let k = 0; k < 14; k++) star(g, R() * W, R() * H, 12 + R() * 14, 'rgba(246,213,138,.85)', 4, 0.32);
      const x = i % 2 ? 210 : W - 210;
      g.save();
      g.shadowColor = 'rgba(246,213,138,.6)';
      g.shadowBlur = 80;
      g.fillStyle = '#F6D58A';
      g.beginPath();
      g.arc(x, 200, 104, 0.56, 4.829);
      g.arc(x + 46, 178, 88, 4.318, 1.072, true);
      g.closePath();
      g.fill();
      g.restore();
      cloud(g, x + (i % 2 ? 90 : -90), 330, 56, 'rgba(255,255,255,.16)');
    },
    lay(pg, i, d, T) {
      const l = pg.l,
        id = stkOf(pg, i, T.stk),
        cap = capOf(l),
        st = { ...T.fr({ r: 46 }), line: [4, T.accent, 20], sh: [T.dark ? 0.45 : 0.2, 60, 18], shc: T.shc },
        L = i % 2 ? 'right' : 'left',
        day = (x, y, al, w) => [
          ...txt(d.ko, x, y, 96, { f: T.f1, wt: T.w1, col: T.accent, al, w }),
          ...txt(d.age, x, y + 62, 36, { f: T.f2, col: T.mute, al, w }),
        ];
      if (l.length === 1) {
        const [w, h] = one(l[0], W - M * 2 - 40, 1330, 0.74, 1.4);
        return {
          it: [
            ...day(i % 2 ? W - M - 20 : M + 20, 270, L, 900),
            pic(l[0], [(W - w) / 2, 430, w, h], st),
            ...txt(cap, M + 20, 430 + h + 170, 58, { f: T.f2, wt: T.dark ? 700 : 400, col: T.ink, w: W - M * 2 - 400, max: 2, lh: 1.5 }),
            stk(id, W - 430, Math.min(H - 380, 430 + h + 50), 310, 5),
          ],
        };
      }
      if (diag(l)) {
        const w = 760,
          h = 1000;
        return {
          it: [
            pic(l[0], [i % 2 ? W - M - w : M, i % 2 ? 150 : 170, w, h], st),
            pic(l[1], [i % 2 ? M : W - M - w, 1180, w, h], st),
            ...day(i % 2 ? M + 10 : W - M - 10, 620, i % 2 ? 'left' : 'right', 560),
            ...txt(cap, i % 2 ? M + 10 : W - M - 10, 780, 50, {
              f: T.f2,
              wt: T.dark ? 700 : 400,
              col: T.ink,
              al: i % 2 ? 'left' : 'right',
              w: 540,
              max: 4,
              lh: 1.5,
            }),
            stk(id, i % 2 ? W - 520 : 220, 1480, 320, -4),
          ],
        };
      }
      const f = frame(l, { top: 400, bot: 170, text: 250, gap: 58, x: M + 10, w: W - M * 2 - 20 }),
        [x, y, w, h] = f.r;
      return {
        it: [
          ...day(i % 2 ? W - M - 10 : M + 10, 250, L, 900),
          ...f.b.map((b, k) => pic(l[k], b, st)),
          ...txt(cap, x, y + Math.min(170, h / 2 + 10), 54, { f: T.f2, wt: T.dark ? 700 : 400, col: T.ink, w: w - 380, max: 2, lh: 1.5 }),
          stk(id, x + w - 300, Math.min(H - 330, y + h / 2 - 150), 290, 5),
        ],
      };
    },
    cover({ p, title, sub, foot, line }, T) {
      const s = 1160;
      return {
        it: [
          ...(p
            ? [pic(p, [(W - s) / 2, 330, s, s], { shape: 'round', line: [6, T.accent, 34], sh: [T.dark ? 0.5 : 0.22, 90, 20], shc: T.shc })]
            : []),
          ...txt(title, W / 2, 1790, 120, { f: T.f1, wt: T.w1, al: 'center', col: T.accent, w: W - 260 }),
          ...txt(line, W / 2, 1890, 56, { f: T.f2, al: 'center', col: T.ink, w: W - 320 }),
          ...txt(sub, W / 2, 1980, 38, { f: T.f2, al: 'center', col: T.mute }),
          ...txt(foot, W / 2, 2210, 30, { f: T.f2, al: 'center', col: T.mute }),
          stk(T.stk[0], W - 420, 1330, 330, 5),
        ],
      };
    },
  },
};
/* ===== 색: 어떤 바탕에서도 글이 읽히게 저절로 맞춤 ===== */
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)),
  hex = a =>
    '#' +
    a
      .map(v =>
        Math.round(lim(v, 0, 255))
          .toString(16)
          .padStart(2, '0'),
      )
      .join(''),
  mix = (a, b, k) => {
    const x = rgb(a),
      y = rgb(b);
    return hex(x.map((v, i) => v + (y[i] - v) * k));
  };
const lum = c => {
  const [r, g, b] = rgb(c).map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
export function readable(c, bgs, min) {
  const to = bgs.reduce((a, b) => a + lum(b), 0) / bgs.length > 0.3 ? '#000000' : '#FFFFFF';
  for (let k = 0; k <= 1; k += 0.06) {
    const x = mix(c, to, k);
    if (bgs.every(b => contrast(x, b) >= min)) return x;
  }
  return to;
}
const FR = { round: 64, soft: 28, square: 0 };
// 빠진 것을 채움: 흰 판 위의 글 색(on·onAc·onMu), 글꼴, 사진 모서리
function finish(T) {
  const f = T.head.f,
    P = T.panel,
    D = T.dark;
  T.f1 = T.f1 || f;
  T.w1 = T.w1 || (['gowun', 'gaegu'].includes(T.f1) ? 700 : T.f1 === 'sans' ? 800 : 400);
  T.f2 = T.f2 || (f === 'sans' || f === 'pen' ? 'sans' : f);
  T.shc = T.shc || (D ? '5,8,30' : '60,45,40');
  T.on = readable(D ? '#2B2F55' : T.ink, [P], 7);
  T.onAc = readable(T.accent, [P], 3);
  T.onMu = readable(D ? '#737BA6' : T.mute, [P], 3);
  T.panelTint = D ? mix(P, T.on, 0.08) : T.tint;
  if (D) T.coverTint = T.panelTint;
  T.fr = T.fr || (d => (T.corner == null ? d : { r: FR[T.corner] }));
  T.halo = T.halo || (D ? '#1B2038' : '#ffffff');
  T.tapes = T.tapes || T.pal;
  T.line = T.line || T.accent;
  return T;
}
for (const k in TH) finish(TH[k]);

/* ===== 매달 새로 오는 테마: 서버가 준 '조리법'(색·무늬·그림·사진 놓는 방식)을 위의 아홉 가지 틀에 입힘. 그림 코드는 받지 않음 ===== */
export const BASES = {
  card: 'polaroid',
  bubble: 'cloud',
  film: 'film',
  mag: 'magazine',
  arch: 'garden',
  diary: 'diary',
  tag: 'candy',
  wall: 'gallery',
  night: 'moon',
};
const RX = /^#[0-9a-f]{6}$/i,
  PT = ['none', 'dots', 'stripe', 'check', 'grid', 'heart', 'star', 'speckle', 'wave', 'rib'],
  AT = ['scatter', 'corner', 'top', 'bottom', 'rain'],
  FO = ['jua', 'gowun', 'gaegu', 'pen', 'sans'],
  STK = [101, 102, 103, 104, 105, 107, 108, 109, 110, 111, 113, 114, 116, 117, 118, 119, 120, 122, 123, 124, 125, 126, 127, 128];
const SHP = {
  snow: (g, r, c) => {
    g.strokeStyle = c;
    g.lineWidth = Math.max(2, r * 0.11);
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i * Math.PI) / 3);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -r);
      g.moveTo(-r * 0.26, -r * 0.86);
      g.lineTo(0, -r * 0.6);
      g.lineTo(r * 0.26, -r * 0.86);
      g.moveTo(-r * 0.2, -r * 0.5);
      g.lineTo(0, -r * 0.3);
      g.lineTo(r * 0.2, -r * 0.5);
      g.stroke();
      g.restore();
    }
  },
  star: (g, r, c) => star(g, 0, 0, r, c, 5, 0.5),
  sparkle: (g, r, c) => star(g, 0, 0, r, c, 4, 0.3),
  heart: (g, r, c) => heart(g, 0, 0, r * 0.8, c),
  flower: (g, r, c) => flower(g, 0, 0, r, c, '#FFE08A'),
  bubble: (g, r, c) => {
    g.strokeStyle = c;
    g.lineWidth = r * 0.1;
    g.beginPath();
    g.arc(0, 0, r * 0.9, 0, TAU);
    g.stroke();
    g.beginPath();
    g.arc(-r * 0.25, -r * 0.25, r * 0.4, Math.PI, 1.5 * Math.PI);
    g.stroke();
  },
  petal: (g, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, r * 0.8);
    g.bezierCurveTo(-r * 0.9, r * 0.1, -r * 0.6, -r * 0.9, -r * 0.12, -r * 0.8);
    g.lineTo(0, -r * 0.58);
    g.lineTo(r * 0.12, -r * 0.8);
    g.bezierCurveTo(r * 0.6, -r * 0.9, r * 0.9, r * 0.1, 0, r * 0.8);
    g.fill();
  },
  leaf: (g, r, c) => leaf(g, -r * 0.8, 0, r * 1.6, 0, c),
  cloud: (g, r, c) => cloud(g, 0, 0, r * 0.7, c),
  dot: (g, r, c) => dot(g, 0, 0, r * 0.6, c),
  drop: (g, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, -r);
    g.bezierCurveTo(r * 0.9, r * 0.1, r * 0.6, r * 0.8, 0, r * 0.8);
    g.bezierCurveTo(-r * 0.6, r * 0.8, -r * 0.9, r * 0.1, 0, -r);
    g.fill();
  },
  maple: (g, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    [
      [0, -1],
      [0.2, -0.55],
      [0.5, -0.68],
      [0.46, -0.3],
      [0.95, -0.24],
      [0.62, 0.06],
      [0.72, 0.34],
      [0.14, 0.3],
      [0.05, 0.9],
      [-0.05, 0.9],
      [-0.14, 0.3],
      [-0.72, 0.34],
      [-0.62, 0.06],
      [-0.95, -0.24],
      [-0.46, -0.3],
      [-0.5, -0.68],
      [-0.2, -0.55],
    ].forEach(([a, b]) => g.lineTo(a * r, b * r));
    g.closePath();
    g.fill();
  },
  ginkgo: (g, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, r * 0.5);
    g.quadraticCurveTo(-r * 0.4, 0, -r, -r * 0.2);
    g.quadraticCurveTo(-r * 0.6, -r * 0.9, -r * 0.08, -r * 0.8);
    g.lineTo(0, -r * 0.4);
    g.lineTo(r * 0.08, -r * 0.8);
    g.quadraticCurveTo(r * 0.6, -r * 0.9, r, -r * 0.2);
    g.quadraticCurveTo(r * 0.4, 0, 0, r * 0.5);
    g.fill();
    g.strokeStyle = c;
    g.lineWidth = r * 0.09;
    g.beginPath();
    g.moveTo(0, r * 0.45);
    g.lineTo(r * 0.12, r);
    g.stroke();
  },
  confetti: (g, r, c) => {
    g.fillStyle = c;
    box(g, -r * 0.7, -r * 0.25, r * 1.4, r * 0.5, r * 0.25);
    g.fill();
  },
  balloon: (g, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(0, -r * 0.25, r * 0.62, r * 0.75, 0, 0, TAU);
    g.fill();
    g.strokeStyle = c;
    g.lineWidth = r * 0.05;
    g.beginPath();
    g.moveTo(0, r * 0.5);
    g.quadraticCurveTo(r * 0.2, r * 0.75, 0, r);
    g.stroke();
  },
  tree: (g, r, c) => {
    g.fillStyle = '#8A6440';
    g.fillRect(-r * 0.1, r * 0.6, r * 0.2, r * 0.34);
    g.fillStyle = c;
    for (const [y, w] of [
      [-1, 0.5],
      [-0.55, 0.66],
      [-0.08, 0.8],
    ]) {
      g.beginPath();
      g.moveTo(0, y * r);
      g.lineTo(w * r, (y + 0.74) * r);
      g.lineTo(-w * r, (y + 0.74) * r);
      g.closePath();
      g.fill();
    }
  },
};
const EMO = /^\p{Extended_Pictographic}/u,
  isEmo = e => EMO.test(e) && [...e].length <= 7,
  SCENE = /[\u{1F303}-\u{1F307}\u{1F309}\u{1F30C}\u{1F391}\u{1F3D9}\u{1F3DE}\u{1F5BC}\u{1F5FE}\u{1F3B4}]/u,
  plainEmo = e => (SCENE.test(e) ? '☀️' : e); // 네모난 풍경 그림은 장식으로 안 어울림
export function mark(g, e, x, y, r, c, a = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  if (SHP[e]) SHP[e](g, r, c);
  else {
    g.font = `${Math.round(r * 1.7)}px "Apple Color Emoji","Noto Color Emoji",${FF.sans}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillText(e, 0, 0);
  }
  g.restore();
}
function pattern(g, k, c) {
  g.save();
  g.globalAlpha = 0.5;
  g.fillStyle = g.strokeStyle = c;
  if (k === 'dots') {
    for (let y = 0, i = 0; y < H + 90; y += 90, i++) for (let x = i % 2 ? 60 : 0; x < W + 60; x += 120) dot(g, x, y, 14, c);
  } else if (k === 'stripe') {
    g.lineWidth = 42;
    for (let x = -H; x < W + 200; x += 130) {
      g.beginPath();
      g.moveTo(x, H + 60);
      g.lineTo(x + H, -60);
      g.stroke();
    }
  } else if (k === 'rib') {
    for (let x = 0; x < W; x += 118) g.fillRect(x, 0, 59, H);
  } else if (k === 'check') {
    g.globalAlpha = 0.28;
    for (let x = 0; x < W; x += 118) g.fillRect(x, 0, 59, H);
    for (let y = 0; y < H; y += 118) g.fillRect(0, y, W, 59);
  } else if (k === 'grid') {
    g.lineWidth = 2.5;
    for (let x = 47; x < W; x += 60) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.stroke();
    }
    for (let y = 60; y < H; y += 60) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
  } else if (k === 'heart' || k === 'star') {
    for (let y = 40, i = 0; y < H; y += 150, i++) for (let x = i % 2 ? 100 : 20; x < W + 20; x += 170) (k === 'heart' ? heart : star)(g, x, y, 21, c);
  } else if (k === 'speckle') {
    const R = rnd(77);
    for (let i = 0; i < 1500; i++) g.fillRect(R() * W, R() * H, 2 + R() * 5, 2 + R() * 2);
  } else if (k === 'wave') {
    g.lineWidth = 5;
    for (let y = 40; y < H + 40; y += 78) {
      g.beginPath();
      for (let x = -40; x <= W + 40; x += 12) g.lineTo(x, y + Math.sin(x / 46 + y) * 13);
      g.stroke();
    }
  }
  g.restore();
}
// 배경에 흩뿌리는 그림. at: 온통 · 구석 · 위에 매달기 · 아래에 줄 세우기 · 작게 많이
function marks(g, m, i, side0 = 0) {
  m.forEach((q, k) => {
    const R = rnd(101 + i * 31 + k * 7),
      c = q.c,
      s = q.s;
    if (q.at === 'scatter' || q.at === 'rain') {
      const n = Math.min(q.n, q.at === 'rain' ? 90 : 34),
        cols = Math.ceil(Math.sqrt((n * W) / H)),
        rows = Math.ceil(n / cols);
      g.save();
      if (SHP[q.e]) g.globalAlpha = 0.75;
      for (let a = 0; a < n; a++) {
        const r = (s * (0.55 + R() * 0.45)) / 2;
        mark(
          g,
          q.e,
          (((a % cols) + 0.1 + R() * 0.8) * W) / cols,
          ((Math.floor(a / cols) + 0.1 + R() * 0.8) * H) / rows,
          r,
          c,
          (R() - 0.5) * (SHP[q.e] ? 3 : 0.7),
        );
      }
      g.restore();
    } else if (q.at === 'corner') {
      const flip = side0 ? (i + 1) % 2 : (i + k) % 2,
        P = [
          [0.02, 0.01],
          [0.13, 0.03],
          [0.03, 0.09],
          [0.22, 0.012],
          [0.1, 0.115],
          [0.01, 0.17],
          [0.31, 0.02],
        ].slice(0, Math.max(3, Math.min(7, q.n)));
      for (const side of [0, 1])
        for (const [a, b] of P) {
          const x = (side ? 1 - a : a) * W,
            y = (side ? 1 - b : b) * H;
          mark(g, q.e, flip ? W - x : x, y, (s * (0.75 + R() * 0.35)) / 2, c, (R() - 0.5) * 0.8);
        }
    } else if (q.at === 'top') {
      const n = lim(q.n, 5, 14);
      g.strokeStyle = c;
      g.lineWidth = 4;
      g.beginPath();
      for (let a = 0; a <= n; a++) {
        const x = (a * W) / n;
        if (!a) g.moveTo(0, 26);
        else g.quadraticCurveTo(x - W / n / 2, 74, x, 26);
      }
      g.globalAlpha = 0.6;
      g.stroke();
      g.globalAlpha = 1;
      for (let a = 0; a < n; a++) mark(g, q.e, ((a + 0.5) * W) / n, 62 + s * 0.28, Math.min(s, 96) / 2, c, (R() - 0.5) * 0.3);
    } else {
      const n = lim(q.n, 4, 14);
      for (let a = 0; a < n; a++)
        mark(g, q.e, ((a + 0.5) * W) / n + (R() - 0.5) * 30, H - 30 - s * 0.36 - R() * 22, (s * (0.8 + R() * 0.3)) / 2, c, (R() - 0.5) * 0.2);
    }
  });
}
// 표지 위쪽의 인사말 (Merry Christmas · 새해 복 많이 받으세요 …)
export const hello = T =>
  T.b === 'mag' || T.b === 'diary'
    ? []
    : txt(T.hi, W / 2, T.b === 'wall' ? 1640 : 150, /^[\x20-\x7e]+$/.test(T.hi) ? 118 : 84, {
        f: /^[\x20-\x7e]+$/.test(T.hi) ? 'script' : T.f1,
        wt: T.w1,
        al: 'center',
        col: T.accent,
        w: W - 360,
        halo: T.halo,
      });
const str = (v, n) => (typeof v === 'string' ? [...v.replace(/[\u0000-\u001f<>]/g, ' ').trim()].slice(0, n).join('') : '');
// 서버가 준 것을 다시 확인하고 테마로 만듦. 틀린 것은 고쳐 쓰고, 못 고치면 null
export function themeFrom(j) {
  try {
    if (!j || !BASES[j.b] || !Array.isArray(j.bg)) return null;
    const bg = j.bg.filter(c => RX.test(c)).slice(0, 3),
      pal = (j.pal || []).filter(c => RX.test(c)).slice(0, 5),
      name = str(j.n, 12);
    if (!bg.length || pal.length < 2 || !name) return null;
    const B = TH[BASES[j.b]],
      C = j.c || {},
      get = (k, d) => (RX.test(C[k]) ? C[k] : d),
      L = bg.map(lum),
      dark = L.reduce((a, b) => a + b, 0) / L.length < 0.22;
    if (Math.max(...L) - Math.min(...L) > 0.45) bg.length = 1;
    const flat = j.b === 'film' ? [bg[0]] : bg,
      pc = RX.test(j.pt && j.pt.c) ? j.pt.c : mix(bg[0], dark ? '#FFFFFF' : pal[0], 0.18),
      pk = PT.includes(j.pt && j.pt.k) && j.b !== 'film' ? j.pt.k : 'none',
      all = pk === 'none' ? flat : [...flat, mix(flat[0], pc, 0.5)];
    const ink = readable(get('ink', dark ? '#FFF8E8' : '#3A3230'), all, 5.5),
      accent = readable(get('accent', pal[0]), all, 3),
      mute = readable(get('mute', mix(ink, bg[0], 0.4)), all, 3.4),
      panel = '#FFFDF9',
      f1 = FO.includes(j.f) ? j.f : 'jua';
    const m = (Array.isArray(j.m) ? j.m : [])
        .map(
          q =>
            q && {
              e: SHP[q.e] ? q.e : isEmo(String(q.e || '')) ? plainEmo(String(q.e)) : '',
              s: lim(+q.s || 70, 18, 150),
              n: lim(Math.round(+q.n || 8), 1, 90),
              at: AT.includes(q.at) ? q.at : 'scatter',
              c: RX.test(q.c) ? q.c : pal[0],
            },
        )
        .filter(q => q && q.e)
        .slice(0, 4),
      stk = (j.st || []).map(Number).filter(x => STK.includes(x));
    while (stk.length < 4) stk.push([104, 102, 114, 101][stk.length]);
    const px = { jua: 104, gowun: 98, gaegu: 128, pen: 150, sans: 92 }[f1],
      deep = mix(readable(pal[0], ['#FFFFFF'], 5), '#141414', 0.45);
    const T = finish({
      ...B,
      b: j.b,
      name,
      dark,
      ink,
      accent,
      mute,
      pen: ink,
      tint: mix(panel, pal[0], 0.14),
      panel,
      pal: pal.map(c => readable(c, ['#FFFFFF'], 2.3)),
      tapes: pal,
      line: mix(accent, bg[0], 0.35),
      puff: false,
      corner: FR[j.r] == null ? 'round' : j.r,
      shape: j.r === 'square' ? '' : 'arch',
      shc: null,
      halo: flat[0],
      paper: flat[0],
      strip: deep,
      edge: mix(pal[pal.length - 1], '#FFFFFF', 0.4),
      frames: ['#26221E', deep, '#C9A262'],
      cov: [
        mix(bg[0], pal[0], dark ? 0.1 : 0.35),
        mix(bg[0], pal[0], dark ? 0.2 : 0.5),
        deep,
        readable(ink, [mix(bg[0], pal[0], dark ? 0.1 : 0.35)], 5),
      ],
      head: { f: f1, px, wt: ['gowun', 'gaegu'].includes(f1) ? 700 : f1 === 'sans' ? 800 : 400 },
      f1,
      f2: f1 === 'pen' ? 'gaegu' : f1,
      w1: 0,
      on: 0,
      fr: null,
      stk,
      font: [...new Set([f1, f1 === 'pen' ? 'gaegu' : f1, ...(j.b === 'diary' ? ['gaegu'] : [])])].filter(x => ['jua', 'gowun', 'gaegu'].includes(x)),
      hi: str(j.hi, 18),
      end: str(j.end, 12),
      over: isEmo(String(j.o || '')) ? plainEmo(String(j.o)) : '',
      scale: { pen: ['card', 'film'].includes(j.b) ? 1 : 1.4, gaegu: j.b === 'diary' ? 1 : 1.2 },
      bg(g, i) {
        if (flat.length > 1) down(g, ...flat);
        else fill(g, flat[0]);
        if (pk !== 'none') pattern(g, pk, pc);
        marks(g, i || j.b === 'wall' ? m : m.filter(q => q.at !== 'bottom'), i, j.b === 'night');
      },
      row(g, x, y, w) {
        const q = m.find(z => !SHP[z.e]) || m[0] || { e: 'flower', c: pal[0] };
        for (let k = 0; k < 11; k++)
          mark(g, k % 2 && m[1] ? m[1].e : q.e, x + (k * w) / 10, y + (k % 2) * 16, 46, k % 2 && m[1] ? m[1].c : q.c, ((k % 3) - 1) * 0.2);
      },
    });
    return T;
  } catch (_) {
    return null;
  }
}
/* ===== 크리스마스 (앱에 들어 있는 시즌 테마) ===== */
TH.xmas = finish({
  ...TH.moon,
  name: '크리스마스',
  dark: true,
  ink: '#FFF8E8',
  mute: '#B9D2C2',
  accent: '#F5D28A',
  pen: '#FFF8E8',
  tint: '#2F5E4A',
  panel: '#FFFDF7',
  shc: '4,24,16',
  on: 0,
  f1: '',
  w1: 0,
  f2: '',
  fr: null,
  corner: 'round',
  over: '🎄',
  end: '우리의 하루하루',
  stk: [120, 111, 104, 114, 101, 125],
  hi: 'Merry Christmas',
  bg(g, i) {
    down(g, '#123B2C', '#1C5240', '#2A6B55');
    const R = rnd(12 + i * 9);
    for (let k = 0; k < 90; k++) dot(g, R() * W, R() * H, 2 + R() * 6, `rgba(255,255,255,${0.25 + R() * 0.55})`);
    for (let k = 0; k < 9; k++) mark(g, 'snow', R() * W, 380 + R() * (H - 900), 24 + R() * 30, 'rgba(255,255,255,.5)', R());
    g.strokeStyle = '#E9C97C';
    g.lineWidth = 5;
    const n = 11,
      C = ['#E5484D', '#F5C34B', '#FFFFFF', '#6FBF73'];
    g.beginPath();
    for (let a = 0; a <= n; a++) {
      const x = (a * W) / n;
      if (!a) g.moveTo(0, 14);
      else g.quadraticCurveTo(x - W / n / 2, 66, x, 14);
    }
    g.stroke();
    for (let a = 0; a < n; a++) {
      const x = ((a + 0.5) * W) / n;
      g.save();
      g.shadowColor = C[a % 4];
      g.shadowBlur = 26;
      g.fillStyle = C[a % 4];
      g.beginPath();
      g.ellipse(x, 66, 15, 22, 0, 0, TAU);
      g.fill();
      g.restore();
    }
    for (let k = 0; k < 9; k++)
      mark(g, 'tree', ((k + 0.5) * W) / 9 + (R() - 0.5) * 70, H - 150 - R() * 40, 90 + R() * 60, k % 2 ? '#0F3325' : '#17452F');
    g.fillStyle = '#F4FAF7';
    g.beginPath();
    g.moveTo(0, H);
    g.lineTo(0, H - 86);
    g.quadraticCurveTo(W * 0.27, H - 150, W * 0.52, H - 92);
    g.quadraticCurveTo(W * 0.78, H - 40, W, H - 104);
    g.lineTo(W, H);
    g.fill();
  },
  // 표지: 사진을 리스(둥근 초록 잎 고리)로 두름
  cover({ p, title, sub, foot, line }, T) {
    const s = 1040,
      cx = W / 2,
      cy = 930;
    return {
      it: [
        ...txt(T.hi, cx, 246, 160, { f: 'script', al: 'center', col: T.accent, w: W - 300 }),
        ...(p ? [pic(p, [cx - s / 2, cy - s / 2, s, s], { shape: 'round', mat: 14 })] : []),
        F(g => {
          const R = rnd(24),
            G = ['#2F7D4F', '#3F9A63', '#1F6340', '#57AE78'];
          for (let k = 0; k < 230; k++) {
            const a = R() * TAU,
              r = s / 2 + 20 + R() * 74;
            leaf(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 74 + R() * 34, a + Math.PI / 2 + (R() - 0.5) * 1.7, G[k % 4]);
          }
          for (let k = 0; k < 16; k++) {
            const a = (k * TAU) / 16 + 0.2,
              r = s / 2 + 44 + (k % 3) * 22;
            for (const [q, w] of [
              [0, 0],
              [24, 12],
              [2, 28],
            ])
              dot(g, cx + Math.cos(a) * r + q, cy + Math.sin(a) * r + w, 15, '#D93A40');
          }
          for (let k = 0; k < 8; k++) {
            const a = (k * TAU) / 8 + 0.42;
            star(g, cx + Math.cos(a) * (s / 2 + 66), cy + Math.sin(a) * (s / 2 + 66), 26, '#F5D28A');
          }
          const y = cy + s / 2 + 62;
          g.fillStyle = '#C9303A';
          for (const q of [-1, 1]) {
            g.beginPath();
            g.moveTo(cx, y);
            g.bezierCurveTo(cx + q * 90, y - 130, cx + q * 230, y - 90, cx + q * 200, y + 6);
            g.bezierCurveTo(cx + q * 220, y + 90, cx + q * 90, y + 70, cx, y);
            g.fill();
            g.beginPath();
            g.moveTo(cx, y);
            g.lineTo(cx + q * 120, y + 190);
            g.lineTo(cx + q * 68, y + 176);
            g.lineTo(cx + q * 40, y + 214);
            g.closePath();
            g.fill();
          }
          g.fillStyle = '#E5484D';
          box(g, cx - 42, y - 42, 84, 88, 26);
          g.fill();
        }),
        ...txt(title, cx, 1828, 122, { f: T.f1, wt: T.w1, al: 'center', col: '#FFFFFF', w: W - 260 }),
        ...txt(line, cx, 1922, 56, { f: T.f2, al: 'center', col: T.accent, w: W - 320 }),
        ...txt(sub, cx, 2004, 38, { f: T.f2, al: 'center', col: T.mute }),
        ...txt(foot, cx, 2062, 30, { f: T.f2, al: 'center', col: T.mute }),
        stk(120, 120, 1880, 310, -7),
        stk(111, W - 430, 1880, 310, 7),
      ],
    };
  },
});
TH.xmas.season = [['12-15', '12-26']];

/* ===== 어떤 테마로 만들지 고르기 ===== */
export const THEMES = ['classic', ...Object.keys(TH).filter(k => !TH[k].season)];
const made = new Map(); // 서버에서 온 테마 (열쇠 → 만들어 둔 것)
export function addThemes(list) {
  for (const x of Array.isArray(list) ? list : []) {
    const k = str(x && x.k, 40);
    if (!k || made.has(k) || TH[k]) continue;
    const T = themeFrom(x.d);
    if (!T) continue;
    if (Array.isArray(x.w) && x.w.length) T.season = x.w;
    T.open = str(x.open, 10);
    made.set(k, T);
  }
  return made.size;
}
export const themeBy = k => TH[k] || made.get(k) || null;
export const themeName = k => (themeBy(k) ? themeBy(k).name : '기본');
// 시즌 안인지. w: [['12-15','12-26']] 해마다, 또는 [['2027-01-31','2027-02-08']] 그해만 (설날·추석). today: '2026-12-25'
export const inSeason = (w, today) =>
  (w || []).some(([a, b]) => {
    const t = String(a).length > 5 ? today : today.slice(5);
    return a <= b ? t >= a && t <= b : t >= a || t <= b;
  });
// 다 볼 때까지 겹치지 않게 무작위로. 시즌이면 시즌 테마를 먼저(그다음부터는 한 번 걸러), 새로 들어온 것을 앞에. seen: 지금까지 나온 차례 → [고른 것, 새 seen]
export function nextTheme(seen, today, r = Math.random()) {
  const u = (Array.isArray(seen) ? seen : []).slice(-300),
    at = k => u.lastIndexOf(k),
    S = [...Object.keys(TH), ...made.keys()].filter(k => (themeBy(k).season ? inSeason(themeBy(k).season, today) : false)),
    last = u[u.length - 1],
    one = l => l[Math.min(l.length - 1, Math.floor(r * l.length))];
  if (S.length && !S.includes(last)) {
    const m = Math.min(...S.map(at)),
      k = one(S.filter(x => at(x) === m));
    return [k, [...u, k]];
  }
  const all = [...THEMES, ...[...made.keys()].filter(k => !made.get(k).season && (!made.get(k).open || made.get(k).open <= today))],
    fresh = all.filter(k => at(k) < 0),
    l = fresh.length ? fresh.slice(-12) : [...all].sort((a, b) => at(a) - at(b)).slice(0, Math.max(1, Math.ceil(all.length / 3))),
    k = one(l);
  return [k, [...u, k]];
}
