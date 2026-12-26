/* 채팅 방: 목록·열기·초대·정보 */
// (← 00-core.js)
let _typingAt = 0;
// (← 00-core.js)
let _chatFocusN = 0;
// (← 00-core.js)
const RX = ['❤️', '😂', '😮', '🥹', '😢', '👍'];
// (← 00-core.js)
const NEWMSG_SVG = '<svg class="i" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/></svg>';
// (← 00-core.js)
const INFO_SVG = '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5v.01"/></svg>';
// (← 00-core.js)
let _chatSig = null,
  _chatRev = 0,
  _chatForce = 0,
  _chatKeep = 0,
  _chatKeepDone = 0;
// (← 00-core.js)
/* ----- 답장 (인스타처럼 말풍선 옆으로 밀기) ----- */
let replyTo = null;
// (← 00-core.js)
let pendStk = [];

function openChatPollVoters(mid) {
  const m = S.allMsgs.find(x => x.id === mid);
  if (!m || !m.poll) return;
  return reactPollVoters('m' + mid, m.poll, m.msg_votes || []);
}

function sameEdit(a, b) {
  return GiaReact.chatData.sameEdit(a, b);
}

function fetchOlderMsgs(room, n, untilId) {
  return CHAT_SYNC().fetchOlder(room, n, untilId);
}

