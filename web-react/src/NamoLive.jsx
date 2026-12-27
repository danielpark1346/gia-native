import { useEffect, useRef } from 'react';

// 살아 움직이는 나모. 사진이 아니라 선으로 그려서, 크게 띄워도 또렷하고 표정·몸짓이 부드럽게 이어짐.
// mood: idle(가만히) hi(손 흔들기) listen(듣기) think(수첩에 적기) find(돋보기로 찾기) talk(말하기) joy(기뻐하기) calm(차분히)
const OUT = [
  425, 115, 510, 145, 565, 215, 610, 295, 690, 350, 755, 410, 782, 500, 755, 600, 690, 665, 610, 686, 520, 680, 440, 695, 370, 730, 300, 744, 210,
  715, 145, 650, 115, 565, 130, 480, 190, 410, 235, 340, 252, 260, 290, 175, 350, 128,
].map(v => v / 3.75);
const N = OUT.length / 2;
const f1 = v => v.toFixed(1);

// 몸 윤곽: 점마다 조금씩 다르게 출렁이게 하고 부드러운 곡선으로 이음
export function bodyPath(t, amp) {
  const P = [];
  for (let i = 0; i < N; i++) {
    const x = OUT[i * 2],
      y = OUT[i * 2 + 1],
      a = Math.atan2(y - 118, x - 120),
      r = amp * (Math.sin(t * 1.7 + a * 2) + 0.6 * Math.sin(t * 2.3 - a * 3));
    P.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  let d = `M${f1(P[0][0])} ${f1(P[0][1])}`;
  for (let i = 0; i < N; i++) {
    const a = P[(i + N - 1) % N],
      b = P[i],
      c = P[(i + 1) % N],
      e = P[(i + 2) % N];
    d += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`;
  }
  return d + 'Z';
}

// 몸짓마다의 목표값. 지금 값에서 목표로 서서히 옮겨가서 몸짓이 툭 끊기지 않음
const BASE = { gx: 0, gy: 0, rot: 0, y: 0, smile: 1, open: 0, joy: 0, pad: 0, lens: 0, wave: 0, amp: 1.5, cheek: 1 };
export function poseOf(mood, t) {
  const s = Math.sin;
  switch (mood) {
    case 'hi':
      return { ...BASE, rot: 4 + s(t * 5) * 2, y: -3 + s(t * 5) * 2, joy: 1, wave: 1, open: 0.55, cheek: 1.3 };
    case 'listen':
      return { ...BASE, gx: s(t * 1.1) * 2, gy: 7, rot: -4, y: 3, smile: 0.9 };
    case 'think':
      return { ...BASE, gx: s(t * 0.9) > 0.35 ? 6 : -1, gy: s(t * 0.9) > 0.35 ? -8 : 8, rot: s(t * 1.3) * 2, y: -9, smile: 0.35, pad: 1, amp: 1.1 };
    case 'find':
      return { ...BASE, gx: s(t * 1.6) * 9, gy: 2, rot: s(t * 1.6) * 3, smile: 0.5, lens: 1, amp: 1.1 };
    case 'talk':
      return { ...BASE, y: s(t * 7) * 1.6, open: 0.35 + 0.35 * Math.abs(s(t * 9)) + 0.2 * s(t * 5.3), cheek: 1.1 };
    case 'joy':
      return { ...BASE, y: -Math.abs(s(t * 6.5)) * 11, rot: s(t * 6.5) * 3, joy: 1, open: 0.6, cheek: 1.4 };
    case 'calm':
      return { ...BASE, gy: 1, smile: 0.45, amp: 0.9 };
    default: {
      const k = Math.floor(t / 2.6) % 5; // 이따금 다른 곳을 봄
      return { ...BASE, gx: [0, 5, 0, -5, 0][k], gy: [0, -2, 0, 1, 0][k], rot: s(t * 0.9) * 1.6 };
    }
  }
}

export function NamoLive({ mood, size, onClick }) {
  const box = useRef(null),
    cur = useRef(mood);
  cur.current = mood;
  useEffect(() => {
    const el = box.current,
      q = {};
    el.querySelectorAll('[data-n]').forEach(e => (q[e.dataset.n] = e));
    const set = (k, a, v) => q[k].setAttribute(a, v);
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
    let v = { ...BASE },
      raf = 0,
      last = 0,
      t = 0,
      m0 = '',
      tm = 0,
      blinkAt = 1.6,
      hop = 0;
    const draw = dt => {
      const mood = cur.current;
      if (mood !== m0) {
        m0 = mood;
        tm = 0;
        hop = 1; // 몸짓이 바뀌는 순간 살짝 눌렸다 튀어오름
      }
      const to = poseOf(mood, tm),
        k = still ? 1 : 1 - Math.exp(-dt * 9);
      for (const n in v) v[n] += (to[n] - v[n]) * k;
      hop *= Math.exp(-dt * 5);
      const breath = still ? 0 : Math.sin(t * 2.1),
        sq = breath * 0.012 + Math.sin(tm * 17) * hop * 0.07;
      const d = bodyPath(still ? 0 : t, still ? 0 : v.amp);
      set('body', 'd', d);
      set('side', 'd', d);
      set('glow', 'd', d);
      set(
        'all',
        'transform',
        `translate(${f1(v.gx * 0.25)} ${f1(v.y)}) rotate(${f1(v.rot)} 118 190) translate(118 190) scale(${(1 - sq).toFixed(3)} ${(1 + sq).toFixed(3)}) translate(-118 -190)`,
      );
      set('face', 'transform', `translate(${f1(v.gx * 0.75)} ${f1(v.gy * 0.6 + breath * 0.5)})`);
      set('shadow', 'rx', f1(66 + v.y * 0.9));
      // 눈
      if (t > blinkAt + 0.16) blinkAt = t + (Math.random() < 0.2 ? 0.22 : 2 + Math.random() * 3);
      const b = t > blinkAt ? Math.abs((t - blinkAt) / 0.08 - 1) : 1,
        e = Math.max(0.08, still ? 1 : b),
        dots = Math.max(0, 1 - v.joy * 2.2),
        arcs = Math.max(0, v.joy * 2.2 - 1.2);
      ['L', 'R'].forEach(s => {
        set('eye' + s, 'opacity', dots.toFixed(2));
        set('eye' + s, 'transform', `translate(${f1((s === 'L' ? 97 : 149) + v.gx * 0.35)} ${f1(107.5 + v.gy * 0.35)}) scale(1 ${e.toFixed(2)})`);
        set('joy' + s, 'opacity', arcs.toFixed(2));
        set('ck' + s, 'opacity', Math.min(1, 0.62 * v.cheek).toFixed(2));
      });
      // 입
      const o = Math.max(0, v.open),
        w = 9.5 - o * 1.5,
        c = 5.5 * v.smile;
      set('mouth', 'd', `M${f1(123 - w)} ${f1(116 - o)}Q123 ${f1(116 + c * 1.5)} ${f1(123 + w)} ${f1(116 - o)}`);
      set('mouth', 'opacity', o > 0.16 ? 0 : 1);
      set(
        'say',
        'd',
        `M${f1(123 - w)} 114Q123 ${f1(116 + c * 0.35)} ${f1(123 + w)} 114Q${f1(123 + w * 0.8)} ${f1(117 + o * 18)} 123 ${f1(117 + o * 18)}Q${f1(123 - w * 0.8)} ${f1(117 + o * 18)} ${f1(123 - w)} 114Z`,
      );
      set('say', 'opacity', o > 0.16 ? 1 : 0);
      // 손 흔들기
      set('wave', 'opacity', Math.min(1, v.wave * 1.6).toFixed(2));
      set(
        'wave',
        'transform',
        `translate(${f1(202 - (1 - v.wave) * 32)} ${f1(92 + (1 - v.wave) * 44)}) rotate(${f1(Math.sin(tm * 11) * 24 * v.wave)} -22 34)`,
      );
      // 수첩에 적기
      const p = v.pad;
      set('pad', 'opacity', Math.min(1, p * 1.5).toFixed(2));
      set('pad', 'transform', `translate(0 ${f1((1 - p) * 60 - 20)})`);
      const wr = (tm * 0.55) % 3,
        li = Math.floor(wr),
        lp = Math.min(1, (wr - li) * 1.25);
      for (let i = 0; i < 3; i++) set('ln' + i, 'stroke-dashoffset', f1(40 * (1 - (i < li ? 1 : i === li ? lp : 0))));
      set('pen', 'transform', `translate(${f1(98 + 40 * lp + Math.sin(tm * 26) * 0.8)} ${f1(177 + li * 10 + Math.sin(tm * 21) * 1.2)})`);
      // 돋보기
      const z = v.lens;
      set('lens', 'opacity', Math.min(1, z * 1.5).toFixed(2));
      set('lens', 'transform', `translate(${f1(123 + v.gx * 4.4)} ${f1(122 + Math.cos(tm * 3.2) * 5 + (1 - z) * 70)}) rotate(${f1(v.gx * 0.8)})`);
      // 반짝이
      for (let i = 0; i < 4; i++) {
        const a = m0 === 'joy' || m0 === 'hi' ? (tm * 0.9 + i * 0.27) % 1 : 0,
          r = 76 + a * 34,
          g = -2.6 + i * 0.68;
        set('sp' + i, 'opacity', f1(Math.sin(a * Math.PI) * v.joy));
        set(
          'sp' + i,
          'transform',
          `translate(${f1(120 + Math.cos(g) * r)} ${f1(112 + Math.sin(g) * r)}) scale(${(0.5 + Math.sin(a * Math.PI) * 0.7).toFixed(2)}) rotate(${f1(a * 90)})`,
        );
      }
    };
    draw(0.016);
    if (still) {
      const iv = setInterval(() => {
        if (cur.current !== m0) draw(1);
      }, 200);
      return () => clearInterval(iv);
    }
    const loop = now => {
      raf = requestAnimationFrame(loop);
      const dt = (now - last) / 1000;
      if (dt < 0.03) return; // 1초에 30장이면 충분 (배터리 아끼기)
      last = now;
      if (document.hidden || !el.parentNode.offsetParent) return;
      const s = Math.min(dt, 0.1);
      t += s;
      tm += s;
      draw(s);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const star = 'M0-7Q1-1 7 0Q1 1 0 7Q-1 1-7 0Q-1-1 0-7Z';
  return (
    <svg ref={box} className="nl" viewBox="0 0 240 240" width={size} height={size} data-mood={mood} aria-hidden="true" onClick={onClick}>
      <defs>
        <linearGradient id="nlBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE3EC" />
          <stop offset=".5" stopColor="#F3DEFA" />
          <stop offset="1" stopColor="#E9D3FB" />
        </linearGradient>
        <linearGradient id="nlB" x1=".45" y1="0" x2=".4" y2="1">
          <stop offset="0" stopColor="#FFAED0" />
          <stop offset=".22" stopColor="#FBA3D2" />
          <stop offset=".5" stopColor="#F2BBE8" />
          <stop offset=".74" stopColor="#DDAEEF" />
          <stop offset="1" stopColor="#BA88E8" />
        </linearGradient>
        <radialGradient id="nlS" gradientUnits="userSpaceOnUse" cx="206" cy="140" r="78">
          <stop offset="0" stopColor="#C9BBFB" />
          <stop offset=".45" stopColor="#CDB6F7" stopOpacity=".75" />
          <stop offset="1" stopColor="#D8B2F3" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nlG" gradientUnits="userSpaceOnUse" cx="38" cy="146" r="62">
          <stop offset="0" stopColor="#FFB6D6" />
          <stop offset="1" stopColor="#FFB0D6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nlC">
          <stop offset="0" stopColor="#FF86AE" stopOpacity=".95" />
          <stop offset="1" stopColor="#FF9CC0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nlD">
          <stop offset="0" stopColor="#A678D8" stopOpacity=".42" />
          <stop offset="1" stopColor="#B78BE0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nlH" cx=".4" cy=".3" r=".8">
          <stop offset="0" stopColor="#FFC6E2" />
          <stop offset="1" stopColor="#D79DEB" />
        </radialGradient>
      </defs>
      <rect width="240" height="240" fill="url(#nlBg)" />
      <ellipse data-n="shadow" cx="118" cy="204" rx="66" ry="12" fill="url(#nlD)" />
      <g data-n="all">
        <path data-n="body" fill="url(#nlB)" />
        <path data-n="glow" fill="url(#nlG)" />
        <path data-n="side" fill="url(#nlS)" />
        <g data-n="face">
          <ellipse data-n="ckL" cx="86" cy="120" rx="13" ry="8.5" fill="url(#nlC)" />
          <ellipse data-n="ckR" cx="160" cy="120" rx="13" ry="8.5" fill="url(#nlC)" />
          {['L', 'R'].map(s => (
            <g key={s}>
              <g data-n={'eye' + s}>
                <ellipse rx="6.2" ry="8.2" fill="#3F2340" />
                <circle cx="-1.8" cy="-3.6" r="1.9" fill="#fff" />
              </g>
              <path
                data-n={'joy' + s}
                d={s === 'L' ? 'M89.5 110Q97 100 104.5 110' : 'M141.5 110Q149 100 156.5 110'}
                fill="none"
                stroke="#3F2340"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
            </g>
          ))}
          <path data-n="mouth" fill="none" stroke="#3F2340" strokeWidth="3" strokeLinecap="round" />
          <path data-n="say" fill="#7A2F55" stroke="#3F2340" strokeWidth="2" strokeLinejoin="round" />
        </g>
        <g data-n="wave">
          <ellipse rx="16" ry="19" fill="url(#nlH)" />
        </g>
      </g>
      <g data-n="pad">
        <g transform="rotate(-5 118 190)">
          <rect x="80" y="160" width="78" height="62" rx="8" fill="#fff" stroke="#E7CDEB" strokeWidth="2" />
          <path d="M80 168a8 8 0 0 1 8-8h62a8 8 0 0 1 8 8v2H80Z" fill="#EE5C93" />
          {[0, 1, 2].map(i => (
            <path
              key={i}
              data-n={'ln' + i}
              d={`M98 ${182 + i * 10}h40`}
              stroke="#C79BD8"
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeDasharray="40 60"
            />
          ))}
          <g data-n="pen">
            <path d="M0 5L4-5 24-33 31-28 11 1Z" fill="#FFC14D" />
            <path d="M0 5L4-5 11 1Z" fill="#5B3A52" />
            <ellipse cx="22" cy="-9" rx="13" ry="12" fill="url(#nlH)" />
          </g>
          <ellipse cx="82" cy="198" rx="12" ry="13" fill="url(#nlH)" />
        </g>
      </g>
      <g data-n="lens">
        <path d="M22 22L44 46" stroke="#7C5CB8" strokeWidth="10" strokeLinecap="round" />
        <circle r="30" fill="#fff" fillOpacity=".14" stroke="#7C5CB8" strokeWidth="6" />
        <path d="M-17-9A20 20 0 0 1-4-19" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" />
        <ellipse cx="42" cy="42" rx="13" ry="12" fill="url(#nlH)" />
      </g>
      {[0, 1, 2, 3].map(i => (
        <path key={i} data-n={'sp' + i} d={star} fill={['#FF8FB2', '#FFC14D', '#B48CF2', '#FF8FB2'][i]} />
      ))}
    </svg>
  );
}
