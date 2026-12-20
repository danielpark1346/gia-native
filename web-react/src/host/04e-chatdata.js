// (← 07-chat.js)
// 캐시용 메시지: 최근 n개 + (그보다 오래된) 각 방의 마지막 메시지 → 첫 화면 대화방 목록이 빠짐없이 바로 뜸
function msgsForCache(n) {
  const all = S.allMsgs || [], recent = all.slice(-n), have = new Set(recent.map(m => m.id)), lastBy = {};
  all.forEach(m => { lastBy[m.room || 'family'] = m; });
  const extra = Object.values(lastBy).filter(m => !have.has(m.id));
  return extra.length ? [...extra, ...recent].sort((a, b) => a.id - b.id) : recent;
}
// (← 07-chat.js)
function applyMsgVoteRT(payload) {
  const rec = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old; const mid = rec?.message_id;
  const m = mid && S.allMsgs.find(x => x.id === mid); if (!m) return;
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
  if (ids.length) { const { data } = await DB.msgVotes.selectByMessageIdIn(ids);
    (data || []).forEach(v => (map[v.message_id] ||= []).push({ option_id: v.option_id, user_id: v.user_id })); }
  S.allMsgs.forEach(m => { if (m.poll) m.msg_votes = map[m.id] || []; });
}
// (← 07-chat.js)
function dmRoom(phone) {
    return 'dm:' + [S.me.phone, phone].sort().join('-');
}
// (← 07-chat.js)
function isVirtualRoom(r) {
    return r === 'family' || r === 'paternal' || r === 'maternal';
}
// (← 07-chat.js)
function roomPeer(room) { if (!room.startsWith('dm:')) return null; const ph = room.slice(3).split('-').find(p => p !== S.me.phone) || S.me.phone; return personByPhone(ph); }
// (← 07-chat.js)
function roomName(room) {
  if (room === 'family') return S.rooms[room]?.name || '가족 대화방';
  if (room === 'paternal') return S.rooms[room]?.name || '친가 대화방';
  if (room === 'maternal') return S.rooms[room]?.name || '외가 대화방';
  if (room.startsWith('dm:')) return roomPeer(room)?.nickname || '가족';
  const r = S.rooms[room]; if (r?.name) return r.name;
  const names = roomPhones(room).filter(p => p !== S.me.phone).map(p => personByPhone(p)?.nickname || '가족');
  return names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` 외 ${names.length - 3}명` : '') : '나만 남은 방';
}
// (← 07-chat.js)
function visibleMsg(m) { const c = S.cleared[m.room || 'family']; return !c || m.created_at > c; }
// (← 07-chat.js)
async function loadRooms() {
  const [{ data: r }, { data: m }, { data: st }] = await Promise.all([
    DB.chatRooms.select(), DB.chatRoomMembers.select(), DB.chatState.select()]);
  const { data: fo } = await DB.familyRoomOut.select(); S.famOut = new Set((fo || []).map(x => x.phone));
  S.famLeftSelf = (fo || []).some(x => x.phone === S.me.phone && (x.by_self || isParent()));
  S.rooms = Object.fromEntries((r || []).map(x => [x.id, { ...x, phones: [] }]));
  (m || []).forEach(x => S.rooms[x.room]?.phones.push(x.phone));
  S.cleared = Object.fromEntries((st || []).filter(x => x.cleared_at).map(x => [x.room, x.cleared_at]));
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
  try { const db = await msgDb();
    return await new Promise(res => { const rq = db.transaction('kv').objectStore('kv').get(key); rq.onsuccess = () => res(rq.result || {}); rq.onerror = () => res({}); });
  } catch (_) { return {}; }
}
// (← 07-chat.js)
async function msgStorePut() {
  if (!msgStoreOK()) return; const key = msgStoreKey(); if (S._msgStoreReady !== key) return;   // 로컬 저장분을 아직 안 읽었으면 덮어쓰지 않음
  try { const db = await msgDb(), msgs = JSON.parse(JSON.stringify((S.allMsgs || []).slice(-MSG_KEEP)));
    db.transaction('kv', 'readwrite').objectStore('kv').put({ msgs, ts: Date.now(), cursor: S.msgCursor || null, more: S.roomMore || {} }, key); } catch (_) {}
}
// (← 07-chat.js)
async function msgStoreClear() { try { const db = await msgDb(); db.transaction('kv', 'readwrite').objectStore('kv').clear(); } catch (_) {} }
// (← 07-chat.js)
function mergeMsgs(base, add) { return GiaReact.chatData.mergeMsgs(base, add); }
// (← 07-chat.js)
function msgsBootstrap() { return CHAT_SYNC().bootstrap(); }
// (← 07-chat.js)
function syncMsgs() { return CHAT_SYNC().sync(); }
// (← 07-chat.js)
async function signMsgMedia(list) {   // 원본(배치 서명) + 채팅용 480px 썸네일. 썸네일은 개별 요청이라 비싸므로 '최근 이미지 메시지'만 서명(나머지는 원본 폴백)
  const paths = list.flatMap(m => [m.media_path, m.media_poster].filter(Boolean));
  const imgPaths = list.filter(m => m.kind === 'image' && m.media_path).map(m => m.media_path).slice(-40);   // 썸네일은 1장씩 요청이라 최근 40장만
  await Promise.all([signUrls(paths), imgPaths.length ? signThumbs(imgPaths, 480) : Promise.resolve()]);
}
// (← 07-chat.js)
function isMineMsg(m) {
    return personOf(m.created_by) === (S.me.phone || personOf(S.me.user_id));
}
// (← 07-chat.js)
function msgPreview(m) {
    return (m.kind === 'poll' || m.poll) ? ('📊 ' + (m.poll?.q || '투표')) : m.kind === 'post' ? '📷 게시물' : m.kind === 'image' ? '📷 사진' : m.kind === 'video' ? '🎬 영상' : m.kind === 'sticker' ? '😊 스티커' : m.kind === 'file' ? ('📄 ' + (m.file_name || '파일')) : m.kind === 'storyreply' ? ('💬 ' + (m.body || '스토리 답장')) : m.body;
}
// (← 07-chat.js)
function myLastRead(room) { let mx = 0; Object.entries(S.reads[room] || {}).forEach(([u, id]) => { if (personOf(u) === S.me.phone) mx = Math.max(mx, id); }); return mx; }
// (← 07-chat.js)
function totalUnread() {
  const HF = homeFam();
  let homeN;
  if (ACTIVE_FAM === HF) { const rooms = new Set(S.allMsgs.map(m => m.room || 'family')); homeN = 0; rooms.forEach(r => homeN += unreadIn(r)); }
  else homeN = (S.overview || []).filter(o => o.family_id === HF).reduce((s, o) => s + (o.unread || 0), 0);
  return homeN + xspaceUnread();
}
// (← 07-chat.js)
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
// (← 07-chat.js)
function restoreVFAM() {
  if (!XSAVE) { VFAM = null; return; }
  Object.assign(S, XSAVE); VFAM = null; XSAVE = null; pickRoomMsgs();
}
// (← 07-chat.js)
function chatVisible() {
    return document.visibilityState === 'visible' && $('#s-app') && !$('#s-app').classList.contains('hidden')
      && S.chatView === 'room' && (matchMedia('(min-width:901px)').matches || S.tab === 'chat');
}
// (← 07-chat.js)
async function markRoomRead(room) {
  const msgs = S.allMsgs.filter(m => (m.room || 'family') === room); if (!msgs.length || !S.me) return;
  const maxId = Math.max(...msgs.map(m => m.id));
  (S.reads[room] ||= {})[S.me.user_id] = maxId;
  try { await DB.chatReads.upsert(
    { family_id: VFAM || ACTIVE_FAM || S.me.family_id, user_id: S.me.user_id, room, last_read_id: maxId, updated_at: new Date().toISOString() }
  ); } catch (_) {}
  renderBadge(); renderBell();
}
// (← 07-chat.js)
function pollModel(...a) { return CHAT_M().pollModel(...a); }
// (← 07-chat.js)
function roomAvModel(...a) { return CHAT_M().roomAvModel(...a); }
// (← 05-feed.js)
function avModel(...a) { return CHAT_M().avModel(...a); }
// 보낼 곳 목록 (게시물 공유·메시지 전달 공용) — 채팅방 목록과 같은 순서(최근순·가족/사이드 우선), 아직 대화 안 한 가족은 1:1로 뒤에
function sendTargetRows(exceptRoom) {
  const subtitleOf = room => room === 'family' ? '가족 모두' : room === 'paternal' ? '친가(아빠쪽)' : room === 'maternal' ? '외가(엄마쪽)' : `단체방 · ${roomPhones(room).length}명`;
  const rows = [], seen = new Set();
  const dmRow = ph => { const m = personByPhone(ph); if (!m) return; seen.add(ph); const target = dmRoom(ph); if (target === exceptRoom) return; const name = m.nickname || '가족'; rows.push({ phone: ph, target, av: avModel(m.user_id), name, sub: '1:1 메시지', text: name + '1:1 메시지' }); };
  inboxRooms().forEach(x => { if (x.room.startsWith('dm:')) { const peer = roomPeer(x.room); if (peer) dmRow(peer.phone); }
    else if (x.room !== exceptRoom) { const name = roomName(x.room), sub = subtitleOf(x.room); rows.push({ room: x.room, target: x.room, roomAv: roomAvModel(x.room), name, sub, text: name + sub }); } });
  otherPhones().filter(ph => !seen.has(ph)).forEach(dmRow);
  return rows;
}
// (← 07-chat.js)
function canSeeSideRoom(s) {
    return myChonEff() <= 1 && ((S.dev && !isGod()) ? (S.dev.chon === 0 || (S.dev.side || 'B') === 'B' || S.dev.side === s) : (realParent() || S.me?.side === 'B' || S.me?.side === s));
}
// (← 07-chat.js)
function msgDb() {
  if (_msgDb) return _msgDb;
  _msgDb = new Promise((res, rej) => { try { const rq = indexedDB.open('gia_msgs', 1);
    rq.onupgradeneeded = () => { try { rq.result.createObjectStore('kv'); } catch (_) {} };
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); rq.onblocked = () => rej(new Error('blocked')); } catch (e) { rej(e); } });
  _msgDb.catch(() => { _msgDb = null; });
  return _msgDb;
}
// (← 07-chat.js)
// 채팅 데이터(받기·동기화·이전 메시지)는 React 쪽 모듈 web-react/src/data/chatSync.js 가 맡음. 여기는 연결만
function CHAT_SYNC() {   // 처음 부를 때 한 번 만듦 (이 파일엔 함수만 두기: 상태는 00-core.js)
  return CHAT_SYNC.v || (CHAT_SYNC.v = GiaReact.chatData.createChatSync({
    sb: () => sb, st: S, toast,
    onOlder: async got => { await signMsgMedia(got).catch(() => {}); pickRoomMsgs(); },
    onProbed: (room, more) => { msgStoreSave(); if (S.room === room && !more) renderChat(); },
  }));
}
// (← 07-chat.js)
function pickRoomMsgs() { msgStoreSave(); S.msgs = S.allMsgs.filter(m => (m.room || 'family') === S.room && visibleMsg(m) && !isBlockedUid(m.created_by)); }
// (← 07-chat.js)
function xspaceUnread() { return (S.overview || []).filter(o => o.family_id !== homeFam()).reduce((s, o) => s + (o.unread || 0), 0); }
// (← 07-chat.js)
function unreadIn(room) { if (!S.readsReady) return 0; const last = myLastRead(room);
  const inRoom = S.allMsgs.filter(m => (m.room || 'family') === room), n = inRoom.filter(m => m.id > last && !isMineMsg(m) && visibleMsg(m)).length;
  // 폰에 있는 이 방 메시지가 전부 안 읽은 것이고 서버에 더 있으면(처음 설치 등) → 서버 요약의 안 읽은 수를 씀
  if (n && inRoom.length && inRoom[0].id > last && roomMayHaveOlder(room)) { const ov = (S.overview || []).find(o => o.family_id === ACTIVE_FAM && o.room === room); if (ov && ov.unread > n) return ov.unread; }
  return n; }
