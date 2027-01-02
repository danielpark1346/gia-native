/* 화면 틀 (모달·바텀시트·토스트·탭·스크롤 등 React 화면 연결) */
function renderPanes() {
  let tab = 'album';
  try {
    tab = S.tab || 'album';
  } catch (_) {}
  GiaReact.live(
    document.getElementById('main'),
    'panes',
    { get: () => ({ key: 'pn', tab, panes: PANE_IDS, scroll: PANE_SCROLL }) },
    {
      swipe: v => {
        if (curView() !== v) {
          setAlbumView(v);
          reloadPosts();
          mainTop();
        }
      },
    },
  );
}

function mainTop() {
  return mainScroll({ top: true });
}

function renderLayers() {
  GiaReact.live(
    document.getElementById('layerSlot'),
    'layers',
    { get: () => ({ key: 'ly', dev: LY.dev, prog: LY.prog && { ...LY.prog }, sv: LY.sv.slice(), cmt: LY.cmt.slice(), ped: LY.ped.slice() }) },
    {},
  );
}
function renderModalFrame() {
  GiaReact.live(document.getElementById('modalSlot'), 'modalFrame', { get: () => ({ key: 'mf', ...RF.modal }) }, { backdrop: () => closeModal() });
}
function renderToasts() {
  GiaReact.live(document.getElementById('toastSlot'), 'toasts', { get: () => ({ key: 'ts', list: RF.toasts.slice() }) }, {});
}

/* ---------- 유틸 ---------- */
function $(s, el = document) {
  return el.querySelector(s);
}

// 확인 창: 제목은 첫 줄, 나머지는 설명 → true(확인)·false(취소)·null(그냥 닫음)
function ask(msg, o) {
  return GiaReact.ask(msg, o);
}
function toast(msg, ms = 2400, act) {
  // act: { label, fn } — 토스트 안 단추 (예: 취소)
  {
    const id = ++RF.tid,
      off = () => {
        RF.toasts = RF.toasts.filter(t => t.id !== id);
        renderToasts();
      };
    RF.toasts.push({
      id,
      msg: String(msg),
      act: act
        ? {
            label: act.label,
            fn: () => {
              off();
              act.fn();
            },
          }
        : null,
    });
    renderToasts();
    setTimeout(off, ms);
    return;
  }
}

function setBoy(on) {
  RF.body.boy = !!on;
  renderAppEnv();
} // 남자아기 파란 테마 (React는 AppEnv)

function renderDevBar() {
  // 개발자 바는 main.jsx Layers, 화면 표시(dev-on)는 Frame.jsx AppEnv
  RF.body.dev = !!S.dev;
  LY.dev = S.dev
    ? {
        kind: 'devBar',
        m: {
          key: 'd',
          god: isGod(),
          label: `${CHON[S.dev.chon]?.n || '가족'}${S.dev.chon !== 0 && S.dev.side && S.dev.side !== 'B' ? ' · ' + (S.dev.side === 'P' ? '아빠쪽' : '엄마쪽') : ''}`,
        },
        act: { pick: () => openDevPicker() },
      }
    : null;
  renderLayers();
  renderAppEnv();
  return;
}
async function setDev(patch) {
  const wasGod = isGod();
  if (patch == null) S.dev = null;
  else if (patch === 'god') S.dev = { chon: 'god' };
  else {
    const base = S.dev && S.dev.chon !== 'god' ? S.dev : { chon: 99, side: 'B' };
    S.dev = { chon: base.chon ?? 99, side: base.side || 'B', ...patch };
  }
  LS.set('jia_dev', S.dev);
  // 다른 가족을 둘러보는 중에 개발자 모드를 끄거나 다른 촌수로 바꾸면: 둘러보기를 끝내고 내 가족으로 돌아감
  // (안 그러면 다시 켤 때 '둘러보던 가족'이 남아 있어 개발자 모드가 도로 켜졌음)
  if (S.godView && !isGod()) {
    try {
      localStorage.removeItem('jia_godfam');
      localStorage.removeItem(CKEY);
    } catch (_) {}
    try {
      await DB.rpc.setGod({ p_on: false });
    } catch (_) {}
    location.reload();
    return;
  }
  if (wasGod !== isGod()) {
    const { error } = await DB.rpc.setGod({ p_on: isGod() });
    if (error) toast('모든 권한 전환 실패: ' + error.message);
    Object.values(FAM_CH).forEach(ch => famPresence(ch));
  }
  applyRoleUI();
  renderDevBar();
  renderHeader?.();
  await Promise.all([loadPosts(), loadDay(), loadFeeds(), loadEvents(), loadGrowth()]);
  setTab(S.tab);
}

