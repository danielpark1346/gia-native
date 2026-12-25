/* 사진 주소 되살리기·화면 준비 상수 */

// 사진 링크를 7일짜리로 만들고 6일간 같은 링크 재사용 → 폰 캐시가 계속 맞음(아이폰 앱은 서비스워커가 없어 특히 중요)
const URL_TTL = 7 * 24 * 3600,
  URL_REUSE = 6 * 864e5;
/* 사진·영상 링크가 깨졌을 때(서명 만료·키 교체로 400) 한 번만 새로 서명해서 다시 붙임 — 화면 어디서든.
   파일이 정말 없으면 다시 요청하지 않게 표시(같은 깨진 주소를 계속 부르는 것 방지) */
// 영상의 휴대폰 자체 전체화면(안드로이드 ⛶ / 아이폰 전체화면) 대신 우리 크게 보기로: 날짜·위치·저장이 보이고, 컨트롤이 내비게이션 바에 안 가림
function _nativeFsToViewer(v) {
  if (!v || v.tagName !== 'VIDEO') return;
  try {
    if (document.fullscreenElement) document.exitFullscreen();
  } catch (_) {}
  try {
    if (v.webkitDisplayingFullscreen && v.webkitExitFullscreen) v.webkitExitFullscreen();
  } catch (_) {}
  if (v.closest('#viewer')) return; // 이미 크게 보기 안이면 그대로 둠
  const box = v.closest('.vid') || v.closest('.b.media'); // 피드 영상 / 대화방 영상
  const btn = box && box.querySelector('.vx');
  if (btn) setTimeout(() => btn.click(), 50);
}
document.addEventListener('fullscreenchange', () => {
  const el = document.fullscreenElement;
  if (el && el.tagName === 'VIDEO') _nativeFsToViewer(el);
});
document.addEventListener('webkitbeginfullscreen', e => _nativeFsToViewer(e.target), true); // 아이폰: 영상 전체화면 시작
const _resigned = new Set(),
  _fixedTo = new Map(); // 고친 주소: 같은 깨진 사진이 나중에 다른 자리에 또 그려지면 이걸로 바로 바꿈
document.addEventListener(
  'error',
  async e => {
    const el = e.target;
    if (!el || !(el.tagName === 'IMG' || el.tagName === 'VIDEO' || el.tagName === 'SOURCE')) return;
    const src = el.currentSrc || el.getAttribute('src') || '';
    // 옛 Supabase 저장소 주소, 또는 R2(미디어 서버) 주소 /o/<경로>?e=..&s=..
    const m = /\/storage\/v1\/(?:object|render\/image)\/sign\/photos\/([^?]+)/.exec(src) || /\/o\/([^?]+)\?e=\d+&s=/.exec(src);
    if (!m || !sb) return;
    let path = decodeURIComponent(m[1]);
    const wasThumb = /-t\.jpg$/i.test(path);
    if (wasThumb) path = path.replace(/-t\.jpg$/i, '.jpg'); // 썸네일이 깨졌으면 원본으로
    const keys = Object.keys(S.urls).filter(k => S.urls[k] && S.urls[k].url === src);
    const once = path + (wasThumb || src.includes('/render/image/') ? '|t' : '|o');
    if (_resigned.has(once)) {
      const good = _fixedTo.get(once);
      if (good && good !== src && el.tagName === 'IMG') el.src = good;
      else if (good && once.endsWith('|o')) mediaGone(once, src, path, el.tagName); // 원본이 새 주소로도 안 열릴 때만 (작은 미리보기가 없는 건 정상)
      return;
    }
    _resigned.add(once); // 같은 파일·종류는 한 번만 (무한 반복 방지)
    try {
      const { data, error } = await DB.storage.createSignedUrl(path, URL_TTL);
      if (error || !data || !data.signedUrl) {
        // 주소를 못 받음(파일이 없다는 뜻은 아님). 연결이 끊긴 거면 15초 뒤, 서버가 거절한 거면 10분 뒤 다시 시도
        const net = navigator.onLine === false || (error && error.net),
          ms = net ? 15e3 : 600e3;
        if (!net)
          keys.forEach(k => {
            S.urls[k] = { url: '', exp: Date.now() + ms };
          });
        setTimeout(() => {
          _resigned.delete(once);
          if (net && el.isConnected && el.getAttribute('src') === src) el.src = src;
        }, ms);
        if (!net) window.giaLogError && giaLogError('media', '보기 주소를 못 받음: ' + path, '', el.tagName);
        return;
      }
      const now = Date.now();
      let fresh = data.signedUrl;
      _fixedTo.set(once, fresh);
      for (const k of keys) S.urls[k] = { url: data.signedUrl, exp: now + URL_REUSE }; // 썸네일 자리(t800: 등)가 깨졌으면 원본으로
      if (!keys.length) S.urls[path] = { url: data.signedUrl, exp: now + URL_REUSE };
      const all = new Set([el, ...document.querySelectorAll('img, video')].filter(x => x === el || x.getAttribute('src') === src)); // 같은 깨진 주소를 쓰는 화면 속 모든 사진·영상
      all.forEach(x => {
        if (x.tagName === 'VIDEO') {
          const t = x.currentTime || 0;
          x.src = fresh;
          try {
            x.load();
            if (t) x.currentTime = t;
          } catch (_) {}
        } else x.src = fresh;
      });
    } catch (_) {}
  },
  true,
);

