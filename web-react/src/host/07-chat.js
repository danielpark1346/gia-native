/* 채팅 (받기·동기화·방·읽음·보내기·화면 모델) */
// 채팅 묶음 끝 시간: 1시간 안이면 '방금/N분 전', 그 뒤엔 시계(오후 2:30) — 인스타 스타일
function msgTimeLbl(t) { const mn = (Date.now() - new Date(t)) / 6e4; return mn < 1 ? '방금' : mn < 60 ? `${Math.floor(mn)}분 전` : fmtTime(t); }

// 캐시용 메시지: 최근 n개 + (그보다 오래된) 각 방의 마지막 메시지 → 첫 화면 대화방 목록이 빠짐없이 바로 뜸
function msgsForCache(n) {
  const all = S.allMsgs || [], recent = all.slice(-n), have = new Set(recent.map(m => m.id)), lastBy = {};
  all.forEach(m => { lastBy[m.room || 'family'] = m; });
  const extra = Object.values(lastBy).filter(m => !have.has(m.id));
  return extra.length ? [...extra, ...recent].sort((a, b) => a.id - b.id) : recent;
}

function realParent() {
    return S.me?.role === 'parent';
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

/* ===== 게시물 수정·삭제 (인스타식: ⋯ → 수정 / 삭제) ===== */
function personM(uid) {
    return ({
      uid,
      url: avUrl(uid) || '',
      name: nameOf(uid)
    });
}   // React 시트의 사람 한 줄

function dmRoom(phone) {
    return 'dm:' + [S.me.phone, phone].sort().join('-');
}

function canSeeSideRoom(s) {
    return myChonEff() <= 1 && ((S.dev && !isGod()) ? (S.dev.chon === 0 || (S.dev.side || 'B') === 'B' || S.dev.side === s) : (realParent() || S.me?.side === 'B' || S.me?.side === s));
}

function isVirtualRoom(r) {
    return r === 'family' || r === 'paternal' || r === 'maternal';
}

function roomPeer(room) { if (!room.startsWith('dm:')) return null; const ph = room.slice(3).split('-').find(p => p !== S.me.phone) || S.me.phone; return personByPhone(ph); }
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
function visibleMsg(m) { const c = S.cleared[m.room || 'family']; return !c || m.created_at > c; }

async function loadRooms() {
  const [{ data: r }, { data: m }, { data: st }] = await Promise.all([
    sb.from('chat_rooms').select('*'), sb.from('chat_room_members').select('room,phone'), sb.from('chat_state').select('room,cleared_at')]);
  const { data: fo } = await sb.from('family_room_out').select('phone,by_self'); S.famOut = new Set((fo || []).map(x => x.phone));
  S.famLeftSelf = (fo || []).some(x => x.phone === S.me.phone && (x.by_self || isParent()));
  S.rooms = Object.fromEntries((r || []).map(x => [x.id, { ...x, phones: [] }]));
  (m || []).forEach(x => S.rooms[x.room]?.phones.push(x.phone));
  S.cleared = Object.fromEntries((st || []).filter(x => x.cleared_at).map(x => [x.room, x.cleared_at]));
}

function msgStoreKey() {
    return (S.me?.user_id || '') + ':' + (ACTIVE_FAM || '');
}

function msgStoreOK() {
    return !VFAM && !S.godView && !!S.me?.user_id && !!ACTIVE_FAM && typeof indexedDB !== 'undefined';
}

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
async function msgStoreClear() { try { const db = await msgDb(); db.transaction('kv', 'readwrite').objectStore('kv').clear(); } catch (_) {} }
// 채팅 데이터(받기·동기화·이전 메시지)는 React 쪽 모듈 web-react/src/data/chatSync.js 가 맡음. 여기는 연결만
function CHAT_SYNC() {   // 처음 부를 때 한 번 만듦 (이 파일엔 함수만 두기: 상태는 00-core.js)
  return CHAT_SYNC.v || (CHAT_SYNC.v = GiaReact.chatData.createChatSync({
    sb: () => sb, st: S, toast,
    onOlder: async got => { await signMsgMedia(got).catch(() => {}); pickRoomMsgs(); },
    onProbed: (room, more) => { msgStoreSave(); if (S.room === room && !more) renderChat(); },
  }));
}
function mergeMsgs(base, add) { return GiaReact.chatData.mergeMsgs(base, add); }

function sameEdit(a, b) { return GiaReact.chatData.sameEdit(a, b); }

function msgsBootstrap() { return CHAT_SYNC().bootstrap(); }
function syncMsgsLegacyOnce() { return CHAT_SYNC().legacyOnce(); }
function syncMsgs() { return CHAT_SYNC().sync(); }
function fetchOlderMsgs(room, n, untilId) { return CHAT_SYNC().fetchOlder(room, n, untilId); }

async function signMsgMedia(list) {   // 원본(배치 서명) + 채팅용 480px 썸네일. 썸네일은 개별 요청이라 비싸므로 '최근 이미지 메시지'만 서명(나머지는 원본 폴백)
  const paths = list.flatMap(m => [m.media_path, m.media_poster].filter(Boolean));
  const imgPaths = list.filter(m => m.kind === 'image' && m.media_path).map(m => m.media_path).slice(-40);   // 썸네일은 1장씩 요청이라 최근 40장만
  await Promise.all([signUrls(paths), imgPaths.length ? signThumbs(imgPaths, 480) : Promise.resolve()]);
}

function pickRoomMsgs() { msgStoreSave(); S.msgs = S.allMsgs.filter(m => (m.room || 'family') === S.room && visibleMsg(m) && !isBlockedUid(m.created_by)); }
function roomLabelGeneric(room) {
  return room === 'family' ? '가족 대화방' : room === 'paternal' ? '친가 대화방' : room === 'maternal' ? '외가 대화방'
    : room === 'chat' ? '대화방' : room.startsWith('dm:') ? '1:1 대화' : room.startsWith('r:') ? '단체 대화방' : '대화방';
}
function xspaceUnread() { return (S.overview || []).filter(o => o.family_id !== homeFam()).reduce((s, o) => s + (o.unread || 0), 0); }

function isMineMsg(m) {
    return personOf(m.created_by) === (S.me.phone || personOf(S.me.user_id));
}

function msgPreview(m) {
    return (m.kind === 'poll' || m.poll) ? ('📊 ' + (m.poll?.q || '투표')) : m.kind === 'post' ? '📷 게시물' : m.kind === 'image' ? '📷 사진' : m.kind === 'video' ? '🎬 영상' : m.kind === 'sticker' ? '😊 스티커' : m.kind === 'file' ? ('📄 ' + (m.file_name || '파일')) : m.kind === 'storyreply' ? ('💬 ' + (m.body || '스토리 답장')) : m.body;
}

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
function openRoom(room) {
  if (room === 'family' && S.famOut && !inFamily()) { toast('가족 대화방에 참여하고 있지 않아요'); return; }
  if (S.chatView !== 'room' && matchMedia('(max-width:900px)').matches) try { history.pushState({ gia: 'room' }, ''); } catch (e) {}
  S.room = room;S.chatView = 'room';S.chatLimit = 60;replyTo = null;pendImgs = [];pendStk = [];renderPendBar?.();updateSend?.();stkSet(false);pickRoomMsgs();
  S._chatPh = room === 'family' ? '가족에게 메시지...' : `${roomName(room)}에게 메시지...`;
  renderChatInput();
  renderChatAll(true);clearSeenNotis();
}

/* ----- 새 대화 / 단체방 만들기 ----- */
// React 가족 고르기 목록 데이터 (peoplePicker와 같은 계산)
function pickPerson(p, online = true) { const m = personByPhone(p); return m ? { phone: p, uid: m.user_id, url: avUrl(m.user_id) || '', av: nameOf(m.user_id), name: m.nickname || '가족', sub: CHON[m.chon ?? 99]?.n || '', online: online && isOnline(p) } : null; }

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

function roomMayHaveOlder(room) { return CHAT_SYNC().mayHaveOlder(room); }
function probeOlder(room) { return CHAT_SYNC().probeOlder(room); }
async function loadOlderChat() {
  // '이전 메시지 보기' → 폰에 있는 것부터 더 보여주고, 다 보여줬으면 서버에서 그 방의 이전 메시지를 받아옴
  const room = S.room, LIMIT = S.chatLimit || 60;
  if (S.msgs.length <= LIMIT && roomMayHaveOlder(room)) await fetchOlderMsgs(room, 60);
  if (S.room !== room) return;
  S.chatLimit = LIMIT + 60;_chatKeep++;renderChat();return;
}

/* ===== React 채팅용 화면 모델 (renderChat·bubbleHTML·renderInbox와 같은 내용을 데이터로) ===== */
function avModel(uid, cls) {
    return ({
      uid,
      url: avUrl(uid) || '',
      name: nameOf(uid),
      ...(cls ? { cls } : {})
    });
}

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

function chatVisible() {
    return document.visibilityState === 'visible' && $('#s-app') && !$('#s-app').classList.contains('hidden')
      && S.chatView === 'room' && (matchMedia('(min-width:901px)').matches || S.tab === 'chat');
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
      const rf = replyTo ? { ...replyTo } : {}; clearReply();
      const { data, error } = await sb.from('messages').insert({ kind: 'poll', body: '', room: S.room, poll, ...rf }).select().single();
      if (error) { toast('전송 실패: ' + error.message); return false; }
      data.msg_votes = []; if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); pickRoomMsgs(); renderChat(true); }
      closeModal(); return true; } });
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
async function markRoomRead(room) {
  const msgs = S.allMsgs.filter(m => (m.room || 'family') === room); if (!msgs.length || !S.me) return;
  const maxId = Math.max(...msgs.map(m => m.id));
  (S.reads[room] ||= {})[S.me.user_id] = maxId;
  try { await sb.from('chat_reads').upsert({ family_id: VFAM || ACTIVE_FAM || S.me.family_id, user_id: S.me.user_id, room, last_read_id: maxId, updated_at: new Date().toISOString() }, { onConflict: 'family_id,user_id,room' }); } catch (_) {}
  renderBadge(); renderBell();
}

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
