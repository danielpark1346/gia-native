import { useEffect, useRef, useState } from 'react';

/* 영상 썸네일(첫 장면) 공통 장치 — 지아 전체(채팅·피드·앨범·뷰어·스토리·프로필)에서 같이 씀
   - 썸네일(poster)이 없거나, 있어도 못 불러오면 영상의 첫 장면을 직접 떠서 보여줌
   - 화질: 긴 변 최대 1280px, JPEG 0.9 (작은 칸에서도 레티나 화면에 선명하게)
   - 보관: 메모리 + 폰 저장소(IndexedDB) 최근 200개 → 다시 열면 바로 보임
   - 화면 가까이 왔을 때만 뜸(IntersectionObserver), 동시에 2개까지만 떠서 폰 부담을 줄임 */
const MAX_EDGE = 1280,
  QUALITY = 0.9,
  KEEP = 200,
  DB = 'gia_frames2',
  ST = 'f';
const mem = new Map(); // key -> dataURL
const pending = new Map(); // key -> Promise
const keyOf = src => String(src || '').split('?')[0];

let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    try {
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => {
        try {
          rq.result.createObjectStore(ST);
        } catch (_) {}
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
      rq.onblocked = () => rej(new Error('blocked'));
    } catch (e) {
      rej(e);
    }
  });
  dbp.catch(() => {
    dbp = null;
  });
  return dbp;
}
async function idbGet(k) {
  try {
    const d = await db();
    return await new Promise(res => {
      const rq = d.transaction(ST).objectStore(ST).get(k);
      rq.onsuccess = () => res(rq.result ? rq.result.d : null);
      rq.onerror = () => res(null);
    });
  } catch (_) {
    return null;
  }
}
async function idbPut(k, data) {
  try {
    const d = await db(),
      os = d.transaction(ST, 'readwrite').objectStore(ST);
    os.put({ d: data, t: Date.now() }, k);
    const all = d.transaction(ST).objectStore(ST); // 오래된 것 정리 (KEEP개 초과분)
    const rq = all.getAllKeys ? all.getAllKeys() : null;
    if (rq)
      rq.onsuccess = async () => {
        const ks = rq.result || [];
        if (ks.length <= KEEP) return;
        const vs = await Promise.all(
          ks.map(
            x =>
              new Promise(r => {
                const g = d.transaction(ST).objectStore(ST).get(x);
                g.onsuccess = () => r([x, (g.result && g.result.t) || 0]);
                g.onerror = () => r([x, 0]);
              }),
          ),
        );
        vs.sort((a, b) => a[1] - b[1]);
        const del = d.transaction(ST, 'readwrite').objectStore(ST);
        vs.slice(0, vs.length - KEEP).forEach(([x]) => del.delete(x));
      };
  } catch (_) {}
}
// 예전 채팅용 저장분(localStorage, 480px)도 읽어서 씀 — 새로 뜨면 큰 화질로 바뀜
function legacyGet(k) {
  try {
    const st = JSON.parse(localStorage.getItem('gia_vframes') || '{}');
    return (st[k] && st[k].d) || null;
  } catch (_) {
    return null;
  }
}

let running = 0;
const queue = [];
const MAXRUN = /iP(hone|ad|od)/.test(navigator.userAgent) ? 1 : 2; // 아이폰은 영상 디코더가 적어 한 번에 하나만
function slot() {
  return new Promise(res => {
    if (running < MAXRUN) {
      running++;
      res();
    } else queue.push(res);
  });
}
function release() {
  const n = queue.shift();
  if (n) n();
  else running--;
}

