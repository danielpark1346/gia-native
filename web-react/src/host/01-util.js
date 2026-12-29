/* 공통 도우미 (날짜·문자열·저장소 등) */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function _k(t) {
  return new Date(new Date(t).getTime() + KSTMS);
} // KST로 shift해 getUTC*로 읽음

function dkey(t) {
  const d = _k(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function parseKey(k) {
  return new Date(k + 'T00:00:00+09:00');
} // 그 날 KST 자정의 시각

function addDays(k, n) {
  const d = new Date(k + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
function fmtDate(k) {
  const d = new Date(k + 'T00:00:00Z');
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WD[d.getUTCDay()]})`;
}
// 2026년 12월 19일 (토)
function fmtDateY(k) {
  const d = new Date(k + 'T00:00:00Z');
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WD[d.getUTCDay()]})`;
}
function fmtTime(t) {
  const d = _k(t);
  let h = d.getUTCHours();
  const ap = h < 12 ? '오전' : '오후';
  h = h % 12 || 12;
  return `${ap} ${h}:${pad(d.getUTCMinutes())}`;
}
function clock(s) {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${pad(m)}:${pad(x)}`;
}
function hm(min) {
  min = Math.max(0, Math.round(min));
  const h = Math.floor(min / 60),
    m = min % 60;
  return h ? (m ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`;
}
function ago(t) {
  const m = (Date.now() - new Date(t)) / 60000;
  return m < 1 ? '방금' : hm(m) + ' 전';
}

function digits(s) {
  return String(s || '').replace(/\D/g, '');
}

function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}
function saveCache() {
  if (S.godView || VFAM) return; // 👑 다른 가족/스페이스 보기 중엔 캐시에 저장하지 않음(복귀 후 잔상 방지)
  const uid = S.me?.user_id || '';
  const put = (nP, nM, withUrls) => {
    const snap = {
      ts: Date.now(),
      uid,
      famId: ACTIVE_FAM || '',
      fam: S.fam,
      members: S.members,
      posts: (S.posts || []).slice(-nP),
      allMsgs: msgsForCache(nM),
      feeds: (S.feeds || []).slice(-60),
      urls: withUrls ? Object.fromEntries(Object.entries(S.urls).filter(([, v]) => v && !String(v.url || '').startsWith('blob:'))) : {},
      reads: S.readsReady ? S.reads : null,
      cleared: S.cleared || {},
      rooms: S.rooms || {},
      overview: S.overview || [],
      famOut: S.famOut ? [...S.famOut] : null,
      famLeftSelf: !!S.famLeftSelf,
      sideOut: S.sideOut ? [...S.sideOut] : null,
    };
    localStorage.setItem(CKEY, JSON.stringify(snap));
  };
  try {
    put(200, 300, true);
  } catch {
    try {
      localStorage.removeItem(CKEY);
      put(80, 120, true);
    } catch {
      try {
        put(60, 100, false);
      } catch (e) {
        /* 포기 */
      }
    }
  }
}
function openLegal(which) {
  return openReactSheet('legal', { key: 'lg' + which, which, date: LEGAL_DATE }, {});
}
function openJoinByCode() {
  return openReactSheet(
    'joinByCode',
    { key: 'jc' },
    {
      join: async code => {
        try {
          const { data, error } = await DB.rpc.joinByCode({ p_phone: S.me.phone, p_code: code });
          if (error) throw error;
          const fid = data && data.family_id;
          toast('가족에 참여했어요! 이동 중…', 1500);
          if (fid) {
            try {
              localStorage.removeItem('jia_babyId');
            } catch (_) {}
            setActiveFam(fid);
          }
          setTimeout(() => location.reload(), 700);
          return null;
        } catch (err) {
          const m = String(err.message || err);
          return m.includes('bad_code')
            ? '초대코드가 맞지 않아요. 다시 확인해주세요.'
            : m.includes('phone_not_verified')
              ? '전화번호 인증이 필요해요.'
              : '참여 실패: ' + m;
        }
      },
    },
  );
}
/* 스티커 ↔ 키보드 바꾸기 (휴대폰, 카톡 방식): 스티커는 입력창 '아래', 키보드가 있던 자리에 같은 높이로 뜸
   - 입력칸이 늘 같은 높이에 있으므로 키보드가 올라올 때 화면이 밀리지 않음 (전에는 스티커가 입력창 위에 떠서, 밀린 만큼 빈 공간이 남았음)
   - 키보드 높이는 기기·화면 폭마다 달라서 뜰 때마다 기억해 둠 (Frame.jsx AppEnv가 kbHeight로 알려줌) */
var _stkT = 0;
function stkPhone() {
  return !matchMedia('(min-width:901px)').matches;
}
function stkHeight() {
  const h = (LS.get('gia_kb_h', null) || {})[innerWidth] || 340,
    full = Math.max(innerHeight, (RF.fullH || {})[innerWidth] || 0);
  return Math.round(Math.max(200, Math.min(h, full * 0.6)));
}
function stkSet(v) {
  const nv = v === 'toggle' ? !RF.stkOpen : !!v;
  clearTimeout(_stkT);
  if (nv === RF.stkOpen) return;
  RF.stkOpen = nv;
  if (nv) document.documentElement.style.setProperty('--stk-h', stkHeight() + 'px');
  document.body.classList.toggle('stk-open', nv);
  try {
    renderChatBars();
    renderChatInput();
  } catch (_) {}
  if (nv && stkPhone()) {
    setTimeout(() => {
      if (S.chatView === 'room') scrollChat();
    }, 60);
  }
  try {
    window.placeUpProg && setTimeout(window.placeUpProg, 60);
  } catch (_) {}
}
// 스티커 버튼: 키보드가 떠 있으면 내리고 그 자리에 스티커
function stkToggle() {
  renderStk();
  if (RF.stkOpen) return stkSet(false);
  stkKbDown();
  stkSet(true);
}
// 키보드가 떠 있으면 내림 (그 자리에 이모티콘 창을 깖)
function stkKbDown() {
  if (stkPhone()) {
    const ae = document.activeElement;
    if (ae && ae.blur) ae.blur();
    // 안드로이드 앱은 키보드가 화면을 덮는 방식 → 앱 높이를 바로 되돌리고 스티커를 깔아 두면 키보드가 내려가며 드러남
    if (document.body.classList.contains('kb-android')) {
      document.documentElement.style.setProperty('--kb', '0px');
      document.body.classList.remove('kb-open', 'kb-sub', 'kb-android');
    }
  }
}
// 입력칸을 누름: 키보드가 실제로 뜰 때(kbShown) 스티커를 치움. 키보드가 안 뜨는 기기(외장 키보드)는 잠시 뒤 치움
function stkFocus() {
  if (!RF.stkOpen || !stkPhone()) return;
  clearTimeout(_stkT);
  _stkT = setTimeout(() => stkSet(false), 900);
}
function kbShown(h) {
  window.dispatchEvent(new Event('gia:kbshown'));
  if (h > 150) {
    const o = LS.get('gia_kb_h', null) || {};
    if (o[innerWidth] !== h) {
      o[innerWidth] = h;
      LS.set('gia_kb_h', o);
    }
  }
  if (RF.stkOpen && stkPhone()) stkSet(false);
}
// 고정 틀의 글자 한 조각: React면 Text 부품으로, 아니면 textContent
function setText(el, text) {
  if (!el) return;
  GiaReact.live(el, 'text', { get: () => ({ key: 't', text: String(text ?? '') }) }, {});
}
function fileToB64(f) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(f);
  });
}

