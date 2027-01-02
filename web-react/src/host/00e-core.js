/* 푸시·탭 파일 읽기·앱 시작 */

/* =========================================================
 *  푸시 알림 (앱이 꺼져 있어도)
 * ========================================================= */
const VAPID_PUBLIC = 'BDeGadkhm587baex4vs8JORBE9keKFiwt4w9mu5Ixx9dqLqO3T_4pFuf8SW_SOrxFjRWyX1S4Dk08Fhh5r8XF9c';
const PREF_UI = [
  [
    'feed',
    '🍼',
    '수유 시간 알림',
    () =>
      feedAlarmOn() ? `마지막 수유 후 ${hm(intervalMin())}이 지나면 알려드려요` : `아기 프로필에서 '알림 없음'으로 꺼져 있어요 (${shortName()})`,
  ],
  ['log', '📋', '내 아기 기록 알림', () => '수유·기저귀·메모 등 새 기록이 올라오면'],
  ['log_kin', '📋', '아기 기록 알림', () => '수유·기저귀 등 나에게 공개된 새 기록이 올라올 때마다. 하루에 여러 번 올 수 있어요'], // 가족·친척으로 들어간 집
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
// 새 주소로도 안 열릴 때만 진짜로 파일이 없는지 확인해서 기록 (파일마다 한 번)
const _goneSeen = new Set();
async function mediaGone(once, src, path, tag) {
  if (_goneSeen.has(once) || navigator.onLine === false) return;
  _goneSeen.add(once);
  try {
    const r = await fetch(src, { headers: { Range: 'bytes=0-0' } });
    if (r.status === 404) window.giaLogError && giaLogError('media', '파일 없음(404): ' + path, '', tag);
  } catch (_) {
    _goneSeen.delete(once);
  }
}
let _nativePushInit = false,
  _pushRegistered = false,
  _clearAfterReg = false;

// ── 자작 OTA(라이브 업데이트, 네이티브 전용) ─────────────────────
// 웹 코드만 바꿔 Netlify의 version.json이 새 버전을 가리키면, 앱이 조용히 받아서
// 다음 실행 때 적용. 네이티브 플러그인 추가(재빌드) 없이 JS/UI 수정이 반영됨.
const APP_VERSION = 'gia-v357'; // 배포 때 sw.js VERSION이랑 같이 올림 (실행 중 번들의 버전 = 이 값)
/* 탭별 본체 파일(host/<탭>.js) 읽기 — 공통 파일(host.js)엔 탭 화면·동작이 없고, 앱이 뜬 뒤 탭 파일을 따로 읽음.
   공통 코드가 아직 안 읽힌 탭의 함수를 부르면 build-host.mjs가 만든 '대리 함수'가 TAB.call로 넘겨서,
   탭 파일을 읽은 뒤 진짜 함수를 부름. 화면 그리기(render…)는 기다리는 동안 여러 번 불려도 마지막 한 번만. */
/* 결과를 안 기다리는 서버 요청 보내기: Supabase 요청은 기다려야(.then/await) 실제로 나가므로,
   '보내고 잊기'도 반드시 이걸 거쳐야 함 (예전에 공구 노출·클릭, 문자 기록이 이 때문에 한 번도 안 나갔음) */
function fire(q, what) {
  try {
    if (q && typeof q.then === 'function')
      q.then(
        r => {
          if (r && r.error) console.warn('fire', what || '', r.error.message);
        },
        e => console.warn('fire', what || '', e),
      );
  } catch (_) {}
}
var TAB = (function () {
  const loading = {},
    done = {},
    stubSet = new Set(),
    pend = {};
  const NAMES = ['album', 'chat', 'today', 'cal'];
  function load(t, n = 0) {
    if (done[t]) return Promise.resolve();
    if (loading[t]) return loading[t];
    loading[t] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'host/' + t + '.js?v=' + APP_VERSION;
      s.onload = () => (done[t] ? res() : rej(new Error('탭 파일이 등록되지 않음: ' + t)));
      s.onerror = () => {
        loading[t] = null;
        s.remove();
        if (n < 2) setTimeout(() => load(t, n + 1).then(res, rej), 800 * (n + 1));
        else rej(new Error('탭 파일을 못 읽음: ' + t));
      }; // 잠깐 끊긴 거면 두 번 더
      document.head.appendChild(s);
    });
    return loading[t];
  }
  function real(name) {
    const f = window[name];
    if (typeof f !== 'function' || stubSet.has(f)) throw new Error('탭 함수가 없음: ' + name);
    return f;
  }
  function call(t, name, a) {
    if (done[t]) return real(name).apply(null, a);
    if (/^render/.test(name)) {
      // 그리기는 마지막 요청만
      const first = !(name in pend);
      pend[name] = a;
      if (!first) return load(t);
      return load(t).then(() => {
        const x = pend[name];
        delete pend[name];
        return real(name).apply(null, x);
      });
    }
    return load(t).then(() => real(name).apply(null, a));
  }
  return {
    load,
    call,
    loaded(t) {
      done[t] = true;
    },
    ready: t => !!done[t],
    stubs(o) {
      Object.values(o).forEach(f => stubSet.add(f));
    },
    preload(first) {
      [first, ...NAMES]
        .filter((t, i, a) => t && NAMES.includes(t) && a.indexOf(t) === i)
        .forEach(t =>
          load(t).catch(e => {
            try {
              window.giaLogError && giaLogError('tab', e.message, e.stack, t);
            } catch (_) {}
          }),
        );
    },
  };
})();
const OTA_MANIFEST = 'https://jia-family-album-me6i.netlify.app/ota/version.json';
/* 읽은 화면의 알림은 알림 센터·앱 아이콘에서 지우기 */
const TAB_TAGS = {
  chat: t => S.chatView === 'room' && (S.room === 'family' ? t === 'chat' : t === S.room),
  album: t => t.startsWith('post-') || t.startsWith('cmt-'),
  feed: t => t === 'feed',
  today: t => t === 'feed' || t.startsWith('log-'),
  cal: t => t.startsWith('cal-'),
};
navigator.serviceWorker?.addEventListener('message', async e => {
  const d = e.data || {};
  if (d.type === 'ask-suppress') {
    const port = e.ports && e.ports[0];
    if (port) port.postMessage({ suppress: suppressPush(d.push || {}) });
    return;
  }
  if (d.push) {
    // 푸시 도착: 화면 이동 없이 조용히 새로고침 (실시간 누락 대비)
    if (VFAM) return; // 다른 스페이스 방 보는 중엔 내 데이터로 덮어쓰지 않음
    await loadMessages();
    renderBell();
    return;
  }
  navTarget(d); // 알림을 눌렀을 때 해당 화면으로 이동
});

