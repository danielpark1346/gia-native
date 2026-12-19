/* 앱 상태·상수와, 불러올 때 바로 실행되는 문장들 (원래 순서 그대로 — 순서를 바꾸지 마세요) */
// 서버 요청은 전부 여기(web-react/src/data/db/)의 이름 붙은 함수로: DB.<표 또는 rpc·storage·auth·realtime·edge>.<이름>(...)
const DB = GiaReact.db.createDB(() => sb);
/* Gia 앱 본체(화면 밖 로직: 데이터·서버·상태). 화면은 react/gia-react.js. index.html에서 불러옴 — ?v= 는 index.html·sw.js와 같아야 함 */
// React 탭 화면 틀 (web-react/src/Shell.jsx Panes): 다른 코드가 화면 안 요소를 찾기 전에 먼저 그림.
// 안쪽 내용은 처음 HTML 그대로 한 번만 넣고, 보이기·숨기기와 앨범 좌우 밀기만 React가 맡음.
const PANE_HTML = ['album', 'today', 'cal', 'feed'].map(id => ({ id, html: { __html: id === 'album' ? document.getElementById('p-' + id).innerHTML : `<span id="${id}Slot" style="display:contents"></span>` } }));   // 캘린더·오늘·수유 탭 안쪽은 React(Calendar.jsx, Today.jsx, FeedTab.jsx)
let PANE_SCROLL = null;   // React 화면 스크롤 명령 { n, top | sel, block }
renderPanes();
// 게시물 카드로 이동 + 테두리 강조(hl ms). React는 Feed.jsx가
let FEED_FOCUS = null;
// 화면 위에 뜨는 층 (main.jsx Layers): 개발자 바 · 진행 바 · 스토리 · 댓글 시트 · 편집기
const LY = { dev: null, prog: null, sv: [], cmt: [], ped: [] };let _lyN = 0;
// React 앱 틀 상태 (web-react/src/Frame.jsx): 바텀시트 틀, 사진 뷰어 틀, 채팅 아래 줄들, 토스트
const RF = { body: {}, modal: { open: false, tall: false }, viewer: { open: false }, viewerAct: {}, toasts: [], tid: 0, stkOpen: false, stkReady: false, typing: [] };
renderModalFrame();renderViewerFrame();
/* @capgo OTA 롤백 방지: 실행 '즉시'(10초 타임아웃 전) 준비됨 신호. 다른 로직·네트워크보다 최우선. */
try { var _C0 = window.Capacitor; if (_C0 && _C0.isNativePlatform && _C0.isNativePlatform()) { var _CU0 = (_C0.Plugins && _C0.Plugins.CapacitorUpdater) || window.CapacitorUpdater; if (_CU0 && _CU0.notifyAppReady) _CU0.notifyAppReady(); } } catch (e) {}   // React 화면 파일이 있을 때만 '정상' → 없으면 이전 OTA로 자동 복귀
/* =========================================================
 *  ★ 설정 ★  anon(public) key 만 넣으세요. service_role 키 절대 금지!
 * ========================================================= */
const SUPABASE_URL = 'https://nisdhfbrswznycpozprl.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_fLUUHW-IhtYqf3c7ZK-5Sg_9JaIXi7q';

const WD = '일월화수목금토';
// 모든 날짜·시간은 한국시간(KST, +09:00) 기준으로 고정 — 기기 시간대와 무관하게 동일하게 표시
const KSTMS = 9 * 3600e3;
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
             set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

const KINDS = {
  breast:  { icon:'🤱', name:'모유수유',  color:'#FFD0D8' },
  formula: { icon:'🍼', name:'분유',      color:'#FFE0BD' },
  pumped:  { icon:'🥛', name:'유축 모유', color:'#FFF0B8' },
  pump:    { icon:'💧', name:'유축하기',  color:'#D3EBFB' },
  diaper:  { icon:'🧷', name:'기저귀',    color:'#DDF2C8' },
  sleep:   { icon:'😴', name:'수면',      color:'#DCDAFB' },
  bath:    { icon:'🛁', name:'목욕',      color:'#C9F0EC' },
  temp:    { icon:'🌡️', name:'체온',      color:'#FBD6D6' },
  med:     { icon:'💊', name:'투약',      color:'#E8D8FB' },
  note:    { icon:'📝', name:'메모·일기', color:'#F1EBE3' },
};
const STRIP = { breast:'#FF8FA3', formula:'#FFB86B', pumped:'#F5C84C', pump:'#7DBDEB', diaper:'#8CCB5E', sleep:'#8D88F0', bath:'#4FC7BE', temp:'#EF7F7F', med:'#B58AEB', note:'#C9BBAA' };
const FEED = ['breast', 'formula', 'pumped'];
/* 촌수 (엄마·아빠 기준) */
// 가까운 순서: 엄마·아빠 → 가족 → 친척 → 친구(가장 넓음). 숫자가 작을수록 가까움(더 많이 봄)
const CHON = {
  0:  { n:'엄마·아빠', who:'부부 · 관리자', ex:'모든 사진·기록을 보고 올릴 수 있어요' },
  1:  { n:'가족',   who:'가장 가까운 가족', ex:'엄마·아빠 바로 다음, 늘 함께하는 가까운 가족' },
  2:  { n:'친척',   who:'가까운 친척',     ex:'할머니·할아버지, 이모·고모·삼촌·외삼촌 등' },
  99: { n:'친구',   who:'친구·지인 (가장 넓게)', ex:'친구·지인 등 — 모두에게 공개' },
};
const CHON_KEYS = [0, 1, 2, 99];
const CHON_ASSIGN = CHON_KEYS;
// ===== 아빠쪽(P)/엄마쪽(M)/양쪽(B) =====
const SIDE = { P: '아빠쪽', M: '엄마쪽', B: '양쪽(아빠·엄마쪽)' };
// 공개 범위 = 촌수 범위 × 아빠쪽/엄마쪽 (두 개의 선택)
const VIS_RANGE = [
  { v: '0', t: '🔒 엄마·아빠만' },
  { v: '1', t: '👨‍👩‍👧 가족까지' },
  { v: '2', t: '👪 친척까지' },
  { v: '99', t: '🌏 친구까지 (모두 공개)' },
];
const VIS_SIDE = [['', '👪 양쪽 (아빠·엄마쪽)'], ['P', '👨 아빠쪽만'], ['M', '👩 엄마쪽만']];
const VIS_ENV = { range: VIS_RANGE, side: VIS_SIDE };   // React VisPicker용
const DIAPER = { pee:'소변', poo:'대변', both:'소변+대변' };

/* ---------- 상태 ---------- */
let sb, channel, deferredInstall = null;
const FAM_CH = {};   // 가족별 비공개 실시간 채널 (접속중·입력중)
const S = { me:null, members:{}, babies:[], babyId:null, fam:{ baby_name:'박지아', baby_first:'지아', baby_surname:'박', baby_gender:null, emoji_set:{}, baby_birth:null, feed_interval_min:180 },
  posts:[], urls:{}, stories:[], storySeen:new Set(), storyLikes:new Set(), storyLikeCnt:{}, storyCmtCnt:{}, logDate: dkey(new Date()), logs:[], feeds:[], msgs:[], online:new Set(),
  tab:'album', unread:0, calMonth:null, extra:0, unseen:{}, notis:[], godView:null, health:null, bottle:{ kind:'formula', ml:60, mode:'timer', start:null } };
/* ----- 로컬 데이터 캐시: 앱 열면 마지막 데이터를 즉시 보여주고 백그라운드로 갱신 (인스타식) ----- */
const CKEY = 'gia_cache_v2';   // v2: 가족ID(famId) 포함 + god/크로스테넌트 잔상 방지 (기존 v1 캐시는 자동 폐기)
const cacheSave = debounce(saveCache, 1500);
/* ----- 개발자 모드 (아빠 전용): 다른 촌수로 보기 ----- */
const DEV_PHONE = '01030130317';
// React 로그인·가입·첫 설정 화면: 지금 화면 · 초대받은 사람 닉네임 기본값 · 새 가족 처음부터(reset) · 초대 명단 비우기(inviteN)
const SCR = { cur: null, nick: null, reset: 0, inviteN: 0 };
const SCREEN_ACT = {
  show: id => show(id),
  otpSend: async phone => { try { await otpSend(phone); return {}; } catch (e) { return { error: String(e.message || e) }; } },
  otpVerify: async (phone, code, kind) => {
    try { const r = await otpVerify(phone, code); if (!r.verified) throw new Error('wrong_code');
      let note = null;
      if (kind === 'create') { try { const { data: reg } = await DB.rpc.phoneRegistered({ p_phone: phone }); note = reg && reg.has_space ? 'space' : reg && reg.registered ? 'reg' : null; } catch (_) {} }
      return { note };
    } catch (err) { return { error: String(err.message || err) }; } },
  join: async ({ phone, code }) => {
    try {
      const { data: { session } } = await DB.auth.getSession();
      if (!session) return { noSession: true, error: '' };   // verifyOtp로 폰 고정 세션이 생겼어야 함
      let joined = false;
      if (code) { const { error: ce } = await DB.rpc.joinByCode({ p_phone: phone, p_code: code }); if (!ce) joined = true; else if (!String(ce.message || ce).includes('bad_code')) throw ce; }
      if (!joined && !code) { try { const { data: sp } = await DB.rpc.mySpaces(); if (Array.isArray(sp) && sp.length) { await afterAuth(); return null; } } catch (_) {} }
      if (!joined) { const { error } = await DB.rpc.joinFamily({ p_phone: phone, p_code: code }); if (error) throw error; }
      await afterAuth(); return null;
    } catch (err) { return { error: String(err.message || err) }; } },
  legal: w => openLegal(w),
  addBaby: cb => openOnbBabyModal(cb),
  createFamily: async f => { try { await createFamilyFlow(f); SCR.inviteN++; show('invite'); return null; } catch (err) { return { error: String(err.message || err) }; } },
  addInvite: async v => { const { error } = await DB.invites.upsert(
    { phone: v.phone, label: v.label, chon: v.chon, side: v.side, role: v.chon === 0 ? 'parent' : 'family' }
  ); return error ? error.message : null; },
  rmInvite: async phone => { try { await DB.invites.deleteByPhoneFamilyId(phone, S.me.family_id); } catch (e) {} },
  pickContact: () => pickContactData(),
  fmtPhone: p => fmtPhone(p), chonName: c => CHON[c] ? CHON[c].n : '친척',
  finish: () => { S.tab = 'album'; startApp(); setTab('album'); },
  saveNick: async ({ nick, real, av }, uploading) => {
    const { error } = await DB.rpc.setNickname({ p_nickname: nick, p_real_name: real }); if (error) return error.message;
    S.me.nickname = nick;
    if (av) { uploading(); await uploadOnbAvatar(av); }
    startApp(); return null; },
};