function openDevPicker() {
  return openReactSheet('devPicker', devModel(), {
    pick: async dc => {
      await setDev(dc === 'god' ? 'god' : { chon: +dc });
      return devModel();
    },
    side: async v => {
      await setDev({ side: v });
      return devModel();
    },
    off: async () => {
      await setDev(null);
      closeModal();
    },
  });
}
function renderTabsR() {
  // 탭 바 (Shell.jsx Tabs)
  try {
    void SEC_TABS;
  } catch (_) {
    return;
  } // 스크립트가 아직 다 안 읽혔으면 다음 기회에
  GiaReact.live(
    $('#tabs'),
    'tabs',
    {
      get: () => ({
        key: 'tb',
        badge: S.me ? totalUnread() : 0,
        tabs: SHELL_ICONS.tabs.map(x => ({
          ...x,
          label: x.t === 'today' ? `${S.fam ? shortName() : '아기'}의 하루` : x.label,
          on: S.tab === x.t,
          dot: SEC_TABS.includes(x.t) ? (S.unseen?.[x.t] || 0) > 0 && S.tab !== x.t : null,
        })),
      }),
    },
    { go: t => setTab(t) },
  );
}
function renderTopRight() {
  // 상단 오른쪽 (Shell.jsx TopRight)
  if (!S.me) return;
  try {
    void ADD_ICONS;
  } catch (_) {
    return;
  }
  const a = addAction();
  GiaReact.live(
    $('#meBox'),
    'topRight',
    {
      get: () => ({
        key: 'tr',
        icons: SHELL_ICONS.top,
        bellDot: !!S._bellDot,
        me: { url: avUrl(S.me.user_id) || '', initial: (S.me.nickname || '나').slice(0, 1), name: S.me.nickname },
        add: { hidden: !a, title: a ? a.title : '사진·영상 올리기', svg: ADD_ICONS[a ? a.icon : 'plus'] },
      }),
    },
    {
      settings: () => openSettings(),
      bell: () => openNotiInbox(),
      me: () => openProfile(S.me.user_id),
      run: () => {
        const x = addAction();
        if (x) x.run();
      },
    },
  );
}

function renderFab(hidden) {
  return GiaReact.live($('#fabSlot'), 'fab', { get: () => ({ key: 'f', hidden }) }, { run: () => openNewPost() });
} // 떠 있는 ＋ (Shell.jsx Fab)

function renderHeader() {
  applyRoleUI();
  GiaReact.setBabyName(shortName()); // React 화면 문구용 아기 이름
  GiaReact.live(
    $('#babyWrap'),
    'wordmark',
    { get: () => ({ key: 'w', text: 'Gia', title: S.fam.baby_name, dev: isDev() }) },
    {
      devToggle: () => {
        if (S.dev) setDev(null);
        else openDevPicker();
      },
    },
  );
  applyBabyTheme();
  renderTopRight();
  renderTabsR();
  renderFeedR();
  document.title = 'Gia';
  renderBabyNav();
  renderPeople();
}