if (window.visualViewport && false) {
  // React는 Frame.jsx AppEnv가 처리
  const vv = window.visualViewport;
  // iOS/안드로이드 동일 처리: viewport가 resizes-content라 레이아웃은 자동으로 줄어듦.
  // 키보드가 열리고 닫힐 때(=resize) 채팅방이면 바닥으로 스크롤만.
  // 키보드가 실제로 떠 있을 때(입력창 포커스)만 바닥으로. iOS 주소창 show/hide로 인한 resize에는 반응하지 않아 첫 입장 튐 방지.
  vv.addEventListener('resize', () => {
    setAppH(); // 키보드 열림/닫힘에 맞춰 앱 높이를 실제 보이는 영역으로
    // 네이티브는 Capacitor 키보드 이벤트가 kb-open을 제어(아래) → 여기선 안 건드림(내림버튼으로 닫아도 포커스 유지되어 오탐되는 문제 방지)
    if (!IS_NATIVE) {
      const ae = document.activeElement,
        typing = !!(ae && ae.closest && ae.closest('.chat-f, .cmt-f'));
      document.body.classList.toggle('kb-open', typing);
      if (typing && S.tab === 'chat' && S.chatView === 'room') scrollChat();
    }
  });
}
// 키보드 감지(웹/PWA 전용): 입력창 포커스로 판단. 네이티브는 Capacitor 키보드 이벤트가 담당.
const IS_NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
setInterval(() => {
  if (!document.hidden && S.chatView === 'room' && Object.keys(S.typing[S.room] || {}).length) renderTyping();
}, 1500);

