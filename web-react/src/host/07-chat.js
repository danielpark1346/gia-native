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
let _chatSig = null, _chatRev = 0, _chatForce = 0, _chatKeep = 0, _chatKeepDone = 0;
// (← 00-core.js)
/* ----- 답장 (인스타처럼 말풍선 옆으로 밀기) ----- */
let replyTo = null;
// (← 00-core.js)
let pendStk = [];



function openChatPollVoters(mid) {
  const m = S.allMsgs.find(x => x.id === mid);if (!m || !m.poll) return;
  return reactPollVoters('m' + mid, m.poll, m.msg_votes || []);
}










function sameEdit(a, b) { return GiaReact.chatData.sameEdit(a, b); }

function fetchOlderMsgs(room, n, untilId) { return CHAT_SYNC().fetchOlder(room, n, untilId); }






function renderInbox() {
  {
    const model = withHome(home => { const m = inboxModel(); if (!home) return m;
      const HF = ACTIVE_FAM, sp = String((S.spaces || []).find(s => s.family_id === HF)?.baby_name || '');   /* 내 가족 방: 누르면 그 방을 내 가족 기준으로 엶 */
      const fix = r => r.fam ? r : { ...r, fam: HF, space: sp }; return { ...m, rows: m.rows.map(fix), reqs: (m.reqs || []).map(fix) }; });
    const invs = (S.roomInv || []).map(v => ({ room: v.room, fam: v.family_id, space: String(v.space_name || '가족'), req: true, unread: 0, badge: { grp: true, text: '👨‍👩‍👧' },
      name: v.room_name || '단체 대화방', tag: { gc: '', text: String(v.space_name || '가족') + '네' }, preview: `${v.by_name || '가족'}님이 대화방에 초대했어요`, ago: v.created_at ? shortAgo(v.created_at) : '' }));
    if (invs.length && (S.inboxFilter || 'all') === 'all') { model.reqs = invs.concat(model.reqs || []); model.empty = ''; }
    { const ai = aiRowModel(), f = S.inboxFilter || 'all'; if (ai && (f === 'all' || (f === 'unread' && ai.unread))) { model.ai = ai; model.empty = ''; } aiPeek(); }   // 나모: 맨 위 고정
    renderInboxTabs();
    const el = $('#inbox'), sig = JSON.stringify(model).replace(/[?&]token=[^"&]*/g, '');
    if (el._sig === sig) return; el._sig = sig;
    GiaReact.live(el, 'inbox', { get: () => (model) }, chatActions);
    return;
  }
}
function renderInboxTabs() {
  if (S.chatView === 'inbox') reactChatHead();return;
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
  const { fam, room, space } = r, dm = room.startsWith('dm:'), grp = room.startsWith('r:'), preset = !dm && !grp, sp = space ? `${space}네` : '', nm = r.name || '대화방', me = S.me;
  const gone = async msg => {   // 목록에서 빼고 새로 받기
    if (fam === homeFam() && HOMEB) { if (dm) HOMEB.cleared[room] = new Date().toISOString(); else delete HOMEB.rooms[room]; }
    S.overview = (S.overview || []).filter(o => !(o.family_id === fam && o.room === room)); closeModal(); toast(msg);
    const ib = $('#inbox'); if (ib) ib._sig = null; renderInbox();
    try { await loadOverview(); if (!VFAM) loadHomeBundle(); renderInbox(); } catch (_) {} };
  const clear = async msg => { const { error } = await sb.rpc('clear_chat', { p_room: room }).setHeader('x-family-id', fam); if (error) return toast(error.message);
    if (dm) return gone(msg); if (fam === homeFam() && HOMEB) HOMEB.cleared[room] = new Date().toISOString(); closeModal(); toast(msg); try { await loadOverview(); renderInbox(); } catch (_) {} };
  const av = r.avatar && r.avatar.dm;
  return openReactSheet('roomInfo', { key: fam + room + Date.now(), avatar: r.avatar || null, badge: r.badge || { text: nm.slice(0, 1) }, title: nm, sub: [dm ? '1:1 메시지' : grp ? '단체방' : '가족 대화방', sp].filter(Boolean).join(' · '),
    canName: false, preset, roomName: '', defName: nm, members: dm && me ? [{ uid: (av && av.uid) || 'x', name: nm, url: (av && av.url) || (r.badge && r.badge.img) || '' }, { ...personM(MY_UID || me.user_id), uid: MY_UID || me.user_id, me: true }] : [],
    canAdd: false, canDelete: dm, canLeave: !dm, notes: { leaveRejoin: preset } }, {
    profile: null,
    clear: async () => { if (await ask('이 대화방의 지금까지 기록을 내 화면에서 지울까요?\n다른 사람에게는 그대로 보여요.', { ok: '지우기', bad: true })) clear('대화 기록을 지웠어요'); },
    del: async () => { if (await ask('이 대화를 삭제할까요?\n내 목록에서 사라지고, 상대방에게는 그대로 남아요.', { ok: '삭제', bad: true })) clear('대화를 삭제했어요'); },
    leave: async () => { if (!await ask(preset ? `'${nm}'에서 나갈까요?\n메시지와 알림을 받지 않게 돼요. 다시 들어오려면 방에 있는 가족이 초대해줘야 해요.` : '이 단체방에서 나갈까요?', { ok: '나가기', bad: true })) return;
      const { error } = grp ? await DB.rpc.leaveRoom({ p_room: room }) : await presetRoomLeave(fam, room); if (error) return toast(error.message); gone('대화방에서 나왔어요'); } });
}
async function openXRoom(fam, room, space) {
  const inv = (S.roomInv || []).find(x => x.family_id === fam && x.room === room); if (inv) return answerRoomInvite(inv);   /* 아직 수락 안 한 초대 */
  if (!fam || fam === ACTIVE_FAM) { setTab('chat'); openRoom(room); return; }
  if (!XSAVE) XSAVE = { me: S.me, members: S.members, allMsgs: S.allMsgs, rooms: S.rooms, rx: S.rx, reads: S.reads, cleared: S.cleared, room: S.room,
    phoneOf: S.phoneOf, memByPhone: S.memByPhone, consents: S.consents, famOut: S.famOut, sideOut: S.sideOut, roomSpace: S.roomSpace, roomMore: S.roomMore, msgCursor: S.msgCursor, readsReady: S.readsReady };
  VFAM = fam;
  if (matchMedia('(max-width:900px)').matches) try { history.pushState({ gia: 'xroom' }, ''); } catch (e) {}   // 하드웨어 back 대응(openRoom은 chatView가 이미 room이라 push 건너뜀)
  S.room = room; S.chatView = 'room';   // 인박스 뒤집힘 방지: 바로 방 모드로
  setTab('chat');
  const box = $('#chat'); if (box) {
  box._sig = null;_chatSig = null;GiaReact.live(box, 'chatRoom', { get: () => ({ loading: true }) }, chatActions);
}
  try {
    S.cleared = {};
    await loadMembers();      // S.members, S.me 를 그 가족 것으로
    await loadMessages();     // 내부에서 reads/reactions/rooms/votes/overview/서명/렌더까지 처리
  } catch (e) { toast('불러오지 못했어요'); restoreVFAM(); renderChatAll(); return; }
  if (VFAM !== fam) return;   // 그새 뒤로가기로 닫힘
  openRoom(room);
}
function openRoom(room) {
  if (typeof room !== 'string' || !room) return;
  if ((room === 'family' && S.famOut && !inFamily()) || (S.sideOut && ((room === 'paternal' && !canSeeSideRoom('P')) || (room === 'maternal' && !canSeeSideRoom('M'))))) { toast('참여하고 있지 않은 대화방이에요'); if (VFAM) { restoreVFAM(); S.chatView = 'inbox'; renderChatAll(); } return; }
  if (S.chatView !== 'room' && matchMedia('(max-width:900px)').matches) try { history.pushState({ gia: 'room' }, ''); } catch (e) {}
  S.room = room;S.chatView = 'room';S.chatLimit = 60;replyTo = null;pendImgs = [];pendStk = [];renderPendBar?.();updateSend?.();stkSet(false);pickRoomMsgs();stkPreload();
  S._chatPh = room === 'family' ? '가족에게 메시지...' : `${roomName(room)}에게 메시지...`;
  renderChatInput();
  renderChatAll(true);clearSeenNotis();
}


/* ----- 대화상대 초대 / 내보내기 ----- */
function canKick(room) { if (room === 'family') return isParent(); const c = S.members[S.rooms[room]?.created_by]; return isParent() || (!!c && c.phone === S.me.phone); }

function kickable(room, m) {
    return m.phone !== S.me.phone && canKick(room) && (room !== 'family' || m.role !== 'parent');
}

function inviteToRoom(room) {
  if (room.startsWith('dm:')) { const p = roomPeer(room); return openNewChat(p ? [p.phone] : []); }
  if (room === 'family') {
    const out = [...famOut()];
    return openReactSheet('roomInvite', { key: 'fam', mode: 'family', people: out.map(p => pickPerson(p, false)).filter(Boolean) }, {
      go: async ps => { const { error } = await DB.rpc.familyRoomAdd({ p_phones: ps }); if (error) { toast(error.message); return false; }
        await loadRooms(); renderChatAll(); closeModal(); toast(`${ps.length}명을 초대했어요`); return true; } });
  }
  if (room === 'paternal' || room === 'maternal') {   // 나간 가족만 다시 초대 (나머지는 자동으로 들어와 있음)
    const s = room === 'paternal' ? 'P' : 'M', ps = [...new Set(Object.values(S.members).filter(m => isCloseFam(m) && (m.role === 'parent' || m.side === 'B' || m.side === s) && sideLeft(s, m.phone)).map(m => m.phone))];
    return openReactSheet('roomInvite', { key: room, mode: 'family', people: ps.map(p => pickPerson(p, false)).filter(Boolean), title: roomName(room) + ' 초대' }, {
      go: async xs => { const { error } = await DB.rpc.sideRoomAdd({ p_room: room, p_phones: xs }); if (error) { toast(error.message); return false; }
        await loadRooms(); renderChatAll(); closeModal(); toast(`${xs.length}명을 초대했어요`); return true; } });
  }
  if (!room.startsWith('r:')) return;
  return openReactSheet('roomInvite', { key: room, mode: 'room', roomName: roomName(room), people: pickPeople(roomPhones(room)) }, {
    go: async ps => { const { error } = await DB.rpc.addRoomMembers({ p_room: room, p_phones: ps }); if (error) { toast(error.message); return false; }
      await loadRooms(); renderChatAll(); closeModal(); toast(`${ps.length}명을 초대했어요`); return true; } });
}
/* ----- 대화방 정보: 멤버·추가·이름·삭제·나가기 ----- */
function openRoomInfo(room) {
  const fam = room === 'family', dm = room.startsWith('dm:'), grp = room.startsWith('r:');
  const preset = fam || room === 'paternal' || room === 'maternal';   // 기본방
  const canName = grp || (preset && isParent());   // 단체방은 참여자, 기본방은 엄마·아빠
  const defNm = fam ? '가족 대화방' : room === 'paternal' ? '친가 대화방' : room === 'maternal' ? '외가 대화방' : roomName(room);
  const members = roomPhones(room).map(personByPhone).filter(Boolean);
  const canReinvite = members.some(mm => mm.phone !== S.me.phone && (!fam || mm.role === 'parent'));   // 내가 나간 뒤 나를 다시 불러줄 사람이 남는지
  {
    const clear = async msg => { const { error } = await DB.rpc.clearChat({ p_room: room }); if (error) return toast(error.message);
      S.cleared[room] = new Date().toISOString(); S.chatView = 'inbox'; pickRoomMsgs(); renderChatAll(); closeModal(); toast(msg); };
    return openReactSheet('roomInfo', { key: room + Date.now(), avatar: roomAvModel(room), title: roomName(room),
      sub: fam ? '가족 모두' : room === 'paternal' ? `친가 · ${members.length}명` : room === 'maternal' ? `외가 · ${members.length}명` : dm ? '1:1 메시지' : `단체방 · ${members.length}명`,
      canName, preset, roomName: S.rooms[room]?.name || '', defName: defNm,
      members: members.map(mm => ({ ...personM(mm.user_id), phone: mm.phone, me: mm.phone === S.me.phone, online: isOnline(mm.phone), kick: (grp || fam) && kickable(room, mm) })),
      canAdd: grp || dm || (fam ? isParent() : preset), canDelete: dm, canLeave: grp || preset,
      notes: { famOnlyParents: fam && !isParent(), kickRule: grp && !canKick(room), leaveRejoin: preset, parentManage: fam && realParent() } }, {
      profile: u => openProfile(u),
      kick: async ph => { const nm = personByPhone(ph)?.nickname || '가족'; if (!await ask(`${nm}님을 이 대화방에서 내보낼까요?`, { ok: '내보내기', bad: true })) return;
        const { error } = fam ? await DB.rpc.familyRoomRemove({ p_phone: ph }) : await DB.rpc.removeRoomMember({ p_room: room, p_phone: ph }); if (error) return toast(error.message);
        await loadRooms(); renderChatAll(); toast(`${nm}님을 내보냈어요`); openRoomInfo(room); },
      rename: async name => { const { error } = await DB.rpc.renameRoom({ p_room: room, p_name: name }); if (error) return toast(error.message); await loadRooms(); renderChatAll(); closeModal(); toast('방 이름을 바꿨어요'); },
      add: () => inviteToRoom(room),
      clear: async () => { if (await ask('이 대화방의 지금까지 기록을 내 화면에서 지울까요?\n다른 사람에게는 그대로 보여요.', { ok: '지우기', bad: true })) clear('대화 기록을 지웠어요'); },
      del: async () => { if (await ask('이 대화를 삭제할까요?\n내 목록에서 사라지고, 상대방에게는 그대로 남아요.', { ok: '삭제', bad: true })) clear('대화를 삭제했어요'); },
      leave: async () => { if (!await ask(preset ? `'${roomName(room)}'에서 나갈까요?\n메시지와 알림을 받지 않게 돼요. ${canReinvite ? '다시 들어오려면 방에 있는 가족이 초대해줘야 해요.' : '⚠️ 지금 나가면 다시 초대해 줄 사람이 없어요.'}` : '이 단체방에서 나갈까요?', { ok: '나가기', bad: true })) return;
        const { error } = fam ? await DB.rpc.familyRoomLeave() : preset ? await DB.rpc.sideRoomSet({ p_room: room, p_out: true }) : await DB.rpc.leaveRoom({ p_room: room }); if (error) return toast(error.message);
        if (preset) { S.allMsgs = S.allMsgs.filter(mm => (mm.room || 'family') !== room); if (VFAM) restoreVFAM(); await loadRooms(); await loadOverview(); msgStoreSave(); }
        delete S.rooms[room]; S.room = 'family'; S.chatView = 'inbox'; renderChatAll(); closeModal(); toast('대화방에서 나왔어요'); },
    });
  }
}

async function loadOlderChat() {
  // '이전 메시지 보기' → 폰에 있는 것부터 더 보여주고, 다 보여줬으면 서버에서 그 방의 이전 메시지를 받아옴
  const room = S.room, LIMIT = S.chatLimit || 60;
  if (S.msgs.length <= LIMIT && roomMayHaveOlder(room)) await fetchOlderMsgs(room, 60);
  if (S.room !== room) return;
  S.chatLimit = LIMIT + 60;_chatKeep++;renderChat();return;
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
  const idx = S.msgs.findIndex(m => m.id === id), need = S.msgs.length - idx + 10;
  if (need > (S.chatLimit || 60)) { S.chatLimit = need; _chatKeep++; }
  renderChat(); return true;
}


function openMsgSheet(mid, focus) {
  const m = S.msgs.find(x => x.id === mid);if (!m) return;
  const mine = isMineMsg(m), text = !m.kind || m.kind === 'text';
  const { seen, unseen } = readersOf(m);
  const rx = S.rx[mid] || [];
  const myRx = rx.find(r => r.user_id === S.me.user_id)?.emoji;
  {
    const preview = text ? { kind: 'text', body: m.body } : m.kind === 'sticker' ? { kind: 'sticker', src: m.media_path ? urlOf(m.media_path) : `stickers/${String(m.body || '01').replace(/[^0-9]/g, '').padStart(2, '0')}.webp` }
      : m.kind === 'file' ? { kind: 'file', name: m.file_name || '파일', size: m.file_size ? fmtMB(m.file_size) : '' } : { kind: 'media', src: m.kind === 'image' ? urlOf(m.media_path) : urlOf(m.media_poster) };
    const fwd = canForward(m), media = (m.grp ? S.msgs.filter(x => x.grp === m.grp) : [m]).filter(x => (x.kind === 'image' || x.kind === 'video') && x.media_path);
    return openReactSheet('msgSheet', { key: mid, focus, mine, text, fwd, saveN: media.length, preview, meta: `${nameOf(m.created_by)} · ${fmtDate(dkey(m.created_at))} ${fmtTime(m.created_at)}${m.edited_at ? ' · 수정됨' : ''}`,
      emojis: RX, myRx, rx: rx.map(r => ({ ...personM(r.user_id), emoji: r.emoji })), seen: seen.map(personM), unseen: unseen.map(personM) }, {
      profile: u => openProfile(u),
      react: e => { react(mid, e); closeModal(); },
      reply: () => { startReply(mid); closeModal(); },
      save: () => { closeModal(); saveMany(media.map(x => ({ src: urlOf(x.media_path), video: x.kind === 'video', name: 'gia' }))); },
      forward: () => { closeModal(); openForward(mid); },
      copy: async () => { try { await navigator.clipboard.writeText(m.body); toast('복사했어요'); } catch { toast('복사할 수 없어요'); } closeModal(); },
      edit: () => openReactSheet('msgEdit', { key: mid, body: m.body }, { save: async body => { const edited_at = new Date().toISOString();
        const { error } = await DB.messages.updateById({ body, edited_at }, mid); if (error) return toast('수정 실패: ' + error.message);
        Object.assign(m, { body, edited_at }); renderChat(); closeModal(); toast('수정했어요'); } }),
      del: async () => { if (!await ask('이 메시지를 삭제할까요?\n모든 사람의 대화방에서 사라져요.', { ok: '삭제', bad: true })) return;
        const { error } = await DB.messages.deleteById(mid); if (error) return toast('삭제 실패: ' + error.message);
        removeUnshared([m.media_path, m.media_poster]);
        S.allMsgs = S.allMsgs.filter(x => x.id !== mid); pickRoomMsgs(); renderChat(); closeModal(); toast('삭제했어요'); },
    });
  }
}

// 전달하기 (카톡처럼): 원본 파일을 그대로 다시 씀 → 다시 올리지 않고 화질도 그대로.
// 원본 메시지를 지워도 다른 메시지가 쓰는 파일은 지우지 않음(removeUnshared/서버 paths_in_use) → 전달된 사진은 안 깨짐
const FWD_KINDS = ['text', 'image', 'video', 'file', 'sticker', 'post'];
function canForward(m) { return !VFAM && !!m && FWD_KINDS.includes(m.kind || 'text') && !(m.kind === 'text' && !m.body) && !m.poll; }
function forwardRow(m, room) {
  const k = m.kind || 'text', row = { room, body: m.body || '' }; if (k !== 'text') row.kind = k;   // 글은 보낼 때처럼 kind 없이
  if (k === 'sticker' && m.media_path) row.media_path = m.media_path;
  if (k === 'image' || k === 'video' || k === 'file' || k === 'post') Object.assign(row, { media_path: m.media_path || null, media_poster: m.media_poster || null, width: m.width || null, height: m.height || null });
  if (k === 'file') Object.assign(row, { file_name: m.file_name || null, file_size: m.file_size || null });
  if (k === 'post') row.post_id = m.post_id || null;
  if (row.media_poster == null) delete row.media_poster;
  return row;
}
function openForward(mid) {
  const m = S.allMsgs.find(x => x.id === mid) || S.msgs.find(x => x.id === mid); if (!canForward(m)) return;
  return openReactSheet('postShare', { key: 'fw' + mid, title: '어디로 전달할까요?', rows: sendTargetRows(m.room), sendSvg: SVG.send }, { send: room => forwardTo(m, room) });
}
async function forwardTo(m, room) {
  if (roGuard() || !(await reqGate(room))) return;
  closeModal();
  const { data, error } = await DB.messages.insertSingle(forwardRow(m, room));
  if (error) return toast('전달 실패: ' + (/media_not_allowed/.test(error.message) ? '이 파일은 전달할 수 없어요' : error.message));
  if (!S.allMsgs.some(x => x.id === data.id)) { S.allMsgs.push(data); await signMsgMedia([data]); pickRoomMsgs(); renderChat(); }
  toast(`${roomTitleOf(room)}(으)로 전달했어요`);
}
// 크게 보기에서 전달: 지금 보는 사진·영상 하나를 고른 방으로 (원본 파일 그대로 → 다시 안 올림, 화질 같음)
function msgFwd(m) { return m && m.media_path && (m.kind === 'image' || m.kind === 'video') ? { path: m.media_path, poster: m.media_poster || null, w: m.width || null, h: m.height || null, video: m.kind === 'video' } : null; }
function openMediaForward(f) {
  if (!f || !f.path || VFAM) return;
  return openReactSheet('postShare', { key: 'fwm' + Date.now(), title: '어디로 전달할까요?', rows: sendTargetRows(), sendSvg: SVG.send }, { send: room => forwardMediaTo(f, room) });
}
// 휴대폰에서 만든 파일(앨범 PDF)을 고른 톡방에 첨부파일로
function openFileForward(f) {
  if (!f || VFAM) return;
  return openReactSheet('postShare', { key: 'fwf' + Date.now(), title: '어느 톡방에 보낼까요?', rows: sendTargetRows(), sendSvg: SVG.send }, { send: room => fileSendTo(f, room) });
}
async function fileSendTo(f, room) {
  if (roGuard() || !(await reqGate(room))) return;
  closeModal(); const pb = progressBar('PDF 보내는 중...');
  try {
    const safe = room.startsWith('dm:') ? 'dm' : room.replace(/[^a-zA-Z0-9-]/g, '_'), path = `${S.me.user_id}/chat/${safe}/${crypto.randomUUID()}.pdf`;
    await uploadResumable(path, f, f.type || 'application/pdf', (a, t) => pb.set(`PDF 보내는 중 · ${Math.floor(a / t * 100)}%`, a / t * 100));
    const { data, error } = await DB.messages.insertSingle({ room, kind: 'file', body: '', media_path: path, file_name: f.name, file_size: f.size }); if (error) throw error;
    pb.done(); if (!S.allMsgs.some(x => x.id === data.id)) { S.allMsgs.push(data); await signMsgMedia([data]); pickRoomMsgs(); renderChat(); }
    toast(`${roomTitleOf(room)}에 PDF를 보냈어요`);
  } catch (e) { pb.done(); console.warn('file send', e); toast(/TOO_LARGE/.test(e.message || '') ? tooLargeMsg : 'PDF를 보내지 못했어요. 다시 눌러 주세요.', 4000); }
}
async function forwardMediaTo(f, room) {
  if (roGuard() || !(await reqGate(room))) return;
  closeModal();
  const row = { room, kind: f.video ? 'video' : 'image', body: '', media_path: f.path, width: f.w, height: f.h };
  if (f.video && f.poster) row.media_poster = f.poster;
  const { data, error } = await DB.messages.insertSingle(row);
  if (error) return toast('전달 실패: ' + (/media_not_allowed/.test(error.message) ? '이 파일은 전달할 수 없어요' : error.message));
  if (!S.allMsgs.some(x => x.id === data.id)) { S.allMsgs.push(data); await signMsgMedia([data]); pickRoomMsgs(); renderChat(); }
  toast(`${roomTitleOf(room)}(으)로 전달했어요`);
}
function roomTitleOf(room) { if (room.startsWith('dm:')) { const p = roomPeer(room); return p ? (p.nickname || '가족') : /(^|-)out/.test(room.slice(3)) ? '탈퇴한 회원' : '대화방'; } return roomName(room); }

function msgSnip(m) {
    return (m.kind === 'poll' || m.poll) ? ('📊 ' + (m.poll?.q || '투표')) : m.kind === 'image' ? '📷 사진' : m.kind === 'video' ? '🎬 영상' : m.kind === 'post' ? '📷 게시물' : m.kind === 'sticker' ? '😊 스티커' : m.kind === 'file' ? ('📄 ' + (m.file_name || '파일')) : m.kind === 'storyreply' ? ('💬 ' + (m.body || '스토리 답장')) : (m.body || '').slice(0, 100);
}

function startReply(id) {
  const m = S.msgs.find(x => x.id === id) || S.allMsgs.find(x => x.id === id); if (!m) return;
  replyTo = { reply_to: m.id, reply_text: msgSnip(m), reply_uid: m.created_by };
  renderReplyBar(); focusChatIn();
}
function clearReply() { replyTo = null; renderReplyBar(); }
function openChatPollCompose() {
  return openReactSheet('pollCompose', { key: 'cp' + Date.now() }, { toast,
    send: async poll => {
      if (!(await reqGate(S.room))) return false;
      const rf = replyTo ? { ...replyTo } : {}; clearReply();
      const { data, error } = await DB.messages.insertSingle({ kind: 'poll', body: '', room: S.room, poll, ...rf });
      if (error) { toast('전송 실패: ' + error.message); return false; }
      data.msg_votes = []; if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); pickRoomMsgs(); renderChat(true); }
      closeModal(); return true; } });
}
async function sendChatFiles(files, rfOverride) {
  if (roGuard()) return;
  files = (files || []).slice(0, 10); if (!files.length) return;
  if (!(S.chatView === 'room')) return;
  const room = S.room, safe = room.startsWith('dm:') ? 'dm' : room.replace(/[^a-zA-Z0-9-]/g, '_'), dir = `${S.me.user_id}/chat/${safe}`;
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
        let poster = null; if (meta.blob) { poster = `${dir}/${id}-p.jpg`; const { error: pe } = await DB.storage.upload(poster, meta.blob); if (pe) poster = null; }
        row = { room, kind: 'video', body: '', media_path: path, media_poster: poster, width: meta.w, height: meta.h, ...(i === 0 ? rf : {}) };
      } else if (f.type.startsWith('image/')) {
        const path = `${dir}/${id}.jpg`;
        const { w, h } = await uploadImage(f, path, 1600, 0.85);
        row = { room, kind: 'image', body: '', media_path: path, width: w, height: h, grp: grpId, ...(i === 0 ? rf : {}) };
      } else {
        const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
        const path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'application/octet-stream', (a, t) => pb.set(`파일 보내는 중${files.length > 1 ? ` ${i + 1}/${files.length}` : ''} · ${Math.floor(a / t * 100)}% (${fmtMB(a)} / ${fmtMB(t)})`, a / t * 100));
        row = { room, kind: 'file', body: '', media_path: path, file_name: f.name, file_size: f.size, ...(i === 0 ? rf : {}) };
      }
      const { data, error } = await DB.messages.insertSingle(row); if (error) throw error;
      await signMsgMedia([data]);
      if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); pickRoomMsgs(); renderChat(true); }
      pb.set('보냈어요 ✓', 100); pb.done();
    } catch (err) { pb.done(); toast('보내기 실패: ' + (/TOO_LARGE/.test(err.message) ? tooLargeMsg : (err.message || err)), 5000); }
  }
}

