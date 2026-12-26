// (← 07-chat.js)
// 캐시용 메시지: 최근 n개 + (그보다 오래된) 각 방의 마지막 메시지 → 첫 화면 대화방 목록이 빠짐없이 바로 뜸
function msgsForCache(n) {
  const all = S.allMsgs || [],
    recent = all.slice(-n),
    have = new Set(recent.map(m => m.id)),
    lastBy = {};
  all.forEach(m => {
    lastBy[m.room || 'family'] = m;
  });
  const extra = Object.values(lastBy).filter(m => !have.has(m.id));
  return extra.length ? [...extra, ...recent].sort((a, b) => a.id - b.id) : recent;
}
// (← 07-chat.js)
function applyMsgVoteRT(payload) {
  const rec = payload.new && Object.keys(payload.new).length ? payload.new : payload.old;
  const mid = rec?.message_id;
  const m = mid && S.allMsgs.find(x => x.id === mid);
  if (!m) return;
  m.msg_votes = m.msg_votes || [];
  const same = v => v.option_id === rec.option_id && v.user_id === rec.user_id;
  if (payload.eventType === 'DELETE') m.msg_votes = m.msg_votes.filter(v => !same(v));
  else if (!m.msg_votes.some(same)) m.msg_votes.push({ option_id: rec.option_id, user_id: rec.user_id });
  renderChat();
}
// (← 07-chat.js)
async function loadMsgVotes() {
  const ids = S.allMsgs.filter(m => m.poll).map(m => m.id);
  const map = {};
  if (ids.length) {
    const { data } = await DB.msgVotes.selectByMessageIdIn(ids);
    (data || []).forEach(v => (map[v.message_id] ||= []).push({ option_id: v.option_id, user_id: v.user_id }));
  }
  S.allMsgs.forEach(m => {
    if (m.poll) m.msg_votes = map[m.id] || [];
  });
}
// (← 07-chat.js)
function dmRoom(phone) {
  return 'dm:' + [S.me.phone, phone].sort().join('-');
}
// (← 07-chat.js)
function isVirtualRoom(r) {
  return r === 'family' || r === 'paternal' || r === 'maternal' || r === 'ai'; // 'ai' = 나모 방(메시지 표에 없는 방)
}
// (← 07-chat.js)
function roomPeer(room) {
  if (!room.startsWith('dm:')) return null;
  const ph =
    room
      .slice(3)
      .split('-')
      .find(p => p !== S.me.phone) || S.me.phone;
  return personByPhone(ph);
}
// (← 07-chat.js)
function roomName(room) {
  if (room === 'ai') return '나모';
  if (room === 'family') return S.rooms[room]?.name || '가족 대화방';
  if (room === 'paternal') return S.rooms[room]?.name || '친가 대화방';
  if (room === 'maternal') return S.rooms[room]?.name || '외가 대화방';
  if (room.startsWith('dm:')) return roomPeer(room)?.nickname || (/(^|-)out/.test(room.slice(3)) ? '탈퇴한 회원' : '가족');
  const r = S.rooms[room];
  if (r?.name) return r.name;
  const names = roomPhones(room)
    .filter(p => p !== S.me.phone)
    .map(p => personByPhone(p)?.nickname || '가족');
  return names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` 외 ${names.length - 3}명` : '') : '나만 남은 방';
}
// (← 07-chat.js)
/* ===== 메시지 요청 (같은 스페이스의 엄마·아빠끼리만 바로 대화, 그 외엔 받는 사람이 허용해야 열림) =====
   S.consents[방][전화] = { st: 'accepted'|'pending'|'declined', by: 요청한 사람 전화 }. 기록이 없으면 허용(가족방·예전 방).
   다른 사람의 '거절'은 서버가 'pending'으로만 내려줌 → 보낸 사람에겐 계속 '요청 보냄' */
