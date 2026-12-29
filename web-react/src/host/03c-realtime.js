/* 켜기 3: 실시간 받기 */

/* 개발자 모드(모든 가족 보기)일 때는 '접속 중'을 보내지 않음. 끄면 다시 보냄 */
async function famPresence(ch) {
  try {
    if (isGod()) await ch.untrack();
    else await ch.track({ nickname: S.me.nickname, at: Date.now() });
  } catch (_) {}
}
/* 접속중 표시·입력중은 가족별 비공개 채널(fam:<가족id>)로 — 내가 속한 가족마다 하나씩.
   (예전엔 전체 사용자가 채널 하나('family-room')를 같이 써서 다른 가족의 접속자 이름·입력중이 섞여 보였고,
    사람이 늘수록 접속 변화가 모든 사람에게 퍼졌음) */
function joinFamChannels() {
  const fams = [...new Set([...(S.spaces || []).map(s => s.family_id), ACTIVE_FAM].filter(Boolean))];
  const sync = debounce(() => {
    const on = new Set();
    Object.values(FAM_CH).forEach(ch => {
      try {
        Object.keys(ch.presenceState()).forEach(u => on.add(u));
      } catch (_) {}
    });
    S.online = on;
    renderPeople();
  }, 300);
  if (RT.off) return; // 앱이 내려가 있음: 다시 열 때 붙음
  fams.forEach(fid => {
    if (FAM_CH[fid]) return;
    const ch = DB.realtime.famChannel(fid, { config: { presence: { key: S.me.user_id } } });
    FAM_CH[fid] = ch;
    ch._joinedOnce = RT.slept.has(fid); // 쉬었다 온 가족은 붙자마자 놓친 것을 채움
    ch.on('presence', { event: 'sync' }, sync)
      .on('broadcast', { event: 'typing' }, ({ payload: t }) => {
        if (!t || t.uid === S.me?.user_id) return;
        if ((VFAM || ACTIVE_FAM) !== fid) return; // 지금 보고 있는 가족의 방 입력중만
        (S.typing[t.room] ||= {})[t.uid] = { nick: t.nick, until: Date.now() + 3500 };
        if (t.room === S.room && S.chatView === 'room') renderTyping();
      })
      .on('broadcast', { event: 'chg' }, ({ payload: p }) => {
        if (p && p.t) onFamPing(fid, p);
      })
      .subscribe(async st => {
        if (st !== 'SUBSCRIBED') return;
        await famPresence(ch);
        if (ch._joinedOnce) onFamRejoin(fid);
        ch._joinedOnce = true;
      }); // 끊겼다 다시 붙으면 놓친 것 채우기
  });
}
/* 실시간(v367): DB가 표가 바뀔 때 가족 채널로 '바뀜' 신호(chg)만 보냄 → 앱은 권한 검사되는 조회로 다시 받음.
   신호엔 글·댓글 내용이 없고 id·종류만 있음. 예전 방식(postgres_changes)은 바뀐 줄마다 서버가 접속자 전원의 권한을 검사해서 무거웠음. */