// 검은 화면 판별: 작게 줄여서 밝기를 봄. 거의 다 까만데 밝기 차이도 없으면 '아직 안 그려진 장면'으로 봄
function isBlank(c) {
  try {
    const t = document.createElement('canvas');
    t.width = 16;
    t.height = 16;
    const g = t.getContext('2d', { willReadFrequently: true });
    g.drawImage(c, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let sum = 0,
      mx = 0;
    for (let i = 0; i < d.length; i += 4) {
      const y = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10;
      sum += y;
      if (y > mx) mx = y;
    }
    return sum / 256 < 10 && mx < 24;
  } catch (_) {
    return false;
  } // 판별 못 하면 그대로 씀
}
// 첫 장면 뜨기: 0.1초 → 0.6초 → 1.5초 → 영상 1/3 지점 순서로, 검은 장면이면 다음 지점으로 (아이폰은 첫 프레임이 늦게 그려져 검게 나올 때가 있음)
function capture(src) {
  return new Promise(res => {
    const v = document.createElement('video');
    let done = false,
      k = 0,
      tm = null;
    const fin = d => {
      if (done) return;
      done = true;
      clearTimeout(tm);
      try {
        v.removeAttribute('src');
        v.load();
      } catch (_) {}
      res(d);
    };
    const spots = () => {
      const D = v.duration || 0;
      return [0.1, 0.6, 1.5, D / 3].filter((t, i) => i === 0 || !D || t < D - 0.05).map(t => Math.min(t, D ? D * 0.9 : t));
    };
    const seekNext = () => {
      const ts = spots();
      if (k >= ts.length) return fin(null);
      const t = ts[k++];
      clearTimeout(tm);
      tm = setTimeout(draw, 2500);
      try {
        v.currentTime = t;
      } catch (_) {
        draw();
      }
    };
    const paint = fn => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => fn()) : setTimeout(fn, 120));
    const draw = () => {
      if (done) return;
      clearTimeout(tm);
      try {
        if (!v.videoWidth) return fin(null);
        const r = Math.min(1, MAX_EDGE / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * r);
        c.height = Math.round(v.videoHeight * r);
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(v, 0, 0, c.width, c.height);
        if (isBlank(c)) return seekNext();
        fin(c.toDataURL('image/jpeg', QUALITY));
      } catch (_) {
        fin(null);
      }
    };
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.preload = 'auto';
    v.onloadeddata = () => seekNext();
    v.onseeked = () => paint(draw);
    v.onerror = () => fin(null);
    setTimeout(() => fin(null), 20000);
    v.src = src;
  });
}

export function cachedFrame(src) {
  const k = keyOf(src);
  return k ? mem.get(k) || null : null;
}
// 첫 장면을 뜨는 데 성공했을 때 알려줄 곳 (앱이 '썸네일 없는 영상'이면 서버에 진짜 썸네일로 저장 → 다음부터 모두 바로 보임)
let onFrame = null;
export function setFrameHook(fn) {
  onFrame = fn;
}
const tell = (src, d) => {
  try {
    if (onFrame && d) onFrame(src, d);
  } catch (_) {}
};
export function firstFrame(src) {
  const k = keyOf(src);
  if (!k) return Promise.resolve(null);
  if (mem.has(k)) return Promise.resolve(mem.get(k));
  if (pending.has(k)) return pending.get(k);
  const p = (async () => {
    const saved = await idbGet(k);
    if (saved) {
      mem.set(k, saved);
      tell(src, saved);
      return saved;
    }
    await slot();
    try {
      const d = await capture(src);
      if (d) {
        mem.set(k, d);
        idbPut(k, d);
        tell(src, d);
        return d;
      }
      const old = legacyGet(k);
      if (old) {
        mem.set(k, old);
        return old;
      }
      return null;
    } finally {
      release();
      pending.delete(k);
    }
  })();
  pending.set(k, p);
  return p;
}

// 썸네일 주소가 실제로 열리는지 확인 (실패하면 첫 장면으로 대체)
const posterOk = new Map();
function checkPoster(url) {
  if (!url) return Promise.resolve(false);
  const k = keyOf(url);
  if (posterOk.has(k)) return posterOk.get(k);
  const p = new Promise(res => {
    const im = new Image();
    im.onload = () => res(im.naturalWidth > 0);
    im.onerror = () => res(false);
    im.src = url;
  });
  posterOk.set(k, p);
  return p;
}

/* 훅: 보여줄 썸네일 주소를 돌려줌. poster가 열리면 poster, 아니면 첫 장면(뜨는 중엔 null).
   ref는 화면 가까이 왔는지 볼 요소 (없으면 바로 뜸) */
export function useVideoThumb(src, poster, ref) {
  const [frame, setFrame] = useState(() => cachedFrame(src) || (poster ? null : legacyGet(keyOf(src))));
  const [bad, setBad] = useState(false);
  const srcK = keyOf(src);
  useEffect(() => {
    setBad(false);
    if (!poster) return;
    let dead = false;
    checkPoster(poster).then(ok => {
      if (!dead && !ok) setBad(true);
    });
    return () => {
      dead = true;
    };
  }, [poster]);
  useEffect(() => {
    const c = cachedFrame(src);
    setFrame(c || null); // 다른 영상으로 바뀌면 이전 장면을 지움
    if (!src || (poster && !bad) || c) return;
    let dead = false,
      io = null;
    const go = () =>
      firstFrame(src).then(d => {
        if (!dead && d) setFrame(d);
      });
    const el = ref && ref.current;
    if (!el || !('IntersectionObserver' in window)) go();
    else {
      io = new IntersectionObserver(
        es => {
          if (es.some(e => e.isIntersecting)) {
            io.disconnect();
            go();
          }
        },
        { rootMargin: '600px' },
      );
      io.observe(el);
    }
    return () => {
      dead = true;
      if (io) io.disconnect();
    };
  }, [srcK, poster, bad]);  
  if (poster && !bad) return poster;
  return frame;
}
export function useThumbRef() {
  return useRef(null);
}