/* PC(대화가 옆에 항상 보임): 다른 스페이스 방을 연 채 앨범·기록 쪽을 누르면 먼저 우리 스페이스로 돌아옴
   (그 방의 '나'는 권한이 달라서, 그대로 두면 부모 메뉴나 공개 범위가 그 집 기준으로 계산됨) */
document.addEventListener(
  'pointerdown',
  e => {
    if (!VFAM || !matchMedia('(min-width:901px)').matches) return;
    const t = e.target;
    if (!t || !t.closest || t.closest('#aside, #modal, #sheet, [role=dialog]')) return;
    if (!t.closest('#s-app')) return;
    restoreVFAM();
    S.chatView = 'inbox';
    applyRoleUI();
    renderHeader();
    renderChatAll();
    loadHomeBundle();
  },
  true,
);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.me && started && VFAM) {
    _vfamNow();
    consumePendingNav();
  } /* 다른 스페이스 방을 연 채 돌아옴 */
  if (document.visibilityState === 'visible' && S.me && started && !VFAM) {
    loadMessages();
    reloadPosts();
    reloadLogs();
    renderFeedStatus();
    markRead();
    clearSeenNotis();
    touchSeen();
    consumePendingNav();
    renderBell();
    refreshSections();
  }
});
// 알림 복귀를 더 확실히: 포커스·bfcache 복원 때도 저장된 이동 목표 확인 (안드로이드 대비)
window.addEventListener('focus', () => {
  if (started && S.me) {
    consumePendingNav();
    renderBell();
    if (window.giaDesktop) {
      try {
        markRead();
        renderBadge();
      } catch (_) {}
    }
  }
}); /* PC 앱: 창으로 돌아오면 그때 읽음 처리 */
window.addEventListener('pageshow', () => {
  if (started && S.me) consumePendingNav();
});

/* =========================================================
 *  PWA
 * ========================================================= */
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstall = e;
  renderInstall();
});
window.addEventListener('appinstalled', () => {
  showInstall(false);
  toast('설치 완료! 홈 화면에서 열어주세요 🎉', 4000);
});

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
maybeShowInstall();
try {
  checkOTA();
} catch (e) {} // 네이티브 앱: 백그라운드로 새 웹 번들 확인·다운로드
if ('serviceWorker' in navigator) {
  // 새 버전 배포 → 새 서비스워커가 제어권을 잡으면 한 번만 자동 새로고침해서 바로 반영
  let swReloading = false;
  const wasControlled = !!navigator.serviceWorker.controller; // 첫 방문(제어 전)엔 새로고침하지 않음
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!wasControlled || swReloading) return;
    swReloading = true;
    try {
      toast('새 버전으로 업데이트 중…');
    } catch (_) {}
    setTimeout(() => location.reload(), 200);
  });
  navigator.serviceWorker
    .register('sw.js')
    .then(reg => {
      reg.update().catch(() => {});
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000); // 켜둔 채로도 30분마다 새 버전 확인
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch(console.warn);
}