function setTab(t) {
  stkSet(false); // 탭 이동 시 스티커 패널 닫기
  if (t === 'chat' && matchMedia('(min-width:901px)').matches) t = 'album';
  if (t !== 'feed' && typeof Lullaby !== 'undefined' && Lullaby.current) Lullaby.stop(false); // 다른 탭 가면 자장가 끄기
  S.tab = t;
  renderTabsR();
  renderPanes();
  GiaReact.bump('tab');
  try {
    TAB.load(t === 'feed' ? 'today' : t).catch(() => {});
  } catch (_) {} // 그 탭 본체 파일(보통 이미 읽혀 있음)
  try {
    GiaReact.preloadFor(t);
  } catch (_) {} // 이 탭에서 다음에 열 만한 화면 미리   // 살아 있는 탭 화면들: 보이게 된 탭이 스스로 계산·그림
  updateAddBtn();
  if (t === 'cal' && S.me) renderCalTab();
  if (t === 'today') renderTodayR();
  if (t === 'feed') renderFeedR();
  if ((t === 'feed' || t === 'today') && S.me) btPull(); // 들어올 때마다 엄마·아빠 타이머 맞춤
  renderAppEnv();
  renderFab(true);
  if (t === 'chat') {
    renderChatAll(true);
    markRead?.();
  }
  if (S.me) {
    clearSeenNotis();
    const sec = sectionOfTab(t);
    if (sec) clearSection(sec);
    renderSectionDots();
  }
  mainTop();
}
function closeModal() {
  if (S._modalLock) return; // 꼭 답해야 하는 창(약관 동의)
  const after = S._afterModal;
  S._afterModal = null;
  if (after) setTimeout(after, 0); // 닫은 뒤 다시 열 창(약관 보기 → 동의 창)
  if (_modalThemeRestore) {
    try {
      _modalThemeRestore();
    } catch (_) {}
    _modalThemeRestore = null;
  }
  RF.modal = { open: false, tall: false };
  renderModalFrame();
  GiaReact.unmountSheet($('#sheet'));
}
// React 바텀시트 열기 (web-react/src/*.jsx). 닫기·바깥 누르기는 기존 모달과 동일
function openReactSheet(kind, model, actions, tall) {
  if (kind !== 'consent') S._modalLock = false; // 다른 창이 덮으면 잠금 해제(동의는 다음에 다시 물음)
  _modalThemeRestore = null;
  RF.modal = { open: true, tall: !!tall };
  renderModalFrame(); // 키 큰 시트 표시는 ModalFrame이
  GiaReact.openSheet($('#sheet'), kind, model, { ...actions, close: closeModal });
}

function addAction() {
  const t = S.tab;
  if (t === 'chat') {
    if (S.chatView !== 'room') return { icon: 'msg', title: '새 메시지 · 단체방 만들기', run: openNewChat };
    return S.room === 'family' && !isParent() ? null : { icon: 'inv', title: '대화상대 초대', run: () => inviteToRoom(S.room) };
  }
  if (t === 'cal') {
    if (isFriendMe()) return null; /* 친구는 일정·건강 기록 추가 불가 */
    if (S.calView === 'health') return { icon: 'plus', title: '건강기록 추가', run: () => openHealthAdd() };
    return { icon: 'cal', title: '일정 추가', run: () => openEventForm({ date: S.calSel }) };
  }
  if (t === 'today') return isParent() ? { icon: 'log', title: '기록 추가', run: openLogPicker } : null;
  if (t === 'feed') return canFeed() ? { icon: 'log', title: '수유 기록', run: openFeedPicker } : null;
  if (t === 'album' && S.albumView === 'grid' && !isFriendMe()) return { icon: 'plus', title: '앨범에 사진 추가', run: () => openBulkAdd() }; // 앨범 보기: 글 없이 여러 장 (친구는 피드 게시물만)
  return { icon: 'plus', title: '사진·영상 올리기', run: () => openNewPost() };
}
function updateAddBtn() {
  return renderTopRight();
}

function reactEnv() {
  return (_reactEnv ||= {
    urlRe: URL_RE,
    toHref,
    isBabyTag,
    icons: { heart: SVG.heart, cmt: SVG.cmt, send: SVG.send, share2: SVG.share2, heartFill: SVG.heartFill },
  });
}

/* =========================================================
 *  수유
 * ========================================================= */
async function loadFeeds() {
  const { data, error } = await byBaby(DB.babyLogs.selectByKindIn(FEED));
  if (error && S.feeds?.length && S.feeds[0].baby_id === S.babyId) return; // 못 받았으면 보던 기록을 지우지 않음
  S.feeds = devFilter(data);
  document.dispatchEvent(new Event('gia:logs')); // 나모의 '지금'도 바로 새로
  renderFeedStatus();
  renderFeedList();
  renderGuide();
  scheduleNotify();
}

function renderFeedStatus() {
  FT.status = FT.pet = true;
  return renderFeedR();
}