const SVG = {
  heart:
    '<svg class="i" viewBox="0 0 24 24"><path d="M12 20.3s-7.6-4.6-9.5-9.4C1.1 7.3 3.5 3.9 7 3.9c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.5 0 5.9 3.4 4.5 7-1.9 4.8-9.5 9.4-9.5 9.4z"/></svg>',
  heartFill:
    '<svg viewBox="0 0 24 24"><path d="M12 20.3s-7.6-4.6-9.5-9.4C1.1 7.3 3.5 3.9 7 3.9c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.5 0 5.9 3.4 4.5 7-1.9 4.8-9.5 9.4-9.5 9.4z"/></svg>',
  cmt: '<svg class="i" viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-11.9 7.8L3.5 20.5l1.3-5.4A8.5 8.5 0 1 1 21 11.5z"/></svg>',
  send: '<svg class="i" viewBox="0 0 24 24"><path d="M21.5 3 10.6 13.9M21.5 3l-6.8 18.5-4.1-7.6L3 9.8z"/></svg>',
  share2:
    '<svg class="i" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5 15.4 6.5M8.6 13.5l6.8 4"/></svg>',
};
let svState = null;
let feedObserver = null;
// ── 피드 슬롯(광고/공구) 삽입 훅 ───────────────────────────────
// 나중에 광고·공구 카드를 넣을 때: 간격은 FEED_SLOT_EVERY로 정하고,
// feedSlotHTML()이 카드 HTML을 반환하게만 바꾸면 됨. 지금은 '' → 화면 변화 없음.
// 예) return `<div class="feed-slot" data-slot="${i}">...AdMob/공구...</div>`;
const FEED_SLOT_EVERY = 6; // 카드 N개마다 슬롯 1개 (0이면 비활성)
/* ===== 쿠팡 파트너스 (AF3369624) — 공구가 없을 때 피드 사이 'Sponsored' 줄 광고 ===== */
S.cp = [];
const CP_NOTICE = '이 게시물은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
const CP_BANNER = 'https://jia-family-album-me6i.netlify.app/ad/cp.html?h=150';
const CP_IDS = [1067862, 1067883, 1067884, 1067885, 1067887]; // 쿠팡 다이나믹 배너들 — 광고 자리마다 돌아가며 다른 배너   // 쿠팡이 localhost referrer를 막아서 우리 도메인 래퍼를 거침
/* ===== 지아아빠 공구 (컬렉티브 링크) — 진행 중인 공구가 있을 때만 노출 ===== */
S.gg = [];
const _ggT = new Set();
// 메인(앨범) 좌우 스와이프로 피드↔앨범 전환
(function () {
  const el = $('#p-album');
  if (!el || true) return;
  let x0 = null,
    y0 = null,
    ok = false; // React는 Shell.jsx Panes가 처리
  el.addEventListener(
    'touchstart',
    e => {
      if (e.touches.length !== 1) {
        x0 = null;
        return;
      }
      const t = e.target;
      ok = !t.closest('.car,.stories,.story,input,textarea,video');
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
    },
    { passive: true },
  );
  el.addEventListener(
    'touchend',
    e => {
      if (x0 == null || !ok) {
        x0 = null;
        return;
      }
      const t = e.changedTouches[0],
        dx = t.clientX - x0,
        dy = t.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) {
        const v = dx < 0 ? 'grid' : 'feed';
        if (curView() !== v) {
          setAlbumView(v);
          reloadPosts();
          mainTop();
        }
      }
    },
    { passive: true },
  );
})();
/* 위쪽 ＋ 버튼: 탭마다 하는 일이 바뀜 */
const ADD_ICONS = {
  plus: '<svg class="i" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5.5"/><path d="M12 8v8M8 12h8"/></svg>',
  msg: '<svg class="i" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/></svg>',
  cal: '<svg class="i" viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="16.5" rx="3.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M12 12.5v6M9 15.5h6"/></svg>',
  log: '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 8v8M8 12h8"/></svg>',
  inv: '<svg class="i" viewBox="0 0 24 24"><circle cx="9.5" cy="8" r="4"/><path d="M2.5 20.5c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5M19 8v6M16 11h6"/></svg>',
};

// 인스타처럼: 피드 영상이 화면에 들어오면 음소거 자동재생, 벗어나면 정지. 🔇 탭하면 소리
let _vidObs;

/* ===== 댓글: 답글(대댓글)·수정·삭제 ===== */
S.openReplies = new Set();
let _reactEnv = null;

let _cmtVVfit = null;
/* ===== React 댓글 시트 (web-react/src/Comments.jsx) ===== */
let _cmtRev = 0;
/* =========================================================
 *  사진 편집기 (자르기·회전·이모지·스티커·도형·펜·글자)
 *  src: Blob|File 또는 이미지 URL,  onSave(blob)
 * ========================================================= */