async function loadConsents() {
  try {
    const { data, error } = await DB.rpc.myChatConsents();
    if (error || !Array.isArray(data)) return;
    const o = {};
    data.forEach(c => {
      (o[c.room] ||= {})[c.phone] = { st: c.status, by: c.requested_by };
    });
    S.consents = o;
  } catch (_) {}
}
function myConsent(room) {
  if (VFAM || !S.me) return 'accepted';
  const c = (S.consents || {})[room];
  return (c && c[S.me.phone] && c[S.me.phone].st) || 'accepted';
}
function isParentPhone(ph) {
  return Object.values(S.members).some(m => m.phone === ph && m.role === 'parent');
}
// 바로 대화(요청 없이): 엄마·아빠끼리 / 엄마→엄마쪽 전체·아빠→아빠쪽 전체 / 같은 쪽 가족·친척→자기 쪽 엄마·아빠, 가족↔가족, 가족↔친척. 그 외는 요청 (서버 chat_both_parents 와 같은 규칙)
function chatSideOf(m) {
  if (!m) return null;
  if (m.role !== 'parent') return m.side || null;
  return m.parent_kind === 'mom' ? 'M' : m.parent_kind === 'dad' ? 'P' : 'B';
} // 엄마/아빠 구분: 프로필의 '나는 엄마/아빠' (없으면 양쪽)
function directOK(ph) {
  const a = S.me,
    b = personByPhone(ph);
  if (!a || !b) return false;
  const sa = chatSideOf(a),
    sb = chatSideOf(b),
    same = sa === 'B' || sb === 'B' || (sa && sa === sb);
  if (a.role === 'parent') return b.role === 'parent' || same;
  const ca = a.chon ?? 99,
    cb = b.chon ?? 99; // 같은 쪽: 가족·친척 → 엄마·아빠, 가족↔가족, 가족↔친척 (친척↔친척·친구는 요청)
  return !!same && ca <= 2 && (b.role === 'parent' || (cb <= 2 && (ca <= 1 || cb <= 1)));
}
function reqWaiting(room) {
  const c = (S.consents || {})[room] || {};
  return Object.keys(c).filter(ph => ph !== S.me.phone && c[ph].st === 'pending');
} // 내가 보낸 요청에 아직 답 안 한 사람
// 아직 시작 안 한 1:1 → 첫 메시지가 '요청'이 됨
function needsRequest(room) {
  if (VFAM || !room || !room.startsWith('dm:') || (S.consents || {})[room]) return false;
  if (S.allMsgs.some(m => (m.room || 'family') === room)) return false;
  const p = roomPeer(room);
  if (!p || p.phone === S.me.phone) return false;
  return !directOK(p.phone);
}
async function reqGate(room) {
  const mine = myConsent(room);
  if (mine === 'pending') {
    toast('먼저 메시지 요청을 허용해주세요');
    return false;
  }
  if (mine === 'declined') {
    const { error } = await DB.rpc.chatAnswer({ p_room: room, p_ok: true });
    if (error) {
      toast('실패: ' + error.message);
      return false;
    }
    await loadConsents();
    return true;
  } // 거절했던 상대에게 내가 먼저 보내면 다시 열림
  if (!needsRequest(room)) return true;
  const nm = roomPeer(room)?.nickname || '상대';
  return ask(`${nm}님에게 메시지 요청을 보낼까요?\n상대가 허용하면 대화가 시작돼요.`, { ok: '요청 보내기' });
}
async function answerRequest(room, ok) {
  if (!ok && !(await ask('이 메시지 요청을 거절할까요?\n상대에게는 알리지 않아요.', { ok: '거절', bad: true }))) return;
  const { error } = await DB.rpc.chatAnswer({ p_room: room, p_ok: !!ok });
  if (error) return toast('실패: ' + error.message);
  await loadConsents();
  if (ok) {
    S.allMsgs = [];
    S.msgCursor = null;
    S.roomMore = {};
    await loadMessages();
    renderChatAll(true);
    toast('대화를 시작했어요');
  } // 가려져 있던 메시지까지 다시 받음
  else {
    S.allMsgs = S.allMsgs.filter(m => (m.room || 'family') !== room);
    S.chatView = 'inbox';
    pickRoomMsgs();
    renderChatAll();
    toast('요청을 거절했어요');
  }
}
// 허용 전에는 사진·영상·파일을 열지 않음(서버도 막음) → 글로만 표시
function reqMask(m) {
  return m.media_path || m.kind === 'post' || m.kind === 'file'
    ? {
        ...m,
        kind: null,
        post_id: null,
        media_path: null,
        media_poster: null,
        file_name: null,
        poll: null,
        body: msgPreview(m) + ' · 허용하면 볼 수 있어요',
      }
    : m;
}
function visibleMsg(m) {
  const c = S.cleared[m.room || 'family'];
  return !c || m.created_at > c;
}
// (← 07-chat.js)
async function loadRooms() {
  const [{ data: r }, { data: m }, { data: st }] = await Promise.all([
    DB.chatRooms.select(),
    DB.chatRoomMembers.select(),
    DB.chatState.select(),
    loadConsents(),
  ]);
  const { data: fo } = await DB.familyRoomOut.select();
  S.famOut = new Set((fo || []).map(x => x.phone));
  S.famLeftSelf = (fo || []).some(x => x.phone === S.me.phone && (x.by_self || isParent()));
  try {
    const { data: so } = await DB.sideRoomOut.select();
    S.sideOut = new Set((so || []).map(x => x.room + '|' + x.phone));
  } catch (_) {}
  S.rooms = Object.fromEntries((r || []).map(x => [x.id, { ...x, phones: [] }]));
  (m || []).forEach(x => S.rooms[x.room]?.phones.push(x.phone));
  S.cleared = Object.fromEntries((st || []).filter(x => x.cleared_at).map(x => [x.room, x.cleared_at]));
  DB.rpc
    .myRoomSpaces()
    .then(({ data }) => {
      S.roomSpace = Object.fromEntries((Array.isArray(data) ? data : []).map(x => [x.room, { fam: x.family_id, name: x.space_name || '' }]));
      try {
        const ib = $('#inbox');
        if (ib) ib._sig = null;
        renderInbox();
      } catch (_) {}
    })
    .catch(() => {}); /* 섞인 단체방: 초대한 사람의 스페이스 꼬리표 */
}
// (← 07-chat.js)
function msgStoreKey() {
  return (S.me?.user_id || '') + ':' + (ACTIVE_FAM || '');
}
// (← 07-chat.js)
function msgStoreOK() {
  return !VFAM && !S.godView && !!S.me?.user_id && !!ACTIVE_FAM && typeof indexedDB !== 'undefined';
}
// (← 07-chat.js)
async function msgStoreGet(key) {
  try {
    const db = await msgDb();
    return await new Promise(res => {
      const rq = db.transaction('kv').objectStore('kv').get(key);
      rq.onsuccess = () => res(rq.result || {});
      rq.onerror = () => res({});
    });
  } catch (_) {
    return {};
  }
}
// (← 07-chat.js)
async function msgStorePut() {
  if (!msgStoreOK()) return;
  const key = msgStoreKey();
  if (S._msgStoreReady !== key) return; // 로컬 저장분을 아직 안 읽었으면 덮어쓰지 않음
  try {
    const db = await msgDb(),
      msgs = JSON.parse(JSON.stringify((S.allMsgs || []).slice(-MSG_KEEP)));
    db.transaction('kv', 'readwrite')
      .objectStore('kv')
      .put({ msgs, ts: Date.now(), cursor: S.msgCursor || null, more: S.roomMore || {} }, key);
  } catch (_) {}
}
// (← 07-chat.js)
async function msgStoreClear() {
  try {
    const db = await msgDb();
    db.transaction('kv', 'readwrite').objectStore('kv').clear();
  } catch (_) {}
}
// (← 07-chat.js)
function mergeMsgs(base, add) {
  return GiaReact.chatData.mergeMsgs(base, add);
}
// (← 07-chat.js)
function msgsBootstrap() {
  return CHAT_SYNC().bootstrap();
}
// (← 07-chat.js)
function syncMsgs() {
  return CHAT_SYNC().sync();
}
// (← 07-chat.js)
async function signMsgMedia(list) {
  // 원본(배치 서명) + 채팅용 480px 썸네일. 썸네일은 개별 요청이라 비싸므로 '최근 이미지 메시지'만 서명(나머지는 원본 폴백)
  const paths = list.flatMap(m => [m.media_path, m.media_poster].filter(Boolean));
  const imgPaths = list
    .filter(m => m.kind === 'image' && m.media_path)
    .map(m => m.media_path)
    .slice(-40); // 썸네일은 1장씩 요청이라 최근 40장만
  const fam = VFAM || undefined;
  await Promise.all([signUrls(paths, fam), imgPaths.length ? signThumbs(imgPaths, 480, fam) : Promise.resolve()]);
}
// (← 07-chat.js)
function isMineMsg(m) {
  return personOf(m.created_by) === (S.me.phone || personOf(S.me.user_id));
}
// (← 07-chat.js)
function msgPreview(m) {
  return m.kind === 'poll' || m.poll
    ? '📊 ' + (m.poll?.q || '투표')
    : m.kind === 'post'
      ? '📷 게시물'
      : m.kind === 'image'
        ? '📷 사진'
        : m.kind === 'video'
          ? '🎬 영상'
          : m.kind === 'sticker'
            ? '😊 스티커'
            : m.kind === 'file'
              ? '📄 ' + (m.file_name || '파일')
              : m.kind === 'storyreply'
                ? '💬 ' + (m.body || '스토리 답장')
                : m.body;
}
// (← 07-chat.js)
function myLastRead(room) {
  let mx = 0;
  Object.entries(S.reads[room] || {}).forEach(([u, id]) => {
    if (personOf(u) === S.me.phone) mx = Math.max(mx, id);
  });
  return mx;
}
// (← 07-chat.js)
function totalUnread() {
  const HF = homeFam();
  let homeN;
  if (ACTIVE_FAM === HF) {
    const rooms = new Set(S.allMsgs.map(m => m.room || 'family'));
    homeN = 0;
    rooms.forEach(r => (homeN += unreadIn(r)));
  } else homeN = (S.overview || []).filter(o => o.family_id === HF).reduce((s, o) => s + (o.unread || 0), 0);
  return homeN + xspaceUnread() + aiUnread();
}
// (← 07-chat.js)
/* ----- 받은편지함 ----- */
function inboxRooms() {
  const god = isGod(); // 👑 개발자 모든 가족 보기: 그 가족의 모든 대화방을 읽기 전용으로
  const set = new Set([...(god || inFamily() ? ['family'] : []), ...Object.keys(S.rooms)]);
  if (god || canSeeSideRoom('P')) set.add('paternal');
  if (god || canSeeSideRoom('M')) set.add('maternal');
  S.allMsgs.forEach(m => {
    const r = m.room || 'family';
    if ((god || r.startsWith('dm:')) && visibleMsg(m)) set.add(r);
  });
  if (S.room.startsWith('dm:') && S.chatView === 'room') set.add(S.room);
  const last = room => {
    for (let i = S.allMsgs.length - 1; i >= 0; i--) {
      const m = S.allMsgs[i];
      if ((m.room || 'family') === room && visibleMsg(m)) return m;
    }
    return null;
  };
  const tier = r => (r === 'family' ? 0 : r === 'paternal' || r === 'maternal' ? 1 : 2);
  return [...set]
    .filter(room => myConsent(room) !== 'declined')
    .map(room => ({ room, last: last(room), unread: unreadIn(room), req: myConsent(room) === 'pending' }))
    .filter(x => !god || x.last || Object.keys(S.rooms).includes(x.room))
    .sort(
      (a, b) =>
        (b.last?.id || 0) - (a.last?.id || 0) ||
        tier(a.room) - tier(b.room) ||
        (S.rooms[b.room]?.created_at || '').localeCompare(S.rooms[a.room]?.created_at || ''),
    );
}
/* ── 다른 스페이스에 가 있어도 대화 목록은 '내 가족' 그대로 ──
   내 가족의 대화 자료(사람·방·최근 메시지·읽음)를 따로 받아 두고(HOMEB), 목록을 그릴 때만 잠깐 그 자료로 바꿔서
   집에 있을 때와 똑같은 계산·화면을 씀. 방을 누르면 기존 방식(openXRoom)으로 그 방을 엶. */