function fmtMB(b) {
  return b >= 1073741824 ? (b / 1073741824).toFixed(2) + 'GB' : (b / 1048576).toFixed(1) + 'MB';
}

/* 모유 타이머 (기기에 저장 → 앱을 닫아도 유지) */
function T0() {
  return { start: null, L: 0, R: 0, B: 0, side: null, sideAt: null, last: null, lastAt: null, botKind: 'formula', botMl: 60, botOn: false };
}

function noteFreq(n) {
  if (n === 'R') return 0;
  const m = /^([A-G])(#?)(\d)$/.exec(n);
  const pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0);
  const midi = (+m[3] + 1) * 12 + pc;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function fmtDur(s) {
  s = Math.round(s || 0);
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60);
  return h ? `${h}시간 ${m}분` : m ? `${m}분` : `${s}초`;
}

function addMonths(k, n) {
  const d = parseKey(k),
    day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return dkey(d);
}

function isOnline(phone) {
  return Object.values(S.members).some(x => x.phone === phone && S.online.has(x.user_id));
}

function shortAgo(t) {
  const m = (Date.now() - new Date(t)) / 6e4;
  return m < 1 ? '방금' : m < 60 ? `${Math.floor(m)}분` : m < 1440 ? `${Math.floor(m / 60)}시간` : `${Math.floor(m / 1440)}일`;
}
// 탭 = 열기, 길게 누르기 = 방 정보
function bindLongPress(el, sel, onLong, onTap) {
  let t,
    fired = false,
    sx = 0,
    sy = 0;
  el.addEventListener('pointerdown', e => {
    const b = e.target.closest(sel);
    if (!b) return;
    fired = false;
    sx = e.clientX;
    sy = e.clientY;
    t = setTimeout(() => {
      fired = true;
      navigator.vibrate?.(15);
      onLong(b, e);
    }, 520);
  });
  el.addEventListener('pointermove', e => {
    if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 10) clearTimeout(t);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => clearTimeout(t)));
  el.addEventListener('contextmenu', e => {
    const b = e.target.closest(sel);
    if (b && b.classList.contains('media')) e.preventDefault();
  });
  el.addEventListener(
    'click',
    e => {
      const b = e.target.closest(sel);
      if (!b) return;
      if (fired) {
        e.preventDefault();
        e.stopPropagation();
        fired = false;
        return;
      }
      onTap && onTap(b, e);
    },
    true,
  );
}