/* =========================================================
 *  부팅 / 입장
 * ========================================================= */
// ===== 활성 가족(멀티 가족 소속) =====
let ACTIVE_FAM = localStorage.getItem('jia_familyId') || '';
let VFAM = null, XSAVE = null;   // 다른 스페이스 방을 내 스페이스 유지한 채 열 때 임시 뷰 가족
let MY_UID = '';
/* 앱 시작 실패 화면: 라이브러리를 못 불러왔거나 서버에 연결이 안 될 때 로그인 화면 대신 "다시 시도"를 보여줌 */
let BOOT_HARD_FAIL = false, BOOT_STEP = '시작';
/* 재전송 카운트다운 (연속발송 방지) */
const _resendT = {};

/* 초대 입장: 폰 인증 */
const GV = { verified: false };

/* ----- 약관 · 개인정보처리방침 ----- */
const LEGAL_DATE = '2026년 12월 15일';
const CF = { gender: null, role: null, verified: false, babies: [] };

/* 새 가족 3단계: 가족 초대 (비밀번호 + 명단) */
let _obInv = [];

/* 온보딩(닉네임 단계) 프로필 사진 피커 */
const OBAV = { wc: null, nick: null };
let started = false;
const babyNavActions = {
  noMenu: () => { if (isParent()) settingsNav('babies'); }, select: id => selectBaby(id), addBaby: () => settingsNav('babies'), joinCode: () => openJoinByCode(), newSpace: () => startNewSpace(),
  godFams: () => openGodFamilies(), godBack: () => { try { localStorage.removeItem('jia_godfam'); localStorage.removeItem(CKEY); } catch (_) {} location.reload(); } };

// React 고정 틀용: 처음 HTML에 있던 아이콘(SVG)을 한 번 모아둠 (Shell.jsx Tabs·TopRight·AlbumBar가 씀)
const SHELL_ICONS = (() => {
  const q = sel => { const e = document.querySelector(sel); return e ? e.outerHTML : ''; };
  return {
    tabs: [...document.querySelectorAll('#tabs > button')].map(b => { const lab = b.querySelector(':scope > span:not(.home-ic):not(#chatBadgeSlot)');
      return { t: b.dataset.tab, cls: [...b.classList].filter(c => c !== 'on').join(' '), icon: b.firstElementChild.outerHTML, label: lab ? lab.textContent : null, labelCls: lab ? lab.className : '' }; }),
    top: { settings: q('#btnSettings svg'), bell: q('#btnBell svg'), grad: q('#meBox > svg') },
    bar: { feed: q('#albumView [data-v="feed"] svg'), grid: q('#albumView [data-v="grid"] svg'), cal: q('#btnCal svg') },
    chat: { plus: q('#chatPlus svg'), stk: q('#stkBtn svg'), send: q('#sendBtn svg') },
  };
})();
let _chatFocusN = 0;

/* =========================================================
 *  모달
 * ========================================================= */
let _modalThemeRestore = null;
let _strSheet = false;
// 뷰어(사진 상세보기) 전용 줌 — 앱 전체 줌은 막혀있어 커스텀 핀치/더블탭/팬 구현
const vz = { scale: 1, tx: 0, ty: 0 };
S.mediaCache = S.mediaCache || {};

/* =========================================================
 *  앨범 (인스타 피드)
 * ========================================================= */
const POST_PAGE = GiaReact.feedData.PAGE;   // 24, 실제 값은 web-react/src/data/feedData.js —   // 초기 로딩 사진 수↓ → 첫 앨범 화면 빠르게(나머지는 스크롤 시 자동 로드)
const reloadPosts = debounce(() => loadPosts(false), 700);
const secSyncRT = debounce(() => { if (S.me) refreshSections(); }, 3500);   // 실시간 수신 후 서버 섹션 미확인 재조회(알림 bump 반영 대기)

// 사진 링크를 7일짜리로 만들고 6일간 같은 링크 재사용 → 폰 캐시가 계속 맞음(아이폰 앱은 서비스워커가 없어 특히 중요)
const URL_TTL = 7 * 24 * 3600, URL_REUSE = 6 * 864e5;
/* 사진·영상 링크가 깨졌을 때(서명 만료·키 교체로 400) 한 번만 새로 서명해서 다시 붙임 — 화면 어디서든.
   파일이 정말 없으면 다시 요청하지 않게 표시(같은 깨진 주소를 계속 부르는 것 방지) */
const _resigned = new Set();
document.addEventListener('error', async e => {
  const el = e.target; if (!el || !(el.tagName === 'IMG' || el.tagName === 'VIDEO' || el.tagName === 'SOURCE')) return;
  const src = el.currentSrc || el.getAttribute('src') || ''; const m = /\/storage\/v1\/(?:object|render\/image)\/sign\/photos\/([^?]+)/.exec(src);
  if (!m || !sb) return;
  const path = decodeURIComponent(m[1]), keys = Object.keys(S.urls).filter(k => S.urls[k] && S.urls[k].url === src);
  const once = path + (src.includes('/render/image/') ? '|t' : '|o'); if (_resigned.has(once)) return; _resigned.add(once);   // 같은 파일·종류는 한 번만 (무한 반복 방지)
  try {
    const { data, error } = await DB.storage.createSignedUrl(path, URL_TTL);
    if (error || !data || !data.signedUrl) {   // 파일 없음: 빈 주소로 두어 다시 부르지 않음 (영상은 첫 장면으로 대체됨)
      keys.forEach(k => { S.urls[k] = { url: '', exp: Date.now() + 864e5 }; });
      window.giaLogError && giaLogError('media', '파일 없음: ' + path, '', el.tagName); return;
    }
    const now = Date.now(); let fresh = data.signedUrl;
    for (const k of keys) {
      const w = /^t(\d+):/.exec(k);
      if (w) { try { const r = await DB.storage.createSignedUrl2(
        path,
        URL_TTL,
        { transform: { width: +w[1], quality: 72, resize: 'contain' } }
      ); if (r.data && r.data.signedUrl) { S.urls[k] = { url: r.data.signedUrl, exp: now + URL_REUSE }; if (k === keys[0]) fresh = r.data.signedUrl; continue; } } catch (_) {} }
      S.urls[k] = { url: data.signedUrl, exp: now + URL_REUSE };
    }
    if (!keys.length) S.urls[path] = { url: data.signedUrl, exp: now + URL_REUSE };
    const all = new Set([el, ...document.querySelectorAll('img, video')].filter(x => x === el || x.getAttribute('src') === src));   // 같은 깨진 주소를 쓰는 화면 속 모든 사진·영상
    all.forEach(x => { if (x.tagName === 'VIDEO') { const t = x.currentTime || 0; x.src = fresh; try { x.load(); if (t) x.currentTime = t; } catch (_) {} } else x.src = fresh; });
  } catch (_) {}
}, true);

const CAT = { baby: { tag: () => '#' + shortName(), name: () => shortName() }, daily: { tag: () => '#일상', name: () => '가족 일상' } };