// (← 07-chat.js)
function CHAT_M() { return _CHAT_M || (_CHAT_M = GiaReact.models.createChat({
    get S() { return S; },
    get homeFam() { return homeFam; },
    get ACTIVE_FAM() { return ACTIVE_FAM; }, set ACTIVE_FAM(v) { ACTIVE_FAM = v; },
    get inboxRooms() { return inboxRooms; },
    get roomName() { return roomName; },
    get roomPhones() { return roomPhones; },
    get isMineMsg() { return isMineMsg; },
    get nameOf() { return nameOf; },
    get msgPreview() { return msgPreview; },
    get shortAgo() { return shortAgo; },
    get inFamily() { return inFamily; },
    get reactEnv() { return reactEnv; },
    get personOf() { return personOf; },
    get dkey() { return dkey; },
    get fmtDate() { return fmtDate; },
    get fmtTime() { return fmtTime; },
    get readersOf() { return readersOf; },
    get msgTimeLbl() { return msgTimeLbl; },
    get probeOlder() { return probeOlder; },
    get roomMayHaveOlder() { return roomMayHaveOlder; },
    get roomLabelGeneric() { return roomLabelGeneric; },
    get urlOf() { return urlOf; },
    get kindPrev() { return kindPrev; },
    get dispUrl() { return dispUrl; },
    get fmtMB() { return fmtMB; },
    get emojiOnly() { return emojiOnly; },
    get firstUrlOf() { return firstUrlOf; },
    get avUrl() { return avUrl; },
    get roomPeer() { return roomPeer; },
    get isOnline() { return isOnline; },
    get personByPhone() { return personByPhone; } })); }
