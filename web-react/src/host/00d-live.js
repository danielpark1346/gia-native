/* 타이머·알림·읽음·실시간 준비 */
/* ===== React 수유 탭 (web-react/src/FeedTab.jsx) ===== */
const FT = { status: false, pet: false, timers: false, bot: false, guide: false };
let FW = null,
  _petKey = '',
  _petSay = '';

/* 다음 수유 알림 (앱이 열려 있거나 백그라운드에 살아있을 때) */
let notiTimer;
let pushFeedOn = false;
$('#notiBtn') &&
  ($('#notiBtn').onclick = async () => {
    if (pushSupported()) return openNotiSettings();
    if (notiOn()) {
      LS.set('jia_noti', false);
    } else {
      if (!('Notification' in window)) return renderNoti();
      const p = await Notification.requestPermission();
      if (p !== 'granted') toast('알림 권한이 거부됐어요. 브라우저 설정에서 허용해주세요.');
      LS.set('jia_noti', p === 'granted');
    }
    scheduleNotify();
  });
// 체류 시간 집계: 화면을 보고 있던 시간을 누적
let _activeStart = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') _activeStart = Date.now();
  else flushActive();
});
window.addEventListener('pagehide', flushActive);
// 특정 전화번호가 보유한 "왕" 배지들 HTML
const FAM_BADGES = [
  ['visitKing', '👑', '방문왕', 'vk'],
  ['timeKing', '⏱️', '체류왕', 'tk'],
  ['likeKing', '❤️', '좋아요왕', 'lk'],
  ['storyKing', '✨', '스토리왕', 'sk'],
  ['commentKing', '💬', '댓글왕', 'ck'],
  ['postKing', '📷', '게시물왕', 'pk'],
];
// 방문 횟수 타이틀(뱃지) — 13단계
const GIA_TIERS = [
  [0, 'Gia 새싹', '🌱', '#49C17A'],
  [2, 'Gia 새내기', '🌿', '#5BBF6A'],
  [5, 'Gia 친구', '🌸', '#FF9BC4'],
  [10, 'Gia Lover', '💗', '#FF5FA2'],
  [20, 'Gia 찐팬', '💞', '#FF4D8D'],
  [35, 'Gia 팬클럽', '⭐', '#4AA3FF'],
  [55, 'Gia 열혈팬', '🌟', '#2E8BFF'],
  [80, 'Gia 준전문가', '🏅', '#A07CFF'],
  [120, 'Gia 전문가', '🏆', '#8E7CFF'],
  [170, 'Gia 마스터', '💎', '#36C5D0'],
  [250, 'Gia 레전드', '👑', '#C9A227'],
  [350, 'Gia 수호신', '🦄', '#FF8A3D'],
  [500, 'Gia 신화', '🔱', '#FFB020'],
];
// 지아 관심온도: 방문·체류로 오르고, 안 오면 식는다 (0~100°)
const GIA_BASE_TEMP = 36.5; // 당근 매너온도처럼 기본 36.5°에서 시작
// 어디서든 아바타·이름을 누르면 프로필
document.addEventListener(
  'click',
  e => {
    const t = e.target.closest('[data-act="prof"][data-u]');
    if (!t || t.closest('#sheet')) return;
    e.stopPropagation();
    openProfile(t.dataset.u);
  },
  true,
);

/* =========================================================
 *  지아 캐릭터 (다마고치처럼 수유 상태에 따라 표정이 바뀜)
 * ========================================================= */
const PET = {
  eating: { face: 'eat', say: ['냠냠 맛있어요 🍼', '꿀꺽꿀꺽~', '엄마 최고!'], fx: 'hearts', mood: '먹는 중' },
  sleeping: { face: 'sleep', say: ['쿨쿨… 💤', '새근새근…', '꿈나라 여행 중'], fx: 'zzz', mood: '자는 중' },
  full: { face: 'happy', say: ['배불러요~ 행복해요 💕', '헤헤 기분 최고!', '방금 맘마 먹었어요'], fx: 'hearts', mood: '배불러요' },
  ok: { face: 'smile', say: ['기분 좋아요 ☺️', '놀아주세요!', '까꿍!'], fx: '', mood: '기분 좋아요' },
  peckish: { face: 'hmm', say: ['슬슬 배고파요…', '맘마 시간 다가와요', '쪽쪽… 손가락 빨기'], fx: 'sweat', mood: '조금 배고파요' },
  hungry: { face: 'cry', say: ['배고파요!! 응애~ 😭', '맘마 주세요!!', '응애응애!'], fx: 'tears', mood: '배고파요!' },
  none: { face: 'smile', say: ['안녕하세요! 저는 지아예요', '첫 맘마를 기록해 주세요'], fx: '', mood: '반가워요' },
};
let petKey = '';

S.events = [];
S.calSel = dkey(new Date());
S.calYM = S.calSel.slice(0, 7);
const reloadEvents = debounce(loadEvents, 400);

/* =========================================================
 *  가족 대화방 + 접속자
 * ========================================================= */
/* =========================================================
 *  대화: 가족 단톡 + 1:1 DM + 단체방 (인스타 DM 구조)
 * ========================================================= */
S.room = 'family';
S.chatView = 'inbox';
S.allMsgs = [];
S.msgs = [];
S.reads = {};
S.readsReady = false;
S.rx = {};
S.rooms = {};
S.cleared = {};
S.typing = {};
/* ----- 메시지 로컬 저장소(IndexedDB): 카톡처럼 폰에 쌓아두고, 켜면 바로 보여준 뒤 서버에선 '바뀐 것만' 받음 ----- */
const MSG_KEEP = 6000;
let _msgDb = null;
const msgStoreSave = debounce(msgStorePut, 900);
/* 채팅 받기 (대규모 기준: 커서 동기화 + 방별 페이지)
   - 처음: 방마다 최근 MSG_PAGE개만 (msgs_bootstrap)
   - 다시 열 때: 마지막 동기화 이후 바뀐 것·지워진 id만 (msgs_sync) → 몇 개 안 되는 작은 응답
   - 방에서 위로 올리면: 그 방의 더 오래된 메시지를 MSG_PAGE개씩 (id 기준 키셋) */
