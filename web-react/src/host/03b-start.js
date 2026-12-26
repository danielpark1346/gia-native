/* 켜기 2: 앱 화면 시작·채팅 불러오기 */

async function startApp() {
  try {
    GiaReact.setFrameHook && GiaReact.setFrameHook(fixMissingPoster);
  } catch (_) {} // 썸네일 없는 영상 고치기 연결
  show('app');
  TAB.preload(S.tab === 'feed' ? 'today' : S.tab); // 탭별 본체 파일: 지금 탭부터, 나머지도 바로 이어서 (화면은 공통 파일만으로 먼저 뜸)
  applyRoleUI();
  // 캐시된 마지막 데이터를 즉시 표시(네트워크 기다리지 않음) → 아래 로드들이 끝나면 조용히 갱신
  if (hydrateCache()) {
    try {
      applyBabyTheme();
      renderHeader();
      renderAlbum();
    } catch (e) {
      console.warn('cache render', e);
    }
    try {
      pickRoomMsgs();
      renderChatAll();
    } catch (e) {
      console.warn('cache chat render', e);
    }
  } // 대화방 목록도 캐시로 즉시
  await Promise.all([loadFamily(), loadMembers(), loadBlocks()]);
  await loadBabies();
  loadAllBabies();
  if (isDev()) {
    const d = LS.get('jia_dev', null);
    if (d && d.chon != null) {
      S.dev = d;
      applyRoleUI();
      renderDevBar();
      if (isGod()) fire(DB.rpc.setGod2(), 'set_god');
    }
  }
  renderHeader();
  checkConsents();
  setTab(S.tab);
  if (started) return;
  started = true;
  renderChatAll();
  loadPosts();
  loadMessages().then(() => {
    // 핵심(앨범·채팅) 먼저 로드
    const pr = localStorage.getItem('jia_openRoom'); // 다른 스페이스 전환 직후 그 방 자동 열기
    if (pr) {
      localStorage.removeItem('jia_openRoom');
      setTab('chat');
      setTimeout(() => openRoom(pr), 200);
    }
  });
  loadStories().then(renderStories);
  loadGonggu();
  setTimeout(() => {
    loadDay();
    loadFeeds();
    loadEvents();
    loadGrowth();
  }, 500); // 보조 탭 데이터는 잠시 뒤 → 핵심 로딩 대역폭 확보
  subscribe();
  routeHash();
  consumePendingNav();
  setTimeout(() => {
    if (!isGod()) bulkResume();
  }, 4000);
  touchSeen();
  setInterval(() => {
    if (!document.hidden) touchSeen();
  }, 120000); // 마지막 접속 시간 갱신 (2분마다, 화면 볼 때만)
  DB.rpc
    .bumpVisit()
    .then(() => {
      const m = S.members[S.me.user_id];
      if (m) m.visit_count = (m.visit_count || 0) + 1;
    })
    .catch(() => {}); // 방문 횟수 +1
  _activeStart = Date.now();
  setInterval(() => {
    if (document.visibilityState === 'visible') flushActive();
  }, 60000); // 체류 시간 집계
  setTimeout(maybeAskPush, 1200);
  renderBell();
  clearSeenNotis();
  refreshSections(); // 앱 실행 시 섹션 미확인/뱃지 갱신(리셋은 탭 방문/알림함 확인 때만)
  setTimeout(wgBoot, 2500);
  setTimeout(() => GiaReact.radio.boot(), 1200);
  setTimeout(aiPeek, 3500); // 홈 화면 위젯(새 앱에만 있음)에 지금 설정 알려주기
  setTimeout(babyInfoAsk, 9000); // 생일이 비었거나 출산 예정일이 지났으면 엄마·아빠에게 물어봄
  setTimeout(stickerGift, 3000); // 새 가족 가입 축하(이모티콘 이용권 1회)
  setTimeout(checkPendingInvites, 1500); // 내 번호로 와있는 가족 초대(수락/거절)
  setTimeout(checkJoinAsks, 4000); // 먼저 가입한 할머니·할아버지가 보낸 초대 요청
  setTimeout(firstGuideStart, 6500); // 처음 가입한 사람에게 앨범 화면 안내(한 번만)
  renderBottleUI();
  renderTimers();
  setInterval(() => {
    if (!document.hidden) renderTimers();
  }, 1000); // 백그라운드에선 멈춤(배터리) — 수유 시간은 시작 시각 기준이라 돌아오면 바로 맞게 표시
  setInterval(() => {
    if (!document.hidden) renderFeedStatus();
  }, 30000);
  setInterval(btWatch, 10000);
  setInterval(() => {
    if (!document.hidden && S.me && dayRoll()) loadDay();
  }, 30000);
  ['pageshow', 'focus', 'online'].forEach(k =>
    window.addEventListener(k, () => {
      try {
        btPull();
      } catch (_) {}
    }),
  );
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      try {
        renderTimers();
        btPull();
        aiPeek(true);
        if (aiInRoom()) aiLoad();
      } catch (_) {}
    }
  });
}