// 스티커 여러 장 올리기: 5장씩 동시에. 올린 그림은 이 휴대폰에 있는 것을 바로 보여줌(다시 받지 않음)
async function stkUpload(jobs, step) {   // jobs: [{ blob, ext, path, done(path) }]
  let n = 0, next = 0, bad = null; const total = jobs.length; if (total) step(0, total);
  await Promise.all(Array.from({ length: Math.min(5, total) }, async () => { while (next < total && !bad) { const j = jobs[next++]; try {
    const path = `${S.me.user_id}/stickers/${crypto.randomUUID()}.${j.ext}`, { error } = await DB.storage.upload2(path, j.blob, { contentType: j.blob.type, cacheControl: '31536000' }); if (error) throw error;
    j.done(path); S.urls[path] = { url: URL.createObjectURL(j.blob), exp: Date.now() + URL_REUSE }; step(++n, total); } catch (e) { bad = bad || e; } } }));
  if (bad) throw bad;
}
// 방에 들어오면 지금 쓰는 묶음의 그림을 뒤에서 미리 받아 둠 → 스티커 창이 바로 뜸
let _stkPre = '';
function stkPreload() { setTimeout(async () => { try { if (!S.me || S.chatView !== 'room') return; await loadStickerPacks(); const ps = stkPacks(), p = ps.find(x => x.id === S.stkPack) || ps[0], k = ACTIVE_FAM + ':' + (p && p.id); if (!p || _stkPre === k) return; _stkPre = k;
  p.items.slice(0, 32).forEach(x => { if (x.src && !x.src.startsWith('blob:')) { const im = new Image(); im.decoding = 'async'; im.src = x.src; } }); } catch (_) {} }, 1500); }