const MSG_PAGE = GiaReact.chatData.PAGE; // 실제 값은 web-react/src/data/chatSync.js
S.msgCursor = null;
S.roomMore = {};
S.consents = {};
const WEB_ORIGIN = 'https://giafamilysns.com'; // 공개 링크용 실제 도메인 (네이티브 location.origin=localhost 대비)

/* ----- 말풍선 ----- */
// http(s):// 주소 + www. 주소 + 흔한 도메인(.com/.kr 등)도 링크로
const URL_RE =
  /(https?:\/\/[^\s<]+|www\.[^\s<]+|[a-z0-9][-a-z0-9]*(?:\.[a-z0-9][-a-z0-9]*)*\.(?:com|net|org|io|kr|me|app|dev|tv|xyz|shop|info|link|blog|site|biz|gg|news|co)(?:\/[^\s<]*)?)/gi;
const S_ogCache = {};
if (GiaReact.setLinkFetcher) GiaReact.setLinkFetcher(u => getLinkPreview(u)); // React 링크 카드가 쓰는 불러오기 (캐시 공유)
const SEC_TABS = ['today', 'cal', 'album', 'feed'];
const markRead = debounce(async () => {
  if (!S.me || !S.msgs.length || !chatVisible()) return;
  const room = S.room,
    maxId = S.msgs[S.msgs.length - 1].id;
  if (myLastRead(room) >= maxId) return;
  (S.reads[room] ||= {})[S.me.user_id] = maxId;
  renderBadge();
  await DB.chatReads.upsert({
    family_id: VFAM || ACTIVE_FAM || S.me.family_id,
    user_id: S.me.user_id,
    room,
    last_read_id: maxId,
    updated_at: new Date().toISOString(),
  });
}, 600);

let pendImgs = [];
(() => {
  const chat = $('#chat');
  if (!chat || true) return; // React 채팅은 Chat.jsx에서 밀어서 답장 처리
  let row = null,
    sx = 0,
    sy = 0,
    dx = 0,
    active = false;
  chat.addEventListener(
    'touchstart',
    e => {
      if (e.touches.length !== 1) {
        row = null;
        return;
      }
      row = e.target.closest('.mrow[data-id]');
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      dx = 0;
      active = false;
    },
    { passive: true },
  );
  chat.addEventListener(
    'touchmove',
    e => {
      if (!row) return;
      dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (!active && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) active = true;
      if (active) {
        const d = Math.max(-72, Math.min(72, dx));
        row.style.transition = 'none';
        row.style.transform = `translateX(${d}px)`;
      }
    },
    { passive: true },
  );
  const end = () => {
    if (!row) return;
    const r = row,
      moved = active,
      fired = Math.abs(dx) >= 46;
    row = null;
    active = false;
    r.style.transition = 'transform .18s';
    r.style.transform = '';
    if (moved && fired) startReply(+r.dataset.id);
  };
  chat.addEventListener('touchend', end, { passive: true });
  chat.addEventListener('touchcancel', end, { passive: true });
})();

// 스티커 그림이 이 폰에 없으면(상대가 더 새 버전에서 보냄) 인터넷에서 받아 보여줌 — 한 번만
document.addEventListener(
  'error',
  e => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG' || t._stkNet) return;
    const m = /(?:^|\/)stickers\/(\d+)\.webp/.exec(t.getAttribute('src') || '');
    if (m) {
      t._stkNet = true;
      t.src = `https://jia-family-album-me6i.netlify.app/stickers/${m[1]}.webp`;
    }
  },
  true,
);
const STK_N = 28;
/* 스티커 번호: 101~128 = 모든 가족 공용(곰돌이), 01~28 = 지아 스티커(지아네에서만 고를 수 있음. 이미 보낸 메시지가 이 번호를 써서 번호·파일은 그대로 둠) */
const isOwnStk = id => String(id).includes('/'); // 저장소에 올린 스티커(경로) / 앱에 들어 있는 스티커(번호)
function stkSrc(id) {
  return isOwnStk(id) ? urlOf(id) : `stickers/${id}.webp`;
}
const stkCommon = () => Array.from({ length: STK_N }, (_, i) => String(101 + i));
// PC에서 파일 끌어다 놓기 (드래그앤드롭) — React는 Frame.jsx AppEnv가 처리
(() => {
  const zone = $('#aside');
  if (!zone || true) return;
  const inRoom = () => S.me && S.chatView === 'room';
  ['dragenter', 'dragover'].forEach(ev =>
    zone.addEventListener(ev, e => {
      if (!inRoom() || !(e.dataTransfer && [...e.dataTransfer.types].includes('Files'))) return;
      e.preventDefault();
      zone.classList.add('aside-drop');
    }),
  );
  ['dragleave', 'dragend'].forEach(ev =>
    zone.addEventListener(ev, e => {
      if (e.target === zone) zone.classList.remove('aside-drop');
    }),
  );
  zone.addEventListener('drop', e => {
    zone.classList.remove('aside-drop');
    if (!inRoom()) return;
    const fs = [...(e.dataTransfer?.files || [])];
    if (!fs.length) return;
    e.preventDefault();
    fs.slice(0, 10).forEach(f => pendImgs.push(f));
    renderPendBar();
    focusChatIn();
  });
})();