// ===== 멀티 아기 =====
async function loadBabies() {
  await FAMILY_DATA().loadBabies(LS.get('jia_babyId', null));
  mirrorBaby();
}
function loadAllBabies() {
  return FAMILY_DATA()
    .loadAllBabies()
    .then(() => {
      try {
        renderHeader();
      } catch (_) {}
    });
} /* 다 받은 뒤 위쪽 메뉴 다시 그림 → 다른 가족 참여 후 '내 가족'이 목록에서 빠져 보이던 문제 */ // 내가 속한 모든 가족의 아기 (전환 메뉴용)
// 온보딩 전용: 아기 입력 모달(메모리에만 저장 → 가족 생성 시 일괄 반영)
function openOnbBabyModal(onAdd) {
  openReactSheet(
    'onbBaby',
    {
      key: 'obb' + Date.now(),
      isNew: true,
      baby: {},
      defaultAvatar: { M: babyAvatarURI('M'), F: babyAvatarURI('F'), none: babyAvatarURI(null) },
      intervals: feedIntervals(),
    },
    {
      previewTheme: g => setBoy(g === 'M'),
      save: v => {
        const b = {
          first: v.first,
          sur: v.surname,
          gender: v.gender,
          birth: v.birth,
          due: v.due,
          photo: v.newFile,
          feed: v.interval ?? 180,
          img: v.newFile ? URL.createObjectURL(v.newFile) : babyAvatarURI(v.gender),
        };
        closeModal();
        if (onAdd) onAdd(b);
      },
    },
  );
  _modalThemeRestore = () => setBoy(false); // 닫으면 테마 원복
  return;
}

function isBlockedPhone(ph) {
  return !!(S.blocked && ph && S.blocked.has(ph));
}

async function loadGonggu() {
  // 공구·쿠팡 자리 (규칙은 feedData.splitShop)
  await FEED_DATA().loadShop((LS.get('jia_cp_pin') || '').split(','));
  renderStories();
  if (S.tab === 'album' && S.albumView !== 'grid') renderAlbum();
}

function flushActive() {
  if (!S.me) return;
  const now = Date.now(),
    secs = Math.round((now - _activeStart) / 1000);
  _activeStart = now;
  if (secs > 0 && secs < 7200)
    DB.rpc
      .addActive({ p_sec: secs })
      .then(() => {
        const m = S.members[S.me.user_id];
        if (m) m.active_sec = (m.active_sec || 0) + secs;
      })
      .catch(() => {});
}
async function cropSquare(file, size) {
  let src;
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    src = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = no;
      i.src = URL.createObjectURL(file);
    });
  }
  const s = Math.min(src.width, src.height),
    c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d').drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, size, size);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
}

function personByPhone(ph) {
  return Object.values(S.members).find(m => m.phone === ph && m.avatar_path) || Object.values(S.members).find(m => m.phone === ph);
}

function otherPhones() {
  return [...new Set(Object.values(S.members).map(m => m.phone))].filter(p => p !== S.me.phone);
}

function sideRoomPhones(s) {
  return [
    ...new Set(
      Object.values(S.members)
        .filter(m => isCloseFam(m) && (m.role === 'parent' || m.side === 'B' || m.side === s))
        .map(m => m.phone),
    ),
  ].filter(p => !sideLeft(s, p));
}

function roomPhones(room) {
  return room === 'family'
    ? [
        ...new Set(
          Object.values(S.members)
            .filter(isCloseFam)
            .map(m => m.phone),
        ),
      ].filter(p => !famOut().has(p))
    : room === 'paternal'
      ? sideRoomPhones('P')
      : room === 'maternal'
        ? sideRoomPhones('M')
        : room.startsWith('dm:')
          ? room.slice(3).split('-')
          : S.rooms[room]?.phones || [];
}