function renderGuide() {
  FT.guide = true;
  return renderFeedR();
}

function renderTimers() {
  if (!S.me) return;
  {
    const first = !FT.timers;
    FT.timers = true;
    if (S.tab === 'feed') FT.pet = true;
    if (first || S.tab === 'feed') renderFeedR();
    return;
  }
}
function renderLullaby() {
  try {
    renderFeedR();
  } catch (_) {}
  return;
}

// 스페이스를 섞는 단체방: 엄마·아빠는 '내가 속한 다른 스페이스 사람'도 고를 수 있음 → 고르면 이 스페이스에 친구로 초대되고, 수락하면 방에 들어옴
async function outsidePeople() {
  if (!isParent() || VFAM) return [];
  try {
    const { data, error } = await DB.rpc.mySpacePeople();
    if (error || !Array.isArray(data)) return [];
    return data.map(o => ({
      phone: o.phone,
      uid: null,
      url: '',
      av: o.nickname || '친구',
      name: o.nickname || '친구',
      sub: `${o.space_name || '다른'}네 스페이스 · 초대하면 우리 스페이스에 친구로 들어와요`,
      out: true,
    }));
  } catch (_) {
    return [];
  }
}
async function openNewChat(pre = []) {
  if (!Array.isArray(pre)) pre = [];
  const outs = await outsidePeople(),
    outSet = new Set(outs.map(o => o.phone)),
    outName = ph => (outs.find(o => o.phone === ph) || {}).name || '친구';
  return openReactSheet(
    'newChat',
    { key: 'nc' + Date.now(), pre, people: pickPeople().concat(outs) },
    {
      go: async (ps, name) => {
        const xs = ps.filter(ph => outSet.has(ph));
        ps = ps.slice();
        if (ps.length === 1 && !xs.length) {
          closeModal();
          openRoom(dmRoom(ps[0]));
          return true;
        }
        if (
          xs.length &&
          !(await ask(
            `${xs.slice(0, 3).map(outName).join(', ')}${xs.length > 3 ? ` 외 ${xs.length - 3}명` : ''}님은 다른 스페이스 사람이에요.\n초대하면 ${shortName()}네 스페이스에 '친구'로 들어오고(친구 공개 게시물이 보여요), 수락하면 이 대화방에 들어와요.\n초대할까요?`,
            { ok: '초대' },
          ))
        )
          return false;
        const req = ps.filter(ph => !outSet.has(ph) && !directOK(ph)).map(ph => personByPhone(ph)?.nickname || '가족');
        if (
          req.length &&
          !(await ask(
            `${req.slice(0, 3).join(', ')}${req.length > 3 ? ` 외 ${req.length - 3}명` : ''}님에게 초대 요청을 보낼까요?\n각자 허용해야 단체방에 들어와요.`,
            { ok: '요청 보내기' },
          ))
        )
          return false;
        const { data, error } = await DB.rpc.createRoom({ p_name: name, p_phones: ps });
        if (error || typeof data !== 'string' || !data) {
          toast('만들기 실패: ' + ((error && error.message) || '다시 시도해 주세요'));
          return false;
        }
        await loadRooms();
        closeModal();
        openRoom(data);
        toast(xs.length ? '단체방을 만들고 초대를 보냈어요' : '단체방을 만들었어요');
        return true;
      },
    },
  );
}

function sectionOfTab(t) {
  return SEC_TABS.includes(t) ? t : null;
}
function renderSectionDots() {
  try {
    renderTabsR();
  } catch (_) {}
  return;
}
// 탭 방문 → 그 가족+섹션 알림 읽음(빨간점 + 알림함 항목 + 뱃지 해당분 함께 사라짐)
function clearSection(section) {
  return NOTI_DATA().readSection(section);
}