/* ===== 우리 가족 이모티콘 만들기 (AI) =====
   사진 3~5장 → 기준 캐릭터 → 28개를 3개씩 동시에 그림. 그리기는 여기(MK)서 돌아서 창을 닫아도 이어지고, 앱을 껐다 켜면 ＋를 눌렀을 때 이어서 함.
   사진은 그림 서버로 보내고 버림(저장 안 함). 글자는 앱이 얹으므로 문구 고치기는 무료 */
const MK = { job: null, items: [], base: null, cands: [], nCand: 0, photos: null, like: null, wait: '', who: '', regen: 0, nRegen: 0, dropped: [], err: '', busy: false, run: 0, fam: null, subs: new Set(), slow: false, nextAt: 0, lock: null, plan: 'space', to: null, cr: { me: 0, space: 0, up: 0 }, pay: null, canPay: false };
const mkEmit = () => MK.subs.forEach(f => { try { f(); } catch (_) {} });
function mkReset() { MK.items.forEach(x => x.view && URL.revokeObjectURL(x.view)); Object.assign(MK, { job: null, items: [], base: null, cands: [], nCand: 0, photos: null, like: null, wait: '', who: '', nRegen: 0, dropped: [], err: '', busy: false, plan: 'space', to: null, run: MK.run + 1, slow: false, nextAt: 0 }); mkAwake(false); }
// 그리는 동안 화면이 꺼지지 않게 (되는 기기만). 화면이 꺼지면 그리기가 멈췄다가 돌아오면 이어짐
function mkAwake(on) { try { if (on && !MK.lock && navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { MK.lock = l; l.addEventListener('release', () => { if (MK.lock === l) MK.lock = null; }); }, () => {}); else if (!on && MK.lock) { MK.lock.release().catch(() => {}); MK.lock = null; } } catch (_) {} }
const mkImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('BAD')); i.src = src; });
const mkData = async blob => { const h = new Uint8Array(await blob.slice(0, 4).arrayBuffer()), type = h[0] === 0x89 && h[1] === 0x50 ? 'image/png' : 'image/webp';   // 저장소가 파일 종류를 다르게 알려 줘도 내용대로 (아이폰에서 자른 그림은 png)
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(new Blob([blob], { type })); }); };
const mkBlob = url => { const [h, b] = url.split(','), bin = atob(b), a = new Uint8Array(bin.length); for (let i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: /image\/\w+/.exec(h)[0] }); };
let _mkFont = null;
function mkFont() {   // 이모티콘 글씨체(Jua, 무료 글꼴). 못 받으면 앱 글씨체로
  return _mkFont || (_mkFont = Promise.race([Promise.all([['ko', 'U+3131-318E,U+AC00-D7A3'], ['la', 'U+20-7E']].map(async ([n, r]) => {
    const f = new FontFace('GiaStk', `url(https://jia-family-album-me6i.netlify.app/fonts/jua-${n}.woff2)`, { unicodeRange: r }); document.fonts.add(await f.load()); })), new Promise((_, no) => setTimeout(() => no(new Error('font')), 12000))]).catch(() => { _mkFont = null; }));
}
// 그림 + 문구 → 512 정사각형 한 장
async function mkCompose(art, text) {
  await mkFont(); const im = await mkImg(art), N = 512, t = String(text || '').trim(), c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  const top = t ? 92 : 0, s = N - top; x.drawImage(im, (N - s) / 2, top, s, s);
  if (t) { let px = 96; const font = () => { x.font = `800 ${px}px GiaStk, Pretendard, sans-serif`; }; font(); while (px > 34 && x.measureText(t).width > N - 56) { px -= 3; font(); }
    x.save(); x.translate(N / 2, 66); x.rotate(-0.035); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.strokeStyle = '#fff'; x.lineWidth = Math.max(14, px * 0.26); x.strokeText(t, 0, 0); x.strokeStyle = x.fillStyle = '#3a1d0e'; x.lineWidth = 3; x.strokeText(t, 0, 0); x.fillText(t, 0, 0); x.restore(); }
  const b = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.92)); if (!b) throw new Error('BAD'); return b;
}
async function mkView(it) { const n = it.vn = (it.vn || 0) + 1; try { const b = await mkCompose(it.art, it.text); if (it.vn !== n) return; if (it.view) URL.revokeObjectURL(it.view); it.blob = b; it.view = URL.createObjectURL(b); mkEmit(); } catch (e) { console.warn('stk view', e); } }
// 그림 서버 부르기. 요청이 몰려 막히면(분당 장수 한도 등) 그때부터는 12초에 한 장씩 천천히, 실패한 건 쉬었다가 다시
const mkWait = ms => new Promise(ok => setTimeout(ok, ms));
async function mkCall(body) {
  const item = body.action === 'item' || body.action === 'sheet', run = MK.run;
  for (let k = 0; ; k++) {
    if (item) { while (run === MK.run && Date.now() < MK.nextAt) await mkWait(Math.min(1000, MK.nextAt - Date.now() + 30)); if (run !== MK.run) return { err: 'stop' }; if (MK.slow) MK.nextAt = Date.now() + 12500; }
    const t0 = Date.now(); let d = null; try { const r = await DB.rpc.stickerAiDraw(body, MK.fam); d = r && !r.error ? r.data : null; } catch (_) {}
    if (!d && item) { d = await mkLost(body.action === 'sheet' ? body.is[0] : body.i, body.action, run, 4, t0); if (run !== MK.run) return { err: 'stop' }; }   // 앱이 뒤로 갔다 와서 답을 못 받음 → 서버가 보관한 것부터 찾음
    d = d || { err: 'error', retry: true };
    if (!d.err || !d.retry || !item || k >= 4) return d;
    MK.slow = true; MK.nextAt = Math.max(MK.nextAt, Date.now() + 15000 * (k + 1));
  }
}
// 다 그렸는데 못 받은 그림 받기. 아직 그리는 중일 수 있어서 몇 번 다시 물어봄
async function mkLost(i, kind, run, n = 1, since = 0) {   // since: 이때 부탁한 뒤에 그린 것만(다시 그리기에서 예전 그림을 받지 않게)
  for (let k = 0; k < n; k++) { if (k) await mkWait(4500); if (run !== MK.run) return null; try { const r = await DB.rpc.stickerAiDraw({ action: 'lost', job: MK.job, i }, MK.fam); const d = r && !r.error ? r.data : null; if (d && d.image && (!kind || d.kind === kind) && (!since || d.age <= Date.now() - since + 3000)) return d; if (d && d.err) return null; } catch (_) {} }
  return null;
}
async function mkKeep(i, dataUrl) {   // 그린 원본을 내 저장 공간에 (껐다 켜도 이어서 하려고). 실패해도 진행
  try { const b = mkBlob(dataUrl), path = `${S.me.user_id}/stickers/ai/${crypto.randomUUID()}.webp`; const { error } = await DB.storage.upload2(path, b, { contentType: b.type, cacheControl: '31536000' }); if (!error) await DB.rpc.stickerAiPut({ p_job: MK.job, p_i: i, p_path: path }); } catch (e) { console.warn('stk keep', e); }
}
async function mkOne(it) {
  const run = MK.run, again = it.st === 'ok'; it.busy = true; it.err = ''; mkEmit();
  const d = await mkCall({ action: 'item', job: MK.job, i: it.i, base: MK.base, photo: MK.like || undefined }); if (run !== MK.run) return null;
  it.busy = false;
  if (d.image) { if (again) MK.nRegen++; it.st = 'ok'; it.art = d.image; await mkView(it); mkKeep(it.i, d.image); mkEmit(); return null; }
  const msg = GiaReact.stickerAi.stickerErr(d.err); if (!again) { it.st = 'fail'; it.err = msg; } mkEmit(); return msg;
}
// 4개짜리 한 장 자르기 → 512 그림 4장 (나눌 수 없는 칸은 null)
async function mkCut(url) {
  const im = await mkImg(url), n = im.naturalWidth, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, n, n);
  const src = x.getImageData(0, 0, n, n), a = new Uint8Array(n * n); for (let i = 0; i < a.length; i++) a[i] = src.data[i * 4 + 3];
  const { own, cells } = GiaReact.stickerAi.splitSheet(a, n);
  return cells.map((cell, k) => { if (!cell) return null; const [x0, y0, x1, y1] = cell.box, w = x1 - x0 + 1, h = y1 - y0 + 1, p = document.createElement('canvas'); p.width = w; p.height = h; const px = p.getContext('2d'), d = px.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let z = 0; z < w; z++) { const s = (y + y0) * n + z + x0; if (own[s] === k || (own[s] === -1 && a[s] && a[s] < 24)) { const i = s * 4, o = (y * w + z) * 4; d.data[o] = src.data[i]; d.data[o + 1] = src.data[i + 1]; d.data[o + 2] = src.data[i + 2]; d.data[o + 3] = src.data[i + 3]; } }
    px.putImageData(d, 0, 0); const N = 512, r = Math.min(1.25, (N - 12) / Math.max(w, h)), f = document.createElement('canvas'); f.width = f.height = N; const fx = f.getContext('2d'); fx.imageSmoothingQuality = 'high'; fx.drawImage(p, (N - w * r) / 2, (N - h * r) / 2, w * r, h * r); return f.toDataURL('image/webp', 0.95); });
}
async function mkSheet(its) {   // 4개를 한 장으로. 안 되면 하나씩
  const run = MK.run; its.forEach(x => { x.busy = true; x.err = ''; }); mkEmit();
  const d = await mkCall({ action: 'sheet', job: MK.job, is: its.map(x => x.i), base: MK.base, photo: MK.like || undefined }); if (run !== MK.run) return;
  its.forEach(x => { x.busy = false; }); if (!d.image) { if (d.err === 'busy' || d.err === 'off' || d.err === 'job') { its.forEach(x => { x.st = 'fail'; x.err = GiaReact.stickerAi.stickerErr(d.err); }); mkEmit(); return; } for (const x of its) await mkOne(x); return; }
  let cut = [null, null, null, null]; try { cut = await mkCut(d.image); } catch (e) { console.warn('stk cut', e); } if (run !== MK.run) return;
  const bad = []; for (let k = 0; k < 4; k++) { const it = its[k]; if (cut[k]) { it.st = 'ok'; it.art = cut[k]; await mkView(it); mkKeep(it.i, cut[k]); } else bad.push(it); } mkEmit();
  for (const it of bad) { try { await DB.rpc.stickerAiBad({ p_job: MK.job, p_i: it.i }); } catch (_) {} if (run !== MK.run) return; await mkOne(it); }
}
async function mkRun() {
  if (MK.going === MK.run) return; const run = MK.going = MK.run, q = MK.items.filter(x => x.st === 'todo');
  const work = async () => { while (run === MK.run && q.length) { if (q.length >= 4) await mkSheet(q.splice(0, 4)); else await mkOne(q.shift()); } };
  mkAwake(true);
  try { await Promise.all([work(), work(), work()]); } finally { if (MK.going === run) { MK.going = null; mkAwake(false); } }
  if (run !== MK.run) return; mkEmit(); if (!MK.subs.size && MK.items.some(x => x.st === 'ok')) toast('이모티콘을 다 그렸어요! 채팅 이모티콘 창의 ＋를 눌러 확인해 보세요', 6000);
}
// ── 캐릭터 고르기: 한 장에 그려 온 후보 4개를 잘라 보여주고, 고른 것을 기준으로 28개를 그림
async function mkCands(url) { let c = []; try { c = (await mkCut(url)).filter(Boolean); } catch (e) { console.warn('stk cand', e); } MK.cands = [...MK.cands, ...c]; return c.length; }
async function mkLike(url) { try { const im = await mkImg(url), r = Math.min(1, 640 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * r); c.height = Math.round(im.naturalHeight * r); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85); } catch (_) { return null; } }
async function mkAgain() {   // 후보 4개 한 번 더 → 오류 글 또는 null
  if (MK.wait || !MK.photos) return null; const run = MK.run; MK.wait = 'again'; mkEmit(); mkAwake(true);
  const d = await mkCall({ action: 'again', job: MK.job, photos: MK.photos }); if (run !== MK.run) return null; let e = null;
  if (d.cands) { MK.nCand = 2; mkKeep(-2, d.cands); await mkCands(d.cands); if (run !== MK.run) return null; } else { if (d.err === 'more') MK.nCand = 2; e = GiaReact.stickerAi.stickerErr(d.err); }
  MK.wait = ''; mkAwake(false); mkEmit(); if (!MK.subs.size) toast(e || '캐릭터를 더 그렸어요! 이모티콘 창의 ＋를 눌러 골라 주세요', 6000); return e;
}
async function mkPick(url) {   // 이 캐릭터로 28개 그리기 시작
  if (MK.wait) return null; const run = MK.run; MK.wait = 'pick'; mkEmit();
  await mkKeep(-1, url); let d = null; for (let k = 0; k < 3; k++) { d = await mkCall({ action: 'pick', job: MK.job, base: url }); if (run !== MK.run) return null; if (d.ok || !d.retry) break; await mkWait(1500); }
  MK.wait = ''; if (!d.ok) { mkEmit(); return GiaReact.stickerAi.stickerErr(d.err); }
  MK.base = url; MK.photos = null; mkEmit(); mkRun(); return null;
}
async function mkResume(j) {   // 만들던 묶음 이어서
  if (!j.base_path) {   // 캐릭터를 고르던 중이었음 (사진은 저장하지 않으므로 '다시 보기'는 못 함)
    await signUrls(j.cand_paths); const urls = await Promise.all(j.cand_paths.map(async p => { const r = await fetch(urlOf(p)); if (!r.ok) throw new Error('cand ' + r.status); return mkData(await r.blob()); }));
    if (urls.length < (j.n_cand || 1)) try { const r = await DB.rpc.stickerAiDraw({ action: 'lost', job: j.id, kind: 'cand' }, ACTIVE_FAM); const l = r && !r.error && r.data && r.data.images; if (l && l.length > urls.length) urls.splice(0, urls.length, ...l); } catch (_) {}   // 후보를 다 그렸는데 못 받은 것
    if (!urls.length) throw new Error('cand none');
    mkReset(); const run = MK.run; MK.job = j.id; MK.who = j.who || ''; MK.nCand = j.n_cand || 1; MK.items = j.items.map(x => ({ i: x.i, text: x.text, src: x.src, st: 'todo' }));
    for (const u of urls) { await mkCands(u); if (run !== MK.run) return; } mkEmit(); return;
  }
  await signUrls([j.base_path, ...j.items.map(x => x.path)].filter(Boolean)); const get = async p => { const r = await fetch(urlOf(p)); if (!r.ok) throw new Error('art ' + r.status); return mkData(await r.blob()); };
  mkReset(); MK.job = j.id; MK.who = j.who || ''; MK.nRegen = j.n_regen || 0; MK.base = await get(j.base_path);
  MK.items = j.items.map(x => ({ i: x.i, text: x.text, src: x.src, st: x.st === 'ok' && x.path ? 'ok' : 'todo', path: x.path, lost: x.st === 'ok' && !x.path })); mkEmit();
  Promise.all(MK.items.filter(x => x.st === 'ok').map(async it => { try { it.art = await get(it.path); await mkView(it); } catch (_) { it.st = 'todo'; } })).then(() => mkFind(MK.run)).then(mkRun);
}
async function mkFind(run) {   // 서버에는 다 그려져 있는데 앱이 못 받은 것 → 다시 그리지 않고 받음
  for (const it of MK.items) {
    if (!it.lost || it.st === 'ok') continue; const d = await mkLost(it.i, '', run); if (run !== MK.run) return; if (!d) continue;
    const cut = d.kind === 'sheet' ? await mkCut(d.image).catch(() => []) : [d.image]; if (run !== MK.run) return;
    for (let k = 0; k < d.is.length; k++) { const x = MK.items.find(y => y.i === d.is[k]); if (x && x.lost && x.st !== 'ok' && cut[k]) { x.st = 'ok'; x.lost = false; x.art = cut[k]; await mkView(x); mkKeep(x.i, cut[k]); } } mkEmit();
  }
}
// ── 스토어 결제(1회 이용권). 부품: cordova-plugin-purchase(새 앱 빌드에만 있음). 결제가 진짜인지는 서버(iap-verify)가 애플·구글에 물어 확인한 뒤 이용권을 줌
const PAY = { init: null, wait: null, want: '', ids: {}, pf: null, price: {} };   // ids·price: me 나만 쓰기 · space 같이 쓰기 · up 같이 쓰기로 바꾸기
const payPf = () => { try { const C = window.Capacitor; const p = C && C.isNativePlatform && C.isNativePlatform() ? C.getPlatform() : null; return p === 'ios' || p === 'android' ? p : null; } catch (_) { return null; } };
const payKind = id => Object.keys(PAY.ids).find(k => PAY.ids[k] === id);
const payDone = (r, kind) => { if (kind && PAY.want && kind !== PAY.want) return; const w = PAY.wait; PAY.wait = null; if (w) w(r); };   // 지난번에 못 끝낸 다른 상품이 뒤늦게 확인된 것이면 지금 결제는 그대로 기다림
async function payVerify(t) {   // 결제된 거래 하나 확인. 확인되면 끝내기(finish). 못 하면 끝내지 않고 둠 → 다음에 창을 열 때 다시 확인함(돈만 나가는 일 없음)
  const product = (t.products || []).map(p => p.id).find(payKind), kind = product && payKind(product); if (!kind) return;
  const tx = PAY.pf === 'ios' ? t.transactionId : (t.nativePurchase && t.nativePurchase.purchaseToken) || t.purchaseId; if (!tx) return;
  let d = null;
  for (let k = 0; k < 4; k++) { try { const r = await DB.rpc.iapVerify({ platform: PAY.pf, tx: String(tx), product }); d = r && !r.error ? r.data : null; } catch (_) {} if (d && (d.ok || !d.retry)) break; await mkWait(1500 * (k + 1)); }
  if (d && d.ok) { try { await t.finish(); } catch (_) {} if (d.status === 'paid') { MK.cr[kind] = Math.max(1, MK.cr[kind] || 0); mkEmit(); } payDone(d.status === 'paid' ? { ok: true } : { err: '이미 쓴 결제예요. 다시 눌러 주세요.' }, kind); return; }
  payDone({ err: d && d.why === 'pending' ? '결제가 아직 처리 중이에요. 끝나면 이 창을 다시 열어 주세요.' : d && d.why === 'other_user' ? '다른 계정에서 결제한 거예요. 그 계정으로 로그인해 주세요.' : '결제는 됐는데 확인이 늦어지고 있어요. 다시 결제하지 말고, 잠시 뒤 이 창을 다시 열어 주세요.' }, kind);
}
function payInit(pay) {   // pay: 서버가 준 상품 셋 { product, me: { product }, up: { product } }
  const P = window.CdvPurchase, pf = payPf(); if (!P || !P.store || !pf) return Promise.resolve(false);
  if (PAY.init) { try { P.store.update(); } catch (_) {} return PAY.init; }
  PAY.ids = { me: pay.me.product, space: pay.product, up: pay.up.product }; PAY.pf = pf; const plat = pf === 'ios' ? P.Platform.APPLE_APPSTORE : P.Platform.GOOGLE_PLAY;
  return PAY.init = (async () => { try {
    P.store.register(Object.values(PAY.ids).map(id => ({ id, type: P.ProductType.CONSUMABLE, platform: plat })));
    P.store.when().productUpdated(() => payPrice(plat)).approved(t => { payVerify(t); }).pending(() => payDone({ err: '결제가 승인을 기다리고 있어요. 승인되면 이 창을 다시 열어 주세요.' }));
    await P.store.initialize([pf === 'ios' ? { platform: plat, options: { needAppReceipt: false } } : plat]); payPrice(plat); return true;
  } catch (e) { console.warn('pay init', e); PAY.init = null; return false; } })();
}
function payPrice(plat) { for (const k in PAY.ids) try { const o = window.CdvPurchase.store.get(PAY.ids[k], plat).getOffer(), p = o && o.pricingPhases[0]; if (p && p.price && p.price !== PAY.price[k]) { PAY.price[k] = p.price; mkEmit(); } } catch (_) {} }
const payWon = (k, pay) => { const n = !pay ? 0 : k === 'space' ? pay.krw : (pay[k] || {}).krw; return PAY.price[k] || (n ? n.toLocaleString('ko-KR') + '원' : ''); };
async function payBuy(kind) {   // → { ok } | { cancel } | { err }
  if (PAY.wait) return { err: '결제가 진행 중이에요.' };
  await Promise.race([PAY.init, mkWait(8000)]); if (MK.cr[kind] > 0) return { ok: true };   // 지난번 결제가 방금 확인됨
  const P = window.CdvPurchase, plat = PAY.pf === 'ios' ? P.Platform.APPLE_APPSTORE : P.Platform.GOOGLE_PLAY, prod = P.store.get(PAY.ids[kind], plat), offer = prod && prod.getOffer();
  if (!offer) return { err: '스토어에서 상품을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.' };
  return new Promise(ok => { const tm = setTimeout(() => payDone({ err: '결제 확인이 늦어지고 있어요. 결제했다면 다시 결제하지 말고 이 창을 다시 열어 주세요.' }), 300e3); PAY.want = kind; PAY.wait = r => { clearTimeout(tm); PAY.want = ''; ok(r); };
    P.store.order(offer).then(e => { if (!e) return; payDone(Number(e.code) === P.ErrorCode.PAYMENT_CANCELLED ? { cancel: true } : { err: '결제하지 못했어요. 다시 해 주세요.' }); }, () => payDone({ err: '결제하지 못했어요. 다시 해 주세요.' })); });
}
// 가입 축하 창: 새로 만든 가족의 부모에게 한 번. 줄지 말지는 서버가 정함(sticker_gift). 다른 창이 떠 있으면 닫힐 때까지 기다림
async function stickerGift() {
  const fam = ACTIVE_FAM, k = 'gia_gift_' + fam; if (!fam || isGod() || !isParent() || LS.get(k, false)) return;
  let d = null; try { const r = await DB.rpc.stickerGift(); if (r.error) return; d = r.data; } catch (_) { return; }
  if (!d || !d.gift) return;
  for (let n = 0; RF.modal.open || document.hidden || S.tab === 'chat' && S.chatView === 'room'; n++) { if (n > 200) return; await mkWait(1500); }
  if (fam !== ACTIVE_FAM || LS.get(k, false)) return; LS.set(k, true);
  openReactSheet('stickerGift', { key: 'sg' }, { make: () => { closeModal(); setTimeout(openStickerMaker, 50); } });
}
// 이모티콘을 누가 쓸지(＋를 누르면 먼저 고름): 나만 쓰기 · 우리 스페이스와 같이 쓰기(범위) · 선물하기(한 사람 / ○○네 스페이스)
// 고른 것 to = { mode: 'me'|'space'|'gift'|'to', fam, share, uid, name }. 나만·한 사람 = 'me' 이용권, 스페이스 = 'space' 이용권
const stkNm = f => { const x = (S.spaces || []).find(y => y.family_id === f); return ((x && x.baby_name) || '우리') + '네'; };
const stkGiftFam = () => { const f = stkHere(), x = (S.spaces || []).find(y => y.family_id === f); return x && !x.is_parent ? f : ''; };
const stkHomes = () => { const sp = S.spaces || []; return [...sp.filter(x => x.is_parent), ...sp.filter(x => !x.is_parent && (x.chon ?? 99) < 99)].map(x => ({ fam: x.family_id, name: stkNm(x.family_id), mine: !!x.is_parent })); };
function stkPeople() {   // 선물할 수 있는 사람: 지금 스페이스에 같이 있는 사람(나와 차단한 사람 빼고)
  const seen = new Set([S.me.phone]), l = [];
  for (const m of Object.values(S.members || {}).sort((a, b) => (b.role === 'parent') - (a.role === 'parent') || (a.chon ?? 99) - (b.chon ?? 99))) {
    if (m.user_id === S.me.user_id || seen.has(m.phone) || (m.family_id && m.family_id !== ACTIVE_FAM) || (S.blocked && S.blocked.has(m.phone))) continue;
    seen.add(m.phone); l.push({ uid: m.user_id, name: nameOf(m.user_id), url: avUrl(m.user_id) || '', sub: CHON[m.chon ?? 99]?.n || '' }); }
  return l;
}
const stkTargets = () => ({ fam: ACTIVE_FAM, homes: stkHomes(), gifts: (S.spaces || []).filter(x => !x.is_parent).map(x => ({ fam: x.family_id, name: stkNm(x.family_id) })), people: stkPeople() });
const giftAsk = f => ask(`${stkNm(f)}에 선물할까요?\n선물하면 그 스페이스의 이모티콘이 되고, 되돌릴 수 없어요.`, { ok: '선물하기' });
const toAsk = n => ask(`${n}님에게 선물할까요?\n${n}님만 쓸 수 있고, 되돌릴 수 없어요.`, { ok: '선물하기' });
const stkToKeep = () => { try { LS.set('gia_mk_to', MK.job && MK.to ? { job: MK.job, to: MK.to } : null); } catch (_) {} };   // 앱을 껐다 켜도 고른 것이 남게
async function openStickerMaker() {
  if (roGuard()) return; if (openStickerMaker.busy) return; openStickerMaker.busy = true;
  try {
    const V = GiaReact.stickerAi, { data: st, error } = await DB.rpc.stickerAiStatus(); if (error) return toast('연결을 확인하고 다시 눌러 주세요');
    if (!st || !st.ok) return toast(st && st.why === 'member' ? V.stickerErr('member') : st && st.why === 'paid' ? '이모티콘 만들기 결제는 아직 준비 중이에요' : '준비 중인 기능이에요');
    const pf = payPf(), hasJob = !!(MK.job || st.job); MK.free = !!st.free; MK.cr = st.cr || { me: 0, space: st.credits || 0, up: 0 }; MK.gift = !!st.gift; MK.pay = st.pay || null; MK.full = !!st.full; MK.canPay = false;
    if (!st.free && st.pay) { const on = pf && st.pay[pf];
      if (on && window.CdvPurchase && st.pay.me) { payInit(st.pay); MK.canPay = true; }
      else if (!MK.cr.me && !MK.cr.space && !hasJob) return toast(!pf ? '이모티콘 만들기는 휴대폰 앱에서 할 수 있어요' : on ? '앱을 최신 버전으로 업데이트하면 만들 수 있어요' : '준비 중인 기능이에요', 4000); }
    if (MK.fam && MK.fam !== ACTIVE_FAM) mkReset(); MK.fam = ACTIVE_FAM; MK.regen = st.regen || 0;
    if (!MK.job && !MK.busy && st.job && (st.job.base_path || st.job.id)) { try { await mkResume(st.job); MK.plan = st.job.plan || 'space'; const w = LS.get('gia_mk_to', null); if (w && w.job === MK.job) MK.to = w.to; } catch (e) { mkReset(); console.warn('stk resume', e); return toast('만들던 이모티콘을 불러오지 못했어요. 연결을 확인하고 다시 눌러 주세요', 4000); } }
    if (!MK.job && !MK.busy) MK.to = null;
    openReactSheet('stickerMaker', { key: 'mk' + Date.now(), allowChild: !!st.allow_child, left: st.left, t: stkTargets() }, {
      payOk: t => ask((t.mode === 'to' || t.mode === 'gift' ? `🎁 받는 ${t.mode === 'to' ? '사람' : '곳'}: ${t.name}${t.mode === 'to' ? '님' : ' 스페이스'}\n선물은 보낸 뒤에 되돌릴 수 없어요.\n\n` : '') + '결제하기 전에 꼭 확인해 주세요.\n\n• 캐릭터가 나온 뒤에는 마음에 안 들어 취소해도 환불되지 않아요.\n• 만든 이모티콘을 빼거나 삭제하거나 선물해도 환불되지 않아요.\n• 캐릭터를 그리지 못하면 이용권을 돌려드려요.\n• 만들기 전이면 결제 후 7일 안에 환불받을 수 있어요.\n\n자세한 내용은 이용약관 제11조에 있어요.', { ok: '결제하기' }),
      state: () => MK, sub: f => { MK.subs.add(f); return () => MK.subs.delete(f); },
      photos: async fs => { const list = []; let bad = 0; for (const f of fs) { const u = URL.createObjectURL(f); try { const im = await mkImg(u), r = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * r); c.height = Math.round(im.naturalHeight * r);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); list.push({ id: crypto.randomUUID(), url: c.toDataURL('image/jpeg', 0.88) }); } catch (_) { bad++; } finally { URL.revokeObjectURL(u); } } return { list, bad }; },
      begin: async f => { if (MK.busy) return null; const run = MK.run; MK.busy = true; mkEmit(); const d = await mkCall({ action: 'begin', pick: true, consent: true, ...f }); if (run !== MK.run) return null; MK.busy = false;
        if (d.err) { mkEmit(); const e = V.stickerErr(d.err); if (!MK.subs.size) toast(e, 5000); return e; }
        MK.plan = d.plan || 'space'; if (!MK.free) { const k = f.plan === 'me' && MK.cr.me > 0 ? 'me' : 'space'; MK.cr = { ...MK.cr, [k]: Math.max(0, MK.cr[k] - 1) }; } MK.job = d.job; stkToKeep(); MK.who = f.who; MK.dropped = d.dropped || []; MK.items = d.items; MK.photos = f.photos; MK.wait = 'cut'; mkEmit(); MK.like = await mkLike(f.photos[0]); if (run !== MK.run) return null;
        MK.nCand = 1; mkKeep(-2, d.cands); const n = await mkCands(d.cands); if (run !== MK.run) return null; MK.wait = ''; if (!n) await mkAgain(); mkEmit(); if (!MK.subs.size) toast('캐릭터가 나왔어요! 이모티콘 창의 ＋를 눌러 골라 주세요', 6000); return null; },
      pick: url => mkPick(url), again: () => mkAgain(),
      candBad: async () => { let back = false; try { const r = await DB.rpc.stickerAiCandBad({ p_job: MK.job }); back = !!r.data; } catch (_) {} mkReset(); closeModal(); toast(back ? '이용권을 돌려드렸어요. 다른 사진으로 다시 해 주세요' : '다른 사진으로 다시 해 주세요', 5000); },
      agree: async () => { const k = 'gia_mk_ok_' + S.me.user_id; if (LS.get(k, false)) return true; if (!await ask('고른 사진을 OpenAI(미국)로 보내 그림을 그려요.\nGia에는 사진을 저장하지 않아요. OpenAI에는 안전 점검용으로 최대 30일 남을 수 있어요.\n\n사진 속 본인의 허락을 받았고, 이렇게 하는 데 동의하시나요?', { ok: '동의하고 만들기' })) return false; LS.set(k, true); return true; },
      pay: k => payBuy(k), price: k => payWon(k, MK.pay),
      redraw: i => mkOne(MK.items.find(x => x.i === i)), retry: () => { MK.items.forEach(x => { if (x.st === 'fail') x.st = 'todo'; }); mkEmit(); mkRun(); },
      text: (i, t) => { const it = MK.items.find(x => x.i === i); it.text = t; if (it.art) mkView(it); clearTimeout(it.tm); const job = MK.job; it.tm = setTimeout(() => { DB.rpc.stickerAiText({ p_job: job, p_i: i, p_text: t }).then(() => {}, () => {}); }, 900); },
      toggle: i => { const it = MK.items.find(x => x.i === i); it.out = !it.out; mkEmit(); },
      discard: async () => { if (!await ask(MK.base ? '그린 이모티콘을 저장하지 않고 그만둘까요?' + (MK.free ? '' : '\n\n지금 취소해도 환불되지 않고, 쓴 이용권도 돌아오지 않아요.') : MK.free ? '캐릭터를 고르지 않고 그만둘까요?' : '캐릭터를 고르지 않고 그만둘까요?\n\n이미 캐릭터를 봤기 때문에 지금 취소해도 환불되지 않고, 쓴 이용권도 돌아오지 않아요.', { ok: '그만두기', no: '계속하기', bad: true })) return; try { await DB.rpc.stickerAiFinish({ p_job: MK.job, p_pack: null, p_discard: true }); } catch (_) {} mkReset(); stkToKeep(); closeModal(); },
      where: t => { MK.to = t; stkToKeep(); mkEmit(); },
      save: async (name, step, t) => { try {
        if (t.mode === 'gift' && !await giftAsk(t.fam) || t.mode === 'to' && !await toAsk(t.name)) return null;
        const list = MK.items.filter(x => x.blob && !x.out);
        await stkUpload(list.filter(x => x.upBlob !== x.blob).map(x => { const b = x.blob; return { blob: b, ext: b.type === 'image/webp' ? 'webp' : 'png', done: p => { x.upBlob = b; x.up = p; } }; }), (n, all) => step(`저장하는 중… ${n}/${all}`));
        const { data, error } = await DB.rpc.stickerPackMake2({ p_job: MK.job, p_family: t.fam, p_name: name, p_paths: list.map(x => x.up), p_mode: t.mode, p_share: t.share || 'all', p_to: t.uid || null }); if (error) throw error;
        if (t.mode !== 'to') { S.stkPack = data; LS.set('gia_stk_pack', data); }
        mkReset(); stkToKeep(); await loadStickerPacks(true); closeModal(); stkReopen(); toast(t.mode === 'to' ? `🎁 ${t.name}님에게 선물했어요` : t.mode === 'gift' ? `🎁 ${stkNm(t.fam)}에 선물했어요` : `이모티콘 ${list.length}개를 저장했어요`); return null;
      } catch (e) { return e.message === 'need_up' ? '이 이용권으로는 나만 쓰거나 한 사람에게 선물할 수 있어요.' : '저장 실패: ' + (e.message || e); } } }, true);
  } finally { openStickerMaker.busy = false; }
}
// 엄마·아빠: 다른 사람이 만든 묶음을 우리 스페이스에서 숨기기·다시 보이기. 만든(구매한) 사람은 숨겨져도 계속 쓸 수 있음
async function stkSpaceHide(id, on) {
  try { const { error } = await DB.rpc.stickerSpaceHide({ p_id: id, p_on: on }); if (error) throw error; } catch (_) { toast(on ? '숨기지 못했어요. 다시 눌러 주세요.' : '바꾸지 못했어요. 다시 눌러 주세요.'); return false; }
  await loadStickerPacks(true); toast(on ? '묶음을 숨겼어요' : '다시 보이게 했어요'); return true;
}
async function hideStickerPack(id) {
  if (roGuard()) return; const p = (S.stkPacks || []).find(x => x.id === id); if (!p) return;
  if (p.can_edit) { if (await ask(`'${p.name}' 묶음을 숨길까요?\n모두의 이모티콘 창에서 사라져요. '숨긴 묶음'에서 언제든 다시 보이게 할 수 있어요.`, { ok: '숨기기' })) await stkSpaceHide(id, true); return; }
  if (!await ask(`'${p.name}' 묶음을 우리 스페이스에서 숨길까요?\n만든 사람만 계속 쓸 수 있고, 다른 가족과 친구에게는 안 보여요. 이미 올린 이모티콘은 그대로 보여요. 언제든 다시 보이게 할 수 있어요.`, { ok: '숨기기' })) return;
  await stkSpaceHide(id, true);
}
async function dropStickerPack(id) {
  if (roGuard()) return; const p = (S.stkPacks || []).find(x => x.id === id); if (!p) return;
  if (!await ask(`'${p.name}' 묶음을 삭제할까요?\n되돌릴 수 없어요. 잠깐 안 보이게만 하려면 숨기기를 눌러 주세요. 이미 올린 이모티콘은 그대로 보여요.`, { ok: '삭제', bad: true })) return;
  const { error } = await DB.rpc.stickerPackHide({ p_id: id }); if (error) return toast('삭제하지 못했어요. 다시 눌러 주세요.');
  await loadStickerPacks(true); toast('묶음을 삭제했어요');
}
// 선물 알림을 누르면: 선물받은 묶음을 바로 보여 줌
async function openStickerGot(id) { await loadStickerPacks(true); if ((S.stkPacks || []).some(x => x.id === id && x.can_edit)) openStickerPack(id); else toast('지금은 볼 수 없는 이모티콘이에요'); }
async function openStickerHidden() {
  const l = S.stkHid || []; if (!l.length) return; try { await signUrls(l.map(x => x.path).filter(isOwnStk)); } catch (_) {}
  const many = new Set(l.map(x => x.family_id)).size > 1;
  openReactSheet('stickerHidden', { key: 'sh' + Date.now(), items: l.map(x => ({ id: x.id, name: x.name, src: stkSrc(x.path), sub: [many && x.space, x.mine ? '내가 만듦' : x.by && `${x.by} ${x.gift ? '선물' : '만듦'}`, `${x.n}개`].filter(Boolean).join(' · ') })) }, { back: id => stkSpaceHide(id, false) });
}
function openStickerPack(id) {   // 만든 사람만: 빼기 · 쓸 수 있는 사람 · 없애기
  if (roGuard()) return;
  const p = (S.stkPacks || []).find(x => x.id === id); if (!p) return;
  const gf = stkGiftFam(), mine = !(S.spaces || []).some(x => x.family_id === p.family_id && x.is_parent) || p.paths[0].startsWith(S.me.user_id + '/');
  openReactSheet('stickerPack', { key: 'sp' + Date.now(), name: p.name, homes: stkHomes(), giftTo: gf && mine ? stkNm(gf) : '', items: p.paths.map(x => ({ id: x, src: stkSrc(x) })) }, {
    cut: async (paths, n) => { if (!await ask(`이모티콘 ${n}개를 뺄까요?\n다시 넣을 수 없어요. 이미 보낸 것은 그대로 보여요.`, { ok: '빼기', bad: true })) return null;
      try { const { error } = await DB.rpc.stickerPackSave({ p_id: p.id, p_name: p.name, p_paths: paths }); if (error) throw error; await loadStickerPacks(true); closeModal(); stkReopen(); toast(`이모티콘 ${n}개를 뺐어요`); return null; }
      catch (e) { return '빼지 못했어요. 다시 눌러 주세요.'; } },
    info: async () => { try { const { data: d, error } = await DB.rpc.stickerPackInfo({ p_id: p.id }); if (error) throw error;
      const u = d && d.up, pf = payPf(); if (u) d.upPrice = u.free ? '무료' : u.credits > 0 ? '이용권 있음' : (pf && u[pf] && window.CdvPurchase) ? payWon('up', { up: u }) : ''; return d; } catch (_) { return null; } },
    up: async (fam, share, name) => {   // 나만 쓰는 묶음 → 스페이스와 같이 쓰기
      try { const { data: d } = await DB.rpc.stickerPackInfo({ p_id: p.id }), u = d && d.up; if (!u) return null; const need = !u.free && !(u.credits > 0);
        if (need) { const { data: st } = await DB.rpc.stickerAiStatus(); if (!st || !st.pay || !st.pay.up || !st.pay[payPf()]) return '지금은 바꿀 수 없어요. 잠시 뒤 다시 해 주세요.'; MK.cr = st.cr || MK.cr; payInit(st.pay); }
        if (!await ask(`'${p.name}' 묶음을 ${stkNm(fam)}와 같이 쓸까요?\n\n• 쓸 수 있는 사람: ${name}\n• 쓸 수 있는 사람은 나중에 언제든 바꿀 수 있어요.${need ? '\n• 바꾼 뒤에는 환불되지 않아요.' : ''}`, { ok: need ? `${payWon('up', { up: u })} 결제하고 바꾸기` : '바꾸기' })) return null;
        if (need) { const r = await payBuy('up'); if (!r.ok) return r.cancel ? null : r.err; }
        const { error } = await DB.rpc.stickerPackUp({ p_id: p.id, p_family: fam, p_share: share }); if (error) throw error; MK.cr = { ...MK.cr, up: 0 };
        await loadStickerPacks(true); toast(`이제 ${stkNm(fam)}와 같이 써요`); return { ok: true };
      } catch (e) { return /꽉 찼어요/.test(e.message || '') ? e.message : '바꾸지 못했어요. 결제했다면 이용권이 남아 있으니 다시 눌러 주세요.'; } },
    back: () => stkSpaceHide(p.id, false),
    share: async v => { try { const { data, error } = await DB.rpc.stickerPackShare({ p_id: p.id, p_share: v }); if (error) throw error; toast('쓸 수 있는 사람을 바꿨어요'); return data; } catch (_) { toast('바꾸지 못했어요. 다시 눌러 주세요.'); return null; } },
    gift: async () => { if (!gf || !await giftAsk(gf)) return; const { error } = await DB.rpc.stickerPackGift({ p_id: p.id, p_family: gf }); if (error) return toast(/꽉 찼어요/.test(error.message) ? error.message : '선물하지 못했어요. 다시 눌러 주세요.');
      await loadStickerPacks(true); closeModal(); toast(`🎁 ${stkNm(gf)}에 선물했어요`); } });
}