const SVG = {
  heart: '<svg class="i" viewBox="0 0 24 24"><path d="M12 20.3s-7.6-4.6-9.5-9.4C1.1 7.3 3.5 3.9 7 3.9c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.5 0 5.9 3.4 4.5 7-1.9 4.8-9.5 9.4-9.5 9.4z"/></svg>',
  heartFill: '<svg viewBox="0 0 24 24"><path d="M12 20.3s-7.6-4.6-9.5-9.4C1.1 7.3 3.5 3.9 7 3.9c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.5 0 5.9 3.4 4.5 7-1.9 4.8-9.5 9.4-9.5 9.4z"/></svg>',
  cmt: '<svg class="i" viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-11.9 7.8L3.5 20.5l1.3-5.4A8.5 8.5 0 1 1 21 11.5z"/></svg>',
  send: '<svg class="i" viewBox="0 0 24 24"><path d="M21.5 3 10.6 13.9M21.5 3l-6.8 18.5-4.1-7.6L3 9.8z"/></svg>',
  share2: '<svg class="i" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5 15.4 6.5M8.6 13.5l6.8 4"/></svg>',
};
const STORY_BGS = [['#FF5FA2', '#B44CFF'], ['#FF9F40', '#FF5A2E'], ['#5AA9FF', '#7EDCE8'], ['#3DDC84', '#1FA2A8'], ['#FFD24A', '#FF8FA3'], ['#2b2b2b', '#555']];
let svState = null;
const STORY_RX = ['❤️', '😂', '😮', '😢', '👏', '🔥'];
let feedObserver = null;
// ── 피드 슬롯(광고/공구) 삽입 훅 ───────────────────────────────
// 나중에 광고·공구 카드를 넣을 때: 간격은 FEED_SLOT_EVERY로 정하고,
// feedSlotHTML()이 카드 HTML을 반환하게만 바꾸면 됨. 지금은 '' → 화면 변화 없음.
// 예) return `<div class="feed-slot" data-slot="${i}">...AdMob/공구...</div>`;
const FEED_SLOT_EVERY = 6;                 // 카드 N개마다 슬롯 1개 (0이면 비활성)
/* ===== 쿠팡 파트너스 (AF3369624) — 공구가 없을 때 피드 사이 'Sponsored' 줄 광고 ===== */
S.cp = [];
const CP_NOTICE = '이 게시물은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
const CP_BANNER = 'https://jia-family-album-me6i.netlify.app/ad/cp.html?h=150';
const CP_IDS = [1067862, 1067883, 1067884, 1067885, 1067887];   // 쿠팡 다이나믹 배너들 — 광고 자리마다 돌아가며 다른 배너   // 쿠팡이 localhost referrer를 막아서 우리 도메인 래퍼를 거침
/* ===== 지아아빠 공구 (컬렉티브 링크) — 진행 중인 공구가 있을 때만 노출 ===== */
S.gg = [];
const _ggT = new Set();
// 메인(앨범) 좌우 스와이프로 피드↔앨범 전환
(function () { const el = $('#p-album'); if (!el || true) return; let x0 = null, y0 = null, ok = false;   // React는 Shell.jsx Panes가 처리
  el.addEventListener('touchstart', e => { if (e.touches.length !== 1) { x0 = null; return; } const t = e.target;
    ok = !t.closest('.car,.stories,.story,input,textarea,video'); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', e => { if (x0 == null || !ok) { x0 = null; return; } const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) { const v = dx < 0 ? 'grid' : 'feed'; if (S.albumView !== v) { S.albumView = v; LS.set('jia_albumview', v); renderAlbum(); reloadPosts(); mainTop(); } } }, { passive: true });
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
// React 피드 버튼 → 기존 동작 함수 (좋아요는 바로 화면 반영 후 서버 저장)
const feedActions = {
  ggBuy: i => ggOpenLink((S.gg || [])[+i], 'feed'), cpOpen: i => ggOpenLink((S.cp || [])[+i], 'feed'), gonggu: i => openGonggu(+i || 0),
  longPress: (id, idx) => { const p = S.posts.find(x => x.id === id); if (!p) return; const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort); if (!photos.length) return;
    openMediaSheet(p, photos[Math.max(0, Math.min(photos.length - 1, idx))]); },
  like: (id, force) => toggleLike(id, !!force),
  comments: id => openPostComments(id),
  menu: id => openPostMenu(id),
  share: id => openPostShare(id),
  xshare: id => sharePostLink(id),
  likers: id => openLikers(id),
  vote: (id, opt) => toggleVote(id, opt),
  pollVoters: id => openPollVoters(id),
  tag: c => { S.albumFilter = c; renderAlbum(); mainTop(); toast(c === 'baby' ? `#${babyTagName()} 게시물만 보는 중` : `#${c.slice(2)} 게시물만 보는 중`); },
  openViewer: (id, idx) => { const p = S.posts.find(x => x.id === id); if (p) openViewer(postGallery(p), { idx: Math.max(0, idx || 0) }); },
  gridOpen: (date, i) => openDateGallery(date, +i),
  gridText: pid => { S.albumView = 'feed'; LS.set('jia_albumview', 'feed'); renderAlbum(); focusCard(pid, 'start', 1600); },
  loadMore: () => loadMorePosts(),
};

/* ===== 댓글 바텀시트 (인스타식: 올라와서 댓글 보고 맨 아래서 입력) ===== */
let _cmtSheetPid = null;
let _cmtVVfit = null;
/* ===== React 댓글 시트 (web-react/src/Comments.jsx) ===== */
let _cmtRev = 0;
/* =========================================================
 *  사진 편집기 (자르기·회전·이모지·스티커·도형·펜·글자)
 *  src: Blob|File 또는 이미지 URL,  onSave(blob)
 * ========================================================= */
const PED_EMOJI = ['❤️','😍','🥰','😘','😊','🤣','👶','🍼','🎀','⭐','✨','🌸','🌟','🎉','🥳','👍','💕','💖','🔥','🌈','🦄','🐥','🐰','🧸','🍭','👑','💯','😭','🥹','🫶'];
const PED_COLORS = ['#ff4f8b','#ffffff','#111111','#ffd23f','#4fc7be','#5b9dff','#9b7bff','#ff7a45','#2ecc71'];
const PED_FILTERS = [['원본','none'],['밝게','brightness(1.15)'],['따뜻','sepia(.25) saturate(1.3) brightness(1.05)'],['쿨톤','saturate(1.1) hue-rotate(-12deg) brightness(1.04) contrast(1.05)'],['선명','contrast(1.25) saturate(1.3)'],['뽀샤시','brightness(1.12) contrast(.95) saturate(1.08)'],['빈티지','sepia(.4) contrast(.9) brightness(1.05) saturate(1.2)'],['흑백','grayscale(1) contrast(1.08)'],['모노','grayscale(1) contrast(1.3) brightness(1.05)']];

/* 사진·영상 올리기 (가족 누구나) */
const MAX_VIDEO_MB = Infinity; // 앱 쪽 제한 없음 (실제 한도는 Supabase 저장소 설정)
const tooLargeMsg = '파일이 저장소 한도보다 커요. Supabase Storage 설정의 파일 크기 한도를 올려주세요.';
const reloadLogs = debounce(() => { loadDay(); loadFeeds(); }, 400);

const PARENT_ONLY_KINDS = ['diaper', 'temp', 'med'];   // 기본 '엄마·아빠만' (이제 변경 가능)
const FEED_ALL = ['breast', 'formula', 'pumped', 'pump'];
// WHO 아동 성장 기준 50백분위(중앙값) — 성별·개월별 [키cm, 몸무게kg]. 0~24개월 매월, 이후 30·36개월
const WHO_H = { M: [49.9,54.7,58.4,61.4,63.9,65.9,67.6,69.2,70.6,72.0,73.3,74.5,75.7,76.9,78.0,79.1,80.2,81.2,82.3,83.2,84.2,85.1,86.0,86.9,87.8],
                F: [49.1,53.7,57.1,59.8,62.1,64.0,65.7,67.3,68.7,70.1,71.5,72.8,74.0,75.2,76.4,77.5,78.6,79.7,80.7,81.7,82.7,83.7,84.6,85.5,86.4] };
const WHO_W = { M: [3.3,4.5,5.6,6.4,7.0,7.5,7.9,8.3,8.6,8.9,9.2,9.4,9.6,9.9,10.1,10.3,10.5,10.7,10.9,11.1,11.3,11.5,11.8,12.0,12.2],
                F: [3.2,4.2,5.1,5.8,6.4,6.9,7.3,7.6,7.9,8.2,8.5,8.7,8.9,9.2,9.4,9.6,9.8,10.0,10.2,10.4,10.6,10.9,11.1,11.3,11.5] };
// 36개월 이상: 「2017 소아청소년 성장도표」(질병관리청·대한소아청소년과학회, 3~18세 한국 아동) 50백분위 — 나이(세)별 [키cm, 몸무게kg]
const KR_LATE = {
  M: { 3: [96.5, 14.7], 4: [103.1, 16.8], 5: [109.6, 18.9], 6: [115.9, 21.3], 7: [122.1, 24.2], 8: [127.9, 27.5], 9: [133.4, 31.3], 10: [138.8, 35.5],
       11: [144.7, 40.2], 12: [151.4, 45.4], 13: [158.6, 50.9], 14: [165.0, 56.0], 15: [169.2, 60.1], 16: [171.4, 62.9], 17: [172.6, 64.5], 18: [173.6, 66.7] },
  F: { 3: [95.4, 14.2], 4: [102.1, 16.3], 5: [108.6, 18.4], 6: [114.7, 20.7], 7: [120.8, 23.4], 8: [126.7, 26.6], 9: [132.6, 30.2], 10: [139.1, 34.4],
       11: [145.8, 39.1], 12: [151.7, 43.7], 13: [155.9, 47.7], 14: [158.3, 50.5], 15: [159.5, 52.6], 16: [160.0, 53.7], 17: [160.2, 54.1], 18: [160.6, 54.0] } };
const WHO_LATE = { M: { 30: [91.9, 13.3] }, F: { 30: [90.7, 12.7] } };
Object.keys(KR_LATE).forEach(G => Object.entries(KR_LATE[G]).forEach(([y, v]) => { WHO_LATE[G][y * 12] = v; }));
// 주간 생활 패턴 — 최근 7일을 24시간 타임라인 세로 막대로 비교
let pwEnd = null;   // 보고 있는 주의 마지막 날

$('#feedList') && $('#feedList').addEventListener('click', e => {
  if (!(isParent() || isGod())) return; const it = e.target.closest('.f'); if (!it || !it.dataset.id) return;
  const lg = S.feeds.find(l => l.id === it.dataset.id); if (lg) logModal(lg);
});

/* ===== React 오늘 탭 (web-react/src/Today.jsx) ===== */
const TD = { day: false, growth: false };
const TODAY_ACT = {
  prev: () => { S.logDate = addDays(S.logDate, -1); loadDay(); }, next: () => { S.logDate = addDays(S.logDate, 1); loadDay(); }, today: () => { S.logDate = dkey(new Date()); loadDay(); },
  cal: () => openTodayCal(), pattern: () => openWeekPattern(), growthLog: () => openGrowthHistory(),
  growthTap: () => { const day = S.logDate, g = (S.growth || []).find(x => String(x.measured_on).slice(0, 10) === day); (isParent() || isGod()) ? openGrowthModal(g || { measured_on: day }) : openGrowthHistory(); },
  shortcut: k => { if (k === 'breast' && S.logDate === dkey(new Date()) && confirm('모유수유 타이머로 기록할까요?\n(취소를 누르면 직접 입력)')) return setTab('feed'); logModal({ kind: k }); },
  tlTap: id => { if (!isParent()) return; const lg = S.logs.find(l => l.id === id);
    if (lg?.kind === 'note' && !isMyUid(lg.created_by) && !isGod()) return toast(`메모·일기는 쓴 사람(${nameOf(lg.created_by)})만 고칠 수 있어요`); logModal(lg); },
};
let fwEnd = null;   // 보고 있는 주의 마지막 날(dkey)
let fwShow = { formula: true, pumped: true, breast: true, count: true };
let fwDays = null, fwFeeds = null;
let BT = LS.get('jia_bf', T0());
BT.B = BT.B || 0;BT.L = BT.L || 0;BT.R = BT.R || 0;BT.botMl = BT.botMl ?? 60;BT.botOn = !!BT.botOn;BT.botKind = BT.botKind || 'formula';
if (BT.start && !BT.side && Date.now() - (BT.lastAt || BT.start) > 3 * 3600e3) BT = T0(); // 오래 방치된 타이머는 새로 시작
let SL = LS.get('jia_sleep', { start: null });

/* ===== 자장가 (저작권 없는 합성음 · 오프라인 재생) ===== */
const LULLABIES = [
  ['brahms', '🎵', '브람스'],
  ['twinkle', '⭐', '반짝반짝'],
  ['mozart', '🎼', '모차르트'],
  ['beethoven', '🎻', '베토벤'],
  ['furelise', '🎹', '엘리제를 위하여'],
  ['canon', '🎶', '캐논'],
  ['minuet', '🎼', '미뉴에트'],
  ['white', '🌊', '백색소음'],
  ['rain', '🌧️', '빗소리'],
  ['shush', '💗', '쉬~ 소리'],
];
const MELODIES = {   // [음이름, 박자] · 공공도메인 멜로디
  brahms: { bpm: 72, notes: [['E4', .5], ['E4', .5], ['G4', 1], ['E4', .5], ['E4', .5], ['G4', 1], ['E4', .5], ['G4', .5], ['C5', 1], ['B4', .5], ['A4', .5], ['A4', .5], ['G4', 1.5], ['R', .5], ['D4', .5], ['D4', .5], ['F4', 1], ['B4', .5], ['A4', .5], ['G4', .5], ['B4', .5], ['C5', 2], ['R', 1]] },
  twinkle: { bpm: 88, notes: [['C4', 1], ['C4', 1], ['G4', 1], ['G4', 1], ['A4', 1], ['A4', 1], ['G4', 2], ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['D4', 1], ['D4', 1], ['C4', 2], ['G4', 1], ['G4', 1], ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['D4', 2], ['G4', 1], ['G4', 1], ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['D4', 2], ['C4', 1], ['C4', 1], ['G4', 1], ['G4', 1], ['A4', 1], ['A4', 1], ['G4', 2], ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['D4', 1], ['D4', 1], ['C4', 2], ['R', 1]] },
  mozart: { bpm: 70, notes: [['G4', .5], ['C5', .5], ['C5', .5], ['C5', .5], ['B4', .5], ['C5', .5], ['D5', .5], ['C5', 1.5], ['R', .5], ['G4', .5], ['E5', .5], ['E5', .5], ['E5', .5], ['D5', .5], ['E5', .5], ['F5', .5], ['E5', 1.5], ['R', .5], ['E5', .5], ['D5', .5], ['C5', .5], ['D5', .5], ['E5', .5], ['F5', .5], ['G5', 1.5], ['R', .5], ['C5', .5], ['C5', .5], ['B4', .5], ['A4', .5], ['G4', .5], ['A4', .5], ['G4', 2], ['R', 1]] },
  beethoven: { bpm: 82, notes: [['E4', 1], ['E4', 1], ['F4', 1], ['G4', 1], ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1], ['C4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['E4', 1.5], ['D4', .5], ['D4', 2], ['E4', 1], ['E4', 1], ['F4', 1], ['G4', 1], ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1], ['C4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['D4', 1.5], ['C4', .5], ['C4', 2], ['R', 1]] },
  furelise: { bpm: 76, notes: [['E5', .5], ['D#5', .5], ['E5', .5], ['D#5', .5], ['E5', .5], ['B4', .5], ['D5', .5], ['C5', .5], ['A4', 1], ['R', .5], ['C4', .5], ['E4', .5], ['A4', .5], ['B4', 1], ['R', .5], ['E4', .5], ['G#4', .5], ['B4', .5], ['C5', 1], ['R', .5], ['E4', .5], ['E5', .5], ['D#5', .5], ['E5', .5], ['D#5', .5], ['E5', .5], ['B4', .5], ['D5', .5], ['C5', .5], ['A4', 1], ['R', .5], ['C4', .5], ['E4', .5], ['A4', .5], ['B4', 1], ['R', .5], ['E4', .5], ['C5', .5], ['B4', .5], ['A4', 1.5], ['R', 1]] },
  canon: { bpm: 66, notes: [['F#5', 1], ['E5', 1], ['D5', 1], ['C#5', 1], ['B4', 1], ['A4', 1], ['B4', 1], ['C#5', 1], ['D5', 1], ['C#5', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['F#4', 1], ['G4', 1], ['E4', 1], ['D5', 1], ['F#5', 1], ['A5', 1], ['G5', 1], ['F#5', 1], ['D5', 1], ['F#5', 1], ['E5', 1], ['D5', 1], ['B4', 1], ['D5', 1], ['A4', 1], ['G4', 1], ['B4', 1], ['A4', 1], ['F#4', 1], ['D4', 2], ['R', 1]] },
  minuet: { bpm: 110, notes: [['D5', 1], ['G4', .5], ['A4', .5], ['B4', .5], ['C5', .5], ['D5', 1], ['G4', 1], ['G4', 1], ['E5', 1], ['C5', .5], ['D5', .5], ['E5', .5], ['F#5', .5], ['G5', 1], ['G4', 1], ['G4', 1], ['C5', 1], ['D5', .5], ['C5', .5], ['B4', .5], ['A4', .5], ['B4', 1], ['C5', .5], ['B4', .5], ['A4', .5], ['G4', .5], ['F#4', 1], ['G4', .5], ['A4', .5], ['B4', 1], ['A4', 1], ['G4', 2], ['R', 1]] },
};
const Lullaby = (() => {
  let ctx, master, nodes = [], loopT = null, cur = null;
  const ensure = () => { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); };
  const clearNodes = () => { nodes.forEach(n => { try { n.stop && n.stop(); } catch (_) {} try { n.disconnect(); } catch (_) {} }); nodes = []; if (loopT) { clearTimeout(loopT); loopT = null; } };
  function melody(def) {
    const beat = 60 / def.bpm, loop = () => {
      const old = nodes; nodes = []; old.forEach(n => { try { n.disconnect(); } catch (_) {} });
      let t = ctx.currentTime + 0.08, total = 0;
      def.notes.forEach(([nm, b]) => { const dur = b * beat, f = noteFreq(nm);
        if (f) { [1, 2].forEach((h, hi) => { const o = ctx.createOscillator(); o.type = hi ? 'sine' : 'triangle'; o.frequency.value = f * h; const g = ctx.createGain();
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(hi ? .08 : .32, t + .05); g.gain.setTargetAtTime(0, t + dur * .72, .12);
          o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .3); nodes.push(o, g); }); }
        t += dur; total += dur; });
      loopT = setTimeout(loop, total * 1000);
    }; loop();
  }
  function noise(kind) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2.5, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (kind === 'white') d[i] = w * .5; else { last = (last + .02 * w) / 1.02; d[i] = last * 3.2; } }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = kind === 'rain' ? 1900 : kind === 'shush' ? 1300 : 7000; src.connect(filt);
    if (kind === 'shush') { const amp = ctx.createGain(); amp.gain.value = .35; const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = .85; const lg = ctx.createGain(); lg.gain.value = .35; lfo.connect(lg); lg.connect(amp.gain); filt.connect(amp); amp.connect(master); lfo.start(); nodes.push(lfo, amp); }
    else filt.connect(master);
    src.start(); nodes.push(src, filt);
  }
  return {
    toggle(id) { ensure(); if (cur === id) return this.stop(); clearNodes(); cur = id;
      master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(MELODIES[id] ? .3 : .26, ctx.currentTime, .3);
      MELODIES[id] ? melody(MELODIES[id]) : noise(id); return id; },
    stop(fade = true) { if (!ctx) { cur = null; return null; } master.gain.setTargetAtTime(0, ctx.currentTime, fade ? .5 : .01); setTimeout(clearNodes, fade ? 900 : 40); cur = null; renderLullaby(); return null; },
    isMelody: id => !!MELODIES[id],
    get current() { return cur; },
  };
})();
renderLullaby();