// (← 07-chat.js)
/* 채팅 (받기·동기화·방·읽음·보내기·화면 모델) */
// 채팅 묶음 끝 시간: 1시간 안이면 '방금/N분 전', 그 뒤엔 시계(오후 2:30) — 인스타 스타일
function msgTimeLbl(t) { const mn = (Date.now() - new Date(t)) / 6e4; return mn < 1 ? '방금' : mn < 60 ? `${Math.floor(mn)}분 전` : fmtTime(t); }
// (← 07-chat.js)
function roomLabelGeneric(room) {
  return room === 'family' ? '가족 대화방' : room === 'paternal' ? '친가 대화방' : room === 'maternal' ? '외가 대화방'
    : room === 'chat' ? '대화방' : room.startsWith('dm:') ? '1:1 대화' : room.startsWith('r:') ? '단체 대화방' : '대화방';
}
// (← 07-chat.js)
function readersOf(m) {
  const room = m.room || 'family', best = {};
  Object.entries(S.reads[room] || {}).forEach(([u, id]) => { const p = personOf(u); best[p] = Math.max(best[p] || 0, id); });
  const sender = personOf(m.created_by), seen = [], unseen = [];
  roomPhones(room).forEach(p => { if (p === sender) return; const who = personByPhone(p); if (!who) return; (best[p] >= m.id ? seen : unseen).push(who.user_id); });
  return { seen, unseen };
}
// (← 07-chat.js)
function roomMayHaveOlder(room) { return CHAT_SYNC().mayHaveOlder(room); }
// (← 07-chat.js)
function probeOlder(room) { return CHAT_SYNC().probeOlder(room); }
// (← 07-chat.js)
/* 화면 계산 chat → src/models/chat.js (처음 쓸 때 한 번 만듦) */
var _CHAT_M = null;   // var: 시작 직후 다른 파일에서 먼저 불려도 되게