// React 채팅 보내기 (기존 제출 처리와 같은 순서). 실패하면 false → 입력창에 글을 되돌림
async function chatSend(body) {
  if (roGuard()) return false;
  if ((body || pendImgs.length || pendStk.length) && !(await reqGate(S.room))) return false;
  const imgs = pendImgs.slice(), stks = pendStk.slice();
  if (!body && !imgs.length && !stks.length) return true;
  const rf = replyTo ? { ...replyTo } : {}; clearReply();
  pendImgs = []; pendStk = []; renderPendBar(); updateSend();
  let usedRf = false;
  if (imgs.length) { await sendChatFiles(imgs, rf); usedRf = true; }
  for (const id of stks) {
    const srf = usedRf ? {} : rf; usedRf = true;
    const { data, error } = await DB.messages.insertSingle({ kind: 'sticker', ...(isOwnStk(id) ? { body: '', media_path: id } : { body: id }), room: S.room, ...srf });
    if (error) { toast('스티커 전송 실패: ' + error.message); } else if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); }
  }
  if (stks.length) { pickRoomMsgs(); renderChat(true); }
  if (!body) return true;
  const trf = usedRf ? {} : rf;
  const { data, error } = await DB.messages.insertSingle({ body, room: S.room, ...trf });
  if (error) { toast('전송 실패: ' + error.message); return false; }
  if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); pickRoomMsgs(); renderChat(true); }
  return true;
}
function updateSend() {
  try { renderChatInput(); } catch (_) {}return;
}