async function renderBell() {
  let count = 0;
  try {
    count = appNotis().length + (S.notis || []).length;
  } catch (_) {}
  const needEnable = !(await pushActive()) && pushSupported() && Notification.permission !== 'denied';
  S._bellDot = count > 0 || needEnable;
  renderTopRight();
  return;
}
function navTarget(d) {
  // 알림 데이터로 해당 화면 이동
  if (d.fam && !d.inv && d.fam !== ACTIVE_FAM && (S.spaces || []).some(s => s.family_id === d.fam)) {
    /* 다른 스페이스에서 온 알림 */
    if (d.room) {
      setTab('chat');
      openXRoom(d.fam, d.room, ((S.overview || []).find(o => o.family_id === d.fam) || {}).space_name);
      return;
    }
    if (/^(post-|cmt-|log-|cal-|album-|stk-)/.test(d.target || '') || ['album', 'today', 'feed', 'cal', 'voice'].includes(d.target || '')) {
      // 그 스페이스로 옮긴 뒤 이어서 이동
      LS.set('jia_nav_after', { fam: d.fam, target: d.target, ts: Date.now() });
      try {
        localStorage.removeItem('jia_babyId');
      } catch (_) {}
      setActiveFam(d.fam);
      location.reload();
      return;
    }
  }
  if (VFAM && !d.inv) {
    restoreVFAM();
    S.chatView = 'inbox';
    renderChatAll();
  }
  if (d.inv && d.room) {
    setTab('chat');
    openXRoom(d.inv, d.room);
    return;
  }
  if ((d.target || '') === 'ai') {
    setTab('chat');
    aiPeek(true);
    return aiOpen();
  } // 나모 알림(아침 브리핑 등)
  if (d.room) {
    setTab('chat');
    openRoom(d.room);
    return;
  }
  const t = d.target || '';
  if (t === 'voice') return wgVoice(); // 위젯의 마이크
  if (t.startsWith('stk-')) return openStickerGot(t.slice(4)); // 이모티콘 선물 알림
  if (t.startsWith('post-')) return goToPost(t.slice(5));
  if (/^album-\d{4}-\d\d-\d\d$/.test(t)) return goToAlbumDay(t.slice(6)); // 앨범에 한꺼번에 추가 알림 → 앨범 보기의 그 날
  if (t.startsWith('cmt-')) return goToPost(t.slice(4), true);
  if (t.startsWith('log-')) return goToLog(t.slice(4));
  if (t.startsWith('cal-')) return goToCalEvent(t.slice(4));
  if (['album', 'today', 'feed', 'chat', 'cal'].includes(t)) return setTab(t);
  if (d.tab) setTab(d.tab);
}
// 알림 클릭으로 저장된 이동 목표를 읽어 이동 (iOS 등 해시 유실 대비 — 부팅/복귀 시 호출)
async function consumePendingNav() {
  try {
    const a = LS.get('jia_nav_after', null);
    if (a) {
      localStorage.removeItem('jia_nav_after');
      if (a.fam === ACTIVE_FAM && Date.now() - (a.ts || 0) < 60000) {
        navTarget({ target: a.target });
        return;
      }
    }
  } catch (_) {}
  try {
    if (!('caches' in window)) return;
    const c = await caches.open('gia-nav');
    const r = await c.match('pending-nav');
    if (!r) return;
    await c.delete('pending-nav');
    const d = await r.json();
    if (d && Date.now() - (d.ts || 0) < 180000 && (d.target || d.room || d.tab)) navTarget(d);
  } catch (_) {}
}
// 주소 해석은 React(Frame.jsx parseHash)가, 이동만 앱이
function routeTo(r) {
  if (!r) return;
  if (r.fam && r.fam !== ACTIVE_FAM) {
    const pre = { post: 'post-', log: 'log-', calev: 'cal-' }[r.kind];
    if (r.kind === 'room' || pre) return navTarget(r.kind === 'room' ? { room: r.val, fam: r.fam } : { target: pre + r.val, fam: r.fam });
  }
  if (r.kind === 'room') {
    setTab('chat');
    openRoom(r.val);
  } else if (r.kind === 'post') goToPost(r.val);
  else if (r.kind === 'log') goToLog(r.val);
  else if (r.kind === 'calev') goToCalEvent(r.val);
  else if (r.kind === 'tab') setTab(r.val);
}
function renderTyping() {
  const bar = $('#typingBar');
  if (!bar) return;
  const now = Date.now();
  const t = S.typing[S.room] || {};
  Object.keys(t).forEach(u => {
    if (t[u].until <= now) delete t[u];
  });
  const names = Object.values(t).map(x => x.nick);
  RF.typing = names.length && S.chatView === 'room' ? names : [];
  renderChatBars();
  return;
}