/* ===== 라디오 (인터넷 스트리밍) ===== */
const Radio = (() => {
  let el = null, hls = null, cur = null;
  const audio = () => { if (!el) { el = new Audio(); el.preload = 'none'; } return el; };   // crossOrigin 미설정: CORS 없는 방송도 재생되게
  function stop() {
    const a = audio(); try { a.pause(); } catch (_) {} try { a.removeAttribute('src'); a.load(); } catch (_) {}
    if (hls) { try { hls.destroy(); } catch (_) {} hls = null; }
    cur = null; renderRadioState();
  }
  async function play(st) {
    const a = audio();
    try { if (typeof Lullaby !== 'undefined' && Lullaby.current) Lullaby.stop(false); } catch (_) {}   // 자장가와 동시재생 방지
    const url = st.url; cur = st; renderRadioState('loading');
    const isHls = /\.m3u8(\?|$)/i.test(url);
    if (hls) { try { hls.destroy(); } catch (_) {} hls = null; }
    try {
      if (isHls && !a.canPlayType('application/vnd.apple.mpegurl')) {
        if (!window.Hls) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
        hls = new window.Hls(); hls.loadSource(url); hls.attachMedia(a); hls.on(window.Hls.Events.MANIFEST_PARSED, () => a.play().catch(() => {}));
      } else { a.src = url; await a.play(); }
      renderRadioState();
    } catch (e) { toast('재생할 수 없는 방송이에요. 다른 방송을 선택해보세요.', 3500); cur = null; renderRadioState(); }
  }
  return { play, stop, get current() { return cur; } };
})();
let RADIO_LOADING = false;const RADIO_LIVE = new Set();   // React: 라디오 버튼(FeedTab.jsx)·라디오 시트의 재생 중 줄(Misc.jsx Radio)
const RADIO_BASE = 'https://de1.api.radio-browser.info';
const RADIO_CURATED = {
  sleep: [
    { name: 'Radio Paradise · Mellow (잔잔)', url: RP('mellow-128') },
    { name: 'Radio Swiss Classic (클래식)', url: RSWISS('rsc_de') },
    { name: 'Radio Swiss Jazz (잔잔 재즈)', url: RSWISS('rsj') },
    { name: 'Radio Paradise · World/Etc', url: RP('world-etc-128') },
  ],
  classic: [
    { name: 'Radio Swiss Classic', url: RSWISS('rsc_de') },
    { name: 'Venice Classic Radio', url: 'https://uk2.streamingpulse.com/ssl/vcr1' },
    { name: 'Linn Classical (Hi-Fi)', url: 'https://radio.linn.co.uk:8003/autodj' },
    { name: 'Radio Paradise · Mellow', url: RP('mellow-128') },
  ],
  lofi: [
    { name: 'Radio Paradise · Main', url: RP('aac-128') },
    { name: 'Radio Swiss Pop', url: RSWISS('rsp') },
    { name: 'Radio Paradise · Rock', url: RP('rock-128') },
    { name: 'Radio Paradise · Global', url: RP('global-128') },
  ],
};
const RADIO_CATS = [
  { k: 'fav',     label: '⭐ 즐겨찾기', fav: true },
  { k: 'sleep',   label: '🌙 수면',    curated: 'sleep' },
  { k: 'classic', label: '🎼 클래식',  curated: 'classic' },
  { k: 'lofi',    label: '🎧 칠·로파이', curated: 'lofi' },
  { k: 'kr',      label: '🇰🇷 한국',   q: 'bycountrycodeexact/KR?limit=120&hidebroken=true&order=votes&reverse=true' },
  { k: 'us',      label: '🇺🇸 미국',   q: 'bycountrycodeexact/US?limit=120&hidebroken=true&order=votes&reverse=true' },
  { k: 'gb',      label: '🇬🇧 영국',   q: 'bycountrycodeexact/GB?limit=120&hidebroken=true&order=votes&reverse=true' },
];
/* ===== React 수유 탭 (web-react/src/FeedTab.jsx) ===== */
const FT = { status: false, pet: false, timers: false, bot: false, guide: false };
let FW = null, _petKey = '', _petSay = '';
const FEED_ACT = {
  side: s => { if (s === 'B') { if (BT.side === 'B' || BT.botOn) tapSide('B'); else openBottleModal(); } else tapSide(s); },
  start: () => feedStartFn(), reset: () => feedResetFn(), save: () => feedSaveFn(), manual: () => openFeedPicker(), bottle: () => openBottleModal(),
  sleep: () => sleepBtnFn(), sleepManual: () => logModal({ kind: 'sleep' }),
  lullaby: id => { Lullaby.toggle(id); renderLullaby(); }, radio: () => { if (Radio.current) Radio.stop(); else openRadio(); },
  week: d => shiftFwWeek(d),
};