function renderInbox() {
  {
    const model = withHome(home => {
      const m = inboxModel();
      if (!home) return m;
      const HF = ACTIVE_FAM,
        sp = String((S.spaces || []).find(s => s.family_id === HF)?.baby_name || ''); /* 내 가족 방: 누르면 그 방을 내 가족 기준으로 엶 */
      const fix = r => (r.fam ? r : { ...r, fam: HF, space: sp });
      return { ...m, rows: m.rows.map(fix), reqs: (m.reqs || []).map(fix) };
    });
    const invs = (S.roomInv || []).map(v => ({
      room: v.room,
      fam: v.family_id,
      space: String(v.space_name || '가족'),
      req: true,
      unread: 0,
      badge: { grp: true, text: '👨‍👩‍👧' },
      name: v.room_name || '단체 대화방',
      tag: { gc: '', text: String(v.space_name || '가족') + '네' },
      preview: `${v.by_name || '가족'}님이 대화방에 초대했어요`,
      ago: v.created_at ? shortAgo(v.created_at) : '',
    }));
    if (invs.length && (S.inboxFilter || 'all') === 'all') {
      model.reqs = invs.concat(model.reqs || []);
      model.empty = '';
    }
    {
      const ai = aiRowModel(),
        f = S.inboxFilter || 'all';
      if (ai && (f === 'all' || (f === 'unread' && ai.unread))) {
        model.ai = ai;
        model.empty = '';
      }
      aiPeek();
    } // 나모: 맨 위 고정
    renderInboxTabs();
    const el = $('#inbox'),
      sig = JSON.stringify(model).replace(/[?&]token=[^"&]*/g, '');
    if (el._sig === sig) return;
    el._sig = sig;
    GiaReact.live(el, 'inbox', { get: () => model }, chatActions);
    return;
  }
}
function renderInboxTabs() {
  if (S.chatView === 'inbox') reactChatHead();
  return;
}

/* ── 다른 스페이스 방을 내 스페이스를 유지한 채, 기존 방 화면 그대로 열기 ──
   sb 헤더를 뷰 가족(VFAM)으로 라우팅하고 S 데이터만 잠깐 그 가족 것으로 바꿔
   openRoom()을 그대로 재사용 → 입력창·첨부·스티커·전송·키보드 전부 동일. 뒤로가기 시 복구. */
/* 기본 방(가족·친가·외가) 나가기 — 어느 스페이스 것이든 그 스페이스 기준으로 (다시 들어오려면 방에 있는 사람이 초대) */
function presetRoomLeave(fam, room) {
  const q = room === 'family' ? sb.rpc('family_room_leave') : sb.rpc('side_room_set', { p_room: room, p_out: true });
  return q.setHeader('x-family-id', fam);
}
/* 다른 스페이스의 대화방을 길게 누름: 우리 가족 방과 똑같이 '대화방 정보' 창이 뜨고, 거기서 지우기·삭제·나가기 (그 스페이스로 옮겨 가지 않음) */
function xRoomMenu(r) {
  const { fam, room, space } = r,
    dm = room.startsWith('dm:'),
    grp = room.startsWith('r:'),
    preset = !dm && !grp,
    sp = space ? `${space}네` : '',
    nm = r.name || '대화방',
    me = S.me;
  const gone = async msg => {
    // 목록에서 빼고 새로 받기
    if (fam === homeFam() && HOMEB) {
      if (dm) HOMEB.cleared[room] = new Date().toISOString();
      else delete HOMEB.rooms[room];
    }
    S.overview = (S.overview || []).filter(o => !(o.family_id === fam && o.room === room));
    closeModal();
    toast(msg);
    const ib = $('#inbox');
    if (ib) ib._sig = null;
    renderInbox();
    try {
      await loadOverview();
      if (!VFAM) loadHomeBundle();
      renderInbox();
    } catch (_) {}
  };
  const clear = async msg => {
    const { error } = await sb.rpc('clear_chat', { p_room: room }).setHeader('x-family-id', fam);
    if (error) return toast(error.message);
    if (dm) return gone(msg);
    if (fam === homeFam() && HOMEB) HOMEB.cleared[room] = new Date().toISOString();
    closeModal();
    toast(msg);
    try {
      await loadOverview();
      renderInbox();
    } catch (_) {}
  };
  const av = r.avatar && r.avatar.dm;
  return openReactSheet(
    'roomInfo',
    {
      key: fam + room + Date.now(),
      avatar: r.avatar || null,
      badge: r.badge || { text: nm.slice(0, 1) },
      title: nm,
      sub: [dm ? '1:1 메시지' : grp ? '단체방' : '가족 대화방', sp].filter(Boolean).join(' · '),
      canName: false,
      preset,
      roomName: '',
      defName: nm,
      members:
        dm && me
          ? [
              { uid: (av && av.uid) || 'x', name: nm, url: (av && av.url) || (r.badge && r.badge.img) || '' },
              { ...personM(MY_UID || me.user_id), uid: MY_UID || me.user_id, me: true },
            ]
          : [],
      canAdd: false,
      canDelete: dm,
      canLeave: !dm,
      notes: { leaveRejoin: preset },
    },
    {
      profile: null,
      clear: async () => {
        if (await ask('이 대화방의 지금까지 기록을 내 화면에서 지울까요?\n다른 사람에게는 그대로 보여요.', { ok: '지우기', bad: true }))
          clear('대화 기록을 지웠어요');
      },
      del: async () => {
        if (await ask('이 대화를 삭제할까요?\n내 목록에서 사라지고, 상대방에게는 그대로 남아요.', { ok: '삭제', bad: true }))
          clear('대화를 삭제했어요');
      },
      leave: async () => {
        if (
          !(await ask(
            preset
              ? `'${nm}'에서 나갈까요?\n메시지와 알림을 받지 않게 돼요. 다시 들어오려면 방에 있는 가족이 초대해줘야 해요.`
              : '이 단체방에서 나갈까요?',
            { ok: '나가기', bad: true },
          ))
        )
          return;
        const { error } = grp ? await DB.rpc.leaveRoom({ p_room: room }) : await presetRoomLeave(fam, room);
        if (error) return toast(error.message);
        gone('대화방에서 나왔어요');
      },
    },
  );
}
async function openXRoom(fam, room, space) {
  const inv = (S.roomInv || []).find(x => x.family_id === fam && x.room === room);
  if (inv) return answerRoomInvite(inv); /* 아직 수락 안 한 초대 */
  if (!fam || fam === ACTIVE_FAM) {
    setTab('chat');
    openRoom(room);
    return;
  }
  if (!XSAVE)
    XSAVE = {
      me: S.me,
      members: S.members,
      allMsgs: S.allMsgs,
      rooms: S.rooms,
      rx: S.rx,
      reads: S.reads,
      cleared: S.cleared,
      room: S.room,
      phoneOf: S.phoneOf,
      memByPhone: S.memByPhone,
      consents: S.consents,
      famOut: S.famOut,
      sideOut: S.sideOut,
      roomSpace: S.roomSpace,
      roomMore: S.roomMore,
      msgCursor: S.msgCursor,
      readsReady: S.readsReady,
    };
  VFAM = fam;
  if (matchMedia('(max-width:900px)').matches)
    try {
      history.pushState({ gia: 'xroom' }, '');
    } catch (e) {} // 하드웨어 back 대응(openRoom은 chatView가 이미 room이라 push 건너뜀)
  S.room = room;
  S.chatView = 'room'; // 인박스 뒤집힘 방지: 바로 방 모드로
  setTab('chat');
  const box = $('#chat');
  if (box) {
    box._sig = null;
    _chatSig = null;
    GiaReact.live(box, 'chatRoom', { get: () => ({ loading: true }) }, chatActions);
  }
  try {
    S.cleared = {};
    await loadMembers(); // S.members, S.me 를 그 가족 것으로
    await loadMessages(); // 내부에서 reads/reactions/rooms/votes/overview/서명/렌더까지 처리
  } catch (e) {
    toast('불러오지 못했어요');
    restoreVFAM();
    renderChatAll();
    return;
  }
  if (VFAM !== fam) return; // 그새 뒤로가기로 닫힘
  openRoom(room);
}
function openRoom(room) {
  if (typeof room !== 'string' || !room) return;
  if (
    !isGod() &&
    ((room === 'family' && S.famOut && !inFamily()) ||
      (S.sideOut && ((room === 'paternal' && !canSeeSideRoom('P')) || (room === 'maternal' && !canSeeSideRoom('M')))))
  ) {
    toast('참여하고 있지 않은 대화방이에요');
    if (VFAM) {
      restoreVFAM();
      S.chatView = 'inbox';
      renderChatAll();
    }
    return;
  }
  if (S.chatView !== 'room' && matchMedia('(max-width:900px)').matches)
    try {
      history.pushState({ gia: 'room' }, '');
    } catch (e) {}
  S.room = room;
  S.chatView = 'room';
  S.chatLimit = 60;
  replyTo = null;
  pendImgs = [];
  pendStk = [];
  renderPendBar?.();
  updateSend?.();
  stkSet(false);
  pickRoomMsgs();
  stkPreload();
  S._chatPh = room === 'family' ? '가족에게 메시지...' : `${roomName(room)}에게 메시지...`;
  renderChatInput();
  renderChatAll(true);
  clearSeenNotis();
}

/* ----- 대화상대 초대 / 내보내기 ----- */
function canKick(room) {
  if (room === 'family') return isParent();
  const c = S.members[S.rooms[room]?.created_by];
  return isParent() || (!!c && c.phone === S.me.phone);
}

function kickable(room, m) {
  return m.phone !== S.me.phone && canKick(room) && (room !== 'family' || m.role !== 'parent');
}

function inviteToRoom(room) {
  if (room.startsWith('dm:')) {
    const p = roomPeer(room);
    return openNewChat(p ? [p.phone] : []);
  }
  if (room === 'family') {
    const out = [...famOut()];
    return openReactSheet(
      'roomInvite',
      { key: 'fam', mode: 'family', people: out.map(p => pickPerson(p, false)).filter(Boolean) },
      {
        go: async ps => {
          const { error } = await DB.rpc.familyRoomAdd({ p_phones: ps });
          if (error) {
            toast(error.message);
            return false;
          }
          await loadRooms();
          renderChatAll();
          closeModal();
          toast(`${ps.length}명을 초대했어요`);
          return true;
        },
      },
    );
  }
  if (room === 'paternal' || room === 'maternal') {
    // 나간 가족만 다시 초대 (나머지는 자동으로 들어와 있음)
    const s = room === 'paternal' ? 'P' : 'M',
      ps = [
        ...new Set(
          Object.values(S.members)
            .filter(m => isCloseFam(m) && (m.role === 'parent' || m.side === 'B' || m.side === s) && sideLeft(s, m.phone))
            .map(m => m.phone),
        ),
      ];
    return openReactSheet(
      'roomInvite',
      { key: room, mode: 'family', people: ps.map(p => pickPerson(p, false)).filter(Boolean), title: roomName(room) + ' 초대' },
      {
        go: async xs => {
          const { error } = await DB.rpc.sideRoomAdd({ p_room: room, p_phones: xs });
          if (error) {
            toast(error.message);
            return false;
          }
          await loadRooms();
          renderChatAll();
          closeModal();
          toast(`${xs.length}명을 초대했어요`);
          return true;
        },
      },
    );
  }
  if (!room.startsWith('r:')) return;
  return openReactSheet(
    'roomInvite',
    { key: room, mode: 'room', roomName: roomName(room), people: pickPeople(roomPhones(room)) },
    {
      go: async ps => {
        const { error } = await DB.rpc.addRoomMembers({ p_room: room, p_phones: ps });
        if (error) {
          toast(error.message);
          return false;
        }
        await loadRooms();
        renderChatAll();
        closeModal();
        toast(`${ps.length}명을 초대했어요`);
        return true;
      },
    },
  );
}
/* ----- 대화방 정보: 멤버·추가·이름·삭제·나가기 ----- */
function openRoomInfo(room) {
  const fam = room === 'family',
    dm = room.startsWith('dm:'),
    grp = room.startsWith('r:');
  const preset = fam || room === 'paternal' || room === 'maternal'; // 기본방
  const canName = grp || (preset && isParent()); // 단체방은 참여자, 기본방은 엄마·아빠
  const defNm = fam ? '가족 대화방' : room === 'paternal' ? '친가 대화방' : room === 'maternal' ? '외가 대화방' : roomName(room);
  const members = roomPhones(room).map(personByPhone).filter(Boolean);
  const canReinvite = members.some(mm => mm.phone !== S.me.phone && (!fam || mm.role === 'parent')); // 내가 나간 뒤 나를 다시 불러줄 사람이 남는지
  {
    const clear = async msg => {
      const { error } = await DB.rpc.clearChat({ p_room: room });
      if (error) return toast(error.message);
      S.cleared[room] = new Date().toISOString();
      S.chatView = 'inbox';
      pickRoomMsgs();
      renderChatAll();
      closeModal();
      toast(msg);
    };
    return openReactSheet(
      'roomInfo',
      {
        key: room + Date.now(),
        avatar: roomAvModel(room),
        title: roomName(room),
        sub: fam
          ? '가족 모두'
          : room === 'paternal'
            ? `친가 · ${members.length}명`
            : room === 'maternal'
              ? `외가 · ${members.length}명`
              : dm
                ? '1:1 메시지'
                : `단체방 · ${members.length}명`,
        canName,
        preset,
        roomName: S.rooms[room]?.name || '',
        defName: defNm,
        members: members.map(mm => ({
          ...personM(mm.user_id),
          phone: mm.phone,
          me: mm.phone === S.me.phone,
          online: isOnline(mm.phone),
          kick: (grp || fam) && kickable(room, mm),
        })),
        canAdd: grp || dm || (fam ? isParent() : preset),
        canDelete: dm,
        canLeave: grp || preset,
        notes: { famOnlyParents: fam && !isParent(), kickRule: grp && !canKick(room), leaveRejoin: preset, parentManage: fam && realParent() },
      },
      {
        profile: u => openProfile(u),
        kick: async ph => {
          const nm = personByPhone(ph)?.nickname || '가족';
          if (!(await ask(`${nm}님을 이 대화방에서 내보낼까요?`, { ok: '내보내기', bad: true }))) return;
          const { error } = fam ? await DB.rpc.familyRoomRemove({ p_phone: ph }) : await DB.rpc.removeRoomMember({ p_room: room, p_phone: ph });
          if (error) return toast(error.message);
          await loadRooms();
          renderChatAll();
          toast(`${nm}님을 내보냈어요`);
          openRoomInfo(room);
        },
        rename: async name => {
          const { error } = await DB.rpc.renameRoom({ p_room: room, p_name: name });
          if (error) return toast(error.message);
          await loadRooms();
          renderChatAll();
          closeModal();
          toast('방 이름을 바꿨어요');
        },
        add: () => inviteToRoom(room),
        clear: async () => {
          if (await ask('이 대화방의 지금까지 기록을 내 화면에서 지울까요?\n다른 사람에게는 그대로 보여요.', { ok: '지우기', bad: true }))
            clear('대화 기록을 지웠어요');
        },
        del: async () => {
          if (await ask('이 대화를 삭제할까요?\n내 목록에서 사라지고, 상대방에게는 그대로 남아요.', { ok: '삭제', bad: true }))
            clear('대화를 삭제했어요');
        },
        leave: async () => {
          if (
            !(await ask(
              preset
                ? `'${roomName(room)}'에서 나갈까요?\n메시지와 알림을 받지 않게 돼요. ${canReinvite ? '다시 들어오려면 방에 있는 가족이 초대해줘야 해요.' : '⚠️ 지금 나가면 다시 초대해 줄 사람이 없어요.'}`
                : '이 단체방에서 나갈까요?',
              { ok: '나가기', bad: true },
            ))
          )
            return;
          const { error } = fam
            ? await DB.rpc.familyRoomLeave()
            : preset
              ? await DB.rpc.sideRoomSet({ p_room: room, p_out: true })
              : await DB.rpc.leaveRoom({ p_room: room });
          if (error) return toast(error.message);
          if (preset) {
            S.allMsgs = S.allMsgs.filter(mm => (mm.room || 'family') !== room);
            if (VFAM) restoreVFAM();
            await loadRooms();
            await loadOverview();
            msgStoreSave();
          }
          delete S.rooms[room];
          S.room = 'family';
          S.chatView = 'inbox';
          renderChatAll();
          closeModal();
          toast('대화방에서 나왔어요');
        },
      },
    );
  }
}

async function loadOlderChat() {
  // '이전 메시지 보기' → 폰에 있는 것부터 더 보여주고, 다 보여줬으면 서버에서 그 방의 이전 메시지를 받아옴
  const room = S.room,
    LIMIT = S.chatLimit || 60;
  if (S.msgs.length <= LIMIT && roomMayHaveOlder(room)) await fetchOlderMsgs(room, 60);
  if (S.room !== room) return;
  S.chatLimit = LIMIT + 60;
  _chatKeep++;
  renderChat();
  return;
}

/* ===== React 채팅용 화면 모델 (renderChat·bubbleHTML·renderInbox와 같은 내용을 데이터로) ===== */

// 답장 인용을 눌렀는데 원본이 아직 안 보이면: 폰에 없으면 서버에서 그 구간을 받아오고, 보이도록 범위를 넓힘
async function jumpLoadMsg(id) {
  const room = S.room;
  if (!S.msgs.some(m => m.id === id)) {
    const oldest = (S.msgs[0] || {}).id;
    if (!oldest || id >= oldest || !roomMayHaveOlder(room)) return false;
    await fetchOlderMsgs(room, 0, id);
    if (S.room !== room || !S.msgs.some(m => m.id === id)) return false;
  }
  const idx = S.msgs.findIndex(m => m.id === id),
    need = S.msgs.length - idx + 10;
  if (need > (S.chatLimit || 60)) {
    S.chatLimit = need;
    _chatKeep++;
  }
  renderChat();
  return true;
}
