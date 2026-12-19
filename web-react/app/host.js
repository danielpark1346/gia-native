/* Gia 앱 본체(화면 밖 로직: 데이터·서버·상태). 화면은 react/gia-react.js. index.html에서 불러옴 — ?v= 는 index.html·sw.js와 같아야 함 */
// React 탭 화면 틀 (web-react/src/Shell.jsx Panes): 다른 코드가 화면 안 요소를 찾기 전에 먼저 그림.
// 안쪽 내용은 처음 HTML 그대로 한 번만 넣고, 보이기·숨기기와 앨범 좌우 밀기만 React가 맡음.
const PANE_HTML = ['album', 'today', 'cal', 'feed'].map(id => ({ id, html: { __html: id === 'album' ? document.getElementById('p-' + id).innerHTML : `<span id="${id}Slot" style="display:contents"></span>` } }));   // 캘린더·오늘·수유 탭 안쪽은 React(Calendar.jsx, Today.jsx, FeedTab.jsx)
let PANE_SCROLL = null;   // React 화면 스크롤 명령 { n, top | sel, block }
function renderPanes() {
  let tab = 'album'; try { tab = S.tab || 'album'; } catch (_) {}
  GiaReact.openSheet(document.getElementById('main'), 'panes', { key: 'pn', tab, panes: PANE_HTML, scroll: PANE_SCROLL },
    { swipe: v => { if (S.albumView !== v) { S.albumView = v; LS.set('jia_albumview', v); renderAlbum(); reloadPosts(); mainTop(); } } });
}
renderPanes();
// 화면 스크롤: React는 Shell.jsx Panes가, 기존은 직접
function mainScroll(o) {
  PANE_SCROLL = { ...o, n: (PANE_SCROLL ? PANE_SCROLL.n : 0) + 1 };renderPanes();
}
const mainTop = () => mainScroll({ top: true });
// 게시물 카드로 이동 + 테두리 강조(hl ms). React는 Feed.jsx가
let FEED_FOCUS = null;
function focusCard(pid, block, hl) {
  FEED_FOCUS = { pid, block, hl, n: (FEED_FOCUS ? FEED_FOCUS.n : 0) + 1 };renderAlbum();return;
}
// 화면 위에 뜨는 층 (main.jsx Layers): 개발자 바 · 진행 바 · 스토리 · 댓글 시트 · 편집기
const LY = { dev: null, prog: null, sv: [], cmt: [], ped: [] };let _lyN = 0;
function renderLayers() { GiaReact.openSheet(document.getElementById('layerSlot'), 'layers', { key: 'ly', dev: LY.dev, prog: LY.prog && { ...LY.prog }, sv: LY.sv.slice(), cmt: LY.cmt.slice(), ped: LY.ped.slice() }, {}); }
// React 앱 틀 상태 (web-react/src/Frame.jsx): 바텀시트 틀, 사진 뷰어 틀, 채팅 아래 줄들, 토스트
const RF = { body: {}, modal: { open: false, tall: false }, viewer: { open: false }, viewerAct: {}, toasts: [], tid: 0, stkOpen: false, stkReady: false, typing: [] };
function renderModalFrame() { GiaReact.openSheet(document.getElementById('modalSlot'), 'modalFrame', { key: 'mf', ...RF.modal }, { backdrop: () => closeModal() }); }
function renderViewerFrame() { GiaReact.openSheet(document.getElementById('viewerSlot'), 'viewerFrame', { key: 'vf', ...RF.viewer }, RF.viewerAct); }
function renderToasts() { GiaReact.openSheet(document.getElementById('toastSlot'), 'toasts', { key: 'ts', list: RF.toasts.slice() }, {}); }
renderModalFrame();renderViewerFrame();
/* @capgo OTA 롤백 방지: 실행 '즉시'(10초 타임아웃 전) 준비됨 신호. 다른 로직·네트워크보다 최우선. */
try { var _C0 = window.Capacitor; if (_C0 && _C0.isNativePlatform && _C0.isNativePlatform()) { var _CU0 = (_C0.Plugins && _C0.Plugins.CapacitorUpdater) || window.CapacitorUpdater; if (_CU0 && _CU0.notifyAppReady) _CU0.notifyAppReady(); } } catch (e) {}   // React 화면 파일이 있을 때만 '정상' → 없으면 이전 OTA로 자동 복귀
/* =========================================================
 *  ★ 설정 ★  anon(public) key 만 넣으세요. service_role 키 절대 금지!
 * ========================================================= */
const SUPABASE_URL = 'https://nisdhfbrswznycpozprl.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_fLUUHW-IhtYqf3c7ZK-5Sg_9JaIXi7q';

/* ---------- 유틸 ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const WD = '일월화수목금토';
// 모든 날짜·시간은 한국시간(KST, +09:00) 기준으로 고정 — 기기 시간대와 무관하게 동일하게 표시
const KSTMS = 9 * 3600e3;
const _k = t => new Date(new Date(t).getTime() + KSTMS); // KST로 shift해 getUTC*로 읽음
const dkey = t => { const d = _k(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`; };
const parseKey = k => new Date(k + 'T00:00:00+09:00'); // 그 날 KST 자정의 시각
const addDays = (k, n) => { const d = new Date(k + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`; };
const fmtDate = k => { const d = new Date(k + 'T00:00:00Z'); return `${d.getUTCMonth()+1}월 ${d.getUTCDate()}일 (${WD[d.getUTCDay()]})`; };
const fmtTime = t => { const d = _k(t); let h = d.getUTCHours(); const ap = h < 12 ? '오전' : '오후'; h = h % 12 || 12; return `${ap} ${h}:${pad(d.getUTCMinutes())}`; };
const clock = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s/3600), m = Math.floor(s%3600/60), x = s%60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${pad(m)}:${pad(x)}`; };
// 채팅 묶음 끝 시간: 1시간 안이면 '방금/N분 전', 그 뒤엔 시계(오후 2:30) — 인스타 스타일
const msgTimeLbl = t => { const mn = (Date.now() - new Date(t)) / 6e4; return mn < 1 ? '방금' : mn < 60 ? `${Math.floor(mn)}분 전` : fmtTime(t); };
const hm = min => { min = Math.max(0, Math.round(min)); const h = Math.floor(min/60), m = min%60; return h ? (m ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`; };
const ago = t => { const m = (Date.now() - new Date(t)) / 60000; return m < 1 ? '방금' : hm(m) + ' 전'; };
const toLocalInput = t => { const d = _k(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const fromLocalInput = v => new Date((String(v).length <= 16 ? v + ':00' : v) + '+09:00'); // datetime-local(사용자가 KST로 입력) → 시각
const digits = s => String(s || '').replace(/\D/g, '');
const fmtPhone = p => { p = digits(p); return p.length === 11 ? `${p.slice(0,3)}-${p.slice(3,7)}-${p.slice(7)}` : p; };
const fmtPhoneLive = v => { const d = digits(v).slice(0, 11); if (d.length < 4) return d; if (d.length < 8) return d.slice(0,3) + '-' + d.slice(3); return d.slice(0,3) + '-' + d.slice(3,7) + '-' + d.slice(7); };
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
             set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
function toast(msg, ms = 2400) {
  { const id = ++RF.tid; RF.toasts.push({ id, msg: String(msg) }); renderToasts(); setTimeout(() => { RF.toasts = RF.toasts.filter(t => t.id !== id); renderToasts(); }, ms); return; }
}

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
const visShort = c => c === 0 ? '엄마·아빠만' : CHON[c] ? CHON[c].n : '모두';
const CHON_ASSIGN = CHON_KEYS;
const chonOpts = sel => CHON_ASSIGN.map(c => `<option value="${c}" ${c === sel ? 'selected' : ''}>${CHON[c].n}</option>`).join('');
// ===== 아빠쪽(P)/엄마쪽(M)/양쪽(B) =====
const SIDE = { P: '아빠쪽', M: '엄마쪽', B: '양쪽(아빠·엄마쪽)' };
const sideShort = s => s === 'P' ? '아빠쪽' : s === 'M' ? '엄마쪽' : '양쪽';
// 공개 범위 = 촌수 범위 × 아빠쪽/엄마쪽 (두 개의 선택)
const VIS_RANGE = [
  { v: '0', t: '🔒 엄마·아빠만' },
  { v: '1', t: '👨‍👩‍👧 가족까지' },
  { v: '2', t: '👪 친척까지' },
  { v: '99', t: '🌏 친구까지 (모두 공개)' },
];
const VIS_SIDE = [['', '👪 양쪽 (아빠·엄마쪽)'], ['P', '👨 아빠쪽만'], ['M', '👩 엄마쪽만']];
const VIS_ENV = { range: VIS_RANGE, side: VIS_SIDE };   // React VisPicker용
const visRangeOpts = sel => VIS_RANGE.map(o => `<option value="${o.v}" ${o.v === String(sel) ? 'selected' : ''}>${o.t}</option>`).join('');
const visSideOpts = sel => VIS_SIDE
  .map(([v, t]) => `<option value="${v}" ${v === (sel || '') ? 'selected' : ''}>${t}</option>`).join('');
const inviteSideOpts = sel => [['P', '👨 아빠쪽'], ['M', '👩 엄마쪽']]
  .map(([v, t]) => `<option value="${v}" ${v === (sel === 'M' ? 'M' : 'P') ? 'selected' : ''}>${t}</option>`).join('');
// 두 선택 묶음 HTML. opt.people=true면 '특정 사람만' 옵션 추가, opt.peopleSel=true면 그걸 기본 선택
function visPicker(id, max_chon, vis_side, opt = {}) {
  const people = !!opt.peopleSel;
  const isSelf = opt.self && max_chon === -1;
  const range = people ? '' : isSelf ? '-1' : String(max_chon ?? 99);
  const selfOpt = opt.self ? `<option value="-1" ${isSelf ? 'selected' : ''}>🔐 나만 보기 (비공개)</option>` : '';
  const peopleOpt = opt.people ? `<option value="people" ${people ? 'selected' : ''}>✅ 특정 사람만 선택</option>` : '';
  const hideSide = people || isSelf || range === '0';
  return `<div class="vispick"><select id="${id}Vis">${selfOpt}${visRangeOpts(range)}${peopleOpt}</select>` +
    `<select id="${id}Side" ${hideSide ? 'style="display:none"' : ''}>${visSideOpts(vis_side)}</select></div>`;
}
// 두 선택 읽기 → {people} 또는 {max_chon, vis_side}
function readVis(id) {
  const r = $(`#${id}Vis`).value;
  if (r === 'people') return { people: true };
  if (r === '-1') return { max_chon: -1, vis_side: null };
  if (r === '0') return { max_chon: 0, vis_side: null };
  return { max_chon: +r, vis_side: ($(`#${id}Side`)?.value) || null };
}
// 짧은 표시 라벨
const visLabel = (max_chon, vis_side) => {
  const base = visShort(max_chon);
  return vis_side === 'P' ? (max_chon >= 99 ? '아빠쪽만' : `아빠쪽 ${base}`) : vis_side === 'M' ? (max_chon >= 99 ? '엄마쪽만' : `엄마쪽 ${base}`) : base;
};
// 공개범위 배지: 단계(가족/친척/친구)를 쪽 색으로 — 아빠쪽 파랑, 엄마쪽 핑크, 양쪽 흰색
const vbClass = s => s === 'P' ? 'vb-dad' : s === 'M' ? 'vb-mom' : 'vb-all';
const visBadge = (max_chon, vis_side) => max_chon === -1
  ? `<span class="vbadge vb-all">🔐 나만</span>`
  : `<span class="vbadge ${vbClass(vis_side)}">🔒 ${visShort(max_chon)}</span>`;
function whoCanSee(maxChon, visSide) {
  const byPhone = {};
  Object.values(S.members).forEach(m => {
    const ok = m.role === 'parent' || (m.chon <= maxChon && (!visSide || m.side === 'B' || m.side === visSide));
    if (ok) byPhone[m.phone] = m.nickname || '새 가족';
  });
  return Object.values(byPhone);
}
const DIAPER = { pee:'소변', poo:'대변', both:'소변+대변' };

/* ---------- 상태 ---------- */
let sb, channel, deferredInstall = null;
const S = { me:null, members:{}, babies:[], babyId:null, fam:{ baby_name:'박지아', baby_first:'지아', baby_surname:'박', baby_gender:null, emoji_set:{}, baby_birth:null, feed_interval_min:180 },
  posts:[], urls:{}, stories:[], storySeen:new Set(), storyLikes:new Set(), storyLikeCnt:{}, storyCmtCnt:{}, logDate: dkey(new Date()), logs:[], feeds:[], msgs:[], online:new Set(),
  tab:'album', unread:0, calMonth:null, extra:0, unseen:{}, notis:[], godView:null, health:null, bottle:{ kind:'formula', ml:60, mode:'timer', start:null } };
/* ----- 로컬 데이터 캐시: 앱 열면 마지막 데이터를 즉시 보여주고 백그라운드로 갱신 (인스타식) ----- */
const CKEY = 'gia_cache_v2';   // v2: 가족ID(famId) 포함 + god/크로스테넌트 잔상 방지 (기존 v1 캐시는 자동 폐기)
// 캐시용 메시지: 최근 n개 + (그보다 오래된) 각 방의 마지막 메시지 → 첫 화면 대화방 목록이 빠짐없이 바로 뜸
function msgsForCache(n) {
  const all = S.allMsgs || [], recent = all.slice(-n), have = new Set(recent.map(m => m.id)), lastBy = {};
  all.forEach(m => { lastBy[m.room || 'family'] = m; });
  const extra = Object.values(lastBy).filter(m => !have.has(m.id));
  return extra.length ? [...extra, ...recent].sort((a, b) => a.id - b.id) : recent;
}
function saveCache() {
  if (S.godView || VFAM) return;   // 👑 다른 가족/스페이스 보기 중엔 캐시에 저장하지 않음(복귀 후 잔상 방지)
  const uid = S.me?.user_id || '';
  const put = (nP, nM, withUrls) => {
    const snap = { ts: Date.now(), uid, famId: (ACTIVE_FAM || ''), fam: S.fam, members: S.members,
      posts: (S.posts || []).slice(-nP), allMsgs: msgsForCache(nM),
      feeds: (S.feeds || []).slice(-60), urls: withUrls ? S.urls : {},
      reads: S.readsReady ? S.reads : null, cleared: S.cleared || {},
      rooms: S.rooms || {}, overview: S.overview || [], famOut: S.famOut ? [...S.famOut] : null, famLeftSelf: !!S.famLeftSelf };
    localStorage.setItem(CKEY, JSON.stringify(snap));
  };
  try { put(200, 300, true); }
  catch { try { localStorage.removeItem(CKEY); put(80, 120, true); }
    catch { try { put(60, 100, false); } catch (e) { /* 포기 */ } } }
}
function hydrateCache() {
  try {
    const snap = JSON.parse(localStorage.getItem(CKEY) || 'null');
    if (!snap || !snap.ts || Date.now() - snap.ts > 7 * 864e5) return false;
    if (snap.uid && S.me?.user_id && snap.uid !== S.me.user_id) return false;   // 계정 바뀌면 캐시 무시
    if (S.godView) return false;   // 👑 god 보기 중엔 캐시 사용 안 함
    if (snap.famId && ACTIVE_FAM && snap.famId !== ACTIVE_FAM) return false;   // 다른 가족의 캐시면 무시(크로스 테넌트 잔상 방지)
    if (snap.fam) S.fam = { ...S.fam, ...snap.fam };
    if (snap.members && Object.keys(snap.members).length) S.members = snap.members;
    if (Array.isArray(snap.posts)) S.posts = snap.posts;
    if (Array.isArray(snap.allMsgs)) S.allMsgs = snap.allMsgs;
    if (snap.reads && typeof snap.reads === 'object') { S.reads = snap.reads; S.readsReady = true; }   // 읽음 상태도 같이 복원 → 첫 화면부터 정확한 안읽음 수
    if (snap.cleared && typeof snap.cleared === 'object') S.cleared = snap.cleared;
    if (snap.rooms && typeof snap.rooms === 'object') S.rooms = snap.rooms;   // 단체방 목록도 바로
    if (Array.isArray(snap.overview)) S.overview = snap.overview;             // 다른 가족 스페이스 대화방
    if (Array.isArray(snap.famOut)) { S.famOut = new Set(snap.famOut); S.famLeftSelf = !!snap.famLeftSelf; }
    if (Array.isArray(snap.feeds)) S.feeds = snap.feeds;
    if (snap.urls) S.urls = { ...snap.urls, ...S.urls };
    return true;
  } catch { return false; }
}
const cacheSave = debounce(saveCache, 1500);
const realParent = () => S.me?.role === 'parent';
const isGod = () => S.dev?.chon === 'god';
// 👑 개발자 모드 = 읽기 전용: 어떤 쓰기도 막음(실수 전송 방지). 서버 정책도 타 가족 쓰기를 차단함.
function roGuard() { if (isGod()) { try { toast('👑 보기 전용 모드예요 · 개발자 모드에선 작성·수정·삭제가 불가해요'); } catch (_) {} return true; } return false; }
const canFeed = () => isParent() || isGod() || ((S.dev && S.dev.chon !== 'god' ? S.dev.chon : (S.me?.chon ?? 99)) <= 2);
const isParent = () => realParent() && !(S.dev && S.dev.chon !== 0 && !isGod());
/* ----- 개발자 모드 (아빠 전용): 다른 촌수로 보기 ----- */
const DEV_PHONE = '01030130317';
const devSideOK = (vs) => !S.dev || S.dev.chon === 0 || !vs || (S.dev.side || 'B') === 'B' || S.dev.side === vs;
const devVis = (mc, vs) => !S.dev || isGod() || ((mc ?? 99) >= S.dev.chon && devSideOK(vs));
const devFilter = (rows) => S.dev ? (rows || []).filter(r => devVis(r.max_chon, r.vis_side)) : (rows || []);
const devCommentVis = c => !isBlockedUid(c.created_by) && (!S.dev || isGod() || devVis(c.max_chon, c.vis_side));
const nameOf = uid => { const ph = S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]); return (S.members[uid] || (ph && S.memByPhone && S.memByPhone[ph]))?.nickname || '가족'; };
const shortName = () => (S.fam.baby_first || (S.fam.baby_name || '아기').replace(/^박/, '')) ;
function applyBabyTheme() { setBoy(S.fam.baby_gender === 'M'); }
function setBoy(on) {
  RF.body.boy = !!on;renderAppEnv();
}   // 남자아기 파란 테마 (React는 AppEnv)
// 태어난 날 = 생후 0일
const ageDays = k => S.fam.baby_birth ? Math.round((Date.parse(String(k).slice(0,10)+'T00:00:00Z') - Date.parse(String(S.fam.baby_birth).slice(0,10)+'T00:00:00Z')) / 864e5) : null;
const ageLabel = n => n === 0 ? '태어난 날 🎉' : `생후 ${n}일`;

function show(id) {
  SCR.cur = id;renderScreens();return;
}
// React 로그인·가입·첫 설정 화면: 지금 화면 · 초대받은 사람 닉네임 기본값 · 새 가족 처음부터(reset) · 초대 명단 비우기(inviteN)
const SCR = { cur: null, nick: null, reset: 0, inviteN: 0 };
function renderScreens() { GiaReact.openSheet(document.getElementById('screensSlot'), 'screens', { key: 'scr', ...SCR }, SCREEN_ACT); }
const SCREEN_ACT = {
  show: id => show(id),
  otpSend: async phone => { try { await otpSend(phone); return {}; } catch (e) { return { error: String(e.message || e) }; } },
  otpVerify: async (phone, code, kind) => {
    try { const r = await otpVerify(phone, code); if (!r.verified) throw new Error('wrong_code');
      let note = null;
      if (kind === 'create') { try { const { data: reg } = await sb.rpc('phone_registered', { p_phone: phone }); note = reg && reg.has_space ? 'space' : reg && reg.registered ? 'reg' : null; } catch (_) {} }
      return { note };
    } catch (err) { return { error: String(err.message || err) }; } },
  join: async ({ phone, code }) => {
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return { noSession: true, error: '' };   // verifyOtp로 폰 고정 세션이 생겼어야 함
      let joined = false;
      if (code) { const { error: ce } = await sb.rpc('join_by_code', { p_phone: phone, p_code: code }); if (!ce) joined = true; else if (!String(ce.message || ce).includes('bad_code')) throw ce; }
      if (!joined && !code) { try { const { data: sp } = await sb.rpc('my_spaces'); if (Array.isArray(sp) && sp.length) { await afterAuth(); return null; } } catch (_) {} }
      if (!joined) { const { error } = await sb.rpc('join_family', { p_phone: phone, p_code: code }); if (error) throw error; }
      await afterAuth(); return null;
    } catch (err) { return { error: String(err.message || err) }; } },
  legal: w => openLegal(w),
  addBaby: cb => openOnbBabyModal(cb),
  createFamily: async f => { try { await createFamilyFlow(f); SCR.inviteN++; show('invite'); return null; } catch (err) { return { error: String(err.message || err) }; } },
  addInvite: async v => { const { error } = await sb.from('invites').upsert({ phone: v.phone, label: v.label, chon: v.chon, side: v.side, role: v.chon === 0 ? 'parent' : 'family' }); return error ? error.message : null; },
  rmInvite: async phone => { try { await sb.from('invites').delete().eq('phone', phone).eq('family_id', S.me.family_id); } catch (e) {} },
  pickContact: () => pickContactData(),
  fmtPhone: p => fmtPhone(p), chonName: c => CHON[c] ? CHON[c].n : '친척',
  finish: () => { S.tab = 'album'; startApp(); setTab('album'); },
  saveNick: async ({ nick, real, av }, uploading) => {
    const { error } = await sb.rpc('set_nickname', { p_nickname: nick, p_real_name: real }); if (error) return error.message;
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
function setActiveFam(fid) { ACTIVE_FAM = fid || ''; if (fid) { localStorage.setItem('jia_familyId', fid); if (MY_UID) localStorage.setItem('jia_fam_uid', MY_UID); } }
function clearActiveFam() { ACTIVE_FAM = ''; ['jia_familyId', 'jia_fam_uid', 'jia_babyId'].forEach(k => localStorage.removeItem(k)); }
/* 앱 시작 실패 화면: 라이브러리를 못 불러왔거나 서버에 연결이 안 될 때 로그인 화면 대신 "다시 시도"를 보여줌 */
let BOOT_HARD_FAIL = false, BOOT_STEP = '시작';
function bootFail(why, soft) {
  if (!soft) BOOT_HARD_FAIL = true;
  try { window.giaLogError && window.giaLogError('boot', why && (why.message || why), why && why.stack, 'boot'); } catch (_) {}
  if (document.getElementById('bootFail')) return;
  const d = document.createElement('div'); d.id = 'bootFail';
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#000;color:#fff;font:15px/1.6 -apple-system,system-ui,sans-serif;text-align:center;padding:24px';
  const t = document.createElement('div'); t.textContent = '서버에 연결하지 못했어요.'; const t2 = document.createElement('div'); t2.style.cssText = 'color:#aaa;font-size:13px'; t2.textContent = '인터넷 연결을 확인하고 다시 시도해주세요.';
  const b = document.createElement('button'); b.type = 'button'; b.textContent = '다시 시도'; b.style.cssText = 'margin-top:6px;padding:10px 22px;border-radius:999px;border:1px solid #444;background:transparent;color:#fff;font-size:15px';
  b.onclick = () => location.reload(); d.append(t, t2, b); document.body.appendChild(d);
}
const isNetErr = e => !!e && (e.name === 'AbortError' || e.name === 'TimeoutError' || /fetch|network|load failed|timed? ?out|offline|abort/i.test(String(e.message || e)));
/* 서버 요청 20초 제한 (데이터·로그인 요청만. 사진·영상 업로드와 엣지함수는 제외) — 네트워크가 멈춰도 앱이 무한정 기다리지 않게 */
function withTimeout(url, opts) {
  const u = typeof url === 'string' ? url : (url && url.url) || '';
  if (opts.signal || !(u.includes('/rest/v1') || u.includes('/auth/v1'))) return opts;
  try { if (AbortSignal.timeout) return { ...opts, signal: AbortSignal.timeout(20000) }; } catch (_) {}
  try { const c = new AbortController(); setTimeout(() => c.abort(), 20000); return { ...opts, signal: c.signal }; } catch (_) { return opts; }
}
async function boot() {
  if (!SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.includes('여기에')) return show('setup');
  if (!window.supabase || !supabase.createClient) return bootFail(new Error('supabase 라이브러리 없음'));
  sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true },
    global: { fetch: (url, opts = {}) => { const fid = VFAM || ACTIVE_FAM; if (fid) { const u = typeof url === 'string' ? url : (url && url.url) || ''; if (u.includes('/rest/v1') || u.includes('/storage/v1')) { const h = new Headers(opts.headers || {}); h.set('x-family-id', fid); opts = { ...opts, headers: h }; } } return fetch(url, withTimeout(url, opts)); } } });
  BOOT_STEP = '로그인 정보 확인';
  const { data: { session } } = await sb.auth.getSession();
  if (localStorage.getItem('jia_relog')) { localStorage.removeItem('jia_relog'); return show('gate'); }  // 로그아웃 후엔 세션 유지하되 번호 재인증 유도
  if (!session) return show('gate');
  await afterAuth();
}

async function afterAuth() {
  const { data: { session } } = await sb.auth.getSession();
  const uid = session?.user?.id;
  if (!uid) return show('gate');
  MY_UID = uid;
  // 계정이 바뀌었으면(다른 user_id) 저장된 활성가족·아기 선택 초기화 → 꼬임 방지
  const uidChanged = localStorage.getItem('jia_fam_uid') !== uid;
  if (uidChanged) { localStorage.removeItem('jia_familyId'); localStorage.removeItem('jia_babyId'); }
  BOOT_STEP = '가족 연결 확인';
  try { await sb.rpc('claim_my_memberships'); } catch (_) {}   // 옛 세션에 묶인 내 가족들을 현재 계정으로 이관(스트랜드 방지)
  // 옛 uid로 쓴 글·댓글·좋아요·통계를 현재 계정으로 흡수(로그인/탈퇴 반복 유실 방지) — 화면 시작을 기다리게 하지 않고 뒤에서
  Promise.resolve(sb.rpc('reclaim_identity')).catch(() => {});
  // B-lite: 계정(uid)이 바뀐 로그인이면 폰번호 기준으로 24개 테이블 전부 현재 계정에 통합(churn 완전 치유)
  if (uidChanged) { try { const { data: ph } = await sb.rpc('my_phone'); if (ph) await sb.rpc('reclaim_phone', { p_phone: ph }); } catch (_) {} }
  // 내가 속한 모든 가족(스페이스) 조회 → 활성 가족 결정
  BOOT_STEP = '내 가족 목록';
  const { data: spaces, error: spErr } = await sb.rpc('my_spaces');
  if (spErr && isNetErr(spErr)) return bootFail(spErr);   // 연결 문제면 로그인 화면이 아니라 "다시 시도"
  S.spaces = Array.isArray(spaces) ? spaces : [];
  if (!S.spaces.length) return show('gate');
  let fid = localStorage.getItem('jia_familyId');
  if (!fid || !S.spaces.find(s => s.family_id === fid)) fid = (S.spaces.find(s => s.is_parent) || S.spaces[0]).family_id;
  localStorage.setItem('jia_fam_uid', uid);
  setActiveFam(fid);
  BOOT_STEP = '내 정보';
  const { data: me, error: meErr } = await sb.from('members').select('*').eq('user_id', uid).eq('family_id', fid).maybeSingle();
  if (meErr && isNetErr(meErr)) return bootFail(meErr);
  if (!me) return show('gate');
  BOOT_STEP = '화면 준비';
  S.me = me;
  // 👑 개발자 god 뷰: 내가 멤버가 아닌 가족을 읽기 전용으로 둘러보기 (S.me는 홈 정체성 유지, 활성가족만 전환)
  try {
    const godFam = localStorage.getItem('jia_godfam');
    if (godFam && me.phone === DEV_PHONE && !S.spaces.find(s => s.family_id === godFam)) {
      S.godView = godFam;
      S.dev = { chon: 'god' }; LS.set('jia_dev', S.dev);
      try { await sb.rpc('set_god', { p_on: true }); } catch (_) {}
      setActiveFam(godFam);
      S.me = { ...me, family_id: godFam };
    }
  } catch (_) {}
  if (!me.nickname) {
    let invLabel = '';
    try { const { data: inv } = await sb.from('invites').select('label').eq('phone', me.phone).eq('family_id', me.family_id).maybeSingle(); invLabel = (inv?.label || '').trim(); } catch (e) {}
    const chonText = `${CHON[me.chon ?? 99].n} (${CHON[me.chon ?? 99].who})로 초대되었어요`;
    SCR.nick = { label: invLabel, chonText, n: (SCR.nick ? SCR.nick.n : 0) + 1 };return show('nick');
  }
  startApp();
}

/* B-full: Supabase 폰 OTP (폰당 uid 고정) */
function toE164(phone) { let d = (phone || '').replace(/\D/g, ''); if (d.startsWith('82')) d = '0' + d.slice(2); if (d.startsWith('0')) d = d.slice(1); return '+82' + d; }
async function otpSend(phone) { const { error } = await sb.auth.signInWithOtp({ phone: toE164(phone) });
  try { sb.rpc('log_sms_send', { p_phone: phone, p_ok: !error }); } catch (_) {}   // 운영 대시보드 문자 비용 집계용
  if (error) throw error; return {}; }
async function otpVerify(phone, code) { const { data, error } = await sb.auth.verifyOtp({ phone: toE164(phone), token: (code || '').replace(/\D/g, ''), type: 'sms' }); if (error) throw error; try { await sb.rpc('mark_phone_verified'); } catch (_) {}  /* OTP 인증 번호를 서버 join 체크용으로 기록 */ return { verified: !!(data && data.session) }; }
/* 재전송 카운트다운 (연속발송 방지) */
const _resendT = {};

/* 초대 입장: 폰 인증 */
const GV = { verified: false };

/* ----- 약관 · 개인정보처리방침 ----- */
const LEGAL_DATE = '2026년 12월 15일';
function openLegal(which) {
  return openReactSheet('legal', { key: 'lg' + which, which, date: LEGAL_DATE }, {});
}
const CF = { gender: null, role: null, verified: false, babies: [] };
function cUpdateBtn() {
  $('#cGo').disabled = !(CF.role && CF.verified && (CF.babies && CF.babies.length));
}
// 가족 만들기 (서버): 첫 아기로 가족 생성 → 닉네임·실명 → 본인 프로필 사진 → 아기 사진 → 추가 아기들. 실패하면 throw
async function createFamilyFlow({ phone, role, real, nick, av, babies: list }) {
  const uploadBabyPhoto = async (file, apply) => { try {
    const blob = await cropSquare(file, 400);
    const path = `${(await sb.auth.getSession()).data.session.user.id}/baby/${crypto.randomUUID()}.jpg`;
    const { error: ue } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (!ue) await apply(path);
  } catch (_) {} };
  {
    const first = list[0];
    const { data: cf, error } = await sb.rpc('create_family', {
      p_baby_surname: first.sur, p_baby_first: first.first,
      p_gender: first.gender, p_birth: first.birth,
      p_role: role, p_phone: phone, p_real_name: real || null });
    if (error) throw error;
    const { data: { session } } = await sb.auth.getSession();
    if (cf && cf.family_id) setActiveFam(cf.family_id);
    const { data: me } = await sb.from('members').select('*').eq('user_id', session.user.id).eq('family_id', cf && cf.family_id).maybeSingle();
    S.me = me; await loadFamily(); await loadBabies();
    // 2단계에서 정한 닉네임·실명 저장
    try { const nk = nick || (first.first + ' ' + (role === 'dad' ? '아빠' : '엄마'));
      await sb.rpc('set_nickname', { p_nickname: nk, p_real_name: real || null }); if (S.me) S.me.nickname = nk; } catch (_) {}
    // 2단계에서 고른 본인 프로필 사진
    if (av) { try { await uploadOnbAvatar(av); } catch (_) {} }
    // 첫 아기 사진
    if (first.photo) { await uploadBabyPhoto(first.photo, async path => {
      await sb.rpc('update_family', { p_baby_name: S.fam.baby_name, p_baby_birth: S.fam.baby_birth || null, p_feed_interval_min: intervalMin(), p_baby_gender: S.fam.baby_gender, p_baby_photo: path });
      if (S.babies[0]) await sb.rpc('update_baby', { p_id: S.babies[0].id, p_photo: path }); await loadFamily(); await loadBabies(); }); }
    // 추가 아기들
    for (const ex of list.slice(1)) { try {
      const { data: nid } = await sb.rpc('add_baby', { p_first: ex.first, p_surname: ex.sur || null, p_gender: ex.gender, p_birth: ex.birth, p_feed_interval_min: ex.feed || 180 });
      if (ex.photo && nid) await uploadBabyPhoto(ex.photo, path => sb.rpc('update_baby', { p_id: nid, p_photo: path }));
    } catch (_) {} }
    if (list.length > 1) await loadBabies();
    try { loadAllBabies(); } catch (_) {}
  }
}

/* 새 가족 3단계: 가족 초대 (비밀번호 + 명단) */
let _obInv = [];
// 연락처에서 한 명 고르기 → { phone, name } (없으면 null)
async function pickContactData() {
  if (isNative()) { const r = await nativePickContact(); if (!r) return null; let dn = r.phone; if (dn.startsWith('82')) dn = '0' + dn.slice(2); return { phone: dn, name: r.name || '' }; }
  if (navigator.contacts && navigator.contacts.select) {
    try { const sel = await navigator.contacts.select(['name', 'tel'], { multiple: false });
      const c = (sel && sel[0]) || {}; const tels = [].concat(c.tel || []); const nm = [].concat(c.name || []);
      let dn = digits(tels.find(t => digits(t).length >= 9) || tels[0] || ''); if (dn.startsWith('82')) dn = '0' + dn.slice(2);
      const cn = nm.find(x => x && String(x).trim()); return { phone: dn, name: cn ? String(cn).trim() : '' };
    } catch (e) { return null; }
  }
  toast('연락처 불러오기는 앱에서만 돼요'); return null;
}
function obRenderList() {
  const sideL = s => s === 'P' ? '아빠쪽' : s === 'M' ? '엄마쪽' : '양쪽';
  $('#obList').innerHTML = _obInv.map((v, i) => `<div class="ob-row"><b>${esc(v.label || fmtPhone(v.phone))}</b><small>${esc(fmtPhone(v.phone))} · ${CHON[v.chon] ? CHON[v.chon].n : '친척'}${v.chon === 0 ? '' : ' · ' + sideL(v.side)}</small><button type="button" data-rm="${i}">✕</button></div>`).join('');
  $$('#obList [data-rm]').forEach(b => b.onclick = async () => { const v = _obInv[+b.dataset.rm]; try { await sb.from('invites').delete().eq('phone', v.phone).eq('family_id', S.me.family_id); } catch (e) {} _obInv.splice(+b.dataset.rm, 1); obRenderList(); });
}

/* 온보딩(닉네임 단계) 프로필 사진 피커 */
const OBAV = { wc: null, nick: null };
async function uploadOnbAvatar(f) {
  try {
    const blob = await cropSquare(f, 400);
    const path = `${S.me.user_id}/avatar/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
    await sb.rpc('set_profile', { p_avatar_path: path, p_bio: null });
  } catch (err) { console.warn('onb avatar', err); }
}

/* =========================================================
 *  메인
 * ========================================================= */
function applyRoleUI() {
  RF.body.parent = isParent();RF.body.god = isGod();renderAppEnv();renderTodayR();renderFeedR();return;
}
function renderDevBar() {
  // 개발자 바는 main.jsx Layers, 화면 표시(dev-on)는 Frame.jsx AppEnv
  RF.body.dev = !!S.dev;
  LY.dev = S.dev ? { kind: 'devBar', m: { key: 'd', god: isGod(), label: `${CHON[S.dev.chon]?.n || '가족'}${S.dev.chon !== 0 && S.dev.side && S.dev.side !== 'B' ? ' · ' + (S.dev.side === 'P' ? '아빠쪽' : '엄마쪽') : ''}` }, act: { pick: () => openDevPicker() } } : null;
  renderLayers();renderAppEnv();return;
}
async function setDev(patch) {
  const wasGod = isGod();
  if (patch == null) S.dev = null;
  else if (patch === 'god') S.dev = { chon: 'god' };
  else { const base = (S.dev && S.dev.chon !== 'god') ? S.dev : { chon: 99, side: 'B' };
    S.dev = { chon: base.chon ?? 99, side: base.side || 'B', ...patch }; }
  LS.set('jia_dev', S.dev);
  if (wasGod !== isGod()) { const { error } = await sb.rpc('set_god', { p_on: isGod() }); if (error) toast('모든 권한 전환 실패: ' + error.message); }
  applyRoleUI(); renderDevBar(); renderHeader?.();
  await Promise.all([loadPosts(), loadDay(), loadFeeds(), loadEvents(), loadGrowth()]);
  setTab(S.tab);
}
function devPickerBody() {
  const opts = [0, 1, 2, 99];
  const sideRow = (S.dev && !isGod() && S.dev.chon !== 0) ? `
    <p class="muted" style="margin:14px 0 6px">어느 쪽 가족으로 볼까요?</p>
    <div class="devgrid" style="grid-template-columns:repeat(3,1fr)">${[['B', '👪', '양쪽'], ['P', '👨', '아빠쪽'], ['M', '👩', '엄마쪽']].map(([v, i, t]) => `<button class="ghost ${(S.dev.side || 'B') === v ? 'on' : ''}" data-ds="${v}"><b>${i}</b><small>${t}</small></button>`).join('')}</div>` : '';
  return `<button class="ghost ${isGod() ? 'on' : ''}" data-dc="god" style="width:100%;margin-bottom:10px;padding:12px"><b>👑 모든 권한</b><small style="display:block;color:var(--sub);font-size:12px;margin-top:2px">나만 보기 기록까지 모두 보기 · 모든 게시물·댓글·기록 수정/삭제</small></button>
    <div class="devgrid" style="grid-template-columns:repeat(4,1fr)">${opts.map(c => `<button class="ghost ${S.dev?.chon === c ? 'on' : ''}" data-dc="${c}"><b>${CHON[c].n}</b><small>${esc(CHON[c].who)}</small></button>`).join('')}</div>
    ${sideRow}
    ${S.dev ? '<button class="primary" id="devOff" style="margin-top:12px">원래대로 (개발자 모드 끄기)</button>' : ''}`;
}
function bindDevPicker() {
  $$('#sheet [data-dc]').forEach(b => b.onclick = async () => { await setDev(b.dataset.dc === 'god' ? 'god' : { chon: +b.dataset.dc }); refreshDevPicker(); });
  $$('#sheet [data-ds]').forEach(b => b.onclick = async () => { await setDev({ side: b.dataset.ds }); refreshDevPicker(); });
  $('#devOff') && ($('#devOff').onclick = async () => { await setDev(null); closeModal(); });
}
function refreshDevPicker() { const el = $('#devBody'); if (el) { el.innerHTML = devPickerBody(); bindDevPicker(); } }
const devModel = () => ({ key: 'dev', god: isGod(), chon: S.dev?.chon, side: S.dev?.side || 'B', sideRow: !!(S.dev && !isGod() && S.dev.chon !== 0), dev: !!S.dev,
  opts: [0, 1, 2, 99].map(c => ({ c, n: CHON[c].n, who: CHON[c].who })) });
function openDevPicker() {
  return openReactSheet('devPicker', devModel(), {
    pick: async dc => { await setDev(dc === 'god' ? 'god' : { chon: +dc }); return devModel(); },
    side: async v => { await setDev({ side: v }); return devModel(); },
    off: async () => { await setDev(null); closeModal(); } });
}
let started = false;
async function startApp() {
  show('app');
  applyRoleUI();
  // 캐시된 마지막 데이터를 즉시 표시(네트워크 기다리지 않음) → 아래 로드들이 끝나면 조용히 갱신
  if (hydrateCache()) { try { applyBabyTheme(); renderHeader(); renderAlbum(); } catch (e) { console.warn('cache render', e); }
    try { pickRoomMsgs(); renderChatAll(); } catch (e) { console.warn('cache chat render', e); } }   // 대화방 목록도 캐시로 즉시
  await Promise.all([loadFamily(), loadMembers(), loadBlocks()]);
  await loadBabies();
  loadAllBabies();
  if (S.me.phone === DEV_PHONE) { const d = LS.get('jia_dev', null); if (d && d.chon != null) { S.dev = d; applyRoleUI(); renderDevBar(); if (isGod()) sb.rpc('set_god', { p_on: true }); } }
  renderHeader();
  setTab(S.tab);
  if (started) return; started = true;
  renderChatAll();
  loadPosts(); loadMessages().then(() => {   // 핵심(앨범·채팅) 먼저 로드
    const pr = localStorage.getItem('jia_openRoom');   // 다른 스페이스 전환 직후 그 방 자동 열기
    if (pr) { localStorage.removeItem('jia_openRoom'); setTab('chat'); setTimeout(() => openRoom(pr), 200); }
  });
  loadStories().then(renderStories);
  loadGonggu();
  setTimeout(() => { loadDay(); loadFeeds(); loadEvents(); loadGrowth(); }, 500);   // 보조 탭 데이터는 잠시 뒤 → 핵심 로딩 대역폭 확보
  subscribe(); routeHash(); consumePendingNav();
  touchSeen(); setInterval(() => { if (!document.hidden) touchSeen(); }, 120000);   // 마지막 접속 시간 갱신 (2분마다, 화면 볼 때만)
  sb.rpc('bump_visit').then(() => { const m = S.members[S.me.user_id]; if (m) m.visit_count = (m.visit_count || 0) + 1; }).catch(() => {});   // 방문 횟수 +1
  _activeStart = Date.now(); setInterval(() => { if (document.visibilityState === 'visible') flushActive(); }, 60000);   // 체류 시간 집계
  setTimeout(maybeAskPush, 1200); renderBell(); clearSeenNotis(); refreshSections();   // 앱 실행 시 섹션 미확인/뱃지 갱신(리셋은 탭 방문/알림함 확인 때만)
  setTimeout(checkPendingInvites, 1500);   // 내 번호로 와있는 가족 초대(수락/거절)
  renderBottleUI(); renderTimers();
  setInterval(() => { if (!document.hidden) renderTimers(); }, 1000);   // 백그라운드에선 멈춤(배터리) — 수유 시간은 시작 시각 기준이라 돌아오면 바로 맞게 표시
  setInterval(() => { if (!document.hidden) renderFeedStatus(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { try { renderTimers(); } catch (_) {} } });
}

async function checkPendingInvites() {   // 내 번호로 온, 아직 수락 안 한 가족 초대 → 수락/거절 카드
  try {
    const { data } = await sb.rpc('my_pending_invites');
    const list = Array.isArray(data) ? data : [];
    if (!list.length) return;
    const inv = list[0];
    const fname = String(inv.baby_name || '가족').replace(/^박/, '');
    const roleTxt = (inv.label || '').trim() || (inv.role === 'parent' ? '부모' : ((CHON[inv.chon ?? 99] && CHON[inv.chon ?? 99].n) || '가족'));
    return openReactSheet('pendingInvite', { key: inv.family_id, fname, role: roleTxt, count: list.length }, {
      accept: async () => { const { error } = await sb.rpc('accept_invite', { p_family_id: inv.family_id });
        if (error) return toast(error.message.includes('not_invited') ? '초대가 만료됐어요' : error.message);
        closeModal(); setActiveFam(inv.family_id); LS.set('jia_familyId', inv.family_id); toast(`${fname}네 가족에 들어왔어요 ✨`); setTimeout(() => location.reload(), 600); },
      decline: async () => { if (!confirm(`${fname}네 가족 초대를 거절할까요?`)) return;
        await sb.rpc('decline_invite', { p_family_id: inv.family_id }); closeModal(); toast('초대를 거절했어요'); setTimeout(checkPendingInvites, 500); } });
  } catch (_) {}
}
async function loadFamily() {
  const { data } = await sb.rpc('get_family');
  if (data) S.fam = data;
  try { if (S.fam.baby_photo) await signUrls([S.fam.baby_photo]); } catch (_) {}
}
// 아기 기본 프로필 아바타 (남/여) — 사진 없을 때 그럴싸한 아기 얼굴 SVG
function babyAvatarURI(gender) {
  const boy = gender === 'M';
  const bg = boy ? '#BFDBFF' : '#FFC9DD', bg2 = boy ? '#9AC4FF' : '#FFB0CC';
  const skin = '#FADCC4', hair = boy ? '#6B4A34' : '#7A5240', cheek = '#FF9FBC';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>`
    + `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${bg}'/><stop offset='1' stop-color='${bg2}'/></linearGradient></defs>`
    + `<rect width='100' height='100' rx='50' fill='url(#g)'/>`
    + `<ellipse cx='50' cy='58' rx='27' ry='26' fill='${skin}'/>`
    + `<path d='M27 52 Q30 26 50 25 Q70 26 73 52 Q73 36 50 35 Q27 36 27 52Z' fill='${hair}'/>`
    + `<path d='M46 27 q4 -7 9 -2' stroke='${hair}' stroke-width='4' stroke-linecap='round' fill='none'/>`
    + `<circle cx='40' cy='57' r='3' fill='#4A3728'/><circle cx='60' cy='57' r='3' fill='#4A3728'/>`
    + `<circle cx='39.2' cy='56' r='.9' fill='#fff'/><circle cx='59.2' cy='56' r='.9' fill='#fff'/>`
    + `<circle cx='36' cy='65' r='4.2' fill='${cheek}' opacity='.55'/><circle cx='64' cy='65' r='4.2' fill='${cheek}' opacity='.55'/>`
    + `<path d='M44 66 q6 5 12 0' stroke='#D98466' stroke-width='2.4' stroke-linecap='round' fill='none'/>`
    + `</svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
// ===== 멀티 아기 =====
async function loadBabies() {
  const { data } = await sb.rpc('get_babies');
  S.babies = Array.isArray(data) ? data : [];
  try { const ps = S.babies.map(b => b.baby_photo).filter(Boolean); if (ps.length) await signUrls(ps); } catch (_) {}
  const saved = LS.get('jia_babyId', null);
  S.babyId = (S.babies.find(b => b.id === saved) ? saved : (S.babies[0] && S.babies[0].id)) || null;
  mirrorBaby();
}
async function loadAllBabies() {   // 내가 속한 모든 가족의 아기 (전환 메뉴용)
  try { const { data } = await sb.rpc('my_babies'); S.allBabies = Array.isArray(data) ? data : [];
    const ps = S.allBabies.map(b => b.baby_photo).filter(Boolean); if (ps.length) await signUrls(ps);
  } catch (_) { S.allBabies = []; }
}
function currentBaby() { return S.babies.find(b => b.id === S.babyId) || S.babies[0] || null; }
const byBaby = q => S.babyId ? q.eq('baby_id', S.babyId) : q;   // 쿼리에 현재 아기 필터
function mirrorBaby() {   // 선택 아기를 S.fam에 반영 → 기존 코드(shortName/theme/guide/태그/수유간격)가 그대로 따라감
  const b = currentBaby(); if (!b) return;
  S.fam.baby_name = b.baby_name; S.fam.baby_first = b.baby_first; S.fam.baby_surname = b.baby_surname;
  S.fam.baby_gender = b.baby_gender; S.fam.baby_birth = b.baby_birth; S.fam.baby_photo = b.baby_photo;
  S.fam.feed_interval_min = b.feed_interval_min || S.fam.feed_interval_min;
}
const babyAvatarFor = b => (b && b.baby_photo && urlOf(b.baby_photo)) || babyAvatarURI(b && b.baby_gender);
// 온보딩 전용: 아기 입력 모달(메모리에만 저장 → 가족 생성 시 일괄 반영)
function openOnbBabyModal(onAdd) {
  openReactSheet('onbBaby', { key: 'obb' + Date.now(), isNew: true, baby: {}, defaultAvatar: { M: babyAvatarURI('M'), F: babyAvatarURI('F'), none: babyAvatarURI(null) },
    intervals: [120, 150, 180, 210, 240, 270, 300].map(v => ({ v: String(v), t: hm(v) })) }, {
    previewTheme: g => setBoy(g === 'M'),
    save: v => { if (!v.first) return toast('아기 이름을 입력해주세요');
      const b = { first: v.first, sur: v.surname, gender: v.gender, birth: v.birth, photo: v.newFile, feed: v.interval || 180, img: v.newFile ? URL.createObjectURL(v.newFile) : babyAvatarURI(v.gender) };
      closeModal(); if (onAdd) onAdd(b); else { CF.babies.push(b); renderObBabyList(); cUpdateBtn(); } } });
  _modalThemeRestore = () => setBoy(false);   // 닫으면 테마 원복
  return;
}
function renderObBabyList() {
  const box = $('#obBabyList'); if (!box) return;
  if (!(CF.babies || []).length) { box.innerHTML = '<p class="muted" style="text-align:center;padding:16px 0;font-size:13px">아직 등록된 아기가 없어요.<br>아래 ＋ 아기 추가를 눌러주세요.</p>'; return; }
  box.innerHTML = '<div class="smlist">' + CF.babies.map((b, i) => `<div class="smrow" style="cursor:default">
    <img src="${b.photo ? URL.createObjectURL(b.photo) : babyAvatarURI(b.gender)}" style="width:34px;height:34px;border-radius:50%;object-fit:cover;flex:none">
    <span class="smtx"><b>${esc((b.sur || '') + b.first)}</b><small>${b.gender === 'M' ? '남아' : b.gender === 'F' ? '여아' : '성별 미설정'}${b.birth ? ' · ' + b.birth : ''}</small></span>
    <button type="button" class="ghost cbDel" data-i="${i}" style="flex:none;padding:7px 11px">✕</button></div>`).join('') + '</div>';
  box.querySelectorAll('.cbDel').forEach(btn => btn.onclick = () => { CF.babies.splice(+btn.dataset.i, 1); renderObBabyList(); cUpdateBtn(); });
}
function selectBaby(id) {
  if (!id || id === S.babyId) return;
  const ab = (S.allBabies || []).find(x => x.id === id);
  if (ab && ab.family_id && ab.family_id !== ACTIVE_FAM) {   // 다른 가족의 아기 → 공간 전환(안전하게 리로드)
    LS.set('jia_babyId', id); setActiveFam(ab.family_id); location.reload(); return;
  }
  S.babyId = id; LS.set('jia_babyId', id); mirrorBaby();
  applyBabyTheme(); renderHeader();
  try { renderAlbum(); loadDay(); loadFeeds(); loadGrowth(); } catch (_) {}   // 선택 아기의 수유·하루·성장 리로드
  toast(`${shortName()} 보는 중`, 1400);
}
function startNewSpace() {
  SCR.reset++;return show('create');
}
// React 아기 칩·전환 메뉴 (web-react/src/Album.jsx BabyNav) — renderBabyNav·buildBabyMenu와 같은 계산
function babyNavModel() {
  const n = ageDays(dkey(new Date())), age = n != null && n >= 0 ? ageLabel(n) : '';
  const b = currentBaby();
  if (!b || !S.babies.length) return { key: 'bn', hiddenChip: true, age, groups: [] };
  const hasOwn = (S.spaces || []).some(s => s.is_parent);
  const hasMenu = (S.allBabies && S.allBabies.length > 1) || S.babies.length > 1 || (S.spaces && S.spaces.length > 1) || isParent() || !hasOwn;
  const all = (S.allBabies && S.allBabies.length) ? S.allBabies : (S.babies || []).map(x => ({ ...x, family_id: ACTIVE_FAM, space_name: S.fam.baby_name, my_role: S.me.role }));
  const groups = []; const byFam = {};
  all.forEach(x => { if (!byFam[x.family_id]) { byFam[x.family_id] = { fid: x.family_id, name: x.space_name || '가족', mine: x.my_role === 'parent', babies: [] }; groups.push(byFam[x.family_id]); }
    byFam[x.family_id].babies.push({ id: x.id, img: babyAvatarFor(x), first: x.baby_first, on: x.id === S.babyId }); });
  return { key: 'bn', age, hasMenu, hasOwn, parent: isParent(), dev: !!(S.me && S.me.phone === DEV_PHONE), godView: !!S.godView, baby: { img: babyAvatarFor(b), first: b.baby_first }, groups };
}
const babyNavActions = {
  noMenu: () => { if (isParent()) settingsNav('babies'); }, select: id => selectBaby(id), addBaby: () => settingsNav('babies'), joinCode: () => openJoinByCode(), newSpace: () => startNewSpace(),
  godFams: () => openGodFamilies(), godBack: () => { try { localStorage.removeItem('jia_godfam'); localStorage.removeItem(CKEY); } catch (_) {} location.reload(); } };
function renderBabyNav() {
  GiaReact.openSheet($('#babyNav'), 'babyNav', babyNavModel(), babyNavActions);return;
}
// 👑 모든 가족(테넌트) 목록에서 선택해 읽기 전용으로 진입
async function openGodFamilies() {
  if (!S.me || S.me.phone !== DEV_PHONE) return;
  // god 모드 켜기(서버 RLS 읽기 허용) — 아직 꺼져있으면
  if (!isGod()) { S.dev = { chon: 'god' }; LS.set('jia_dev', S.dev); try { await sb.rpc('set_god', { p_on: true }); } catch (_) {} applyRoleUI(); renderDevBar(); }
  return openReactSheet('godFamilies', { key: 'gf' }, {
    load: async () => { const { data } = await sb.rpc('all_spaces'); const fams = Array.isArray(data) ? data : [];
      return fams.map(f => ({ id: f.family_id, name: f.baby_name || '가족', sub: `멤버 ${f.member_cnt || 0}명 · ${f.family_id === (VFAM || ACTIVE_FAM) ? '보는 중' : '코드 ' + (f.invite_code || '')}` })); },
    pick: fid => { try { localStorage.setItem('jia_godfam', fid); localStorage.removeItem('jia_babyId'); localStorage.removeItem(CKEY); } catch (_) {}
      toast('가족으로 이동 중…', 1200); setTimeout(() => location.reload(), 500); } });
}
function openJoinByCode() {
  return openReactSheet('joinByCode', { key: 'jc' }, {
    join: async code => {
      try { const { data, error } = await sb.rpc('join_by_code', { p_phone: S.me.phone, p_code: code }); if (error) throw error;
        const fid = data && data.family_id; toast('가족에 참여했어요! 이동 중…', 1500);
        if (fid) { try { localStorage.removeItem('jia_babyId'); } catch (_) {} setActiveFam(fid); }
        setTimeout(() => location.reload(), 700); return null;
      } catch (err) { const m = String(err.message || err);
        return m.includes('bad_code') ? '초대코드가 맞지 않아요. 다시 확인해주세요.' : m.includes('phone_not_verified') ? '전화번호 인증이 필요해요.' : '참여 실패: ' + m; } } });
}
async function loadMembers() {
  const { data } = await sb.from('members').select('user_id,nickname,role,chon,side,phone,avatar_path,bio,last_seen,visit_count,active_sec');
  S.members = Object.fromEntries((data || []).map(m => [m.user_id, m]));
  const mine = S.members[S.me.user_id]; if (mine) S.me = { ...S.me, ...mine };
  // 전체 uid→폰 지도(과거/고아 uid 포함) + 폰→대표멤버 — 로그인/로그아웃으로 uid가 바뀌어도 폰 기준으로 일관되게 해석
  S.phoneOf = {}; S.memByPhone = {};
  (data || []).forEach(m => { if (m.phone) { S.phoneOf[m.user_id] = m.phone; const cur = S.memByPhone[m.phone]; if (!cur || (!cur.nickname && m.nickname)) S.memByPhone[m.phone] = m; } });
  try { const { data: map } = await sb.rpc('uid_phone_map'); (map || []).forEach(r => { if (r.phone) S.phoneOf[r.user_id] = r.phone; }); } catch (_) {}
  await signUrls((data || []).map(m => m.avatar_path).filter(Boolean));
}
// ===== 신고 · 차단 (UGC 안전장치) =====
async function loadBlocks() { try { const { data } = await sb.rpc('my_blocks'); S.blocked = new Set((data || []).map(x => typeof x === 'string' ? x : x.my_blocks || x)); } catch (_) { S.blocked = new Set(); } }
const isBlockedPhone = ph => !!(S.blocked && ph && S.blocked.has(ph));
const isBlockedUid = uid => { const m = S.members[uid]; return !!(m && isBlockedPhone(m.phone)); };
function reportUser(phone, nick) { reportContent('user', phone, phone, nick); }
function openUserActions(phone, nick) {
  if (!phone) return;
  return openReactSheet('userActions', { key: phone, blocked: isBlockedPhone(phone) }, { report: () => reportUser(phone, nick), block: () => toggleBlock(phone, nick) });
}
function reportContent(type, id, targetPhone, label) {
  return openReactSheet('report', { key: type + ':' + id, label }, {
    pick: async r => { try { await sb.rpc('report_content', { p_type: type, p_id: String(id), p_target_phone: targetPhone || null, p_reason: r, p_family_id: ACTIVE_FAM || null }); } catch (_) {}
      closeModal(); toast('신고가 접수됐어요. 24시간 내 검토할게요.', 3500); } });
}
async function toggleBlock(phone, nick) {
  if (!phone) return;
  const blocked = isBlockedPhone(phone);
  if (blocked) {
    if (!confirm(`${nick} 차단을 해제할까요?`)) return;
    try { await sb.rpc('unblock_user', { p_phone: phone }); } catch (e) { return toast('실패: ' + (e.message || e)); }
    S.blocked.delete(phone); toast('차단을 해제했어요');
  } else {
    if (!confirm(`${nick}님을 차단할까요?\n서로의 게시물·댓글·메시지가 보이지 않게 돼요.`)) return;
    try { await sb.rpc('block_user', { p_phone: phone }); } catch (e) { return toast('실패: ' + (e.message || e)); }
    (S.blocked ||= new Set()).add(phone); toast(`${nick}님을 차단했어요`);
  }
  closeModal();
  try { renderAlbum(); renderChatAll(); } catch (_) {}
}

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
function renderTabsR() {   // 탭 바 (Shell.jsx Tabs)
  try { void SEC_TABS; } catch (_) { return; }   // 스크립트가 아직 다 안 읽혔으면 다음 기회에
  GiaReact.openSheet($('#tabs'), 'tabs', { key: 'tb', badge: S.me ? totalUnread() : 0, tabs: SHELL_ICONS.tabs.map(x => ({ ...x,
    label: x.t === 'today' ? `${S.fam ? shortName() : '지아'}의 하루` : x.label, on: S.tab === x.t,
    dot: SEC_TABS.includes(x.t) ? ((S.unseen?.[x.t] || 0) > 0 && S.tab !== x.t) : null })) }, { go: t => setTab(t) });
}
function renderTopRight() {   // 상단 오른쪽 (Shell.jsx TopRight)
  if (!S.me) return; try { void ADD_ICONS; } catch (_) { return; }
  const a = addAction();
  GiaReact.openSheet($('#meBox'), 'topRight', { key: 'tr', icons: SHELL_ICONS.top, bellDot: !!S._bellDot,
    me: { url: avUrl(S.me.user_id) || '', initial: (S.me.nickname || '나').slice(0, 1), name: S.me.nickname },
    add: { hidden: !a, title: a ? a.title : '사진·영상 올리기', svg: ADD_ICONS[a ? a.icon : 'plus'] } },
    { settings: () => openSettings(), bell: () => openNotiInbox(), me: () => openProfile(S.me.user_id), run: () => { const x = addAction(); if (x) x.run(); } });
}
function renderAlbumBar() {   // 앨범 위쪽 줄 (Shell.jsx AlbumBar)
  GiaReact.openSheet($('#albumBar'), 'albumBar', { key: 'ab', view: S.albumView === 'grid' ? 'grid' : 'feed', icons: SHELL_ICONS.bar },
    { view: v => { S.albumView = v; LS.set('jia_albumview', v); renderAlbum(); reloadPosts(); mainTop(); }, cal: () => openAlbumCal() });
}
let _chatFocusN = 0;
function focusChatIn() {
  _chatFocusN++;renderChatInput();
}   // 채팅 입력칸에 커서 (React는 ChatInput이 스스로)
function renderChatInput() {   // 채팅 입력창 (Shell.jsx ChatInput)
  let pend = 0; try { pend = pendImgs.length + pendStk.length; } catch (_) { return; }
  GiaReact.openSheet($('#chatFormSlot'), 'chatInput', { key: 'ci', icons: SHELL_ICONS.chat, placeholder: S._chatPh || '메시지 입력', pend, focusN: _chatFocusN, desktop: () => matchMedia('(min-width:901px)').matches },
    { send: body => chatSend(body), files: e => addPendFiles(e), plus: () => openChatAttach(), stk: () => { renderStk(); stkSet('toggle'); },
      typing: () => sendTyping(), focused: () => { setTimeout(scrollChat, 100); setTimeout(scrollChat, 350); } });
}
// 채팅 아래 줄들 (Frame.jsx ChatBars): 입력 중 · 답장 · 보낼 사진 · 스티커 패널
function renderChatBars() {
  let pend = null; try { if (pendImgs.length || pendStk.length) pend = { key: 'pb', stk: [...pendStk], files: pendImgs.map(f => { const img = f.type.startsWith('image/'); return { img, name: f.name, url: img ? (f._u || (f._u = URL.createObjectURL(f))) : '' }; }) }; } catch (_) { return; }
  const reply = replyTo ? { name: nameOf(replyTo.reply_uid), text: replyTo.reply_text } : null;
  const typing = RF.typing.length ? { names: RF.typing } : null;
  GiaReact.openSheet($('#chatBarsSlot'), 'chatBars', { key: 'cb', typing, reply, pend, stk: { open: RF.stkOpen, ids: RF.stkReady ? Array.from({ length: STK_N }, (_, i) => String(i + 1).padStart(2, '0')) : null } }, {
    cancel: () => clearReply(),
    remove: i => { const f = pendImgs[i]; if (f && f._u) URL.revokeObjectURL(f._u); pendImgs.splice(i, 1); renderPendBar(); },
    edit: i => { const f = pendImgs[i]; if (!f || !f.type.startsWith('image/')) return; openPhotoEditor(f, blob => { const nf = editedFile(blob); if (f._u) URL.revokeObjectURL(f._u); pendImgs[i] = nf; renderPendBar(); }); },
    removeStk: i => { pendStk.splice(i, 1); renderPendBar(); },
    pick: id => { pendStk.push(id); stkSet(false); renderPendBar(); } });
}
function stkSet(v) {
  { const nv = v === 'toggle' ? !RF.stkOpen : !!v; if (nv === RF.stkOpen) return; RF.stkOpen = nv; try { renderChatBars(); } catch (_) {} return; }
}
const renderFab = hidden => GiaReact.openSheet($('#fabSlot'), 'fab', { key: 'f', hidden }, { run: () => openNewPost() });   // 떠 있는 ＋ (Shell.jsx Fab)
// 고정 틀의 글자 한 조각: React면 Text 부품으로, 아니면 textContent
function setText(el, text) {
  if (!el) return;GiaReact.openSheet(el, 'text', { key: 't', text: String(text ?? '') }, {});
}
function renderHeader() {
  applyRoleUI();
  const n = ageDays(dkey(new Date()));
  GiaReact.openSheet($('#babyWrap'), 'wordmark', { key: 'w', text: 'Gia', title: S.fam.baby_name, dev: S.me?.phone === DEV_PHONE },
    { devToggle: () => { if (S.dev) setDev(null); else openDevPicker(); } });
  applyBabyTheme();
  renderTopRight();renderTabsR();renderFeedR();
  document.title = 'Gia';
  renderBabyNav();
  renderPeople();
}

function setTab(t) {
  stkSet(false);   // 탭 이동 시 스티커 패널 닫기
  if (t === 'chat' && matchMedia('(min-width:901px)').matches) t = 'album';
  if (t !== 'feed' && typeof Lullaby !== 'undefined' && Lullaby.current) Lullaby.stop(false);   // 다른 탭 가면 자장가 끄기
  S.tab = t;
  renderTabsR();renderPanes();
  updateAddBtn();
  if (t === 'cal' && S.me) renderCalTab();
  if (t === 'today') renderTodayR();
  if (t === 'feed') renderFeedR();
  renderAppEnv();renderFab(true);
  if (t === 'chat') { renderChatAll(true); markRead?.(); }
  if (S.me) { clearSeenNotis(); const sec = sectionOfTab(t); if (sec) clearSection(sec); renderSectionDots(); }
  mainTop();
}
function openRename() {
  return openReactSheet('rename', { key: 'ren', nick: S.me.nickname }, {
    save: async v => { const { error } = await sb.rpc('set_nickname', { p_nickname: v }); if (error) return error.message;
      S.me.nickname = v; await loadMembers(); renderHeader(); renderAlbum(); renderChat(); renderDay();
      channel?.track({ nickname: v, at: Date.now() }); closeModal(); toast('이름을 바꿨어요'); return null; } });
}

/* =========================================================
 *  모달
 * ========================================================= */
let _modalThemeRestore = null;
function openModal(html, onMount) {
  _modalThemeRestore = null;   // 새 모달마다 테마 미리보기 복원 훅 초기화
  RF.modal = { open: true, tall: false };renderModalFrame();GiaReact.unmountSheet($('#sheet'));_strSheet = true;
  $('#sheet').innerHTML = html;
  $$('[data-close]', $('#sheet')).forEach(b => b.onclick = closeModal);
  onMount && onMount();
}
function closeModal() {
  if (_modalThemeRestore) { try { _modalThemeRestore(); } catch (_) {} _modalThemeRestore = null; }
  RF.modal = { open: false, tall: false };renderModalFrame();GiaReact.unmountSheet($('#sheet'));if (_strSheet) { _strSheet = false; $('#sheet').innerHTML = ''; }return;
}
let _strSheet = false;
// React 바텀시트 열기 (web-react/src/*.jsx). 닫기·바깥 누르기는 기존 모달과 동일
function openReactSheet(kind, model, actions, tall) {
  _modalThemeRestore = null;
  RF.modal = { open: true, tall: !!tall }; renderModalFrame();   // 키 큰 시트 표시는 ModalFrame이
  GiaReact.openSheet($('#sheet'), kind, model, { ...actions, close: closeModal });
}
const postGallery = p => [...p.post_photos].sort((a, b) => a.sort - b.sort).map((ph, i) => ({ src: urlOf(ph.path), video: isVid(ph), poster: ph.poster ? urlOf(ph.poster) : '', name: 'gia_' + (p.taken_on || ''), date: p.taken_on, post: p.id, pidx: i }));
function openViewer(src, opt = {}) {
  const items = Array.isArray(src) ? src : [{ src, video: opt.video || false, name: opt.name || 'gia', poster: opt.poster || '' }];
  S.viewed = { items, idx: Math.max(0, Math.min(items.length - 1, opt.idx || 0)) };
  // React 뷰어 (web-react/src/Viewer.jsx)
  RF.viewer = { open: true, v: { key: 'v' + Date.now(), idx: S.viewed.idx, items: items.map(it => ({ ...it, dateText: it.date ? fmtDate(it.date) : '' })) } };
  RF.viewerAct = { shown: i => { S.viewed.idx = i; prefetchViewed(); }, save: () => saveMedia(), share: () => shareMedia(), close: () => closeViewer() };
  renderViewerFrame();
  return;
}
// 뷰어(사진 상세보기) 전용 줌 — 앱 전체 줌은 막혀있어 커스텀 핀치/더블탭/팬 구현
const vz = { scale: 1, tx: 0, ty: 0 };
function renderViewer() {
  const { items, idx } = S.viewed, it = items[idx];
  vz.scale = 1; vz.tx = 0; vz.ty = 0;   // 사진 바뀔 때 줌 초기화
  $('#viewerBox').innerHTML = (it.video
    ? `<video src="${it.src}" ${it.poster ? `poster="${it.poster}"` : ''} controls autoplay playsinline></video>`
    : `<img src="${it.src}" alt="">`)
    + (it.date ? `<div class="viewer-date">${esc(fmtDate(it.date))}</div>` : '');
  const multi = items.length > 1;
  $('#viewerNav').innerHTML = multi
    ? `<button class="vnav prev" id="vPrev" ${idx === 0 ? 'disabled' : ''}>‹</button><button class="vnav next" id="vNext" ${idx === items.length - 1 ? 'disabled' : ''}>›</button><span class="vcount">${idx + 1} / ${items.length}</span>`
    : '';
  if (multi) { $('#vPrev').onclick = e => { e.stopPropagation(); viewerGo(-1); }; $('#vNext').onclick = e => { e.stopPropagation(); viewerGo(1); }; }
  prefetchViewed();
}
S.mediaCache = S.mediaCache || {};
async function prefetchViewed() {
  const it = S.viewed.items[S.viewed.idx]; if (!it || S.mediaCache[it.src] !== undefined) return;
  if (it.video) { S.mediaCache[it.src] = false; return; } // 영상은 링크 공유(대용량)
  S.mediaCache[it.src] = null; // 진행중 표시
  try {
    const blob = await (await fetch(it.src)).blob();
    const ext = it.video ? (/webm/.test(blob.type) ? 'webm' : /quicktime|mov/.test(blob.type) ? 'mov' : 'mp4') : (/png/.test(blob.type) ? 'png' : 'jpg');
    S.mediaCache[it.src] = new File([blob], `${(it.name || 'gia').replace(/[^\w.-]+/g, '_')}.${ext}`, { type: blob.type || (it.video ? 'video/mp4' : 'image/jpeg') });
  } catch (e) { S.mediaCache[it.src] = false; } // 실패(보통 CORS) → 링크 공유로
}
function viewerGo(d) { const v = S.viewed; const n = v.idx + d; if (n < 0 || n >= v.items.length) return; v.idx = n; renderViewer(); }
function closeViewer() {
  RF.viewer = { open: false };renderViewerFrame();S.mediaCache = {};
}
async function viewedFile() {
  const { src, video, name } = S.viewed.items[S.viewed.idx];
  if (S.mediaCache[src]) return S.mediaCache[src];
  const blob = await (await fetch(src)).blob();
  const ext = video ? (/webm/.test(blob.type) ? 'webm' : /quicktime|mov/.test(blob.type) ? 'mov' : 'mp4') : (/png/.test(blob.type) ? 'png' : 'jpg');
  return (S.mediaCache[src] = new File([blob], `${(name || 'gia').replace(/[^\w.-]+/g, '_')}.${ext}`, { type: blob.type || (video ? 'video/mp4' : 'image/jpeg') }));
}
function fileToB64(f) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); }); }
async function saveMedia() {
  const it = S.viewed.items[S.viewed.idx];
  toast('저장 중...');
  const CapP = window.Capacitor && window.Capacitor.Plugins;
  const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const hasMedia = !!(isNative && CapP && CapP.Media && CapP.Filesystem);
  try {
    const f = await viewedFile();
    if (hasMedia) {
      // 네이티브: 캐시에 파일로 쓰고 → 갤러리에 저장. savePhoto가 끝난 뒤에만 성공 처리.
      const b64 = await fileToB64(f);
      const ext = it.video ? 'mp4' : 'jpg';
      const w = await CapP.Filesystem.writeFile({ path: 'gia_' + Date.now() + '.' + ext, data: String(b64).split(',')[1], directory: 'CACHE' });
      if (it.video) await CapP.Media.saveVideo({ path: w.uri });
      else await CapP.Media.savePhoto({ path: w.uri, fileName: 'gia_' + Date.now() });
      toast(it.video ? '영상을 갤러리에 저장했어요' : '사진을 갤러리에 저장했어요');
      return;
    }
    if (isNative) {
      // Media 플러그인이 없는 구버전 빌드 → 안내
      toast('사진 저장은 최신 버전 앱에서 돼요. 앱을 업데이트해주세요.');
      return;
    }
    // 웹: 다운로드
    const u = URL.createObjectURL(f);
    const a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 8000); toast('저장했어요');
  } catch (e) {
    console.error('[saveMedia]', e);
    toast('저장 실패: ' + (e && e.message ? e.message : '다시 시도해주세요'));
  }
}
async function shareMedia() {
  const it = S.viewed.items[S.viewed.idx];
  if (it.post) return sharePostLink(it.post, it.pidx);   // 게시물 사진이면 바깥 공유버튼과 동일하게 공개 링크(그 사진 선택)로
  const f = S.mediaCache[it.src];       // 미리 받아둔 파일 (null=진행중, false=실패, File=완료)
  try {
    if (f && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return; } // 웹: 파일 즉시 공유(제스처 유지)
  } catch (e) { if (e.name === 'AbortError') return; }
  await nativeShare({ url: it.src, title: 'Gia 가족 앨범', text: it.video ? '지아 영상' : '지아 사진' });   // 네이티브/폴백
}

/* =========================================================
 *  앨범 (인스타 피드)
 * ========================================================= */
const POST_PAGE = 24;   // 초기 로딩 사진 수↓ → 첫 앨범 화면 빠르게(나머지는 스크롤 시 자동 로드)
// more=true면 다음 페이지를 서버에서 더 가져와 이어붙이고, 아니면 지금 불러온 만큼 다시 로드
async function loadPosts(more = false) {
  if (more && (S.loadingMore || !S.postsHasMore)) return;
  const from = more ? (S.postsRaw?.length || 0) : 0;
  const to = more ? from + POST_PAGE - 1 : Math.max(S.postsRaw?.length || 0, POST_PAGE) - 1;
  if (more) S.loadingMore = true;
  const _view = S.albumView || LS.get('jia_albumview', 'feed');
  let _q = sb.from('posts').select('*, post_photos(*), post_likes(user_id), post_comments(count)');
  _q = (_view === 'grid')
    ? _q.order('taken_on', { ascending: false }).order('created_at', { ascending: false })   // 앨범=날짜(촬영일)순
    : _q.order('created_at', { ascending: false });                                           // 피드=게시(업로드)순
  const { data, error } = await _q.range(from, to);
  if (more) S.loadingMore = false;
  if (error) { console.error(error); return; }
  const rows = data || [];
  // 댓글은 인스타처럼 클릭 시 로드(초기 부하↓): 개수만 받고 본문은 비워둠
  rows.forEach(p => { p._cmtN = (Array.isArray(p.post_comments) && p.post_comments[0] && typeof p.post_comments[0].count === 'number') ? p.post_comments[0].count : 0; p._cmtLoaded = false; p.post_comments = []; });
  // 투표 집계는 별도 쿼리로 (임베드 스키마 캐시 의존 회피)
  try {
    const pollIds = rows.filter(p => p.poll).map(p => p.id);
    if (pollIds.length) { const { data: vd } = await sb.from('post_votes').select('post_id,option_id,user_id').in('post_id', pollIds);
      const byPost = {}; (vd || []).forEach(v => (byPost[v.post_id] ||= []).push({ option_id: v.option_id, user_id: v.user_id }));
      rows.forEach(p => { p.post_votes = byPost[p.id] || []; });
    } else rows.forEach(p => { p.post_votes = []; });
  } catch (_) { rows.forEach(p => { p.post_votes = p.post_votes || []; }); }
  if (more) {
    const have = new Set((S.postsRaw || []).map(p => p.id));
    S.postsRaw.push(...rows.filter(p => !have.has(p.id)));
    S.postsHasMore = rows.length === POST_PAGE;
  } else {
    S.postsRaw = rows;
    S.postsHasMore = rows.length === (to + 1);
  }
  if (!more) {   // 댓글 본문은 지연 로드하되, 사람별 댓글 수 통계는 가벼운 인덱스(작성자만)로 유지
    // 사람별 댓글·게시물·좋아요·사진 수는 서버에서 집계해 숫자만 받음 (댓글 전체를 받지 않음, 불러온 글만이 아니라 전체 기준)
    try { const { data: st, error: se } = await sb.rpc('member_stats'); if (se) throw se; S.mstats = st || null; S.cmtByUid = (st && st.cmt) || {}; } catch (_) { S.cmtByUid = S.cmtByUid || {}; }
  }
  const allPaths = S.postsRaw.flatMap(p => p.post_photos.flatMap(ph => [ph.path, ph.poster].filter(Boolean)));
  const imgPaths = S.postsRaw.flatMap(p => p.post_photos.filter(ph => !isVid(ph)).map(ph => ph.path));
  await Promise.all([signUrls(allPaths), signThumbs(imgPaths, 800)]);   // 원본(전체화면용)+피드 썸네일 동시 서명
  S.posts = devFilter(S.postsRaw);
  renderAlbum();
  cacheSave();
}
const loadMorePosts = () => loadPosts(true);
const reloadPosts = debounce(() => loadPosts(false), 700);
const secSyncRT = debounce(() => { if (S.me) refreshSections(); }, 3500);   // 실시간 수신 후 서버 섹션 미확인 재조회(알림 bump 반영 대기)

// 사진 링크를 7일짜리로 만들고 6일간 같은 링크 재사용 → 폰 캐시가 계속 맞음(아이폰 앱은 서비스워커가 없어 특히 중요)
const URL_TTL = 7 * 24 * 3600, URL_REUSE = 6 * 864e5;
async function signUrls(paths) {
  const now = Date.now();
  const need = [...new Set(paths.filter(p => !S.urls[p] || S.urls[p].exp < now))];
  const batches = [];
  for (let i = 0; i < need.length; i += 100) batches.push(need.slice(i, i + 100));
  await Promise.all(batches.map(async b => {   // 순차 → 병렬로 서명 요청(로딩 속도 개선)
    const { data } = await sb.storage.from('photos').createSignedUrls(b, URL_TTL);
    (data || []).forEach(d => { if (d.signedUrl) S.urls[d.path] = { url: d.signedUrl, exp: now + URL_REUSE }; });
  }));
}
const urlOf = p => S.urls[p]?.url || '';
// 피드/그리드용 리사이즈 썸네일 서명 (Supabase 이미지 변환, 토큰에 크기 포함). 원본보다 훨씬 작아 첫 로딩이 빠름
async function signThumbs(paths, w) {
  const now = Date.now(), key = p => `t${w}:${p}`;
  const q = 72;   // 화질 우선(체감 속도 이득보다 화질 저하가 더 크게 느껴짐)
  const need = (paths || []).filter(p => p && (!S.urls[key(p)] || S.urls[key(p)].exp < now));
  await Promise.all(need.map(async p => {
    try { const { data } = await sb.storage.from('photos').createSignedUrl(p, URL_TTL, { transform: { width: w, quality: q, resize: 'contain' } });
      if (data && data.signedUrl) S.urls[key(p)] = { url: data.signedUrl, exp: now + URL_REUSE }; } catch (_) {}
  }));
}
const dispUrl = (p, w) => S.urls[`t${w}:${p}`]?.url || urlOf(p);   // 썸네일 아직/실패면 원본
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
    const { data, error } = await sb.storage.from('photos').createSignedUrl(path, URL_TTL);
    if (error || !data || !data.signedUrl) {   // 파일 없음: 빈 주소로 두어 다시 부르지 않음 (영상은 첫 장면으로 대체됨)
      keys.forEach(k => { S.urls[k] = { url: '', exp: Date.now() + 864e5 }; });
      window.giaLogError && giaLogError('media', '파일 없음: ' + path, '', el.tagName); return;
    }
    const now = Date.now(); let fresh = data.signedUrl;
    for (const k of keys) {
      const w = /^t(\d+):/.exec(k);
      if (w) { try { const r = await sb.storage.from('photos').createSignedUrl(path, URL_TTL, { transform: { width: +w[1], quality: 72, resize: 'contain' } }); if (r.data && r.data.signedUrl) { S.urls[k] = { url: r.data.signedUrl, exp: now + URL_REUSE }; if (k === keys[0]) fresh = r.data.signedUrl; continue; } } catch (_) {} }
      S.urls[k] = { url: data.signedUrl, exp: now + URL_REUSE };
    }
    if (!keys.length) S.urls[path] = { url: data.signedUrl, exp: now + URL_REUSE };
    const all = new Set([el, ...document.querySelectorAll('img, video')].filter(x => x === el || x.getAttribute('src') === src));   // 같은 깨진 주소를 쓰는 화면 속 모든 사진·영상
    all.forEach(x => { if (x.tagName === 'VIDEO') { const t = x.currentTime || 0; x.src = fresh; try { x.load(); if (t) x.currentTime = t; } catch (_) {} } else x.src = fresh; });
  } catch (_) {}
}, true);

const canEdit = p => isParent() || p.created_by === S.me.user_id || (S.members[p.created_by]?.phone && S.members[p.created_by].phone === S.me.phone);
const isVid = ph => ph.kind === 'video';
const thumbOf = ph => isVid(ph) ? (ph.poster ? urlOf(ph.poster) : '') : urlOf(ph.path);
const CAT = { baby: { tag: () => '#' + shortName(), name: () => shortName() }, daily: { tag: () => '#일상', name: () => '가족 일상' } };

const SVG = {
  heart: '<svg class="i" viewBox="0 0 24 24"><path d="M12 20.3s-7.6-4.6-9.5-9.4C1.1 7.3 3.5 3.9 7 3.9c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.5 0 5.9 3.4 4.5 7-1.9 4.8-9.5 9.4-9.5 9.4z"/></svg>',
  heartFill: '<svg viewBox="0 0 24 24"><path d="M12 20.3s-7.6-4.6-9.5-9.4C1.1 7.3 3.5 3.9 7 3.9c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.5 0 5.9 3.4 4.5 7-1.9 4.8-9.5 9.4-9.5 9.4z"/></svg>',
  cmt: '<svg class="i" viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-11.9 7.8L3.5 20.5l1.3-5.4A8.5 8.5 0 1 1 21 11.5z"/></svg>',
  send: '<svg class="i" viewBox="0 0 24 24"><path d="M21.5 3 10.6 13.9M21.5 3l-6.8 18.5-4.1-7.6L3 9.8z"/></svg>',
  share2: '<svg class="i" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5 15.4 6.5M8.6 13.5l6.8 4"/></svg>',
};
/* 스토리 줄 (인스타 상단) */
function renderStories() {
  const box = $('#stories');if (!box || !S.me) return;
  const byPhone = {};
  Object.values(S.members).forEach(m => { (byPhone[m.phone] ||= []).push(m.user_id); });
  const temps = {};giaRanking().forEach(r => temps[r.phone] = r.temp);   // 전화번호별 관심온도
  const stMap = activeStoriesByPhone();
  const people = Object.entries(byPhone).map(([phone, uids]) => {
    const uid = uids.find(u => S.members[u].avatar_path) || uids[0];
    const st = stMap[phone] || [];
    return { phone, uid, uids, hasStory: st.length > 0, unseen: st.some(s => !S.storySeen.has(s.id)), temp: temps[phone] ?? 0, on: uids.some(u => S.online.has(u)), mine: uids.includes(S.me.user_id), nick: S.members[uid].nickname || '가족' };
  }).sort((a, b) => (b.mine - a.mine) || (b.on - a.on) || (b.unseen - a.unseen) || (b.temp - a.temp) || a.nick.localeCompare(b.nick, 'ko'));   // 내 스토리 → 온라인 → 안 본 스토리 → 관심랭킹순
  {   // React 스토리 줄 (Album.jsx Stories)
    const gg = (S.gg || []).length ? { img: S.gg[0].image_url || '', unseen: (localStorage.getItem(ggSeenKey()) || '') < ggNewest() } : null;
    GiaReact.openSheet(box, 'stories', { key: 'st', gg, people: people.map(p => ({ ...p, url: avUrl(p.uid) || '', ring: p.hasStory ? (p.unseen && !p.mine ? 'has unseen' : 'has') : '' })) },
      { compose: () => pickStory(), view: ph => openStoryViewer(ph), profile: u => openProfile(u), gonggu: () => openGonggu(0) });
    return;
  }
}
/* ===== 스토리 (24시간 후 사라짐) ===== */
function activeStoriesByPhone() {   // 전화번호별 활성 스토리(오래된→최신)
  const map = {};
  (S.stories || []).forEach(s => { const m = S.members[s.created_by]; if (!m) return; (map[m.phone] ||= []).push(s); });
  Object.values(map).forEach(a => a.sort((x, y) => x.created_at.localeCompare(y.created_at)));
  return map;
}
async function loadStories() {
  if (!S.me) return;
  try {
    const { data } = await sb.from('stories').select('*').gt('expires_at', new Date().toISOString()).order('created_at');
    S.stories = data || [];
    const paths = [...new Set(S.stories.flatMap(s => [s.media_path, s.media_poster].filter(Boolean)))];
    const imgPaths = S.stories.filter(s => s.kind !== 'video').map(s => s.media_path);
    if (paths.length) await Promise.all([signUrls(paths), signThumbs(imgPaths, 1080)]);   // 썸네일로 빠르게
    const ids = S.stories.map(s => s.id);
    if (ids.length) { const { data: v } = await sb.from('story_views').select('story_id').eq('user_id', S.me.user_id).in('story_id', ids); S.storySeen = new Set((v || []).map(x => x.story_id)); }
    else S.storySeen = new Set();
    S.storyLikes = new Set(); S.storyLikeCnt = {}; S.storyCmtCnt = {};
    if (ids.length) { try { const [{ data: lk }, { data: cm }] = await Promise.all([
        sb.from('story_likes').select('story_id,user_id').in('story_id', ids),
        sb.from('story_comments').select('story_id').in('story_id', ids)]);
      (lk || []).forEach(x => { S.storyLikeCnt[x.story_id] = (S.storyLikeCnt[x.story_id] || 0) + 1; if (x.user_id === S.me.user_id) S.storyLikes.add(x.story_id); });
      (cm || []).forEach(x => { S.storyCmtCnt[x.story_id] = (S.storyCmtCnt[x.story_id] || 0) + 1; }); } catch (_) {} }
  } catch (_) { S.stories = S.stories || []; S.storySeen = S.storySeen || new Set(); S.storyLikes = S.storyLikes || new Set(); S.storyLikeCnt = S.storyLikeCnt || {}; S.storyCmtCnt = S.storyCmtCnt || {}; }
}
function pickStory() { storyCompose(); }
const STORY_BGS = [['#FF5FA2', '#B44CFF'], ['#FF9F40', '#FF5A2E'], ['#5AA9FF', '#7EDCE8'], ['#3DDC84', '#1FA2A8'], ['#FFD24A', '#FF8FA3'], ['#2b2b2b', '#555']];
function renderTextStory(text, grad) {
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, grad[0]); g.addColorStop(1, grad[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const fs = text.length > 120 ? 50 : text.length > 60 ? 66 : text.length > 24 ? 86 : 108;
  x.font = `800 ${fs}px -apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif`;
  const maxW = W - 160, lines = []; let cur = '';
  for (const ch of text) { if (ch === '\n') { lines.push(cur); cur = ''; continue; } const t = cur + ch; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = ch; } else cur = t; }
  if (cur) lines.push(cur);
  const lh = fs * 1.32, total = lines.length * lh, startY = H / 2 - total / 2 + lh / 2;
  x.shadowColor = 'rgba(0,0,0,.22)'; x.shadowBlur = 14; x.shadowOffsetY = 3;
  lines.forEach((ln, i) => x.fillText(ln, W / 2, startY + i * lh));
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
}
// React TagEditor용 해시태그 도우미
const reactTagEnv = () => ({ babyName: babyTagName(), popular: popularTags, norm: normTag, isBaby: isBabyTag, capTags: captionTags });
const pickOneMedia = () => new Promise(ok => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*';
  inp.onchange = () => ok((inp.files && inp.files[0]) || null); inp.click(); });
function storyCompose(initFile) {
  openReactSheet('story', { key: 'st' + Date.now(), file: initFile || null, lastVis: LS.get('jia_story_vis', { max_chon: 99, vis_side: null }), bgs: STORY_BGS, visEnv: VIS_ENV, tagEnv: reactTagEnv() }, {
    toast, who: whoCanSee, pickMedia: pickOneMedia,
    editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => ok(editedFile(blob)))),
    trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => ok(nf || null))),
    submit: async ({ file, cap, text, bg, vis, keep, category, tags }) => {
      const ko = { keep, category, tags };
      if (file) { closeModal(); uploadStory(file, vis, cap, ko); return; }
      const blob = await renderTextStory(text, STORY_BGS[bg]); closeModal(); uploadStory(new File([blob], 'text.jpg', { type: 'image/jpeg' }), vis, '', ko); },
  });
  return;
  function draw() {
    const has = !!st.file, vid = has && st.file.type.startsWith('video/'), url = has ? URL.createObjectURL(st.file) : '';
    const lastVis = LS.get('jia_story_vis', { max_chon: 99, vis_side: null });
    const pickMediaBtn = `<button class="ghost" id="stMedia">${has ? '🔄 다른 사진·영상' : '📷 사진·영상 추가'}</button>`;
    openModal(`<div class="sheet-h"><h3>✨ 스토리 올리기</h3><button data-close>✕</button></div>
      ${has
        ? `<div class="st-prev">${vid ? `<video src="${url}" muted autoplay loop playsinline></video>` : `<img src="${url}" alt="">`}</div>
           <div class="row" style="margin-top:10px">${vid ? `<button class="ghost" id="stTrim">✂️ 영상 다듬기</button>` : `<button class="ghost" id="stEdit">✏️ 편집</button>`}${pickMediaBtn}</div>
           <input id="stCap" placeholder="문구 추가 (선택)" maxlength="140" style="margin-top:10px">`
        : `<div class="txst-prev" id="txstPrev"><textarea id="txstTxt" placeholder="내용을 입력하거나, 아래에서 사진·영상을 넣어요…" maxlength="280"></textarea></div>
           <div class="row" style="margin-top:10px"><button class="ghost" id="txstBg">🎨 배경</button>${pickMediaBtn}</div>`}
      <label style="margin-top:10px">누가 볼 수 있나요? (공개 범위)</label>${visPicker('st', lastVis.max_chon ?? 99, lastVis.vis_side)}
      <p class="muted" id="stWho" style="font-size:12px;margin:6px 2px 0"></p>
      <label class="st-keeptog" style="display:flex;align-items:center;gap:9px;margin-top:12px;font-size:13.5px;cursor:pointer"><input type="checkbox" id="stKeepPost" ${st.keep ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--accent);flex:none"> <span>24시간 뒤 <b>게시물로 남기기</b> (그 날짜 앨범에 자동 저장)</span></label>
      <div id="stTagWrap" class="${st.keep ? '' : 'hidden'}" style="margin-top:8px"><label>해시태그</label>${tagEditorHTML('stTags', true, [])}</div>
      <div class="row" style="margin-top:12px"><button class="primary" id="stGo">스토리 올리기</button></div>
      <p class="muted" style="font-size:12px;text-align:center;margin-top:8px">24시간 뒤 사라져요 · <b>게시물로 남기기</b>를 켜면 그 날짜 앨범에 자동 저장돼요</p>`, () => {
      const who = () => { const r = readVis('st'); const el = $('#stWho'); if (el) el.textContent = `볼 수 있는 가족: ${whoCanSee(r.max_chon, r.vis_side).join(', ')}`; };
      who(); $('#stVis').onchange = who; $('#stSide') && ($('#stSide').onchange = who);
      const teStory = bindTagEditor('stTags');
      const kp = $('#stKeepPost'); kp.onchange = () => { st.keep = kp.checked; $('#stTagWrap').classList.toggle('hidden', !kp.checked); };
      $('#stMedia').onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*';
        inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) { if (url) URL.revokeObjectURL(url); st.file = f; draw(); } }; inp.click(); };
      if (!has) { const prev = $('#txstPrev'), apply = () => { prev.style.background = `linear-gradient(135deg,${STORY_BGS[st.bg][0]},${STORY_BGS[st.bg][1]})`; };
        apply(); $('#txstBg').onclick = () => { st.bg = (st.bg + 1) % STORY_BGS.length; apply(); }; }
      const ed = $('#stEdit'); if (ed) ed.onclick = () => openPhotoEditor(st.file, blob => { st.file = editedFile(blob); if (url) URL.revokeObjectURL(url); draw(); });
      const trim = $('#stTrim'); if (trim) trim.onclick = () => openVideoTrimmer(st.file, nf => { if (nf) st.file = nf; if (url) URL.revokeObjectURL(url); draw(); });
      $('#stGo').onclick = async () => { const r = readVis('st'), vis = { max_chon: r.max_chon, vis_side: r.vis_side }, keep = $('#stKeepPost').checked;
        if (st.file) { const cap = ($('#stCap') ? $('#stCap').value.trim() : ''); const td = keep ? teStory.get(cap) : null;
          if (url) URL.revokeObjectURL(url); closeModal(); uploadStory(st.file, vis, cap, { keep, category: td?.category, tags: td?.tags }); }
        else { const t = ($('#txstTxt') ? $('#txstTxt').value.trim() : ''); if (!t) return toast('내용을 입력하거나 사진·영상을 넣어주세요'); const td = keep ? teStory.get(t) : null;
          const blob = await renderTextStory(t, STORY_BGS[st.bg]); closeModal(); uploadStory(new File([blob], 'text.jpg', { type: 'image/jpeg' }), vis, '', { keep, category: td?.category, tags: td?.tags }); } };
    });
  }
}
async function uploadStory(file, vis, caption, keepOpts) {
  const id = crypto.randomUUID(), vid = file.type.startsWith('video/'), dir = `${S.me.user_id}/story`;
  const keep = keepOpts && keepOpts.keep ? { keep_as_post: true, post_category: keepOpts.category || 'baby', post_tags: keepOpts.tags || [] } : {};
  const pb = progressBar('스토리 올리는 중…');
  try {
    let row;
    if (vid) {
      const meta = await videoPoster(file);
      const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
      const path = `${dir}/${id}.${ext}`;
      await uploadResumable(path, file, file.type || 'video/mp4', (a, t) => pb.set(`스토리 올리는 중 · ${Math.floor(a / t * 100)}%`, a / t * 100));
      let poster = null; if (meta.blob) { poster = `${dir}/${id}-p.jpg`; const { error: pe } = await sb.storage.from('photos').upload(poster, meta.blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (pe) poster = null; }
      row = { media_path: path, media_poster: poster, kind: 'video', width: meta.w, height: meta.h, caption: caption || null, ...vis, ...keep };
    } else {
      const { blob, w, h } = await compress(file, 1440, 0.85);
      const path = `${dir}/${id}.jpg`;
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
      row = { media_path: path, kind: 'image', width: w, height: h, caption: caption || null, ...vis, ...keep };
    }
    const { error } = await sb.from('stories').insert(row); if (error) throw error;
    pb.set('올렸어요 ✓', 100); pb.done();
    LS.set('jia_story_vis', vis);
    await loadStories(); renderStories(); toast('스토리를 올렸어요 ✨');
  } catch (err) { pb.done(); toast('스토리 업로드 실패: ' + (err.message || err)); }
}
async function markStorySeen(s) {
  if (!s || S.storySeen.has(s.id)) return;
  S.storySeen.add(s.id);
  const u = S.members[s.created_by]; if (u && u.phone === S.me.phone) return;   // 내 스토리는 기록 안 함
  try { await sb.from('story_views').insert({ story_id: s.id }); } catch (_) {}
}
let svState = null;
function openStoryViewer(startPhone) {
  const map = activeStoriesByPhone();
  const temps = {};giaRanking().forEach(r => temps[r.phone] = r.temp);
  const phones = Object.keys(map).sort((a, b) => {
    const ua = map[a].some(s => !S.storySeen.has(s.id)), ub = map[b].some(s => !S.storySeen.has(s.id));
    return (ub - ua) || ((temps[b] ?? 0) - (temps[a] ?? 0));
  });
  let pi = phones.indexOf(startPhone);if (pi < 0) pi = 0;
  if (!phones.length) return;
  {   // React 스토리 보기 (web-react/src/StoryViewer.jsx), 그릇은 main.jsx Layers
    const first = map[phones[pi]], u0 = first.findIndex(s => !S.storySeen.has(s.id));
    svState = { react: true };
    const groupsOf = mp => phones.filter(ph => mp[ph]).map(ph => ({ phone: ph, list: mp[ph].map(storyModel) }));
    const find = id => S.stories.find(x => x.id === id);
    const svModel = { key: 'sv' + Date.now(), groups: groupsOf(map), pi, si: u0 < 0 ? 0 : u0, rx: STORY_RX, sendSvg: SVG.send, defVis: defaultCmtVis(), visEnv: VIS_ENV };
    const svAct = {
      close: () => svClose(), seen: id => { const s = find(id); if (s) markStorySeen(s); }, profile: u => openProfile(u),
      info: id => ({ liked: S.storyLikes.has(id), likeN: S.storyLikeCnt[id] || 0, cmtN: S.storyCmtCnt[id] || 0 }),
      like: id => { const s = find(id); if (s) storyLike(s, null); }, react: (id, e) => { const s = find(id); if (s) storyReact(s, e, null); },
      reply: async (id, t) => { const s = find(id); if (!s) return; const author = S.members[s.created_by]; await storyReply(s, t); svClose(); if (author) { setTab('chat'); openRoom(dmRoom(author.phone)); } },
      del: async id => { const s = find(id); if (!s) return null;
        try { await sb.from('stories').delete().eq('id', s.id); removeUnshared([s.media_path, s.media_poster]); } catch (_) {}
        S.stories = S.stories.filter(x => x.id !== s.id); toast('스토리를 삭제했어요'); return groupsOf(activeStoriesByPhone()); },
      loadComments: async id => { let rows = []; try { const { data } = await sb.from('story_comments').select('*').eq('story_id', id).order('created_at'); rows = data || []; } catch (_) {}
        S.storyCmtCnt[id] = rows.length;
        return rows.map(c => ({ id: c.id, av: avModel(c.created_by), name: nameOf(c.created_by), body: c.body, ago: shortAgo(c.created_at), canDel: c.created_by === S.me.user_id || isParent(),
          badge: (c.max_chon ?? 99) !== 99 || c.vis_side ? (c.max_chon === -1 ? { cls: 'vb-all', text: '🔐 나만' } : { cls: vbClass(c.vis_side), text: '🔒 ' + visShort(c.max_chon) }) : null })); },
      addComment: async (id, t, r) => { try { const { error } = await sb.from('story_comments').insert({ story_id: id, body: t, max_chon: r.max_chon, vis_side: r.vis_side }); if (error) throw error; saveCmtVisDefault(r.max_chon, r.vis_side); return true; }
        catch (err) { toast('댓글 실패: ' + (err.message || err)); return false; } },
      delComment: async cid => { if (!confirm('댓글을 삭제할까요?')) return false; await sb.from('story_comments').delete().eq('id', cid); return true; } };
    LY.sv = [{ key: 's' + (++_lyN), kind: 'storyViewer', m: svModel, act: svAct }]; renderLayers();
    return;
  }
}
function svClear() { if (!svState) return; clearTimeout(svState.timer); cancelAnimationFrame(svState.raf); svState.timer = svState.raf = null; }
// React 스토리 보기에 넘길 스토리 한 장 (svRender와 같은 계산)
const storyModel = s => { const uid = s.created_by, vid = s.kind === 'video';
  return { id: s.id, uid, mine: S.members[uid]?.phone === S.me.phone, vid, src: urlOf(s.media_path), poster: s.media_poster ? urlOf(s.media_poster) : '', imgSrc: vid ? '' : dispUrl(s.media_path, 1080),
    caption: s.caption || '', ago: shortAgo(s.created_at), name: nameOf(uid), av: avModel(uid) }; };
function svClose() { svClear(); if (svState) { if (svState.react) { LY.sv = []; renderLayers(); } else svState.ov.remove(); svState = null; } if (S.tab !== 'album') setTab('album'); renderStories(); }
function svGo(dp, ds) {   // dp:사람이동, ds:스토리이동
  if (!svState) return; svClear();
  let { pi, si, phones, map } = svState;
  if (ds) { si += ds; const list = map[phones[pi]];
    if (si >= list.length) { pi++; si = 0; } else if (si < 0) { pi--; si = pi >= 0 ? map[phones[pi]].length - 1 : 0; } }
  if (dp) { pi += dp; si = 0; }
  if (pi < 0) { svState.pi = 0; svState.si = 0; return svRender(); }
  if (pi >= phones.length) return svClose();
  svState.pi = pi; svState.si = Math.max(0, si); svRender();
}
function svRender() {
  const { ov, phones, map, pi, si } = svState;
  const phone = phones[pi], list = map[phone], s = list[si];
  if (!s) return svClose();
  const uid = s.created_by, mine = S.members[uid]?.phone === S.me.phone, vid = s.kind === 'video';
  const src = urlOf(s.media_path), poster = s.media_poster ? urlOf(s.media_poster) : '';
  const imgSrc = vid ? '' : dispUrl(s.media_path, 1080);   // 썸네일 우선(빠름)
  const liked = S.storyLikes.has(s.id), likeN = S.storyLikeCnt[s.id] || 0, cmtN = S.storyCmtCnt[s.id] || 0;
  // 다음 스토리 미리 불러오기
  const nxt = list[si + 1] || (map[phones[pi + 1]] || [])[0];
  if (nxt && nxt.kind !== 'video') { const im = new Image(); im.src = dispUrl(nxt.media_path, 1080); }
  ov.innerHTML = `
    <div class="sv-bars">${list.map((_, i) => `<div class="sv-bar"><i style="width:${i < si ? 100 : 0}%"></i></div>`).join('')}</div>
    <div class="sv-hd">${avHTML(uid, 'av-s')}<b>${esc(nameOf(uid))}</b><small>${shortAgo(s.created_at)} 전</small><button class="sv-x">✕</button></div>
    <div class="sv-media">
      ${vid ? `<video src="${src}" ${poster ? `poster="${poster}"` : ''} autoplay playsinline webkit-playsinline></video>` : `<img src="${imgSrc}" onerror="this.onerror=null;this.src='${src}'" alt="">`}
      ${s.caption ? `<div class="sv-cap">${esc(s.caption)}</div>` : ''}
      <div class="sv-nav"><div data-nav="prev"></div><div data-nav="next"></div></div>
    </div>
    <div class="sv-foot">${mine
      ? `<div class="sv-mine"><button class="sv-cmtbtn">💬 댓글 ${cmtN}</button><span class="sv-cnt">❤️ ${likeN}</span><button class="sv-del">🗑️ 삭제</button></div>`
      : `<div class="sv-rxs">${STORY_RX.map(e => `<button class="sv-rx" data-e="${e}">${e}</button>`).join('')}</div>
         <div class="sv-inrow"><input class="sv-reply" placeholder="${esc(nameOf(uid))}에게 메시지 보내기…" maxlength="300" enterkeyhint="send">
         <button class="sv-send" title="보내기">${SVG.send}</button>
         <button class="sv-cmtbtn ic" title="댓글">💬${cmtN ? `<i>${cmtN}</i>` : ''}</button>
         <button class="sv-like ${liked ? 'on' : ''}" title="좋아요">${liked ? '❤️' : '🤍'}</button></div>`}</div>`;
  markStorySeen(s);
  const bar = ov.querySelectorAll('.sv-bar i')[si];
  ov.querySelector('.sv-x').onclick = svClose;
  ov.querySelector('.sv-hd').onclick = e => { if (e.target.closest('.sv-x')) return; svClose(); openProfile(uid); };   // 상단 프로필 누르면 프로필 페이지
  ov.querySelector('[data-nav="prev"]').onclick = () => svGo(0, -1);
  ov.querySelector('[data-nav="next"]').onclick = () => svGo(0, 1);
  const del = ov.querySelector('.sv-del'); if (del) del.onclick = async () => {
    if (!confirm('이 스토리를 삭제할까요?')) return; svClear();
    try { await sb.from('stories').delete().eq('id', s.id); removeUnshared([s.media_path, s.media_poster]); } catch (_) {}
    S.stories = S.stories.filter(x => x.id !== s.id); toast('스토리를 삭제했어요');
    const nm = activeStoriesByPhone(); if (!nm[phone]) return svClose();
    svState.map = nm; if (svState.si >= (nm[phone] || []).length) svState.si = 0; svRender();
  };
  const likeBtn = ov.querySelector('.sv-like'); if (likeBtn) likeBtn.onclick = () => storyLike(s, likeBtn);
  ov.querySelectorAll('.sv-rx').forEach(rb => rb.onclick = () => storyReact(s, rb.dataset.e, ov));   // 빠른 이모지 반응
  const cmtBtn = ov.querySelector('.sv-cmtbtn'); if (cmtBtn) cmtBtn.onclick = () => openStoryComments(s, ov);
  const reply = ov.querySelector('.sv-reply'), sendB = ov.querySelector('.sv-send');
  if (reply) {
    reply.onfocus = () => svClear();   // 타이핑 중엔 멈춤
    const doSend = async () => { const t = reply.value.trim(); if (!t) return; reply.value = ''; reply.blur();
      const author = S.members[uid]; await storyReply(s, t); svClose(); if (author) { setTab('chat'); openRoom(dmRoom(author.phone)); } };   // 보내고 그 방으로 이동
    sendB.onmousedown = e => e.preventDefault();
    sendB.onclick = doSend;
    reply.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); doSend(); } };
  }
  if (vid) {
    const v = ov.querySelector('video');
    v.ontimeupdate = () => { if (v.duration) bar.style.width = (v.currentTime / v.duration * 100) + '%'; };
    v.onended = () => svGo(0, 1); v.play().catch(() => {});
  } else {
    const img = ov.querySelector('.sv-media img'), DUR = 5000;
    const start = () => { if (!svState) return; const t0 = performance.now();
      const tick = now => { if (!svState) return; const p = Math.min(1, (now - t0) / DUR); bar.style.width = (p * 100) + '%'; if (p < 1) svState.raf = requestAnimationFrame(tick); else svGo(0, 1); };
      svState.raf = requestAnimationFrame(tick); };
    if (img && img.complete && img.naturalWidth) start();   // 캐시됨
    else if (img) {
      const fs = setTimeout(start, 8000);   // 끝까지 로딩 실패해도 멈춰있지 않게
      img.addEventListener('load', () => { clearTimeout(fs); start(); }, { once: true });
      // error 시엔 바로 진행하지 않음: onerror 가 원본으로 폴백 → 그 load 를 기다림
    }
    else start();
  }
}
async function storyLike(s, btn) {
  const liked = S.storyLikes.has(s.id);
  if (liked) { S.storyLikes.delete(s.id); S.storyLikeCnt[s.id] = Math.max(0, (S.storyLikeCnt[s.id] || 1) - 1); }
  else { S.storyLikes.add(s.id); S.storyLikeCnt[s.id] = (S.storyLikeCnt[s.id] || 0) + 1;
    if (btn) { const fx = document.createElement('span'); fx.className = 'sv-heartfx'; fx.textContent = '❤️'; btn.appendChild(fx); setTimeout(() => fx.remove(), 800); } }
  if (btn) { btn.classList.toggle('on', S.storyLikes.has(s.id)); btn.firstChild && (btn.childNodes[0].textContent = S.storyLikes.has(s.id) ? '❤️' : '🤍'); }
  try { if (liked) await sb.from('story_likes').delete().eq('story_id', s.id).eq('user_id', S.me.user_id);
    else await sb.from('story_likes').insert({ story_id: s.id }); } catch (_) {}
}
async function storyReply(s, text) {
  const author = S.members[s.created_by]; if (!author) return;
  const thumb = (s.kind === 'video' ? s.media_poster : s.media_path) || s.media_path;   // 스토리 썸네일 첨부
  try { const { error } = await sb.from('messages').insert({ kind: 'storyreply', body: text, room: dmRoom(author.phone), media_path: thumb }); if (error) throw error; }
  catch (err) { toast('전송 실패: ' + (err.message || err)); }
}
const STORY_RX = ['❤️', '😂', '😮', '😢', '👏', '🔥'];
// 스토리 자체 댓글 (게시물 댓글처럼 · 공개 범위 설정 가능)
function openStoryComments(s, ov) {
  svClear(); ov.querySelector('.sv-cmts')?.remove();
  const dv = defaultCmtVis();
  const panel = document.createElement('div'); panel.className = 'sv-cmts';
  panel.innerHTML = `<div class="sc-h"><b>💬 댓글</b><button class="sc-x">✕</button></div>
    <div class="sc-list" id="scList"><p class="muted" style="padding:14px 2px">불러오는 중…</p></div>
    <div class="sc-foot">
      <div class="sc-visrow"><span class="muted" style="font-size:12px">공개 범위</span>${visPicker('sc', dv.max_chon, dv.vis_side)}</div>
      <div class="sc-inrow"><input id="scIn" placeholder="댓글 달기…" maxlength="300" enterkeyhint="send"><button id="scSend">게시</button></div>
    </div>`;
  ov.appendChild(panel);
  panel.querySelector('.sc-x').onclick = () => { panel.remove(); svRender(); };
  const load = async () => {
    let rows = []; try { const { data } = await sb.from('story_comments').select('*').eq('story_id', s.id).order('created_at'); rows = data || []; } catch (_) {}
    S.storyCmtCnt[s.id] = rows.length;
    const list = panel.querySelector('#scList'); if (!list) return;
    list.innerHTML = rows.length ? rows.map(c => `<div class="sc-item">${avHTML(c.created_by, 'av-m')}
      <div class="sc-bd"><b>${esc(nameOf(c.created_by))}</b> <span class="sc-tx">${esc(c.body)}</span><div><small>${shortAgo(c.created_at)} 전${(c.max_chon ?? 99) !== 99 || c.vis_side ? ' · ' + visBadge(c.max_chon, c.vis_side) : ''}</small></div></div>
      ${(c.created_by === S.me.user_id || isParent()) ? `<button class="sc-del" data-cd="${c.id}">🗑</button>` : ''}</div>`).join('')
      : '<p class="muted" style="padding:14px 2px">아직 댓글이 없어요. 첫 댓글을 남겨보세요!</p>';
    list.querySelectorAll('[data-cd]').forEach(b => b.onclick = async () => { if (!confirm('댓글을 삭제할까요?')) return; await sb.from('story_comments').delete().eq('id', b.dataset.cd); load(); });
    list.scrollTop = list.scrollHeight;
  };
  load();
  const send = async () => { const inp = panel.querySelector('#scIn'), t = inp.value.trim(); if (!t) return; const r = readVis('sc');
    inp.value = ''; try { const { error } = await sb.from('story_comments').insert({ story_id: s.id, body: t, max_chon: r.max_chon, vis_side: r.vis_side }); if (error) throw error; saveCmtVisDefault(r.max_chon, r.vis_side); } catch (err) { toast('댓글 실패: ' + (err.message || err)); inp.value = t; return; } load(); };
  panel.querySelector('#scSend').onclick = send;
  panel.querySelector('#scIn').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } };
}
async function storyReact(s, emoji, ov) {
  if (ov) { const fx = document.createElement('div'); fx.className = 'sv-rxfx'; fx.textContent = emoji; (ov.querySelector('.sv-media') || ov).appendChild(fx); setTimeout(() => fx.remove(), 1100); }
  const author = S.members[s.created_by]; if (!author) return;
  const thumb = (s.kind === 'video' ? s.media_poster : s.media_path) || s.media_path;
  try { await sb.from('messages').insert({ kind: 'storyreply', body: emoji, room: dmRoom(author.phone), media_path: thumb }); toast(emoji + ' 보냈어요'); } catch (_) {}
}
/* ===== 해시태그: #지아는 고정, 나머지는 자유 ===== */
const normTag = t => String(t || '').replace(/^#+/, '').replace(/\s+/g, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 20);
const babyTagName = () => shortName();
const isBabyTag = t => t === babyTagName() || t === '지아';
const captionTags = s => [...String(s || '').matchAll(/#([\p{L}\p{N}_]{1,20})/gu)].map(m => m[1]);
function popularTags() { const c = {}; S.posts.forEach(p => (p.tags || []).forEach(t => c[t] = (c[t] || 0) + 1)); return Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).map(x => x[0]); }
const matchFilter = p => !isBlockedUid(p.created_by) && (S.albumFilter === 'all' || (S.albumFilter === 'baby' ? (p.category || 'baby') === 'baby' : (p.tags || []).includes(S.albumFilter.slice(2))));
function tagEditorHTML(id, baby, tags) {
  return `<div class="tagwrap" id="${id}">
    <button type="button" class="babytog ${baby ? 'on' : ''}" data-baby aria-pressed="${baby}"><span class="ck">${baby ? '✓' : '＋'}</span><b>#${esc(babyTagName())}</b><small>${baby ? '선택됨 · 다시 누르면 빼기' : '누르면 추가돼요'}</small></button>
    <div class="tagbox"><span class="tlist">${tags.map(t => `<span class="tchip on" data-t="${esc(t)}">#${esc(t)}<i data-x>✕</i></span>`).join('')}</span>
      <input class="tin" placeholder="다른 태그는 직접 입력 후 엔터 (예: 외가, 산책)" maxlength="21" enterkeyhint="done" autocapitalize="off"></div></div>
  <div class="tsug" id="${id}-sug"></div>`;
}
function bindTagEditor(id) {
  const box = $('#' + id), inp = box.querySelector('.tin'), list = box.querySelector('.tlist'), sug = $('#' + id + '-sug'), tog = box.querySelector('[data-baby]');
  const setBaby = on => { tog.classList.toggle('on', on); tog.setAttribute('aria-pressed', on);
    tog.querySelector('.ck').textContent = on ? '✓' : '＋'; tog.querySelector('small').textContent = on ? '선택됨 · 다시 누르면 빼기' : '누르면 추가돼요'; };
  const cur = () => [...list.querySelectorAll('[data-t]')].map(e => e.dataset.t);
  const renderSug = () => { const have = cur(); const s = popularTags().filter(t => !have.includes(t)).slice(0, 10);
    sug.innerHTML = s.length ? `<small class="muted">자주 쓴 태그 (누르면 추가)</small><div class="tsug-row">${s.map(t => `<button type="button" class="tchip" data-s="${esc(t)}">＋ #${esc(t)}</button>`).join('')}</div>` : ''; };
  const add = raw => { String(raw).split(/[\s,#]+/).forEach(x => { const t = normTag(x); if (!t) return;
      if (isBabyTag(t)) { setBaby(true); return; }
      if (cur().includes(t) || cur().length >= 10) return;
      list.insertAdjacentHTML('beforeend', `<span class="tchip on" data-t="${esc(t)}">#${esc(t)}<i data-x>✕</i></span>`); });
    renderSug(); };
  inp.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ',') && !e.isComposing) { e.preventDefault(); add(inp.value); inp.value = ''; }
    if (e.key === 'Backspace' && !inp.value) { list.lastElementChild?.remove(); renderSug(); } });
  inp.addEventListener('input', () => { if (/[\s,]$/.test(inp.value)) { add(inp.value); inp.value = ''; } });
  inp.addEventListener('blur', () => { if (inp.value.trim()) { add(inp.value); inp.value = ''; } });
  tog.addEventListener('click', () => setBaby(!tog.classList.contains('on')));
  box.querySelector('.tagbox').addEventListener('click', e => {
    if (e.target.closest('[data-x]')) { e.target.closest('[data-t]').remove(); renderSug(); } else inp.focus(); });
  sug.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) add(b.dataset.s); });
  renderSug();
  return { get: (caption = '') => { if (inp.value.trim()) { add(inp.value); inp.value = ''; }
    let baby = tog.classList.contains('on');
    const tags = [...new Set([...cur(), ...captionTags(caption).map(normTag)])].filter(t => { if (isBabyTag(t)) { baby = true; return false; } return !!t; }).slice(0, 10);
    return { category: baby ? 'baby' : 'daily', tags }; } };
}

function renderFilter() {
  const save = S.albumFilter;
  const items = [['all', '#전체'], ['baby', '#' + esc(babyTagName())], ...popularTags().map(t => ['t:' + t, '#' + esc(t)])];
  if (save.startsWith('t:') && !items.some(i => i[0] === save)) S.albumFilter = 'all';
  {   // React 필터 줄 (Album.jsx Filter). esc는 React가 알아서 하므로 원래 글자로
    const raw = [['all', '#전체'], ['baby', '#' + babyTagName()], ...popularTags().map(t => ['t:' + t, '#' + t])];
    const its = raw.map(([k, t]) => { S.albumFilter = k; const n = S.posts.filter(matchFilter).length; S.albumFilter = save; return { k, t, n, on: save === k }; });
    S.albumFilter = items.some(i => i[0] === save) ? save : 'all';
    GiaReact.openSheet($('#albumFilter'), 'filter', { key: 'f', items: its }, { pick: k => { S.albumFilter = k; renderAlbum(); mainTop(); } });
    return;
  }
}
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
async function loadGonggu() {
  try { const { data } = await sb.from('gonggu').select('*').order('sort').order('created_at', { ascending: false });
    const all = data || []; S.gg = all.filter(g => g.kind !== 'coupang');
    S.cp = all.filter(g => g.kind === 'coupang' && g.image_url).map(g => [Math.random(), g]).sort((a, b) => a[0] - b[0]).map(x => x[1]);   // 접속마다 랜덤 순서
    // 순서값이 음수(-1)인 상품 = '첫 광고 자리 1회 고정': 아직 안 본 사람에게만 맨 앞에 한 번
    const seen = (LS.get('jia_cp_pin') || '').split(','), pin = S.cp.find(g => g.sort < 0 && !seen.includes(g.id));
    if (pin) { S.cp = [pin, ...S.cp.filter(g => g !== pin)]; S.cpPin = pin.id; } else S.cpPin = null; }
  catch (_) { S.gg = []; S.cp = []; }
  renderStories(); if (S.tab === 'album' && S.albumView !== 'grid') renderAlbum();
}
const ggWon = n => n == null ? '' : Number(n).toLocaleString('ko-KR') + '원';
function ggDday(g) {
  if (!g.ends_at) return ''; const ms = new Date(g.ends_at) - Date.now(); if (ms <= 0) return '';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5);
  return d >= 1 ? `D-${d}` : h >= 1 ? `${h}시간 남음` : '곧 마감';
}
const _ggT = new Set();
const ggFam = () => (typeof ACTIVE_FAM !== 'undefined' && ACTIVE_FAM) || S.me?.family_id || null;
function ggTrackLater(id, kind, place) { const k = id + kind + place; if (_ggT.has(k)) return; _ggT.add(k);
  setTimeout(() => { try { sb.rpc('gonggu_track', { p_item: id, p_kind: kind, p_place: place, p_family: ggFam() }); } catch (_) {} }, 400); }
async function ggOpenLink(g, place) {
  if (!g || !g.link) return;
  try { sb.rpc('gonggu_track', { p_item: g.id, p_kind: 'click', p_place: place, p_family: ggFam() }); } catch (_) {}
  try { if (isNative() && Cap.Plugins && Cap.Plugins.Browser) return await Cap.Plugins.Browser.open({ url: g.link }); } catch (_) {}
  window.open(g.link, '_blank');
}
const ggSeenKey = () => 'jia_gg_seen';
const ggNewest = () => (S.gg || []).reduce((a, g) => { const t = g.updated_at || g.created_at || ''; return a > t ? a : t; }, '');
function openGonggu(start = 0) {
  const L = S.gg || [];if (!L.length) return;
  try { localStorage.setItem(ggSeenKey(), ggNewest()); } catch (_) {}
  try { sb.rpc('gonggu_track', { p_item: null, p_kind: 'open', p_place: 'story', p_family: ggFam() }); } catch (_) {}
  {
    const items = L.map(g => { const off = g.orig_price && g.price != null && g.orig_price > g.price ? Math.round((1 - g.price / g.orig_price) * 100) : 0;
      return { img: g.image_url || '', dday: ggDday(g), brand: g.brand || '', title: g.title, descr: g.descr || '', price: g.price == null ? null : { off, now: ggWon(g.price), orig: ggWon(g.orig_price) } }; });
    return openReactSheet('gonggu', { key: 'gg' + Date.now(), items, start }, { view: i => ggTrackLater(L[i].id, 'view', 'story'), buy: i => ggOpenLink(L[i], 'story'), opened: () => renderStories() });
  }
}

function renderAlbum() {
  const box = $('#feed');
  S.albumFilter ||= 'all';S.albumView ||= (LS.get('jia_albumview', 'feed'));
  renderFilter();renderStories();
  renderAlbumBar();
  const feedView = S.albumView !== 'grid';
  let list = S.posts.filter(matchFilter);
  list = feedView
    ? [...list].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))                                   // 피드=게시순
    : [...list].sort((a, b) => (b.taken_on || '').localeCompare(a.taken_on || '') || (b.created_at || '').localeCompare(a.created_at || ''));  // 앨범=날짜순
  if (!list.length && !S.postsHasMore) {
    const emptyHtml = `<div class="big">📷</div>
      ${S.albumFilter === 'daily' ? '아직 #일상 게시물이 없어요.' : S.albumFilter === 'baby' ? `아직 ${esc(CAT.baby.tag())} 게시물이 없어요.` : '아직 게시물이 없어요.'}<br>오른쪽 아래 ＋ 버튼으로 사진이나 영상을 올려보세요!`;
    GiaReact.renderFeed(box, { view: S.albumView === 'grid' ? 'grid' : 'feed', empty: S.albumFilter === 'daily' ? '아직 #일상 게시물이 없어요.' : S.albumFilter === 'baby' ? `아직 ${CAT.baby.tag()} 게시물이 없어요.` : '아직 게시물이 없어요.', groups: [] }, feedActions);return;
  }
  const pdate = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const gkey = p => feedView ? pdate(p.created_at) : p.taken_on;   // 피드=게시일 헤더, 앨범=촬영일 헤더
  const groups = [];
  for (const p of list) {
    const k = gkey(p);
    const g = groups[groups.length - 1];
    if (g && g.k === k) g.items.push(p); else groups.push({ k, items: [p] });
  }
  GiaReact.renderFeed(box, feedModel(groups, S.albumView === 'grid' ? 'grid' : 'feed'), feedActions);   // 더 불러오기·영상 재생·링크 미리보기는 Feed.jsx가
  return;
}
function openDateGallery(date, idx) {
  // 날짜 구분 없이 앨범 전체를 이어서 → 그 날짜 다 봐도 다음 날짜로 계속 넘어감
  const list = S.posts.filter(matchFilter);
  const items = []; let offset = 0, acc = 0, hit = false;
  for (const p of list) { if (p.taken_on === date) { hit = true; } if (!hit) acc += p.post_photos.length;
    [...p.post_photos].sort((a, b) => a.sort - b.sort).forEach((ph, i) => items.push({ src: urlOf(ph.path), video: isVid(ph), poster: ph.poster ? urlOf(ph.poster) : '', name: 'gia_' + (p.taken_on || ''), date: p.taken_on, post: p.id, pidx: i })); }
  offset = acc;
  if (items.length) openViewer(items, { idx: Math.max(0, Math.min(items.length - 1, offset + (idx || 0))) });
}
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
function addAction() {
  const t = S.tab;
  if (t === 'chat') {
    if (S.chatView !== 'room') return { icon: 'msg', title: '새 메시지 · 단체방 만들기', run: openNewChat };
    return S.room === 'family' && !isParent() ? null : { icon: 'inv', title: '대화상대 초대', run: () => inviteToRoom(S.room) };
  }
  if (t === 'cal') {
    if (S.calView === 'health') return { icon: 'plus', title: '건강기록 추가', run: () => openHealthAdd() };
    return { icon: 'cal', title: '일정 추가', run: () => openEventForm({ date: S.calSel }) };
  }
  if (t === 'today') return isParent() ? { icon: 'log', title: '기록 추가', run: openLogPicker } : null;
  if (t === 'feed') return canFeed() ? { icon: 'log', title: '수유 기록', run: openFeedPicker } : null;
  return { icon: 'plus', title: '사진·영상 올리기', run: () => openNewPost() };
}
function updateAddBtn() {
  return renderTopRight();
}
// 기록 추가: 종류 고르기
function openLogPicker() {
  return openReactSheet('logPicker', { key: 'lp', kinds: kindsM() }, { pick: k => { closeModal(); setTimeout(() => logModal({ kind: k }), 60); } });
}
// 수유 기록: 모유는 타이머로, 나머지는 바로 입력
function openFeedPicker() {
  return openReactSheet('feedPicker', { key: 'fp' }, { pick: f => { closeModal();
    if (f === 'timer') { setTab('feed'); mainScroll({ sel: '#sideL', block: 'center' }); toast('왼쪽/오른쪽을 눌러 시작하세요'); return; }
    S.logDate = dkey(new Date()); setTimeout(() => logModal({ kind: f }), 60); } });
}

// 인스타처럼: 피드 영상이 화면에 들어오면 음소거 자동재생, 벗어나면 정지. 🔇 탭하면 소리
let _vidObs;

/* ===== 댓글: 답글(대댓글)·수정·삭제 ===== */
S.openReplies = new Set();
const isMyUid = uid => personOf(uid) === S.me.phone;
const cvisText = (max, side) => (max === 99 && !side) ? '👪 전체' : max === 0 ? '🔒 엄마·아빠' : '🔒 ' + visLabel(max, side);
// 댓글 기본 공개범위: 최근 쓴 설정 → 없으면 내가 속한 쪽(아빠쪽/엄마쪽), 부부·양쪽은 전체
function defaultCmtVis() {
  // 처음엔 양가 전체. 한 번 바꾸면 그 뒤로는 본인이 고른 설정(범위·쪽)을 그대로 기억
  const m = LS.get('jia_cmt_vis', null);
  if (m !== null) return { max_chon: m, vis_side: LS.get('jia_cmt_vis_side', null) };
  return { max_chon: 99, vis_side: null };
}
const saveCmtVisDefault = (max, side) => { LS.set('jia_cmt_vis', max); LS.set('jia_cmt_vis_side', side || null); };
// React 댓글 공개범위 시트: 상한(원댓글·게시물)보다 넓은 선택지는 빼고 보여줌. 확인하면 ok(r)
function openCommentVisR({ max, side, isReply, ceil }, ok) {
  let range = VIS_RANGE, sideL = VIS_SIDE, mx = max, sd = side;
  if (ceil) { range = VIS_RANGE.filter(o => !(+o.v > ceil.max)); if (mx > ceil.max) mx = ceil.max; if (ceil.side) { sideL = VIS_SIDE.filter(([v]) => v === ceil.side); sd = ceil.side; } }
  return openReactSheet('commentVis', { key: 'cv' + Date.now(), isReply, max: mx, side: sd, visEnv: { range, side: sideL } }, { who: whoCanSee, ok: r => { ok(r); closeModal(); } });
}
function reactPollVoters(key, poll, votes) {
  const opts = poll.options.map(o => ({ text: o.text, people: [...new Map(votes.filter(v => v.option_id === o.id).map(v => [personOf(v.user_id), v.user_id])).values()].filter(u => S.members[u]).map(personM) }));
  openReactSheet('pollVoters', { key, q: poll.q, opts }, { profile: u => openProfile(u) }, true);
}
function openPollVoters(pid) {
  const p = S.posts.find(x => x.id === pid);if (!p || !p.poll) return;
  return reactPollVoters('p' + pid, p.poll, p.post_votes || []);
}
function openChatPollVoters(mid) {
  const m = S.allMsgs.find(x => x.id === mid);if (!m || !m.poll) return;
  return reactPollVoters('m' + mid, m.poll, m.msg_votes || []);
}
async function toggleChatVote(mid, optId) {
  const m = S.allMsgs.find(x => x.id === mid); if (!m || !m.poll) return;
  m.msg_votes = m.msg_votes || [];
  const myP = S.me.phone, mineRows = m.msg_votes.filter(v => personOf(v.user_id) === myP);
  const has = mineRows.some(v => v.option_id === optId);
  if (has) {
    m.msg_votes = m.msg_votes.filter(v => !(v.option_id === optId && personOf(v.user_id) === myP)); renderChat();
    await sb.from('msg_votes').delete().eq('message_id', mid).eq('option_id', optId).eq('user_id', S.me.user_id); return;
  }
  if (!m.poll.multi && mineRows.length) {
    m.msg_votes = m.msg_votes.filter(v => personOf(v.user_id) !== myP);
    await sb.from('msg_votes').delete().eq('message_id', mid).eq('user_id', S.me.user_id);
  }
  m.msg_votes.push({ option_id: optId, user_id: S.me.user_id }); renderChat();
  const { error } = await sb.from('msg_votes').insert({ message_id: mid, option_id: optId });
  if (error) toast('투표 실패: ' + error.message);
}
function applyMsgVoteRT(payload) {
  const rec = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old; const mid = rec?.message_id;
  const m = mid && S.allMsgs.find(x => x.id === mid); if (!m) return;
  m.msg_votes = m.msg_votes || [];
  const same = v => v.option_id === rec.option_id && v.user_id === rec.user_id;
  if (payload.eventType === 'DELETE') m.msg_votes = m.msg_votes.filter(v => !same(v));
  else if (!m.msg_votes.some(same)) m.msg_votes.push({ option_id: rec.option_id, user_id: rec.user_id });
  renderChat();
}
async function loadMsgVotes() {
  const ids = S.allMsgs.filter(m => m.poll).map(m => m.id);
  const map = {};
  if (ids.length) { const { data } = await sb.from('msg_votes').select('message_id,option_id,user_id').in('message_id', ids);
    (data || []).forEach(v => (map[v.message_id] ||= []).push({ option_id: v.option_id, user_id: v.user_id })); }
  S.allMsgs.forEach(m => { if (m.poll) m.msg_votes = map[m.id] || []; });
}
/* ===== React 피드용 화면 모델: cardHTML과 같은 내용을 '데이터'로 만들어 React(web-react/src/Feed.jsx)에 넘김 ===== */
function cardModel(p) {
  const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort);
  const cmts = [...p.post_comments].filter(devCommentVis).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const name = nameOf(p.created_by);
  const f = photos[0]; const ar = f?.width && f?.height ? Math.min(1.91, Math.max(0.8, f.width / f.height)) : 0.8;
  const likeU = likeUids(p.post_likes); const likers = likeU.map(u => nameOf(u));
  const cat = p.category || 'baby';
  const capTags = captionTags(p.caption);
  const v = {
    id: p.id, createdBy: p.created_by, name, avUrl: avUrl(p.created_by) || '', time: fmtTime(p.created_at),
    badge: canEdit(p) && ((p.max_chon ?? 99) !== 99 || p.vis_side) ? (p.max_chon === -1 ? { cls: 'vb-all', text: '🔒 지정한 사람만' } : { cls: vbClass(p.vis_side), text: '🔒 ' + visShort(p.max_chon) }) : null,
    tags: [...(cat === 'baby' ? [{ c: 'baby', label: babyTagName() }] : []), ...(p.tags || []).slice(0, cat === 'baby' ? 1 : 2).map(t => ({ c: 't:' + t, label: t }))],
    slides: photos.map(ph => isVid(ph)
      ? { key: ph.path, video: true, src: urlOf(ph.path), poster: ph.poster ? urlOf(ph.poster) : '', dur: ph.duration ? clock(ph.duration) : '' }
      : { key: ph.path, src: dispUrl(ph.path, 800), fallback: urlOf(ph.path) }),
    ar, caption: p.caption || '', linkUrl: firstUrlOf(p.caption) || '', babyTag: babyTagName(),
    poll: pollModel(p),
    liked: iLiked(p.post_likes), likeN: likeU.length, cmtN: (p._cmtLoaded ? cmts.length : p._cmtN) || 0,
    likersText: likers.length ? `${likers[0]}님${likers.length > 1 ? ` 외 ${likers.length - 1}명` : ''}이 좋아합니다` : '',
    extraTags: (p.tags || []).filter(t => !capTags.includes(t)),
  };
  v.sig = JSON.stringify(v);   // 내용이 같으면 React가 이 카드를 다시 그리지 않음
  return v;
}
function pollModel(p) {   // pollHTML과 같은 계산을 데이터로
  if (!p.poll || !Array.isArray(p.poll.options)) return null;
  const votes = p.post_votes || [];
  const mine = new Set(votes.filter(v => personOf(v.user_id) === S.me.phone).map(v => v.option_id));
  const perOpt = {}; p.poll.options.forEach(o => perOpt[o.id] = new Set());
  votes.forEach(v => perOpt[v.option_id] && perOpt[v.option_id].add(personOf(v.user_id)));
  const total = new Set(votes.map(v => personOf(v.user_id))).size;
  return { q: p.poll.q, multi: !!p.poll.multi, total, seeRes: mine.size > 0,
    options: p.poll.options.map(o => { const c = perOpt[o.id].size; return { id: o.id, text: o.text, c, pct: total ? Math.round(c / total * 100) : 0, voted: mine.has(o.id) }; }) };
}
let _reactEnv = null;
function reactEnv() {
  return _reactEnv ||= { urlRe: URL_RE, toHref, isBabyTag, icons: { heart: SVG.heart, cmt: SVG.cmt, send: SVG.send, share2: SVG.share2, heartFill: SVG.heartFill } };
}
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
function feedSlotModel(i) {   // feedSlotHTML과 같은 규칙(공구 우선 → 쿠팡), 노출 집계·첫 자리 1회 고정도 동일
  const L = S.gg || [];
  if (L.length) { const idx = (i - 1) % L.length, g = L[idx]; ggTrackLater(g.id, 'view', 'feed');
    const off = g.price != null && g.orig_price && g.orig_price > g.price ? Math.round((1 - g.price / g.orig_price) * 100) : 0;
    return { kind: 'gg', idx, dday: ggDday(g), image: g.image_url || '', brand: g.brand || '', title: g.title, descr: g.descr || '',
      price: g.price == null ? null : { off, won: ggWon(g.price), orig: off ? ggWon(g.orig_price) : '' } }; }
  const C = S.cp || []; if (!C.length) return null;
  const idx = (i - 1) % C.length, g = C[idx]; ggTrackLater(g.id, 'view', 'feed');
  if (g.id === S.cpPin) { S.cpPin = null; const sn = (LS.get('jia_cp_pin') || '').split(',').filter(Boolean); sn.push(g.id); LS.set('jia_cp_pin', sn.slice(-50).join(',')); }
  return { kind: 'cp', idx, title: g.title, descr: g.descr || '', won: g.price != null ? ggWon(g.price) : '', orig: g.price != null && g.orig_price && g.orig_price > g.price ? ggWon(g.orig_price) : '',
    image: g.image_url || '', notice: CP_NOTICE };
}
function feedModel(groups, view) {
  const out = { view, hasMore: !!S.postsHasMore, groups: [], env: reactEnv(), focus: FEED_FOCUS };
  let cc = 0;
  for (const g of groups) {
    const n = ageDays(g.k), G = { k: g.k, label: fmtDate(g.k), age: n != null && n >= 0 ? ageLabel(n) : '' };
    if (view === 'grid') {
      let pi = 0; G.cells = [];
      g.items.forEach(p => { const phs = [...p.post_photos].sort((a, b) => a.sort - b.sort);
        if (phs.length) phs.forEach(ph => {
          if (isVid(ph)) G.cells.push({ key: ph.path, kind: 'video', date: g.k, i: pi++, poster: ph.poster ? urlOf(ph.poster) : '', src: urlOf(ph.path) || '' });
          else G.cells.push({ key: ph.path, kind: 'image', date: g.k, i: pi++, src: dispUrl(ph.path, 800), fallback: urlOf(ph.path) }); });
        else G.cells.push({ key: 't-' + p.id, kind: 'text', pid: p.id, text: (p.caption || '').slice(0, 80) }); });
    } else {
      G.items = [];
      g.items.forEach(p => {
        G.items.push({ v: cardModel(p) }); cc++;
        if (FEED_SLOT_EVERY > 0 && cc % FEED_SLOT_EVERY === 0) { const ad = feedSlotModel(cc / FEED_SLOT_EVERY); if (ad) G.items.push({ slot: cc / FEED_SLOT_EVERY, ad }); }
      });
    }
    out.groups.push(G);
  }
  return out;
}
function rerenderCard(id) {
  const p = S.posts.find(x => x.id === id);const el = $(`.card[data-id="${id}"]`);
  if (!p || !el) return;
  {
    const car = el.querySelector('.car'), sc = car ? car.scrollLeft : 0;
    renderAlbum();
    const car2 = $(`.card[data-id="${id}"] .car`); if (car2 && car2.scrollLeft !== sc) car2.scrollLeft = sc;
    if (_cmtSheetPid === id) renderCmtSheet();
    return;
  }
}
// 실시간 좋아요/댓글: 전체 리로드 대신 해당 게시물만 증분 업데이트 (동시접속 많아도 가벼움)
const findPost = pid => (S.postsRaw || []).find(x => x.id === pid) || S.posts.find(x => x.id === pid);
// 댓글 지연 로드: 클릭 시 그 게시물 댓글만 불러오기
async function loadPostComments(pid) {
  const p = findPost(pid); if (!p) return;
  if (p._cmtLoaded) return;
  if (p._cmtLoading) return; p._cmtLoading = true;
  try {
    const { data } = await sb.from('post_comments').select('*').eq('post_id', pid).order('created_at');
    p.post_comments = data || []; p._cmtLoaded = true; p._cmtN = p.post_comments.length;
  } catch (_) {} finally { p._cmtLoading = false; }
  rerenderCard(pid);
}
function applyLikeRT(payload) {
  const rec = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old; const pid = rec?.post_id;
  const post = pid && findPost(pid); if (!post) return;
  post.post_likes = post.post_likes || [];
  if (payload.eventType === 'DELETE') post.post_likes = post.post_likes.filter(l => l.user_id !== rec.user_id);
  else if (!post.post_likes.some(l => l.user_id === rec.user_id)) post.post_likes.push({ user_id: rec.user_id });
  rerenderCard(pid);
}
function applyCommentRT(payload) {
  const rec = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old; const pid = rec?.post_id;
  const post = pid && findPost(pid); if (!post) return;
  if (!post._cmtLoaded) {   // 아직 안 펼친 글: 개수만 갱신
    if (payload.eventType === 'DELETE') post._cmtN = Math.max(0, (post._cmtN || 0) - 1);
    else if (payload.eventType === 'INSERT') post._cmtN = (post._cmtN || 0) + 1;
    rerenderCard(pid); return;
  }
  post.post_comments = post.post_comments || [];
  if (payload.eventType === 'DELETE') post.post_comments = post.post_comments.filter(c => c.id !== rec.id);
  else {
    // 내가 방금 올린 낙관적 임시댓글의 에코면 무시(중복 방지) — 서버 응답이 임시댓글을 교체함
    if (post.post_comments.some(c => c._pending && c.body === rec.body && (c.parent_id || null) === (rec.parent_id || null) && c.created_by === rec.created_by)) return;
    const ex = post.post_comments.find(c => c.id === rec.id); if (ex) Object.assign(ex, rec); else post.post_comments.push(rec);
  }
  rerenderCard(pid);
}
function applyVoteRT(payload) {
  const rec = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old; const pid = rec?.post_id;
  const post = pid && findPost(pid); if (!post) return;
  post.post_votes = post.post_votes || [];
  const same = v => v.option_id === rec.option_id && v.user_id === rec.user_id;
  if (payload.eventType === 'DELETE') post.post_votes = post.post_votes.filter(v => !same(v));
  else if (!post.post_votes.some(same)) post.post_votes.push({ option_id: rec.option_id, user_id: rec.user_id });
  rerenderCard(pid);
}
async function toggleVote(pid, optId) {
  const p = S.posts.find(x => x.id === pid); if (!p || !p.poll) return;
  p.post_votes = p.post_votes || [];
  const myP = S.me.phone, mineRows = p.post_votes.filter(v => personOf(v.user_id) === myP);
  const has = mineRows.some(v => v.option_id === optId);
  if (has) {   // 투표 취소
    p.post_votes = p.post_votes.filter(v => !(v.option_id === optId && personOf(v.user_id) === myP)); rerenderCard(pid);
    await sb.from('post_votes').delete().eq('post_id', pid).eq('option_id', optId).eq('user_id', S.me.user_id); return;
  }
  if (!p.poll.multi && mineRows.length) {   // 단일 선택: 기존 표 제거
    p.post_votes = p.post_votes.filter(v => personOf(v.user_id) !== myP);
    await sb.from('post_votes').delete().eq('post_id', pid).eq('user_id', S.me.user_id);
  }
  p.post_votes.push({ option_id: optId, user_id: S.me.user_id }); rerenderCard(pid);
  const { error } = await sb.from('post_votes').insert({ post_id: pid, option_id: optId });
  if (error) toast('투표 실패: ' + error.message);
}

async function toggleLike(id, forceOn = false) {
  if (roGuard()) return;
  const p = S.posts.find(x => x.id === id); if (!p) return;
  const liked = iLiked(p.post_likes);   // 내 다른 기기에서 눌렀어도 '누름'으로 인식 → 중복 방지
  if (liked && forceOn) return;
  if (liked) { p.post_likes = p.post_likes.filter(l => personOf(l.user_id) !== S.me.phone); rerenderCard(id);
    await sb.from('post_likes').delete().eq('post_id', id).eq('user_id', S.me.user_id); }
  else { p.post_likes.push({ user_id: S.me.user_id }); rerenderCard(id);
    await sb.from('post_likes').insert({ post_id: id }); }
}

/* ===== 댓글 바텀시트 (인스타식: 올라와서 댓글 보고 맨 아래서 입력) ===== */
let _cmtSheetPid = null;
let _cmtVVfit = null;
/* ===== React 댓글 시트 (web-react/src/Comments.jsx) ===== */
let _cmtRev = 0;
const cmtBadge = (max, side) => max === -1 ? { cls: 'vb-all', text: '🔐 나만' } : { cls: vbClass(side), text: '🔒 ' + visShort(max) };
function cmtModel(pid) {
  const p = S.posts.find(x => x.id === pid); if (!p) return null;
  const all = [...(p.post_comments || [])].filter(devCommentVis).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const ids = new Set(all.map(c => c.id));
  const one = c => { const mine = isMyUid(c.created_by) || isGod(), restricted = (c.max_chon ?? 99) !== 99 || c.vis_side;
    return { id: c.id, author: personM(c.created_by), body: c.body, ago: shortAgo(c.created_at), edited: !!c.edited_at,
      badge: restricted && (mine || isParent() || isGod()) ? cmtBadge(c.max_chon, c.vis_side) : null, mine, canDel: mine || isParent(), max: c.max_chon ?? 99, side: c.vis_side || null }; };
  const comments = all.filter(c => !c.parent_id || !ids.has(c.parent_id)).map(c => { const rs = all.filter(x => x.parent_id === c.id);
    return { ...one(c), replies: rs.map(one), open: rs.length <= 2 || S.openReplies.has(c.id) }; });
  const dcv = defaultCmtVis();
  return { key: pid, pid, rev: ++_cmtRev, loaded: !!p._cmtLoaded, comments, env: reactEnv(), me: personM(S.me.user_id), defVis: { max: dcv.max_chon, side: dcv.vis_side || null } };
}
function cmtActions(pid) {
  const P = () => S.posts.find(x => x.id === pid);
  return {
    close: () => closeCmtSheet(),
    visText: (max, side) => cvisText(max, side || null),
    pickVis: o => new Promise(res => {   // 공개범위 시트: 확인하면 새 값, 그냥 닫으면 원래 값
      const cur = { max: o.max, side: o.side || null };
      openCommentVisR({ max: +(o.max ?? 99), side: o.side || null, isReply: !!o.reply, ceil: o.reply ? { max: +(o.reply.max ?? 99), side: o.reply.side || '' } : null },
        r => { cur.max = r.max_chon; cur.side = r.vis_side || null; });
      _modalThemeRestore = () => res({ max: +cur.max, side: cur.side || null }); }),
    replyInfo: cid => { const p = P(); const c = p && p.post_comments.find(x => x.id === cid); if (!c) return null;
      const top = c.parent_id && p.post_comments.some(x => x.id === c.parent_id) ? c.parent_id : c.id, nm = nameOf(c.created_by);
      const topC = p.post_comments.find(x => x.id === top) || c; S.openReplies.add(top);
      return { parent: top, name: nm, max: Math.min(c.max_chon ?? 99, topC.max_chon ?? 99), side: c.vis_side || topC.vis_side || null, prefill: isMyUid(c.created_by) ? '' : `@${nm} ` }; },
    toggleReplies: t => { S.openReplies.has(t) ? S.openReplies.delete(t) : S.openReplies.add(t); rerenderCard(pid); },
    submit: async ({ body, parent, max, side }) => {
      if (roGuard()) return false;
      let max_chon = max, vis_side = side || null;
      const p = P(); if (p && (p.max_chon ?? 99) >= 0) { max_chon = Math.min(max_chon, p.max_chon ?? 99); if (p.vis_side) vis_side = p.vis_side; }
      if (p && !p._cmtLoaded) await loadPostComments(pid);
      const tempId = 'tmp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      if (p) { p.post_comments = p.post_comments || []; p.post_comments.push({ id: tempId, post_id: pid, body, parent_id: parent, max_chon, vis_side, created_by: S.me.user_id, created_at: new Date().toISOString(), _pending: true }); }
      if (parent) S.openReplies.add(parent);
      rerenderCard(pid);
      const { data, error } = await sb.from('post_comments').insert({ post_id: pid, body, parent_id: parent, max_chon, vis_side }).select().single();
      if (error) { if (p) p.post_comments = (p.post_comments || []).filter(c => c.id !== tempId); rerenderCard(pid); toast('댓글 실패: ' + error.message); return false; }
      if (!parent) saveCmtVisDefault(max_chon, vis_side);
      if (p) { p.post_comments = (p.post_comments || []).filter(c => c.id !== tempId); if (!p.post_comments.some(c => c.id === data.id)) p.post_comments.push(data); }
      rerenderCard(pid); return true; },
    saveEdit: async (cid, body, max, side) => { const p = P(), c = p && p.post_comments.find(x => x.id === cid); if (!c) return false;
      let max_chon = max, vis_side = side || null; const edited_at = new Date().toISOString();
      if (c.parent_id) { const pc = p.post_comments.find(x => x.id === c.parent_id); if (pc) { max_chon = Math.min(max_chon, pc.max_chon ?? 99); if (pc.vis_side) vis_side = pc.vis_side; } }
      else if ((p.max_chon ?? 99) >= 0) { max_chon = Math.min(max_chon, p.max_chon ?? 99); if (p.vis_side) vis_side = p.vis_side; }
      const { error } = await sb.from('post_comments').update({ body, max_chon, vis_side, edited_at }).eq('id', c.id);
      if (error) { toast('수정 실패: ' + error.message); return false; }
      saveCmtVisDefault(max_chon, vis_side); Object.assign(c, { body, max_chon, vis_side, edited_at }); rerenderCard(pid); toast('댓글을 수정했어요'); return true; },
    del: async cid => { const p = P(), c = p && p.post_comments.find(x => x.id === cid); if (!c) return;
      const n = p.post_comments.filter(x => x.parent_id === c.id).length;
      if (!confirm(n ? `이 댓글과 답글 ${n}개를 삭제할까요?` : '이 댓글을 삭제할까요?')) return;
      const { error } = await sb.from('post_comments').delete().eq('id', c.id); if (error) return toast('삭제 실패: ' + error.message);
      p.post_comments = p.post_comments.filter(x => x.id !== c.id && x.parent_id !== c.id); rerenderCard(pid); toast('삭제했어요'); },
  };
}
function openPostComments(pid) {
  const p = S.posts.find(x => x.id === pid);if (!p) return;
  closeCmtSheet();
  _cmtSheetPid = pid;
  // 그릇·올라오는 효과는 main.jsx Layers가, 키보드 맞추기는 Comments.jsx가
  LY.cmt.push({ key: 'c' + (++_lyN), pid, kind: 'comments', m: cmtModel(pid), act: cmtActions(pid) });renderLayers();
  loadPostComments(pid).then(() => renderCmtSheet());
  return;
}
function renderCmtSheet() {
  { const it = LY.cmt.find(x => !x.closing); if (!it || !_cmtSheetPid) return; const mdl = cmtModel(_cmtSheetPid); if (mdl) { it.m = mdl; renderLayers(); } return; }
}
function closeCmtSheet() {
  { _cmtSheetPid = null; const it = LY.cmt.find(x => !x.closing); if (!it) return;   // 내려가는 효과 뒤 없앰
    it.closing = true; renderLayers(); setTimeout(() => { LY.cmt = LY.cmt.filter(x => x !== it); renderLayers(); }, 220); return; }
}


/* ===== 게시물 수정·삭제 (인스타식: ⋯ → 수정 / 삭제) ===== */
const personM = uid => ({ uid, url: avUrl(uid) || '', name: nameOf(uid) });   // React 시트의 사람 한 줄
function openPostMenu(id) {
  const p0 = S.posts.find(x => x.id === id);if (!p0) return;
  // 메뉴는 "내 글이냐"로만 판단: 내 글=수정/삭제, 남의 글=신고/차단(+부모는 관리 삭제)
  const mine = p0.created_by === S.me.user_id || (S.members[p0.created_by]?.phone && S.members[p0.created_by].phone === S.me.phone);
  const mod = !mine && isParent();
  { const ap = S.members[p0.created_by]; const ph = ap?.phone, nk = ap?.nickname || '작성자';
    return openReactSheet('postMenu', { mine, mod }, { edit: () => openPostEdit(id), del: () => deletePost(id), report: () => reportContent('post', id, ph, '이 게시물'), block: () => toggleBlock(ph, nk) }); }
}
// 파일 지우기: 다른 게시물·메시지·스토리가 같이 쓰는 파일은 남김
// (게시물 공유·스토리 답장 메시지는 원본 사진 파일을 그대로 가리켜서, 무조건 지우면 원본이 깨짐)
async function removeUnshared(paths) {
  paths = [...new Set((paths || []).filter(Boolean))]; if (!paths.length) return;
  try {
    // 서버가 공개범위와 상관없이 전체에서 확인 (내가 못 보는 글이 쓰는 파일도 지키기)
    const { data: inUse, error } = await sb.rpc('paths_in_use', { p_paths: paths }); if (error) throw error;
    const used = new Set(inUse || []);
    const gone = paths.filter(p => !used.has(p));
    if (gone.length) await sb.storage.from('photos').remove(gone);
  } catch (e) { console.warn('removeUnshared', e); }   // 확인이 안 되면 지우지 않음(안전 쪽)
}
async function deletePost(id) {
  const p0 = S.posts.find(x => x.id === id); if (!p0) return;
  if (!confirm(`이 게시물을 삭제할까요?\n사진·영상 ${p0.post_photos.length}개와 댓글·하트도 함께 삭제되고 되돌릴 수 없어요.`)) return;
  const { error } = await sb.from('posts').delete().eq('id', id);
  if (error) return toast('삭제 실패: ' + error.message);
  removeUnshared(p0.post_photos.flatMap(ph => [ph.path, ph.poster]));
  S.posts = S.posts.filter(x => x.id !== id); renderAlbum(); closeModal(); toast('게시물을 삭제했어요');
}
function openPostEdit(id) {
  const p0 = S.posts.find(x => x.id === id);if (!p0) return;
  const photos = [...p0.post_photos].sort((a, b) => a.sort - b.sort);
  const removed = new Set();
  let addFiles = [];
  return openReactSheet('postEdit', { key: 'pe' + id, photos: photos.map(ph => ({ id: ph.id, thumb: thumbOf(ph), vid: isVid(ph) })), date: p0.taken_on, today: dkey(new Date()),
    caption: p0.caption || '', baby: (p0.category || 'baby') === 'baby', tags: p0.tags || [], tagEnv: reactTagEnv(), visEnv: VIS_ENV, maxVideoMB: MAX_VIDEO_MB,
    vis: { max: p0.max_chon ?? 99, side: p0.vis_side, peopleSel: (p0.allow_phones || []).length > 0 }, allow: p0.allow_phones || [], people: pickPeople(), poll: p0.poll, hadVotes: (p0.post_votes || []).length > 0 }, {
    toast, who: whoCanSee, editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => ok(editedFile(blob)))), trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => ok(nf || null))),
    editExisting: pid => new Promise(async ok => { const ph = photos.find(p => p.id === pid); if (!ph) return ok(null);
      if (isVid(ph)) openVideoTrimmer(async () => { const { data, error } = await sb.storage.from('photos').download(ph.path);
        if (error || !data) throw error || new Error('no data'); return new File([data], 'v.mp4', { type: data.type || 'video/mp4' }); }, nf => ok(nf || null));
      else { toast('사진 불러오는 중…'); const { data, error } = await sb.storage.from('photos').download(ph.path);
        if (error || !data) { toast('사진을 불러오지 못했어요'); return ok(null); } openPhotoEditor(data, blob => ok(editedFile(blob))); } }),
    save: async (d, setBtn) => {
      const { caption, taken_on, poll, category, tags } = d, removed = new Set(d.removed), addFiles = d.addFiles, hadVotes = (p0.post_votes || []).length > 0;
      const max_chon = d.vis.people ? -1 : d.vis.max_chon, vis_side = d.vis.people ? null : d.vis.vis_side, allow_phones = d.vis.people ? d.allow : [];
      try {
        const { error } = await sb.from('posts').update({ caption, taken_on, max_chon, vis_side, allow_phones, category, tags, poll }).eq('id', id);
        if (error) throw error;
        if (!poll && hadVotes) await sb.from('post_votes').delete().eq('post_id', id);
        if (removed.size) {
          const gone = photos.filter(ph => removed.has(ph.id));
          const { error: e2 } = await sb.from('post_photos').delete().in('id', [...removed]);
          if (e2) toast('사진 빼기 실패: ' + e2.message);
          else { removeUnshared(gone.flatMap(ph => [ph.path, ph.poster])); p0.post_photos = p0.post_photos.filter(ph => !removed.has(ph.id)); }
        }
        if (addFiles.length) {
          const dir = `${S.me.user_id}/${taken_on}`;
          let sort = photos.reduce((m, ph) => Math.max(m, ph.sort), -1) + 1;
          const newRows = [];
          for (let i = 0; i < addFiles.length; i++) {
            const f = addFiles[i];
            if (f.type.startsWith('video/')) {
              setBtn(`영상 올리는 중... ${i + 1}/${addFiles.length}`);
              const meta = await videoPoster(f);
              const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
              const vid = crypto.randomUUID(), path = `${dir}/${vid}.${ext}`;
              await uploadResumable(path, f, f.type || 'video/mp4', (a, t) => setBtn(`영상 ${i + 1}/${addFiles.length} · ${Math.floor(a / t * 100)}%`));
              let poster = null;
              if (meta.blob) { poster = `${dir}/${vid}-poster.jpg`; const { error: pe } = await sb.storage.from('photos').upload(poster, meta.blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (pe) poster = null; }
              newRows.push({ post_id: id, path, poster, kind: 'video', width: meta.w, height: meta.h, duration: meta.duration, sort: sort++ });
            } else {
              setBtn(`사진 올리는 중... ${i + 1}/${addFiles.length}`);
              const { blob, w, h } = await compress(f);
              const path = `${dir}/${crypto.randomUUID()}.jpg`;
              const { error: ue } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (ue) throw ue;
              newRows.push({ post_id: id, path, kind: 'image', width: w, height: h, sort: sort++ });
            }
          }
          const { error: ie } = await sb.from('post_photos').insert(newRows); if (ie) throw ie;
        }
      } catch (err) { return '수정 실패: ' + String(err.message || err); }
      Object.assign(p0, { caption, taken_on, max_chon, vis_side, allow_phones, category, tags, poll });
      if (!poll) p0.post_votes = [];
      closeModal(); toast('게시물을 수정했어요');
      if (addFiles.length) await loadPosts();
      else { S.posts.sort((a, b) => b.taken_on.localeCompare(a.taken_on) || b.created_at.localeCompare(a.created_at)); renderAlbum(); }
      setTimeout(() => focusCard(id, 'center', 0), 100);
      return null; } });
}
/* =========================================================
 *  사진 편집기 (자르기·회전·이모지·스티커·도형·펜·글자)
 *  src: Blob|File 또는 이미지 URL,  onSave(blob)
 * ========================================================= */
const PED_EMOJI = ['❤️','😍','🥰','😘','😊','🤣','👶','🍼','🎀','⭐','✨','🌸','🌟','🎉','🥳','👍','💕','💖','🔥','🌈','🦄','🐥','🐰','🧸','🍭','👑','💯','😭','🥹','🫶'];
const PED_COLORS = ['#ff4f8b','#ffffff','#111111','#ffd23f','#4fc7be','#5b9dff','#9b7bff','#ff7a45','#2ecc71'];
const PED_FILTERS = [['원본','none'],['밝게','brightness(1.15)'],['따뜻','sepia(.25) saturate(1.3) brightness(1.05)'],['쿨톤','saturate(1.1) hue-rotate(-12deg) brightness(1.04) contrast(1.05)'],['선명','contrast(1.25) saturate(1.3)'],['뽀샤시','brightness(1.12) contrast(.95) saturate(1.08)'],['빈티지','sepia(.4) contrast(.9) brightness(1.05) saturate(1.2)'],['흑백','grayscale(1) contrast(1.08)'],['모노','grayscale(1) contrast(1.3) brightness(1.05)']];
function openPhotoEditor(src, onSave) {
  const img = new Image(); img.crossOrigin = 'anonymous';
  const objUrl = typeof src === 'string' ? null : URL.createObjectURL(src);
  img.onload = () => (buildReact());
  img.onerror = () => { toast('사진을 불러오지 못했어요'); if (objUrl) URL.revokeObjectURL(objUrl); };
  img.src = typeof src === 'string' ? src : objUrl;

  // React 편집기 (web-react/src/PhotoEditor.jsx)
  function buildReact() {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
    if (objUrl) URL.revokeObjectURL(objUrl);
    const stickers = Array.from({ length: STK_N }, (_, i) => 'stickers/' + String(i + 1).padStart(2, '0') + '.webp');
    const it = { key: 'p' + (++_lyN), kind: 'photoEditor', m: { key: 'pe', base: c, emoji: PED_EMOJI, colors: PED_COLORS, filters: PED_FILTERS, stickers },
      act: { toast, save: onSave, close: () => { LY.ped = LY.ped.filter(x => x !== it); renderLayers(); } } };
    LY.ped.push(it); renderLayers();   // 그릇(.ped)은 main.jsx Layers
  }
  function build() {
    let baseC = document.createElement('canvas');
    baseC.width = img.naturalWidth; baseC.height = img.naturalHeight;
    baseC.getContext('2d').drawImage(img, 0, 0);
    if (objUrl) URL.revokeObjectURL(objUrl);
    const overlays = [];       // {el,type,content,color,fx,fy,fs,rot}
    let penPaths = [];         // {color,w,pts:[[fx,fy]...]}
    let curColor = PED_COLORS[0], mode = null, sel = null, curFilter = 'none';
    // 되돌리기(undo): 변경 직전 상태 스냅샷을 쌓고, 버튼으로 복원
    let undoStack = [], restoring = false;
    function snapshot() {
      return { base: baseC, filter: curFilter,
        overlays: overlays.map(o => ({ type: o.type, content: o.content, color: o.color, fx: o.fx, fy: o.fy, fs: o.fs, rot: o.rot, fw: o.fw, fh: o.fh })),
        pen: penPaths.map(p => ({ color: p.color, w: p.w, pts: p.pts.map(pt => pt.slice()) })) };
    }
    function updateUndo() { const u = root && root.querySelector('.undo'); if (u) u.disabled = !undoStack.length; }
    function pushUndo() { if (restoring) return; undoStack.push(snapshot()); if (undoStack.length > 30) undoStack.shift(); updateUndo(); }
    function restoreSnap(s) {
      restoring = true;
      overlays.slice().forEach(o => o.el.remove()); overlays.length = 0; sel = null;
      baseC = s.base; curFilter = s.filter;
      penPaths = s.pen.map(p => ({ color: p.color, w: p.w, pts: p.pts.map(pt => pt.slice()) }));
      s.overlays.forEach(od => { const o = addOverlay(od.type, od.content, od.color);
        o.fx = od.fx; o.fy = od.fy; o.fs = od.fs; o.rot = od.rot; if (od.fw != null) { o.fw = od.fw; o.fh = od.fh; } });
      overlays.forEach(x => x.el.classList.remove('sel')); sel = null;
      restoring = false; fitStage();
    }

    const root = document.createElement('div'); root.className = 'ped';
    root.innerHTML =
      '<div class="ped-top"><button class="x">취소</button><b>사진 꾸미기</b><div class="ped-top-r"><button class="undo" disabled>↶ 되돌리기</button><button class="save">저장</button></div></div>' +
      '<div class="ped-wrap"><div class="pe-stage"><img class="pe-base" alt=""><canvas class="pe-pen"></canvas></div></div>' +
      '<div class="ped-pal hidden" id="pedPal"></div>' +
      '<div class="ped-sw hidden" id="pedSw"></div>' +
      '<div class="ped-crop-bar hidden" id="pedCrop"><button class="cc">취소</button><button class="ap">적용</button></div>' +
      '<div class="ped-tools">' +
        '<button data-t="filter"><span>🎨</span>필터</button>' +
        '<button data-t="crop"><span>✂️</span>자르기</button>' +
        '<button data-t="rotate"><span>🔄</span>회전</button>' +
        '<button data-t="emoji"><span>😊</span>이모지</button>' +
        '<button data-t="sticker"><span>🧷</span>스티커</button>' +
        '<button data-t="shape"><span>⬜</span>도형</button>' +
        '<button data-t="pen"><span>✏️</span>펜</button>' +
        '<button data-t="text"><span>🔤</span>글자</button></div>' +
      '<div class="ped-input hidden"><div class="ped-input-box"><textarea class="ped-ta" rows="2" placeholder="넣을 글자를 입력하세요" autocomplete="off"></textarea><div class="pi-btns"><button type="button" class="pi-cancel">취소</button><button type="button" class="pi-ok">확인</button></div></div></div>';
    document.body.appendChild(root);
    const q = s => root.querySelector(s);
    const stage = q('.pe-stage'), baseImg = q('.pe-base'), pen = q('.pe-pen'), pctx = pen.getContext('2d');
    const palBox = q('#pedPal'), swBox = q('#pedSw');

    function fitStage() {
      const wrap = q('.ped-wrap'), maxW = wrap.clientWidth - 20, maxH = wrap.clientHeight - 20;
      const ar = baseC.width / baseC.height;
      let w = maxW, h = w / ar; if (h > maxH) { h = maxH; w = h * ar; }
      stage.style.width = Math.round(w) + 'px'; stage.style.height = Math.round(h) + 'px';
      baseImg.src = baseC.toDataURL('image/jpeg', 0.95); baseImg.style.filter = curFilter;
      pen.width = Math.round(w); pen.height = Math.round(h);
      drawPen(); overlays.forEach(positionOv);
    }
    function drawPen() {
      pctx.clearRect(0, 0, pen.width, pen.height);
      penPaths.forEach(p => { pctx.strokeStyle = p.color; pctx.lineWidth = Math.max(1, p.w * pen.width); pctx.lineCap = 'round'; pctx.lineJoin = 'round';
        pctx.beginPath(); p.pts.forEach((pt, i) => { const x = pt[0] * pen.width, y = pt[1] * pen.height; i ? pctx.lineTo(x, y) : pctx.moveTo(x, y); }); pctx.stroke(); });
    }
    function positionOv(o) {
      const w = stage.clientWidth, h = stage.clientHeight, size = o.fs * w;
      o.el.style.left = (o.fx * w) + 'px'; o.el.style.top = (o.fy * h) + 'px';
      if (o.content === 'frect') { o.el.style.width = Math.max(2, o.fw * w) + 'px'; o.el.style.height = Math.max(2, o.fh * h) + 'px'; }
      else if (o.type === 'sticker' || o.type === 'shape') { o.el.style.width = size + 'px'; o.el.style.height = size + 'px'; }
      else o.el.style.fontSize = size + 'px';
      o.el.style.transform = `translate(-50%,-50%) rotate(${o.rot}deg)`;
    }
    function select(o) { sel = o; overlays.forEach(x => x.el.classList.toggle('sel', x === o)); }
    // 글자 입력: Capacitor에서 prompt()가 불안정해 앱 내부 입력창 사용
    function pedText(initial, cb) {
      const box = q('.ped-input'), ta = q('.ped-ta'), ok = q('.pi-ok'), cancel = q('.pi-cancel');
      ta.value = initial || ''; box.classList.remove('hidden');
      setTimeout(() => { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (_) {} }, 60);
      const done = v => { box.classList.add('hidden'); ok.onclick = null; cancel.onclick = null; ta.onkeydown = null; cb(v); };
      ok.onclick = () => done(ta.value.trim() || null);
      cancel.onclick = () => done(null);
      ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ok.onclick(); } };
    }
    function addOverlay(type, content, color) {
      const el = document.createElement('div'); el.className = 'pe-ov ' + type;
      if (type === 'sticker') { const im = document.createElement('img'); im.src = content; el.appendChild(im); }
      else if (type === 'shape') { el.classList.add('sh-' + content); el.style.color = color || curColor; }
      else { const sp = document.createElement('span'); sp.textContent = content; el.appendChild(sp); if (type === 'text') el.style.color = color || curColor; }
      const del = document.createElement('button'); del.className = 'pe-h del'; del.textContent = '✕';
      const rs = document.createElement('button'); rs.className = 'pe-h rs'; rs.textContent = '⤢';
      el.append(del, rs); stage.appendChild(el);
      const o = { el, type, content, color: color || curColor, fx: .5, fy: .42, fs: type === 'text' || type === 'emoji' ? .18 : .32, rot: 0 };
      if (content === 'frect') { o.fw = .3; o.fh = .2; }
      overlays.push(o); positionOv(o); select(o); bindOv(o, del, rs); return o;
    }
    function bindOv(o, del, rs) {
      del.onclick = e => { e.stopPropagation(); pushUndo(); o.el.remove(); overlays.splice(overlays.indexOf(o), 1); if (sel === o) sel = null; };
      const pt = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const fr = () => o.content === 'frect';
      const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      // 본체: 한 손가락=이동, 두 손가락=확대·회전 (카톡식)
      const ptrs = new Map(); let base = null, moved = false;
      const snap = () => {
        const a = [...ptrs.values()];
        base = { fx: o.fx, fy: o.fy, fs: o.fs, fw: o.fw, fh: o.fh, rot: o.rot };
        if (a.length >= 2) {
          base.cx = (a[0].x + a[1].x) / 2; base.cy = (a[0].y + a[1].y) / 2;
          base.dist = Math.max(8, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
          base.ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x);
        } else if (a.length === 1) { base.px = a[0].x; base.py = a[0].y; }
      };
      o.el.addEventListener('pointerdown', e => {
        if (mode === 'pen' || e.target === del || e.target === rs) return;
        e.preventDefault(); e.stopPropagation(); select(o);
        try { o.el.setPointerCapture(e.pointerId); } catch (_) {}
        ptrs.set(e.pointerId, pt(e)); moved = false; snap();
      });
      o.el.addEventListener('pointermove', e => {
        if (!ptrs.has(e.pointerId) || !base) return;
        ptrs.set(e.pointerId, pt(e));
        const W = stage.clientWidth, H = stage.clientHeight, a = [...ptrs.values()];
        if (!moved) { pushUndo(); moved = true; }
        if (a.length >= 2) {
          const cx = (a[0].x + a[1].x) / 2, cy = (a[0].y + a[1].y) / 2;
          const dist = Math.max(8, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
          const ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x);
          const f = dist / base.dist;
          o.fx = base.fx + (cx - base.cx) / W; o.fy = base.fy + (cy - base.cy) / H;
          if (fr()) { o.fw = cl(base.fw * f, .02, 2); o.fh = cl(base.fh * f, .02, 2); }
          else o.fs = cl(base.fs * f, .04, 2);
          o.rot = base.rot + (ang - base.ang) * 180 / Math.PI;
        } else {
          o.fx = base.fx + (a[0].x - base.px) / W; o.fy = base.fy + (a[0].y - base.py) / H;
        }
        positionOv(o);
      });
      const end = e => { ptrs.delete(e.pointerId); if (ptrs.size) snap(); else base = null; };
      o.el.addEventListener('pointerup', end);
      o.el.addEventListener('pointercancel', end);
      // 코너 핸들: 한 손가락 확대+회전 (상대값이라 예측 가능)
      rs.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation(); select(o);
        try { rs.setPointerCapture(e.pointerId); } catch (_) {}
        const cx = o.fx * stage.clientWidth, cy = o.fy * stage.clientHeight, p0 = pt(e);
        const d0 = Math.max(8, Math.hypot(p0.x - cx, p0.y - cy)), a0 = Math.atan2(p0.y - cy, p0.x - cx);
        const fs0 = o.fs, fw0 = o.fw, fh0 = o.fh, rot0 = o.rot; let mv0 = false;
        const mv = ev => { const c = pt(ev); if (!mv0) { pushUndo(); mv0 = true; }
          const f = Math.hypot(c.x - cx, c.y - cy) / d0, a = Math.atan2(c.y - cy, c.x - cx);
          if (fr()) { o.fw = cl(fw0 * f, .02, 2); o.fh = cl(fh0 * f, .02, 2); }
          else o.fs = cl(fs0 * f, .04, 2);
          o.rot = rot0 + (a - a0) * 180 / Math.PI; positionOv(o); };
        const up = () => { rs.removeEventListener('pointermove', mv); rs.removeEventListener('pointerup', up); };
        rs.addEventListener('pointermove', mv); rs.addEventListener('pointerup', up);
      });
    }
    // 팔레트/스와치 패널
    function hidePanels() { palBox.classList.add('hidden'); swBox.classList.add('hidden'); }
    function showSwatches(onPick) {
      swBox.innerHTML = PED_COLORS.map(c => `<button class="c ${c === curColor ? 'on' : ''}" style="background:${c}" data-c="${c}"></button>`).join('');
      swBox.classList.remove('hidden');
      swBox.querySelectorAll('.c').forEach(b => b.onclick = () => { curColor = b.dataset.c;
        swBox.querySelectorAll('.c').forEach(x => x.classList.toggle('on', x === b)); onPick && onPick(curColor); });
    }
    function setMode(m) { mode = m; stage.classList.toggle('penning', m === 'pen'); stage.classList.toggle('frecting', m === 'frect');
      root.querySelectorAll('.ped-tools button').forEach(b => b.classList.toggle('on', b.dataset.t === m || (m === 'frect' && b.dataset.t === 'shape'))); }

    // 펜 그리기
    let curPath = null;
    pen.addEventListener('pointerdown', e => { if (mode !== 'pen') return; e.preventDefault(); pen.setPointerCapture(e.pointerId); pushUndo();
      const r = pen.getBoundingClientRect(); curPath = { color: curColor, w: .012, pts: [[(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]] }; penPaths.push(curPath); });
    pen.addEventListener('pointermove', e => { if (mode !== 'pen' || !curPath) return; const r = pen.getBoundingClientRect();
      curPath.pts.push([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]); drawPen(); });
    pen.addEventListener('pointerup', () => { curPath = null; });

    // 자유 사각형: 이미지 위에 드래그해서 원하는 크기의 직사각형 그리기 (윈도우 캡처식)
    let frStart = null, frOv = null;
    pen.addEventListener('pointerdown', e => { if (mode !== 'frect') return; e.preventDefault(); e.stopPropagation(); pen.setPointerCapture(e.pointerId); pushUndo();
      const r = stage.getBoundingClientRect(); frStart = { x: e.clientX - r.left, y: e.clientY - r.top };
      frOv = addOverlay('shape', 'frect', curColor); frOv.fw = 0; frOv.fh = 0;
      frOv.fx = frStart.x / stage.clientWidth; frOv.fy = frStart.y / stage.clientHeight; positionOv(frOv); });
    pen.addEventListener('pointermove', e => { if (mode !== 'frect' || !frOv) return;
      const r = stage.getBoundingClientRect(), w = stage.clientWidth, h = stage.clientHeight;
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const x0 = Math.min(frStart.x, x), y0 = Math.min(frStart.y, y), ww = Math.abs(x - frStart.x), hh = Math.abs(y - frStart.y);
      frOv.fx = (x0 + ww / 2) / w; frOv.fy = (y0 + hh / 2) / h; frOv.fw = ww / w; frOv.fh = hh / h; positionOv(frOv); });
    pen.addEventListener('pointerup', () => { if (mode !== 'frect') return;
      if (frOv && (frOv.fw < .02 || frOv.fh < .02)) { frOv.el.remove(); overlays.splice(overlays.indexOf(frOv), 1); if (sel === frOv) sel = null; undoStack.pop(); updateUndo(); }
      else if (frOv) select(frOv);
      frOv = null; frStart = null; setMode(null); });

    // 툴바
    root.querySelectorAll('.ped-tools button').forEach(b => b.onclick = () => {
      const t = b.dataset.t; hidePanels(); if (t !== 'pen') setMode(null);
      if (t === 'rotate') { rotate90(); return; }
      if (t === 'crop') { startCrop(); return; }
      if (t === 'filter') { palBox.innerHTML = PED_FILTERS.map(([nm, fv]) => `<button data-f="${fv}" style="font-size:12px;width:auto;padding:0 14px;${fv === curFilter ? 'outline:2px solid var(--accent2)' : ''}">${nm}</button>`).join('');
        palBox.classList.remove('hidden'); palBox.querySelectorAll('button').forEach(x => x.onclick = () => { if (curFilter !== x.dataset.f) pushUndo(); curFilter = x.dataset.f; baseImg.style.filter = curFilter;
          palBox.querySelectorAll('button').forEach(y => y.style.outline = y === x ? '2px solid var(--accent2)' : ''); }); return; }
      if (t === 'emoji') { palBox.innerHTML = PED_EMOJI.map(e => `<button data-e="${e}">${e}</button>`).join(''); palBox.classList.remove('hidden');
        palBox.querySelectorAll('button').forEach(x => x.onclick = () => { pushUndo(); addOverlay('emoji', x.dataset.e); hidePanels(); }); return; }
      if (t === 'sticker') { let h = ''; for (let i = 1; i <= STK_N; i++) { const u = 'stickers/' + String(i).padStart(2, '0') + '.webp'; h += `<button data-s="${u}"><img src="${u}"></button>`; }
        palBox.innerHTML = h; palBox.classList.remove('hidden');
        palBox.querySelectorAll('button').forEach(x => x.onclick = () => { pushUndo(); addOverlay('sticker', x.dataset.s); hidePanels(); }); return; }
      if (t === 'shape') { palBox.innerHTML = [['draw','⬚ 그리기'],['rect','⬜'],['rectf','⬛'],['circle','⭕'],['circlef','⚫']].map(([k, e]) => `<button data-sh="${k}" ${k === 'draw' ? 'style="width:auto;padding:0 12px;font-size:13px"' : ''}>${e}</button>`).join('');
        palBox.classList.remove('hidden'); showSwatches(c => { if (sel && sel.type === 'shape') { sel.color = c; sel.el.style.color = c; } });
        palBox.querySelectorAll('button').forEach(x => x.onclick = () => { if (x.dataset.sh === 'draw') { setMode('frect'); hidePanels(); showSwatches(c => { if (sel && sel.content === 'frect') { sel.color = c; sel.el.style.color = c; } }); toast('이미지 위에 드래그해서 사각형을 그리세요'); } else { pushUndo(); addOverlay('shape', x.dataset.sh, curColor); } }); return; }
      if (t === 'text') { pedText('', txt => { if (txt) { pushUndo(); addOverlay('text', txt, curColor); showSwatches(c => { if (sel && sel.type === 'text') { sel.color = c; sel.el.style.color = c; } }); } }); return; }
      if (t === 'pen') { setMode(mode === 'pen' ? null : 'pen'); if (mode === 'pen') showSwatches(); return; }
    });

    function rotate90() { pushUndo(); const c = document.createElement('canvas'); c.width = baseC.height; c.height = baseC.width;
      const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(Math.PI / 2); x.drawImage(baseC, -baseC.width / 2, -baseC.height / 2);
      baseC = c;
      overlays.forEach(o => { const nx = 1 - o.fy, ny = o.fx; o.fx = nx; o.fy = ny; if (o.content === 'frect') { const t = o.fw; o.fw = o.fh; o.fh = t; } else o.rot += 90; });
      penPaths.forEach(p => p.pts = p.pts.map(pt => [1 - pt[1], pt[0]]));
      fitStage(); }

    // 자르기
    function startCrop() {
      setMode('crop'); const sw = stage.clientWidth, sh = stage.clientHeight;
      let box = { x: sw * .1, y: sh * .1, w: sw * .8, h: sh * .8 };
      const cr = document.createElement('div'); cr.className = 'pe-crop';
      ['tl','tr','bl','br'].forEach(k => { const hd = document.createElement('div'); hd.className = 'pe-ch ' + k; hd.dataset.k = k; cr.appendChild(hd); });
      stage.appendChild(cr);
      const paint = () => { cr.style.left = box.x + 'px'; cr.style.top = box.y + 'px'; cr.style.width = box.w + 'px'; cr.style.height = box.h + 'px'; };
      paint();
      const pt = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cr.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const k = e.target.dataset.k; cr.setPointerCapture(e.pointerId);
        const s = pt(e), b0 = { ...box };
        const mv = ev => { const c = pt(ev), dx = c.x - s.x, dy = c.y - s.y;
          if (!k) { box.x = Math.max(0, Math.min(sw - box.w, b0.x + dx)); box.y = Math.max(0, Math.min(sh - box.h, b0.y + dy)); }
          else { if (k[0] === 't') { box.y = Math.max(0, b0.y + dy); box.h = b0.h + (b0.y - box.y); } if (k[0] === 'b') box.h = Math.min(sh - b0.y, b0.h + dy);
            if (k[1] === 'l') { box.x = Math.max(0, b0.x + dx); box.w = b0.w + (b0.x - box.x); } if (k[1] === 'r') box.w = Math.min(sw - b0.x, b0.w + dx);
            box.w = Math.max(40, box.w); box.h = Math.max(40, box.h); }
          paint(); };
        const up = () => { cr.removeEventListener('pointermove', mv); cr.removeEventListener('pointerup', up); };
        cr.addEventListener('pointermove', mv); cr.addEventListener('pointerup', up); });
      q('#pedCrop').classList.remove('hidden');
      q('#pedCrop .cc').onclick = () => { cr.remove(); q('#pedCrop').classList.add('hidden'); setMode(null); };
      q('#pedCrop .ap').onclick = () => {
        pushUndo();
        const sx = box.x / sw, sy = box.y / sh, sWf = box.w / sw, sHf = box.h / sh;
        const nx = Math.round(sx * baseC.width), ny = Math.round(sy * baseC.height), nw = Math.round(sWf * baseC.width), nh = Math.round(sHf * baseC.height);
        const c = document.createElement('canvas'); c.width = nw; c.height = nh; c.getContext('2d').drawImage(baseC, nx, ny, nw, nh, 0, 0, nw, nh);
        // 오버레이·펜 좌표를 잘린 영역 기준으로 다시 매핑
        overlays.forEach(o => { o.fx = (o.fx - sx) / sWf; o.fy = (o.fy - sy) / sHf; o.fs = o.fs / sWf; if (o.content === 'frect') { o.fw = o.fw / sWf; o.fh = o.fh / sHf; } });
        penPaths.forEach(p => p.pts = p.pts.map(pt => [(pt[0] - sx) / sWf, (pt[1] - sy) / sHf]));
        baseC = c; cr.remove(); q('#pedCrop').classList.add('hidden'); setMode(null); fitStage();
      };
    }

    function exportBlob() {
      const W = baseC.width, H = baseC.height;
      const out = document.createElement('canvas'); out.width = W; out.height = H; const c = out.getContext('2d');
      if (curFilter && curFilter !== 'none') c.filter = curFilter;
      c.drawImage(baseC, 0, 0); c.filter = 'none';
      penPaths.forEach(p => { c.strokeStyle = p.color; c.lineWidth = Math.max(1, p.w * W); c.lineCap = 'round'; c.lineJoin = 'round';
        c.beginPath(); p.pts.forEach((pt, i) => { const x = pt[0] * W, y = pt[1] * H; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); });
      overlays.forEach(o => { const cx = o.fx * W, cy = o.fy * H, size = o.fs * W;
        c.save(); c.translate(cx, cy); c.rotate(o.rot * Math.PI / 180);
        if (o.type === 'sticker') { const im = o.el.querySelector('img'); try { c.drawImage(im, -size / 2, -size / 2, size, size); } catch (_) {} }
        else if (o.type === 'shape') { c.strokeStyle = o.color; c.fillStyle = o.color; c.lineWidth = Math.max(3, W * .011); const s = size;
          if (o.content === 'frect') { const fw = o.fw * W, fh = o.fh * H; c.strokeRect(-fw / 2, -fh / 2, fw, fh); }
          else if (o.content === 'rect') c.strokeRect(-s / 2, -s / 2, s, s); else if (o.content === 'rectf') c.fillRect(-s / 2, -s / 2, s, s);
          else if (o.content === 'circle') { c.beginPath(); c.arc(0, 0, s / 2, 0, 7); c.stroke(); } else { c.beginPath(); c.arc(0, 0, s / 2, 0, 7); c.fill(); } }
        else { c.font = (o.type === 'text' ? '700 ' : '') + size + 'px -apple-system,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = o.type === 'text' ? o.color : '#000'; c.fillText(o.content, 0, 0); }
        c.restore(); });
      return new Promise(res => out.toBlob(b => res(b), 'image/jpeg', 0.92));
    }

    stage.addEventListener('pointerdown', e => { if (e.target === stage || e.target === baseImg || e.target === pen) { sel = null; overlays.forEach(x => x.el.classList.remove('sel')); } });
    q('.x').onclick = () => root.remove();
    q('.undo').onclick = () => { if (!undoStack.length) return; restoreSnap(undoStack.pop()); updateUndo(); };
    q('.save').onclick = async () => { const b = q('.save'); b.disabled = true; b.textContent = '저장 중…';
      try { const blob = await exportBlob(); root.remove(); onSave(blob); }
      catch (err) { b.disabled = false; b.textContent = '저장'; toast('저장 실패: ' + (err.message || err)); } };
    requestAnimationFrame(fitStage);
  }
}
const editedFile = blob => new File([blob], 'edit_' + Date.now() + '.jpg', { type: 'image/jpeg' });

/* =========================================================
 *  영상 자르기 (앞뒤 트리밍) — 선택 구간을 재생하며 녹화해 저장
 *  onSave(file|null): null이면 원본 그대로 사용
 * ========================================================= */
function openVideoTrimmer(source, onSave) {
  {   // React 편집기 (web-react/src/VideoTrimmer.jsx)
    const it = { key: 'p' + (++_lyN), kind: 'videoTrimmer', m: { key: 'vt', source }, act: { toast, save: onSave, close: () => { LY.ped = LY.ped.filter(x => x !== it); renderLayers(); } } };
    LY.ped.push(it); renderLayers();   // 그릇(.ped)은 main.jsx Layers
    return;
  }
  function layout() { const W = bar.clientWidth;
    rangeEl.style.left = (sF * 100) + '%'; rangeEl.style.width = ((eF - sF) * 100) + '%';
    hs.style.left = (sF * W) + 'px'; he.style.left = (eF * W) + 'px';
    q('.vt-s').textContent = fmt(sF * dur); q('.vt-e').textContent = fmt(eF * dur); }
  function setPlayhead(t) { playEl.style.left = (Math.min(1, Math.max(0, t / dur)) * 100) + '%'; }
  function dragHandle(h, isStart) { h.addEventListener('pointerdown', e => { e.preventDefault(); h.setPointerCapture(e.pointerId);
    const mv = ev => { const r = bar.getBoundingClientRect(); let f = (ev.clientX - r.left) / r.width; f = Math.min(1, Math.max(0, f));
      if (isStart) sF = Math.min(f, eF - 0.02); else eF = Math.max(f, sF + 0.02); layout(); vid.currentTime = (isStart ? sF : eF) * dur; setPlayhead(vid.currentTime); };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); }); }
}

/* 캘린더로 보기 */
function openAlbumCal() {
  // 📅 날짜로 보기
  const latest = S.posts[0]?.taken_on || dkey(new Date());
  S.calMonth = latest.slice(0, 7);
  return openReactSheet('albumCal', { key: 'cal' + Date.now(), start: S.calMonth }, {
    month: ym => { S.calMonth = ym; const [y, m] = ym.split('-').map(Number), first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
      const byDay = {}; S.posts.forEach(p => { (byDay[p.taken_on] ||= []).push(p); }); const today = dkey(new Date());
      return { title: `${y}년 ${m}월`, prev: dkey(new Date(y, m - 2, 1)).slice(0, 7), next: dkey(new Date(y, m, 1)).slice(0, 7), wd: WD.split(''), blank: first.getDay(),
        days: Array.from({ length: days }, (_, i) => { const d = i + 1, k = `${y}-${pad(m)}-${pad(d)}`, ps = byDay[k];
          const ph = ps?.flatMap(p => p.post_photos).find(x => thumbOf(x)); const n = ps ? ps.reduce((a, p) => a + p.post_photos.length, 0) : 0;
          return { k, d, has: !!ps, today: k === today, n, thumb: ph ? thumbOf(ph) : '' }; }) }; },
    go: k => { closeModal(); setTab('album'); S.albumFilter = 'all'; renderAlbum(); mainScroll({ sel: '#d-' + k, block: 'start' }); } });
}
function renderCal() {
  const [y, m] = S.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
  const byDay = {};
  S.posts.forEach(p => { (byDay[p.taken_on] ||= []).push(p); });
  let cells = WD.split('').map(w => `<div class="wd">${w}</div>`).join('');
  for (let i = 0; i < first.getDay(); i++) cells += '<div class="d blank"></div>';
  const today = dkey(new Date());
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m)}-${pad(d)}`; const ps = byDay[k];
    const ph = ps?.flatMap(p => p.post_photos).find(x => thumbOf(x));
    const n = ps ? ps.reduce((a, p) => a + p.post_photos.length, 0) : 0;
    cells += `<div class="d ${ps ? 'has' : ''} ${k === today ? 'today' : ''}" data-k="${k}" ${n ? `data-n="${n}개"` : ''}
      style="${ph ? `background-image:linear-gradient(rgba(0,0,0,.15),rgba(0,0,0,.25)),url('${thumbOf(ph)}')` : ''}">${d}</div>`;
  }
  $('#calBox').innerHTML = `<div class="sheet-h"><h3>📅 날짜로 보기</h3><button data-close>✕</button></div>
    <div class="cal-h"><button id="cPrev">‹</button><b>${y}년 ${m}월</b><button id="cNext">›</button></div>
    <div class="cal">${cells}</div><p class="muted" style="text-align:center">사진·영상이 있는 날을 누르면 그 날로 이동해요</p>`;
  $$('[data-close]', $('#calBox')).forEach(b => b.onclick = closeModal);
  $('#cPrev').onclick = () => { S.calMonth = dkey(new Date(y, m - 2, 1)).slice(0, 7); renderCal(); };
  $('#cNext').onclick = () => { S.calMonth = dkey(new Date(y, m, 1)).slice(0, 7); renderCal(); };
  $$('.cal .d.has').forEach(c => c.onclick = () => { closeModal(); setTab('album'); S.albumFilter = 'all'; renderAlbum();
    document.getElementById('d-' + c.dataset.k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}

/* 사진·영상 올리기 (가족 누구나) */
const MAX_VIDEO_MB = Infinity; // 앱 쪽 제한 없음 (실제 한도는 Supabase 저장소 설정)
const fmtMB = b => b >= 1073741824 ? (b / 1073741824).toFixed(2) + 'GB' : (b / 1048576).toFixed(1) + 'MB';
/* 큰 파일: 이어 올리기(TUS). 끊겨도 같은 파일을 다시 고르면 이어서 올라감 */
async function uploadResumable(path, file, contentType, onProgress) {
  if (!window.tus) { const { error } = await sb.storage.from('photos').upload(path, file, { contentType, cacheControl: '31536000' }); if (error) throw error; return; }
  const { data: { session } } = await sb.auth.getSession();
  await new Promise((resolve, reject) => {
    const up = new tus.Upload(file, {
      endpoint: SUPABASE_URL.replace('.supabase.co', '.storage.supabase.co') + '/storage/v1/upload/resumable',
      retryDelays: [0, 2000, 5000, 10000, 20000, 30000],
      headers: { authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
      uploadDataDuringCreation: true, removeFingerprintOnSuccess: true,
      metadata: { bucketName: 'photos', objectName: path, contentType, cacheControl: '31536000' },
      chunkSize: 6 * 1024 * 1024,
      onError: err => { const st = err?.originalResponse?.getStatus?.(); const body = err?.originalResponse?.getBody?.() || '';
        reject(new Error(st === 413 || /size|exceed|too large/i.test(body) ? 'TOO_LARGE' : (body || err.message || String(err)))); },
      onProgress: (sent, total) => onProgress && onProgress(sent, total),
      onSuccess: resolve,
    });
    up.findPreviousUploads().then(prev => { if (prev.length) up.resumeFromPreviousUpload(prev[0]); up.start(); });
  });
}
const tooLargeMsg = '파일이 저장소 한도보다 커요. Supabase Storage 설정의 파일 크기 한도를 올려주세요.';
// 화면 아래 진행률 표시
function progressBar(label) {
  {   // React 진행 바 (Album.jsx UpProg, 그릇은 main.jsx Layers)
    const st = { key: 'u', txt: label, pct: 0 }; const draw = hidden => { LY.prog = { hidden: !!hidden, kind: 'upProg', m: { ...st }, act: {} }; renderLayers(); }; draw();
    return { set: (txt, pct) => { st.txt = txt; st.pct = pct || 0; draw(); }, done: () => setTimeout(() => draw(true), 600) };
  }
}
function openNewPost() {
  // 새 게시물 시트
  if (roGuard()) return;
  return openReactSheet('newPost', { key: 'np' + Date.now(), today: dkey(new Date()), maxVideoMB: MAX_VIDEO_MB, capPh: `${shortName()}의 오늘, 우리 집 이야기를 남겨주세요 (#태그 가능)`,
    tagEnv: reactTagEnv(), visEnv: VIS_ENV, vis: { max: LS.get('jia_vis', 99), side: LS.get('jia_vis_side', null) }, people: pickPeople(), allow: [] },
    { toast, who: whoCanSee, visShort, dkey, editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => ok(editedFile(blob)))), trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => ok(nf || null))), submit: reactNewPost });
}
// React 새 게시물 올리기 (기존 #upGo와 같은 순서·같은 문구). 실패하면 오류 문구를 돌려줌
async function reactNewPost(d, setBtn) {
  try {
    if (d.poll === 'ERR') throw new Error('투표 질문과 항목 2개 이상을 입력해주세요');
    const files = d.files, poll = d.poll;
    if (!files.length && !d.caption.trim() && !poll) throw new Error('사진·영상·글·투표 중 하나는 넣어주세요');
    if (d.vis.people && !d.allow.length) throw new Error('볼 사람을 한 명 이상 선택해주세요');
    const date = d.date || dkey(new Date()), dir = `${S.me.user_id}/${date}`, uploaded = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (f.type.startsWith('video/')) {
        setBtn(`영상 준비 중... ${i + 1}/${files.length}`);
        const meta = await videoPoster(f);
        const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
        const id = crypto.randomUUID(), path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'video/mp4', (a, t) => setBtn(`영상 올리는 중 ${i + 1}/${files.length} · ${Math.floor(a / t * 100)}% (${fmtMB(a)} / ${fmtMB(t)})`));
        let poster = null;
        if (meta.blob) { poster = `${dir}/${id}-poster.jpg`; const { error: pe } = await sb.storage.from('photos').upload(poster, meta.blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (pe) poster = null; }
        uploaded.push({ path, poster, kind: 'video', width: meta.w, height: meta.h, duration: meta.duration, sort: i });
      } else {
        setBtn(`사진 올리는 중... ${i + 1}/${files.length}`);
        const { blob, w, h } = await compress(f);
        const path = `${dir}/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
        uploaded.push({ path, kind: 'image', width: w, height: h, sort: i });
      }
    }
    const rv = d.vis, maxc = rv.people ? -1 : rv.max_chon, vside = rv.people ? null : rv.vis_side, allow = rv.people ? d.allow : [];
    const { data: post, error: e1 } = await sb.from('posts').insert({ taken_on: date, category: d.category, tags: d.tags, caption: d.caption.trim() || null, max_chon: maxc, vis_side: vside, allow_phones: allow, poll }).select().single();
    if (e1) throw e1;
    if (uploaded.length) { const { error: e2 } = await sb.from('post_photos').insert(uploaded.map(u => ({ ...u, post_id: post.id }))); if (e2) throw e2; }
    LS.set('jia_vis', rv.people ? 99 : maxc); LS.set('jia_vis_side', rv.people ? null : vside);
    closeModal(); toast(uploaded.length ? '올렸어요 📷' : '올렸어요 ✍️'); S.albumFilter = 'all'; await loadPosts();
    mainScroll({ sel: '#d-' + date });
    return null;
  } catch (err) {
    const m = String(err.message || err);
    return '업로드 실패: ' + (/TOO_LARGE|size|large|413/i.test(m) ? tooLargeMsg : /mime|type/i.test(m) ? '지원하지 않는 형식이에요 (mp4·mov·webm, jpg·png)' : m);
  }
}
// 영상 첫 장면을 썸네일로
function videoPoster(file) {
  return new Promise(resolve => {
    const v = document.createElement('video'); const url = URL.createObjectURL(file);
    let done = false; const finish = r => { if (done) return; done = true; URL.revokeObjectURL(url); resolve(r); };
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    setTimeout(() => finish({ w: v.videoWidth || 720, h: v.videoHeight || 1280, duration: v.duration || null }), 8000);
    v.onloadedmetadata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 3); };
    v.onloadeddata = () => setTimeout(() => { if (!done && v.videoWidth) v.onseeked(); }, 2500);   // 일부 안드로이드: 장면 이동(seeked)이 안 와서 썸네일이 빠지던 문제 → 지금 장면으로라도
    v.onseeked = () => {
      try {
        const r = Math.min(1, 1080 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * r); c.height = Math.round(v.videoHeight * r);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        c.toBlob(b => finish({ blob: b, w: v.videoWidth, h: v.videoHeight, duration: v.duration }), 'image/jpeg', 0.8);
      } catch { finish({ w: v.videoWidth, h: v.videoHeight, duration: v.duration }); }
    };
    v.onerror = () => finish({ w: 720, h: 1280, duration: null });
  });
}
async function compress(file, max = 1600, q = 0.85, filter = '') {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); }
  const sw = src.width, sh = src.height, r = Math.min(1, max / Math.max(sw, sh));
  const w = Math.round(sw * r), h = Math.round(sh * r);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (filter) { try { ctx.filter = filter; } catch (_) {} }   // 선택한 필터를 사진에 구워넣기
  ctx.drawImage(src, 0, 0, w, h);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q));
  return { blob, w, h };
}

/* =========================================================
 *  오늘의 지아 (육아 기록)
 * ========================================================= */
async function loadDay() {
  const s = parseKey(S.logDate), e = parseKey(addDays(S.logDate, 1));
  const { data } = await byBaby(sb.from('baby_logs').select('*')
    .gte('started_at', s.toISOString()).lt('started_at', e.toISOString()).order('started_at'));
  S.logs = devFilter(data); renderDay();
}
const reloadLogs = debounce(() => { loadDay(); loadFeeds(); }, 400);

function openTodayCal() {
  // 날짜별 보기 (기록 있는 날)
  S.tcMonth = (S.logDate || dkey(new Date())).slice(0, 7);
  return openReactSheet('todayCal', { key: 'tc' + Date.now(), month: S.tcMonth, today: dkey(new Date()), sel: S.logDate, wd: WD.split('') }, {
    load: async ym => { const [y, m] = ym.split('-').map(Number);
      const { data } = await byBaby(sb.from('baby_logs').select('started_at').gte('started_at', parseKey(`${y}-${pad(m)}-01`).toISOString()).lt('started_at', new Date(y, m, 1).toISOString()));
      const byDay = {}; (data || []).forEach(l => { const k = dkey(l.started_at); byDay[k] = (byDay[k] || 0) + 1; }); return byDay; },
    pick: k => { S.logDate = k; loadDay(); closeModal(); } });
}
async function renderTodayCal() {
  const [y, m] = S.tcMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
  const { data } = await byBaby(sb.from('baby_logs').select('started_at')
    .gte('started_at', parseKey(`${y}-${pad(m)}-01`).toISOString()).lt('started_at', new Date(y, m, 1).toISOString()));
  const byDay = {}; (data || []).forEach(l => { const k = dkey(l.started_at); byDay[k] = (byDay[k] || 0) + 1; });
  let cells = WD.split('').map(w => `<div class="wd">${w}</div>`).join('');
  for (let i = 0; i < first.getDay(); i++) cells += '<div class="d blank"></div>';
  const today = dkey(new Date());
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m)}-${pad(d)}`, n = byDay[k] || 0;
    cells += `<div class="d ${n ? 'has' : ''} ${k === today ? 'today' : ''} ${k === S.logDate ? 'sel' : ''}" data-k="${k}" ${n ? `data-n="${n}건"` : ''}>${d}</div>`;
  }
  $('#tcBox').innerHTML = `<div class="sheet-h"><h3>📋 오늘의 지아 · 날짜별</h3><button data-close>✕</button></div>
    <div class="cal-h"><button id="tcPrev">‹</button><b>${y}년 ${m}월</b><button id="tcNext">›</button></div>
    <div class="cal">${cells}</div><p class="muted" style="text-align:center">기록이 있는 날을 누르면 그 날로 이동해요</p>`;
  const go = dm => { let mm = m - 1 + dm, yy = y; if (mm < 0) { mm = 11; yy--; } if (mm > 11) { mm = 0; yy++; } S.tcMonth = `${yy}-${pad(mm + 1)}`; renderTodayCal(); };
  $$('#tcBox [data-close]').forEach(b => b.onclick = closeModal);   // 내용을 나중에 그려서 닫기 버튼을 여기서 연결
  $('#tcPrev').onclick = () => go(-1); $('#tcNext').onclick = () => go(1);
  $$('#tcBox .d[data-k]').forEach(c => c.onclick = () => { S.logDate = c.dataset.k; loadDay(); closeModal(); });
}

const PARENT_ONLY_KINDS = ['diaper', 'temp', 'med'];   // 기본 '엄마·아빠만' (이제 변경 가능)
const FEED_ALL = ['breast', 'formula', 'pumped', 'pump'];
const logVisKey = k => k === 'note' ? 'jia_note_vis' : PARENT_ONLY_KINDS.includes(k) ? 'jia_' + k + '_vis' : 'jia_log_vis';  // 종류별 마지막 공개범위 기억
const logEnd = l => {   // 끝난 시각(없으면 추정)
  if (l.ended_at) return new Date(l.ended_at);
  if (l.kind === 'breast') { const sec = (l.left_sec || 0) + (l.right_sec || 0); return sec ? new Date(new Date(l.started_at).getTime() + sec * 1000) : null; }
  return null;
};
function describe(l) {   // 상세 내용 (수유 상세는 부모만)
  const parts = [];
  const feedDetail = isParent() || isGod();
  if (l.kind === 'breast' && feedDetail) { const L = Math.round((l.left_sec || 0) / 60), R = Math.round((l.right_sec || 0) / 60);
    parts.push(`왼쪽 ${L}분, 오른쪽 ${R}분`); parts.push(`총 ${L + R}분`); }
  if (['formula', 'pumped', 'pump'].includes(l.kind)) {
    const e = logEnd(l); if (feedDetail && e && l.kind !== 'pump') parts.push(`총 ${hm((e - new Date(l.started_at)) / 6e4)}`);
    if (l.amount_ml) parts.push(`총 ${l.amount_ml}ml`); // ml은 가족 모두 공개
  }
  if (['sleep', 'bath'].includes(l.kind)) parts.push(l.ended_at ? `${fmtTime(l.started_at)} ~ ${fmtTime(l.ended_at)} (${hm((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)})` : (l.kind === 'sleep' ? '자는 중 💤' : ''));
  if (l.kind === 'pump' && feedDetail) parts.push(l.ended_at ? `${fmtTime(l.started_at)} ~ ${fmtTime(l.ended_at)}` : '');
  if (l.kind === 'diaper') parts.push(DIAPER[l.detail] || '');
  if (l.kind === 'temp' && l.value) parts.push(`${l.value}℃`);
  if (l.kind === 'med' && l.detail) parts.push(l.detail);
  return parts.filter(Boolean).join(' · ');
}

async function loadGrowth() {
  const { data } = await byBaby(sb.from('baby_growth').select('*').order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(60));
  S.growth = data || []; renderGrowth();
}
function renderGrowth() {
  TD.growth = true;return renderTodayR();
}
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
function whoRef(g) {   // g: 'M' | 'F' | 기타(성별 미입력 → 남녀 평균)
  const one = G => { const r = {}; WHO_H[G].forEach((h, m) => r[m] = [h, WHO_W[G][m]]); Object.assign(r, WHO_LATE[G]); return r; };
  if (g === 'M' || g === 'F') return one(g);
  const a = one('M'), b = one('F'), r = {}; Object.keys(a).forEach(k => r[k] = [(a[k][0] + b[k][0]) / 2, (a[k][1] + b[k][1]) / 2]); return r;
}
const whoAt = (m, i, g = S.fam.baby_gender) => { const R = whoRef(g), ks = Object.keys(R).map(Number).sort((a, b) => a - b);
  if (m <= ks[0]) return R[ks[0]][i]; if (m >= ks[ks.length - 1]) return R[ks[ks.length - 1]][i];
  for (let j = 0; j < ks.length - 1; j++) if (m >= ks[j] && m <= ks[j + 1]) { const t = (m - ks[j]) / (ks[j + 1] - ks[j]); return R[ks[j]][i] + t * (R[ks[j + 1]][i] - R[ks[j]][i]); }
  return R[ks[ks.length - 1]][i]; };
function openGrowthHistory() {
  const list = S.growth || [], canRec = isParent() || isGod();
  const birth = S.fam.baby_birth;
  return openReactSheet('growthHistory', { key: 'gh' + Date.now(), canRec, chart: growthChartModel(list, birth), rows: list.map(g => { const d = String(g.measured_on).slice(0, 10);
      const age = birth ? Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(String(birth).slice(0, 10) + 'T00:00:00Z')) / 864e5) : null;
      return { id: g.id, date: fmtDate(d), age: age != null && age >= 0 ? age : null,
        v: `${g.height_cm != null ? `📏 ${g.height_cm}cm` : ''}${g.weight_kg != null && g.height_cm != null ? ' · ' : ''}${g.weight_kg != null ? `⚖️ ${g.weight_kg}kg` : ''}` }; }) },
    { add: () => { closeModal(); openGrowthModal(); }, edit: id => { const g = (S.growth || []).find(x => x.id === id); closeModal(); openGrowthModal(g); } }, true);
}
function openGrowthModal(g) {
  g = g || {};const today = S.logDate || dkey(new Date());
  return openReactSheet('growthForm', { key: 'gf' + Date.now(), edit: !!g.id, date: g.measured_on ? String(g.measured_on).slice(0, 10) : today, h: String(g.height_cm ?? ''), w: String(g.weight_kg ?? '') }, {
    save: async f => { const w = f.w ? +f.w : null, h = f.h ? +f.h : null;
      if (w == null && h == null) return toast('몸무게나 키를 입력해주세요');
      const row = { measured_on: f.date || today, weight_kg: w, height_cm: h };
      if (!g.id && S.babyId) row.baby_id = S.babyId;
      const { error } = g.id ? await sb.from('baby_growth').update(row).eq('id', g.id) : await sb.from('baby_growth').insert(row);
      if (error) return toast('저장 실패: ' + error.message);
      closeModal(); toast('키·몸무게를 기록했어요 📏'); loadGrowth(); },
    del: async () => { if (!confirm('이 기록을 삭제할까요?')) return; await sb.from('baby_growth').delete().eq('id', g.id); closeModal(); toast('삭제했어요'); loadGrowth(); } });
}
// 주간 생활 패턴 — 최근 7일을 24시간 타임라인 세로 막대로 비교
let pwEnd = null;   // 보고 있는 주의 마지막 날
function openWeekPattern(endK) {
  pwEnd = endK || dkey(new Date());
  return openReactSheet('weekPattern', { key: 'pw' + Date.now(), end: pwEnd, strip: STRIP, today: dkey(new Date()) }, {
    shift: (e, n) => { const d = parseKey(e); d.setDate(d.getDate() + n); let nk = dkey(d); const t = dkey(new Date()); return nk > t ? t : nk; },
    load: async end => { const e = parseKey(end), st = new Date(e); st.setDate(st.getDate() - 6);
      const days = []; for (let i = 0; i < 7; i++) { const dd = new Date(st); dd.setDate(dd.getDate() + i); days.push(dkey(dd)); }
      const { data } = await byBaby(sb.from('baby_logs').select('*').gte('started_at', parseKey(days[0]).toISOString()).lt('started_at', new Date(parseKey(days[6]).getTime() + 864e5).toISOString()).order('started_at', { ascending: true }));
      const logs = devFilter(data), d0 = new Date(days[0] + 'T00:00:00+09:00'), d6 = new Date(days[6] + 'T00:00:00+09:00');
      return { range: `${d0.getMonth() + 1}/${d0.getDate()} ~ ${d6.getMonth() + 1}/${d6.getDate()}`, atToday: end >= dkey(new Date()),
        days: days.map(k => ({ k, t0: parseKey(k).getTime(), day: new Date(k + 'T00:00:00+09:00').getDate() })),
        logs: logs.map(l => { const en = logEnd(l); return { dk: dkey(l.started_at), s: new Date(l.started_at).getTime(), e: en ? en.getTime() : null, kind: l.kind, detail: l.detail }; }) }; } }, true);
}
function renderDay() {
  TD.day = true;TD.growth = true;return renderTodayR();
}

$('#feedList') && $('#feedList').addEventListener('click', e => {
  if (!(isParent() || isGod())) return; const it = e.target.closest('.f'); if (!it || !it.dataset.id) return;
  const lg = S.feeds.find(l => l.id === it.dataset.id); if (lg) logModal(lg);
});

function logModal(l) {
  const edit = !!l.id, k = l.kind, K = KINDS[k];
  const defStart = l.started_at || (S.logDate === dkey(new Date()) ? new Date() : new Date(parseKey(S.logDate).getTime() + 12 * 3600e3));
  return logModalR(l, edit, k, K, defStart);
}

/* ===== React 오늘 탭 (web-react/src/Today.jsx) ===== */
const TD = { day: false, growth: false };
const kindsM = () => Object.entries(KINDS).map(([k, v]) => ({ k, icon: v.icon, name: v.name, short: v.name.replace('·일기', '') }));
function todayModel() {
  let parent = null; try { parent = S.me ? isParent() : null; } catch (_) {}
  const m = { key: 'today', parent, kinds: kindsM(), day: null, growth: null, sum: null, strip: null, tl: null, hl: TD.hl || null };
  if (!S.me) return m;
  const k = S.logDate, par = isParent() || isGod();
  if (TD.growth) { const canRec = par, g = (S.growth || []).find(x => String(x.measured_on).slice(0, 10) === k);
    m.growth = { canRec, h: g && g.height_cm != null ? `${g.height_cm}cm` : '—', w: g && g.weight_kg != null ? `${g.weight_kg}kg` : '—', tap: canRec ? (g ? '탭하면 수정' : '탭하면 기록') : '' }; }
  if (!TD.day) return m;
  const n = ageDays(k), L = S.logs || [];
  m.day = { label: fmtDate(k), age: n != null && n >= 0 ? ageLabel(n) : null, isToday: k >= dkey(new Date()) };
  const feeds = L.filter(l => FEED.includes(l.kind));
  const ml = L.filter(l => ['formula', 'pumped'].includes(l.kind)).reduce((a, l) => a + (l.amount_ml || 0), 0);
  const bfMin = L.filter(l => l.kind === 'breast').reduce((a, l) => a + ((l.left_sec || 0) + (l.right_sec || 0)) / 60, 0);
  const botMin = L.filter(l => ['formula', 'pumped'].includes(l.kind) && l.ended_at).reduce((a, l) => a + (new Date(l.ended_at) - new Date(l.started_at)) / 6e4, 0);
  const sleepMin = L.filter(l => l.kind === 'sleep' && l.ended_at).reduce((a, l) => a + (new Date(l.ended_at) - new Date(l.started_at)) / 6e4, 0);
  const dp = L.filter(l => l.kind === 'diaper');
  m.sum = { feeds: feeds.length, ml, extra: par && (bfMin || botMin) ? [bfMin ? `모유 ${Math.round(bfMin)}분` : '', botMin ? `젖병 ${Math.round(botMin)}분` : ''].filter(Boolean).join(' · ') : null,
    sleep: sleepMin ? hm(sleepMin).replace('시간', 'h').replace('분', 'm') : '-',
    diaper: par || dp.length ? { n: dp.length, pee: dp.filter(l => l.detail !== 'poo').length, poo: dp.filter(l => l.detail !== 'pee').length } : null,
    notes: L.filter(l => l.kind === 'note').length || '-' };
  const day0 = parseKey(k).getTime();
  m.strip = L.map(l => { const s0 = (new Date(l.started_at) - day0) / 864e5 * 100;
    const end = l.ended_at ? new Date(l.ended_at) : (l.kind === 'sleep' && k === dkey(new Date()) ? new Date() : null);
    let w = end ? (end - new Date(l.started_at)) / 864e5 * 100 : 0;
    if (l.kind === 'breast') w = ((l.left_sec || 0) + (l.right_sec || 0)) / 86400 * 100;
    return { title: `${KINDS[l.kind].name} ${fmtTime(l.started_at)}`, left: s0, width: Math.max(0.5, Math.min(w, 100 - s0)), bg: STRIP[l.kind] }; });
  m.tl = [...L].reverse().map(l => { const e = logEnd(l), ds = describe(l);
    return { id: l.id, editable: (isParent() || isGod()) && (l.kind !== 'note' || isMyUid(l.created_by) || isGod()), note: l.kind === 'note', tm: fmtTime(l.started_at), tm2: e ? fmtTime(e) : null,
      color: STRIP[l.kind], name: KINDS[l.kind].name, icon: KINDS[l.kind].icon, lines: ds ? ds.split(' · ') : [], memo: l.memo || '', by: nameOf(l.created_by),
      badge: ((l.max_chon ?? 99) !== 99 || l.vis_side) && (isMyUid(l.created_by) || isGod()) ? cmtBadge(l.max_chon, l.vis_side) : null }; });
  m.empty = { parent: isParent(), name: shortName() };
  return m;
}
const TODAY_ACT = {
  prev: () => { S.logDate = addDays(S.logDate, -1); loadDay(); }, next: () => { S.logDate = addDays(S.logDate, 1); loadDay(); }, today: () => { S.logDate = dkey(new Date()); loadDay(); },
  cal: () => openTodayCal(), pattern: () => openWeekPattern(), growthLog: () => openGrowthHistory(),
  growthTap: () => { const day = S.logDate, g = (S.growth || []).find(x => String(x.measured_on).slice(0, 10) === day); (isParent() || isGod()) ? openGrowthModal(g || { measured_on: day }) : openGrowthHistory(); },
  shortcut: k => { if (k === 'breast' && S.logDate === dkey(new Date()) && confirm('모유수유 타이머로 기록할까요?\n(취소를 누르면 직접 입력)')) return setTab('feed'); logModal({ kind: k }); },
  tlTap: id => { if (!isParent()) return; const lg = S.logs.find(l => l.id === id);
    if (lg?.kind === 'note' && !isMyUid(lg.created_by) && !isGod()) return toast(`메모·일기는 쓴 사람(${nameOf(lg.created_by)})만 고칠 수 있어요`); logModal(lg); },
};
function renderTodayR() { const sl = document.getElementById('todaySlot'); if (sl) GiaReact.openSheet(sl, 'todayTab', todayModel(), TODAY_ACT); }
// 성장 곡선 그리기 값 (growthChartSVG와 같은 계산)
function growthChartModel(list, birth) {
  const pts = (list || []).map(g => { const d = String(g.measured_on).slice(0, 10);
      const m = birth ? (Date.parse(d + 'T00:00:00Z') - Date.parse(String(birth).slice(0, 10) + 'T00:00:00Z')) / 864e5 / 30.4375 : null;
      return { m, h: g.height_cm, w: g.weight_kg }; }).filter(p => p.m != null && p.m >= 0 && (p.h != null || p.w != null)).sort((a, b) => a.m - b.m);
  if (!pts.length || birth == null) return { empty: birth == null ? '아기 생일을 설정하면 성장곡선이 보여요.' : '키·몸무게를 기록하면 성장곡선이 그려져요.' };
  const W = 340, H = 268, PL = 32, PR = 32, PT = 14, PB = 30, pw = W - PL - PR, ph = H - PT - PB;
  const maxM = Math.max(3, Math.ceil(Math.max(...pts.map(p => p.m)) + 0.5));
  const hVals = pts.filter(p => p.h != null).map(p => p.h), wVals = pts.filter(p => p.w != null).map(p => p.w);
  const hMin = Math.max(40, Math.floor((Math.min(...(hVals.length ? hVals : [50]), whoAt(0, 0)) - 4) / 5) * 5);
  const hMax = Math.ceil((Math.max(...(hVals.length ? hVals : [60]), whoAt(maxM, 0)) + 4) / 5) * 5;
  const wMax = Math.ceil((Math.max(...(wVals.length ? wVals : [6]), whoAt(maxM, 1)) + 1) / 2) * 2;
  const xF = m => PL + (m / maxM) * pw, yH = cm => PT + ph - ((cm - hMin) / (hMax - hMin)) * ph, yW = kg => PT + ph - (kg / wMax) * ph;
  const path = (yf, key) => pts.filter(p => p[key] != null).map((p, i) => (i ? 'L' : 'M') + xF(p.m).toFixed(1) + ' ' + yf(p[key]).toFixed(1)).join(' ');
  const whoH = [], whoW = []; for (let m = 0; m <= maxM; m += maxM / 24) { whoH.push(xF(m).toFixed(1) + ' ' + yH(whoAt(m, 0)).toFixed(1)); whoW.push(xF(m).toFixed(1) + ' ' + yW(whoAt(m, 1)).toFixed(1)); }
  const step = maxM <= 6 ? 1 : maxM <= 12 ? 2 : maxM <= 24 ? 3 : maxM <= 48 ? 6 : maxM <= 120 ? 12 : 24, ticks = [];
  for (let m = 0; m <= maxM; m += step) ticks.push({ x: xF(m).toFixed(1), label: step >= 12 ? (m / 12) + '세' : String(m) });
  const dots = (yf, key) => pts.filter(p => p[key] != null).map(p => [xF(p.m).toFixed(1), yf(p[key]).toFixed(1)]);
  return { W, H, PL, PR, PT, ph, ticks, whoH: 'M' + whoH.join(' L'), whoW: 'M' + whoW.join(' L'), pathH: path(yH, 'h'), pathW: path(yW, 'w'), dotsH: dots(yH, 'h'), dotsW: dots(yW, 'w'),
    hMax, hMin, wMax, unit: step >= 12 ? '나이' : '개월', gender: S.fam.baby_gender === 'M' ? '남아' : S.fam.baby_gender === 'F' ? '여아' : '남녀' };
}
// 기록 입력 시트 (Today.jsx LogForm) — logModal과 같은 칸·저장 규칙
function logModalR(l, edit, k, K, defStart) {
  const feedAll = FEED_ALL.includes(k);
  let vis = null;
  if (!feedAll) { const vKey = logVisKey(k), def = PARENT_ONLY_KINDS.includes(k) ? 0 : 99; vis = { max: l.max_chon ?? LS.get(vKey, def), side: l.vis_side ?? LS.get(vKey + '_side', null) }; }
  const endInit = ['sleep', 'bath', 'pump'].includes(k) ? (l.ended_at ? toLocalInput(l.ended_at) : '') : ['breast', 'formula', 'pumped'].includes(k) ? (l.ended_at ? toLocalInput(l.ended_at) : (logEnd(l) ? toLocalInput(logEnd(l)) : '')) : '';
  return openReactSheet('logForm', { key: 'lf' + Date.now(), edit, kind: k, icon: K.icon, name: K.name, babyName: shortName(), feedAll, vis, visEnv: VIS_ENV, diaper: Object.entries(DIAPER),
    start: toLocalInput(defStart), end: endInit, L: l.left_sec ? String(Math.round(l.left_sec / 60)) : '', R: l.right_sec ? String(Math.round(l.right_sec / 60)) : '',
    ml: String(l.amount_ml ?? ''), dur: l.started_at && l.ended_at ? String(Math.round((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)) : '',
    dia: l.detail || 'pee', val: String(l.value ?? '36.8'), det: l.detail || '', memo: l.memo || '' }, {
    who: (mx, sd) => mx === -1 ? '나만 볼 수 있어요. 다른 가족에게는 보이지 않아요.' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`,
    save: async f => {
      const st = fromLocalInput(f.start);
      const row = { kind: k, started_at: st.toISOString(), memo: (f.memo || '').trim() || null };
      if (feedAll) { row.max_chon = 99; row.vis_side = null; }
      else { row.max_chon = f.vis.max_chon; row.vis_side = f.vis.vis_side; const vKey = logVisKey(k); LS.set(vKey, row.max_chon); LS.set(vKey + '_side', f.vis.vis_side); }
      const hasEnd = ['sleep', 'bath', 'pump', 'breast', 'formula', 'pumped'].includes(k);
      let endISO = hasEnd && f.end ? fromLocalInput(f.end).toISOString() : null;
      if (k === 'breast') { row.left_sec = (+f.L || 0) * 60; row.right_sec = (+f.R || 0) * 60; const sec = row.left_sec + row.right_sec; if (!endISO && sec) endISO = new Date(st.getTime() + sec * 1000).toISOString(); }
      if (['formula', 'pumped'].includes(k) && !endISO && f.dur) endISO = new Date(st.getTime() + (+f.dur) * 6e4).toISOString();
      row.ended_at = endISO;
      if (['formula', 'pumped', 'pump'].includes(k)) row.amount_ml = f.ml ? +f.ml : null;
      if (k === 'diaper') row.detail = f.dia || 'pee';
      if (k === 'temp') row.value = +f.val;
      if (k === 'med') row.detail = (f.det || '').trim() || null;
      if (row.ended_at && row.ended_at < row.started_at) return '끝난 시간이 시작 시간보다 빨라요.';
      if (!edit && S.babyId) row.baby_id = S.babyId;
      const { error } = await (edit ? sb.from('baby_logs').update(row).eq('id', l.id) : sb.from('baby_logs').insert(row));
      if (error) return error.message;
      closeModal(); toast(edit ? '수정했어요' : `${K.name} 기록 완료`);
      S.logDate = dkey(row.started_at); loadDay(); loadFeeds(); return null; },
    del: async () => { if (!confirm('이 기록을 삭제할까요?')) return; await sb.from('baby_logs').delete().eq('id', l.id); closeModal(); loadDay(); loadFeeds(); } });
}

/* =========================================================
 *  수유
 * ========================================================= */
async function loadFeeds() {
  const { data } = await byBaby(sb.from('baby_logs').select('*').in('kind', FEED).order('started_at', { ascending: false }).limit(40));
  S.feeds = devFilter(data);
  renderFeedStatus(); renderFeedList(); renderGuide(); scheduleNotify();
}
let fwEnd = null;   // 보고 있는 주의 마지막 날(dkey)
function shiftFwWeek(delta) {
  const d = parseKey(fwEnd); d.setDate(d.getDate() + delta); let nk = dkey(d); const today = dkey(new Date());
  if (nk > today) nk = today; fwEnd = nk; loadFwWeek();
}
async function loadFwWeek() {
  const myEnd = fwEnd;   // 빠른 연속 이동 시 오래된 응답이 덮어쓰지 않도록
  const end = parseKey(fwEnd), start = new Date(end);start.setDate(start.getDate() - 6);
  const days = [];for (let i = 0; i < 7; i++) { const dd = new Date(start); dd.setDate(dd.getDate() + i); days.push(dkey(dd)); }
  const startISO = parseKey(days[0]).toISOString(), endISO = new Date(parseKey(days[6]).getTime() + 864e5).toISOString();
  const { data } = await byBaby(sb.from('baby_logs').select('*').in('kind', FEED).gte('started_at', startISO).lt('started_at', endISO).order('started_at', { ascending: false }));
  if (fwEnd !== myEnd) return;   // 그새 다른 주로 이동했으면 무시
  const feeds = devFilter(data);
  FW = { days, feeds };return renderFeedR();
}
let fwShow = { formula: true, pumped: true, breast: true, count: true };
let fwDays = null, fwFeeds = null;
function renderFwBody() {
  if (!$('#fwBody')) return;
  $('#fwBody').innerHTML = feedWeekHTML(fwDays || [], fwFeeds || []);
  $$('#fwBody .fw-leg[data-k]').forEach(b => b.onclick = () => { fwShow[b.dataset.k] = !fwShow[b.dataset.k]; renderFwBody(); });
}
function feedWeekHTML(days, feeds) {
  const parent = isParent() || isGod();
  const data = days.map(dk => { const fs = (feeds || []).filter(f => dkey(f.started_at) === dk);
    const br = fs.filter(f => f.kind === 'breast');
    const fMl = fs.filter(f => f.kind === 'formula').reduce((a, f) => a + (f.amount_ml || 0), 0);
    const pMl = fs.filter(f => f.kind === 'pumped').reduce((a, f) => a + (f.amount_ml || 0), 0);
    const lMin = Math.round(br.reduce((a, f) => a + (f.left_sec || 0) / 60, 0));
    const rMin = Math.round(br.reduce((a, f) => a + (f.right_sec || 0) / 60, 0));
    const brMin = lMin + rMin;
    const cnt = fs.filter(f => f.kind !== 'pump').length;
    return { dk, cnt, fMl, pMl, tot: fMl + pMl, brN: br.length, brMin, lMin, rMin }; });
  // 지표별 독립 막대 (더하지 않고 각각 얇은 바). ml끼리 같은 눈금, 모유시간은 자체 눈금
  const W = 340, H = 200, PL = 8, PR = 8, PT = 28, PB = 34, pw = W - PL - PR, ph = H - PT - PB;
  const bw = pw / 7, yBase = PT + ph;
  const maxMl = Math.max(1, ...data.map(d => Math.max(d.fMl, d.pMl)));
  const maxBr = Math.max(1, ...data.map(d => d.brMin));
  const maxCnt = Math.max(1, ...data.map(d => d.cnt));
  const METRICS = [
    { key: 'formula', color: '#FFB86B', name: '분유', val: d => d.fMl, max: maxMl, u: '㎖' },
    { key: 'pumped', color: '#F5C84C', name: '유축', val: d => d.pMl, max: maxMl, u: '㎖' },
    { key: 'breast', color: '#FF8FA3', name: '모유 시간', val: d => d.brMin, max: maxBr, u: '분' },
  ];
  const barM = METRICS.filter(m => fwShow[m.key]);
  const n = Math.max(1, barM.length), tw = Math.min(9, (bw - 8) / n), gap = 2, grpW = tw * n + gap * (n - 1);
  const parts = data.map((d, i) => { const cx = PL + bw * i + bw / 2;
    const dd = new Date(d.dk + 'T00:00:00+09:00'); const lbl = (dd.getMonth() + 1) + '/' + dd.getDate();
    let s = '';
    // 값이 있는 지표를 막대 위에 색깔별로 세로로 적음
    const active = barM.map(m => ({ m, v: m.val(d) })).filter(x => x.v);
    const tallest = Math.max(0, ...active.map(x => (x.v / x.m.max) * ph));
    active.forEach((x, k) => { s += `<text x="${cx}" y="${(yBase - tallest - 4 - (active.length - 1 - k) * 10).toFixed(1)}" font-size="8" fill="${x.m.color}" text-anchor="middle" font-weight="700">${x.v}${x.m.u}</text>`; });
    barM.forEach((m, j) => { const v = m.val(d); if (!v) return; const bh = (v / m.max) * ph;
      const x = cx - grpW / 2 + j * (tw + gap);
      s += `<rect x="${x.toFixed(1)}" y="${(yBase - bh).toFixed(1)}" width="${tw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${m.color}" rx="1.5"/>`; });
    s += `<text x="${cx}" y="${H - 19}" font-size="9.5" fill="var(--sub)" text-anchor="middle">${lbl}</text>`;
    s += `<text x="${cx}" y="${H - 6}" font-size="9.5" fill="#7C6CF0" text-anchor="middle" font-weight="700">${d.cnt}회</text>`;
    return s; }).join('');
  // 수유 횟수 꺾은선 (토글)
  const cxOf = i => PL + bw * i + bw / 2;
  const yCnt = c => yBase - (c / maxCnt) * (ph * 0.85);
  const lineSvg = fwShow.count ? `<path d="M${data.map((d, i) => cxOf(i).toFixed(1) + ' ' + yCnt(d.cnt).toFixed(1)).join(' L')}" fill="none" stroke="#7C6CF0" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${data.map((d, i) => `<circle cx="${cxOf(i).toFixed(1)}" cy="${yCnt(d.cnt).toFixed(1)}" r="2.6" fill="#7C6CF0"/>`).join('')}` : '';
  const leg = (k, color, name, line) => `<button class="fw-leg ${fwShow[k] ? '' : 'off'}" data-k="${k}"><b style="color:${color}">${line ? '─●' : '■'}</b> ${name}</button>`;
  const chart = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    <line x1="${PL}" y1="${PT + ph}" x2="${W - PR}" y2="${PT + ph}" stroke="var(--line)"/>${parts}${lineSvg}</svg>
    <div class="fw-legs">${leg('formula', '#FFB86B', '분유')}${leg('pumped', '#F5C84C', '유축')}${leg('breast', '#FF8FA3', '모유 시간')}${leg('count', '#7C6CF0', '수유 횟수', true)}</div>
    <p class="muted" style="text-align:center;font-size:10.5px;margin:2px 0 8px">지표를 눌러 켜고 끄며 비교하세요 · 분유·유축은 ㎖, 모유 시간은 분 기준</p>`;
  // 표 (쪽별 좌우시간은 부모만)
  const row = (label, vals, cls) => `<tr><th>${label}</th>${vals.map(v => `<td class="${cls || ''}">${v}</td>`).join('')}</tr>`;
  const tbl = `<div class="fwtable-wrap"><table class="fwtable">
    <thead><tr><th></th>${data.map(d => { const dd = new Date(d.dk + 'T00:00:00+09:00'); return `<th>${dd.getDate()}<small>${WD[dd.getDay()]}</small></th>`; }).join('')}</tr></thead>
    <tbody>
      ${row('수유', data.map(d => d.cnt ? d.cnt + '회' : '—'))}
      ${row('🍼 분유', data.map(d => d.fMl ? d.fMl + '㎖' : '—'))}
      ${row('🥛 유축', data.map(d => d.pMl ? d.pMl + '㎖' : '—'))}
      ${row('🤱 모유', data.map(d => d.brN ? d.brN + '회' : '—'))}
      ${row('모유 합계', data.map(d => d.brMin ? d.brMin + '분' : '—'))}
      ${parent ? row('└ 좌', data.map(d => d.lMin ? d.lMin + '분' : '—'), 'muted') : ''}
      ${parent ? row('└ 우', data.map(d => d.rMin ? d.rMin + '분' : '—'), 'muted') : ''}
    </tbody></table></div>
    ${parent ? `<p class="muted" style="text-align:center;font-size:10.5px;margin:8px 0 2px">🔒 모유 좌·우 시간은 엄마·아빠에게만 보여요</p>` : ''}`;
  return (feeds && feeds.length) ? chart + tbl : '<p class="muted" style="text-align:center;padding:24px">이 주엔 수유 기록이 없어요.</p>';
}
const intervalMin = () => S.fam.feed_interval_min || 180;
const nextFeedAt = () => S.feeds[0] ? new Date(new Date(S.feeds[0].started_at).getTime() + intervalMin() * 6e4) : null;

function renderFeedStatus() {
  FT.status = FT.pet = true;return renderFeedR();
}

// 수유 탭 메인 = 일주일 정리표 (인라인). 수유 기록이 바뀌면 현재 보는 주를 다시 불러옴
function renderFeedList() {
  if (!fwEnd) fwEnd = dkey(new Date());
  loadFwWeek();
}

function renderGuide() {
  FT.guide = true;return renderFeedR();
}

/* 모유 타이머 (기기에 저장 → 앱을 닫아도 유지) */
const T0 = () => ({ start: null, L: 0, R: 0, B: 0, side: null, sideAt: null, last: null, lastAt: null, botKind: 'formula', botMl: 60, botOn: false });
let BT = LS.get('jia_bf', T0());
BT.B = BT.B || 0;BT.L = BT.L || 0;BT.R = BT.R || 0;BT.botMl = BT.botMl ?? 60;BT.botOn = !!BT.botOn;BT.botKind = BT.botKind || 'formula';
if (BT.start && !BT.side && Date.now() - (BT.lastAt || BT.start) > 3 * 3600e3) BT = T0(); // 오래 방치된 타이머는 새로 시작
let SL = LS.get('jia_sleep', { start: null });
const sideSec = s => (BT[s] || 0) + (BT.side === s ? (Date.now() - BT.sideAt) / 1000 : 0);
function commitSide() { if (BT.side) { BT[BT.side] += (Date.now() - BT.sideAt) / 1000; BT.lastAt = Date.now(); BT.side = null; BT.sideAt = null; } }
function tapSide(s) {
  if (!BT.side && BT.start && Date.now() - (BT.lastAt || BT.start) > 3 * 3600e3) BT = T0(); // 오래 멈춰있던 타이머면 새 수유로 시작
  if (BT.side === s) commitSide();
  else { commitSide(); BT.side = s; BT.sideAt = Date.now(); if (s !== 'B') BT.last = s; BT.lastAt = Date.now(); if (!BT.start) BT.start = Date.now(); }
  if (s === 'B') BT.botOn = true;
  LS.set('jia_bf', BT); renderTimers(); renderBottleUI();
}
function feedStartFn() { if (!BT.start) { BT.start = Date.now(); BT.lastAt = Date.now(); LS.set('jia_bf', BT); renderTimers(); renderBottleUI(); } }
function feedResetFn() { if (BT.start && !confirm('진행 중인 수유를 취소할까요?')) return; BT = T0(); LS.set('jia_bf', BT); renderTimers(); renderBottleUI(); }
async function feedSaveFn() {
  commitSide();
  const hasBreast = BT.L + BT.R >= 5, hasBottle = BT.botOn || BT.B >= 5;
  if (!hasBreast && !hasBottle) { BT = T0(); LS.set('jia_bf', BT); renderTimers(); renderBottleUI(); openFeedPicker(); return; }
  const started_at = new Date(BT.start).toISOString(), ended_at = new Date().toISOString(), vis = 99; // 수유는 가족 모두 공개(상세만 비공개)
  const rows = [];
  if (hasBreast) rows.push({ max_chon: vis, kind: 'breast', started_at, ended_at, left_sec: Math.round(BT.L), right_sec: Math.round(BT.R), detail: BT.last });
  if (hasBottle) { const botEnd = BT.B > 0 ? new Date(BT.start + Math.round(BT.B) * 1000).toISOString() : ended_at;
    rows.push({ max_chon: vis, kind: BT.botKind || 'formula', amount_ml: BT.botMl || null, started_at, ended_at: botEnd }); }
  if (S.babyId) rows.forEach(r => r.baby_id = S.babyId);
  const { error } = await sb.from('baby_logs').insert(rows);
  if (error) return toast('저장 실패: ' + error.message);
  const parts = []; if (hasBreast) parts.push(`모유 ${hm((BT.L + BT.R) / 60)}`); if (hasBottle) parts.push(`${KINDS[BT.botKind || 'formula'].name}${BT.botMl ? ' ' + BT.botMl + 'ml' : ''}`);
  toast(`수유 완료 · ${parts.join(' + ')} 🍼`); BT = T0(); LS.set('jia_bf', BT); renderTimers(); renderBottleUI(); loadFeeds(); loadDay();
}
function renderTimers() {
  if (!S.me) return;
  { const first = !FT.timers; FT.timers = true; if (S.tab === 'feed') FT.pet = true; if (first || S.tab === 'feed') renderFeedR(); return; }
}
async function sleepBtnFn() {
  if (!SL.start) { SL = { start: Date.now() }; LS.set('jia_sleep', SL);
    if (Lullaby.current && Lullaby.isMelody(Lullaby.current)) Lullaby.stop();   // 멜로디 자장가는 잠들면 서서히 끄기(백색소음류는 유지)
    renderTimers(); return; }
  const { error } = await sb.from('baby_logs').insert({ max_chon: LS.get('jia_log_vis', 99), kind: 'sleep', started_at: new Date(SL.start).toISOString(), ended_at: new Date().toISOString(), baby_id: S.babyId || null });
  if (error) return toast('저장 실패: ' + error.message);
  toast(`수면 ${hm((Date.now() - SL.start) / 6e4)} 기록 완료 😴`); SL = { start: null }; LS.set('jia_sleep', SL); renderTimers(); loadDay();
}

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
const noteFreq = n => { if (n === 'R') return 0; const m = /^([A-G])(#?)(\d)$/.exec(n); const pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0); const midi = (+m[3] + 1) * 12 + pc; return 440 * Math.pow(2, (midi - 69) / 12); };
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
function renderLullaby() {
  try { renderFeedR(); } catch (_) {}return;
}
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
function renderRadioState(loading) {
  { RADIO_LOADING = !!loading; const t = Radio.current ? (loading ? '여는 중…' : '▶ ' + Radio.current.name) : ''; RADIO_LIVE.forEach(fn => fn(t)); try { renderFeedR(); } catch (_) {} return; }
}
const RADIO_BASE = 'https://de1.api.radio-browser.info';
// 재생 가능한 방송만 선별: https + 비-HLS + mp3/aac 계열, 최근 체크 통과
const rdPlayable = s => s.https && !s.hls && (s.codec === 'MP3' || s.codec === 'AAC' || s.codec === 'AAC+' || s.codec === 'OGG');
const mapStations = data => (data || []).filter(s => s.url_resolved && s.lastcheckok !== 0).map(s => ({
  name: s.name.trim().replace(/\s+/g, ' ').slice(0, 40), url: s.url_resolved, bitrate: s.bitrate,
  codec: (s.codec || '').toUpperCase(), https: /^https:/i.test(s.url_resolved), hls: /\.m3u8/i.test(s.url_resolved) || /HLS/i.test(s.codec || '')
}));
async function rbFetch(qs) { const r = await fetch(`${RADIO_BASE}/json/stations/${qs}`); return mapStations(await r.json()); }
async function rbPlayable(qs, n = 12) {
  const list = await rbFetch(qs); const seen = new Set(); const out = [];
  for (const s of list.filter(rdPlayable)) { const k = s.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(s); if (out.length >= n) break; }
  return out;
}
// 직접 스트림 큐레이션(한국에서도 잘 열리는 글로벌 CDN·https 위주, SomaFM 제외)
const RSWISS = s => `https://stream.srg-ssr.ch/m/${s}/mp3_128`;   // 스위스 공영(유럽 CDN, 매우 안정)
const RP = s => `https://stream.radioparadise.com/${s}`;          // Radio Paradise(글로벌 CDN)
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
// 라디오 즐겨찾기 / 숨김 (기기 저장)
const radioFavs = () => LS.get('jia_radio_favs', []);
const isRadioFav = url => radioFavs().some(f => f.url === url);
function toggleRadioFav(st) {
  let favs = radioFavs();
  if (favs.some(f => f.url === st.url)) { favs = favs.filter(f => f.url !== st.url); toast('즐겨찾기에서 뺐어요'); }
  else { favs = [...favs, { name: st.name, url: st.url }]; toast('즐겨찾기에 담았어요 ⭐'); }
  LS.set('jia_radio_favs', favs);
}
const radioHidden = () => LS.get('jia_radio_hidden', []);
const isRadioHidden = url => radioHidden().includes(url);
const hideRadio = url => LS.set('jia_radio_hidden', [...new Set([...radioHidden(), url])]);
function openRadio() {
  {
    const msg = { fav: 'FAV', list: '목록이 비었어요.' };
    return openReactSheet('radio', { key: 'rd', cats: RADIO_CATS.map(c => ({ k: c.k, label: c.label })), initial: (radioFavs().length ? RADIO_CATS[0] : RADIO_CATS[1]).k }, {
      mounted: () => renderRadioState(RADIO_LOADING), onLive: fn => { RADIO_LIVE.add(fn); return () => RADIO_LIVE.delete(fn); },
      load: k => { const cat = RADIO_CATS.find(c => c.k === k); if (!cat) return { items: [], empty: msg.list };
        if (cat.fav) return { items: radioFavs(), empty: msg.fav };
        if (cat.curated) return { items: RADIO_CURATED[cat.curated].filter(s => !isRadioHidden(s.url)), empty: msg.list };
        const pins = (cat.pin || []).filter(s => !isRadioHidden(s.url));
        return rbPlayable(cat.q, 18).then(l => ({ items: [...pins, ...l.filter(s => !isRadioHidden(s.url) && !pins.some(p => p.url === s.url)).slice(0, 14)], empty: '지금 재생 가능한 방송이 없어요. 검색을 이용해보세요.' }),
          () => ({ items: pins, empty: '목록을 불러오지 못했어요. 잠시 후 다시 시도해주세요.' })); },
      search: q => rbPlayable(`search?limit=60&hidebroken=true&order=votes&reverse=true&name=${encodeURIComponent(q)}`, 25)
        .then(l => ({ items: l.filter(s => !isRadioHidden(s.url)).slice(0, 15), empty: '재생 가능한 결과가 없어요.' }), () => ({ items: [], empty: '검색에 실패했어요.' })),
      isFav: isRadioFav, toggleFav: toggleRadioFav, play: s => Radio.play(s),
      hide: s => { hideRadio(s.url); toast('목록에서 삭제했어요'); } });
  }
}

/* 젖병 (수유 타이머에 통합 — 젖병 버튼으로 먹은 시간 카운트, 종류·ml은 시작 시 선택) */
function renderBottleUI() {
  FT.bot = true;return renderFeedR();
}
function openBottleModal() {
  let kind = BT.botKind || 'formula', ml = BT.botMl || 60;
  const running = BT.botOn;
  return openReactSheet('bottle', { key: 'bm' + Date.now(), kind, ml, running }, { go: (k2, m2) => { BT.botKind = k2; BT.botMl = m2; BT.botOn = true; LS.set('jia_bf', BT); closeModal();
    if (!running && BT.side !== 'B') tapSide('B'); else { renderBottleUI(); renderTimers(); } } });
}
/* ===== React 수유 탭 (web-react/src/FeedTab.jsx) ===== */
const FT = { status: false, pet: false, timers: false, bot: false, guide: false };
let FW = null, _petKey = '', _petSay = '';
function feedTabModel() {
  let parent = null, cf = null, name = '지아'; try { if (S.me) { parent = isParent(); cf = canFeed(); } name = shortName(); } catch (_) {}
  const m = { key: 'feedtab', parent, canFeed: cf, babyName: name, wd: WD.split(''), lullaby: Lullaby.current, radio: Radio.current ? { name: Radio.current.name, loading: RADIO_LOADING } : null,
    pet: null, hint: null, sides: null, timer: null, sleep: null, bot: null, week: null, guide: null };
  if (!S.me) return m;
  if (FT.pet) { const st = petState(), P = PET[st], full = fullness();
    if (st !== _petKey) { _petKey = st; _petSay = P.say[Math.floor(Math.random() * P.say.length)].replace('지아', shortName()); }
    const nx = nextFeedAt(), rem = nx ? (nx - Date.now()) / 6e4 : null;
    m.pet = { st, face: P.face, fx: P.fx, mood: P.mood, say: _petSay, full, name: shortName(), meName: nameOf(S.me.user_id),
      last: S.feeds[0] ? `마지막 맘마 ${ago(S.feeds[0].started_at)}` : '아직 맘마 기록이 없어요', next: nx ? `다음 예정 ${fmtTime(nx)} · ${rem >= 0 ? hm(rem) + ' 후' : hm(-rem) + ' 지남'}` : '' }; }
  if (FT.status) { const lastB = S.feeds.find(f => f.kind === 'breast');
    if ((isParent() || isGod()) && lastB?.detail) m.hint = `지난번 ${lastB.detail === 'L' ? '왼쪽' : '오른쪽'}으로 끝 → 이번엔 ${lastB.detail === 'L' ? '오른쪽' : '왼쪽'}부터 시작해요`; }
  if (FT.timers) {
    m.sides = {}; for (const s of ['L', 'R', 'B']) m.sides[s] = { run: BT.side === s, t: clock(sideSec(s)), sub: BT.side === s ? (s === 'B' ? '먹는 중 · 탭하면 정지' : '수유 중 · 탭하면 일시정지') : (BT.start ? '탭해서 계속' : '탭해서 시작') };
    const tot = sideSec('L') + sideSec('R');
    m.timer = { start: !!BT.start };
    if (BT.start) { const el = clock((Date.now() - BT.start) / 1000), remain = 60 - (Date.now() - BT.start) / 6e4;
      Object.assign(m.timer, { startAt: fmtTime(BT.start), el, bf: tot > 0 ? clock(tot) : null, f1: { over: remain <= 0, el, remain: hm(remain) } }); }
    m.sleep = SL.start ? { t: clock((Date.now() - SL.start) / 1000), sub: `${fmtTime(SL.start)}에 잠들었어요`, btn: '깼어요 · 저장' } : { t: '—', sub: '아기가 잠들면 눌러주세요', btn: '잠들었어요' }; }
  if (FT.bot && BT.botOn) m.bot = `${KINDS[BT.botKind || 'formula'].name}${BT.botMl ? ' ' + BT.botMl + 'ml' : ''}`;
  if (FW) { const { days, feeds } = FW, d0 = new Date(days[0] + 'T00:00:00+09:00'), d6 = new Date(days[6] + 'T00:00:00+09:00');
    m.week = { range: `${d0.getMonth() + 1}/${d0.getDate()} ~ ${d6.getMonth() + 1}/${d6.getDate()}`, atToday: fwEnd >= dkey(new Date()), feedsN: (feeds || []).length, parent: isParent() || isGod(),
      data: days.map(dk => { const fs = (feeds || []).filter(f => dkey(f.started_at) === dk), br = fs.filter(f => f.kind === 'breast');
        const fMl = fs.filter(f => f.kind === 'formula').reduce((a, f) => a + (f.amount_ml || 0), 0), pMl = fs.filter(f => f.kind === 'pumped').reduce((a, f) => a + (f.amount_ml || 0), 0);
        const lMin = Math.round(br.reduce((a, f) => a + (f.left_sec || 0) / 60, 0)), rMin = Math.round(br.reduce((a, f) => a + (f.right_sec || 0) / 60, 0));
        const dd = new Date(dk + 'T00:00:00+09:00');
        return { dk, cnt: fs.filter(f => f.kind !== 'pump').length, fMl, pMl, brN: br.length, brMin: lMin + rMin, lMin, rMin, lbl: (dd.getMonth() + 1) + '/' + dd.getDate(), date: dd.getDate(), dow: dd.getDay() }; }) }; }
  if (FT.guide) { const n = Math.max(0, ageDays(dkey(new Date())) ?? 0);
    m.guide = { name: shortName(), n, g: n <= 28 ? ['신생아 (0~4주)', '8~12회', '2~3시간'] : n <= 60 ? ['1~2개월', '8~10회', '2~3시간'] : n <= 90 ? ['2~3개월', '7~9회', '2.5~3.5시간'] : ['3개월 이후', '6~8회', '3~4시간'],
      today: S.feeds.filter(f => dkey(f.started_at) === dkey(new Date())).length, interval: hm(intervalMin()) }; }
  return m;
}
const FEED_ACT = {
  side: s => { if (s === 'B') { if (BT.side === 'B' || BT.botOn) tapSide('B'); else openBottleModal(); } else tapSide(s); },
  start: () => feedStartFn(), reset: () => feedResetFn(), save: () => feedSaveFn(), manual: () => openFeedPicker(), bottle: () => openBottleModal(),
  sleep: () => sleepBtnFn(), sleepManual: () => logModal({ kind: 'sleep' }),
  lullaby: id => { Lullaby.toggle(id); renderLullaby(); }, radio: () => { if (Radio.current) Radio.stop(); else openRadio(); },
  week: d => shiftFwWeek(d),
};
function renderFeedR() { const sl = document.getElementById('feedSlot'); if (sl) GiaReact.openSheet(sl, 'feedTab', feedTabModel(), FEED_ACT); }

/* 다음 수유 알림 (앱이 열려 있거나 백그라운드에 살아있을 때) */
let notiTimer;
function notiOn() { return LS.get('jia_noti', false) && 'Notification' in window && Notification.permission === 'granted'; }
let pushFeedOn = false;
async function renderNoti() {
  pushFeedOn = (await pushActive()) && prefs().feed;
  if (!$('#notiInfo')) return;
  const n = nextFeedAt();
  if (pushSupported()) {
    $('#notiInfo').innerHTML = pushFeedOn ? `켜짐 ✅ ${n ? `<b>${fmtTime(n)}</b>쯤 알려드릴게요.` : '수유를 기록하면 다음 시간을 알려드려요.'}<br><small>앱을 닫아도 알림이 와요.</small>`
      : `꺼짐 — 마지막 수유 후 ${hm(intervalMin())}이 지나면 알려드릴 수 있어요.`;
    $('#notiBtn').textContent = '알림 설정'; return;
  }
  $('#notiInfo').innerHTML = !('Notification' in window)
    ? '이 브라우저는 알림을 지원하지 않아요. 아이폰은 <b>홈 화면에 추가</b>한 앱에서만 알림이 와요.'
    : notiOn() ? `켜짐 ✅ ${n ? `<b>${fmtTime(n)}</b>에 알려드릴게요.` : '수유를 기록하면 다음 시간을 알려드려요.'}<br><small>앱을 완전히 종료하면 알림이 오지 않을 수 있어요.</small>`
    : `마지막 수유 후 ${hm(intervalMin())}이 지나면 알려드려요.`;
  $('#notiBtn').textContent = notiOn() ? '알림 끄기' : '알림 켜기';
}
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
function scheduleNotify() {
  clearTimeout(notiTimer); renderNoti();
  const n = nextFeedAt(); if (!n || !notiOn() || pushSupported()) return;
  const ms = n - Date.now(); if (ms < 0 || ms > 864e5) return;
  notiTimer = setTimeout(async () => {
    const title = `🍼 ${shortName()} 수유 시간이에요`, body = `마지막 수유(${fmtTime(S.feeds[0].started_at)}) 후 ${hm(intervalMin())}이 지났어요.`;
    try { const reg = await navigator.serviceWorker?.ready; reg ? reg.showNotification(title, { body, tag: 'feed', icon: 'icons/gia-192.png', badge: 'icons/gia-192.png', vibrate: [200, 100, 200] }) : new Notification(title, { body }); }
    catch { new Notification(title, { body }); }
    toast(title, 5000);
  }, ms);
}

/* =========================================================
 *  프로필 (인스타 스타일)
 * ========================================================= */
const avUrl = uid => { const ph = S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]); let m = S.members[uid] || (ph && S.memByPhone && S.memByPhone[ph]); let p = m?.avatar_path;
  if (!p && ph) p = Object.values(S.members).find(x => x.phone === ph && x.avatar_path)?.avatar_path;
  return p ? urlOf(p) : ''; };
function avHTML(uid, cls = 'av') {
  const u = avUrl(uid), n = nameOf(uid);
  return u ? `<img class="${cls}" src="${u}" alt="" data-act="prof" data-u="${uid}">`
           : `<span class="${cls}" data-act="prof" data-u="${uid}">${esc(n.slice(0, 1))}</span>`;
}
const samePerson = uid => { const ph = S.members[uid]?.phone; return Object.values(S.members).filter(m => m.phone === ph).map(m => m.user_id); };

function openLikers(pid) {
  const p = S.posts.find(x => x.id === pid);if (!p) return;
  const uids = likeUids(p.post_likes).filter(u => S.members[u]);
  return openReactSheet('likers', { people: uids.map(personM) }, { profile: u => openProfile(u) });
}
// 체류 시간 집계: 화면을 보고 있던 시간을 누적
let _activeStart = Date.now();
function flushActive() {
  if (!S.me) return;
  const now = Date.now(), secs = Math.round((now - _activeStart) / 1000); _activeStart = now;
  if (secs > 0 && secs < 7200) sb.rpc('add_active', { p_sec: secs }).then(() => { const m = S.members[S.me.user_id]; if (m) m.active_sec = (m.active_sec || 0) + secs; }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') _activeStart = Date.now(); else flushActive(); });
window.addEventListener('pagehide', flushActive);
const fmtDur = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}시간 ${m}분` : m ? `${m}분` : `${s}초`; };
// 가족 전체 각 부문 1등(사람 기준 합산) 전화번호: 방문·체류·좋아요받음·스토리·댓글·게시물
const mstat = (k, uids) => uids.reduce((a, u) => a + (((S.mstats || {})[k] || {})[u] || 0), 0);
function familyLeaders() {
  const byPhone = {}, u2p = {};
  Object.values(S.members).forEach(m => { if (!m.phone) return; u2p[m.user_id] = m.phone;
    const b = byPhone[m.phone] || (byPhone[m.phone] = { v: 0, a: 0, posts: 0, likes: 0, comments: 0, stories: 0 });
    b.v += m.visit_count || 0; b.a += m.active_sec || 0; });
  if (S.mstats) Object.entries(u2p).forEach(([uid, ph]) => { const b = byPhone[ph]; if (b) { b.posts += mstat('posts', [uid]); b.likes += mstat('likeGot', [uid]); } });
  else (S.posts || []).forEach(p => { const ph = u2p[p.created_by]; if (ph && byPhone[ph]) { byPhone[ph].posts++; byPhone[ph].likes += (p.post_likes || []).length; } });
  Object.entries(S.cmtByUid || {}).forEach(([uid, n]) => { const cp = u2p[uid]; if (cp && byPhone[cp]) byPhone[cp].comments += n; });
  (S.stories || []).forEach(s => { const ph = u2p[s.created_by]; if (ph && byPhone[ph]) byPhone[ph].stories++; });
  const top = k => { let bp = null, bm = 0; for (const [ph, b] of Object.entries(byPhone)) if (b[k] > bm) { bm = b[k]; bp = ph; } return bp; };
  return { visitKing: top('v'), timeKing: top('a'), likeKing: top('likes'), storyKing: top('stories'), commentKing: top('comments'), postKing: top('posts') };
}
// 특정 전화번호가 보유한 "왕" 배지들 HTML
const FAM_BADGES = [['visitKing', '👑', '방문왕', 'vk'], ['timeKing', '⏱️', '체류왕', 'tk'], ['likeKing', '❤️', '좋아요왕', 'lk'], ['storyKing', '✨', '스토리왕', 'sk'], ['commentKing', '💬', '댓글왕', 'ck'], ['postKing', '📷', '게시물왕', 'pk']];
// 가족 전체의 관심온도 랭킹 (사람 기준 합산, 온도 높은 순)
function giaRanking() {
  const byPhone = {};
  Object.values(S.members).forEach(m => { if (!m.phone) return; const b = byPhone[m.phone] || (byPhone[m.phone] = { phone: m.phone, uids: [], nick: m.nickname || '가족', visits: 0, active: 0, seen: null });
    b.uids.push(m.user_id); b.visits += m.visit_count || 0; b.active += m.active_sec || 0; if (m.last_seen && (!b.seen || m.last_seen > b.seen)) b.seen = m.last_seen; if (m.nickname) b.nick = m.nickname; });
  const now = Date.now();
  return Object.values(byPhone).map(b => {
    const daysAway = b.seen ? Math.floor((now - new Date(b.seen)) / 864e5) : null;
    const pc = S.mstats ? mstat('posts', b.uids) : S.posts.filter(p => b.uids.includes(p.created_by)).length;
    const cc = b.uids.reduce((a, u) => a + ((S.cmtByUid || {})[u] || 0), 0);
    const lk = S.mstats ? mstat('likeGave', b.uids) : S.posts.reduce((a, p) => a + (p.post_likes || []).filter(l => b.uids.includes(l.user_id)).length, 0);
    const sc = (S.stories || []).filter(s => b.uids.includes(s.created_by)).length;
    return { phone: b.phone, uid: b.uids[0], nick: b.nick, temp: giaTemp(b.visits, b.active, daysAway, pc, cc, lk, sc) };
  }).sort((a, b) => b.temp - a.temp);
}
// 방문 횟수 타이틀(뱃지) — 13단계
const GIA_TIERS = [
  [0, 'Gia 새싹', '🌱', '#49C17A'], [2, 'Gia 새내기', '🌿', '#5BBF6A'], [5, 'Gia 친구', '🌸', '#FF9BC4'],
  [10, 'Gia Lover', '💗', '#FF5FA2'], [20, 'Gia 찐팬', '💞', '#FF4D8D'], [35, 'Gia 팬클럽', '⭐', '#4AA3FF'],
  [55, 'Gia 열혈팬', '🌟', '#2E8BFF'], [80, 'Gia 준전문가', '🏅', '#A07CFF'], [120, 'Gia 전문가', '🏆', '#8E7CFF'],
  [170, 'Gia 마스터', '💎', '#36C5D0'], [250, 'Gia 레전드', '👑', '#C9A227'], [350, 'Gia 수호신', '🦄', '#FF8A3D'], [500, 'Gia 신화', '🔱', '#FFB020'],
];
// 지아 관심온도: 방문·체류로 오르고, 안 오면 식는다 (0~100°)
const GIA_BASE_TEMP = 36.5;   // 당근 매너온도처럼 기본 36.5°에서 시작
function giaTemp(visits, activeSec, daysAway, posts, comments, likes, stories) {
  const raw = (visits || 0) * 0.6 + (activeSec || 0) / 3600 * 1.2 + (posts || 0) * 1.2 + (comments || 0) * 0.6 + (likes || 0) * 0.5 + (stories || 0) * 1.0;   // 방문·체류·게시물·댓글·하트·스토리
  const up = (99 - GIA_BASE_TEMP) * (1 - Math.exp(-raw / 700));   // 활동할수록 36.5° 위로 상승(점근 99°) — 상승 난이도 5배
  const decay = daysAway != null && daysAway > 1 ? (daysAway - 1) * 2 : 0;   // 안 오면 천천히 식어요
  return Math.max(0, Math.min(99, Math.round((GIA_BASE_TEMP + up - decay) * 10) / 10));
}
function tempBand(t) {
  if (t >= 80) return { i: '🌋', t: '활활 타올라요', c: '#FF3D3D' };
  if (t >= 65) return { i: '🔥', t: '뜨거워요', c: '#FF5A2E' };
  if (t >= 50) return { i: '💗', t: '후끈해요', c: '#FF5FA2' };
  if (t >= 40) return { i: '🙂', t: '따뜻해요', c: '#FF9F40' };
  if (t >= 33) return { i: '😊', t: '포근해요', c: '#30C39E' };   // 기본 36.5°
  if (t >= 20) return { i: '🌤️', t: '미지근해요', c: '#F2C14E' };
  if (t >= 1) return { i: '❄️', t: '쌀쌀해요', c: '#5AA9FF' };
  return { i: '🧊', t: '차가워요', c: '#7FB5FF' };
}
async function openVisitHistory(uids, m) {
  const visits = uids.reduce((a, u) => a + (S.members[u]?.visit_count || 0), 0);
  const active = uids.reduce((a, u) => a + (S.members[u]?.active_sec || 0), 0);
  const seenTs = uids.map(u => S.members[u]?.last_seen).filter(Boolean).sort().pop();
  const daysAway = seenTs ? Math.floor((Date.now() - seenTs) / 864e5) : null;
  const pc = S.mstats ? mstat('posts', uids) : S.posts.filter(p => uids.includes(p.created_by)).length;
  const cc = uids.reduce((a, u) => a + ((S.cmtByUid || {})[u] || 0), 0);
  const lk = S.mstats ? mstat('likeGave', uids) : S.posts.reduce((a, p) => a + (p.post_likes || []).filter(l => uids.includes(l.user_id)).length, 0);
  const sc = (S.stories || []).filter(s => uids.includes(s.created_by)).length;
  const temp = giaTemp(visits, active, daysAway, pc, cc, lk, sc), band = tempBand(temp);
  const lead = familyLeaders(), vk = lead.visitKing === m.phone, tk = lead.timeKing === m.phone;
  {
    const badges = FAM_BADGES.filter(d => m.phone && lead[d[0]] === m.phone).map(d => ({ cls: d[3], i: d[1], t: d[2] }));
    const rank = giaRanking().map(r => ({ uid: r.uid, url: avUrl(r.uid) || '', av: nameOf(r.uid), name: r.nick || '가족', mine: r.phone === m.phone, temp: r.temp, band: tempBand(r.temp) }));
    return openReactSheet('visitHistory', { key: m.phone + ':' + Date.now(), nick: m.nickname || '가족', temp, band, badges, visits, dur: fmtDur(active), rank }, {
      open: u => { const mm = S.members[u]; if (mm) openVisitHistory(samePerson(u), mm); },
      load: async () => {
        let rows = []; try { const { data } = await sb.from('visit_log').select('visited_at').in('user_id', uids).order('visited_at', { ascending: false }).limit(120); rows = data || []; } catch (_) {}
        const now = Date.now();
        const d7 = rows.filter(r => now - new Date(r.visited_at) < 7 * 864e5).length, d14 = rows.filter(r => { const g = now - new Date(r.visited_at); return g >= 7 * 864e5 && g < 14 * 864e5; }).length;
        const note = daysAway != null && daysAway >= 7 ? { t: `🥀 ${daysAway}일째 안 왔어요 · 지아가 보고 싶대요`, c: '#E8893B' } : d7 >= 3 && d7 > d14 ? { t: '🔥 요즘 자주 와요!', c: '#FF5FA2' }
          : d14 > 0 && d7 < d14 ? { t: '📉 요즘 좀 뜸해졌어요', c: '#E8893B' } : { t: '🙂 꾸준히 오고 있어요', c: '#49C17A' };
        const byDay = {}; rows.forEach(r => { const k = dkey(r.visited_at); byDay[k] = (byDay[k] || 0) + 1; });
        const days = Object.keys(byDay).sort().reverse().slice(0, 30).map(k => { const d = new Date(k + 'T00:00:00+09:00'); return { label: `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`, n: byDay[k] }; });
        return { note, days }; } }, true);
  }
}
function openAvatarChooser() {
  // 카메라/사진변경 → 선택 모달 (갤러리 / 기본이미지로)
  const hasPhoto = !!avUrl(S.me.user_id);
  return openReactSheet('avatarChooser', { key: 'ac', hasPhoto }, {
    back: () => openProfile(S.me.user_id),
    upload: async f => { toast('프로필 사진 올리는 중...');
      try { const blob = await cropSquare(f, 400); const path = `${S.me.user_id}/avatar/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
        const { error: e2 } = await sb.rpc('set_profile', { p_avatar_path: path, p_bio: null }); if (e2) throw e2;
        await loadMembers(); refreshPeopleUI(); renderHeader(); openProfile(S.me.user_id); toast('프로필 사진을 바꿨어요');
      } catch (err) { toast('실패: ' + (err.message || err)); } },
    reset: async () => { if (!confirm('프로필 사진을 기본 이미지로 바꿀까요?')) return;
      const { error } = await sb.rpc('set_profile', { p_avatar_path: '', p_bio: null }); if (error) return toast(error.message);
      await loadMembers(); refreshPeopleUI(); renderHeader(); openProfile(S.me.user_id); toast('기본 이미지로 바꿨어요'); } });
}
function profileModel(uid) {   // openProfile과 같은 계산을 데이터로
  const m = S.members[uid]; if (!m) return null;
  const uids = samePerson(uid), mine = uids.includes(S.me.user_id);
  const visits = uids.reduce((a, u) => a + (S.members[u]?.visit_count || 0), 0);
  const active = uids.reduce((a, u) => a + (S.members[u]?.active_sec || 0), 0);
  const leaders = familyLeaders();
  const posts = S.posts.filter(p => uids.includes(p.created_by));
  const online = uids.some(u => S.online.has(u));
  const seenTs = uids.map(u => S.members[u]?.last_seen).filter(Boolean).sort().pop();
  const seenD = seenTs ? new Date(seenTs) : null;
  const daysAway = seenTs ? Math.floor((Date.now() - seenTs) / 864e5) : null;
  const wilt = daysAway != null && daysAway >= 7;
  const cmtCount = uids.reduce((a, u) => a + ((S.cmtByUid || {})[u] || 0), 0);
  const likeGiven = S.mstats ? mstat('likeGave', uids) : S.posts.reduce((a, p) => a + (p.post_likes || []).filter(l => uids.includes(l.user_id)).length, 0);
  const storyCnt = (S.stories || []).filter(s => uids.includes(s.created_by)).length;
  const temp = giaTemp(visits, active, daysAway, S.mstats ? mstat('posts', uids) : posts.length, cmtCount, likeGiven, storyCnt), band = tempBand(temp);
  const kingDefs = [['visitKing', '👑', '방문왕', 'vk'], ['timeKing', '⏱️', '체류왕', 'tk'], ['likeKing', '❤️', '좋아요왕', 'lk'], ['storyKing', '✨', '스토리왕', 'sk'], ['commentKing', '💬', '댓글왕', 'ck'], ['postKing', '📷', '게시물왕', 'pk']];
  return { key: uid + ':' + Date.now(), uid, mine, name: m.nickname || '가족', parent: m.role === 'parent', chonName: CHON[m.chon ?? 99].n, online, wilt, bio: m.bio || '',
    lastSeen: seenD ? `마지막 접속 ${seenD.getMonth() + 1}월 ${seenD.getDate()}일 ${seenD.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })} · ${shortAgo(seenTs)} 전` : (mine ? '' : '아직 접속 기록이 없어요'),
    avUrl: avUrl(uid) || '',
    stats: S.mstats ? { posts: mstat('posts', uids), media: mstat('media', uids), hearts: mstat('likeGot', uids) } : { posts: posts.length, media: posts.reduce((a, p) => a + p.post_photos.length, 0), hearts: posts.reduce((a, p) => a + likeUids(p.post_likes).length, 0) },
    kings: m.phone ? kingDefs.filter(d => leaders[d[0]] === m.phone).map(d => ({ cls: d[3], icon: d[1], label: d[2] })) : [],
    temp: { deg: temp, color: band.c, icon: band.i, text: band.t },
    posts: posts.map(p => { const f = [...p.post_photos].sort((a, b) => a.sort - b.sort)[0];
      return { id: p.id, bg: f ? (isVid(f) ? (f.poster ? urlOf(f.poster) : '') : dispUrl(f.path, 800)) : '', vsrc: f && isVid(f) ? (urlOf(f.path) || '') : '', text: f ? null : (p.caption || '').slice(0, 70),
        video: p.post_photos.some(isVid), multi: p.post_photos.length > 1, locked: p.max_chon === 0 }; }),
    _uids: uids, _m: m };
}
function openProfile(uid) {
  {
    const pm = profileModel(uid); if (!pm) return;
    const { _uids: uids, _m: m } = pm; delete pm._uids; delete pm._m;
    openReactSheet('profile', pm, {
      viewAvatar: () => { const u = avUrl(uid); if (u) openViewer(u, { name: 'profile' }); },
      visitHistory: () => openVisitHistory(uids, m),
      dm: () => openDM(uid),
      more: () => openUserActions(m.phone, m.nickname || '가족'),
      changePhoto: () => openAvatarChooser(),
      rename: () => openRename(),
      saveBio: async bio => { const { error } = await sb.rpc('set_profile', { p_avatar_path: null, p_bio: bio }); if (error) return toast(error.message);
        await loadMembers(); openProfile(S.me.user_id); toast('소개를 저장했어요'); },
      goPost: pid => { closeModal(); setTab('album'); S.albumFilter = 'all'; renderAlbum(); focusCard(pid, 'start', 1600); },
    }, true);
    return;
  }
}
function refreshPeopleUI() { renderHeader(); renderAlbum(); renderChat(); renderDay(); }
async function cropSquare(file, size) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); }
  const s = Math.min(src.width, src.height), c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d').drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, size, size);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
}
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
function petState() {
  if (BT.side) return 'eating';
  const sleepingLog = S.logs?.some(l => l.kind === 'sleep' && !l.ended_at) || !!SL.start;
  if (sleepingLog) return 'sleeping';
  const last = S.feeds[0]; if (!last) return 'none';
  const r = (Date.now() - new Date(last.started_at)) / 6e4 / intervalMin();
  return r < 0.35 ? 'full' : r < 0.8 ? 'ok' : r < 1 ? 'peckish' : 'hungry';
}
function fullness() { const last = S.feeds[0]; if (!last) return 0;
  const r = (Date.now() - new Date(last.started_at)) / 6e4 / intervalMin(); return Math.max(0, Math.min(100, Math.round((1 - r / 1.2) * 100))); }
let petKey = '';
function petPoke() {
  const box = $('#pet'), st = petState();
  const lines = st === 'hungry' ? ['응애~ 맘마!!', '쓰다듬어도 배고파요 😭'] : st === 'sleeping' ? ['쉿… 자고 있어요 🤫', '음냐음냐…'] :
    ['까꿍! 👶', '헤헤 간지러워요', `${nameOf(S.me.user_id)} 좋아요 💕`, '안아주세요~', '꺄르르~'];
  box.querySelector('.bubble').textContent = lines[Math.floor(Math.random() * lines.length)];
  const c = box.querySelector('.pet-char'); c.classList.remove('poke'); void c.offsetWidth; c.classList.add('poke');
  const fx = box.querySelector('.fx'); for (let i = 0; i < 4; i++) { const h = document.createElement('i'); h.className = 'pop'; h.textContent = st === 'sleeping' ? 'z' : '♥';
    h.style.left = (35 + Math.random() * 30) + '%'; h.style.animationDelay = (i * 0.12) + 's'; fx.appendChild(h); setTimeout(() => h.remove(), 1600); }
  navigator.vibrate?.(12);
}

/* =========================================================
 *  지아 캘린더: 일정·기념일·권장 예방접종 + 알림
 * ========================================================= */
const EVK = { vaccine: { i: '💉', n: '예방접종', c: '#FF8FA3' }, hospital: { i: '🏥', n: '병원', c: '#7DBDEB' }, checkup: { i: '🩺', n: '건강검진', c: '#8CCB5E' },
  anniv: { i: '🎉', n: '기념일', c: '#F5C84C' }, family: { i: '👨‍👩‍👧', n: '가족', c: '#B58AEB' }, etc: { i: '📌', n: '기타', c: '#C9BBAA' }, todo: { i: '📋', n: '할 일', c: '#9AA7B0' } };
S.events = [];S.calSel = dkey(new Date());S.calYM = S.calSel.slice(0, 7);
const addMonths = (k, n) => { const d = parseKey(k), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return dkey(d); };
const canEditEv = ev => isParent() || isMyUid(ev.created_by);
const devFilterEvents = rows => (!S.dev || isGod()) ? (rows || []) : (rows || []).filter(e => (e.vis_chon ?? 99) >= 0 && S.dev.chon <= (e.vis_chon ?? 99) && devSideOK(e.vis_side));
async function loadEvents() { const { data } = await sb.from('baby_events').select('*').order('starts_at'); S.events = devFilterEvents(data); renderCalTab(); }
const reloadEvents = debounce(loadEvents, 400);
function milestones() {
  const b = S.fam.baby_birth; if (!b) return [];
  const out = [50, 100, 200, 300, 500, 1000].map(n => ({ k: addDays(b, n), t: `생후 ${n}일`, i: '🎉', big: true }));
  for (let m = 1; m <= 24; m++) out.push({ k: addMonths(b, m), t: m % 12 === 0 ? (m === 12 ? '첫돌' : `${m / 12}번째 생일`) : `${m}개월`, i: m % 12 === 0 ? '🎂' : '🌙', big: m % 12 === 0 });
  return out;
}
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
const vaxDate = v => v.m != null ? addMonths(S.fam.baby_birth, v.m) : addDays(S.fam.baby_birth, v.d);
const vaxEvent = v => S.events.find(e => e.ref === v.key) || S.events.find(e => { if (e.ref || !['vaccine', 'checkup', 'hospital'].includes(e.kind)) return false;
  const t = (e.title || '').replace(/\s/g, '').toLowerCase(); return t === v.t.replace(/\s/g, '').toLowerCase() || (v.kw || []).some(k => t.includes(k)); });
const vaxEnd = v => v.to != null ? addMonths(S.fam.baby_birth, v.to) : v.dto != null ? addDays(S.fam.baby_birth, v.dto) : addMonths(vaxDate(v), 1);
const evDay = e => dkey(e.starts_at);
function itemsOn(k) {
  const ev = S.events.filter(e => evDay(e) === k && e.kind !== 'todo').map(e => ({ type: 'ev', e }));
  const ms = milestones().filter(m => m.k === k).map(m => ({ type: 'ms', m }));
  const vx = S.fam.baby_birth ? VAX.filter(v => !vaxEvent(v) && vaxDate(v) === k).map(v => ({ type: 'vx', v })) : [];
  return [...ms, ...ev, ...vx];
}
/* ===== 건강기록 ===== */
const HRK = { vaccine:{i:'💉',n:'예방접종'}, checkup:{i:'🩺',n:'영유아 검진'}, hospital:{i:'🏥',n:'병원 진료'}, test:{i:'🧪',n:'검사 결과'}, etc:{i:'📄',n:'기타'} };
async function loadHealth() {
  try { const { data } = await sb.from('health_records').select('*').order('record_date', { ascending:false, nullsFirst:false }).order('created_at', { ascending:false });
    S.health = Array.isArray(data) ? data : []; } catch (_) { S.health = []; }
  if (S.calView === 'health') renderHealth();
}
function renderHealth() {
  return renderCalTab();
}
async function openHealthFiles(files) {
  files = Array.isArray(files) ? files : []; if (!files.length) return toast('첨부된 서류가 없어요');
  const imgs = files.filter(f => f.type === 'image'), pdfs = files.filter(f => f.type === 'pdf');
  if (imgs.length) { const items = []; for (const f of imgs) { const u = await signPhoto(f.path); if (u) items.push({ src: u, name: f.name || 'gia', video: false }); } if (items.length) openViewer(items); }
  for (const f of pdfs) { const u = await signPhoto(f.path); if (!u) continue; try { if (isNative() && Cap.Plugins && Cap.Plugins.Browser) await Cap.Plugins.Browser.open({ url: u }); else window.open(u, '_blank'); } catch (_) { window.open(u, '_blank'); } }
}
async function openHealthDetail(o) {
  const files = o.files || [];
  return openReactSheet('healthDetail', { key: 'hd' + Date.now(), icon: o.icon, title: o.title, sub: o.sub || '', memo: o.memo || '', files, canEdit: !!o.canEdit },
    { add: () => { closeModal(); o.onAdd && o.onAdd(); }, ...HD_ACT });
}
function openHealthAdd(opt = {}) {
  const r = opt.rec || {}, ev = opt.event;
  const kind0 = r.kind || (ev ? (['vaccine','checkup','hospital'].includes(ev.kind) ? ev.kind : 'etc') : 'vaccine');
  const title0 = r.title || (ev ? ev.title : '');
  const date0 = r.record_date || (ev ? evDay(ev) : (S.calSel || dkey(new Date())));
  let pend = [];const existing = (Array.isArray(r.files) ? r.files : []).slice();
  return openReactSheet('healthAdd', { key: 'ha' + Date.now(), editing: !!r.id, title: title0, kind: kind0, date: date0, files: existing, memo: r.memo || '',
      kinds: Object.entries(HRK).map(([k, v]) => ({ k, i: v.i, n: v.n })), vis: { max: r.max_chon ?? 99, side: r.vis_side || null }, visEnv: VIS_ENV }, {
    toast: t => toast(t),
    save: async (f, step) => { try {
        const up = await uploadHealthFiles(f.pend, (i, n) => step(i, n)); step(0);
        const row = { title: f.title, kind: f.kind, record_date: f.date, files: [...f.existing, ...up], memo: f.memo,
          max_chon: f.vis_chon ?? 99, vis_side: f.vis_side || null, baby_id: S.babyId || null };
        if (ev) row.event_id = ev.id;
        if (r.id) { const { error } = await sb.from('health_records').update(row).eq('id', r.id); if (error) throw error; }
        else { row.family_id = VFAM || ACTIVE_FAM || S.me.family_id; const { error } = await sb.from('health_records').insert(row); if (error) throw error; }
        closeModal(); toast('건강기록을 저장했어요'); await loadHealth(); return true;
      } catch (err) { toast('저장 실패: ' + (err.message || err)); return false; } } });
}
async function uploadHealthFiles(pend, onStep) {
  const out = [];
  for (let i = 0; i < pend.length; i++) {
    const p = pend[i]; onStep && onStep(i + 1, pend.length);
    if (p.type === 'pdf') {
      const path = `${S.me.user_id}/health/${crypto.randomUUID()}.pdf`;
      await uploadResumable(path, p.file, 'application/pdf');
      out.push({ path, name: p.name, type: 'pdf' });
    } else {
      const { blob } = await compress(p.file, 2048, 0.9);
      const path = `${S.me.user_id}/health/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (error) throw error;
      out.push({ path, name: p.name, type: 'image' });
    }
  }
  return out;
}
async function signPhoto(path, ttl = 6 * 3600) { try { const { data } = await sb.storage.from('photos').createSignedUrl(path, ttl); return data?.signedUrl || ''; } catch (_) { return ''; } }
/* ===== React 캘린더 탭 (web-react/src/Calendar.jsx) ===== */
let CAL_HL = null, _calRev = 0;
// 서류 묶음: 주소 받기 / 누르면 크게 보기(사진) 또는 열기(PDF)
const HD_ACT = {
  sign: p => signPhoto(p),
  openDoc: async (files, i, urls) => { const f = files[i]; if (!f) return; if (f.type === 'pdf') return openHealthFiles([f]);
    const list = []; for (let j = 0; j < files.length; j++) { const x = files[j]; if (x.type === 'pdf') continue; const u = (urls && urls[x.path]) || (await signPhoto(x.path)); if (u) list.push({ src: u, name: x.name || 'gia', video: false, _i: j }); }
    if (!list.length) return toast('서류를 불러오지 못했어요');
    openViewer(list, { idx: Math.max(0, list.findIndex(x => x._i === i)) }); } };
function calItemM(x) {
  if (x.type === 'ms') return { type: 'ms', i: x.m.i, text: `${shortName()} ${x.m.t}` };
  if (x.type === 'vx') return { type: 'vx', key: x.v.key, ic: x.v.kind === 'checkup' ? '🩺' : '💉', t: x.v.t, note: x.v.note || '' };
  const e = x.e, k = EVK[e.kind] || EVK.etc;
  const rm = e.remind_min == null ? '' : ` · 🔔 ${remindLabel(e.remind_min, e.all_day)}`;
  return { type: 'ev', id: e.id, done: !!e.done, i: k.i, bg: k.c + '2e', title: e.title,
    pre: `${e.all_day ? '종일' : fmtTime(e.starts_at)}${rm}${e.remind_min != null && e.notify_scope !== 'all' ? ' · ' + scopeShort(e) : ''}`,
    badge: (e.vis_chon ?? 99) !== 99 || e.vis_side ? cmtBadge(e.vis_chon, e.vis_side) : null,
    post: `${e.memo ? ' · ' + e.memo : ''} · ${nameOf(e.created_by)}` };
}
const todoBadge = t => (t.vis_chon ?? 99) !== 99 || t.vis_side ? cmtBadge(t.vis_chon, t.vis_side) : null;
function calVaxM(now) {
  if (!S.fam.baby_birth) return { noBirth: true };
  const b = S.fam.baby_birth, days = Math.round((parseKey(now) - parseKey(b)) / 864e5);
  let mo = 0; while (addMonths(b, mo + 1) <= now) mo++;
  const dIn = Math.round((parseKey(now) - parseKey(addMonths(b, mo))) / 864e5);
  const soon = addDays(now, 90);
  const left = k => { const n = Math.round((parseKey(k) - parseKey(now)) / 864e5); return n <= 0 ? '오늘까지' : `${n}일 남음`; };
  const rows = VAX.map(v => { const e = vaxEvent(v), st = vaxDate(v), en = vaxEnd(v);
    const done = e && (e.done || evDay(e) < now), plan = e && !done;
    const grp = done ? 'done' : plan ? 'plan' : (st <= now && now <= en) ? 'now' : en < now ? 'miss' : st <= soon ? 'soon' : 'later';
    const when = e ? fmtDate(evDay(e)) : grp === 'now' ? `~ ${fmtDate(en)} · ${left(en)}` : grp === 'soon' ? `${fmtDate(st)}부터` : `${fmtDate(st)} ~ ${fmtDate(en)}`;
    return { key: v.key, evId: e ? e.id : null, grp, ic: v.kind === 'checkup' ? '🩺' : '💉', t: v.t, note: v.note || '', when,
      info: v.info && (grp === 'now' || grp === 'soon' || grp === 'plan') ? v.info : null, planSoon: grp === 'plan' && st <= soon }; });
  return { name: shortName(), age: days < 31 ? { main: `생후 ${days}일` } : { main: `생후 ${mo}개월${dIn ? ` ${dIn}일` : ''}`, small: `(${days}일)` }, rows };
}
function calModel() {
  const view = S.calView || 'cal', m = { key: 'cal', rev: ++_calRev, view, hl: CAL_HL, cal: null, todo: null, health: null };
  if (view === 'cal') {
    const [y, mm] = S.calYM.split('-').map(Number);
    const first = new Date(y, mm - 1, 1), days = new Date(y, mm, 0).getDate(), today = dkey(new Date()), cells = [];
    for (let d = 1; d <= days; d++) { const k = `${y}-${pad(mm)}-${pad(d)}`, its = itemsOn(k), ms = its.find(x => x.type === 'ms' && x.m.big);
      cells.push({ k, d, today: k === today, sel: k === S.calSel, dow: new Date(y, mm - 1, d).getDay(), ms: ms ? ms.m.i : null,
        dots: its.filter(x => x.type !== 'ms').slice(0, 3).map(x => x.type === 'ev' ? { c: EVK[x.e.kind].c, faded: !!x.e.done } : { vx: 1 }) }); }
    const k = S.calSel, n = ageDays(k);
    const now = dkey(new Date()), until = addDays(now, 60), up = [];
    S.events.filter(e => e.kind !== 'todo' && evDay(e) >= now && evDay(e) <= until && !e.done).forEach(e => up.push({ k: evDay(e), type: 'ev', e }));
    milestones().filter(x => x.big && x.k >= now && x.k <= until).forEach(x => up.push({ k: x.k, type: 'ms', m: x }));
    if (S.fam.baby_birth) VAX.filter(v => !vaxEvent(v) && vaxDate(v) >= now && vaxDate(v) <= until).forEach(v => up.push({ k: vaxDate(v), type: 'vx', v }));
    up.sort((a, b) => a.k.localeCompare(b.k));
    m.cal = { label: `${y}년 ${mm}월`, wd: WD.split(''), blanks: first.getDay(), cells,
      day: { k, date: fmtDate(k), age: n != null && n >= 0 ? ageLabel(n) : null, items: itemsOn(k).map(calItemM),
        todos: S.events.filter(e => e.kind === 'todo' && !e.done).map(t => ({ id: t.id, title: t.title, memo: t.memo || '', badge: todoBadge(t) })),
        done: S.events.filter(e => e.kind === 'todo' && e.done).map(t => ({ id: t.id, title: t.title, canDel: canEditEv(t) })) },
      upcoming: up.map(x => ({ label: dLabel(x.k), item: calItemM(x) })), vax: calVaxM(now) };
  } else if (view === 'todo') {
    const sd = t => { const k = dkey(t); return `${+k.slice(5, 7)}/${+k.slice(8, 10)}`; };
    const all = [...S.events.filter(e => e.kind === 'todo')].sort((a, b) => (a.done - b.done) || (new Date(b.created_at) - new Date(a.created_at)));
    const row = t => ({ id: t.id, title: t.title, done: !!t.done, memo: t.memo || '', badge: todoBadge(t),
      sub: `등록 ${sd(t.created_at)}${t.done ? ` · 완료 ${t.done_at ? sd(t.done_at) : '✓'}` : ' · 진행 중'}` });
    m.todo = { open: all.filter(t => !t.done).map(row), done: all.filter(t => t.done).map(row) };
  } else {
    if (S.health == null) m.health = { loading: true };
    else {
      const canAdd = isParent() || isGod() || (S.me && (S.me.chon ?? 99) <= 2), recs = S.health || [], byEv = {};
      recs.forEach(r => { if (r.event_id) (byEv[r.event_id] ||= []).push(r); });
      const entries = [];
      (S.events || []).filter(e => ['vaccine', 'checkup', 'hospital'].includes(e.kind)).forEach(ev => { const k = EVK[ev.kind] || EVK.etc, nf = (byEv[ev.id] || []).flatMap(d => Array.isArray(d.files) ? d.files : []).length;
        entries.push({ date: evDay(ev), t: 'ev', id: ev.id, i: k.i, title: ev.title, sub: `${k.n} · ${fmtDate(evDay(ev))} · 서류 ${nf}개`, clip: nf > 0, canHold: canAdd }); });
      recs.filter(r => !r.event_id).forEach(r => { const k = HRK[r.kind] || HRK.etc, nf = (Array.isArray(r.files) ? r.files : []).length;
        entries.push({ date: r.record_date || dkey(r.created_at), t: 'rec', id: r.id, i: k.i, title: r.title, sub: `${k.n}${r.record_date ? ' · ' + fmtDate(r.record_date) : ''} · 서류 ${nf}개`, memo: r.memo || '', clip: nf > 0, canHold: canAdd }); });
      entries.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      m.health = { canAdd, entries };
    }
  }
  return m;
}
const evById = id => (S.events || []).find(x => String(x.id) === String(id));
const CAL_ACT = {
  setView: (v, top) => { S.calView = v; renderCalTab(); updateAddBtn(); if (top) mainTop(); },
  month: d => { S.calYM = addMonths(S.calYM + '-01', d).slice(0, 7); renderCalTab(); },
  today: () => { S.calSel = dkey(new Date()); S.calYM = S.calSel.slice(0, 7); renderCalTab(); },
  select: k => { S.calSel = k; renderCalTab(); },
  addEvent: k => openEventForm({ date: k }), addTodo: () => openTodoForm(), addVx: key => openEventForm({ vx: VAX.find(v => v.key === key) }),
  detail: id => { const ev = evById(id); if (ev) openEventDetail(ev); },
  todoDone: async (id, v) => { const { error } = await sb.from('baby_events').update(v ? { done: true, done_at: new Date().toISOString() } : { done: false, done_at: null }).eq('id', id);
    if (error) { toast('처리 실패: ' + error.message); return false; } toast(v ? '할 일 완료! 👏' : '다시 할 일로 옮겼어요'); await loadEvents(); return true; },
  todoDel: async id => { if (!confirm('이 완료 항목을 삭제할까요?')) return; await sb.from('baby_events').delete().eq('id', id); await loadEvents(); },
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
function renderCalR() { const sl = document.getElementById('calSlot'); if (sl) GiaReact.openSheet(sl, 'calTab', calModel(), CAL_ACT); }
// 일정 추가·수정 시트 (Calendar.jsx EventForm)
function openEventFormR({ e, editing, day, time, allDay, kind, rmin, vx }) {
  if (editing && !canEditEv(e)) { const k = EVK[e.kind] || EVK.etc;
    return openReactSheet('calEvent', { key: 'ef' + Date.now(), ro: true, icon: k.i, title: e.title, when: `${fmtDate(day)} ${e.all_day ? '종일' : fmtTime(e.starts_at)}`, memo: e.memo || '', owner: nameOf(e.created_by) }, {}); }
  const scopes = [['all', '👨‍👩‍👧 가족 모두'], ['me', '🙋 나만'], ['parents', '👑 엄마·아빠만'], ...[1, 2].map(c => ['chon:' + c, `${CHON[c].n}까지 (${CHON[c].who})`]), ['people', '✅ 사람 직접 선택…']];
  const cur = e.notify_scope === 'chon' ? 'chon:' + e.notify_chon : (e.notify_scope || 'all');
  const phones = otherPhonesAll();
  const people = phones.map(p => { const mm = personByPhone(p); return { phone: p, uid: mm.user_id, url: avUrl(mm.user_id) || '', avName: nameOf(mm.user_id), name: mm.nickname || '가족', me: p === S.me.phone, chon: CHON[mm.chon ?? 99]?.n || '' }; });
  const readScope = (v, picked) => v.startsWith('chon:') ? { notify_scope: 'chon', notify_chon: +v.slice(5), notify_phones: [] }
    : v === 'people' ? { notify_scope: 'people', notify_chon: null, notify_phones: phones.filter(p => picked.includes(p)) } : { notify_scope: v, notify_chon: null, notify_phones: [] };
  openReactSheet('calEvent', { key: 'ef' + Date.now(), editing, title: e.title || vx?.t || '', kind, kinds: Object.entries(EVK).map(([k, v]) => ({ k, i: v.i, n: v.n })),
    day, time, allDay: !!allDay, remind0: REMINDS.some(r => r[0] === rmin) ? String(rmin ?? '') : '', reminds: REMINDS,
    scope: scopes.some(o => o[0] === cur) ? cur : 'all', scopes, people, picked: e.notify_phones || [S.me.phone],
    memo: e.memo || (vx?.note ? '권장 시기: ' + vx.note : ''), done: !!e.done, vis: { max: e.vis_chon ?? 99, side: e.vis_side || null }, visEnv: VIS_ENV }, {
    readScope,
    visWho: (mx, sd) => mx === -1 ? '나만 볼 수 있어요 (다른 가족에게 숨김)' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`,
    hint: (v, all, sc) => { const who = notifyWho(sc); return v === '' ? '알림 없이 캘린더에만 표시돼요.' : `🔔 ${remindLabel(+v, all)}에 알림 → ${who.length ? who.join(', ') : '아무도 없음'}`; },
    save: async f => {
      const d = f.day || day;
      const starts_at = fromLocalInput(`${d}T${f.allDay ? '09:00' : (f.time || '10:00')}`).toISOString();
      const row = { title: f.title, kind: f.kind, starts_at, all_day: f.allDay, remind_min: f.remind === '' ? null : +f.remind, ...f.scope, vis_chon: f.vis_chon, vis_side: f.vis_side, memo: f.memo };
      if (editing) row.done = f.done; else if (vx) row.ref = vx.key;
      const { error } = await (editing ? sb.from('baby_events').update(row).eq('id', e.id) : sb.from('baby_events').insert(row));
      if (error) return '저장 실패: ' + error.message;
      closeModal(); S.calSel = d; S.calYM = d.slice(0, 7); await loadEvents();
      toast(editing ? '일정을 수정했어요' : '일정을 추가했어요');
      if (row.remind_min != null && !(await pushActive())) setTimeout(() => toast('🔔 알림을 받으려면 위쪽 종 아이콘에서 알림을 켜주세요', 4000), 1200);
      return null; },
    del: async () => { if (!confirm('이 일정을 삭제할까요?')) return;
      const { error } = await sb.from('baby_events').delete().eq('id', e.id);
      if (error) return toast('삭제 실패: ' + error.message);
      closeModal(); await loadEvents(); toast('일정을 삭제했어요'); } });
}
function renderCalTab() {
  if (!$('#p-cal') || !S.me) return;
  S.calView ||= 'cal';
  if (S.calView === 'health' && S.health == null) loadHealth();return renderCalR();
}
function renderVaxBox(now) {
  const box = $('#cmVax'); if (!box) return;
  if (!S.fam.baby_birth) { box.innerHTML = '<h3>💉 예방접종 · 건강검진</h3><p class="muted">설정에서 아기 생일을 넣으면 개월수에 맞춰 알려드려요.</p>'; return; }
  const b = S.fam.baby_birth, days = Math.round((parseKey(now) - parseKey(b)) / 864e5);
  let mo = 0; while (addMonths(b, mo + 1) <= now) mo++;
  const dIn = Math.round((parseKey(now) - parseKey(addMonths(b, mo))) / 864e5);
  const age = days < 31 ? `생후 ${days}일` : `생후 ${mo}개월${dIn ? ` ${dIn}일` : ''} <small>(${days}일)</small>`;
  const soon = addDays(now, 90);
  const rows = VAX.map(v => { const e = vaxEvent(v), st = vaxDate(v), en = vaxEnd(v);
    const done = e && (e.done || evDay(e) < now), plan = e && !done;
    const grp = done ? 'done' : plan ? 'plan' : (st <= now && now <= en) ? 'now' : en < now ? 'miss' : st <= soon ? 'soon' : 'later';
    return { v, e, st, en, grp }; });
  const left = k => { const n = Math.round((parseKey(k) - parseKey(now)) / 864e5); return n <= 0 ? '오늘까지' : `${n}일 남음`; };
  const row = r => { const v = r.v, ic = v.kind === 'checkup' ? '🩺' : '💉';
    const when = r.e ? fmtDate(evDay(r.e)) : r.grp === 'now' ? `~ ${fmtDate(r.en)} · ${left(r.en)}` : r.grp === 'soon' ? `${fmtDate(r.st)}부터` : `${fmtDate(r.st)} ~ ${fmtDate(r.en)}`;
    const badge = r.grp === 'done' ? '<span class="st done">완료</span>' : r.grp === 'plan' ? '<span class="st plan">예정</span>' : r.grp === 'now' ? '<span class="st now">지금</span>' : r.grp === 'miss' ? '<span class="st past">지남</span>' : '';
    return `<div class="vxr ${r.grp}" ${r.e ? `data-ev="${r.e.id}"` : `data-vx="${v.key}"`}><span class="vx-ic">${ic}</span><div><b>${esc(v.t)}</b><small>${esc(v.note || '')} · ${when}</small>${v.info && (r.grp === 'now' || r.grp === 'soon' || r.grp === 'plan') ? `<em class="vx-info">${esc(v.info)}</em>` : ''}</div>${badge}
      ${r.e ? '' : `<button class="ghost sm" data-vxadd="${v.key}">일정 추가</button>`}</div>`; };
  const g = k => rows.filter(r => r.grp === k);
  const now_ = [...g('now'), ...g('plan').filter(r => r.st <= soon)], soon_ = g('soon'), miss = g('miss'), done = g('done');
  const sec = (title, list, cls = '') => list.length ? `<div class="vx-sec ${cls}"><div class="vx-sh">${title} <small>${list.length}</small></div>${list.map(row).join('')}</div>` : '';
  box.innerHTML = `<h3>💉 예방접종 · 건강검진</h3>
    <div class="vx-age">👶 ${esc(shortName())} ${age}</div>
    ${now_.length ? sec('지금 챙길 것', now_, 'hot') : '<p class="muted" style="margin:6px 0 10px">지금 시기에 맞을 접종·검진은 없어요. 👍</p>'}
    ${sec('곧 다가와요 <span class="muted">· 3개월 안</span>', soon_)}
    ${miss.length ? `${sec('놓친 것 같아요', miss, 'miss')}<p class="muted vx-tip">이미 맞았다면 일정에 기록해 두세요. 늦었어도 처음부터 다시 맞지 않고 남은 차수만 이어서 맞으면 돼요. 소아청소년과와 상담하세요.</p>` : ''}
    <button type="button" class="ghost sm vx-all" id="vxAllBtn">${S.vxAll ? '전체 일정 접기 ▴' : `전체 일정 보기 ▾ <small class="muted">완료 ${done.length} · 전체 ${rows.length}</small>`}</button>
    ${S.vxAll ? `<div class="vx-sec">${rows.map(row).join('')}</div>` : ''}
    <p class="muted" style="margin:10px 0 0;line-height:1.5;font-size:11.5px">질병관리청 2026 표준예방접종일정·국민건강보험공단 영유아 건강검진 기준 참고용이에요. 국가예방접종과 영유아검진은 무료예요. 정확한 날짜는 소아청소년과와 <a href="https://nip.kdca.go.kr" target="_blank" rel="noopener" style="color:var(--accent2)">예방접종도우미</a>에서 확인하세요.</p>`;
  const ab = $('#vxAllBtn'); if (ab) ab.onclick = () => { S.vxAll = !S.vxAll; renderVaxBox(now); };
}
function dLabel(k) { const t = dkey(new Date()), diff = Math.round((parseKey(k) - parseKey(t)) / 864e5);
  return `${fmtDate(k)} · ${diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === 2 ? '모레' : `D-${diff}`}`; }
// 알림 받을 사람: 모두 / 나만 / 엄마·아빠 / n촌까지 / 사람 선택
const otherPhonesAll = () => [S.me.phone, ...otherPhones()];
function notifyWho(sc) {
  const people = {}; Object.values(S.members).forEach(m => { people[m.phone] ||= m; });
  return Object.values(people).filter(m => sc.notify_scope === 'me' ? m.phone === S.me.phone : sc.notify_scope === 'parents' ? m.role === 'parent'
    : sc.notify_scope === 'chon' ? (m.role === 'parent' || m.chon <= sc.notify_chon) : sc.notify_scope === 'people' ? sc.notify_phones.includes(m.phone) : true)
    .map(m => m.phone === S.me.phone ? '나' : (m.nickname || '가족'));
}
const scopeShort = e => e.notify_scope === 'me' ? '나만' : e.notify_scope === 'parents' ? '엄마·아빠' : e.notify_scope === 'chon' ? `${visShort(e.notify_chon)}까지`
  : e.notify_scope === 'people' ? `${(e.notify_phones || []).length}명` : '모두';
const REMINDS = [[null, '알림 없음'], [0, '일정 시각'], [30, '30분 전'], [60, '1시간 전'], [120, '2시간 전'], [1440, '하루 전'], [2880, '이틀 전'], [10080, '일주일 전']];
const remindLabel = (m, allDay) => allDay ? (m === 0 ? '당일 오전 9시' : m === 1440 ? '전날 오전 9시' : m === 2880 ? '이틀 전 오전 9시' : m === 10080 ? '일주일 전 오전 9시' : REMINDS.find(r => r[0] === m)?.[1] || '') : (REMINDS.find(r => r[0] === m)?.[1] || `${m}분 전`);
function openTodoForm(todo) {
  const t = todo || {}, editing = !!todo, vv = t.vis_chon ?? 99;
  return openReactSheet('calTodo', { key: 'td' + Date.now(), editing, title: t.title || '', memo: t.memo || '', vis: { max: vv, side: t.vis_side || null }, visEnv: VIS_ENV }, {
    who: (mx, sd) => mx === -1 ? '나만 볼 수 있어요' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`,
    save: async r => {
      const row = { title: r.title, kind: 'todo', all_day: true, starts_at: editing ? t.starts_at : new Date().toISOString(), memo: r.memo, vis_chon: r.vis_chon, vis_side: r.vis_side, remind_min: null, notify_scope: 'all' };
      if (editing) row.done = t.done;
      const { error } = await (editing ? sb.from('baby_events').update(row).eq('id', t.id) : sb.from('baby_events').insert(row));
      if (error) return '저장 실패: ' + error.message;
      closeModal(); await loadEvents(); toast(editing ? '수정했어요' : '할 일을 추가했어요'); return null; },
    del: async () => { if (!confirm('이 할 일을 삭제할까요?')) return; await sb.from('baby_events').delete().eq('id', t.id); closeModal(); await loadEvents(); } });
}
function openEventDetail(ev) {
  if (!ev) return;
  const isTodo = ev.kind === 'todo', k = EVK[ev.kind] || EVK.etc;
  const when = isTodo ? `등록 ${fmtDate(dkey(ev.created_at))}` : (ev.all_day ? `${fmtDate(evDay(ev))} · 종일` : `${fmtDate(evDay(ev))} · ${fmtTime(ev.starts_at)}`);
  const rows = [['📅', isTodo ? '등록일' : '일시', esc(when)]];
  if (!isTodo && ev.remind_min != null) rows.push(['🔔', '알림', esc(remindLabel(ev.remind_min, ev.all_day) + (ev.notify_scope !== 'all' ? ' · ' + scopeShort(ev) : ''))]);
  rows.push(['👁️', '공개 범위', esc(((ev.vis_chon ?? 99) !== 99 || ev.vis_side) ? whoCanSee(ev.vis_chon, ev.vis_side).join(', ') : '가족 모두')]);
  if (ev.memo) rows.push(['📝', '메모', esc(ev.memo)]);
  rows.push(['🙋', '만든 사람', esc(nameOf(ev.created_by))]);
  if (isTodo) rows.push(['✅', '상태', ev.done ? `완료${ev.done_at ? ' · ' + fmtDate(dkey(ev.done_at)) : ''}` : '진행 중']);
  else if (ev.done) rows.push(['✅', '상태', '완료']);
  const canEdit = canEditEv(ev);
  {   // React 상세 시트 (Calendar.jsx EventDetail)
    const rr = [['📅', isTodo ? '등록일' : '일시', when]];
    if (!isTodo && ev.remind_min != null) rr.push(['🔔', '알림', remindLabel(ev.remind_min, ev.all_day) + (ev.notify_scope !== 'all' ? ' · ' + scopeShort(ev) : '')]);
    rr.push(['👁️', '공개 범위', ((ev.vis_chon ?? 99) !== 99 || ev.vis_side) ? whoCanSee(ev.vis_chon, ev.vis_side).join(', ') : '가족 모두']);
    if (ev.memo) rr.push(['📝', '메모', ev.memo]);
    rr.push(['🙋', '만든 사람', nameOf(ev.created_by)]);
    if (isTodo) rr.push(['✅', '상태', ev.done ? `완료${ev.done_at ? ' · ' + fmtDate(dkey(ev.done_at)) : ''}` : '진행 중']);
    else if (ev.done) rr.push(['✅', '상태', '완료']);
    let docs = null;
    return openReactSheet('calDetail', { key: 'ed' + ev.id + Date.now(), icon: k.i, kindName: k.n || '일정', color: k.c, title: ev.title, done: !!ev.done,
      rows: rr.map(([ic, l, v]) => ({ ic, l, v })), canEdit, hasDocs: ['vaccine', 'checkup', 'hospital'].includes(ev.kind),
      doneLabel: ev.done ? '↩️ ' + (isTodo ? '다시 할 일로' : '완료 취소') : (isTodo ? '✅ 완료' : '✅ 완료로 표시') }, {
      toggleDone: async () => { const nd = !ev.done; const { error } = await sb.from('baby_events').update({ done: nd, done_at: nd ? new Date().toISOString() : null }).eq('id', ev.id);
        if (error) return toast('처리 실패: ' + error.message); closeModal(); toast(nd ? (isTodo ? '할 일 완료! 👏' : '완료로 표시했어요') : '다시 예정으로 바꿨어요'); await loadEvents(); },
      edit: () => { closeModal(); isTodo ? openTodoForm(ev) : openEventForm({ ev }); },
      del: async () => { if (!confirm('정말 삭제할까요?')) return; await sb.from('baby_events').delete().eq('id', ev.id); closeModal(); toast('삭제했어요'); await loadEvents(); },
      loadDocs: async () => { try { const { data } = await sb.from('health_records').select('*').eq('event_id', ev.id).order('created_at'); docs = data || [];
          return docs.flatMap(d => (Array.isArray(d.files) ? d.files : []).map(f => ({ ...f, _d: d, canDel: !isGod() && (isParent() || isMyUid(d.created_by)) }))); } catch (_) { return null; } },
      delDoc: async r => { if (!r || !r.canDel || !confirm('이 서류를 삭제할까요?')) return false;
        const d = r._d, next = (d.files || []).filter(f => f.path !== r.path);
        const { error } = await sb.from('health_records').update({ files: next }).eq('id', d.id);
        if (error) { toast('삭제 실패: ' + error.message); return false; }
        d.files = next; try { await sb.storage.from('photos').remove([r.path]); } catch (_) {}
        toast('서류를 삭제했어요'); loadHealth && loadHealth(); return true; },
      addDoc: () => { closeModal(); const d = docs && (docs.find(x => (x.files || []).length) || docs[0]); d ? openHealthAdd({ rec: d }) : openHealthAdd({ event: ev }); },
      ...HD_ACT });
  }
}
function openEventForm({ ev, date, vx } = {}) {
  const e = ev || {}, editing = !!ev;
  const day = editing ? evDay(e) : (vx ? vaxDate(vx) : date || S.calSel);
  const time = editing && !e.all_day ? toLocalInput(e.starts_at).slice(11, 16) : '10:00';
  const allDay = editing ? e.all_day : !!vx;
  const kind = e.kind || (vx ? (vx.kind || 'vaccine') : 'etc');
  const rmin = editing ? e.remind_min : (vx ? 1440 : 60);
  return openEventFormR({ e, editing, day, time, allDay, kind, rmin, vx });
}

/* =========================================================
 *  가족 대화방 + 접속자
 * ========================================================= */
/* =========================================================
 *  대화: 가족 단톡 + 1:1 DM + 단체방 (인스타 DM 구조)
 * ========================================================= */
S.room = 'family';S.chatView = 'inbox';S.allMsgs = [];S.msgs = [];S.reads = {};S.readsReady = false;S.rx = {};S.rooms = {};S.cleared = {};S.typing = {};
const dmRoom = phone => 'dm:' + [S.me.phone, phone].sort().join('-');
const personByPhone = ph => Object.values(S.members).find(m => m.phone === ph && m.avatar_path) || Object.values(S.members).find(m => m.phone === ph);
const otherPhones = () => [...new Set(Object.values(S.members).map(m => m.phone))].filter(p => p !== S.me.phone);
const famOut = () => S.famOut || new Set();
// 그룹 대화방(가족·친가·외가)은 "가까운 가족"만 — 부모(chon0)·가족(chon1). 친척(2)·친구(99)는 제외.
const myChonEff = () => isGod() ? 0 : (S.dev && S.dev.chon !== 'god' ? S.dev.chon : (S.me?.chon ?? 99));
const isCloseFam = m => (m.role === 'parent') || ((m.chon ?? 99) <= 1);
const inFamily = () => myChonEff() <= 1 && !famOut().has(S.me.phone);
const sideRoomPhones = s => [...new Set(Object.values(S.members).filter(m => isCloseFam(m) && (m.role === 'parent' || m.side === 'B' || m.side === s)).map(m => m.phone))];
const canSeeSideRoom = s => myChonEff() <= 1 && ((S.dev && !isGod()) ? (S.dev.chon === 0 || (S.dev.side || 'B') === 'B' || S.dev.side === s) : (realParent() || S.me?.side === 'B' || S.me?.side === s));
const isVirtualRoom = r => r === 'family' || r === 'paternal' || r === 'maternal';
const roomPhones = room => room === 'family' ? [...new Set(Object.values(S.members).filter(isCloseFam).map(m => m.phone))].filter(p => !famOut().has(p))
  : room === 'paternal' ? sideRoomPhones('P') : room === 'maternal' ? sideRoomPhones('M')
  : room.startsWith('dm:') ? room.slice(3).split('-') : (S.rooms[room]?.phones || []);
const roomPeer = room => { if (!room.startsWith('dm:')) return null; const ph = room.slice(3).split('-').find(p => p !== S.me.phone) || S.me.phone; return personByPhone(ph); };
function roomName(room) {
  if (room === 'family') return S.rooms[room]?.name || '가족 대화방';
  if (room === 'paternal') return S.rooms[room]?.name || '친가 대화방';
  if (room === 'maternal') return S.rooms[room]?.name || '외가 대화방';
  if (room.startsWith('dm:')) return roomPeer(room)?.nickname || '가족';
  const r = S.rooms[room]; if (r?.name) return r.name;
  const names = roomPhones(room).filter(p => p !== S.me.phone).map(p => personByPhone(p)?.nickname || '가족');
  return names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` 외 ${names.length - 3}명` : '') : '나만 남은 방';
}
function roomAvatar(room, big = true) {
  if (room.startsWith('dm:')) { const p = roomPeer(room); const on = p && isOnline(p.phone);
    return `<span class="av-w">${p ? avHTML(p.user_id, 'av-m') : ''}${on ? '<i class="ondot"></i>' : ''}</span>`; }
  const all = roomPhones(room).filter(p => p !== S.me.phone).map(personByPhone).filter(Boolean);
  if (!all.length) return `<span class="av-g ${big ? '' : 'sm'}"><span class="av-s emoji">👨‍👩‍👧</span></span>`;
  const ps = all.slice(0, 2), extra = all.length - ps.length;
  return `<span class="av-g ${big ? '' : 'sm'}">${ps.map(p => avHTML(p.user_id, 'av-s')).join('')}${extra > 0 ? `<span class="av-s more">+${extra}</span>` : ''}</span>`;
}
const isOnline = phone => Object.values(S.members).some(x => x.phone === phone && S.online.has(x.user_id));
const visibleMsg = m => { const c = S.cleared[m.room || 'family']; return !c || m.created_at > c; };

async function loadRooms() {
  const [{ data: r }, { data: m }, { data: st }] = await Promise.all([
    sb.from('chat_rooms').select('*'), sb.from('chat_room_members').select('room,phone'), sb.from('chat_state').select('room,cleared_at')]);
  const { data: fo } = await sb.from('family_room_out').select('phone,by_self'); S.famOut = new Set((fo || []).map(x => x.phone));
  S.famLeftSelf = (fo || []).some(x => x.phone === S.me.phone && (x.by_self || isParent()));
  S.rooms = Object.fromEntries((r || []).map(x => [x.id, { ...x, phones: [] }]));
  (m || []).forEach(x => S.rooms[x.room]?.phones.push(x.phone));
  S.cleared = Object.fromEntries((st || []).filter(x => x.cleared_at).map(x => [x.room, x.cleared_at]));
}
/* ----- 메시지 로컬 저장소(IndexedDB): 카톡처럼 폰에 쌓아두고, 켜면 바로 보여준 뒤 서버에선 '바뀐 것만' 받음 ----- */
const MSG_KEEP = 6000;
const msgStoreKey = () => (S.me?.user_id || '') + ':' + (ACTIVE_FAM || '');
const msgStoreOK = () => !VFAM && !S.godView && !!S.me?.user_id && !!ACTIVE_FAM && typeof indexedDB !== 'undefined';
let _msgDb = null;
function msgDb() {
  if (_msgDb) return _msgDb;
  _msgDb = new Promise((res, rej) => { try { const rq = indexedDB.open('gia_msgs', 1);
    rq.onupgradeneeded = () => { try { rq.result.createObjectStore('kv'); } catch (_) {} };
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); rq.onblocked = () => rej(new Error('blocked')); } catch (e) { rej(e); } });
  _msgDb.catch(() => { _msgDb = null; });
  return _msgDb;
}
async function msgStoreGet(key) {
  try { const db = await msgDb();
    return await new Promise(res => { const rq = db.transaction('kv').objectStore('kv').get(key); rq.onsuccess = () => res(rq.result || {}); rq.onerror = () => res({}); });
  } catch (_) { return {}; }
}
async function msgStorePut() {
  if (!msgStoreOK()) return; const key = msgStoreKey(); if (S._msgStoreReady !== key) return;   // 로컬 저장분을 아직 안 읽었으면 덮어쓰지 않음
  try { const db = await msgDb(), msgs = JSON.parse(JSON.stringify((S.allMsgs || []).slice(-MSG_KEEP)));
    db.transaction('kv', 'readwrite').objectStore('kv').put({ msgs, ts: Date.now(), cursor: S.msgCursor || null, more: S.roomMore || {} }, key); } catch (_) {}
}
const msgStoreSave = debounce(msgStorePut, 900);
async function msgStoreClear() { try { const db = await msgDb(); db.transaction('kv', 'readwrite').objectStore('kv').clear(); } catch (_) {} }
const mergeMsgs = (base, add) => { const mp = new Map(); (base || []).forEach(m => mp.set(m.id, m)); (add || []).forEach(m => mp.set(m.id, m)); return [...mp.values()].sort((a, b) => a.id - b.id); };
const sameEdit = (a, b) => (a ? Date.parse(a) : 0) === (b ? Date.parse(b) : 0);
/* 채팅 받기 (대규모 기준: 커서 동기화 + 방별 페이지)
   - 처음: 방마다 최근 MSG_PAGE개만 (msgs_bootstrap)
   - 다시 열 때: 마지막 동기화 이후 바뀐 것·지워진 id만 (msgs_sync) → 몇 개 안 되는 작은 응답
   - 방에서 위로 올리면: 그 방의 더 오래된 메시지를 MSG_PAGE개씩 (id 기준 키셋) */
const MSG_PAGE = 50;
S.msgCursor = null;S.roomMore = {};
async function msgsBootstrap() {
  const { data, error } = await sb.rpc('msgs_bootstrap', { p_n: MSG_PAGE }); if (error) throw error;
  const n = (data && data.n) || MSG_PAGE, cnt = {}, msgs = (data && data.msgs) || [];
  msgs.forEach(m => { const r = m.room || 'family'; cnt[r] = (cnt[r] || 0) + 1; });
  const more = {}; Object.keys(cnt).forEach(r => { more[r] = cnt[r] >= n; });
  return { msgs, cursor: data.now, more };
}
// v354 이전에 저장된 대화(커서 없음)를 한 번만 옛 방식으로 맞춘 뒤 커서로 갈아탐
async function syncMsgsLegacyOnce() {
  const { data: idx, error } = await sb.from('messages').select('id,edited_at').order('id', { ascending: false }).limit(1000);
  if (error || !idx) return false;
  const have = new Map(S.allMsgs.map(m => [m.id, m])), srv = new Set(idx.map(r => r.id));
  const lo = idx.length < 1000 ? -Infinity : idx[idx.length - 1].id;
  const need = idx.filter(r => { const m = have.get(r.id); return !m || !sameEdit(m.edited_at, r.edited_at); }).map(r => r.id);
  const fresh = [];
  for (let i = 0; i < need.length; i += 150) { const r = await sb.from('messages').select('*').in('id', need.slice(i, i + 150)); if (r.error) throw r.error; fresh.push(...(r.data || [])); }
  S.allMsgs = mergeMsgs(S.allMsgs.filter(m => m.id < lo || srv.has(m.id)), fresh);
  if (idx.length < 1000) S.allMsgs.forEach(m => { S.roomMore[m.room || 'family'] = false; });   // 전부 받은 상태 → 위로 더 받을 것 없음
  return true;
}
async function syncMsgs() {
  if (!S.allMsgs.length) { const b = await msgsBootstrap(); S.allMsgs = b.msgs; S.msgCursor = b.cursor; S.roomMore = b.more; return; }
  if (!S.msgCursor && !(await syncMsgsLegacyOnce())) return;
  const { data, error } = await sb.rpc('msgs_sync', { p_since: S.msgCursor || '1970-01-01T00:00:00Z' });
  if (error || !data) return;   // 오프라인 등: 폰에 저장된 대화 그대로
  if (data.truncated) { const b = await msgsBootstrap(); S.allMsgs = b.msgs; S.msgCursor = b.cursor; S.roomMore = b.more; return; }   // 오래 안 열어서 바뀐 게 너무 많음 → 처음처럼
  const del = new Set(data.deleted || []);
  S.allMsgs = mergeMsgs(del.size ? S.allMsgs.filter(m => !del.has(m.id)) : S.allMsgs, data.msgs || []);
  S.msgCursor = data.now;
}
// 방에서 위로: 그 방의 더 오래된 메시지 n개 (id 키셋 — 개수와 상관없이 빠름)
async function fetchOlderMsgs(room, n, untilId) {
  if (S._olderBusy) return 0; S._olderBusy = true;
  try {
    const oldest = (S.allMsgs.find(m => (m.room || 'family') === room) || {}).id;
    let q = sb.from('messages').select('*').eq('room', room).order('id', { ascending: false });
    if (oldest) q = q.lt('id', oldest);
    q = untilId ? q.gte('id', untilId).limit(500) : q.limit(n);
    const { data, error } = await q; if (error) throw error;
    const got = data || [];
    if (!untilId && got.length < n) S.roomMore[room] = false;
    if (got.length) { S.allMsgs = mergeMsgs(S.allMsgs, got); await signMsgMedia(got).catch(() => {}); pickRoomMsgs(); }
    return got.length;
  } catch (e) { toast('이전 메시지를 불러오지 못했어요'); return 0; }
  finally { S._olderBusy = false; }
}
async function loadMessages() {
  const store = msgStoreOK(), key = msgStoreKey();
  if (store && S._msgStoreReady !== key) {   // ⓪ 폰에 저장된 대화부터 즉시(네트워크 안 기다림)
    const rec = await msgStoreGet(key), loc = rec.msgs || [];
    if (msgStoreKey() !== key || VFAM) return;
    if (S._msgStoreReady) { S.allMsgs = []; S.msgCursor = null; S.roomMore = {}; }   // 다른 계정·가족으로 바뀐 경우: 이전 대화와 섞이지 않게
    if (loc.length) { S.msgCursor = rec.cursor || null; S.roomMore = rec.more || {}; }
    if (loc.length) { S.allMsgs = mergeMsgs(loc, S.allMsgs); try { pickRoomMsgs(); renderChatAll(); } catch (_) {} }
    S._msgStoreReady = key;
  }
  // ① 서버와 맞추기(바뀐 것만) + 읽음·방 정보 → 바로 그림
  const sync = store ? syncMsgs().catch(e => console.warn('msg sync', e)) : (vf => msgsBootstrap().then(b => { if (VFAM === vf) S.allMsgs = b.msgs; }))(VFAM);
  await Promise.all([sync, loadReads(), loadRooms()]);
  if (!isVirtualRoom(S.room) && !S.room.startsWith('dm:') && !S.rooms[S.room]) { S.room = 'family'; S.chatView = 'inbox'; }
  pickRoomMsgs(); renderChatAll();   // 새로고침은 강제 바닥 스크롤 안 함 → 열어둔 방의 스크롤 위치 유지(말려올라감 방지)
  // ② 최근 300개 메시지의 사진·반응·투표·다른 스페이스 요약
  const RECENT = 300, recent = S.allMsgs.slice(-RECENT);
  await Promise.all([loadReactions(), loadMsgVotes(), signMsgMedia(recent), loadOverview()]);
  pickRoomMsgs(); renderChatAll(); cacheSave();
  // ③ 오래된 메시지 사진 링크는 한가할 때
  const older = S.allMsgs.slice(0, -RECENT).flatMap(m => [m.media_path, m.media_poster].filter(Boolean));
  if (older.length) setTimeout(() => signUrls(older).then(() => { pickRoomMsgs(); renderChatAll(); cacheSave(); }).catch(() => {}), 1500);
}
const signMsgMedia = async list => {   // 원본(배치 서명) + 채팅용 480px 썸네일. 썸네일은 개별 요청이라 비싸므로 '최근 이미지 메시지'만 서명(나머지는 원본 폴백)
  const paths = list.flatMap(m => [m.media_path, m.media_poster].filter(Boolean));
  const imgPaths = list.filter(m => m.kind === 'image' && m.media_path).map(m => m.media_path).slice(-40);   // 썸네일은 1장씩 요청이라 최근 40장만
  await Promise.all([signUrls(paths), imgPaths.length ? signThumbs(imgPaths, 480) : Promise.resolve()]);
};
function pickRoomMsgs() { msgStoreSave(); S.msgs = S.allMsgs.filter(m => (m.room || 'family') === S.room && visibleMsg(m) && !isBlockedUid(m.created_by)); }
async function loadOverview() {   // 내가 속한 모든 스페이스의 대화방 요약(통합 받은함용)
  try { const { data } = await sb.rpc('my_chat_overview'); S.overview = Array.isArray(data) ? data : [];
    try { const av = S.overview.map(o => o.peer_avatar).filter(Boolean); if (av.length) await signUrls(av); } catch (_) {}
  } catch (_) { S.overview = []; }
}
function roomLabelGeneric(room) {
  return room === 'family' ? '가족 대화방' : room === 'paternal' ? '친가 대화방' : room === 'maternal' ? '외가 대화방'
    : room === 'chat' ? '대화방' : room.startsWith('dm:') ? '1:1 대화' : room.startsWith('r:') ? '단체 대화방' : '대화방';
}
const kindPrev = k => k === 'poll' ? '📊 투표' : k === 'post' ? '📷 게시물' : k === 'image' ? '📷 사진' : k === 'video' ? '🎬 영상' : k === 'sticker' ? '😊 스티커' : k === 'file' ? '📄 파일' : k === 'storyreply' ? '💬 스토리 답장' : '';
function xspaceUnread() { return (S.overview || []).filter(o => o.family_id !== homeFam()).reduce((s, o) => s + (o.unread || 0), 0); }
async function loadReads() {
  const { data } = await sb.from('chat_reads').select('user_id,room,last_read_id');
  if (!data) return;   // 실패 시 캐시된 읽음 상태 유지
  S.reads = {}; data.forEach(r => { (S.reads[r.room] ||= {})[r.user_id] = r.last_read_id; }); S.readsReady = true;
}
async function loadReactions() {
  const ids = S.allMsgs.map(m => m.id); if (!ids.length) { S.rx = {}; return; }
  const { data } = await sb.from('message_reactions').select('message_id,user_id,emoji').gte('message_id', Math.min(...ids));
  S.rx = {}; (data || []).forEach(r => (S.rx[r.message_id] ||= []).push(r));
}
const RX = ['❤️', '😂', '😮', '🥹', '😢', '👍'];
const personOf = uid => S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]) || uid;
// 좋아요를 '사람(전화번호)' 기준으로 중복 제거 — 한 사람이 기기 여러 대여도 1개로 집계
const likeUids = pl => { const seen = new Set(), out = []; (pl || []).forEach(l => { const k = personOf(l.user_id); if (!seen.has(k)) { seen.add(k); out.push(l.user_id); } }); return out; };
const iLiked = pl => (pl || []).some(l => personOf(l.user_id) === S.me.phone);
const isMineMsg = m => personOf(m.created_by) === (S.me.phone || personOf(S.me.user_id));
const msgPreview = m => (m.kind === 'poll' || m.poll) ? ('📊 ' + (m.poll?.q || '투표')) : m.kind === 'post' ? '📷 게시물' : m.kind === 'image' ? '📷 사진' : m.kind === 'video' ? '🎬 영상' : m.kind === 'sticker' ? '😊 스티커' : m.kind === 'file' ? ('📄 ' + (m.file_name || '파일')) : m.kind === 'storyreply' ? ('💬 ' + (m.body || '스토리 답장')) : m.body;
function myLastRead(room) { let mx = 0; Object.entries(S.reads[room] || {}).forEach(([u, id]) => { if (personOf(u) === S.me.phone) mx = Math.max(mx, id); }); return mx; }
function unreadIn(room) { if (!S.readsReady) return 0; const last = myLastRead(room);
  const inRoom = S.allMsgs.filter(m => (m.room || 'family') === room), n = inRoom.filter(m => m.id > last && !isMineMsg(m) && visibleMsg(m)).length;
  // 폰에 있는 이 방 메시지가 전부 안 읽은 것이고 서버에 더 있으면(처음 설치 등) → 서버 요약의 안 읽은 수를 씀
  if (n && inRoom.length && inRoom[0].id > last && roomMayHaveOlder(room)) { const ov = (S.overview || []).find(o => o.family_id === ACTIVE_FAM && o.room === room); if (ov && ov.unread > n) return ov.unread; }
  return n; }
function totalUnread() {
  const HF = homeFam();
  let homeN;
  if (ACTIVE_FAM === HF) { const rooms = new Set(S.allMsgs.map(m => m.room || 'family')); homeN = 0; rooms.forEach(r => homeN += unreadIn(r)); }
  else homeN = (S.overview || []).filter(o => o.family_id === HF).reduce((s, o) => s + (o.unread || 0), 0);
  return homeN + xspaceUnread();
}
function readersOf(m) {
  const room = m.room || 'family', best = {};
  Object.entries(S.reads[room] || {}).forEach(([u, id]) => { const p = personOf(u); best[p] = Math.max(best[p] || 0, id); });
  const sender = personOf(m.created_by), seen = [], unseen = [];
  roomPhones(room).forEach(p => { if (p === sender) return; const who = personByPhone(p); if (!who) return; (best[p] >= m.id ? seen : unseen).push(who.user_id); });
  return { seen, unseen };
}

/* ----- 받은편지함 ----- */
function inboxRooms() {
  const set = new Set([...(inFamily() ? ['family'] : []), ...Object.keys(S.rooms)]);
  if (canSeeSideRoom('P')) set.add('paternal');
  if (canSeeSideRoom('M')) set.add('maternal');
  S.allMsgs.forEach(m => { const r = m.room || 'family'; if (r.startsWith('dm:') && visibleMsg(m)) set.add(r); });
  if (S.room.startsWith('dm:') && S.chatView === 'room') set.add(S.room);
  const last = room => { for (let i = S.allMsgs.length - 1; i >= 0; i--) { const m = S.allMsgs[i]; if ((m.room || 'family') === room && visibleMsg(m)) return m; } return null; };
  const tier = r => r === 'family' ? 0 : (r === 'paternal' || r === 'maternal') ? 1 : 2;
  return [...set].map(room => ({ room, last: last(room), unread: unreadIn(room) }))
    .sort((a, b) => ((b.last?.id || 0) - (a.last?.id || 0)) || (tier(a.room) - tier(b.room)) || (S.rooms[b.room]?.created_at || '').localeCompare(S.rooms[a.room]?.created_at || ''));
}
function ovRowsModel(unreadOnly, external) {   // ovInbox와 같은 규칙
  const HF = homeFam();
  let xs = (S.overview || []).filter(o => external ? o.family_id !== HF : o.family_id === HF);
  if (unreadOnly) xs = xs.filter(o => o.unread);
  xs = xs.sort((a, b) => (b.last_id || 0) - (a.last_id || 0));
  return xs.map(o => {
    const sp = String(o.space_name || '가족').replace(/^박/, ''), mine = o.last_by && o.last_by === S.me.user_id;
    const gb = (S.allBabies || []).find(x => x.family_id === o.family_id);
    const gc = gb && gb.baby_gender === 'M' ? 'boy' : gb && gb.baby_gender === 'F' ? 'girl' : '';
    const isDm = String(o.room).startsWith('dm:'), nm = o.room_name || roomLabelGeneric(o.room);
    return { room: o.room, unread: o.unread || 0, xspace: !!external, ...(o.family_id !== ACTIVE_FAM ? { fam: o.family_id, space: sp } : {}),
      badge: isDm ? (o.peer_avatar && urlOf(o.peer_avatar) ? { img: urlOf(o.peer_avatar) } : { text: String(nm).slice(0, 1) }) : { grp: true, text: '👨‍👩‍👧' },
      name: nm, tag: external ? { gc, text: sp + '네' } : null,
      preview: o.last_body ? (mine ? '나: ' : '') + o.last_body : kindPrev(o.last_kind) || '대화를 시작해보세요', ago: o.last_at ? shortAgo(o.last_at) : '' };
  });
}
function inboxModel() {
  const filter = S.inboxFilter || 'all', HF = homeFam(), atHome = ACTIVE_FAM === HF;
  let rows = [];
  if (atHome) {
    const all = inboxRooms(), mine = filter === 'xspace' ? [] : filter === 'unread' ? all.filter(r => r.unread) : all;
    rows = mine.map(r => { const lm = r.last, grp = !r.room.startsWith('dm:');
      return { room: r.room, unread: r.unread || 0, avatar: roomAvModel(r.room), name: roomName(r.room), cnt: grp && r.room !== 'family' ? roomPhones(r.room).length : 0,
        preview: lm ? `${isMineMsg(lm) ? '나: ' : (grp ? nameOf(lm.created_by) + ': ' : '')}${msgPreview(lm)}`
          : r.room === 'family' ? '가족 모두와 대화해요' : r.room === 'paternal' ? '친가(아빠쪽) 가족과 대화해요' : r.room === 'maternal' ? '외가(엄마쪽) 가족과 대화해요' : grp ? `${roomPhones(r.room).length}명 · 대화를 시작해보세요` : '메시지를 보내보세요',
        ago: lm ? shortAgo(lm.created_at) : '' }; });
  } else if (filter !== 'xspace') rows = ovRowsModel(filter === 'unread', false);
  const famRejoin = (atHome && filter !== 'xspace' && !inFamily() && S.famLeftSelf) ? roomAvModel('family') : null;
  const xrows = filter === 'all' || filter === 'xspace' ? ovRowsModel(false, true) : filter === 'unread' ? ovRowsModel(true, true) : [];
  return { rows, famRejoin, xrows, xHeader: xrows.length > 0 && filter !== 'xspace',
    empty: (!rows.length && !famRejoin && !xrows.length) ? (filter === 'unread' ? '안 읽은 대화가 없어요' : '대화가 없어요') : '', hint: filter === 'all' };
}
function renderInbox() {
  {
    const model = inboxModel(); renderInboxTabs();
    const el = $('#inbox'), sig = JSON.stringify(model).replace(/[?&]token=[^"&]*/g, '');
    if (el._sig === sig) return; el._sig = sig;
    GiaReact.renderInbox(el, model, chatActions);
    return;
  }
}
function renderInboxTabs() {
  if (S.chatView === 'inbox') reactChatHead();return;
}
// 홈(메인) 스페이스 = 내가 부모인(=첫번째로 등록한) 가족. 채팅 인박스는 항상 이 가족 기준.
const homeFam = () => { const s = (S.spaces || []).find(x => x.is_parent) || (S.spaces || [])[0]; return (s && s.family_id) || ACTIVE_FAM; };

/* ── 다른 스페이스 방을 내 스페이스를 유지한 채, 기존 방 화면 그대로 열기 ──
   sb 헤더를 뷰 가족(VFAM)으로 라우팅하고 S 데이터만 잠깐 그 가족 것으로 바꿔
   openRoom()을 그대로 재사용 → 입력창·첨부·스티커·전송·키보드 전부 동일. 뒤로가기 시 복구. */
async function openXRoom(fam, room, space) {
  if (!fam || fam === ACTIVE_FAM) { setTab('chat'); openRoom(room); return; }
  if (!XSAVE) XSAVE = { me: S.me, members: S.members, allMsgs: S.allMsgs, rooms: S.rooms, rx: S.rx, reads: S.reads, cleared: S.cleared, room: S.room };
  VFAM = fam;
  if (matchMedia('(max-width:900px)').matches) try { history.pushState({ gia: 'xroom' }, ''); } catch (e) {}   // 하드웨어 back 대응(openRoom은 chatView가 이미 room이라 push 건너뜀)
  S.room = room; S.chatView = 'room';   // 인박스 뒤집힘 방지: 바로 방 모드로
  setTab('chat');
  const box = $('#chat'); if (box) {
  box._sig = null;_chatSig = null;GiaReact.renderChat(box, { loading: true }, chatActions);
}
  try {
    S.cleared = {};
    await loadMembers();      // S.members, S.me 를 그 가족 것으로
    await loadMessages();     // 내부에서 reads/reactions/rooms/votes/overview/서명/렌더까지 처리
  } catch (e) { toast('불러오지 못했어요'); restoreVFAM(); renderChatAll(); return; }
  if (VFAM !== fam) return;   // 그새 뒤로가기로 닫힘
  openRoom(room);
}
function restoreVFAM() {
  if (!XSAVE) { VFAM = null; return; }
  Object.assign(S, XSAVE); VFAM = null; XSAVE = null; pickRoomMsgs();
}
const shortAgo = t => { const m = (Date.now() - new Date(t)) / 6e4; return m < 1 ? '방금' : m < 60 ? `${Math.floor(m)}분` : m < 1440 ? `${Math.floor(m / 60)}시간` : `${Math.floor(m / 1440)}일`; };
// 탭 = 열기, 길게 누르기 = 방 정보
function bindLongPress(el, sel, onLong, onTap) {
  let t, fired = false, sx = 0, sy = 0;
  el.addEventListener('pointerdown', e => { const b = e.target.closest(sel); if (!b) return; fired = false; sx = e.clientX; sy = e.clientY;
    t = setTimeout(() => { fired = true; navigator.vibrate?.(15); onLong(b, e); }, 520); });
  el.addEventListener('pointermove', e => { if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 10) clearTimeout(t); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => clearTimeout(t)));
  el.addEventListener('contextmenu', e => { const b = e.target.closest(sel); if (b && b.classList.contains('media')) e.preventDefault(); });
  el.addEventListener('click', e => { const b = e.target.closest(sel); if (!b) return; if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; return; } onTap && onTap(b, e); }, true);
}
function openPostShare(id) {
  const p = S.posts.find(x => x.id === id);if (!p) return;
  const ordered = inboxRooms();   // 채팅방 목록과 동일한 정렬(최근순·가족/사이드 우선)
  const subtitleOf = room => room === 'family' ? '가족 모두' : room === 'paternal' ? '친가(아빠쪽)' : room === 'maternal' ? '외가(엄마쪽)' : `단체방 · ${roomPhones(room).length}명`;
  const rowRoom = room => `<label class="pick ps-t" data-room="${room}">${roomAvatar(room)}<span><b>${esc(roomName(room))}</b><small>${subtitleOf(room)}</small></span><i class="go">${SVG.send}</i></label>`;
  const rowDm = ph => { const m = personByPhone(ph); if (!m) return ''; return `<label class="pick ps-t" data-phone="${ph}">${avHTML(m.user_id, 'av-m')}<span><b>${esc(m.nickname || '가족')}</b><small>1:1 메시지</small></span><i class="go">${SVG.send}</i></label>`; };
  const dmCovered = new Set();
  let html = '';
  ordered.forEach(x => {
    if (x.room.startsWith('dm:')) { const peer = roomPeer(x.room); if (peer) { dmCovered.add(peer.phone); html += rowDm(peer.phone); } }
    else html += rowRoom(x.room);
  });
  otherPhones().filter(ph => !dmCovered.has(ph)).forEach(ph => { html += rowDm(ph); });   // 아직 대화 없는 가족도 1:1 대상으로(뒤에)
  {   // React 공유 시트 (Album.jsx PostShare) — 위와 같은 순서
    const rows = [], seen = new Set();
    const dmRow = ph => { const m = personByPhone(ph); if (!m) return; seen.add(ph); const name = m.nickname || '가족'; rows.push({ phone: ph, target: dmRoom(ph), av: avModel(m.user_id), name, sub: '1:1 메시지', text: name + '1:1 메시지' }); };
    ordered.forEach(x => { if (x.room.startsWith('dm:')) { const peer = roomPeer(x.room); if (peer) dmRow(peer.phone); }
      else { const name = roomName(x.room), sub = subtitleOf(x.room); rows.push({ room: x.room, target: x.room, roomAv: roomAvModel(x.room), name, sub, text: name + sub }); } });
    otherPhones().filter(ph => !seen.has(ph)).forEach(dmRow);
    return openReactSheet('postShare', { key: 'ps' + id, rows, sendSvg: SVG.send }, { send: room => sharePostTo(p, room) });
  }
}
const WEB_ORIGIN = 'https://jia-family-album-me6i.netlify.app';   // 공개 링크용 실제 도메인 (네이티브 location.origin=localhost 대비)
// 통합 공유: ①Capacitor Share 플러그인(네이티브 공유시트, 재빌드 후) → ②웹 공유 API → ③클립보드 복사
async function nativeShare({ title, text, url }) {
  try { if (isNative()) { const SH = Cap.Plugins && Cap.Plugins.Share; if (SH && SH.share) { await SH.share({ title, text, url, dialogTitle: '공유' }); return true; } } }
  catch (e) { if (e && /cancel|abort/i.test((e.message || '') + (e.name || ''))) return true; }
  try { if (navigator.share) { await navigator.share({ title, text, url }); return true; } }
  catch (e) { if (e && e.name === 'AbortError') return true; }
  try { if (url) { await navigator.clipboard.writeText(url); toast('링크를 복사했어요 📋 붙여넣어 공유하세요', 4000); return true; } } catch (_) {}
  toast('이 기기는 공유를 지원하지 않아요'); return false;
}
async function sharePostLink(id, pidx) {
  const p = S.posts.find(x => x.id === id);
  const url = WEB_ORIGIN + '/share.html?id=' + id + (pidx != null ? '&p=' + pidx : '');   // 비가족도 이 게시물만 볼 수 있는 공개 링크(선택 사진 포함)
  const text = p?.caption ? p.caption : `${shortName()} 가족 앨범`;
  await nativeShare({ title: `${shortName()} 가족 앨범`, text, url });
}
async function sharePostTo(p, room) {
  const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort), f = photos[0];
  const row = { room, kind: 'post', post_id: p.id, body: p.caption || '', media_path: f ? (isVid(f) ? (f.poster || f.path) : f.path) : null };
  const { data, error } = await sb.from('messages').insert(row).select().single();
  if (error) return toast('보내기 실패: ' + error.message);
  if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); await signMsgMedia([data]); }
  closeModal(); setTab('chat'); openRoom(room); toast('게시물을 보냈어요');
}
function openMediaSheet(p, ph) {
  const mine = isMyUid(p.created_by), img = !isVid(ph), src = urlOf(ph.path);
  const nm = 'gia_' + (p.taken_on || '');
  { const set = () => { S.viewed = { src, video: isVid(ph), name: nm }; };
    return openReactSheet('mediaSheet', { key: ph.id || ph.path, avatar: mine && img, share: !!(navigator.share || isNative()) }, {
      view: () => { const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort); closeModal(); openViewer(postGallery(p), { idx: Math.max(0, photos.indexOf(ph)) }); },
      save: () => { set(); closeModal(); saveMedia(); }, share: () => { set(); closeModal(); shareMedia(); }, avatar: () => setAvatarFromUrl(src) }); }
}
async function setAvatarFromUrl(src) {
  toast('프로필 사진 적용 중...');
  try {
    const blob = await (await fetch(src)).blob();
    const sq = await cropSquare(blob, 400);
    const path = `${S.me.user_id}/avatar/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from('photos').upload(path, sq, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    const { error: e2 } = await sb.rpc('set_profile', { p_avatar_path: path, p_bio: null });
    if (e2) throw e2;
    await loadMembers(); (typeof refreshPeopleUI === 'function') && refreshPeopleUI(); renderHeader();
    closeModal(); toast('프로필 사진으로 설정했어요');
  } catch (e) { toast('실패: ' + (e.message || e)); }
}

// 접속 중 가족 목록 (renderPeople과 같은 계산)
function pplList() {
  const byPhone = {};
  Object.values(S.members).forEach(m => { (byPhone[m.phone] ||= { nick: m.nickname, uids: [] }).uids.push(m.user_id); if (m.nickname) byPhone[m.phone].nick = m.nickname; });
  return Object.values(byPhone).map(p => ({ nick: p.nick || '새 가족', uid: p.uids[0], on: p.uids.some(u => S.online.has(u)), chon: S.members[p.uids[0]]?.chon }))
    .sort((a, b) => (b.on - a.on) || a.nick.localeCompare(b.nick, 'ko'));
}
// React 채팅 헤더 (web-react/src/ChatBits.jsx ChatHead)
function reactChatHead() {
  const h = $('#chatHead'); if (!h) return;
  if (S.chatView === 'inbox') {
    const HF = homeFam(), hasX = (S.overview || []).some(o => o.family_id !== HF);
    if (S.inboxFilter === 'xspace' && !hasX) S.inboxFilter = 'all';
    const ppl = pplList().map(p => ({ uid: p.uid, nick: p.nick, on: p.on, chon: CHON[p.chon ?? 99]?.n || '', url: avUrl(p.uid) || '' }));
    return GiaReact.openSheet(h, 'chatHead', { key: 'ch', view: 'inbox', filter: S.inboxFilter || 'all', unread: totalUnread(), hasX, ppl, newSvg: NEWMSG_SVG }, {
      filter: f => { S.inboxFilter = f; const ib = $('#inbox'); if (ib) ib._sig = null; reactChatHead(); renderInbox(); }, newChat: () => openNewChat() });
  }
  const dm = S.room.startsWith('dm:'), p = dm ? roomPeer(S.room) : null, ppl = pplList();
  GiaReact.openSheet(h, 'chatHead', { key: 'ch', view: 'room', invSvg: ADD_ICONS.inv, infoSvg: INFO_SVG, room: { peerUid: dm && p ? p.user_id : null, av: roomAvModel(S.room, false), name: roomName(S.room),
      family: S.room === 'family', onTitle: `가족 ${ppl.length}명 · 접속 중 ${ppl.filter(x => x.on).length}명`, dm, online: !!(p && isOnline(p.phone)),
      count: roomPhones(S.room).length, onCount: roomPhones(S.room).filter(isOnline).length, canInvite: S.room !== 'family' || isParent() } }, {
    back: async () => { S.chatView = 'inbox'; stkSet(false); if (VFAM) { restoreVFAM(); renderChatAll(); try { await loadOverview(); } catch (_) {} } renderChatAll(); },
    info: () => openRoomInfo(S.room), invite: () => inviteToRoom(S.room) });
}
function renderChatHead() {
  reactChatHead();if (S.chatView === 'inbox') renderPeople();return;
}
const NEWMSG_SVG = '<svg class="i" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/></svg>';
const INFO_SVG = '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5v.01"/></svg>';
function openRoom(room) {
  if (room === 'family' && S.famOut && !inFamily()) { toast('가족 대화방에 참여하고 있지 않아요'); return; }
  if (S.chatView !== 'room' && matchMedia('(max-width:900px)').matches) try { history.pushState({ gia: 'room' }, ''); } catch (e) {}
  S.room = room;S.chatView = 'room';S.chatLimit = 60;replyTo = null;pendImgs = [];pendStk = [];renderPendBar?.();updateSend?.();stkSet(false);pickRoomMsgs();
  S._chatPh = room === 'family' ? '가족에게 메시지...' : `${roomName(room)}에게 메시지...`;
  renderChatInput();
  renderChatAll(true);clearSeenNotis();
}
function renderChatAll(forceBottom) {
  const inbox = S.chatView === 'inbox';
  if (inbox) stkSet(false);   // 방 밖(목록)에선 스티커 패널 항상 닫기
  RF.inbox = inbox;renderAppEnv();
  renderChatHead();updateAddBtn();
  if (inbox) renderInbox(); else renderChat(forceBottom);
  renderTyping();
  renderBadge();
}

/* ----- 새 대화 / 단체방 만들기 ----- */
// React 가족 고르기 목록 데이터 (peoplePicker와 같은 계산)
const pickPerson = (p, online = true) => { const m = personByPhone(p); return m ? { phone: p, uid: m.user_id, url: avUrl(m.user_id) || '', av: nameOf(m.user_id), name: m.nickname || '가족', sub: CHON[m.chon ?? 99]?.n || '', online: online && isOnline(p) } : null; };
const pickPeople = (exclude = []) => otherPhones().filter(p => !exclude.includes(p)).map(p => pickPerson(p)).filter(Boolean);
function openNewChat(pre = []) {
  if (!Array.isArray(pre)) pre = [];
  return openReactSheet('newChat', { key: 'nc' + Date.now(), pre, people: pickPeople() }, {
    go: async (ps, name) => {
      if (ps.length === 1) { closeModal(); openRoom(dmRoom(ps[0])); return true; }
      const { data, error } = await sb.rpc('create_room', { p_name: name, p_phones: ps });
      if (error) { toast('만들기 실패: ' + error.message); return false; }
      await loadRooms(); closeModal(); openRoom(data); toast('단체방을 만들었어요'); return true; } });
}

/* ----- 대화상대 초대 / 내보내기 ----- */
const canKick = room => { if (room === 'family') return isParent(); const c = S.members[S.rooms[room]?.created_by]; return isParent() || (!!c && c.phone === S.me.phone); };
const kickable = (room, m) => m.phone !== S.me.phone && canKick(room) && (room !== 'family' || m.role !== 'parent');
function inviteToRoom(room) {
  if (room.startsWith('dm:')) { const p = roomPeer(room); return openNewChat(p ? [p.phone] : []); }
  if (room === 'family') {
    const out = [...famOut()];
    return openReactSheet('roomInvite', { key: 'fam', mode: 'family', people: out.map(p => pickPerson(p, false)).filter(Boolean) }, {
      go: async ps => { const { error } = await sb.rpc('family_room_add', { p_phones: ps }); if (error) { toast(error.message); return false; }
        await loadRooms(); renderChatAll(); closeModal(); toast(`${ps.length}명을 초대했어요`); return true; } });
  }
  if (!room.startsWith('r:')) return;
  return openReactSheet('roomInvite', { key: room, mode: 'room', roomName: roomName(room), people: pickPeople(roomPhones(room)) }, {
    go: async ps => { const { error } = await sb.rpc('add_room_members', { p_room: room, p_phones: ps }); if (error) { toast(error.message); return false; }
      await loadRooms(); renderChatAll(); closeModal(); toast(`${ps.length}명을 초대했어요`); return true; } });
}
/* ----- 대화방 정보: 멤버·추가·이름·삭제·나가기 ----- */
function openRoomInfo(room) {
  const fam = room === 'family', dm = room.startsWith('dm:'), grp = room.startsWith('r:');
  const preset = fam || room === 'paternal' || room === 'maternal';   // 기본방
  const canName = grp || (preset && isParent());   // 단체방은 참여자, 기본방은 엄마·아빠
  const defNm = fam ? '가족 대화방' : room === 'paternal' ? '친가 대화방' : room === 'maternal' ? '외가 대화방' : roomName(room);
  const members = roomPhones(room).map(personByPhone).filter(Boolean);
  {
    const clear = async msg => { const { error } = await sb.rpc('clear_chat', { p_room: room }); if (error) return toast(error.message);
      S.cleared[room] = new Date().toISOString(); S.chatView = 'inbox'; pickRoomMsgs(); renderChatAll(); closeModal(); toast(msg); };
    return openReactSheet('roomInfo', { key: room + Date.now(), avatar: roomAvModel(room), title: roomName(room),
      sub: fam ? '가족 모두' : room === 'paternal' ? `친가 · ${members.length}명` : room === 'maternal' ? `외가 · ${members.length}명` : dm ? '1:1 메시지' : `단체방 · ${members.length}명`,
      canName, preset, roomName: S.rooms[room]?.name || '', defName: defNm,
      members: members.map(mm => ({ ...personM(mm.user_id), phone: mm.phone, me: mm.phone === S.me.phone, online: isOnline(mm.phone), kick: (grp || fam) && kickable(room, mm) })),
      canAdd: grp || dm || (fam && isParent()), canDelete: dm, canLeave: grp || (fam && !realParent()),
      notes: { famOnlyParents: fam && !isParent(), kickRule: grp && !canKick(room), leaveRejoin: fam && !realParent(), parentManage: fam && realParent() } }, {
      profile: u => openProfile(u),
      kick: async ph => { const nm = personByPhone(ph)?.nickname || '가족'; if (!confirm(`${nm}님을 이 대화방에서 내보낼까요?`)) return;
        const { error } = fam ? await sb.rpc('family_room_remove', { p_phone: ph }) : await sb.rpc('remove_room_member', { p_room: room, p_phone: ph }); if (error) return toast(error.message);
        await loadRooms(); renderChatAll(); toast(`${nm}님을 내보냈어요`); openRoomInfo(room); },
      rename: async name => { const { error } = await sb.rpc('rename_room', { p_room: room, p_name: name }); if (error) return toast(error.message); await loadRooms(); renderChatAll(); closeModal(); toast('방 이름을 바꿨어요'); },
      add: () => inviteToRoom(room),
      clear: () => { if (confirm('이 대화방의 지금까지 기록을 내 화면에서 지울까요?\n다른 사람에게는 그대로 보여요.')) clear('대화 기록을 지웠어요'); },
      del: () => { if (confirm('이 대화를 삭제할까요?\n내 목록에서 사라지고, 상대방에게는 그대로 남아요.')) clear('대화를 삭제했어요'); },
      leave: async () => { if (!confirm(fam ? '가족 대화방에서 나갈까요?\n메시지와 알림을 받지 않게 돼요.' : '이 단체방에서 나갈까요?')) return;
        const { error } = fam ? await sb.rpc('family_room_leave') : await sb.rpc('leave_room', { p_room: room }); if (error) return toast(error.message);
        if (fam) { await loadRooms(); S.allMsgs = S.allMsgs.filter(mm => (mm.room || 'family') !== 'family'); }
        delete S.rooms[room]; S.room = 'family'; S.chatView = 'inbox'; renderChatAll(); closeModal(); toast('대화방에서 나왔어요'); },
    });
  }
}

/* ----- 말풍선 ----- */
// http(s):// 주소 + www. 주소 + 흔한 도메인(.com/.kr 등)도 링크로
const URL_RE = /(https?:\/\/[^\s<]+|www\.[^\s<]+|[a-z0-9][-a-z0-9]*(?:\.[a-z0-9][-a-z0-9]*)*\.(?:com|net|org|io|kr|me|app|dev|tv|xyz|shop|info|link|blog|site|biz|gg|news|co)(?:\/[^\s<]*)?)/gi;
const toHref = u => /^https?:\/\//i.test(u) ? u : 'https://' + u;
const firstUrlOf = raw => { const m = (raw || '').match(URL_RE); return m ? toHref(m[0].replace(/[.,!?)\]}]+$/, '')) : null; };
const S_ogCache = {};
if (GiaReact.setLinkFetcher) GiaReact.setLinkFetcher(u => getLinkPreview(u));   // React 링크 카드가 쓰는 불러오기 (캐시 공유)
async function getLinkPreview(url) {
  if (url in S_ogCache) return S_ogCache[url];
  try { const { data, error } = await sb.functions.invoke('link-preview', { body: { url } }); S_ogCache[url] = error ? null : data; }
  catch { S_ogCache[url] = null; }
  return S_ogCache[url];
}
function emojiOnly(str) {
  const s = (str || '').trim(); if (!s) return 0;
  try {
    const stripped = s.replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{200D}\uFE0F\u20E3\s]/gu, '');
    if (stripped.length) return 0;
    const m = s.match(/\p{Extended_Pictographic}/gu);
    return m && m.length <= 8 ? m.length : 0;
  } catch (e) { return 0; }
}
function roomMayHaveOlder(room) { return !!room && S.roomMore[room] !== false; }
// 이 방에 서버 쪽 이전 메시지가 있는지 모를 때(옛 버전 저장분·새로 생긴 방): id 하나만 한 번 물어봄
const _olderProbed = new Set();
function probeOlder(room) {
  if (!room || S.roomMore[room] !== undefined || _olderProbed.has(room) || !sb) return; _olderProbed.add(room);
  try {
    const oldest = (S.allMsgs.find(m => (m.room || 'family') === room) || {}).id;
    let q = sb.from('messages').select('id').eq('room', room); if (oldest) q = q.lt('id', oldest);
    Promise.resolve(q.limit(1)).then(r => { if (!r || r.error) return; S.roomMore[room] = !!(r.data && r.data.length); msgStoreSave(); if (S.room === room && !S.roomMore[room]) renderChat(); }).catch(() => {});
  } catch (_) {}
}
async function loadOlderChat() {
  // '이전 메시지 보기' → 폰에 있는 것부터 더 보여주고, 다 보여줬으면 서버에서 그 방의 이전 메시지를 받아옴
  const room = S.room, LIMIT = S.chatLimit || 60;
  if (S.msgs.length <= LIMIT && roomMayHaveOlder(room)) await fetchOlderMsgs(room, 60);
  if (S.room !== room) return;
  S.chatLimit = LIMIT + 60;_chatKeep++;renderChat();return;
}
/* ===== React 채팅용 화면 모델 (renderChat·bubbleHTML·renderInbox와 같은 내용을 데이터로) ===== */
const avModel = (uid, cls) => ({ uid, url: avUrl(uid) || '', name: nameOf(uid), ...(cls ? { cls } : {}) });
function roomAvModel(room, big = true, dmCls) {
  if (room.startsWith('dm:')) { const p = roomPeer(room); return { dm: { ...(p ? avModel(p.user_id, dmCls || 'av-m') : {}), online: !!(p && isOnline(p.phone)) } }; }
  const all = roomPhones(room).filter(p => p !== S.me.phone).map(personByPhone).filter(Boolean);
  const ps = all.slice(0, 2);
  return { big, people: ps.map(p => avModel(p.user_id)), extra: all.length - ps.length };
}
function bubbleModel(m) {
  if (m.kind === 'image') return { kind: 'image', mid: m.id, src: dispUrl(m.media_path, 480), fallback: urlOf(m.media_path), ar: m.width && m.height ? `${m.width}/${m.height}` : '3/4' };
  if (m.kind === 'video') return { kind: 'video', mid: m.id, src: urlOf(m.media_path), poster: m.media_poster ? urlOf(m.media_poster) : '', ar: m.width && m.height ? `${m.width}/${m.height}` : '9/16' };
  if (m.kind === 'post') { const post = S.posts.find(x => x.id === m.post_id), au = post ? post.created_by : null;
    return { kind: 'post', mid: m.id, postId: m.post_id || '', author: au ? avModel(au) : null, thumb: m.media_path ? urlOf(m.media_path) : '', body: m.body || '', deleted: !m.body && !m.post_id }; }
  if (m.kind === 'storyreply') return { kind: 'storyreply', mid: m.id, thumb: m.media_path ? urlOf(m.media_path) : '', body: m.body || '' };
  if (m.kind === 'poll' || m.poll) { const pm = (m.poll && Array.isArray(m.poll.options)) ? pollModel({ poll: m.poll, post_votes: m.msg_votes || [] }) : null; return { kind: 'poll', mid: m.id, poll: pm }; }
  if (m.kind === 'sticker') { const sid = String(m.body || '01').replace(/[^0-9]/g, '') || '01'; return { kind: 'sticker', mid: m.id, src: `stickers/${sid.padStart(2, '0')}.webp` }; }
  if (m.kind === 'file') return { kind: 'file', mid: m.id, url: urlOf(m.media_path), name: m.file_name || '', size: m.file_size ? fmtMB(m.file_size) : '' };
  const eo = emojiOnly(m.body);
  if (eo) return { kind: 'emoji', mid: m.id, level: Math.min(eo, 3), body: m.body };
  return { kind: 'text', mid: m.id, body: m.body || '', linkUrl: firstUrlOf(m.body) || '' };
}
function groupModel(items, mid) {
  const n = items.length, show = items.slice(0, 4), extra = n - show.length;
  return { kind: 'group', mid, grp: items[0].grp, cls: n === 2 ? 'g2' : n === 3 ? 'g3' : 'g4',
    cells: show.map((it, idx) => ({ key: it.id, src: dispUrl(it.media_path, 480), fallback: urlOf(it.media_path), more: idx === 3 && extra > 0 ? extra : 0 })) };
}
function chatRoomModel() {
  const env = reactEnv();
  if (!S.msgs.length) {
    const dm = S.room.startsWith('dm:');
    return { env, empty: { avatar: roomAvModel(S.room, true, 'av-xl'), name: roomName(S.room),
      tail: S.room === 'family' ? [null, '가족 모두가 함께하는 대화방이에요.'] : dm ? ['님과의 1:1 대화예요.', null, '둘만 볼 수 있어요.'] : [null, `${roomPhones(S.room).length}명이 함께하는 단체방이에요.`] } };
  }
  const LIMIT = S.chatLimit || 60, full = S.msgs, ms = full.length > LIMIT ? full.slice(-LIMIT) : full;
  const same = (a, b) => a && b && personOf(a.created_by) === personOf(b.created_by) && dkey(a.created_at) === dkey(b.created_at) && Math.abs(new Date(b.created_at) - new Date(a.created_at)) < 5 * 6e4;
  const lastMineIdx = ms.length - 1 - [...ms].reverse().findIndex(isMineMsg);
  const dm = S.room.startsWith('dm:'), items = [];
  ms.forEach((m, i) => {
    const prev = ms[i - 1];
    if (m.grp && prev && prev.grp === m.grp) return;
    const isGroup = !!m.grp, groupItems = isGroup ? ms.filter(x => x.grp === m.grp) : [m];
    const lastItem = groupItems[groupItems.length - 1], lastIdx = i + groupItems.length - 1, next = ms[lastIdx + 1];
    const newDay = !prev || dkey(prev.created_at) !== dkey(m.created_at);
    const gap = prev && (new Date(m.created_at) - new Date(prev.created_at)) > 15 * 6e4;
    if (newDay || gap) items.push({ key: 's' + m.id, sep: `${newDay ? fmtDate(dkey(m.created_at)) + ' ' : ''}${fmtTime(m.created_at)}` });
    const mine = isMineMsg(m);
    const first = newDay || gap || !same(prev, m), last = !same(lastItem, next) || (next && (new Date(next.created_at) - new Date(lastItem.created_at)) > 15 * 6e4);
    const rx = S.rx[m.id] || [], counts = {}; rx.forEach(r => counts[r.emoji] = (counts[r.emoji] || 0) + 1);
    const myRx = rx.find(r => personOf(r.user_id) === S.me.phone)?.emoji;
    let seen = null;
    if (mine && lastIdx === lastMineIdx && lastIdx === ms.length - 1) { const { seen: sn } = readersOf(lastItem); seen = { id: lastItem.id, text: sn.length ? (dm ? '읽음' : `읽음 ${sn.length}`) : '보냄' }; }
    const r = { key: 'm' + m.id, id: m.id, mine,
      cls: `mrow ${mine ? 'mine' : ''} ${first ? 'first' : ''} ${last ? 'last' : ''} ${rx.length ? 'hasrx' : ''} ${isGroup || m.kind === 'image' || m.kind === 'video' ? 'ismedia' : ''} ${(m.kind === 'poll' || m.poll) ? 'ispoll' : ''}`,
      avatar: !mine && last ? avModel(m.created_by) : null,
      name: !mine && first && !dm ? { uid: m.created_by, text: nameOf(m.created_by) } : null,
      reply: m.reply_to ? { id: m.reply_to, name: nameOf(m.reply_uid), text: m.reply_text || '메시지' } : null,
      bubble: isGroup ? groupModel(groupItems, m.id) : bubbleModel(m),
      rx: rx.length ? { me: !!myRx, emojis: Object.keys(counts).slice(0, 3).join(''), n: rx.length } : null,
      info: (last || m.edited_at) ? { edited: !!m.edited_at, time: last ? msgTimeLbl(lastItem.created_at) : '' } : null,
      seen };
    r.sig = JSON.stringify(r).replace(/[?&]token=[^"&]*/g, '');
    items.push(r);
  });
  probeOlder(S.room);
  return { env, hasOlder: full.length > ms.length || roomMayHaveOlder(S.room), items };
}
// 답장 인용을 눌렀는데 원본이 아직 안 보이면: 폰에 없으면 서버에서 그 구간을 받아오고, 보이도록 범위를 넓힘
async function jumpLoadMsg(id) {
  const room = S.room;
  if (!S.msgs.some(m => m.id === id)) {
    const oldest = (S.msgs[0] || {}).id;
    if (!oldest || id >= oldest || !roomMayHaveOlder(room)) return false;
    await fetchOlderMsgs(room, 0, id);
    if (S.room !== room || !S.msgs.some(m => m.id === id)) return false;
  }
  const idx = S.msgs.findIndex(m => m.id === id), need = S.msgs.length - idx + 10;
  if (need > (S.chatLimit || 60)) { S.chatLimit = need; _chatKeep++; }
  renderChat(); return true;
}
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
  famRejoin: async () => { if (!confirm('가족 대화방에 다시 참여할까요?')) return; const { error } = await sb.rpc('family_room_rejoin'); if (error) return toast(error.message); await loadMessages(); toast('가족 대화방에 다시 참여했어요'); } };
let _chatSig = null, _chatRev = 0, _chatForce = 0, _chatKeep = 0, _chatKeepDone = 0;
function renderChat(forceBottom) {
  if (S.chatView !== 'room') { renderInbox(); renderBadge(); return; }
  const box = $('#chat');
  {   // 스크롤(바닥 유지·위치 보존·이전 메시지)은 Chat.jsx ChatRoom이
    const model = chatRoomModel();
    const sig = model.empty ? 'empty:' + JSON.stringify(model.empty) : (model.hasOlder ? 'o' : '') + model.items.map(x => x.sig || x.key + x.sep).join('|');
    const changed = _chatSig !== sig; if (changed) { _chatSig = sig; _chatRev++; }
    if (forceBottom) _chatForce++;
    if (changed || forceBottom || _chatKeep !== _chatKeepDone) { _chatKeepDone = _chatKeep; GiaReact.renderChat(box, { ...model, rev: _chatRev, force: _chatForce, keep: _chatKeep }, chatActions); }
    if (model.empty) { renderBadge(); return; }
    markRead(); renderBadge();
    return;
  }
}
function scrollChat() {
  return GiaReact.chatBottom();
}
function renderBadge() {
  const n = S.me ? totalUnread() : 0;
  return renderTabsR();
}
// 앱 아이콘 배지(안읽음 수): 백그라운드 전환 시점에만 설정 → 시작 직후 읽음정보 로드 전 오계산(289 등) 방지
// 아이콘 배지 = 안읽은 메시지 + 메시지 외 알림 누적(extra, 서버값 캐시). 동기적으로 캐시값 사용(백그라운드 전환 시에도 즉시 반영).
function setNativeBadge() {
  try { if (!isNative() || !started || !S.readsReady) return; const B = Cap.Plugins && Cap.Plugins.Badge; if (!B) return; const n = S.me ? (totalUnread() + (S.extra || 0)) : 0; n > 0 ? B.set({ count: n }) : B.clear(); } catch (_) {}
}
const SEC_TABS = ['today', 'cal', 'album', 'feed'];
function sectionOfTab(t) { return SEC_TABS.includes(t) ? t : null; }
// 서버에 저장된 내 안읽은 알림 목록 → 알림함 목록 + 탭 빨간점 + 아이콘 뱃지(메시지 외)의 공통 소스
async function refreshSections() {
  try { if (!S.me) return; const { data } = await sb.rpc('my_notis'); S.notis = Array.isArray(data) ? data : []; recomputeUnseen(); } catch (_) {}
}
function recomputeUnseen() {
  const famId = VFAM || ACTIVE_FAM || (S.me && S.me.family_id) || '';
  const u = {};
  (S.notis || []).forEach(n => { if (n.family_id === famId) u[n.section] = (u[n.section] || 0) + 1; });
  S.unseen = u; S.extra = (S.notis || []).length;   // 아이콘 뱃지 메시지 외 부분 = 안읽은 알림 개수(=알림함에 쌓인 메시지 외 항목 수)
  renderSectionDots(); setNativeBadge(); try { renderBell(); } catch (_) {}
}
function renderSectionDots() {
  try { renderTabsR(); } catch (_) {}return;
}
// 알림함 표시용 항목으로 변환
function notiItems() {
  return (S.notis || []).map(n => ({ title: n.title || '알림', body: n.body || '', timestamp: new Date(n.created_at).getTime(), data: { url: n.url || './', target: n.target || '', room: '' }, nid: n.id }));
}
// 탭 방문 → 그 가족+섹션 알림 읽음(빨간점 + 알림함 항목 + 뱃지 해당분 함께 사라짐)
async function clearSection(section) {
  try {
    if (!S.me || !section) return;
    const famId = VFAM || ACTIVE_FAM || S.me.family_id;
    const before = (S.notis || []).length;
    S.notis = (S.notis || []).filter(n => !(n.family_id === famId && n.section === section));
    recomputeUnseen();
    if (S.notis.length !== before) { try { await sb.rpc('read_notis_section', { p_family: famId, p_section: section }); } catch (_) {} }
  } catch (_) {}
}
// 알림함 "모두 지우기" → 내 모든 알림 읽음
async function clearAllSections() {
  try { if (!S.me) return; S.notis = []; recomputeUnseen(); try { await sb.rpc('read_all_notis'); } catch (_) {} } catch (_) {}
}
// 알림 1건 읽음 (알림함 개별 클릭/지우기)
async function readOneNoti(id) {
  try { if (id == null) return; S.notis = (S.notis || []).filter(n => n.id !== id); recomputeUnseen(); try { await sb.rpc('read_noti', { p_id: id }); } catch (_) {} } catch (_) {}
}

const chatVisible = () => document.visibilityState === 'visible' && $('#s-app') && !$('#s-app').classList.contains('hidden')
  && S.chatView === 'room' && (matchMedia('(min-width:901px)').matches || S.tab === 'chat');
const markRead = debounce(async () => {
  if (!S.me || !S.msgs.length || !chatVisible()) return;
  const room = S.room, maxId = S.msgs[S.msgs.length - 1].id;
  if (myLastRead(room) >= maxId) return;
  (S.reads[room] ||= {})[S.me.user_id] = maxId; renderBadge();
  await sb.from('chat_reads').upsert({ family_id: VFAM || ACTIVE_FAM || S.me.family_id, user_id: S.me.user_id, room, last_read_id: maxId, updated_at: new Date().toISOString() }, { onConflict: 'family_id,user_id,room' });
}, 600);

async function react(mid, emoji) {
  const list = (S.rx[mid] ||= []); const mine = list.find(r => r.user_id === S.me.user_id);
  if (mine && mine.emoji === emoji) { S.rx[mid] = list.filter(r => r !== mine); renderChat();
    await sb.from('message_reactions').delete().eq('message_id', mid).eq('user_id', S.me.user_id); return; }
  if (mine) mine.emoji = emoji; else list.push({ message_id: mid, user_id: S.me.user_id, emoji });
  renderChat();
  await sb.from('message_reactions').upsert({ message_id: mid, user_id: S.me.user_id, emoji });
}
function openMsgSheet(mid, focus) {
  const m = S.msgs.find(x => x.id === mid);if (!m) return;
  const mine = isMineMsg(m), text = !m.kind || m.kind === 'text';
  const { seen, unseen } = readersOf(m);
  const rx = S.rx[mid] || [];
  const myRx = rx.find(r => r.user_id === S.me.user_id)?.emoji;
  {
    const preview = text ? { kind: 'text', body: m.body } : m.kind === 'sticker' ? { kind: 'sticker', src: `stickers/${String(m.body || '01').replace(/[^0-9]/g, '').padStart(2, '0')}.webp` }
      : m.kind === 'file' ? { kind: 'file', name: m.file_name || '파일', size: m.file_size ? fmtMB(m.file_size) : '' } : { kind: 'media', src: m.kind === 'image' ? urlOf(m.media_path) : urlOf(m.media_poster) };
    return openReactSheet('msgSheet', { key: mid, focus, mine, text, preview, meta: `${nameOf(m.created_by)} · ${fmtDate(dkey(m.created_at))} ${fmtTime(m.created_at)}${m.edited_at ? ' · 수정됨' : ''}`,
      emojis: RX, myRx, rx: rx.map(r => ({ ...personM(r.user_id), emoji: r.emoji })), seen: seen.map(personM), unseen: unseen.map(personM) }, {
      profile: u => openProfile(u),
      react: e => { react(mid, e); closeModal(); },
      reply: () => { startReply(mid); closeModal(); },
      copy: async () => { try { await navigator.clipboard.writeText(m.body); toast('복사했어요'); } catch { toast('복사할 수 없어요'); } closeModal(); },
      edit: () => openReactSheet('msgEdit', { key: mid, body: m.body }, { save: async body => { const edited_at = new Date().toISOString();
        const { error } = await sb.from('messages').update({ body, edited_at }).eq('id', mid); if (error) return toast('수정 실패: ' + error.message);
        Object.assign(m, { body, edited_at }); renderChat(); closeModal(); toast('수정했어요'); } }),
      del: async () => { if (!confirm('이 메시지를 삭제할까요?\n모든 사람의 대화방에서 사라져요.')) return;
        const { error } = await sb.from('messages').delete().eq('id', mid); if (error) return toast('삭제 실패: ' + error.message);
        removeUnshared([m.media_path, m.media_poster]);
        S.allMsgs = S.allMsgs.filter(x => x.id !== mid); pickRoomMsgs(); renderChat(); closeModal(); toast('삭제했어요'); },
    });
  }
}

/* ----- 답장 (인스타처럼 말풍선 옆으로 밀기) ----- */
let replyTo = null;
const msgSnip = m => (m.kind === 'poll' || m.poll) ? ('📊 ' + (m.poll?.q || '투표')) : m.kind === 'image' ? '📷 사진' : m.kind === 'video' ? '🎬 영상' : m.kind === 'post' ? '📷 게시물' : m.kind === 'sticker' ? '😊 스티커' : m.kind === 'file' ? ('📄 ' + (m.file_name || '파일')) : m.kind === 'storyreply' ? ('💬 ' + (m.body || '스토리 답장')) : (m.body || '').slice(0, 100);
function startReply(id) {
  const m = S.msgs.find(x => x.id === id) || S.allMsgs.find(x => x.id === id); if (!m) return;
  replyTo = { reply_to: m.id, reply_text: msgSnip(m), reply_uid: m.created_by };
  renderReplyBar(); focusChatIn();
}
function clearReply() { replyTo = null; renderReplyBar(); }
let pendImgs = [];
let pendStk = [];
function renderPendBar() {
  const bar = $('#pendBar');if (!bar) return;
  renderChatBars();updateSend();return;
}
function renderReplyBar() {
  const bar = $('#replyBar');if (!bar) return;
  renderChatBars();return;
}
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

/* ----- 사진·영상 보내기 ----- */
function addPendFiles(e) { const files = [...e.target.files].slice(0, 10); e.target.value = ''; if (!files.length) return; files.forEach(f => pendImgs.push(f)); renderPendBar(); focusChatIn(); }
function openChatAttach() {
  return openReactSheet('chatAttach', { key: 'ca' }, { pick: a => { closeModal();
    if (a === 'gallery') $('#chatFile').click(); else if (a === 'camera') $('#chatCam').click(); else if (a === 'poll') openChatPollCompose(); else $('#chatDoc').click(); } });
}
function openChatPollCompose() {
  return openReactSheet('pollCompose', { key: 'cp' + Date.now() }, { toast,
    send: async poll => {
      const rf = replyTo ? { ...replyTo } : {}; clearReply();
      const { data, error } = await sb.from('messages').insert({ kind: 'poll', body: '', room: S.room, poll, ...rf }).select().single();
      if (error) { toast('전송 실패: ' + error.message); return false; }
      data.msg_votes = []; if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); pickRoomMsgs(); renderChat(true); }
      closeModal(); return true; } });
}
const STK_N = 28;
function renderStk() {
  if (!RF.stkReady) { RF.stkReady = true; renderChatBars(); }return;
}
async function sendChatFiles(files, rfOverride) {
  if (roGuard()) return;
  files = (files || []).slice(0, 10); if (!files.length) return;
  if (!(S.chatView === 'room')) return;
  const room = S.room, safe = room.replace(/[^a-zA-Z0-9-]/g, '_'), dir = `${S.me.user_id}/chat/${safe}`;
  let rf; if (rfOverride !== undefined) { rf = rfOverride || {}; } else { rf = replyTo ? { ...replyTo } : {}; clearReply(); }
  const imgCount = files.filter(f => f.type.startsWith('image/')).length;
  const grpId = imgCount >= 2 ? 'g_' + crypto.randomUUID().slice(0, 12) : null; // 사진 여러 장이면 카톡처럼 묶기
  for (let i = 0; i < files.length; i++) {
    const f = files[i], vid = f.type.startsWith('video/');
    const pb = progressBar(`${vid ? '영상' : f.type.startsWith('image/') ? '사진' : '파일'} 보내는 중${files.length > 1 ? ` ${i + 1}/${files.length}` : ''}...`);
    try {
      const id = crypto.randomUUID(); let row;
      if (vid) {
        const meta = await videoPoster(f);
        const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
        const path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'video/mp4', (a, t) => pb.set(`영상 보내는 중${files.length > 1 ? ` ${i + 1}/${files.length}` : ''} · ${Math.floor(a / t * 100)}% (${fmtMB(a)} / ${fmtMB(t)})`, a / t * 100));
        let poster = null; if (meta.blob) { poster = `${dir}/${id}-p.jpg`; const { error: pe } = await sb.storage.from('photos').upload(poster, meta.blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (pe) poster = null; }
        row = { room, kind: 'video', body: '', media_path: path, media_poster: poster, width: meta.w, height: meta.h, ...(i === 0 ? rf : {}) };
      } else if (f.type.startsWith('image/')) {
        const { blob, w, h } = await compress(f, 1600, 0.85);
        const path = `${dir}/${id}.jpg`;
        const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
        row = { room, kind: 'image', body: '', media_path: path, width: w, height: h, grp: grpId, ...(i === 0 ? rf : {}) };
      } else {
        const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
        const path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'application/octet-stream', (a, t) => pb.set(`파일 보내는 중${files.length > 1 ? ` ${i + 1}/${files.length}` : ''} · ${Math.floor(a / t * 100)}% (${fmtMB(a)} / ${fmtMB(t)})`, a / t * 100));
        row = { room, kind: 'file', body: '', media_path: path, file_name: f.name, file_size: f.size, ...(i === 0 ? rf : {}) };
      }
      const { data, error } = await sb.from('messages').insert(row).select().single(); if (error) throw error;
      await signMsgMedia([data]);
      if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); pickRoomMsgs(); renderChat(true); }
      pb.set('보냈어요 ✓', 100); pb.done();
    } catch (err) { pb.done(); toast('보내기 실패: ' + (/TOO_LARGE/.test(err.message) ? tooLargeMsg : (err.message || err)), 5000); }
  }
}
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

function openDM(uid) {
  const m = S.members[uid]; if (!m || m.phone === S.me.phone) return;
  closeModal(); setTab('chat'); openRoom(dmRoom(m.phone));
  if (matchMedia('(min-width:901px)').matches) focusChatIn();
}

/* =========================================================
 *  푸시 알림 (앱이 꺼져 있어도)
 * ========================================================= */
const VAPID_PUBLIC = 'BDeGadkhm587baex4vs8JORBE9keKFiwt4w9mu5Ixx9dqLqO3T_4pFuf8SW_SOrxFjRWyX1S4Dk08Fhh5r8XF9c';
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64ToU8 = b => { const p = '='.repeat((4 - b.length % 4) % 4); const s = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...s].map(c => c.charCodeAt(0))); };
async function subscribePush(ask) {
  if (!pushSupported()) return 'unsupported';
  let perm = Notification.permission;
  if (perm === 'default' && ask) perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(VAPID_PUBLIC) });
  const j = sub.toJSON();
  const pf = prefs();
  // 이 기기를 다른 계정·가족에서 쓰던 기록이 있어도 지금 로그인한 사람 것으로 넘겨받음 (예전엔 403으로 실패)
  const { error } = await sb.rpc('save_push_sub', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_prefs: pf });
  if (error) throw new Error('서버 저장 실패 (' + error.message + ')');
  LS.set('jia_push', true); LS.set('jia_noti', true);
  return 'granted';
}
async function unsubscribePush() {
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
    if (sub) { await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); } } catch {}
  LS.set('jia_push', false);
}
/* 알림 종류별 on/off (이 기기 기준) */
const PREF_DEF = () => ({ feed: isParent(), log: true, msg: true, cmt: true, post: true, cal: true, story: true, news: true });
const prefs = () => ({ ...PREF_DEF(), ...LS.get('jia_prefs', {}) });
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
async function pushActive() {
  try {
    if (isNative()) { const PN = Cap.Plugins && Cap.Plugins.PushNotifications; if (!PN) return false; const perm = await PN.checkPermissions(); return perm.receive === 'granted'; }
    return pushSupported() && Notification.permission === 'granted' && !!(await (await navigator.serviceWorker.ready).pushManager.getSubscription());
  } catch { return false; }
}
async function setPref(k, v) {
  const p = prefs(); p[k] = v; LS.set('jia_prefs', p);
  if (isNative()) {
    if (!(await pushActive())) { _nativePushInit = false; await initNativePush(); if (!(await pushActive())) return false; }
    try { await sb.from('push_subscriptions').update({ ['notify_' + k]: v }).eq('user_id', S.me.user_id).like('endpoint', 'native:%'); } catch (e) { console.warn('setPref native', e); }
    return true;
  }
  if (!(await pushActive())) { let r; try { r = await subscribePush(true); } catch (err) { toast('알림 켜기 실패: ' + (err.message || err), 5000); return false; } if (r !== 'granted') return false; }
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  await sb.from('push_subscriptions').update({ ['notify_' + k]: v }).eq('endpoint', sub.endpoint);
  return true;
}
async function openNotiSettings() {
  const native = isNative();
  const active = await pushActive(), p = prefs();
  const supported = native || pushSupported();
  let blocked = false;
  if (native) { try { const PN = Cap.Plugins && Cap.Plugins.PushNotifications; const perm = PN ? await PN.checkPermissions() : null; blocked = !!(perm && perm.receive === 'denied'); } catch {} }
  else { blocked = pushSupported() && Notification.permission === 'denied'; }
  const iosWeb = isIOS() && !isStandalone() && !native;
  {
    const rows = PREF_UI.filter(x => x[0] !== 'feed' || isParent()).map(([k, ic, t, d]) => ({ k, ic, t, d: d(), checked: !!(active && p[k]) }));
    return openReactSheet('notiSettings', { key: 'ns' + Date.now(), msg: !supported ? (iosWeb ? 'iosWeb' : 'unsupported') : blocked ? 'blocked' : active ? 'active' : 'off', rows, disabled: !supported || blocked, active }, {
      toggle: async (k, v) => { const ok = await setPref(k, v);
        if (!ok) toast('알림이 허용되지 않았어요'); else { toast(`${PREF_UI.find(x => x[0] === k)[2]} ${v ? '켬' : '끔'}`); if (!active) openNotiSettings(); }
        renderBell(); renderNoti(); return ok; },
      allOff: async () => { await unsubscribePush(); closeModal(); toast('이 휴대폰 알림을 껐어요'); renderBell(); renderNoti(); } });
  }
}
async function renderBell() {
  let count = 0;try { count = appNotis().length + ((S.notis || []).length); } catch (_) {}
  const needEnable = !(await pushActive()) && pushSupported() && Notification.permission !== 'denied';
  S._bellDot = count > 0 || needEnable;renderTopRight();return;
}
// 앱 안의 안읽은 메시지를 알림함에 표시 (읽음 상태에 연동 → 읽으면 자동으로 사라짐)
function appNotis() {
  const out = []; if (!S.me || !Array.isArray(S.allMsgs)) return out;
  const rooms = {};
  S.allMsgs.forEach(m => {
    if (isMineMsg(m) || !visibleMsg(m) || isBlockedUid(m.created_by)) return;
    const room = m.room || 'family';
    if (m.id <= myLastRead(room)) return;
    (rooms[room] ||= []).push(m);
  });
  Object.entries(rooms).forEach(([room, msgs]) => {
    msgs.sort((a, b) => a.id - b.id);
    const last = msgs[msgs.length - 1];
    out.push({ title: `💬 ${roomName(room)}`, body: `${nameOf(last.created_by)}: ${msgPreview(last)}` + (msgs.length > 1 ? ` 외 ${msgs.length - 1}건` : ''), timestamp: new Date(last.created_at).getTime(), data: { url: './#chat', room }, _app: true, close() {} });
  });
  return out;
}
async function markRoomRead(room) {
  const msgs = S.allMsgs.filter(m => (m.room || 'family') === room); if (!msgs.length || !S.me) return;
  const maxId = Math.max(...msgs.map(m => m.id));
  (S.reads[room] ||= {})[S.me.user_id] = maxId;
  try { await sb.from('chat_reads').upsert({ family_id: VFAM || ACTIVE_FAM || S.me.family_id, user_id: S.me.user_id, room, last_read_id: maxId, updated_at: new Date().toISOString() }, { onConflict: 'family_id,user_id,room' }); } catch (_) {}
  renderBadge(); renderBell();
}
// 벨 아이콘 → 알림함 (안읽은 메시지 + 상태표시줄 알림, 읽으면 사라짐)
async function openNotiInbox() {
  let notis = [...appNotis(), ...notiItems()].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  const timeTxt = ts => { if (!ts) return ''; const m = (Date.now() - ts) / 6e4; return m < 1 ? '방금' : m < 60 ? `${Math.floor(m)}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`; };
  const clearOne = n => { if (n._app && n.data && n.data.room) markRoomRead(n.data.room); else if (n.nid != null) readOneNoti(n.nid); };
  return openReactSheet('notiInbox', { key: 'ni' + Date.now(), items: notis.map(n => ({ title: n.title || '알림', body: n.body || '', time: n.timestamp ? timeTxt(n.timestamp) : '' })) }, {
    settings: () => { closeModal(); openNotiSettings(); },
    clearAll: () => { notis.forEach(n => { if (n._app && n.data && n.data.room) markRoomRead(n.data.room); }); clearAllSections(); renderBell(); closeModal(); },
    clearOne: i => { const n = notis[i]; if (n) clearOne(n); renderBell(); },
    open: i => { const n = notis[i]; if (!n) return; const dt = n.data || {}; clearOne(n); closeModal(); renderBell();
      navTarget({ tab: (String(dt.url || '').split('#')[1] || ''), room: dt.room || '', target: dt.target || '' }); } });
}
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/* ===== 네이티브(Capacitor) 전용: 푸시 · 연락처 =====
   웹 브라우저에서는 window.Capacitor 가 없으므로 전부 건너뜀 (웹 영향 0) */
const Cap = window.Capacitor;
const isNative = () => !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const nativePlatform = () => (isNative() && Cap.getPlatform) ? Cap.getPlatform() : null;
let _nativePushInit = false, _pushRegistered = false, _clearAfterReg = false;
async function initNativePush() {
  if (!isNative() || _nativePushInit || !S.me) return;
  const PN = Cap.Plugins && Cap.Plugins.PushNotifications; if (!PN) return;
  _nativePushInit = true;
  try {
    let perm = await PN.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await PN.requestPermissions();
    if (perm.receive !== 'granted') { _nativePushInit = false; return; }
    PN.addListener('registration', async (tok) => {
      _pushRegistered = true; if (_clearAfterReg) { _clearAfterReg = false; clearNativeBadge(); }
      try {
        const pf = prefs();
        const { error: se } = await sb.rpc('save_push_sub', { p_endpoint: 'native:' + tok.value, p_native_token: tok.value, p_platform: nativePlatform(), p_prefs: pf });
        if (se) throw se;
        LS.set('jia_push', true); renderBell && renderBell();
      } catch (e) { console.warn('native token save', e); window.giaLogError && giaLogError('push', '푸시 토큰 저장 실패: ' + (e && e.message || e), e && e.stack, nativePlatform()); }
    });
    PN.addListener('registrationError', (e) => { console.warn('push reg error', e); window.giaLogError && giaLogError('push', '푸시 등록 실패: ' + ((e && (e.error || e.message)) || JSON.stringify(e)), '', nativePlatform()); _nativePushInit = false; });
    PN.addListener('pushNotificationActionPerformed', (a) => {
      const d = (a && a.notification && a.notification.data) || {};
      try { navTarget({ tab: (String(d.url || '').split('#')[1] || ''), room: d.room || '', target: d.target || '' }); } catch (e) {}
    });
    await PN.register();
  } catch (e) { console.warn('initNativePush', e); window.giaLogError && giaLogError('push', '푸시 준비 실패: ' + (e && e.message || e), e && e.stack, nativePlatform()); _nativePushInit = false; }
}
async function nativePickContact() {
  if (!isNative()) return null;
  const C = Cap.Plugins && Cap.Plugins.Contacts; if (!C) { toast('연락처 플러그인이 없어요 (앱 재빌드 필요)', 5000); return null; }
  try {
    try { await C.requestPermissions(); } catch (_) {}   // 피커는 보통 권한 불필요 → 거부돼도 무시하고 진행
    const res = await C.pickContact({ projection: { name: true, phones: true } });
    const c = res && res.contact; if (!c) { toast('연락처를 선택하지 않았어요'); return null; }
    const ph = c.phones && c.phones[0];
    const phone = (ph && (ph.number || ph.value || ph.phoneNumber)) || '';
    const name = (c.name && (c.name.display || [c.name.given, c.name.middle, c.name.family].filter(Boolean).join(' '))) || c.displayName || '';
    if (!phone) toast('이 연락처에 번호가 없어요', 4000);
    return { phone: digits(phone), name: String(name).trim() };
  } catch (e) { console.warn('pickContact', e); toast('연락처 불러오기 실패: ' + (e && e.message ? e.message : JSON.stringify(e)), 6000); return null; }
}

// ── 자작 OTA(라이브 업데이트, 네이티브 전용) ─────────────────────
// 웹 코드만 바꿔 Netlify의 version.json이 새 버전을 가리키면, 앱이 조용히 받아서
// 다음 실행 때 적용. 네이티브 플러그인 추가(재빌드) 없이 JS/UI 수정이 반영됨.
const APP_VERSION = 'gia-v357';   // 배포 때 sw.js VERSION이랑 같이 올림 (실행 중 번들의 버전 = 이 값)
const OTA_MANIFEST = 'https://jia-family-album-me6i.netlify.app/ota/version.json';
const otaNum = s => parseInt(String(s).replace(/[^0-9]/g, ''), 10) || 0;
async function checkOTA(manual) {
  try {
    if (!isNative()) return { ok: false, reason: 'web' };
    const CU = (Cap && Cap.Plugins && Cap.Plugins.CapacitorUpdater) || window.CapacitorUpdater;
    if (!CU) return { ok: false, reason: 'no-plugin' };
    try { await CU.notifyAppReady(); } catch (_) {}
    const r = await fetch(OTA_MANIFEST + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return { ok: false, reason: 'fetch' };
    const m = await r.json();                                   // { version, url }
    if (!m || !m.version || !m.url) return { ok: false, reason: 'manifest' };
    // 실행 중 번들의 버전 = APP_VERSION (OTA가 index.html째 교체하므로 항상 최신 반영)
    const cur = otaNum(APP_VERSION);
    if (otaNum(m.version) <= cur) return { ok: true, updated: false, cur };   // 이미 최신
    // @capgo가 버전 문자열을 semver로 검증할 수 있어 숫자 기반 semver로 넘김
    const dlOpts = { url: m.url, version: '0.0.' + otaNum(m.version) };
    if (m.checksum) dlOpts.checksum = m.checksum;   // @capgo v6+는 zip SHA-256 체크섬 필수 (없으면 "Failed to download")
    const bundle = await CU.download(dlOpts);
    if (bundle && (bundle.id || bundle.version)) { await CU.set(bundle); return { ok: true, updated: true }; }  // set()이 적용+리로드
    return { ok: false, reason: 'download' };
  } catch (e) { try { console.warn('OTA', e); } catch (_) {} return { ok: false, reason: (e && e.message) || 'error' }; }
}

// 로그인 직후: 알림 켜기 안내
function maybeAskPush() {
  if (!S.me) return;
  if (isNative()) { initNativePush(); return; }   // 네이티브 앱은 OS 푸시 사용
  if (pushSupported() && Notification.permission === 'granted') { if (LS.get('jia_push', true) !== false) subscribePush(false).then(renderBell).catch(e => console.warn(e)); return; }
  if (pushSupported() && Notification.permission === 'denied') return;
  // 예전에 알림을 켰던 기기(재설치 등)는 '나중에'를 눌렀어도 다시 물어봄
  const later = LS.get('jia_push_later', 0);if (Date.now() - later < 3 * 864e5 && !LS.get('jia_push', false)) return;
  const iosWeb = isIOS() && !isStandalone();
  return openReactSheet('pushAsk', { key: 'pa', iosWeb, supported: pushSupported() }, {
    later: () => { LS.set('jia_push_later', Date.now()); closeModal(); },
    on: async () => { let r; try { r = await subscribePush(true); } catch (err) { r = 'error'; toast('알림 켜기 실패: ' + (err.message || err), 5000); } closeModal();
      toast(r === 'granted' ? '🔔 알림을 켰어요 · 종류별 설정은 위쪽 종 아이콘에서' : '알림이 허용되지 않았어요. 위쪽 종 아이콘에서 다시 켤 수 있어요');
      renderBell(); renderNoti(); if (r !== 'granted') LS.set('jia_push_later', Date.now()); } });
}
/* 읽은 화면의 알림은 알림 센터·앱 아이콘에서 지우기 */
const TAB_TAGS = { chat: t => S.chatView === 'room' && (S.room === 'family' ? t === 'chat' : t === S.room), album: t => t.startsWith('post-') || t.startsWith('cmt-'), feed: t => t === 'feed', today: t => t === 'feed' || t.startsWith('log-'), cal: t => t.startsWith('cal-') };
async function clearNotis(match) {
  try {
    if (!('serviceWorker' in navigator)) return;
    const reg = await navigator.serviceWorker.ready;
    (await reg.getNotifications()).forEach(n => { if (!match || match(n.tag || '')) n.close(); });
    const left = (await reg.getNotifications()).length;
    if (navigator.setAppBadge) left ? navigator.setAppBadge(left) : navigator.clearAppBadge();
  } catch {}
}
function clearSeenNotis() {
  if (document.visibilityState !== 'visible' || !S.me) return;
  const desk = matchMedia('(min-width:901px)').matches;
  clearNotis(t => TAB_TAGS[S.tab]?.(t) || (desk && TAB_TAGS.chat(t)));
  clearNativeBadge();
}
// 홈 아이콘 뱃지(네이티브 푸시 누적) 비우기 — 앱을 보고 있으면 전달된 알림/뱃지 제거해 인앱 상태와 일치시킴
function clearNativeBadge() {
  try { if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {}); } catch (_) {}
  try {
    if (!isNative()) return;
    const PN = Cap.Plugins && Cap.Plugins.PushNotifications; if (!PN || !PN.removeAllDeliveredNotifications) return;
    if (!_pushRegistered) { _clearAfterReg = true; return; }   // iOS는 푸시 등록이 끝나야 지울 수 있음 → 등록 직후에 지움
    Promise.resolve(PN.removeAllDeliveredNotifications()).catch(() => {});
  } catch (_) {}
}
// 알림을 눌러 들어왔을 때 해당 탭으로
// 특정 게시물로 이동 + 강조 (피드에 없으면 더 불러오며 찾기)
function goToPost(pid, openCmt) {
  if (!pid) return; setTab('album'); S.albumFilter = 'all'; S.albumView = 'feed'; LS.set('jia_albumview', 'feed'); renderAlbum();
  let n = 0; const tryScroll = () => {
  // React: 게시물이 불러와져 있으면 Feed.jsx가 이동·강조 (입력칸은 React 카드에 없음)
  if (S.posts.some(p => p.id === pid)) return focusCard(pid, 'start', 1800);
  if (n++ < 12) { if (S.postsHasMore) loadMorePosts(); setTimeout(tryScroll, 400); }return;
};
  setTimeout(tryScroll, 300);
}
// 지아의 하루 기록 알림 → 오늘 탭 열고 해당 기록으로
function goToLog(id) {
  setTab('today');S.logDate = dkey(new Date());
  TD.hl = { id, n: (TD.hl ? TD.hl.n : 0) + 1 };loadDay();return;
}
// 캘린더 일정 알림 → 캘린더 탭 열고 그 날짜·일정으로
function goToCalEvent(id) {
  setTab('cal');
  const ev = (S.events || []).find(e => String(e.id) === String(id));
  if (ev) { S.calSel = evDay(ev); S.calYM = S.calSel.slice(0, 7); }
  CAL_HL = { id, n: (CAL_HL ? CAL_HL.n : 0) + 1 };renderCalTab();return;
}
function navTarget(d) {   // 알림 데이터로 해당 화면 이동
  if (d.room) { setTab('chat'); openRoom(d.room); return; }
  const t = d.target || '';
  if (t.startsWith('post-')) return goToPost(t.slice(5));
  if (t.startsWith('cmt-')) return goToPost(t.slice(4), true);
  if (t.startsWith('log-')) return goToLog(t.slice(4));
  if (t.startsWith('cal-')) return goToCalEvent(t.slice(4));
  if (['album', 'today', 'feed', 'chat', 'cal'].includes(t)) return setTab(t);
  if (d.tab) setTab(d.tab);
}
// 현재 활성 서비스워커의 버전을 물어봄 (설정 진단용)
function getSwVersion() {
  return new Promise(resolve => {
    const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!sw) return resolve(null);
    let done = false; const fin = v => { if (!done) { done = true; resolve(v); } };
    try { const ch = new MessageChannel(); ch.port1.onmessage = e => fin(e.data && e.data.swVersion); sw.postMessage('version', [ch.port2]); }
    catch (_) { return fin(null); }
    setTimeout(() => fin(null), 1200);
  });
}
// 알림 클릭으로 저장된 이동 목표를 읽어 이동 (iOS 등 해시 유실 대비 — 부팅/복귀 시 호출)
async function consumePendingNav() {
  try {
    if (!('caches' in window)) return;
    const c = await caches.open('gia-nav');
    const r = await c.match('pending-nav'); if (!r) return;
    await c.delete('pending-nav');
    const d = await r.json();
    if (d && Date.now() - (d.ts || 0) < 180000 && (d.target || d.room || d.tab)) navTarget(d);
  } catch (_) {}
}
// 주소 해석은 React(Frame.jsx parseHash)가, 이동만 앱이
function routeTo(r) { if (!r) return;
  if (r.kind === 'room') { setTab('chat'); openRoom(r.val); } else if (r.kind === 'post') goToPost(r.val); else if (r.kind === 'log') goToLog(r.val);
  else if (r.kind === 'calev') goToCalEvent(r.val); else if (r.kind === 'tab') setTab(r.val); }
function routeHash() {
  return routeTo(GiaReact.parseHash(location.hash));
}
// 지금 이 푸시(채팅방)를 보고 있어서 알림을 안 띄워도 되는지
function suppressPush(pd) {
  if (document.visibilityState !== 'visible' || !started) return false;
  const room = pd && pd.room; if (!room) return false;   // 채팅 알림만 억제
  return S.tab === 'chat' && S.chatView === 'room' && (S.room || 'family') === room;
}
navigator.serviceWorker?.addEventListener('message', async e => {
  const d = e.data || {};
  if (d.type === 'ask-suppress') { const port = e.ports && e.ports[0]; if (port) port.postMessage({ suppress: suppressPush(d.push || {}) }); return; }
  if (d.push) { // 푸시 도착: 화면 이동 없이 조용히 새로고침 (실시간 누락 대비)
    if (VFAM) return;   // 다른 스페이스 방 보는 중엔 내 데이터로 덮어쓰지 않음
    await loadMessages(); renderBell(); return;
  }
  navTarget(d);   // 알림을 눌렀을 때 해당 화면으로 이동
});

// React 채팅 보내기 (기존 제출 처리와 같은 순서). 실패하면 false → 입력창에 글을 되돌림
async function chatSend(body) {
  if (roGuard()) return false;
  const imgs = pendImgs.slice(), stks = pendStk.slice();
  if (!body && !imgs.length && !stks.length) return true;
  const rf = replyTo ? { ...replyTo } : {}; clearReply();
  pendImgs = []; pendStk = []; renderPendBar(); updateSend();
  let usedRf = false;
  if (imgs.length) { await sendChatFiles(imgs, rf); usedRf = true; }
  for (const id of stks) {
    const srf = usedRf ? {} : rf; usedRf = true;
    const { data, error } = await sb.from('messages').insert({ kind: 'sticker', body: id, room: S.room, ...srf }).select().single();
    if (error) { toast('스티커 전송 실패: ' + error.message); } else if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); }
  }
  if (stks.length) { pickRoomMsgs(); renderChat(true); }
  if (!body) return true;
  const trf = usedRf ? {} : rf;
  const { data, error } = await sb.from('messages').insert({ body, room: S.room, ...trf }).select().single();
  if (error) { toast('전송 실패: ' + error.message); return false; }
  if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); pickRoomMsgs(); renderChat(true); }
  return true;
}
function updateSend() {
  try { renderChatInput(); } catch (_) {}return;
}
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
// 콜드스타트/OTA 리로드 직후 WebView가 100dvh를 잘못 잡아 입력창이 화면 밖으로 밀리는 문제 방지:
// 실제 innerHeight를 재서 .app 높이(--app-h)에 고정. 진입/복귀/리사이즈마다 재측정.
function setAppH() { try { const h = Math.round((window.visualViewport && window.visualViewport.height) || window.innerHeight); if (h > 80) document.documentElement.style.setProperty('--app-h', h + 'px'); } catch (_) {} }
let _typingAt = 0;
function sendTyping() { if (!channel || S.chatView !== 'room') return; const now = Date.now(); if (now - _typingAt < 1500) return; _typingAt = now;
  try { channel.send({ type: 'broadcast', event: 'typing', payload: { room: S.room, uid: S.me.user_id, nick: S.me.nickname } }); } catch (e) {} }
function renderTyping() {
  const bar = $('#typingBar');if (!bar) return;const now = Date.now();const t = S.typing[S.room] || {};
  Object.keys(t).forEach(u => { if (t[u].until <= now) delete t[u]; });
  const names = Object.values(t).map(x => x.nick);
  RF.typing = names.length && S.chatView === 'room' ? names : [];renderChatBars();return;
}
setInterval(() => { if (!document.hidden && S.chatView === 'room' && Object.keys(S.typing[S.room] || {}).length) renderTyping(); }, 1500);

function renderPeople() {
  const byPhone = {};
  Object.values(S.members).forEach(m => { (byPhone[m.phone] ||= { nick: m.nickname, uids: [] }).uids.push(m.user_id); if (m.nickname) byPhone[m.phone].nick = m.nickname; });
  const ppl = Object.values(byPhone).map(p => ({ nick: p.nick || '새 가족', uid: p.uids[0], on: p.uids.some(u => S.online.has(u)), chon: S.members[p.uids[0]]?.chon }))
    .sort((a, b) => (b.on - a.on) || a.nick.localeCompare(b.nick, 'ko'));
  const n = ppl.filter(p => p.on).length;
  if ($('#chatHead') && S.me) reactChatHead();renderStories();if (S.chatView === 'inbox' && $('#inbox')) renderInbox();return;
}

function subscribe() {
  channel = sb.channel('family-room', { config: { presence: { key: S.me.user_id } } });
  channel
    .on('presence', { event: 'sync' }, debounce(() => { S.online = new Set(Object.keys(channel.presenceState())); renderPeople(); }, 300))
    .on('broadcast', { event: 'typing' }, ({ payload: t }) => { if (!t || t.uid === S.me?.user_id) return;
      (S.typing[t.room] ||= {})[t.uid] = { nick: t.nick, until: Date.now() + 3500 };
      if (t.room === S.room && S.chatView === 'room') renderTyping(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, ({ new: m }) => {
      if (VFAM) return;
      if (S.allMsgs.some(x => x.id === m.id)) return;
      if (S.typing[m.room || 'family']) { delete S.typing[m.room || 'family'][m.created_by]; renderTyping(); }
      if (m.poll) m.msg_votes = m.msg_votes || [];
      S.allMsgs.push(m); signMsgMedia([m]).then(() => { pickRoomMsgs(); renderChat(); });
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, ({ old: o }) => { if (VFAM) return; if (o?.id) { S.allMsgs = S.allMsgs.filter(x => x.id !== o.id); pickRoomMsgs(); renderChat(); } else loadMessages(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, ({ new: m }) => { if (VFAM) return; const x = S.allMsgs.find(y => y.id === m.id); if (x) { Object.assign(x, m); msgStoreSave(); renderChat(); } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_rooms' }, debounce(async () => { if (VFAM) return; await loadRooms(); renderChatAll(); }, 300))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_room_members' }, debounce(async () => { if (VFAM) return; await loadRooms(); await loadMessages(); }, 400))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reads' }, ({ new: r }) => { if (VFAM) return; if (r?.user_id) { (S.reads[r.room || 'family'] ||= {})[r.user_id] = r.last_read_id; if (personOf(r.user_id) !== S.me?.phone) renderChat(); } })  // 내 읽음은 내 화면을 안 바꾸니 재렌더 생략(입장 직후 깜빡임 방지)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, debounce(async () => { if (VFAM) return; await loadReactions(); renderChat(); }, 300))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'msg_votes' }, applyMsgVoteRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, reloadPosts)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_photos' }, reloadPosts)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, debounce(async () => { await loadStories(); if (!svState) renderStories(); }, 400))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'story_likes' }, debounce(async () => { await loadStories(); }, 600))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'story_comments' }, debounce(async () => { await loadStories(); }, 600))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, applyLikeRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_votes' }, applyVoteRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments' }, applyCommentRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'baby_logs' }, reloadLogs)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'baby_events' }, () => reloadEvents())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_comments' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stories' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'story_comments' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'baby_logs' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'baby_events' }, secSyncRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, async () => { await loadMembers(); renderHeader(); })
    .subscribe(async st => { if (st === 'SUBSCRIBED') await channel.track({ nickname: S.me.nickname, at: Date.now() }); });
}
async function touchSeen() { try { await sb.rpc('touch_seen'); } catch (_) {} }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.me && started && !VFAM) { loadMessages(); reloadPosts(); reloadLogs(); renderFeedStatus(); markRead(); clearSeenNotis(); touchSeen(); consumePendingNav(); renderBell(); refreshSections(); }
});
// 알림 복귀를 더 확실히: 포커스·bfcache 복원 때도 저장된 이동 목표 확인 (안드로이드 대비)
window.addEventListener('focus', () => { if (started && S.me) { consumePendingNav(); renderBell(); } });
window.addEventListener('pageshow', () => { if (started && S.me) consumePendingNav(); });

async function openSettings() { settingsNav('menu'); }
/* ===== React 설정 시트 (web-react/src/Settings.jsx) — 화면 데이터 + 기존 동작을 actions로 ===== */
async function reactSettings(page, arg) {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isNativeApp = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
  const standalone = isNativeApp || matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const parent = isParent();
  const nav = (p, a) => settingsNav(p, a);
  const chonOptsM = CHON_ASSIGN.map(c => ({ v: String(c), t: CHON[c].n }));
  const sideOptsM = [{ v: 'P', t: '👨 아빠쪽' }, { v: 'M', t: '👩 엄마쪽' }];
  const sideLabel = s => s === 'M' ? '엄마쪽' : '아빠쪽';
  const A = { nav, back: () => nav('menu') };
  let m = { page: page || 'menu', key: (page || 'menu') + ':' + (arg || '') + ':' + Date.now() };
  if (m.page === 'babies') {
    Object.assign(m, { parent, canNewSpace: !(S.spaces || []).some(s => s.is_parent),
      babies: S.babies.map(b => ({ id: b.id, avatar: babyAvatarFor(b), first: b.baby_first, viewing: b.id === S.babyId,
        sub: (b.baby_gender === 'M' ? '남아' : b.baby_gender === 'F' ? '여아' : '성별 미설정') + (b.baby_birth ? ' · ' + b.baby_birth : '') })) });
    A.newSpace = () => { closeModal(); startNewSpace(); };
  } else if (m.page === 'baby') {
    const isNew = arg === 'new';
    const b = isNew ? { baby_first: '', baby_surname: '', baby_gender: null, baby_birth: '', baby_photo: '', feed_interval_min: 180 } : (S.babies.find(x => x.id === arg) || currentBaby() || {});
    Object.assign(m, { isNew, canDelete: S.babies.length > 1,
      baby: { id: isNew ? null : b.id, gender: b.baby_gender || null, surname: b.baby_surname || '', first: b.baby_first || '', birth: b.baby_birth || '', interval: b.feed_interval_min || 180, photo: b.baby_photo || '', avatar: isNew ? babyAvatarURI(b.baby_gender) : babyAvatarFor(b) },
      defaultAvatar: { M: babyAvatarURI('M'), F: babyAvatarURI('F'), none: babyAvatarURI(null) },
      intervals: [120, 150, 180, 210, 240, 270, 300].map(v => ({ v: String(v), t: hm(v) })) });
    const bid = isNew ? null : b.id;
    A.back = () => { applyBabyTheme(); nav('babies'); };
    A.previewTheme = g => setBoy(g === 'M');
    A.uploadBabyPhoto = async (id, f) => { toast('사진 올리는 중...');
      try { const blob = await cropSquare(f, 400); const path = `${S.me.user_id}/baby/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
        const { error: e2 } = await sb.rpc('update_baby', { p_id: id, p_photo: path }); if (e2) throw e2;
        await loadBabies(); renderHeader(); nav('baby', id); toast('사진을 바꿨어요');
      } catch (err) { toast('실패: ' + (err.message || err)); } };
    A.resetBabyPhoto = async id => { if (!confirm('기본 이미지로 바꿀까요?')) return; await sb.rpc('update_baby', { p_id: id, p_photo: '' }); await loadBabies(); renderHeader(); nav('baby', id); toast('기본 이미지로 바꿨어요'); };
    A.saveBaby = async o => {
      if (!o.first) return toast('아기 이름을 입력해주세요');
      const a = { p_first: o.first, p_surname: o.surname, p_gender: o.gender, p_birth: o.birth || null, p_feed_interval_min: o.interval };
      if (o.isNew) { const { data, error } = await sb.rpc('add_baby', a); if (error) return toast(error.message);
        if (o.newFile && data) { try { const blob = await cropSquare(o.newFile, 400); const path = `${S.me.user_id}/baby/${crypto.randomUUID()}.jpg`;
          const { error: ue } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (!ue) await sb.rpc('update_baby', { p_id: data, p_photo: path }); } catch (_) {} }
        await loadBabies(); loadAllBabies(); if (data) selectBaby(data); toast('아기를 추가했어요'); nav('babies'); }
      else { const { error } = await sb.rpc('update_baby', { p_id: o.id, ...a }); if (error) return toast(error.message); await loadBabies(); loadAllBabies(); applyBabyTheme(); renderHeader(); renderAlbum(); renderDay(); renderFeedStatus(); renderGuide(); scheduleNotify(); toast('저장했어요'); nav('babies'); }
    };
    A.deleteBaby = async (id, first) => {
      if (!confirm(`${first} 아기를 삭제할까요? 되돌릴 수 없어요.`)) return;
      const { error } = await sb.rpc('delete_baby', { p_id: id });
      if (error) return toast(error.message.includes('last_baby') ? '마지막 아기는 삭제할 수 없어요' : error.message);
      if (S.babyId === id) S.babyId = null; await loadBabies(); loadAllBabies(); applyBabyTheme(); renderHeader(); renderAlbum(); toast('삭제했어요'); nav('babies');
    };
    openReactSheet('settings', m, A); _modalThemeRestore = () => applyBabyTheme();   // 저장 안 하고 닫으면 실제 아기 테마로 원복
    return;
  } else if (m.page === 'invite') {
    Object.assign(m, { chonOpts: chonOptsM, sideOpts: sideOptsM, chonInfo: CHON_ASSIGN.map(c => ({ v: String(c), t: CHON[c].n, who: CHON[c].who, ex: CHON[c].ex })),
      canPick: isNative() || !!(navigator.contacts && navigator.contacts.select && window.ContactsManager) });
    A.pickContact = async () => {
      if (isNative()) { const r = await nativePickContact(); if (!r) return null;
        let dn = r.phone; if (dn.startsWith('82')) dn = '0' + dn.slice(2);
        if (!dn && !r.name) toast('이 연락처에서 번호·이름을 읽지 못했어요', 4000); else toast('불러왔어요' + (r.name ? ` · ${r.name}` : '') + (dn ? ` · ${fmtPhone(dn)}` : ''));
        return { phone: dn ? fmtPhone(dn) : '', name: r.name || '' }; }
      let sel; try { sel = await navigator.contacts.select(['name', 'tel'], { multiple: false }); }
      catch (err) { toast('연락처 불러오기 실패: ' + (err && err.message ? err.message : err), 5000); return null; }
      if (!Array.isArray(sel) || !sel.length) { toast('연락처를 가져오지 못했어요. 홈 화면에 설치한 앱에서 다시 시도해 주세요 (미리보기 창·일부 브라우저는 미지원)', 5000); return null; }
      const c = sel[0] || {}, tels = Array.isArray(c.tel) ? c.tel : (c.tel ? [c.tel] : []), names = Array.isArray(c.name) ? c.name : (c.name ? [c.name] : []);
      const rawTel = tels.find(t => digits(t).length >= 9) || tels[0] || '';
      let d = digits(rawTel); if (d.startsWith('82')) d = '0' + d.slice(2);
      const cname = names.find(x => x && String(x).trim());
      if (!d && !cname) toast('이 연락처에서 번호·이름을 읽지 못했어요 (' + (tels.length ? '번호 형식 문제' : '공유 항목 없음') + ')', 5000);
      else toast('불러왔어요' + (cname ? ` · ${String(cname).trim()}` : '') + (d ? ` · ${fmtPhone(d)}` : ''));
      return { phone: d ? fmtPhone(d) : '', name: cname ? String(cname).trim() : '' };
    };
    A.addInvite = async (phoneIn, label, chon, side) => {
      const phone = digits(phoneIn); if (!/^01\d{8,9}$/.test(phone)) { toast('휴대폰 번호를 확인해주세요'); return false; }
      const { error } = await sb.from('invites').upsert({ phone, label, chon, side, role: chon === 0 ? 'parent' : 'family' });
      if (error) { toast(error.message); return false; }
      setTimeout(() => shareInvite(phone), 0); return true;
    };
    A.loadInvites = async () => {
      const { data } = await sb.from('invites').select('*');
      const list = (data || []).slice().sort((a, b) => ((b.phone === S.me.phone) - (a.phone === S.me.phone)) || ((b.role === 'parent') - (a.role === 'parent')) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
      const joined = {}; Object.values(S.members).forEach(mm => { joined[mm.phone] = mm.nickname || '입장함'; });
      return list.map(i => ({ phone: i.phone, self: i.phone === S.me.phone, label: i.label || '', title: i.label || joined[i.phone] || '이름 없음', parent: i.role === 'parent',
        phoneText: fmtPhone(i.phone), joined: joined[i.phone] || '', chon: i.chon, side: i.side || 'B', chonName: CHON[i.chon] ? CHON[i.chon].n : '' }));
    };
    A.inviteLabel = async (phone, label) => { const { error } = await sb.from('invites').update({ label }).eq('phone', phone); if (error) toast(error.message); };
    A.inviteScope = async (phone, chon, side) => { side = chon === 0 ? 'B' : (side || 'B');
      const { error } = await sb.rpc('set_member_scope', { p_phone: phone, p_chon: chon, p_side: side }); if (error) return toast(error.message);
      await loadMembers(); renderPeople(); renderChatAll?.(); toast(`${CHON[chon].n}${chon === 0 ? '' : ' · ' + sideShort(side)}(으)로 바꿨어요`); };
    A.shareInvite = phone => shareInvite(phone);
    A.deleteInvite = async phone => {
      const mem = Object.values(S.members).find(mm => mm.phone === phone), nm = (mem && mem.nickname) || '이 사람';
      if (!confirm(mem ? `${nm}님을 가족 앨범에서 내보낼까요?\n더 이상 이 가족의 사진·기록·대화에 접근할 수 없어요.\n(이미 올린 콘텐츠는 남아요)` : '이 초대를 삭제할까요?')) return false;
      const { error } = await sb.from('invites').delete().eq('phone', phone); if (error) { toast('실패: ' + error.message); return false; }
      await loadMembers(); renderPeople(); toast(mem ? `${nm}님을 내보냈어요` : '초대를 삭제했어요'); return true;
    };
  } else if (m.page === 'invitecode') {
    m.sideOpts = sideOptsM;
    const msg = c => `우리 아기 가족 앨범 "Gia"에 초대할게요!\n앱에서 번호 인증 후 초대코드 [ ${c} ] 를 입력하면 바로 들어와요.`;
    A.loadCodes = async () => { const { data } = await sb.rpc('list_invite_codes'); const list = Array.isArray(data) ? data : [];
      return list.map(c => ({ code: c.code, sub: `${CHON[c.chon] ? CHON[c.chon].n : '친구'}${c.chon === 0 ? '' : ' · ' + sideLabel(c.side)}${c.label ? ' · ' + c.label : ''}` })); };
    A.issueCode = async (chon, side, label) => {
      const { data, error } = await sb.rpc('issue_invite_code', { p_chon: chon, p_side: side, p_label: label });
      if (error) { toast('발급 실패: ' + error.message); return false; }
      try { if (data && data.code) await navigator.clipboard.writeText(data.code); } catch (_) {}
      toast(`코드 ${data && data.code ? data.code : ''} 발급·복사됨 (${CHON[chon].n} · ${sideLabel(side)})`, 3500); return true;
    };
    A.copyCode = async code => { try { await navigator.clipboard.writeText(code); toast('코드를 복사했어요'); } catch (_) { toast(code); } };
    A.shareCode = async code => { try { if (navigator.share || isNative()) await nativeShare({ text: msg(code) }); else { await navigator.clipboard.writeText(msg(code)); toast('초대 문구를 복사했어요'); } } catch (_) {} };
    A.revokeCode = async code => { if (!confirm('이 코드를 삭제할까요? 이 코드로는 더 못 들어와요.')) return false; await sb.rpc('revoke_invite_code', { p_code: code }); return true; };
  } else if (m.page === 'broadcast') {
    A.sendBroadcast = async (title, body, url) => {
      if (!confirm(`전체 사용자에게 공지를 보낼까요?\n\n[${title}]\n${body}`)) return null;
      try { const { error } = await sb.rpc('send_broadcast', { p_title: title, p_body: body || null, p_url: url || './' }); if (error) throw error;
        toast('공지를 보냈어요 📢', 3000); nav('menu'); return {};
      } catch (err) { const msg = String(err.message || err); return { error: msg.includes('not_admin') ? '관리자만 보낼 수 있어요.' : '발송 실패: ' + msg }; }
    };
  } else if (m.page === 'blocks') {
    A.loadBlocks = async () => { await loadBlocks(); return [...(S.blocked || [])].map(ph => { const mm = personByPhone(ph); return { phone: ph, name: mm?.nickname || fmtPhone(ph), phoneText: fmtPhone(ph) }; }); };
    A.unblock = async ph => { try { await sb.rpc('unblock_user', { p_phone: ph }); S.blocked.delete(ph); } catch (_) {} try { renderAlbum(); renderChatAll(); } catch (_) {} };
  } else if (m.page === 'install') {
    Object.assign(m, { ios: isIOS, canPrompt: !!deferredInstall });
    A.installNow = async () => { deferredInstall.prompt(); deferredInstall = null; closeModal(); };
  } else {
    m.page = 'menu';
    Object.assign(m, { nickname: S.me.nickname, phoneText: fmtPhone(S.me.phone), chonName: CHON[S.me.chon ?? 99].n,
      roleText: parent ? '부모 (모든 사진 보기·기록·사진 올리기)' : `${CHON[S.me.chon ?? 99].n}에게 공개된 사진을 볼 수 있어요`,
      parent, babySub: S.babies.length > 1 ? `아기 ${S.babies.length}명` : S.fam.baby_name, admin: S.me.phone === '01030130317', standalone });
    Object.assign(A, {
      profile: () => openProfile(S.me.user_id), noti: () => openNotiSettings(),
      version: async () => isNative() ? { text: APP_VERSION, native: true } : { text: (await getSwVersion()) || APP_VERSION || '알 수 없음' },
      checkUpdate: async () => {
        if (isNative()) { toast('업데이트 확인 중…'); const res = await checkOTA(true);
          if (res && res.updated) toast('새 버전을 받았어요! 곧 자동 새로고침돼요 ✨', 4000);
          else if (res && res.ok) toast('이미 최신 버전이에요 👍', 3000);
          else toast('업데이트 확인 실패' + (res && res.reason ? ` (${res.reason})` : '') + ' · 잠시 후 다시 시도해주세요', 5000); return; }
        try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.update(); } catch (_) {}
        toast('업데이트를 확인했어요. 새 버전이 있으면 잠시 후 자동 적용돼요. 안 되면 앱을 완전히 닫았다 다시 열어주세요.', 4000); },
      logout: async () => { if (!confirm('이 기기에서 나갈까요? 다시 들어오려면 번호 인증이 필요해요.')) return; await msgStoreClear(); clearActiveFam(); localStorage.setItem('jia_relog', '1'); setTimeout(() => location.reload(), 120); },
      deleteAccount: async () => {
        if (!confirm('정말 회원탈퇴 하시겠어요?\n\n내가 만든 가족 공간의 사진·기록·스토리·대화가 모두 영구 삭제되고 되돌릴 수 없어요.')) return;
        const t = prompt('확인을 위해 "탈퇴" 라고 입력해주세요.'); if ((t || '').trim() !== '탈퇴') { toast('입력이 일치하지 않아 취소했어요'); return; }
        try { toast('계정을 삭제하는 중…'); const { error } = await sb.rpc('delete_account'); if (error) throw error;
          try { ['jia_familyId', 'jia_fam_uid', 'jia_babyId', 'jia_openRoom'].forEach(k => localStorage.removeItem(k)); } catch (_) {}
          await msgStoreClear(); await sb.auth.signOut(); toast('회원탈퇴가 완료됐어요', 3000); setTimeout(() => location.reload(), 800);
        } catch (err) { toast('탈퇴 실패: ' + (err.message || err), 5000); } },
    });
  }
  openReactSheet('settings', m, A);
}
async function settingsNav(page, arg) {
  return reactSettings(page, arg);
}
async function renderInvites() {
  const { data } = await sb.from('invites').select('*');
  const list = (data || []).slice().sort((a, b) =>
    ((b.phone === S.me.phone) - (a.phone === S.me.phone)) ||       // 본인(관리자) 먼저
    ((b.role === 'parent') - (a.role === 'parent')) ||             // 부모 먼저
    String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const joined = {}; Object.values(S.members).forEach(m => { joined[m.phone] = m.nickname || '입장함'; });
  $('#invList').innerHTML = list.map(i => `<div class="inv" data-p="${i.phone}">
    <div class="grow">${i.phone !== S.me.phone
      ? `<input data-a="label" value="${esc(i.label || '')}" placeholder="관계·호칭 (예: 외할머니)" maxlength="20" style="font-weight:700;font-size:15px;width:100%;padding:4px 6px;background:var(--s2);border:1px solid var(--line);border-radius:7px">`
      : `${esc(i.label || joined[i.phone] || '이름 없음')}`} ${i.role === 'parent' ? '👑' : ''}<small>${fmtPhone(i.phone)} · ${joined[i.phone] ? `✅ ${esc(joined[i.phone])}` : '⏳ 아직 안 들어옴'}</small>
      ${i.phone !== S.me.phone ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
        <select data-a="chon" style="padding:5px 30px 5px 8px;font-size:16px;width:auto;max-width:100%">${chonOpts(i.chon)}</select>
        <select data-a="side" ${i.chon === 0 ? 'style="display:none"' : ''} style="padding:5px 30px 5px 8px;font-size:16px;width:auto;max-width:100%">${inviteSideOpts(i.side || 'B')}</select>
      </div>` : `<small>${CHON[i.chon].n}</small>`}</div>
    <button data-a="share">초대 보내기</button>${i.phone !== S.me.phone ? `<button data-a="del" class="danger">${joined[i.phone] ? '내보내기' : '삭제'}</button>` : ''}</div>`).join('');
  $$('#invList input[data-a="label"]').forEach(inp => inp.onchange = async () => {
    const phone = inp.closest('.inv').dataset.p, label = inp.value.trim() || null;
    const { error } = await sb.from('invites').update({ label }).eq('phone', phone);
    if (error) return toast(error.message);
    toast('호칭을 바꿨어요');
  });
  const applyScope = async row => {
    const phone = row.dataset.p, chon = +row.querySelector('select[data-a="chon"]').value;
    const side = chon === 0 ? 'B' : (row.querySelector('select[data-a="side"]')?.value || 'B');
    const { error } = await sb.rpc('set_member_scope', { p_phone: phone, p_chon: chon, p_side: side });
    if (error) return toast(error.message);
    await loadMembers(); renderPeople(); renderChatAll?.();
    toast(`${CHON[chon].n}${chon === 0 ? '' : ' · ' + sideShort(side)}(으)로 바꿨어요`);
  };
  $$('#invList select[data-a="chon"]').forEach(sel => sel.onchange = async () => {
    const row = sel.closest('.inv'); const sideSel = row.querySelector('select[data-a="side"]');
    if (sideSel) sideSel.style.display = +sel.value === 0 ? 'none' : '';
    await applyScope(row);
  });
  $$('#invList select[data-a="side"]').forEach(sel => sel.onchange = () => applyScope(sel.closest('.inv')));
  $('#invList').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const phone = b.closest('.inv').dataset.p;
    if (b.dataset.a === 'share') shareInvite(phone);
    if (b.dataset.a === 'del') {
      const mem = Object.values(S.members).find(m => m.phone === phone);
      const nm = (mem && mem.nickname) || '이 사람';
      const msg = mem
        ? `${nm}님을 가족 앨범에서 내보낼까요?\n더 이상 이 가족의 사진·기록·대화에 접근할 수 없어요.\n(이미 올린 콘텐츠는 남아요)`
        : '이 초대를 삭제할까요?';
      if (!confirm(msg)) return;
      const { error } = await sb.from('invites').delete().eq('phone', phone);
      if (error) return toast('실패: ' + error.message);
      await loadMembers(); renderInvites(); renderPeople();
      toast(mem ? `${nm}님을 내보냈어요` : '초대를 삭제했어요');
    }
  };
}
async function shareInvite(phone) {
  const url = WEB_ORIGIN + '/';   // 초대 링크는 실제 도메인 (네이티브 location.origin=localhost 대비)
  // 1) 문자 서비스(SOLAPI)가 설정돼 있으면 서버에서 자동 발송 (미설정이면 건너뜀)
  try {
    const { data, error } = await sb.functions.invoke('send-invite', { body: { phone, url } });
    if (!error && data?.sent) { toast(`📩 ${fmtPhone(phone)} 으로 초대 문자를 보냈어요`, 3500); return; }
  } catch {}
  // 2) 공유 시트로 보내기 (카톡 등에서 선택) — 문자 대신
  const text = `[Gia · ${S.fam.baby_name} 가족 앨범] 👶\n${shortName()}의 사진과 하루를 함께 봐요!\n\n${url}\n\n접속 후 이 전화번호(${fmtPhone(phone)})로 본인 인증하면 입장돼요.`;
  await nativeShare({ title: `${shortName()} 가족 앨범`, text, url });
}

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
function renderInstall() {
  const box = $('#instSteps'); if (!box) return;
  const st = (n, t) => `<div><i>${n}</i><span>${t}</span></div>`;
  const url = location.href;
  let steps = '', btn = false, arrow = false;
  if (ENV.inapp) {
    steps = st(1, '카카오톡·네이버 등 <b>앱 안의 브라우저</b>에서는 설치가 안 돼요.') +
      (ENV.ios ? st(2, '오른쪽 아래 <b>⋯</b> 또는 공유 버튼 → <b>Safari로 열기</b>') : st(2, '오른쪽 위 <b>⋮</b> → <b>다른 브라우저로 열기</b> → Chrome')) +
      st(3, '열린 화면에서 이 안내를 따라 설치해주세요.');
    $('#instBtn').textContent = ENV.ios ? '🧭 Safari로 열기' : '🌐 Chrome으로 열기'; btn = true;
    $('#instBtn').onclick = () => {
      if (ENV.kakao) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
      else if (ENV.android) location.href = `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;end`;
      else { navigator.clipboard?.writeText(url); toast('주소를 복사했어요. Safari에 붙여넣어 주세요'); }
    };
  } else if (ENV.ios) {
    steps = ENV.iosNotSafari
      ? st(1, '아이폰은 <b>Safari</b>에서 설치하는 게 가장 확실해요. 주소를 복사해서 Safari로 열어주세요.') + st(2, 'Safari 아래 <b>공유 버튼 (□↑)</b> → <b>홈 화면에 추가</b>')
      : st(1, '화면 아래 <b>공유 버튼 (□↑)</b>을 눌러주세요') + st(2, '메뉴를 내려서 <b>홈 화면에 추가</b>를 누르세요') + st(3, '오른쪽 위 <b>추가</b> → 홈 화면의 <b>지아 앨범</b> 아이콘으로 열기');
    arrow = !ENV.iosNotSafari;
    if (ENV.iosNotSafari) { btn = true; $('#instBtn').textContent = '📋 주소 복사하기';
      $('#instBtn').onclick = () => { navigator.clipboard?.writeText(url); toast('복사했어요! Safari 주소창에 붙여넣어 주세요'); }; }
    else { btn = true; $('#instBtn').textContent = '📲 홈 화면에 추가하기'; $('#instBtn').onclick = openIosGuide; }
  } else if (deferredInstall) {
    steps = st(1, '아래 <b>앱 설치하기</b> 버튼을 누르세요') + st(2, '<b>설치</b>를 누르면 홈 화면에 아이콘이 생겨요');
    btn = true; $('#instBtn').textContent = '📲 앱 설치하기';
    $('#instBtn').onclick = async () => { deferredInstall.prompt(); const r = await deferredInstall.userChoice; deferredInstall = null;
      if (r.outcome === 'accepted') $('#install').classList.add('hidden'); else renderInstall(); };
  } else if (ENV.android) {
    steps = ENV.samsung
      ? st(1, '아래 메뉴 <b>≡</b> 를 누르세요') + st(2, '<b>현재 페이지 추가 → 홈 화면</b>을 누르세요')
      : st(1, '오른쪽 위 <b>⋮</b> 메뉴를 누르세요') + st(2, '<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누르세요') + st(3, '홈 화면의 <b>지아 앨범</b> 아이콘으로 열기');
  } else {
    steps = st(1, '휴대폰에서 이 주소를 열면 앱으로 설치할 수 있어요.') + st(2, 'PC Chrome·Edge는 주소창 오른쪽 <b>설치 아이콘(⊕)</b>으로 설치할 수 있어요.');
  }
  box.innerHTML = steps;
  $('#instBtn').classList.toggle('hidden', !btn);
  $('#instArrow').classList.toggle('hidden', !arrow);
}
function openIosGuide() {
  return openReactSheet('iosGuide', { key: 'ig' }, {});
}
function maybeShowInstall() {
  if (ENV.standalone) return;
  if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) return;  // 네이티브 앱은 이미 설치됨 → 안내 숨김
  try { if (sessionStorage.getItem('jia_inst_skip')) return; } catch {}
  renderInstall(); $('#install').classList.remove('hidden');
}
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
const bootDone = () => { clearTimeout(BOOT_TIMER); const f = document.getElementById('bootFail'); if (f && !BOOT_HARD_FAIL) f.remove(); };
boot().then(bootDone, err => { bootDone(); throw err; }).catch(err => { console.error(err); if (isNetErr(err)) return bootFail(err); try { window.giaLogError && window.giaLogError('boot', err && err.message, err && err.stack, 'boot'); } catch (_) {} toast('연결에 실패했어요: ' + err.message, 5000); show('gate'); });
// React 앱 장치 (Frame.jsx AppEnv): 채팅 모드 표시 + 키보드·뒤로가기·붙여넣기·영상 하나만·전화번호 하이픈
function renderAppEnv() {
  try { void IS_NATIVE; } catch (_) { return; }   // 스크립트 다 읽기 전 호출이면 끝에서 한 번에 그림
  GiaReact.openSheet(document.getElementById('appEnvSlot'), 'appEnv', { key: 'env', native: IS_NATIVE, tab: S.tab, inRoom: S.chatView === 'room', body: { ...RF.body }, chatMode: S.tab === 'chat',
    roomMode: S.tab === 'chat' && S.chatView === 'room' && RF.inbox !== true, inboxMode: RF.inbox == null ? null : RF.inbox }, {
    fmtPhone: fmtPhoneLive, inRoom: () => !!(S.me && S.chatView === 'room'),
    addFiles: fs => { fs.forEach(f => pendImgs.push(f)); renderPendBar(); focusChatIn(); },
    scrollChatInRoom: anyTab => { if (S.chatView === 'room' && (anyTab || S.tab === 'chat')) scrollChat(); },
    setTab: t => setTab(t), route: r => routeTo(r), appActive: on => { if (on) refreshSections(); else setNativeBadge(); },
    leaveRoom: () => { S.chatView = 'inbox'; stkSet(false); if (typeof VFAM !== 'undefined' && VFAM) { restoreVFAM(); renderChatAll(); loadOverview().catch(() => {}); } renderChatAll(); } });
}
if (GiaReact.setProfileOpener) GiaReact.setProfileOpener(u => openProfile(u));   // React 화면의 사람 사진·이름 누르기
try { renderScreens(); renderTodayR(); renderFeedR(); renderTabsR(); renderAlbumBar(); renderFab($('#fab')?.classList.contains('hidden')); renderChatInput(); renderChatBars(); renderAppEnv(); } catch (e) { console.warn('shell', e); }