/* 다음 수유 알림 (앱이 열려 있거나 백그라운드에 살아있을 때) */
let notiTimer;
let pushFeedOn = false;
$('#notiBtn') && ($('#notiBtn').onclick = async () => {
  if (pushSupported()) return openNotiSettings();
  if (notiOn()) { LS.set('jia_noti', false); }
  else {
    if (!('Notification' in window)) return renderNoti();
    const p = await Notification.requestPermission();
    if (p !== 'granted') toast('알림 권한이 거부됐어요. 브라우저 설정에서 허용해주세요.');
    LS.set('jia_noti', p === 'granted');
  }
  scheduleNotify();
});
// 체류 시간 집계: 화면을 보고 있던 시간을 누적
let _activeStart = Date.now();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') _activeStart = Date.now(); else flushActive(); });
window.addEventListener('pagehide', flushActive);
// 특정 전화번호가 보유한 "왕" 배지들 HTML
const FAM_BADGES = [['visitKing', '👑', '방문왕', 'vk'], ['timeKing', '⏱️', '체류왕', 'tk'], ['likeKing', '❤️', '좋아요왕', 'lk'], ['storyKing', '✨', '스토리왕', 'sk'], ['commentKing', '💬', '댓글왕', 'ck'], ['postKing', '📷', '게시물왕', 'pk']];
// 방문 횟수 타이틀(뱃지) — 13단계
const GIA_TIERS = [
  [0, 'Gia 새싹', '🌱', '#49C17A'], [2, 'Gia 새내기', '🌿', '#5BBF6A'], [5, 'Gia 친구', '🌸', '#FF9BC4'],
  [10, 'Gia Lover', '💗', '#FF5FA2'], [20, 'Gia 찐팬', '💞', '#FF4D8D'], [35, 'Gia 팬클럽', '⭐', '#4AA3FF'],
  [55, 'Gia 열혈팬', '🌟', '#2E8BFF'], [80, 'Gia 준전문가', '🏅', '#A07CFF'], [120, 'Gia 전문가', '🏆', '#8E7CFF'],
  [170, 'Gia 마스터', '💎', '#36C5D0'], [250, 'Gia 레전드', '👑', '#C9A227'], [350, 'Gia 수호신', '🦄', '#FF8A3D'], [500, 'Gia 신화', '🔱', '#FFB020'],
];
// 지아 관심온도: 방문·체류로 오르고, 안 오면 식는다 (0~100°)
const GIA_BASE_TEMP = 36.5;   // 당근 매너온도처럼 기본 36.5°에서 시작
// 어디서든 아바타·이름을 누르면 프로필
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act="prof"][data-u]');
  if (!t || t.closest('#sheet')) return;
  e.stopPropagation(); openProfile(t.dataset.u);
}, true);

/* =========================================================
 *  지아 캐릭터 (다마고치처럼 수유 상태에 따라 표정이 바뀜)
 * ========================================================= */
const PET = {
  eating:  { face: 'eat',   say: ['냠냠 맛있어요 🍼', '꿀꺽꿀꺽~', '엄마 최고!'],       fx: 'hearts', mood: '먹는 중' },
  sleeping:{ face: 'sleep', say: ['쿨쿨… 💤', '새근새근…', '꿈나라 여행 중'],          fx: 'zzz',    mood: '자는 중' },
  full:    { face: 'happy', say: ['배불러요~ 행복해요 💕', '헤헤 기분 최고!', '방금 맘마 먹었어요'], fx: 'hearts', mood: '배불러요' },
  ok:      { face: 'smile', say: ['기분 좋아요 ☺️', '놀아주세요!', '까꿍!'],             fx: '',       mood: '기분 좋아요' },
  peckish: { face: 'hmm',   say: ['슬슬 배고파요…', '맘마 시간 다가와요', '쪽쪽… 손가락 빨기'], fx: 'sweat', mood: '조금 배고파요' },
  hungry:  { face: 'cry',   say: ['배고파요!! 응애~ 😭', '맘마 주세요!!', '응애응애!'],       fx: 'tears',  mood: '배고파요!' },
  none:    { face: 'smile', say: ['안녕하세요! 저는 지아예요', '첫 맘마를 기록해 주세요'],    fx: '',       mood: '반가워요' },
};
let petKey = '';

