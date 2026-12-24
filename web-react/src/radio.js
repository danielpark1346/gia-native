// 라디오 엔진과 목록 규칙. 화면은 Radio.jsx, 방송사 주소는 서버(gia-radio), 전 세계 방송은 Radio Browser(공개 자료).
// - 소리는 휴대폰이 방송국에 바로 연결해서 받음. 한 번에 하나만. 자장가와 같이 나지 않음
// - 끊기면 스스로 다시 잇고, 안 되면 '지금은 안 나와요'로 알림. 고른 방송은 모두 앱 안에서만 틂(다른 앱·사이트로 보내지 않음)
import { bump } from './store.js';

/* ===== 목록 ===== */
export const MOODS = [
  {
    k: 'sleep',
    em: '🌙',
    t: '재울 때',
    l: [
      ['잠 자는 아기', 'https://streaming.positivity.radio/pr/sleepbaby/icecast.audio'],
      ['잔잔한 자연 소리', 'https://az1.mediacp.eu/listen/natureradiosleep/radio.mp3'],
      ['잠드는 클래식', 'https://streaming.positivity.radio/pr/sleepclassical/icecast.audio'],
      ['편안한 연주', 'https://relax.stream.publicradio.org/relax.mp3'],
    ],
  },
  {
    k: 'nature',
    em: '🌧️',
    t: '자연 소리',
    l: [
      ['빗소리', 'https://maggie.torontocast.com:2020/stream/natureradiorain'],
      ['숲과 물소리', 'https://purenature-mynoise.radioca.st/stream'],
      ['잔잔한 자연 소리', 'https://az1.mediacp.eu/listen/natureradiosleep/radio.mp3'],
    ],
  },
  {
    k: 'classic',
    em: '🎻',
    t: '클래식',
    l: [
      ['스위스 클래식', 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128'],
      ['베네치아 클래식', 'https://uk2.streamingpulse.com/ssl/vcr1'],
      ['월름 클래식', 'https://icecast.walmradio.com:8443/classic'],
      ['KBS 1FM', 'gia:kbs-1fm'],
    ],
  },
  {
    k: 'piano',
    em: '🎹',
    t: '피아노',
    l: [
      ['평온한 피아노', 'https://holiday.stream.publicradio.org/peacefulpiano.mp3'],
      ['피아노 솔로', 'https://pianosolo.streamguys1.com/pianosolo48.aac'],
    ],
  },
  {
    k: 'jazz',
    em: '🎷',
    t: '재즈',
    l: [
      ['스위스 재즈', 'https://stream.srg-ssr.ch/m/rsj/mp3_128'],
      ['마에스트로', 'https://radio.themaestroradio.com/listen/maestro_korea/radio.mp3'],
    ],
  },
  {
    k: 'easy',
    em: '☕',
    t: '편한 음악',
    l: [
      ['라디오 파라다이스 · 잔잔', 'https://stream.radioparadise.com/mellow-128'],
      ['칠', 'https://media-ssl.musicradio.com/ChillMP3'],
      ['스위스 팝', 'https://stream.srg-ssr.ch/m/rsp/mp3_128'],
      ['라디오 파라다이스', 'https://stream.radioparadise.com/aac-128'],
    ],
  },
  {
    k: 'kpop',
    em: '💃',
    t: 'K-팝',
    l: [
      ['K-팝 히트', 'https://kpop.onlyhit.us/play'],
      ['한국 음악', 'https://radio.verthi.me/stream/kr-music.aac'],
      ['KBS 쿨FM', 'gia:kbs-2fm'],
    ],
  },
  { k: 'gugak', em: '🪕', t: '국악', l: [['국악방송', 'gia:kugak']] },
].map(m => ({ ...m, l: m.l.map(([name, url]) => ({ name, url, desc: m.t })) }));
// 한국 방송사 순서와 이름. 첫 줄에 보일 대표 채널은 앞에
export const GROUPS = [
  ['KBS', 'KBS'],
  ['MBC', 'MBC'],
  ['SBS', 'SBS'],
  ['CBS', 'CBS'],
  ['EBS', 'EBS'],
  ['YTN', '뉴스·그 밖'],
  ['ETC', '뉴스·그 밖'],
  ['FOR', '외국어 방송'],
  ['REL', '종교 방송'],
];
const FIRST = [
  'kbs-2fm',
  'kbs-1fm',
  'kbs-2radio',
  'kbs-1radio',
  'mbc-fm4u',
  'mbc-sfm',
  'mbc-chm',
  'sbs-powerfm',
  'sbs-lovefm',
  'sbs-gorealra',
  'cbs-mfm',
  'cbs-sfm',
  'cbs-joy4u',
];
const NICK = {
  'kbs-2fm': ['KBS 쿨FM', '가요·예능'],
  'kbs-1fm': ['KBS 클래식FM', '클래식·국악'],
  'kbs-2radio': ['KBS 해피FM', '가요·이야기'],
  'kbs-1radio': ['KBS 1라디오', '뉴스·시사'],
  'kbs-3radio': ['KBS 3라디오', '사랑의 소리'],
  'mbc-fm4u': ['MBC FM4U', '음악·예능'],
  'mbc-sfm': ['MBC 표준FM', '이야기·뉴스'],
  'mbc-chm': ['MBC 올댓뮤직', '쉬지 않고 음악'],
  'sbs-powerfm': ['SBS 파워FM', '음악·예능'],
  'sbs-lovefm': ['SBS 러브FM', '이야기·뉴스'],
  'sbs-gorealra': ['SBS 고릴라M', '쉬지 않고 음악'],
  'cbs-mfm': ['CBS 음악FM', '가요·팝'],
  'cbs-sfm': ['CBS 표준FM', '시사·교양'],
  kookbang: ['국방FM', '군 방송'],
};
export const AREAS = [
  ['seoul', '수도권 동네방송'],
  ['busan', '부산·울산·경남'],
  ['daegu', '대구·경북'],
  ['gwangju', '광주·전남'],
  ['jeonbuk', '전북'],
  ['daejeon', '대전·세종·충남'],
  ['chungbuk', '충북'],
  ['gangwon', '강원'],
  ['jeju', '제주'],
];
export const COUNTRIES = [
  ['JP', '🇯🇵 일본'],
  ['FR', '🇫🇷 프랑스'],
  ['DE', '🇩🇪 독일'],
  ['IT', '🇮🇹 이탈리아'],
  ['ES', '🇪🇸 스페인'],
  ['CA', '🇨🇦 캐나다'],
  ['AU', '🇦🇺 호주'],
  ['BR', '🇧🇷 브라질'],
  ['VN', '🇻🇳 베트남'],
  ['TH', '🇹🇭 태국'],
  ['PH', '🇵🇭 필리핀'],
  ['CN', '🇨🇳 중국'],
];
// 서버 목록 [id, 이름, 설명, 방송사, 권역] → 화면에 쓸 모양
export const station = r => {
  const n = NICK[r[0]];
  return { id: r[0], url: 'gia:' + r[0], name: n ? n[0] : r[1], desc: n ? n[1] : r[2], grp: r[3], area: r[4] };
};
export function koGroups(items) {
  // 전국·서울 방송을 방송사별로
  const l = items
    .map(station)
    .filter(s => s.grp !== 'BBC' && s.grp !== 'COMM' && s.grp !== 'TBN' && s.grp !== 'LOCAL' && (s.area === 'seoul' || s.area === '*'));
  const rank = s => {
      const i = FIRST.indexOf(s.id);
      return i < 0 ? 99 : i;
    },
    out = [];
  for (const [g, name] of GROUPS) {
    const x = l.filter(s => s.grp === g).sort((a, b) => rank(a) - rank(b));
    if (!x.length) continue;
    const same = out.find(o => o.name === name);
    if (same) same.l.push(...x);
    else out.push({ name, l: x });
  }
  return out;
}
export const areaList = (items, a) =>
  items.map(station).filter(s => s.grp !== 'BBC' && (a === 'seoul' ? s.area === 'seoul' && ['COMM', 'TBN', 'LOCAL'].includes(s.grp) : s.area === a));
export const bbcList = items => items.map(station).filter(s => s.grp === 'BBC');
export const nameOf = (url, items) => {
  if (!/^gia:/.test(url)) return null;
  const r = (items || []).find(x => 'gia:' + x[0] === url);
  return r ? station(r) : null;
};
export const norm = s =>
  String(s || '')
    .toLowerCase()
    .replace(/[\s·.\-_()[\]|/]+/g, '');
export function findKo(items, q) {
  const k = norm(q);
  if (!k) return [];
  return items.map(station).filter(s => norm(s.name + s.desc + s.id).includes(k) || norm((items.find(r => r[0] === s.id) || [])[1]).includes(k));
}

/* ===== Radio Browser: 받은 것 가운데 앱에서 잘 열리는 것만 ===== */
const EXPIRES = /[?&](?:Policy|Signature|token|hdauth|_lsu_sa_|sid|zt|rj-tok|rj-ttl|aw_0_1st)=|sABC/i,
  OWN = /\b(?:kbs|mbc|sbs|ebs|cbs|ytn|tbn|tbs|bbc)\b|kbs\.co|imbc\.com|sbs\.co|bbci?\.co|bbcmedia|akamaized\.net\/pool_/i;
const ADULT = /\b(?:sex|sexy|porn\w*|erotic\w*|xxx|18\+|hentai|nsfw|playboy)\b/i;
export function cleanStations(data, max = 20) {
  const seen = new Set(),
    out = [];
  for (const s of data || []) {
    const url = String((s && (s.url_resolved || s.url)) || ''),
      name = String((s && s.name) || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 44),
      codec = String((s && s.codec) || '').toUpperCase();
    if (!name || !/^https:\/\//i.test(url) || s.lastcheckok === 0 || s.hls || /\.(?:m3u8?|pls|asx|xspf)(?:\?|$)/i.test(url)) continue;
    if (!/^(?:MP3|AAC\+?|OGG|UNKNOWN)$/.test(codec) || EXPIRES.test(url) || OWN.test(name + ' ' + url) || ADULT.test(name + ' ' + (s.tags || '')))
      continue;
    const k = norm(name).replace(/(?:\d+k(?:bps)?|mp3|aac|hd|hq)$/g, '');
    if (seen.has(k) || seen.has(url)) continue;
    seen.add(k);
    seen.add(url);
    out.push({
      name,
      url,
      uuid: s.stationuuid,
      desc: String(s.tags || '')
        .split(',')
        .map(x => x.trim())
        .filter(x => x && x.length < 18)
        .slice(0, 2)
        .join(' · '),
    });
    if (out.length >= max) break;
  }
  return out;
}
let hosts = null;
async function rb(path) {
  // 서버 여러 곳 중 하나가 쉬면 다음 곳으로
  if (!hosts) {
    const known = ['de1', 'fi1', 'de2'].map(x => x + '.api.radio-browser.info');
    hosts = known.sort(() => Math.random() - 0.5);
    try {
      const r = await fetch('https://all.api.radio-browser.info/json/servers', { signal: AbortSignal.timeout(4000) }),
        l = [...new Set((await r.json()).map(x => x.name).filter(x => /^[\w.-]+\.api\.radio-browser\.info$/.test(x)))];
      if (l.length) hosts = l.sort(() => Math.random() - 0.5);
    } catch (_) {}
  }
  let err;
  for (const h of [...hosts]) {
    try {
      const r = await fetch(`https://${h}/json/${path}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(String(r.status));
      return await r.json();
    } catch (e) {
      err = e;
      hosts = [...hosts.filter(x => x !== h), h];
    }
  }
  throw err || new Error('off');
}
export const byCountry = (cc, max = 20) =>
  rb(`stations/search?countrycode=${cc}&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=${max * 6}`).then(d =>
    cleanStations(d, max),
  );
export const byName = (q, max = 20) =>
  rb(`stations/search?name=${encodeURIComponent(q)}&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=${max * 5}`).then(d =>
    cleanStations(d, max),
  );

/* ===== 틀기 ===== */
export const R = { st: null, s: 'off', list: [], end: 0, min: 0, last: null, vol: 1, now: {} }; // s: off · load · on · pause · fail
const X = {
  el: null,
  hls: null,
  seq: 0,
  tries: 0,
  t: 0,
  tick: null,
  at: 0,
  moved: 0,
  wake: 0,
  set: { api: null, stopLullaby: null, LS: null, toast: null },
};
/* 새 앱(라디오 부품이 있는 빌드): 소리는 휴대폰 부품(GiaRadio)이 틂 → 앱을 나가거나 화면을 꺼도 계속 나오고 상태표시줄·잠금화면에 단추가 뜸. 없는 앱·웹은 아래의 <audio> 로 */
function nat() {
  try {
    const C = window.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform() || (C.isPluginAvailable && !C.isPluginAvailable('GiaRadio'))) return null;
    return (C.Plugins && C.Plugins.GiaRadio) || null;
  } catch (_) {
    return null;
  }
}
const isIos = () => {
  try {
    const C = window.Capacitor;
    return C && C.getPlatform ? C.getPlatform() === 'ios' : /iPhone|iPad/.test(navigator.userAgent);
  } catch (_) {
    return false;
  }
};
function fromNat(s) {
  // 부품이 알려 준 상태를 그대로 받음(앱을 껐다 켜도 나오던 방송이 이어서 보임)
  if (!s || !s.s) return;
  if (typeof s.vol === 'number') R.vol = s.vol;
  if (Array.isArray(s.list) && s.list.length) {
    const had = R.list.length === s.list.length && R.list.every((x, i) => x.url === s.list[i].url);
    if (!had) R.list = s.list.map(x => ({ ...x }));
  }
  if (s.s === 'off') {
    R.st = null;
    R.end = 0;
    R.min = 0;
  } else {
    const st = R.list[s.at] || R.list.find(x => x.url === s.url) || R.st;
    if (st && (!R.st || R.st.url !== st.url)) {
      R.st = st;
      remember(st);
    }
    R.end = s.end || 0;
    if (!R.end) R.min = 0;
    bar();
  }
  R.s = s.s;
  emit();
}
function wireNat(N) {
  if (X.nat) return;
  X.nat = true;
  try {
    N.addListener('state', fromNat);
  } catch (_) {}
}
function bar() {
  if (X.shown0) return;
  X.shown0 = 1;
  try {
    X.set.onPlay && X.set.onPlay();
  } catch (_) {}
} // 화면 아래 작은 줄은 처음 틀 때 붙임
function remember(st) {
  R.last = { name: st.name, url: st.url, desc: st.desc || '', ...(st.uuid ? { uuid: st.uuid } : {}) };
  try {
    X.set.LS && X.set.LS.set('jia_radio_last', R.last);
  } catch (_) {}
}
/** 앱을 켰을 때: 앱이 꺼진 동안에도 나오던 라디오가 있으면 이어받음 */
export async function boot() {
  const N = nat();
  if (!N) return;
  wireNat(N);
  try {
    fromNat(await N.state());
  } catch (_) {}
}
const emit = () => {
  try {
    bump('radio');
  } catch (_) {}
};
export function setup(o) {
  Object.assign(X.set, o);
  if (X.set.LS) {
    const v = Number(X.set.LS.get('jia_radio_vol', 1));
    if (v >= 0 && v <= 1) R.vol = v;
    const c = X.set.LS.get('jia_radio_ko', null);
    if (c && c.pass && c.at > Date.now() - 20 * 864e5) X.pass = c.pass;
  }
  if (R.last == null && X.set.LS) R.last = X.set.LS.get('jia_radio_last', null) || false;
}
function el() {
  if (X.el) return X.el;
  const a = new Audio();
  a.preload = 'none';
  X.el = a; // crossOrigin 을 정하지 않음: CORS 가 없는 방송도 나오게
  const real = () => !!a.currentSrc && !/^data:/.test(a.currentSrc) && (!!a.getAttribute('src') || !!X.hls); // 소리 길을 여는 빈 소리는 세지 않음
  a.addEventListener('playing', () => {
    if (R.st && real()) {
      R.s = 'on';
      X.tries = 0;
      clearTimeout(X.t);
      media();
      emit();
    }
  });
  a.addEventListener('waiting', () => {
    if (R.st && R.s === 'on') {
      R.s = 'load';
      emit();
      arm(12000);
    }
  });
  a.addEventListener('timeupdate', () => {
    if (!real()) return;
    X.moved = Date.now();
    if (R.s === 'load' && R.st && !a.paused && a.currentTime > 0 && a.readyState > 2) {
      R.s = 'on';
      clearTimeout(X.t);
      emit();
    }
    sleepCheck();
  });
  a.addEventListener('error', () => {
    if (R.st && real()) again();
  });
  a.addEventListener('ended', () => {
    if (R.st && real()) again();
  });
  a.addEventListener('pause', () => {
    if (R.st && R.s === 'on' && !X.mine) {
      R.s = 'pause';
      clearTimeout(X.t);
      emit();
    }
  }); // 전화가 오는 등 휴대폰이 멈춘 것
  window.addEventListener('online', () => {
    if (R.st && (R.s === 'fail' || R.s === 'load')) {
      X.tries = 0;
      start(R.st, true);
    }
  });
  X.tick = setInterval(() => {
    sleepCheck();
    if (R.s === 'on' && X.moved && Date.now() - X.moved > 20000 && !a.paused) again();
  }, 4000);
  return a;
}
const arm = ms => {
  clearTimeout(X.t);
  X.t = setTimeout(() => again(), ms);
};
function drop() {
  const a = X.el;
  if (X.hls) {
    try {
      X.hls.destroy();
    } catch (_) {}
    X.hls = null;
  }
  if (a) {
    X.mine = true;
    try {
      a.pause();
    } catch (_) {}
    try {
      a.removeAttribute('src');
      a.load();
    } catch (_) {}
    setTimeout(() => {
      X.mine = false;
    }, 0);
  }
}
function again() {
  // 다시 잇기: 1초 → 3초 → 7초. 그래도 안 되면 안 나온다고 알림
  if (!R.st) return;
  clearTimeout(X.t);
  const n = X.tries++;
  if (n >= 3 || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    drop();
    R.s = 'fail';
    emit();
    return;
  }
  R.s = 'load';
  emit();
  const q = X.seq;
  X.t = setTimeout(() => {
    if (q === X.seq && R.st) start(R.st, true);
  }, [1000, 3000, 7000][n]);
}
async function hlsJs() {
  if (!window.Hls)
    await new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js';
      s.onload = ok;
      s.onerror = no;
      document.head.appendChild(s);
    });
  return window.Hls;
}
async function start(st, fresh) {
  const q = ++X.seq,
    a = el();
  clearTimeout(X.t);
  drop();
  R.s = 'load';
  emit();
  let url = st.url;
  if (/^gia:/.test(url)) {
    let d = null;
    try {
      const r = await X.set.api({ op: 'url', id: url.slice(4), ...(fresh ? { fresh: true } : {}) });
      d = r && !r.error ? r.data : null;
    } catch (_) {}
    if (q !== X.seq) return;
    if (!d || !d.url) {
      if (d && d.off === 'closed') {
        R.s = 'fail';
        emit();
        return;
      }
      return again();
    }
    url = d.url;
  }
  arm(15000);
  X.moved = Date.now();
  try {
    if (/\.m3u8(?:\?|$)/i.test(url) && !a.canPlayType('application/vnd.apple.mpegurl')) {
      const H = await hlsJs();
      if (q !== X.seq) return;
      const h = (X.hls = new H({ lowLatencyMode: false }));
      h.on(H.Events.ERROR, (_e, d) => {
        if (d && d.fatal && X.hls === h) again();
      });
      h.loadSource(url);
      h.attachMedia(a);
      await new Promise(ok => h.on(H.Events.MANIFEST_PARSED, ok));
      if (q !== X.seq) return;
      await a.play();
    } else {
      a.src = url;
      await a.play();
    }
  } catch (e) {
    if (q !== X.seq) return;
    if (e && e.name === 'NotAllowedError') {
      clearTimeout(X.t);
      R.s = 'pause';
      emit();
    } else if (!(e && e.name === 'AbortError')) again();
  }
}
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
export function play(st, list) {
  if (!st) return;
  const N = nat();
  if (N) {
    wireNat(N);
    try {
      X.set.stopLullaby && X.set.stopLullaby();
    } catch (_) {}
    if (list && list.length) R.list = list.slice(0, 60);
    else if (!R.list.some(x => x.url === st.url)) R.list = [st];
    R.st = st;
    R.s = 'load';
    remember(st);
    bar();
    emit();
    if (st.uuid) rb('url/' + st.uuid).catch(() => {});
    const q = ++X.seq;
    Promise.resolve(R.list.some(x => /^gia:/.test(x.url)) && !X.pass ? koList().catch(() => null) : null)
      .then(() => {
        if (q !== X.seq) return;
        return N.play({
          list: R.list.map(x => ({ name: x.name, url: x.url, desc: x.desc || '', k: keyOf(x) })),
          at: Math.max(
            0,
            R.list.findIndex(x => x.url === st.url),
          ),
          api: X.set.url || '',
          key: X.set.key || '',
          pass: X.pass || '',
        });
      })
      .catch(() => {
        if (q === X.seq) {
          R.s = 'fail';
          emit();
        }
      });
    return;
  }
  const a = el();
  try {
    X.set.stopLullaby && X.set.stopLullaby();
  } catch (_) {}
  if (!X.wake) {
    X.wake = 1;
    try {
      a.src = SILENT;
      const p = a.play();
      if (p && p.catch) p.catch(() => {});
    } catch (_) {}
  } // 누른 순간에 소리 길을 열어 둠(주소를 받아 오는 동안 막히지 않게)
  R.st = st;
  X.tries = 0;
  if (list && list.length) R.list = list.slice(0, 60);
  else if (!R.list.some(x => x.url === st.url)) R.list = [st];
  remember(st);
  bar();
  a.volume = R.vol;
  if (st.uuid) rb('url/' + st.uuid).catch(() => {}); // Radio Browser 약속: 튼 방송을 한 번 알려 줌(누구인지는 보내지 않음)
  start(st);
  media();
}
export function stop() {
  const N = nat();
  if (N) {
    X.seq++;
    N.stop().catch(() => {});
    R.st = null;
    R.s = 'off';
    R.end = 0;
    R.min = 0;
    emit();
    return;
  }
  X.seq++;
  clearTimeout(X.t);
  R.st = null;
  R.s = 'off';
  R.end = 0;
  R.min = 0;
  X.tries = 0;
  drop();
  if (X.el)
    try {
      X.el.volume = R.vol;
    } catch (_) {}
  media();
  emit();
}
export function resume() {
  const N = nat();
  if (N && R.st) {
    R.s = 'load';
    emit();
    N.resume().catch(() => {});
    return;
  }
  if (R.st) {
    X.tries = 0;
    start(R.st, R.s === 'fail');
  } else if (R.last) play(R.last);
}
export function toggle(st, list) {
  if (st && (!R.st || R.st.url !== st.url)) return play(st, list);
  if (R.st && (R.s === 'pause' || R.s === 'fail')) return resume();
  if (R.st) return stop();
  return resume();
}
export function step(d) {
  const N = nat();
  if (N && R.list.length > 1) {
    N.step({ d }).catch(() => {});
    return;
  }
  const l = R.list,
    i = l.findIndex(x => R.st && x.url === R.st.url);
  if (l.length < 2) return;
  play(l[(i + d + l.length) % l.length]);
}
export function hold(on) {
  const N = nat();
  if (N) {
    if (!on || (R.st && (R.s === 'on' || R.s === 'load'))) N.hold({ on: !!on }).catch(() => {});
    return;
  }
  if (on) {
    if (!R.st || R.s === 'pause' || R.s === 'fail') return;
    X.held = true;
    X.seq++;
    clearTimeout(X.t);
    drop();
    R.s = 'pause';
    emit();
  } else if (X.held) {
    X.held = false;
    if (R.st && R.s === 'pause') start(R.st);
  }
} // 말로 기록할 때 잠깐 멈춤
export function sleep(min) {
  R.min = min || 0;
  R.end = min ? Date.now() + min * 60e3 : 0;
  const N = nat();
  if (N) N.sleep({ min: R.min }).catch(() => {});
  else if (X.el)
    try {
      X.el.volume = R.vol;
    } catch (_) {}
  emit();
}
/* 소리 크기 0~1. 새 안드로이드 앱은 휴대폰 음악 소리, 새 아이폰 앱과 웹은 라디오 소리. 옛 아이폰 앱은 애플이 막아서 못 바꿈 */
export const canVol = () => !!nat() || !isIos();
export function setVol(v) {
  R.vol = Math.max(0, Math.min(1, v));
  const N = nat();
  if (N) N.volume({ v: R.vol }).catch(() => {});
  else {
    if (X.el)
      try {
        X.el.volume = R.vol;
      } catch (_) {}
    try {
      X.set.LS && X.set.LS.set('jia_radio_vol', R.vol);
    } catch (_) {}
  }
  emit();
}
export const leftMin = (now = Date.now()) => (R.end ? Math.max(0, Math.ceil((R.end - now) / 60e3)) : 0);
function sleepCheck() {
  if (!R.end || !R.st) return;
  const l = R.end - Date.now();
  if (nat()) {
    if (l <= 0) return;
  } else if (l <= 0) return stop();
  else if (l < 20000) {
    try {
      X.el.volume = R.vol * Math.max(0.05, l / 20000);
    } catch (_) {}
  }
  const m = leftMin();
  if (m !== X.shown) {
    X.shown = m;
    emit();
  }
}
function media() {
  // 잠금화면·이어폰 버튼
  const ms = typeof navigator !== 'undefined' && navigator.mediaSession;
  if (!ms) return;
  try {
    if (!R.st) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }
    ms.metadata = new window.MediaMetadata({
      title: R.st.name,
      artist: (nowOf(R.st) || {}).t || 'Gia 라디오',
      artwork: [{ src: new URL('icons/gia-192.png', location.href).href, sizes: '192x192', type: 'image/png' }],
    });
    ms.playbackState = R.s === 'pause' ? 'paused' : 'playing';
    const on = (k, f) => {
      try {
        ms.setActionHandler(k, f);
      } catch (_) {}
    };
    on('play', () => resume());
    on('pause', () => {
      X.mine = true;
      try {
        X.el.pause();
      } catch (_) {}
      setTimeout(() => {
        X.mine = false;
      }, 0);
      X.seq++;
      clearTimeout(X.t);
      R.s = 'pause';
      ms.playbackState = 'paused';
      emit();
    });
    on('stop', () => stop());
    const many = R.list.length > 1;
    on('nexttrack', many ? () => step(1) : null);
    on('previoustrack', many ? () => step(-1) : null);
  } catch (_) {}
}

/* ===== 지금 나오는 프로그램·곡 ===== 화면에 보이는 방송만 물어봄. 한 번 받은 것은 1분 동안 다시 묻지 않음 */
export const keyOf = s => (/^gia:/.test(s.url) ? s.url : s.uuid ? 'rb:' + s.uuid : s.url);
export const nowOf = s => {
  const n = s && R.now[keyOf(s)];
  return n && n.v ? n.v : null;
};
const Q = { ks: new Set(), t: 0 };
export function askNow(list) {
  // 화면 여러 곳에서 물어도 0.1초 모아 한 번에(서버에 묻는 횟수를 줄임)
  const t = Date.now();
  for (const s of list || []) {
    if (!s) continue;
    const k = keyOf(s);
    if (!(R.now[k] && R.now[k].at > t - 58e3)) Q.ks.add(k);
  }
  if (!Q.ks.size || Q.t || !X.set.api) return;
  Q.t = setTimeout(sendNow, 100);
}
async function sendNow() {
  const t = Date.now(),
    ks = [...Q.ks].slice(0, 40);
  Q.ks.clear();
  Q.t = 0;
  ks.forEach(k => {
    R.now[k] = { v: R.now[k] ? R.now[k].v : null, at: t };
  });
  try {
    const r = await X.set.api({ op: 'now', keys: ks }),
      d = r && !r.error && r.data && r.data.now;
    if (!d) return;
    let ch = false;
    for (const k of ks) {
      const v = d[k] || null,
        o = R.now[k].v;
      if (JSON.stringify(v) !== JSON.stringify(o)) ch = true;
      R.now[k] = { v, at: t };
    }
    if (ch) {
      emit();
      media();
    }
  } catch (_) {}
}

/* ===== 내 방송(♥): 이 휴대폰에만 ===== */
export const favs = () => (X.set.LS ? X.set.LS.get('jia_radio_favs', []) : []);
export const isFav = url => favs().some(f => f.url === url);
export function toggleFav(st) {
  const l = favs(),
    had = l.some(f => f.url === st.url);
  X.set.LS.set(
    'jia_radio_favs',
    had ? l.filter(f => f.url !== st.url) : [{ name: st.name, url: st.url, desc: st.desc || '', ...(st.uuid ? { uuid: st.uuid } : {}) }, ...l],
  );
  emit();
  return !had;
}

/* ===== 방송사 목록: 하루에 한 번 새로 받고, 못 받으면 저장해 둔 것 ===== */
let koP = null;
export function koList() {
  if (koP) return koP;
  const c = X.set.LS && X.set.LS.get('jia_radio_ko', null);
  const net = Promise.resolve()
    .then(() => X.set.api({}))
    .then(r => {
      const l = r && !r.error && r.data && r.data.items;
      if (!Array.isArray(l)) throw new Error('off');
      X.pass = r.data.pass || X.pass;
      X.set.LS && X.set.LS.set('jia_radio_ko', { at: Date.now(), l, pass: X.pass });
      return l;
    });
  koP = net.catch(() => {
    koP = null;
    if (c && c.l) return c.l;
    throw new Error('off');
  });
  return koP;
}