async function loadMessages() {
  const store = msgStoreOK(),
    key = msgStoreKey();
  if (store && S._msgStoreReady !== key) {
    // ⓪ 폰에 저장된 대화부터 즉시(네트워크 안 기다림)
    const rec = await msgStoreGet(key),
      loc = rec.msgs || [];
    if (msgStoreKey() !== key || VFAM) return;
    if (S._msgStoreReady) {
      S.allMsgs = [];
      S.msgCursor = null;
      S.roomMore = {};
    } // 다른 계정·가족으로 바뀐 경우: 이전 대화와 섞이지 않게
    if (loc.length) {
      S.msgCursor = rec.cursor || null;
      S.roomMore = rec.more || {};
    }
    if (loc.length) {
      S.allMsgs = mergeMsgs(loc, S.allMsgs);
      try {
        pickRoomMsgs();
        renderChatAll();
      } catch (_) {}
    }
    S._msgStoreReady = key;
  }
  // ① 서버와 맞추기(바뀐 것만) + 읽음·방 정보 → 바로 그림
  const sync = store
    ? syncMsgs().catch(e => console.warn('msg sync', e))
    : (vf =>
        msgsBootstrap().then(b => {
          if (VFAM === vf) S.allMsgs = b.msgs;
        }))(VFAM);
  await Promise.all([sync, loadReads(), loadRooms()]);
  if (!isVirtualRoom(S.room) && !S.room.startsWith('dm:') && !S.rooms[S.room]) {
    S.room = 'family';
    S.chatView = 'inbox';
  }
  pickRoomMsgs();
  renderChatAll(); // 새로고침은 강제 바닥 스크롤 안 함 → 열어둔 방의 스크롤 위치 유지(말려올라감 방지)
  // ② 최근 300개 메시지의 사진·반응·투표·다른 스페이스 요약
  const RECENT = 300,
    recent = S.allMsgs.slice(-RECENT);
  await Promise.all([loadReactions(), loadMsgVotes(), signMsgMedia(recent), loadOverview()]);
  if (store && !VFAM && chatGap()) {
    /* 방에 새로 들어갔거나 다시 참여한 경우: 예전 메시지는 '바뀐 것만 받기'에 안 잡힘 → 처음부터 다시 받음 */
    try {
      await syncMsgs();
      if (chatGap()) {
        S.allMsgs = [];
        S.msgCursor = null;
        S.roomMore = {};
        await syncMsgs();
        await signMsgMedia(S.allMsgs.slice(-RECENT));
      }
    } catch (_) {}
  }
  pickRoomMsgs();
  renderChatAll();
  cacheSave();
  if (!VFAM) loadHomeBundle(); /* 다른 스페이스에 가 있으면: 대화 목록용 내 가족 자료 */
  deskNotifyCheck();
  // ③ 오래된 메시지 사진 링크는 한가할 때
  const older = S.allMsgs.slice(0, -RECENT).flatMap(m => [m.media_path, m.media_poster].filter(Boolean));
  const vf0 = VFAM;
  if (older.length)
    setTimeout(
      () =>
        (VFAM === vf0 ? signUrls(older, vf0 || undefined) : Promise.reject(new Error('moved')))
          .then(() => {
            pickRoomMsgs();
            renderChatAll();
            cacheSave();
          })
          .catch(() => {}),
      1500,
    );
}
function chatGap() {
  // 서버 요약엔 있는데 폰에 없는 최근 메시지가 있는 방?
  const mx = {};
  S.allMsgs.forEach(m => {
    const r = m.room || 'family';
    if (!(mx[r] >= m.id)) mx[r] = m.id;
  });
  return (S.overview || []).some(o => o.family_id === ACTIVE_FAM && o.last_id && !(mx[o.room] >= o.last_id));
}
async function loadOverview() {
  // 내가 속한 모든 스페이스의 대화방 요약(통합 받은함용)
  try {
    const { data } = await DB.rpc.myChatOverview();
    S.overview = Array.isArray(data) ? data : [];
    try {
      const by = {};
      S.overview.forEach(o => {
        if (o.peer_avatar) (by[o.family_id] ||= []).push(o.peer_avatar);
      });
      await Promise.all(Object.entries(by).map(([f, ps]) => signUrls(ps, f)));
    } catch (_) {}
  } catch (_) {
    S.overview = [];
  }
  try {
    const { data } = await DB.rpc.myRoomInvites();
    S.roomInv = Array.isArray(data) ? data : [];
    try {
      renderBell();
    } catch (_) {}
  } catch (_) {
    S.roomInv = S.roomInv || [];
  } /* 다른 스페이스에서 온 단체방 초대 */
}
// 다른 스페이스 단체방 초대에 답하기: 허용하면 그 스페이스에 들어가고 바로 방을 엶
async function answerRoomInvite(inv) {
  const sp = String(inv.space_name || '가족'),
    by = inv.by_name || '가족';
  const ok = await ask(
    `${by}님이 '${inv.room_name || '단체 대화방'}'에 초대했어요.\n\n허용하면 ${sp}네 스페이스에 들어가고(나에게 공개된 게시물이 보여요) 이 대화방에서 이야기할 수 있어요.`,
    { ok: '허용', no: '거절' },
  );
  if (ok === null) return; // 그냥 닫으면 초대는 그대로
  if (!ok && !(await ask('이 초대를 거절할까요?\n거절해도 상대에게 알리지 않아요.', { ok: '거절', bad: true }))) return;
  const { error } = await DB.rpc.roomInviteAnswer({ p_family: inv.family_id, p_room: inv.room, p_ok: ok });
  if (error) return toast('처리하지 못했어요: ' + error.message);
  S.roomInv = (S.roomInv || []).filter(x => !(x.family_id === inv.family_id && x.room === inv.room));
  const ib = $('#inbox');
  if (ib) ib._sig = null;
  if (!ok) {
    renderInbox();
    return toast('초대를 거절했어요');
  }
  try {
    const { data } = await DB.rpc.mySpaces();
    if (Array.isArray(data)) S.spaces = data;
  } catch (_) {}
  loadAllBabies();
  await loadOverview();
  renderInbox();
  toast(`${sp}네 스페이스에 들어왔어요 ✨`);
  openXRoom(inv.family_id, inv.room, sp);
}
async function loadReads() {
  const { data } = await DB.chatReads.select();
  if (!data) return; // 실패 시 캐시된 읽음 상태 유지
  S.reads = GiaReact.chatData.readsIndex(data);
  S.readsReady = true;
}
async function loadReactions() {
  const ids = S.allMsgs.map(m => m.id);
  if (!ids.length) {
    S.rx = {};
    return;
  }
  const { data } = await DB.messageReactions.selectByMessageIdGte(Math.min(...ids));
  S.rx = GiaReact.chatData.reactionsIndex(data);
}
function scrollChat() {
  return GiaReact.chatBottom();
}
// 서버에 저장된 내 안읽은 알림 목록 → 알림함 목록 + 탭 빨간점 + 아이콘 뱃지(메시지 외)의 공통 소스
function refreshSections() {
  return NOTI_DATA().refresh();
}
// 알림함 데이터는 web-react/src/data/notiData.js 가 맡음
function NOTI_DATA() {
  return (
    NOTI_DATA.v ||
    (NOTI_DATA.v = GiaReact.notiData.createNotiData({
      db: DB,
      st: S,
      famId: () => ACTIVE_FAM || (S.me && S.me.family_id) || '',
      onChange: () => {
        renderSectionDots();
        setNativeBadge();
        try {
          renderBell();
        } catch (_) {}
        try {
          deskNotifyCheck();
        } catch (_) {}
      },
    }))
  );
}
async function nativePickContact() {
  if (!isNative()) return null;
  const C = Cap.Plugins && Cap.Plugins.Contacts;
  if (!C) {
    toast('연락처 플러그인이 없어요 (앱 재빌드 필요)', 5000);
    return null;
  }
  try {
    try {
      await C.requestPermissions();
    } catch (_) {} // 피커는 보통 권한 불필요 → 거부돼도 무시하고 진행
    const res = await C.pickContact({ projection: { name: true, phones: true } });
    const c = res && res.contact;
    if (!c) {
      toast('연락처를 선택하지 않았어요');
      return null;
    }
    const ph = c.phones && c.phones[0];
    const phone = (ph && (ph.number || ph.value || ph.phoneNumber)) || '';
    const name = (c.name && (c.name.display || [c.name.given, c.name.middle, c.name.family].filter(Boolean).join(' '))) || c.displayName || '';
    if (!phone) toast('이 연락처에 번호가 없어요', 4000);
    return { phone: digits(phone), name: String(name).trim() };
  } catch (e) {
    console.warn('pickContact', e);
    toast('연락처 불러오기 실패: ' + (e && e.message ? e.message : JSON.stringify(e)), 6000);
    return null;
  }
}

function routeHash() {
  return routeTo(GiaReact.parseHash(location.hash));
}