/* =========================================================
 *  지아 캘린더: 일정·기념일·권장 예방접종 + 알림
 * ========================================================= */
const EVK = { vaccine: { i: '💉', n: '예방접종', c: '#FF8FA3' }, hospital: { i: '🏥', n: '병원', c: '#7DBDEB' }, checkup: { i: '🩺', n: '건강검진', c: '#8CCB5E' },
  anniv: { i: '🎉', n: '기념일', c: '#F5C84C' }, family: { i: '👨‍👩‍👧', n: '가족', c: '#B58AEB' }, etc: { i: '📌', n: '기타', c: '#C9BBAA' }, todo: { i: '📋', n: '할 일', c: '#9AA7B0' } };
S.events = [];S.calSel = dkey(new Date());S.calYM = S.calSel.slice(0, 7);
const reloadEvents = debounce(loadEvents, 400);
// 질병관리청 2026 표준예방접종일정 + 국민건강보험공단 영유아 건강검진(8회)·구강검진(4회) 기준 — 참고용
// m/d = 권장 시작(개월/일), to/dto = 권장 기간 끝(개월/일), info = 이 시기 꼭 알아둘 것
const VAX = [
  { key: 'nbs', kw: ['대사'], d: 2, dto: 7, t: '선천성 대사이상 검사', kind: 'checkup', note: '생후 48시간~7일', info: '발뒤꿈치 채혈로 갑상선기능저하증 등 선천성 질환을 조기 발견해요. 보통 출생 병원에서 해요.' },
  { key: 'hearing', kw: ['청각'], d: 0, dto: 30, t: '신생아 청각선별검사', kind: 'checkup', note: '생후 1개월 이내', info: '재검이 나오면 생후 3개월 안에 확진검사를 받아야 해요.' },
  { key: 'hepb1', m: 0, dto: 7, t: 'B형간염 1차', note: '출생 직후', info: '엄마가 B형간염 보유자면 출생 12시간 안에 면역글로불린과 함께 맞아요.' },
  { key: 'bcg', kw: ['bcg', '결핵'], d: 21, dto: 28, t: '결핵(BCG)', note: '생후 4주 이내', info: '피내용 BCG는 무료예요. 접종 부위가 곪았다 아무는 건 정상 반응이에요.' },
  { key: 'chk1', d: 14, dto: 35, t: '영유아 건강검진 1차', kind: 'checkup', note: '생후 14~35일', info: '키·몸무게·머리둘레 측정과 수유·수면·안전사고 예방 상담을 해요. 기간이 짧아 놓치기 쉬워요.' },
  { key: 'hepb2', m: 1, to: 2, t: 'B형간염 2차', note: '생후 1개월' },
  { key: 'm2', m: 2, to: 3, t: 'DTaP·폴리오·Hib·폐렴구균·로타 1차', note: '생후 2개월', info: '6가 혼합백신(DTaP-IPV-Hib-HepB)을 쓰면 주사 횟수가 줄어요. 로타는 먹는 백신이에요.' },
  { key: 'm4', m: 4, to: 5, t: 'DTaP·폴리오·Hib·폐렴구균·로타 2차', note: '생후 4개월' },
  { key: 'chk2', m: 4, to: 6, t: '영유아 건강검진 2차', kind: 'checkup', note: '생후 4~6개월', info: '신체계측과 시각·청각 문진, 이유식 준비 상담을 해요.' },
  { key: 'm6', m: 6, to: 7, t: 'DTaP·Hib·폐렴구균·B형간염 3차', note: '생후 6개월', info: '5가 로타백신을 쓰는 경우 로타 3차도 이때 맞아요.' },
  { key: 'ipv3', m: 6, to: 18, t: '폴리오 3차', note: '생후 6~18개월' },
  { key: 'flu', m: 6, to: 12, t: '인플루엔자', note: '6개월부터 매년 가을', info: '처음 맞는 해에는 4주 간격으로 2회 맞아요. 만 14세까지 무료예요.' },
  { key: 'chk3', m: 9, to: 12, t: '영유아 건강검진 3차', kind: 'checkup', note: '생후 9~12개월', info: '이번부터 발달선별검사(K-DST)가 들어가요. 문진표를 미리 작성해 가세요.' },
  { key: 'm12', m: 12, to: 15, t: 'MMR·수두 1차, Hib·폐렴구균 4차', note: '생후 12~15개월' },
  { key: 'm12b', m: 12, to: 23, t: 'A형간염 1차·일본뇌염 1차', note: '생후 12~23개월', info: '일본뇌염 사백신은 1·2차를 7~30일 간격으로, 생백신은 1회 맞아요.' },
  { key: 'm15', m: 15, to: 18, t: 'DTaP 4차', note: '생후 15~18개월' },
  { key: 'chk4', m: 18, to: 24, t: '영유아 건강검진 4차', kind: 'checkup', note: '생후 18~24개월', info: '발달선별검사와 대소변 가리기·전자미디어 노출 상담을 해요.' },
  { key: 'oral1', m: 18, to: 29, t: '영유아 구강검진 1차', kind: 'checkup', note: '생후 18~29개월', info: '건강검진과 따로 받아요. 치과에서 받을 수 있어요.' },
  { key: 'hepa2', m: 18, to: 35, t: 'A형간염 2차', note: '1차 후 6~12개월' },
  { key: 'je2', m: 24, to: 35, t: '일본뇌염 추가접종', note: '이전 접종 12개월 후', info: '사백신은 3차, 생백신은 2차예요.' },
  { key: 'chk5', m: 30, to: 36, t: '영유아 건강검진 5차', kind: 'checkup', note: '생후 30~36개월' },
  { key: 'oral2', m: 30, to: 41, t: '영유아 구강검진 2차', kind: 'checkup', note: '생후 30~41개월' },
  { key: 'chk6', m: 42, to: 48, t: '영유아 건강검진 6차', kind: 'checkup', note: '생후 42~48개월', info: '귓속말 청각검사와 시력검사가 추가돼요.' },
  { key: 'oral3', m: 42, to: 53, t: '영유아 구강검진 3차', kind: 'checkup', note: '생후 42~53개월' },
  { key: 'y4', m: 48, to: 72, t: 'DTaP 5차·폴리오 4차·MMR 2차', note: '만 4~6세', info: '초등학교 입학 전에 접종 기록을 확인해요.' },
  { key: 'chk7', m: 54, to: 60, t: '영유아 건강검진 7차', kind: 'checkup', note: '생후 54~60개월' },
  { key: 'oral4', m: 54, to: 65, t: '영유아 구강검진 4차', kind: 'checkup', note: '생후 54~65개월' },
  { key: 'chk8', m: 66, to: 71, t: '영유아 건강검진 8차', kind: 'checkup', note: '생후 66~71개월', info: '마지막 검진이에요. 예방접종 기록도 함께 확인해요.' },
  { key: 'je6', m: 72, to: 83, t: '일본뇌염 사백신 4차', note: '만 6세' },
  { key: 'y11', m: 132, to: 155, t: 'Tdap 6차', note: '만 11~12세' },
  { key: 'y12', m: 144, to: 155, t: 'HPV·일본뇌염 사백신 5차', note: '만 12세' },
];
/* ===== 건강기록 ===== */
const HRK = { vaccine:{i:'💉',n:'예방접종'}, checkup:{i:'🩺',n:'영유아 검진'}, hospital:{i:'🏥',n:'병원 진료'}, test:{i:'🧪',n:'검사 결과'}, etc:{i:'📄',n:'기타'} };
/* ===== React 캘린더 탭 (web-react/src/Calendar.jsx) ===== */
let CAL_HL = null, _calRev = 0;
// 서류 묶음: 주소 받기 / 누르면 크게 보기(사진) 또는 열기(PDF)
const HD_ACT = {
  sign: p => signPhoto(p),
  openDoc: async (files, i, urls) => { const f = files[i]; if (!f) return; if (f.type === 'pdf') return openHealthFiles([f]);
    const list = []; for (let j = 0; j < files.length; j++) { const x = files[j]; if (x.type === 'pdf') continue; const u = (urls && urls[x.path]) || (await signPhoto(x.path)); if (u) list.push({ src: u, name: x.name || 'gia', video: false, _i: j }); }
    if (!list.length) return toast('서류를 불러오지 못했어요');
    openViewer(list, { idx: Math.max(0, list.findIndex(x => x._i === i)) }); } };