let HOMEB = null,
  _homeSeq = 0;
function awayFromHome() {
  const HF = homeFam();
  return !VFAM && !S.godView && !!S.me && !!ACTIVE_FAM && !!HF && ACTIVE_FAM !== HF && (S.spaces || []).some(s => s.is_parent);
}
async function loadHomeBundle() {
  if (!awayFromHome()) {
    HOMEB = null;
    return;
  }
  const HF = homeFam(),
    seq = ++_homeSeq,
    H = q => q.setHeader('x-family-id', HF);
  try {
    const [mem, map, boot, reads, r, rm, st, cons, fo, rs, so] = await Promise.all([
      H(DB.members.select()),
      H(DB.rpc.uidPhoneMap()),
      H(sb.rpc('msgs_bootstrap', { p_n: 50 })),
      H(DB.chatReads.select()),
      H(DB.chatRooms.select()),
      H(DB.chatRoomMembers.select()),
      H(DB.chatState.select()),
      H(DB.rpc.myChatConsents()),
      H(DB.familyRoomOut.select()),
      H(DB.rpc.myRoomSpaces()),
      H(DB.sideRoomOut.select()),
    ]);
    if (seq !== _homeSeq || !Array.isArray(mem.data) || !boot.data) return;
    const ix = GiaReact.familyData.indexMembers(mem.data, map.data || []),
      uid = S.me.user_id,
      mine = ix.members[uid];
    if (!mine) return;
    const rooms = Object.fromEntries((r.data || []).map(x => [x.id, { ...x, phones: [] }]));
    (rm.data || []).forEach(x => rooms[x.room] && rooms[x.room].phones.push(x.phone));
    const consents = {};
    (Array.isArray(cons.data) ? cons.data : []).forEach(c => {
      (consents[c.room] ||= {})[c.phone] = { st: c.status, by: c.requested_by };
    });
    const msgs = (boot.data.msgs || []).slice().sort((a, b) => a.id - b.id),
      n = boot.data.n || 50,
      cnt = {},
      more = {};
    msgs.forEach(m => {
      const k = m.room || 'family';
      cnt[k] = (cnt[k] || 0) + 1;
    });
    Object.keys(cnt).forEach(k => {
      more[k] = cnt[k] >= n;
    });
    const b = {
      me: { ...mine, family_id: HF },
      members: ix.members,
      phoneOf: ix.phoneOf,
      memByPhone: ix.memByPhone,
      allMsgs: msgs,
      roomMore: more,
      rooms,
      reads: GiaReact.chatData.readsIndex(reads.data || []),
      readsReady: true,
      consents,
      cleared: Object.fromEntries((st.data || []).filter(x => x.cleared_at).map(x => [x.room, x.cleared_at])),
      sideOut: new Set((so.data || []).map(x => x.room + '|' + x.phone)),
      famOut: new Set((fo.data || []).map(x => x.phone)),
      famLeftSelf: (fo.data || []).some(x => x.phone === mine.phone && (x.by_self || mine.role === 'parent')),
      roomSpace: Object.fromEntries((Array.isArray(rs.data) ? rs.data : []).map(x => [x.room, { fam: x.family_id, name: x.space_name || '' }])),
    };
    try {
      await signUrls(mem.data.map(m => m.avatar_path).filter(Boolean), HF);
    } catch (_) {}
    if (seq !== _homeSeq || !awayFromHome()) return;
    HOMEB = b;
    try {
      const ib = $('#inbox');
      if (ib) ib._sig = null;
      if (S.chatView === 'inbox') {
        reactChatHead();
        renderInbox();
      }
      renderBadge();
    } catch (_) {}
  } catch (e) {
    console.warn('home chat', e);
  }
}
function withHome(fn) {
  // 목록 계산하는 동안만 내 가족 자료로 (끝나면 원래대로)
  if (!HOMEB || !awayFromHome()) return fn(false);
  const keep = {},
    af = ACTIVE_FAM;
  Object.keys(HOMEB).forEach(k => {
    keep[k] = S[k];
  });
  Object.assign(S, HOMEB);
  ACTIVE_FAM = homeFam();
  try {
    return fn(true);
  } finally {
    Object.assign(S, keep);
    ACTIVE_FAM = af;
  }
}
// (← 07-chat.js)
function restoreVFAM() {
  if (!XSAVE) {
    VFAM = null;
    return;
  }
  Object.assign(S, XSAVE);
  VFAM = null;
  XSAVE = null;
  pickRoomMsgs();
  setTimeout(() => {
    if (!VFAM) {
      _msgSyncNow();
      _readsNow();
      _roomsNow();
    }
  }, 0); /* 다른 스페이스 방을 보는 동안 우리 집에 온 것 채우기 */
}
// (← 07-chat.js)
function chatVisible() {
  return (
    document.visibilityState === 'visible' &&
    (!window.giaDesktop || document.hasFocus()) &&
    $('#s-app') &&
    !$('#s-app').classList.contains('hidden') &&
    S.chatView === 'room' &&
    (matchMedia('(min-width:901px)').matches || S.tab === 'chat')
  );
}
// (← 07-chat.js)
async function markRoomRead(room) {
  const msgs = S.allMsgs.filter(m => (m.room || 'family') === room);
  if (!msgs.length || !S.me) return;
  const maxId = Math.max(...msgs.map(m => m.id));
  (S.reads[room] ||= {})[S.me.user_id] = maxId;
  try {
    await DB.chatReads.upsert({
      family_id: VFAM || ACTIVE_FAM || S.me.family_id,
      user_id: S.me.user_id,
      room,
      last_read_id: maxId,
      updated_at: new Date().toISOString(),
    });
  } catch (_) {}
  renderBadge();
  renderBell();
}
// (← 07-chat.js)
function pollModel(...a) {
  return CHAT_M().pollModel(...a);
}
// (← 07-chat.js)
function roomAvModel(...a) {
  return CHAT_M().roomAvModel(...a);
}
// (← 05-feed.js)
function avModel(...a) {
  return CHAT_M().avModel(...a);
}
// 보낼 곳 목록 (게시물 공유·메시지 전달 공용) — 채팅방 목록과 같은 순서(최근순·가족/사이드 우선), 아직 대화 안 한 가족은 1:1로 뒤에
function sendTargetRows(exceptRoom) {
  const subtitleOf = room =>
    room === 'family'
      ? '가족 모두'
      : room === 'paternal'
        ? '친가(아빠쪽)'
        : room === 'maternal'
          ? '외가(엄마쪽)'
          : `단체방 · ${roomPhones(room).length}명`;
  const rows = [],
    seen = new Set();
  const dmRow = ph => {
    const m = personByPhone(ph);
    if (!m) return;
    seen.add(ph);
    const target = dmRoom(ph);
    if (target === exceptRoom) return;
    const name = m.nickname || '가족';
    rows.push({ phone: ph, target, av: avModel(m.user_id), name, sub: '1:1 메시지', text: name + '1:1 메시지' });
  };
  inboxRooms()
    .filter(x => !x.req)
    .forEach(x => {
      if (x.room.startsWith('dm:')) {
        const peer = roomPeer(x.room);
        if (peer) dmRow(peer.phone);
      } else if (x.room !== exceptRoom) {
        const name = roomName(x.room),
          sub = subtitleOf(x.room);
        rows.push({ room: x.room, target: x.room, roomAv: roomAvModel(x.room), name, sub, text: name + sub });
      }
    });
  otherPhones()
    .filter(ph => !seen.has(ph))
    .forEach(dmRow);
  return rows;
}
// (← 07-chat.js)
function sideLeft(s, ph) {
  return !!(S.sideOut && S.sideOut.has((s === 'P' ? 'paternal' : 'maternal') + '|' + ph));
}
function canSeeSideRoom(s) {
  return (
    myChonEff() <= 1 &&
    !(S.me && sideLeft(s, S.me.phone)) &&
    (S.dev && !isGod() ? S.dev.chon === 0 || (S.dev.side || 'B') === 'B' || S.dev.side === s : realParent() || S.me?.side === 'B' || S.me?.side === s)
  );
}
// (← 07-chat.js)
function msgDb() {
  if (_msgDb) return _msgDb;
  _msgDb = new Promise((res, rej) => {
    try {
      const rq = indexedDB.open('gia_msgs', 1);
      rq.onupgradeneeded = () => {
        try {
          rq.result.createObjectStore('kv');
        } catch (_) {}
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
      rq.onblocked = () => rej(new Error('blocked'));
    } catch (e) {
      rej(e);
    }
  });
  _msgDb.catch(() => {
    _msgDb = null;
  });
  return _msgDb;
}
// (← 07-chat.js)
// 채팅 데이터(받기·동기화·이전 메시지)는 React 쪽 모듈 web-react/src/data/chatSync.js 가 맡음. 여기는 연결만
function CHAT_SYNC() {
  // 처음 부를 때 한 번 만듦 (이 파일엔 함수만 두기: 상태는 00a-state.js)
  return (
    CHAT_SYNC.v ||
    (CHAT_SYNC.v = GiaReact.chatData.createChatSync({
      sb: () => sb,
      st: S,
      toast,
      onOlder: async got => {
        await signMsgMedia(got).catch(() => {});
        pickRoomMsgs();
      },
      onProbed: (room, more) => {
        msgStoreSave();
        if (S.room === room && !more) renderChat();
      },
    }))
  );
}
// (← 07-chat.js)
function pickRoomMsgs() {
  msgStoreSave();
  S.msgs = S.allMsgs.filter(m => (m.room || 'family') === S.room && visibleMsg(m) && !isBlockedUid(m.created_by));
  if (myConsent(S.room) === 'pending') S.msgs = S.msgs.slice(0, 1).map(reqMask);
}
// (← 07-chat.js)
function xspaceUnread() {
  return (S.overview || []).filter(o => o.family_id !== homeFam()).reduce((s, o) => s + (o.unread || 0), 0);
}
// (← 07-chat.js)
function unreadIn(room) {
  if (!S.readsReady || myConsent(room) !== 'accepted') return 0;
  const last = myLastRead(room);
  const inRoom = S.allMsgs.filter(m => (m.room || 'family') === room),
    n = inRoom.filter(m => m.id > last && !isMineMsg(m) && visibleMsg(m)).length;
  // 폰에 있는 이 방 메시지가 전부 안 읽은 것이고 서버에 더 있으면(처음 설치 등) → 서버 요약의 안 읽은 수를 씀
  if (n && inRoom.length && inRoom[0].id > last && roomMayHaveOlder(room)) {
    const ov = (S.overview || []).find(o => o.family_id === ACTIVE_FAM && o.room === room);
    if (ov && ov.unread > n) return ov.unread;
  }
  return n;
}
// (← 07-chat.js)
function CHAT_M() {
  return (
    _CHAT_M ||
    (_CHAT_M = GiaReact.models.createChat({
      get S() {
        return S;
      },
      get homeFam() {
        return homeFam;
      },
      get ACTIVE_FAM() {
        return ACTIVE_FAM;
      },
      set ACTIVE_FAM(v) {
        ACTIVE_FAM = v;
      },
      get inboxRooms() {
        return inboxRooms;
      },
      get roomName() {
        return roomName;
      },
      get roomPhones() {
        return roomPhones;
      },
      get isMineMsg() {
        return isMineMsg;
      },
      get nameOf() {
        return nameOf;
      },
      get msgPreview() {
        return msgPreview;
      },
      get shortAgo() {
        return shortAgo;
      },
      get inFamily() {
        return inFamily;
      },
      get reactEnv() {
        return reactEnv;
      },
      get personOf() {
        return personOf;
      },
      get dkey() {
        return dkey;
      },
      get fmtDate() {
        return fmtDate;
      },
      get fmtTime() {
        return fmtTime;
      },
      get readersOf() {
        return readersOf;
      },
      get msgTimeLbl() {
        return msgTimeLbl;
      },
      get probeOlder() {
        return probeOlder;
      },
      get roomMayHaveOlder() {
        return roomMayHaveOlder;
      },
      get roomLabelGeneric() {
        return roomLabelGeneric;
      },
      get urlOf() {
        return urlOf;
      },
      get kindPrev() {
        return kindPrev;
      },
      get dispUrl() {
        return dispUrl;
      },
      get fmtMB() {
        return fmtMB;
      },
      get emojiOnly() {
        return emojiOnly;
      },
      get firstUrlOf() {
        return firstUrlOf;
      },
      get avUrl() {
        return avUrl;
      },
      get roomPeer() {
        return roomPeer;
      },
      get isOnline() {
        return isOnline;
      },
      get personByPhone() {
        return personByPhone;
      },
    }))
  );
}
// (← 07-chat.js)
/* 채팅 (받기·동기화·방·읽음·보내기·화면 모델) */
// 채팅 묶음 끝 시간: 1시간 안이면 '방금/N분 전', 그 뒤엔 시계(오후 2:30) — 인스타 스타일
function msgTimeLbl(t) {
  const mn = (Date.now() - new Date(t)) / 6e4;
  return mn < 1 ? '방금' : mn < 60 ? `${Math.floor(mn)}분 전` : fmtTime(t);
}
// (← 07-chat.js)
function roomLabelGeneric(room) {
  return room === 'family'
    ? '가족 대화방'
    : room === 'paternal'
      ? '친가 대화방'
      : room === 'maternal'
        ? '외가 대화방'
        : room === 'chat'
          ? '대화방'
          : room.startsWith('dm:')
            ? '1:1 대화'
            : room.startsWith('r:')
              ? '단체 대화방'
              : '대화방';
}
// (← 07-chat.js)
function readersOf(m) {
  const room = m.room || 'family',
    best = {};
  Object.entries(S.reads[room] || {}).forEach(([u, id]) => {
    const p = personOf(u);
    best[p] = Math.max(best[p] || 0, id);
  });
  const sender = personOf(m.created_by),
    seen = [],
    unseen = [];
  roomPhones(room).forEach(p => {
    if (p === sender) return;
    const who = personByPhone(p);
    if (!who) return;
    (best[p] >= m.id ? seen : unseen).push(who.user_id);
  });
  return { seen, unseen };
}
// (← 07-chat.js)
function roomMayHaveOlder(room) {
  return CHAT_SYNC().mayHaveOlder(room);
}
// (← 07-chat.js)
function probeOlder(room) {
  return CHAT_SYNC().probeOlder(room);
}
// (← 07-chat.js)
/* 화면 계산 chat → src/models/chat.js (처음 쓸 때 한 번 만듦) */
var _CHAT_M = null; // var: 시작 직후 다른 파일에서 먼저 불려도 되게