function ovRowsModel(...a) { return CHAT_M().ovRowsModel(...a); }
function inboxModel(...a) { return CHAT_M().inboxModel(...a); }
function bubbleModel(...a) { return CHAT_M().bubbleModel(...a); }
function groupModel(...a) { return CHAT_M().groupModel(...a); }
function chatRoomModel(...a) { return CHAT_M().chatRoomModel(...a); }
// (← 00-core.js)
// 이 방에 서버 쪽 이전 메시지가 있는지 모를 때(옛 버전 저장분·새로 생긴 방): id 하나만 한 번 물어봄
const chatActions = { loadOlder: () => loadOlderChat(), jumpLoad: id => jumpLoadMsg(id),
  // 대화방 안 손동작 (React Chat.jsx → 기존 동작 함수)
  msgMenu: (mid, sec) => openMsgSheet(mid, sec),
  msgReact: (mid, emoji) => react(mid, emoji),
  reply: id => startReply(id),
  openPost: pid => goToPost(pid),
  openGroup: (grp, idx) => { const items = S.msgs.filter(x => x.grp === grp); openViewer(items.map(it => ({ src: urlOf(it.media_path), name: 'gia', video: it.kind === 'video', poster: it.media_poster ? urlOf(it.media_poster) : '', taken: it.created_at, fwd: msgFwd(it) })), { idx: idx || 0 }); },
  // 대화방 영상 크게 보기: 게시물처럼 보낸 날짜·시간이 위에 뜨고 저장·전달·공유가 됨
  openVideo: (url, mid) => { const m = S.msgs.find(x => x.id === mid) || S.allMsgs.find(x => x.id === mid);
    if (!m) return openViewer(url, { video: true, name: 'gia_video' });
    openViewer([{ src: m.media_path ? urlOf(m.media_path) : url, video: true, poster: m.media_poster ? urlOf(m.media_poster) : '', name: 'gia_video', taken: m.created_at, fwd: msgFwd(m) }]); },
  openImage: (mid, src) => { const m = S.msgs.find(x => x.id === mid) || S.allMsgs.find(x => x.id === mid); openViewer([{ src: m && m.media_path ? urlOf(m.media_path) : src, name: 'gia', video: false, poster: '', taken: m ? m.created_at : null, fwd: msgFwd(m) }]); },   // 확대는 원본 고화질
  vote: (mid, opt) => toggleChatVote(mid, opt),
  voters: mid => openChatPollVoters(mid),
  toast: t => toast(t),   // 답장 원본으로 이동·반짝은 Chat.jsx가
  // 대화방 목록
  openRoom: room => openRoom(room), openAi: () => aiOpen(),
  openXRoom: (fam, room, space) => openXRoom(fam, room, space),
  roomInfo: room => openRoomInfo(room),
  xRoomMenu: r => xRoomMenu(r) };