const CAL_ACT = {
  setView: (v, top) => { S.calView = v; renderCalTab(); updateAddBtn(); if (top) mainTop(); },
  month: d => { S.calYM = addMonths(S.calYM + '-01', d).slice(0, 7); renderCalTab(); },
  today: () => { S.calSel = dkey(new Date()); S.calYM = S.calSel.slice(0, 7); renderCalTab(); },
  select: k => { S.calSel = k; renderCalTab(); },
  addEvent: k => openEventForm({ date: k }), addTodo: () => openTodoForm(), addVx: key => openEventForm({ vx: VAX.find(v => v.key === key) }),
  detail: id => { const ev = evById(id); if (ev) openEventDetail(ev); },
  todoDone: async (id, v) => { const { error } = await DB.babyEvents.updateById(
    v ? { done: true, done_at: new Date().toISOString() } : { done: false, done_at: null },
    id
  );
    if (error) { toast('처리 실패: ' + error.message); return false; } toast(v ? '할 일 완료! 👏' : '다시 할 일로 옮겼어요'); await loadEvents(); return true; },
  todoDel: async id => { if (!confirm('이 완료 항목을 삭제할까요?')) return; await DB.babyEvents.deleteById(id); await loadEvents(); },
  healthAdd: () => openHealthAdd(),
  healthOpen: (t, id) => { const recs = S.health || [];
    if (t === 'ev') { const ev = evById(id); if (!ev) return; const docs = recs.filter(r => r.event_id === ev.id), d = docs.find(x => (x.files || []).length) || docs[0], k = EVK[ev.kind] || EVK.etc;
      return openHealthDetail({ icon: k.i, title: ev.title, sub: `${k.n} · ${fmtDate(evDay(ev))}`, memo: docs.map(x => x.memo).filter(Boolean).join('\n'), files: docs.flatMap(x => Array.isArray(x.files) ? x.files : []),
        canEdit: isParent() || isGod() || (S.me && (S.me.chon ?? 99) <= 2), onAdd: () => d ? openHealthAdd({ rec: d }) : openHealthAdd({ event: ev }) }); }
    const rr = recs.find(x => x.id === id); if (!rr) return; const k = HRK[rr.kind] || HRK.etc, canAdd = isParent() || isGod() || (S.me && (S.me.chon ?? 99) <= 2);
    openHealthDetail({ icon: k.i, title: rr.title, sub: `${k.n}${rr.record_date ? ' · ' + fmtDate(rr.record_date) : ''}`, memo: rr.memo, files: Array.isArray(rr.files) ? rr.files : [],
      canEdit: canAdd && (isMyUid(rr.created_by) || isParent() || isGod()), onAdd: () => openHealthAdd({ rec: rr }) }); },
  healthEdit: (t, id) => { const recs = S.health || [];
    if (t === 'ev') { const ev = evById(id); const d = recs.find(r => r.event_id === id); return d ? openHealthAdd({ rec: d }) : openHealthAdd({ event: ev }); }
    const rr = recs.find(x => x.id === id); if (rr && (isMyUid(rr.created_by) || isParent() || isGod())) openHealthAdd({ rec: rr }); },
};
const REMINDS = [[null, '알림 없음'], [0, '일정 시각'], [30, '30분 전'], [60, '1시간 전'], [120, '2시간 전'], [1440, '하루 전'], [2880, '이틀 전'], [10080, '일주일 전']];

/* =========================================================
 *  가족 대화방 + 접속자
 * ========================================================= */
/* =========================================================
 *  대화: 가족 단톡 + 1:1 DM + 단체방 (인스타 DM 구조)
 * ========================================================= */
S.room = 'family';S.chatView = 'inbox';S.allMsgs = [];S.msgs = [];S.reads = {};S.readsReady = false;S.rx = {};S.rooms = {};S.cleared = {};S.typing = {};
/* ----- 메시지 로컬 저장소(IndexedDB): 카톡처럼 폰에 쌓아두고, 켜면 바로 보여준 뒤 서버에선 '바뀐 것만' 받음 ----- */
const MSG_KEEP = 6000;
let _msgDb = null;
const msgStoreSave = debounce(msgStorePut, 900);
/* 채팅 받기 (대규모 기준: 커서 동기화 + 방별 페이지)
   - 처음: 방마다 최근 MSG_PAGE개만 (msgs_bootstrap)
   - 다시 열 때: 마지막 동기화 이후 바뀐 것·지워진 id만 (msgs_sync) → 몇 개 안 되는 작은 응답
   - 방에서 위로 올리면: 그 방의 더 오래된 메시지를 MSG_PAGE개씩 (id 기준 키셋) */
const MSG_PAGE = GiaReact.chatData.PAGE;   // 실제 값은 web-react/src/data/chatSync.js
S.msgCursor = null;S.roomMore = {};
const RX = ['❤️', '😂', '😮', '🥹', '😢', '👍'];
const WEB_ORIGIN = 'https://jia-family-album-me6i.netlify.app';   // 공개 링크용 실제 도메인 (네이티브 location.origin=localhost 대비)
const NEWMSG_SVG = '<svg class="i" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/></svg>';
const INFO_SVG = '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5v.01"/></svg>';

/* ----- 말풍선 ----- */
// http(s):// 주소 + www. 주소 + 흔한 도메인(.com/.kr 등)도 링크로
const URL_RE = /(https?:\/\/[^\s<]+|www\.[^\s<]+|[a-z0-9][-a-z0-9]*(?:\.[a-z0-9][-a-z0-9]*)*\.(?:com|net|org|io|kr|me|app|dev|tv|xyz|shop|info|link|blog|site|biz|gg|news|co)(?:\/[^\s<]*)?)/gi;
const S_ogCache = {};
if (GiaReact.setLinkFetcher) GiaReact.setLinkFetcher(u => getLinkPreview(u));   // React 링크 카드가 쓰는 불러오기 (캐시 공유)
// 이 방에 서버 쪽 이전 메시지가 있는지 모를 때(옛 버전 저장분·새로 생긴 방): id 하나만 한 번 물어봄
const chatActions = { loadOlder: () => loadOlderChat(), jumpLoad: id => jumpLoadMsg(id),
  // 대화방 안 손동작 (React Chat.jsx → 기존 동작 함수)
  msgMenu: (mid, sec) => openMsgSheet(mid, sec),
  msgReact: (mid, emoji) => react(mid, emoji),
  reply: id => startReply(id),
  openPost: pid => goToPost(pid),
  openGroup: (grp, idx) => { const items = S.msgs.filter(x => x.grp === grp); openViewer(items.map(it => ({ src: urlOf(it.media_path), name: 'gia' })), { idx: idx || 0 }); },
  openVideo: url => openViewer(url, { video: true, name: 'gia_video' }),
  openImage: (mid, src) => { const m = S.msgs.find(x => x.id === mid) || S.allMsgs.find(x => x.id === mid); openViewer(m && m.media_path ? urlOf(m.media_path) : src, { name: 'gia' }); },   // 확대는 원본 고화질
  vote: (mid, opt) => toggleChatVote(mid, opt),
  voters: mid => openChatPollVoters(mid),
  toast: t => toast(t),   // 답장 원본으로 이동·반짝은 Chat.jsx가
  // 대화방 목록
  openRoom: room => openRoom(room),
  openXRoom: (fam, room, space) => openXRoom(fam, room, space),
  roomInfo: room => openRoomInfo(room),
  famRejoin: async () => { if (!confirm('가족 대화방에 다시 참여할까요?')) return; const { error } = await DB.rpc.familyRoomRejoin(); if (error) return toast(error.message); await loadMessages(); toast('가족 대화방에 다시 참여했어요'); } };
let _chatSig = null, _chatRev = 0, _chatForce = 0, _chatKeep = 0, _chatKeepDone = 0;
const SEC_TABS = ['today', 'cal', 'album', 'feed'];
const markRead = debounce(async () => {
  if (!S.me || !S.msgs.length || !chatVisible()) return;
  const room = S.room, maxId = S.msgs[S.msgs.length - 1].id;
  if (myLastRead(room) >= maxId) return;
  (S.reads[room] ||= {})[S.me.user_id] = maxId; renderBadge();
  await DB.chatReads.upsert(
    { family_id: VFAM || ACTIVE_FAM || S.me.family_id, user_id: S.me.user_id, room, last_read_id: maxId, updated_at: new Date().toISOString() }
  );
}, 600);

/* ----- 답장 (인스타처럼 말풍선 옆으로 밀기) ----- */
let replyTo = null;
let pendImgs = [];
let pendStk = [];
(() => {
  const chat = $('#chat'); if (!chat || true) return;   // React 채팅은 Chat.jsx에서 밀어서 답장 처리
  let row = null, sx = 0, sy = 0, dx = 0, active = false;
  chat.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { row = null; return; }
    row = e.target.closest('.mrow[data-id]'); sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; active = false;
  }, { passive: true });
  chat.addEventListener('touchmove', e => {
    if (!row) return;
    dx = e.touches[0].clientX - sx; const dy = e.touches[0].clientY - sy;
    if (!active && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) active = true;
    if (active) { const d = Math.max(-72, Math.min(72, dx)); row.style.transition = 'none'; row.style.transform = `translateX(${d}px)`; }
  }, { passive: true });
  const end = () => {
    if (!row) return; const r = row, moved = active, fired = Math.abs(dx) >= 46; row = null; active = false;
    r.style.transition = 'transform .18s'; r.style.transform = '';
    if (moved && fired) startReply(+r.dataset.id);
  };
  chat.addEventListener('touchend', end, { passive: true });
  chat.addEventListener('touchcancel', end, { passive: true });
})();