/* 앱 시작이 15초 넘게 끝나지 않으면(서버가 응답 없이 멈춤) "다시 시도" 화면을 보여주고, 그 뒤에라도 시작이 끝나면 자동으로 걷어냄 */
const BOOT_TIMER = setTimeout(
  () => bootFail(new Error('앱 시작 15초 초과 (멈춘 단계: ' + BOOT_STEP + ', ' + (navigator.onLine === false ? '오프라인' : '온라인') + ')'), true),
  15000,
);
boot()
  .then(bootDone, err => {
    bootDone();
    throw err;
  })
  .catch(err => {
    console.error(err);
    if (isNetErr(err)) return bootFail(err);
    try {
      window.giaLogError && window.giaLogError('boot', err && err.message, err && err.stack, 'boot');
    } catch (_) {}
    toast('연결에 실패했어요: ' + err.message, 5000);
    show('gate');
  });
if (GiaReact.setProfileOpener) GiaReact.setProfileOpener(u => openProfile(u)); // React 화면의 사람 사진·이름 누르기
try {
  renderScreens();
  renderTodayR();
  renderFeedR();
  renderTabsR();
  renderAlbumBar();
  renderFab($('#fab')?.classList.contains('hidden'));
  renderChatInput();
  renderChatBars();
  renderAppEnv();
} catch (e) {
  console.warn('shell', e);
}

// ===== 화면 설정: 큰 글씨 모드 · 밝은/어두운 테마 =====
// 안드로이드는 폰 설정의 '글자 크게'가 앱 안 글자를 전부(로고까지) 키움 → 그 배율을 재서 되돌리고(--inv),
// 큰 글씨 모드를 켠 사람만 '읽는 글자'를 1.25배로 키움(--bigk). 로고·위아래 메뉴 줄은 그대로.
function sysTextZoom() {
  try {
    const p = document.createElement('div');
    p.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;font-size:100px;line-height:1;white-space:nowrap';
    p.textContent = '가';
    document.body.appendChild(p);
    const z = p.getBoundingClientRect().height / 100;
    p.remove();
    return z > 0.5 && z < 4 ? Math.round(z * 100) / 100 : 1;
  } catch (_) {
    return 1;
  }
}
// 글자 크기 단계: 0 보통 · 1 크게(1.25배) · 2 더 크게(1.5배). 안 골랐으면: 폰 글자를 크게 쓰는 분은 '크게'
function bigTextLevel() {
  const v = LS.get('gia_bigtext', null);
  if (v == null) return sysTextZoom() >= 1.3 ? 1 : 0;
  const n = v === true ? 1 : +v;
  return n === 2 ? 2 : n === 1 ? 1 : 0;
}
function bigTextOn() {
  return bigTextLevel() > 0;
}
// 테마 고른 값: 'system'(폰 설정 따라감) · 'light' · 'dark'. 직접 고르기 전엔 모두 '폰 설정'
// (예전 'gia_theme'은 자동으로 저장된 값이 섞여 있어서 안 씀 → 새 칸 'gia_theme2')
function themePref() {
  const t = LS.get('gia_theme2', null);
  return t === 'light' || t === 'dark' ? t : 'system';
}
const _sysDark = () => {
  if (window.giaDesktop) return false; /* PC 앱은 따로 고르기 전엔 밝은 화면 */
  try {
    return matchMedia('(prefers-color-scheme: dark)').matches;
  } catch (_) {
    return false;
  }
};
// 지금 실제로 보이는 테마
function themeNow() {
  const t = themePref();
  return t === 'system' ? (_sysDark() ? 'dark' : 'light') : t;
}
try {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (themePref() === 'system') applyDisplay();
  });
} catch (_) {} // 폰이 밤에 다크로 바뀌면 같이
function applyDisplay() {
  if (!document.body) return;
  const z = sysTextZoom(),
    root = document.documentElement;
  root.style.setProperty('--inv', String(Math.round(10000 / z) / 10000));
  root.style.setProperty('--bigk', ['1', '1.25', '1.5'][bigTextLevel()]);
  root.classList.toggle('big', bigTextLevel() > 0);
  const light = themeNow() === 'light';
  root.classList.toggle('light', light);
  // 위 상태 줄(시계·배터리): 라이트 테마면 앱 위쪽 줄과 같은 크림색 + 검은 글자, 다크면 검정 + 흰 글자 (아이폰·안드로이드 같음)
  // 아래 시스템 버튼 줄: 안드로이드는 항상 검게(CSS), 아이폰은 화면 색 그대로
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent),
    BAR = light ? '#FAF7F2' : '#000000';
  root.classList.toggle('ios', ios);
  const mt = document.querySelector('meta[name="theme-color"]');
  if (mt) mt.setAttribute('content', BAR);
  try {
    if (window.giaDesktop && window.giaDesktop.theme) window.giaDesktop.theme(light ? 'light' : 'dark'); // PC 앱: 창 맨 위 줄도 같은 밝기로
  } catch (_) {}
  try {
    const SB = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.StatusBar;
    if (SB && Capacitor.isNativePlatform()) {
      SB.setStyle({ style: light ? 'LIGHT' : 'DARK' }).catch(() => {});
      if (!ios) SB.setBackgroundColor({ color: BAR }).catch(() => {});
    }
  } catch (_) {}
}
function setBigText(lv) {
  LS.set('gia_bigtext', String(lv === true ? 1 : +lv || 0));
  applyDisplay();
}
function setTheme(t) {
  LS.set('gia_theme2', t === 'light' || t === 'dark' ? t : 'system');
  applyDisplay();
}
if (document.body) applyDisplay();
else document.addEventListener('DOMContentLoaded', applyDisplay);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) applyDisplay();
}); // 폰 설정을 바꾸고 돌아오면 다시 맞춤