const _msgSyncNow = debounce(async () => {
  if (VFAM) return;
  if (!S.allMsgs.length) {
    try {
      await loadMessages();
    } catch (_) {}
    renderChat();
    return;
  }
  const before = new Set(S.allMsgs.map(m => m.id));
  try {
    await syncMsgs();
  } catch (_) {
    return;
  }
  const fresh = S.allMsgs.filter(m => !before.has(m.id));
  fresh.forEach(m => {
    const t = S.typing[m.room || 'family'];
    if (t) delete t[m.created_by];
    if (m.poll) m.msg_votes = m.msg_votes || [];
  });
  if (fresh.length) {
    renderTyping();
    await signMsgMedia(fresh).catch(() => {});
  }
  pickRoomMsgs();
  renderChat();
  msgStoreSave();
  deskMsgNotify(fresh);
  deskNotifyCheck();
}, 120);
const _vfamNow = debounce(async () => {
  const f = VFAM;
  if (!f) return;
  try {
    await loadMessages();
  } catch (_) {
    return;
  }
  if (VFAM === f && S.chatView === 'room' && chatVisible()) markRead();
}, 250);
const _overviewNow = debounce(async () => {
  await loadOverview();
  renderInbox();
  if (!VFAM) loadHomeBundle();
  deskNotifyCheck();
}, 400);
const _consentsNow = debounce(async () => {
  if (VFAM) return;
  const was = JSON.stringify(S.consents);
  await loadConsents();
  if (JSON.stringify(S.consents) === was) return;
  await loadMessages();
  renderChatAll();
  renderBadge();
}, 400);
const _roomsNow = debounce(async () => {
  if (VFAM) return;
  await loadRooms();
  renderChatAll();
}, 300);
const _roomMembersNow = debounce(async () => {
  if (VFAM) return;
  await loadRooms();
  await loadMessages();
}, 400);
const _readsNow = debounce(async () => {
  if (VFAM) return;
  await loadReads();
  renderChat();
}, 500);
const _rxNow = debounce(async () => {
  if (VFAM) return;
  await loadReactions();
  renderChat();
}, 300);
const _storiesNow = debounce(async () => {
  await loadStories();
  if (!svState) renderStories();
}, 400);
const _storyMetaNow = debounce(async () => {
  await loadStories();
}, 600);
// 가족이 새로 들어오거나 바뀌면: 명단 다시 받고 머리줄·피드(이름·좋아요 표시)도 다시 그림
const _membersNow = debounce(async () => {
  await loadMembers();
  renderHeader();
  if (S.tab === 'album') renderAlbum();
}, 400);
// 화면에 모르는 사람(명단에 없는 id)이 보이면 명단을 다시 받음 (백그라운드 중에 가족이 들어온 경우 등). 30초에 한 번까지
function isMemberUid(u) {
  return !!(S.members && S.members[u]);
}
let _unknownAt = 0;
function noteUnknownPeople(uids) {
  if (!S.members || !uids || !uids.some(u => u && !S.members[u])) return false;
  if (Date.now() - _unknownAt < 30000) return true;
  _unknownAt = Date.now();
  _membersNow();
  return true;
}
const _cmtTimers = {};
function onCmtPing(pid, tries = 0) {
  // 그 게시물 댓글만 다시 받기(권한 검사됨) — 개수·펼친 목록 둘 다 맞춰짐
  const post = findPost(pid);
  if (!post) return;
  clearTimeout(_cmtTimers[pid]);
  _cmtTimers[pid] = setTimeout(
    async () => {
      if ((post.post_comments || []).some(c => c._pending)) {
        if (tries < 5) onCmtPing(pid, tries + 1);
        return;
      } // 내가 올리는 중이면 끝난 뒤에
      let data = null;
      try {
        ({ data } = await DB.postComments.selectByPostId(pid));
      } catch (_) {}
      if (!data) return;
      if (post._cmtLoaded) post.post_comments = data;
      post._cmtN = data.length;
      rerenderCard(pid);
    },
    tries ? 800 : 250,
  );
}
const RT_EV = { i: 'INSERT', u: 'UPDATE', d: 'DELETE' };
const rtPayload = (p, rec) => ({ eventType: RT_EV[p.op] || 'UPDATE', new: p.op === 'd' ? {} : rec, old: rec });
const SEC_TABLES = new Set(['posts', 'post_comments', 'stories', 'story_comments', 'baby_logs', 'baby_events']);
function onFamPing(fid, p) {
  if (p.op === 'i' && SEC_TABLES.has(p.t)) secSyncRT(); // 알림함 빨간점(모든 가족)
  if (VFAM && fid === VFAM && ['messages', 'message_reactions', 'msg_votes', 'chat_reads'].includes(p.t)) {
    _vfamNow();
    return;
  } // 지금 열어 둔 다른 스페이스 방
  if (fid !== ACTIVE_FAM) {
    if (p.t === 'messages' || p.t === 'chat_reads') _overviewNow();
    return;
  } // 다른 가족: 받은함 요약만
  switch (p.t) {
    case 'messages':
      return _msgSyncNow();
    case 'chat_rooms':
      return _roomsNow();
    case 'chat_consents':
      return _consentsNow();
    case 'chat_room_members':
      return _roomMembersNow();
    case 'chat_reads':
      if (VFAM) return;
      if (p.room && p.uid) {
        (S.reads[p.room] ||= {})[p.uid] = p.rid;
        if (personOf(p.uid) !== S.me?.phone) renderChat();
        return;
      } // 내 읽음은 화면을 안 바꾸니 재렌더 생략
      return _readsNow(); // 1:1 방은 방 이름(전화번호)을 신호에 안 실어서 다시 받음
    case 'message_reactions':
      return _rxNow();
    case 'msg_votes':
      if (VFAM) return;
      return applyMsgVoteRT(rtPayload(p, { message_id: p.mid, user_id: p.uid, option_id: p.oid }));
    case 'posts':
    case 'post_photos':
      return reloadPosts();
    case 'post_likes':
      return applyLikeRT(rtPayload(p, { post_id: p.pid, user_id: p.uid }));
    case 'post_votes':
      return applyVoteRT(rtPayload(p, { post_id: p.pid, user_id: p.uid, option_id: p.oid }));
    case 'post_comments':
      return onCmtPing(p.pid);
    case 'stories':
      return _storiesNow();
    case 'story_likes':
    case 'story_comments':
      return _storyMetaNow();
    case 'baby_logs':
      return reloadLogs();
    case 'feed_timers':
      return btPull();
    case 'baby_events':
      return reloadEvents();
    case 'members':
      return _membersNow();
  }
}
function onFamRejoin(fid) {
  // 연결이 끊긴 동안 놓쳤을 수 있는 것 다시 받기
  if (fid !== ACTIVE_FAM) {
    _overviewNow();
    return;
  }
  _msgSyncNow();
  _readsNow();
  _rxNow();
  reloadPosts();
  reloadLogs();
  reloadEvents();
  _storiesNow();
  secSyncRT();
  _membersNow(); // 끊긴 동안 들어온 가족도
}
function famTrack(meta) {
  Object.values(FAM_CH).forEach(ch => {
    try {
      ch.track(meta);
    } catch (_) {}
  });
}