// (← 02-ui.js)
function renderChatInput() {   // 채팅 입력창 (Shell.jsx ChatInput)
  let pend = 0; try { pend = pendImgs.length + pendStk.length; } catch (_) { return; }
  if (S.chatView === 'room' && S.room === 'ai') return GiaReact.live($('#chatFormSlot'), 'chatInput', { get: () => ({ key: 'ci-ai', ai: true, icons: SHELL_ICONS.chat, micSvg: AI_MIC_SVG, placeholder: '물어보거나 기록해 보세요', pend: 0, focusN: 0, desktop: () => matchMedia('(min-width:901px)').matches }) },
    { send: body => aiSend(body), mic: () => aiMic(), focused: () => { setTimeout(scrollChat, 100); setTimeout(scrollChat, 350); } });
  GiaReact.live($('#chatFormSlot'), 'chatInput', { get: () => ({ key: 'ci', ios: isIOS(), locked: S.chatView === 'room' && myConsent(S.room) === 'pending', icons: SHELL_ICONS.chat, placeholder: needsRequest(S.room) ? '첫 메시지로 대화를 요청해요' : (S._chatPh || '메시지 입력'), pend, stkOpen: RF.stkOpen && stkPhone(), focusN: _chatFocusN, desktop: () => matchMedia('(min-width:901px)').matches }) }, { send: body => chatSend(body), files: e => addPendFiles(e), plus: () => openChatAttach(), poll: () => openChatPollCompose(), stk: () => stkToggle(),
      typing: () => { if (stkPhone()) stkSet(false); sendTyping(); }, focused: () => { stkFocus(); setTimeout(scrollChat, 100); setTimeout(scrollChat, 350); } });
}
// (← 02-ui.js)
// 채팅 아래 줄들 (Frame.jsx ChatBars): 입력 중 · 답장 · 보낼 사진 · 스티커 패널
function renderChatBars() {
  let pend = null; try { if (S.chatView === 'room' && (pendImgs.length || pendStk.length)) pend = { key: 'pb', stk: pendStk.map(stkSrc), files: pendImgs.map(f => { const img = f.type.startsWith('image/'); return { img, name: f.name, url: img ? (f._u || (f._u = URL.createObjectURL(f))) : '' }; }) }; } catch (_) { return; }
  const reply = replyTo ? { name: nameOf(replyTo.reply_uid), text: replyTo.reply_text } : null;
  const typing = RF.typing.length ? { names: RF.typing } : null;
  let req = null;
  try { if (S.chatView === 'room' && S.me && !isVirtualRoom(S.room)) {
    const grp = S.room.startsWith('r:'), mine = myConsent(S.room), c = (S.consents[S.room] || {})[S.me.phone], by = c && c.by ? personByPhone(c.by) : null, wait = reqWaiting(S.room);
    if (mine === 'pending') req = { mode: 'in', title: grp ? `${by?.nickname || '가족'}님이 단체방에 초대했어요` : `${roomPeer(S.room)?.nickname || '가족'}님의 메시지 요청`,
      text: '허용하면 대화하고 사진·영상을 볼 수 있어요. 거절해도 상대에게 알리지 않아요.' };
    else if (wait.length) req = { mode: 'sent', text: grp ? `${wait.map(ph => personByPhone(ph)?.nickname || '가족').slice(0, 3).join(', ')}${wait.length > 3 ? ` 외 ${wait.length - 3}명` : ''}님이 허용하면 들어와요` : '상대가 허용하면 대화가 시작돼요' };
  } } catch (_) {}
  GiaReact.live($('#chatBarsSlot'), 'chatBars', { get: () => ({ key: 'cb', req, typing, reply, pend, stk: { open: RF.stkOpen, ...stkPanelModel() } }) }, {
    ...stkPanelAct,
    cancel: () => clearReply(), reqAnswer: ok => answerRequest(S.room, ok),
    remove: i => { const f = pendImgs[i]; if (f && f._u) URL.revokeObjectURL(f._u); pendImgs.splice(i, 1); renderPendBar(); },
    edit: i => { const f = pendImgs[i]; if (!f || !f.type.startsWith('image/')) return; openPhotoEditor(f, blob => { const nf = editedFile(blob); if (f._u) URL.revokeObjectURL(f._u); pendImgs[i] = nf; renderPendBar(); }); },
    removeStk: i => { pendStk.splice(i, 1); renderPendBar(); updateSend(); },
    pick: id => { pendStk = [id]; renderPendBar(); updateSend(); } });   // 카톡 방식: 창은 그대로, 다른 걸 누르면 미리보기가 바뀜 → 보내기로 전송
}
// (← 02-ui.js)
// React 채팅 헤더 (web-react/src/ChatBits.jsx ChatHead)
function reactChatHead() {
  const h = $('#chatHead'); if (!h) return;
  if (S.chatView === 'inbox') {
    const HF = homeFam(), hasX = (S.overview || []).some(o => o.family_id !== HF);
    if (S.inboxFilter === 'xspace') S.inboxFilter = 'all';   // '외부채팅' 탭은 없앰 (모든 스페이스 대화를 한 목록으로)
    const away = awayFromHome();
    const { ppl, unread } = withHome(() => ({ unread: totalUnread(), ppl: (away && !HOMEB ? [] : pplList()).map(p => ({ uid: p.uid, nick: p.nick, on: p.on, chon: CHON[p.chon ?? 99]?.n || '', url: avUrl(p.uid) || '' })) }));
    return GiaReact.live(h, 'chatHead', { get: () => ({ key: 'ch', view: 'inbox', filter: S.inboxFilter || 'all', unread, hasX, ppl, newSvg: NEWMSG_SVG }) }, {
      filter: f => { S.inboxFilter = f; const ib = $('#inbox'); if (ib) ib._sig = null; reactChatHead(); renderInbox(); }, newChat: () => openNewChat() });
  }
  if (S.room === 'ai') return GiaReact.live(h, 'chatHead', { get: () => ({ key: 'ch', view: 'ai', infoSvg: INFO_SVG, ai: aiHeadModel() }) }, {
    back: () => { S.chatView = 'inbox'; renderChatAll(); aiPeek(true); }, info: () => aiSettings() });
  const dm = S.room.startsWith('dm:'), p = dm ? roomPeer(S.room) : null, ppl = pplList();
  GiaReact.live(h, 'chatHead', { get: () => ({ key: 'ch', view: 'room', invSvg: ADD_ICONS.inv, infoSvg: INFO_SVG, room: { peerUid: dm && p ? p.user_id : null, av: roomAvModel(S.room, false), name: roomName(S.room),
      family: S.room === 'family', onTitle: `가족 ${ppl.length}명 · 접속 중 ${ppl.filter(x => x.on).length}명`, dm, online: !!(p && isOnline(p.phone)),
      count: roomPhones(S.room).length, onCount: roomPhones(S.room).filter(isOnline).length, canInvite: S.room !== 'family' || isParent() } }) }, {
    back: async () => { S.chatView = 'inbox'; stkSet(false); if (VFAM) { restoreVFAM(); renderChatAll(); try { await loadOverview(); } catch (_) {} loadHomeBundle(); } renderChatAll(); },
    info: () => openRoomInfo(S.room), invite: () => inviteToRoom(S.room) });
}
// (← 02-ui.js)
function renderChatAll(forceBottom) {
  const inbox = S.chatView === 'inbox';
  if (inbox && (pendStk.length || pendImgs.length || replyTo)) { pendStk = []; pendImgs = []; replyTo = null; renderPendBar?.(); updateSend?.(); renderChatBars(); }   // 골라 둔 스티커·사진·답장은 방을 나가면 치움
  if (inbox) stkSet(false);   // 방 밖(목록)에선 스티커 패널 항상 닫기
  RF.inbox = inbox;renderAppEnv();
  renderChatHead();updateAddBtn();
  if (inbox) renderInbox(); else renderChat(forceBottom);
  renderTyping();
  try { renderChatInput(); } catch (_) {}   // 메시지 요청 상태에 따라 입력창 잠금/문구
  renderBadge();
}
// (← 02-ui.js)
function renderChat(forceBottom) {
  if (S.chatView !== 'room') { renderInbox(); renderBadge(); return; }
  if (S.room === 'ai') {   // 나모 방 (12-ai.js)
    if (!aiCan()) { S.room = 'family'; S.chatView = 'inbox'; return renderChatAll(); }
    _chatSig = null; aiDraw(!!forceBottom); renderBadge(); return;
  }
  const box = $('#chat');
  {   // 스크롤(바닥 유지·위치 보존·이전 메시지)은 Chat.jsx ChatRoom이
    const model = chatRoomModel();
    const sig = model.empty ? 'empty:' + JSON.stringify(model.empty) : (model.hasOlder ? 'o' : '') + model.items.map(x => x.sig || x.key + x.sep).join('|');
    const changed = _chatSig !== sig; if (changed) { _chatSig = sig; _chatRev++; }
    if (forceBottom) _chatForce++;
    if (changed || forceBottom || _chatKeep !== _chatKeepDone) { _chatKeepDone = _chatKeep; GiaReact.live(box, 'chatRoom', { get: () => ({ ...model, rev: _chatRev, force: _chatForce, keep: _chatKeep }) }, chatActions); }
    if (model.empty) { renderBadge(); return; }
    markRead(); renderBadge();
    return;
  }
}
// (← 02-ui.js)
function renderPendBar() {
  const bar = $('#pendBar');if (!bar) return;
  renderChatBars();updateSend();return;
}
// (← 02-ui.js)
/* ----- 사진·영상 보내기 ----- */
function addPendFiles(e) { const files = [...e.target.files].slice(0, 10); e.target.value = ''; if (!files.length) return; files.forEach(f => pendImgs.push(f)); renderPendBar(); focusChatIn(); }
// 아이폰 앱: 카메라 권한이 꺼져 있으면 촬영 화면이 까맣게만 나옴(앱이 다시 물어볼 수도 없음).
// → 열기 전에 권한을 확인해서, 꺼져 있으면 설정으로 안내. 처음이면 이때 아이폰 권한 창이 뜸.
// 확인이 끝난 뒤엔(이번 실행 동안) 바로 엶. 확인을 기다리는 사이 아이폰이 촬영 화면을 막으면 한 번 더 누르면 열림
let _camOk = false;
async function openChatCam() {
  const open = () => $('#chatCam').click();
  if (_camOk || !isIosApp() || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return open();
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    st.getTracks().forEach(t => t.stop());
    _camOk = true; open();
  } catch (e) {
    const n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') {
      if (await ask('카메라 권한이 꺼져 있어요.\n설정 > 앱 > Gia > 카메라를 켜주세요.', { ok: '설정 열기' })) { try { location.href = 'app-settings:'; } catch (_) {} }
      return;
    }
    if (n === 'NotReadableError' || n === 'AbortError') { toast('다른 앱(통화 등)이 카메라를 쓰고 있어서 열 수 없어요', 4000); return; }
    _camOk = true; open();   // 그 밖의 경우(확인 기능이 없는 기기 등)는 그냥 엶
  }
}
// (← 02-ui.js)
function openChatAttach() {
  return openReactSheet('chatAttach', { key: 'ca' }, { pick: a => { closeModal();
    if (a === 'gallery') $('#chatFile').click(); else if (a === 'camera') openChatCam(); else if (a === 'poll') openChatPollCompose(); else $('#chatDoc').click(); } });
}
// (← 05-feed.js)
function focusChatIn() {
  _chatFocusN++;renderChatInput();
}   // 채팅 입력칸에 커서 (React는 ChatInput이 스스로)
// (← 05-feed.js)
async function toggleChatVote(mid, optId) {
  const m = S.allMsgs.find(x => x.id === mid); if (!m || !m.poll) return;
  m.msg_votes = m.msg_votes || [];
  const myP = S.me.phone, mineRows = m.msg_votes.filter(v => personOf(v.user_id) === myP);
  const has = mineRows.some(v => v.option_id === optId);
  if (has) {
    m.msg_votes = m.msg_votes.filter(v => !(v.option_id === optId && personOf(v.user_id) === myP)); renderChat();
    await DB.msgVotes.deleteByMessageIdOptionIdUserId(mid, optId, S.me.user_id); return;
  }
  if (!m.poll.multi && mineRows.length) {
    m.msg_votes = m.msg_votes.filter(v => personOf(v.user_id) !== myP);
    await DB.msgVotes.deleteByMessageIdUserId(mid, S.me.user_id);
  }
  m.msg_votes.push({ option_id: optId, user_id: S.me.user_id }); renderChat();
  const { error } = await DB.msgVotes.insert({ message_id: mid, option_id: optId });
  if (error) toast('투표 실패: ' + error.message);
}
// (← 02-ui.js)
// 접속 중 가족 목록 (renderPeople과 같은 계산)
function pplList() {
  const byPhone = {};
  Object.values(S.members).forEach(m => { (byPhone[m.phone] ||= { nick: m.nickname, uids: [] }).uids.push(m.user_id); if (m.nickname) byPhone[m.phone].nick = m.nickname; });
  return Object.values(byPhone).map(p => ({ nick: p.nick || '새 가족', uid: p.uids[0], on: p.uids.some(u => S.online.has(u)), chon: S.members[p.uids[0]]?.chon }))
    .sort((a, b) => (b.on - a.on) || a.nick.localeCompare(b.nick, 'ko'));
}
// (← 02-ui.js)
function renderChatHead() {
  reactChatHead();if (S.chatView === 'inbox') renderPeople();return;
}
// (← 02-ui.js)
function renderReplyBar() {
  const bar = $('#replyBar');if (!bar) return;
  renderChatBars();return;
}
// (← 02-ui.js)
function renderStk() {
  if (!RF.stkReady) { RF.stkReady = true; renderChatBars(); } loadStickerPacks(); return;
}
// (← 02-ui.js)
function sendTyping() { if (S.chatView !== 'room') return; const now = Date.now(); if (now - _typingAt < 1500) return; _typingAt = now;
  famTyping({ room: S.room, uid: S.me.user_id, nick: S.me.nickname }); }
// (← 04d-feeddata.js)
// (← 06-story.js)
async function react(mid, emoji) {
  const list = (S.rx[mid] ||= []); const mine = list.find(r => r.user_id === S.me.user_id);
  if (mine && mine.emoji === emoji) { S.rx[mid] = list.filter(r => r !== mine); renderChat();
    await DB.messageReactions.deleteByMessageIdUserId(mid, S.me.user_id); return; }
  if (mine) mine.emoji = emoji; else list.push({ message_id: mid, user_id: S.me.user_id, emoji });
  renderChat();
  await DB.messageReactions.upsert({ message_id: mid, user_id: S.me.user_id, emoji });
}
// (← 03-boot.js)
function famTyping(payload) { const ch = FAM_CH[VFAM || ACTIVE_FAM]; if (!ch) return; try { ch.send({ type: 'broadcast', event: 'typing', payload }); } catch (_) {} }