function renderPeople() {
  if ($('#chatHead') && S.me) reactChatHead();
  renderStories();
  if (S.chatView === 'inbox' && $('#inbox')) renderInbox();
  return;
}

// 웹 '앱 설치' 안내 (Install.jsx). 단계 글의 **굵게** 만 굵게 표시
function renderInstall() {
  const sl = document.getElementById('installSlot');
  if (!sl) return;
  const { steps, btn, arrow, press } = installModel();
  GiaReact.live(
    sl,
    'install',
    { get: () => ({ key: 'inst', open: INST.open, steps, btn, arrow }) },
    {
      press: () => press && press(),
      skip: () => {
        try {
          sessionStorage.setItem('jia_inst_skip', '1');
        } catch (_) {}
        showInstall(false);
      },
    },
  );
}
function showInstall(on) {
  INST.open = !!on;
  renderInstall();
}
function openIosGuide() {
  return openReactSheet('iosGuide', { key: 'ig' }, {});
}
// React 앱 장치 (Frame.jsx AppEnv): 채팅 모드 표시 + 키보드·뒤로가기·붙여넣기·영상 하나만·전화번호 하이픈
function renderAppEnv() {
  try {
    void IS_NATIVE;
  } catch (_) {
    return;
  } // 스크립트 다 읽기 전 호출이면 끝에서 한 번에 그림
  GiaReact.live(
    document.getElementById('appEnvSlot'),
    'appEnv',
    {
      get: () => ({
        key: 'env',
        native: IS_NATIVE,
        tab: S.tab,
        inRoom: S.chatView === 'room',
        body: { ...RF.body },
        chatMode: S.tab === 'chat',
        roomMode: S.tab === 'chat' && S.chatView === 'room' && RF.inbox !== true,
        inboxMode: RF.inbox == null ? null : RF.inbox,
      }),
    },
    {
      fmtPhone: fmtPhoneLive,
      stkOpen: () => RF.stkOpen || !!RF.stkOther,
      stkClose: () => stkSet(false),
      kbShown: h => kbShown(h),
      fullH: h => {
        RF.fullH = { ...(RF.fullH || {}), [innerWidth]: h };
      },
      inRoom: () => !!(S.me && S.chatView === 'room'),
      addFiles: fs => {
        fs.forEach(f => pendImgs.push(f));
        renderPendBar();
        focusChatIn();
      },
      scrollChatInRoom: anyTab => {
        if (S.chatView === 'room' && (anyTab || S.tab === 'chat')) scrollChat();
      },
      setTab: t => setTab(t),
      route: r => routeTo(r),
      appActive: on => {
        if (on) refreshSections();
        else setNativeBadge();
      },
      leaveRoom: () => {
        S.chatView = 'inbox';
        stkSet(false);
        if (typeof VFAM !== 'undefined' && VFAM) {
          restoreVFAM();
          renderChatAll();
          loadOverview().catch(() => {});
          loadHomeBundle();
        }
        renderChatAll();
      },
    },
  );
}

/* 화면 계산 install → src/models/install.js (처음 쓸 때 한 번 만듦) */
var _INSTALL_M = null; // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function INSTALL_M() {
  return (
    _INSTALL_M ||
    (_INSTALL_M = GiaReact.models.createInstall({
      get ENV() {
        return ENV;
      },
      get toast() {
        return toast;
      },
      get openIosGuide() {
        return openIosGuide;
      },
      get deferredInstall() {
        return deferredInstall;
      },
      set deferredInstall(v) {
        deferredInstall = v;
      },
      get showInstall() {
        return showInstall;
      },
      get renderInstall() {
        return renderInstall;
      },
    }))
  );
}
function installModel(...a) {
  return INSTALL_M().installModel(...a);
}

/* 화면 계산 dev → src/models/dev.js (처음 쓸 때 한 번 만듦) */
var _DEV_M = null; // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function DEV_M() {
  return (
    _DEV_M ||
    (_DEV_M = GiaReact.models.createDev({
      get isGod() {
        return isGod;
      },
      get S() {
        return S;
      },
      get CHON() {
        return CHON;
      },
    }))
  );
}
function devModel(...a) {
  return DEV_M().devModel(...a);
}