function toHref(u) {
  return /^https?:\/\//i.test(u) ? u : 'https://' + u;
}

function emojiOnly(str) {
  const s = (str || '').trim();
  if (!s) return 0;
  try {
    const stripped = s.replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{200D}\uFE0F\u20E3\s]/gu, '');
    if (stripped.length) return 0;
    const m = s.match(/\p{Extended_Pictographic}/gu);
    return m && m.length <= 8 ? m.length : 0;
  } catch (e) {
    return 0;
  }
}
function b64ToU8(b) {
  const p = '='.repeat((4 - (b.length % 4)) % 4);
  const s = atob((b + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...s].map(c => c.charCodeAt(0)));
}
// 콜드스타트/OTA 리로드 직후 WebView가 100dvh를 잘못 잡아 입력창이 화면 밖으로 밀리는 문제 방지:
// 실제 innerHeight를 재서 .app 높이(--app-h)에 고정. 진입/복귀/리사이즈마다 재측정.
function setAppH() {
  try {
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight,
      ae = document.activeElement,
      typing = !!(ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName));
    const h = Math.round(typing ? vh : Math.max(vh, window.innerHeight)); // 글 쓰는 중이 아니면 키보드 때 높이를 쓰지 않음
    if (h > 80) document.documentElement.style.setProperty('--app-h', h + 'px');
  } catch (_) {}
}
function maybeShowInstall() {
  if (ENV.standalone) return;
  if (window.giaDesktop || !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''))
    return; /* PC(앱·브라우저)는 설치 안내 없이 바로 로그인 화면 */
  if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) return; // 네이티브 앱은 이미 설치됨 → 안내 숨김
  try {
    if (sessionStorage.getItem('jia_inst_skip')) return;
  } catch {}
  showInstall(true);
}