/* 앱을 내리면 실시간 연결을 끊고, 다시 열면 붙음 → 동시접속·배터리·데이터를 아낌.
   잠깐 사진을 고르거나 다른 앱을 보고 오는 동안은 그대로 둠. 아이폰은 곧 앱을 멈추므로 빨리 끊음.
   알림은 푸시로 오므로 상관없음. PC 앱은 이 연결로 알림을 띄우므로 끊지 않음. */
const RT = { off: false, t: null, q: Promise.resolve(), slept: new Set() };
function rtSleep() {
  RT.t = null;
  if (!document.hidden || RT.off || !Object.keys(FAM_CH).length) return;
  RT.off = true;
  Object.keys(FAM_CH).forEach(f => {
    RT.slept.add(f);
    delete FAM_CH[f];
  });
  RT.q = Promise.resolve(DB.realtime.sleep()).catch(() => {});
}
async function rtWake() {
  clearTimeout(RT.t);
  RT.t = null;
  if (!RT.off) return;
  await RT.q; // 나가는 중이면 다 나간 뒤에
  if (document.hidden || !RT.off || !S.me) return;
  RT.off = false;
  joinFamChannels();
}
document.addEventListener('visibilitychange', () => {
  if (window.giaDesktop) return;
  if (!document.hidden) return void rtWake();
  clearTimeout(RT.t);
  RT.t = setTimeout(rtSleep, isNative() && window.Capacitor.getPlatform() === 'ios' ? 3000 : 20000);
});

function subscribe() {
  joinFamChannels(); // 실시간은 가족 채널 신호로 (v367) — 예전 postgres_changes 구독은 없앰
}
async function touchSeen() {
  try {
    await DB.rpc.touchSeen();
  } catch (_) {}
}
function bootDone() {
  clearTimeout(BOOT_TIMER);
  const f = document.getElementById('bootFail');
  if (f && !BOOT_HARD_FAIL) f.remove();
}