/* ===== 다른 앱에서 '공유 → Gia' 로 들어온 사진·영상 받기 (네이티브 전용) =====
   안드로이드/ iOS 공유 시트에서 Gia를 고르면, 네이티브가 파일을 캐시에 복사하고
   아래를 호출함. 웹은 그 파일을 읽어 '앨범에 한꺼번에 올리기' 창을 바로 띄움. */
const SHARE_IN = false; // 다른 앱에서 '공유 → Gia': 파일 이름 처리와 친척 올리기를 고치고 실제 폰에서 확인한 뒤 켬
async function giaShareReceive(items) {
  if (!SHARE_IN) return;
  try {
    const list = Array.isArray(items) ? items : items && items.files;
    if (!list || !list.length) return;
    if (!(isParent() || isGod())) {
      toast('사진 올리기는 엄마·아빠만 할 수 있어요');
      return;
    }
    const conv = (window.Capacitor && Capacitor.convertFileSrc) || (p => p);
    const files = [];
    for (const it of list.slice(0, GiaReact.bulk.BULK_MAX)) {
      try {
        const url = conv(it.path || it.uri || it);
        const r = await fetch(url);
        const b = await r.blob();
        const name = it.name || (it.path || '').split('/').pop() || 'shared';
        files.push(new File([b], name, { type: it.type || b.type || '' }));
      } catch (e) {
        console.warn('share file', e);
      }
    }
    if (!files.length) return;
    setTab('album');
    setAlbumView('grid');
    openBulkAdd(files);
  } catch (e) {
    console.warn('giaShareReceive', e);
  }
}
// 네이티브가 부르는 창구: window.__giaShared(json) 또는 Capacitor 플러그인 이벤트
if (typeof window !== 'undefined') {
  window.__giaShared = raw => {
    let v = raw;
    try {
      if (typeof raw === 'string') v = JSON.parse(raw);
    } catch (_) {}
    giaShareReceive(v);
  };
  try {
    const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.GiaShare;
    if (P && P.addListener) {
      P.addListener('shared', giaShareReceive);
      // 앱이 공유로 처음 켜졌을 때(이벤트를 놓쳤을 수 있음) 한 번 당겨오기
      if (P.consume)
        setTimeout(
          () =>
            P.consume()
              .then(r => r && giaShareReceive(r))
              .catch(() => {}),
          1500,
        );
    }
  } catch (_) {}
}