const STK_N = 28;
// PC에서 파일 끌어다 놓기 (드래그앤드롭) — React는 Frame.jsx AppEnv가 처리
(() => {
  const zone = $('#aside'); if (!zone || true) return;
  const inRoom = () => S.me && S.chatView === 'room';
  ['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => { if (!inRoom() || !(e.dataTransfer && [...e.dataTransfer.types].includes('Files'))) return; e.preventDefault(); zone.classList.add('aside-drop'); }));
  ['dragleave', 'dragend'].forEach(ev => zone.addEventListener(ev, e => { if (e.target === zone) zone.classList.remove('aside-drop'); }));
  zone.addEventListener('drop', e => { zone.classList.remove('aside-drop'); if (!inRoom()) return;
    const fs = [...(e.dataTransfer?.files || [])]; if (!fs.length) return; e.preventDefault();
    fs.slice(0, 10).forEach(f => pendImgs.push(f)); renderPendBar(); focusChatIn(); });
})();

/* =========================================================
 *  푸시 알림 (앱이 꺼져 있어도)
 * ========================================================= */
const VAPID_PUBLIC = 'BDeGadkhm587baex4vs8JORBE9keKFiwt4w9mu5Ixx9dqLqO3T_4pFuf8SW_SOrxFjRWyX1S4Dk08Fhh5r8XF9c';
const PREF_UI = [
  ['feed', '🍼', '수유 시간 알림', () => `마지막 수유 후 ${hm(intervalMin())}이 지나면 알려드려요`],
  ['log', '📋', '오늘의 지아 알림', () => '수유·기저귀·메모 등 새 기록이 올라오면'],
  ['msg', '💬', '메시지 알림', () => '가족 대화방에 새 메시지가 오면'],
  ['cmt', '💭', '댓글 알림', () => '내 게시물이나 내가 댓글 단 게시물에 새 댓글이 달리면'],
  ['post', '📷', '새 게시물 알림', () => '가족이 사진·영상을 올리면'],
  ['story', '✨', '스토리 알림', () => '가족이 스토리를 올리거나 내 스토리에 댓글이 달리면'],
  ['cal', '📅', '캘린더 일정 알림', () => '예방접종·병원·가족 일정의 알림 시간에'],
  ['news', '📢', '소식·이벤트 알림', () => '공동구매·이벤트 등 Gia 소식을 받아요'],
];

/* ===== 네이티브(Capacitor) 전용: 푸시 · 연락처 =====
   웹 브라우저에서는 window.Capacitor 가 없으므로 전부 건너뜀 (웹 영향 0) */
const Cap = window.Capacitor;
let _nativePushInit = false, _pushRegistered = false, _clearAfterReg = false;

// ── 자작 OTA(라이브 업데이트, 네이티브 전용) ─────────────────────
// 웹 코드만 바꿔 Netlify의 version.json이 새 버전을 가리키면, 앱이 조용히 받아서
// 다음 실행 때 적용. 네이티브 플러그인 추가(재빌드) 없이 JS/UI 수정이 반영됨.
const APP_VERSION = 'gia-v357';   // 배포 때 sw.js VERSION이랑 같이 올림 (실행 중 번들의 버전 = 이 값)
const OTA_MANIFEST = 'https://jia-family-album-me6i.netlify.app/ota/version.json';
/* 읽은 화면의 알림은 알림 센터·앱 아이콘에서 지우기 */
const TAB_TAGS = { chat: t => S.chatView === 'room' && (S.room === 'family' ? t === 'chat' : t === S.room), album: t => t.startsWith('post-') || t.startsWith('cmt-'), feed: t => t === 'feed', today: t => t === 'feed' || t.startsWith('log-'), cal: t => t.startsWith('cal-') };
navigator.serviceWorker?.addEventListener('message', async e => {
  const d = e.data || {};
  if (d.type === 'ask-suppress') { const port = e.ports && e.ports[0]; if (port) port.postMessage({ suppress: suppressPush(d.push || {}) }); return; }
  if (d.push) { // 푸시 도착: 화면 이동 없이 조용히 새로고침 (실시간 누락 대비)
    if (VFAM) return;   // 다른 스페이스 방 보는 중엔 내 데이터로 덮어쓰지 않음
    await loadMessages(); renderBell(); return;
  }
  navTarget(d);   // 알림을 눌렀을 때 해당 화면으로 이동
});

if (window.visualViewport && false) {   // React는 Frame.jsx AppEnv가 처리
  const vv = window.visualViewport;
  // iOS/안드로이드 동일 처리: viewport가 resizes-content라 레이아웃은 자동으로 줄어듦.
  // 키보드가 열리고 닫힐 때(=resize) 채팅방이면 바닥으로 스크롤만.
  // 키보드가 실제로 떠 있을 때(입력창 포커스)만 바닥으로. iOS 주소창 show/hide로 인한 resize에는 반응하지 않아 첫 입장 튐 방지.
  vv.addEventListener('resize', () => {
    setAppH();   // 키보드 열림/닫힘에 맞춰 앱 높이를 실제 보이는 영역으로
    // 네이티브는 Capacitor 키보드 이벤트가 kb-open을 제어(아래) → 여기선 안 건드림(내림버튼으로 닫아도 포커스 유지되어 오탐되는 문제 방지)
    if (!IS_NATIVE) {
      const ae = document.activeElement, typing = !!(ae && ae.closest && ae.closest('.chat-f, .cmt-f'));
      document.body.classList.toggle('kb-open', typing);
      if (typing && S.tab === 'chat' && S.chatView === 'room') scrollChat();
    }
  });
}
// 키보드 감지(웹/PWA 전용): 입력창 포커스로 판단. 네이티브는 Capacitor 키보드 이벤트가 담당.
const IS_NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
let _typingAt = 0;
setInterval(() => { if (!document.hidden && S.chatView === 'room' && Object.keys(S.typing[S.room] || {}).length) renderTyping(); }, 1500);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.me && started && !VFAM) { loadMessages(); reloadPosts(); reloadLogs(); renderFeedStatus(); markRead(); clearSeenNotis(); touchSeen(); consumePendingNav(); renderBell(); refreshSections(); }
});
// 알림 복귀를 더 확실히: 포커스·bfcache 복원 때도 저장된 이동 목표 확인 (안드로이드 대비)
window.addEventListener('focus', () => { if (started && S.me) { consumePendingNav(); renderBell(); } });
window.addEventListener('pageshow', () => { if (started && S.me) consumePendingNav(); });

/* =========================================================
 *  PWA
 * ========================================================= */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; renderInstall(); });
window.addEventListener('appinstalled', () => { $('#install').classList.add('hidden'); toast('설치 완료! 홈 화면에서 열어주세요 🎉', 4000); });

/* 첫 화면 설치 안내 (아이폰·안드로이드 공통, 설치된 앱으로 열면 안 뜸) */
const UA = navigator.userAgent;
const ENV = {
  ios: /iphone|ipad|ipod/i.test(UA) || (/macintosh/i.test(UA) && navigator.maxTouchPoints > 1),
  android: /android/i.test(UA),
  kakao: /kakaotalk/i.test(UA),
  inapp: /kakaotalk|naver|instagram|fban|fbav|line\//i.test(UA),
  samsung: /samsungbrowser/i.test(UA),
  iosNotSafari: /crios|fxios|edgios|whale/i.test(UA),
  standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
};
$('#instSkip').onclick = () => { try { sessionStorage.setItem('jia_inst_skip', '1'); } catch {} $('#install').classList.add('hidden'); };
maybeShowInstall();
try { checkOTA(); } catch (e) {}   // 네이티브 앱: 백그라운드로 새 웹 번들 확인·다운로드
if ('serviceWorker' in navigator) {
  // 새 버전 배포 → 새 서비스워커가 제어권을 잡으면 한 번만 자동 새로고침해서 바로 반영
  let swReloading = false;
  const wasControlled = !!navigator.serviceWorker.controller; // 첫 방문(제어 전)엔 새로고침하지 않음
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!wasControlled || swReloading) return; swReloading = true;
    try { toast('새 버전으로 업데이트 중…'); } catch (_) {}
    setTimeout(() => location.reload(), 200);
  });
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.update().catch(() => {});
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);       // 켜둔 채로도 30분마다 새 버전 확인
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(console.warn);
}

/* 앱 시작이 15초 넘게 끝나지 않으면(서버가 응답 없이 멈춤) "다시 시도" 화면을 보여주고, 그 뒤에라도 시작이 끝나면 자동으로 걷어냄 */
const BOOT_TIMER = setTimeout(() => bootFail(new Error('앱 시작 15초 초과 (멈춘 단계: ' + BOOT_STEP + ', ' + (navigator.onLine === false ? '오프라인' : '온라인') + ')'), true), 15000);
boot().then(bootDone, err => { bootDone(); throw err; }).catch(err => { console.error(err); if (isNetErr(err)) return bootFail(err); try { window.giaLogError && window.giaLogError('boot', err && err.message, err && err.stack, 'boot'); } catch (_) {} toast('연결에 실패했어요: ' + err.message, 5000); show('gate'); });
if (GiaReact.setProfileOpener) GiaReact.setProfileOpener(u => openProfile(u));   // React 화면의 사람 사진·이름 누르기
try { renderScreens(); renderTodayR(); renderFeedR(); renderTabsR(); renderAlbumBar(); renderFab($('#fab')?.classList.contains('hidden')); renderChatInput(); renderChatBars(); renderAppEnv(); } catch (e) { console.warn('shell', e); }