const PED_EMOJI = [
  '❤️',
  '😍',
  '🥰',
  '😘',
  '😊',
  '🤣',
  '👶',
  '🍼',
  '🎀',
  '⭐',
  '✨',
  '🌸',
  '🌟',
  '🎉',
  '🥳',
  '👍',
  '💕',
  '💖',
  '🔥',
  '🌈',
  '🦄',
  '🐥',
  '🐰',
  '🧸',
  '🍭',
  '👑',
  '💯',
  '😭',
  '🥹',
  '🫶',
];
const PED_COLORS = ['#ff4f8b', '#ffffff', '#111111', '#ffd23f', '#4fc7be', '#5b9dff', '#9b7bff', '#ff7a45', '#2ecc71'];
const PED_FILTERS = [
  ['원본', 'none'],
  ['밝게', 'brightness(1.15)'],
  ['따뜻', 'sepia(.25) saturate(1.3) brightness(1.05)'],
  ['쿨톤', 'saturate(1.1) hue-rotate(-12deg) brightness(1.04) contrast(1.05)'],
  ['선명', 'contrast(1.25) saturate(1.3)'],
  ['뽀샤시', 'brightness(1.12) contrast(.95) saturate(1.08)'],
  ['빈티지', 'sepia(.4) contrast(.9) brightness(1.05) saturate(1.2)'],
  ['흑백', 'grayscale(1) contrast(1.08)'],
  ['모노', 'grayscale(1) contrast(1.3) brightness(1.05)'],
];

const tooLargeMsg = '파일이 저장소 한도보다 커요. Supabase Storage 설정의 파일 크기 한도를 올려주세요.';
const reloadLogs = debounce(() => logsChanged(), 400);
// 기록이 바뀌었을 때(남김·고침·지움, 다른 폰에서 바꾼 것 포함): 하루 화면·수유 탭 캐릭터·알림 시각·홈 화면 위젯을 모두 '지금 남아 있는 기록'으로 다시 맞춤
async function logsChanged() {
  await Promise.allSettled([loadDay(), loadFeeds()]);
  renderFeedStatus();
  try {
    wgRefresh();
  } catch (_) {}
}

// 36개월 이상: 「2017 소아청소년 성장도표」(질병관리청·대한소아청소년과학회, 3~18세 한국 아동) 50백분위 — 나이(세)별 [키cm, 몸무게kg]
const KR_LATE = {
  M: {
    3: [96.5, 14.7],
    4: [103.1, 16.8],
    5: [109.6, 18.9],
    6: [115.9, 21.3],
    7: [122.1, 24.2],
    8: [127.9, 27.5],
    9: [133.4, 31.3],
    10: [138.8, 35.5],
    11: [144.7, 40.2],
    12: [151.4, 45.4],
    13: [158.6, 50.9],
    14: [165.0, 56.0],
    15: [169.2, 60.1],
    16: [171.4, 62.9],
    17: [172.6, 64.5],
    18: [173.6, 66.7],
  },
  F: {
    3: [95.4, 14.2],
    4: [102.1, 16.3],
    5: [108.6, 18.4],
    6: [114.7, 20.7],
    7: [120.8, 23.4],
    8: [126.7, 26.6],
    9: [132.6, 30.2],
    10: [139.1, 34.4],
    11: [145.8, 39.1],
    12: [151.7, 43.7],
    13: [155.9, 47.7],
    14: [158.3, 50.5],
    15: [159.5, 52.6],
    16: [160.0, 53.7],
    17: [160.2, 54.1],
    18: [160.6, 54.0],
  },
};
const WHO_LATE = { M: { 30: [91.9, 13.3] }, F: { 30: [90.7, 12.7] } };
Object.keys(KR_LATE).forEach(G =>
  Object.entries(KR_LATE[G]).forEach(([y, v]) => {
    WHO_LATE[G][y * 12] = v;
  }),
);

$('#feedList') &&
  $('#feedList').addEventListener('click', e => {
    if (!(isParent() || isGod())) return;
    const it = e.target.closest('.f');
    if (!it || !it.dataset.id) return;
    const lg = S.feeds.find(l => l.id === it.dataset.id);
    if (lg) logModal(lg);
  });

let fwEnd = null; // 보고 있는 주의 마지막 날(dkey)
let fwShow = { formula: true, pumped: true, breast: true, count: true };
let fwDays = null,
  fwFeeds = null;
let BT = LS.get('jia_bf', T0());
BT.B = BT.B || 0;
BT.L = BT.L || 0;
BT.R = BT.R || 0;
BT.botMl = BT.botOn ? BT.botMl || null : (BT.botMl ?? 60);
BT.botOn = !!BT.botOn;
BT.botKind = BT.botKind || 'formula';
if (BT.start && !BT.side && Date.now() - (BT.lastAt || BT.start) > 3 * 3600e3) BT = T0(); // 오래 방치된 타이머는 새로 시작
let BTS = LS.get('jia_bf_sv', { at: 0, dirty: false }); // 수유 타이머: 서버에서 마지막으로 본 시각(at) · 아직 못 올린 변경(dirty)
let SL = LS.get('jia_sleep', { start: null });
