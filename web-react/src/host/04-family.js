/* 가족·프로필·아기·초대·통계 */
function chonOpts(sel) {
    return CHON_ASSIGN.map(c => `<option value="${c}" ${c === sel ? 'selected' : ''}>${CHON[c].n}</option>`).join('');
}

function sideShort(s) {
    return s === 'P' ? '아빠쪽' : s === 'M' ? '엄마쪽' : '양쪽';
}



function isGod() {
    return S.dev?.chon === 'god';
}

function devSideOK(vs) {
    return !S.dev || S.dev.chon === 0 || !vs || (S.dev.side || 'B') === 'B' || S.dev.side === vs;
}

function applyBabyTheme() { setBoy(S.fam.baby_gender === 'M'); }

function ageLabel(n) {
    return n === 0 ? '태어난 날 🎉' : `생후 ${n}일`;
}

// 태어나기 전: 'D-46' (예정일 당일은 '예정일이에요', 지나면 '예정일 +3일')
function dueLabel() {
  const d = S.fam.baby_birth ? null : S.fam.due_date; if (!d) return '';
  const n = Math.round((Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') - Date.parse(dkey(new Date()) + 'T00:00:00Z')) / 864e5);
  return n > 0 ? `D-${n}` : n === 0 ? '오늘 예정일 🎉' : `예정일 +${-n}일`;
}
// 엄마·아빠에게 물어보기: 예정일이 됐으면 태어났는지(7일에 한 번), 생일이 아예 비어 있으면 넣어 달라고(한 번만)
async function babyInfoAsk() {
  if (!isParent() || !S.me || document.hidden || document.querySelector('.ask') || !document.getElementById('modal')?.classList.contains('hidden') || S.chatView === 'room') return;
  const today = dkey(new Date()), b = S.babies.find(x => !x.baby_birth && (!x.due_date || x.due_date <= today)); if (!b) return;
  const nm = b.baby_first || b.baby_name || '아기', k = 'gia_born_ask_' + b.id, at = LS.get(k, 0);
  if (at && (!b.due_date || Date.now() - at < 7 * 864e5)) return;
  LS.set(k, Date.now());
  if (await ask(b.due_date ? `${nm}, 태어났나요?\n생년월일을 넣으면 개월 수에 맞춰 예방접종과 성장을 알려드려요.` : `${nm} 생일을 넣어 주세요\n개월 수에 맞춰 예방접종과 성장을 알려드려요.`, { ok: b.due_date ? '네, 생일 넣기' : '생일 넣기', no: b.due_date ? '아직이에요' : '나중에' })) settingsNav('baby', b.id);
}
function setActiveFam(fid) { ACTIVE_FAM = fid || ''; if (fid) { localStorage.setItem('jia_familyId', fid); if (MY_UID) localStorage.setItem('jia_fam_uid', MY_UID); } }
async function accountDelete() {   // 설정과 '들어갈 스페이스가 없어요' 화면에서 같이 씀
        if (!await ask('정말 회원탈퇴 하시겠어요?\n\n내가 만든 가족 공간의 사진·기록·스토리·대화가 모두 영구 삭제되고 되돌릴 수 없어요.\n다른 스페이스에 남긴 글과 대화는 그 가족의 기록이라 남아요. 지우고 싶으면 탈퇴하기 전에 지워 주세요.\n\n전화번호는 지워지고, 다시 가입하면 새 회원이 돼요.', { ok: '계속', bad: true })) return;
        if (!await ask('확인을 위해 "탈퇴"라고 써 주세요', { ok: '회원탈퇴', bad: true, type: '탈퇴' })) return;
        try { toast('계정을 삭제하는 중…'); await wgClear(); const { error } = await DB.rpc.deleteAccount(); if (error) throw error;
          try { ['jia_familyId', 'jia_fam_uid', 'jia_babyId', 'jia_openRoom', 'gia_onb'].forEach(k => localStorage.removeItem(k)); } catch (_) {}
          await msgStoreClear(); try { await DB.auth.signOut(); } catch (_) {} try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)); } catch (_) {} toast('회원탈퇴가 완료됐어요', 3000); setTimeout(() => location.reload(), 800);
        } catch (err) { toast('탈퇴 실패: ' + (err.message || err), 5000); }
}
function clearActiveFam() { ACTIVE_FAM = ''; ['jia_familyId', 'jia_fam_uid', 'jia_babyId'].forEach(k => localStorage.removeItem(k)); }

/* =========================================================
 *  메인
 * ========================================================= */
function applyRoleUI() {
  RF.body.parent = isParent();RF.body.god = isGod();RF.body.friend = isFriendMe();renderAppEnv();renderTodayR();renderFeedR();return;
}

async function checkPendingInvites() {   // 내 번호로 온, 아직 수락 안 한 가족 초대 → 수락/거절 카드
  try {
    const { data } = await DB.rpc.myPendingInvites();
    const list = Array.isArray(data) ? data : [];
    if (!list.length) return;
    const inv = list[0];
    const fname = String(inv.baby_first || inv.baby_name || '가족');
    const roleTxt = (inv.label || '').trim() || (inv.role === 'parent' ? '부모' : ((CHON[inv.chon ?? 99] && CHON[inv.chon ?? 99].n) || '가족'));
    return openReactSheet('pendingInvite', { key: inv.family_id, fname, role: roleTxt, count: list.length }, {
      accept: async () => { const { error } = await DB.rpc.acceptInvite({ p_family_id: inv.family_id });
        if (error) return toast(error.message.includes('not_invited') ? '초대가 만료됐어요' : error.message);
        closeModal(); try { localStorage.removeItem('jia_babyId'); } catch (_) {} setActiveFam(inv.family_id); toast(`${fname}네 가족에 들어왔어요 ✨`); setTimeout(() => location.reload(), 600); },
      decline: async () => { if (!await ask(`${fname}네 가족 초대를 거절할까요?`, { ok: '거절', bad: true })) return;
        await DB.rpc.declineInvite({ p_family_id: inv.family_id }); closeModal(); toast('초대를 거절했어요'); setTimeout(checkPendingInvites, 500); } });
  } catch (_) {}
}
function loadFamily() { return FAMILY_DATA().loadFamily(); }
// 아기 기본 프로필 아바타 (남/여) — 사진 없을 때 그럴싸한 아기 얼굴 SVG
function babyAvatarURI(gender) {
  const boy = gender === 'M';
  const bg = boy ? '#BFDBFF' : '#FFC9DD', bg2 = boy ? '#9AC4FF' : '#FFB0CC';
  const skin = '#FADCC4', hair = boy ? '#6B4A34' : '#7A5240', cheek = '#FF9FBC';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>`
    + `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${bg}'/><stop offset='1' stop-color='${bg2}'/></linearGradient></defs>`
    + `<rect width='100' height='100' rx='50' fill='url(#g)'/>`
    + `<ellipse cx='50' cy='58' rx='27' ry='26' fill='${skin}'/>`
    + `<path d='M27 52 Q30 26 50 25 Q70 26 73 52 Q73 36 50 35 Q27 36 27 52Z' fill='${hair}'/>`
    + `<path d='M46 27 q4 -7 9 -2' stroke='${hair}' stroke-width='4' stroke-linecap='round' fill='none'/>`
    + `<circle cx='40' cy='57' r='3' fill='#4A3728'/><circle cx='60' cy='57' r='3' fill='#4A3728'/>`
    + `<circle cx='39.2' cy='56' r='.9' fill='#fff'/><circle cx='59.2' cy='56' r='.9' fill='#fff'/>`
    + `<circle cx='36' cy='65' r='4.2' fill='${cheek}' opacity='.55'/><circle cx='64' cy='65' r='4.2' fill='${cheek}' opacity='.55'/>`
    + `<path d='M44 66 q6 5 12 0' stroke='#D98466' stroke-width='2.4' stroke-linecap='round' fill='none'/>`
    + `</svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
function currentBaby() { return S.babies.find(b => b.id === S.babyId) || S.babies[0] || null; }

function byBaby(q) {
    return S.babyId ? q.eq('baby_id', S.babyId) : q;
}   // 쿼리에 현재 아기 필터

function mirrorBaby() {   // 선택 아기를 S.fam에 반영 → 기존 코드(shortName/theme/guide/태그/수유간격)가 그대로 따라감
  const b = currentBaby(); if (!b) return;
  S.fam.baby_name = b.baby_name; S.fam.baby_first = b.baby_first; S.fam.baby_surname = b.baby_surname;
  S.fam.baby_gender = b.baby_gender; S.fam.baby_birth = b.baby_birth; S.fam.due_date = b.baby_birth ? null : (b.due_date || null); S.fam.baby_photo = b.baby_photo;
  S.fam.feed_interval_min = b.feed_interval_min || S.fam.feed_interval_min;
}

function babyAvatarFor(b) {
    return (b && b.baby_photo && urlOf(b.baby_photo)) || babyAvatarURI(b && b.baby_gender);
}

function selectBaby(id) {
  if (!id || id === S.babyId) return;
  const ab = (S.allBabies || []).find(x => x.id === id);
  if (ab && ab.family_id && ab.family_id !== ACTIVE_FAM) {   // 다른 가족의 아기 → 공간 전환(안전하게 리로드)
    LS.set('jia_babyId', id); setActiveFam(ab.family_id); location.reload(); return;
  }
  S.babyId = id; LS.set('jia_babyId', id); mirrorBaby();
  applyBabyTheme(); renderHeader();
  try { renderAlbum(); loadDay(); loadFeeds(); loadGrowth(); } catch (_) {}   // 선택 아기의 수유·하루·성장 리로드
  toast(`${shortName()} 보는 중`, 1400);
}
function startNewSpace() {
  SCR.acct = null; SCR.reset++;return show('create');
}
// React 아기 칩·전환 메뉴 (web-react/src/Album.jsx BabyNav) — renderBabyNav·buildBabyMenu와 같은 계산
function renderBabyNav() {
  GiaReact.live($('#babyNav'), 'babyNav', { get: () => (babyNavModel()) }, babyNavActions);return;
}
// 👑 모든 가족(테넌트) 목록에서 선택해 읽기 전용으로 진입
async function openGodFamilies() {
  if (!S.me || !isDev()) return;
  // god 모드 켜기(서버 RLS 읽기 허용) — 아직 꺼져있으면
  if (!isGod()) { S.dev = { chon: 'god' }; LS.set('jia_dev', S.dev); try { await DB.rpc.setGod2(); } catch (_) {} applyRoleUI(); renderDevBar(); }
  return openReactSheet('godFamilies', { key: 'gf' }, {
    load: async () => { const { data } = await DB.rpc.allSpaces(); const fams = Array.isArray(data) ? data : [];
      return fams.map(f => ({ id: f.family_id, name: f.baby_name || '가족', sub: `멤버 ${f.member_cnt || 0}명 · ${f.family_id === (VFAM || ACTIVE_FAM) ? '보는 중' : '코드 ' + (f.invite_code || '')}` })); },
    pick: fid => { try { localStorage.setItem('jia_godfam', fid); localStorage.removeItem('jia_babyId'); localStorage.removeItem(CKEY); } catch (_) {}
      toast('가족으로 이동 중…', 1200); setTimeout(() => location.reload(), 500); } });
}
// 가족 데이터(회원·가족·아기·차단)는 web-react/src/data/familyData.js 가 맡음
function FAMILY_DATA() { return FAMILY_DATA.v || (FAMILY_DATA.v = GiaReact.familyData.createFamilyData({ db: DB, st: S, sign: ps => signUrls(ps, VFAM || undefined) })); }
function loadMembers() { return FAMILY_DATA().loadMembers(); }
// ===== 신고 · 차단 (UGC 안전장치) =====
function loadBlocks() { return FAMILY_DATA().loadBlocks(); }
function isBlockedUid(uid) { const m = S.members[uid]; return !!(m && isBlockedPhone(m.phone)); }
function reportUser(phone, nick) { reportContent('user', phone, phone, nick); }
function openUserActions(phone, nick) {
  if (!phone) return;
  return openReactSheet('userActions', { key: phone, blocked: isBlockedPhone(phone) }, { report: () => reportUser(phone, nick), block: () => toggleBlock(phone, nick) });
}
function reportContent(type, id, targetPhone, label) {
  return openReactSheet('report', { key: type + ':' + id, label }, {
    pick: async r => { try { const { error } = await DB.rpc.reportContent(
      { p_type: type, p_id: String(id), p_target_phone: targetPhone || null, p_reason: r, p_family_id: ACTIVE_FAM || null }
    ); if (error) throw error; } catch (e) { return toast('신고를 보내지 못했어요. 잠시 후 다시 시도해 주세요'); }
      closeModal(); toast('신고가 접수됐어요. 24시간 내 검토할게요.', 3500); } });
}
async function toggleBlock(phone, nick) {
  if (!phone) return;
  const blocked = isBlockedPhone(phone);
  if (blocked) {
    if (!await ask(`${nick} 차단을 해제할까요?`, { ok: '해제' })) return;
    try { const { error } = await DB.rpc.unblockUser({ p_phone: phone }); if (error) throw error; } catch (e) { return toast('실패: ' + (e.message || e)); }
    S.blocked.delete(phone); toast('차단을 해제했어요');
  } else {
    if (!await ask(`${nick}님을 차단할까요?\n서로의 게시물·댓글·메시지가 보이지 않게 돼요.`, { ok: '차단', bad: true })) return;
    try { const { error } = await DB.rpc.blockUser({ p_phone: phone }); if (error) throw error; } catch (e) { return toast('실패: ' + (e.message || e)); }
    (S.blocked ||= new Set()).add(phone); toast(`${nick}님을 차단했어요`);
  }
  closeModal();
  try { renderAlbum(); renderChatAll(); } catch (_) {}
}

function openRename() {
  return openReactSheet('rename', { key: 'ren', nick: S.me.nickname, parent: S.me.role === 'parent', kind: S.me.parent_kind || '' }, {
    save: async (v, kind) => { const { error } = await DB.rpc.setNickname({ p_nickname: v }); if (error) return error.message;
      if (kind && kind !== (S.me.parent_kind || '')) { const r = await DB.rpc.setParentKind({ p_kind: kind }); if (r.error) return r.error.message; S.me.parent_kind = kind; }
      S.me.nickname = v; await loadMembers(); renderHeader(); renderAlbum(); renderChat(); renderDay();
      famTrack({ nickname: v, at: Date.now() }); closeModal(); toast('이름을 바꿨어요'); return null; } });
}

async function prefetchViewed() {
  const it = S.viewed.items[S.viewed.idx]; if (!it || it.book || S.mediaCache[it.src] !== undefined) return;
  if (it.video) { S.mediaCache[it.src] = false; return; } // 영상은 링크 공유(대용량)
  S.mediaCache[it.src] = null; // 진행중 표시
  try {
    const blob = await (await fetch(it.src)).blob();
    const ext = it.video ? (/webm/.test(blob.type) ? 'webm' : /quicktime|mov/.test(blob.type) ? 'mov' : 'mp4') : (/png/.test(blob.type) ? 'png' : 'jpg');
    S.mediaCache[it.src] = new File([blob], `${(it.name || 'gia').replace(/[^\w.-]+/g, '_')}.${ext}`, { type: blob.type || (it.video ? 'video/mp4' : 'image/jpeg') });
  } catch (e) { S.mediaCache[it.src] = false; } // 실패(보통 CORS) → 링크 공유로
}


function sideSec(s) {
    return (BT[s] || 0) + (BT.side === s ? (Date.now() - BT.sideAt) / 1000 : 0);
}


// 가족 전체 각 부문 1등(사람 기준 합산) 전화번호: 방문·체류·좋아요받음·스토리·댓글·게시물
function mstat(k, uids) {
    return uids.reduce((a, u) => a + (((S.mstats || {})[k] || {})[u] || 0), 0);
}

function familyLeaders() {
  const byPhone = {}, u2p = {};
  Object.values(S.members).forEach(m => { if (!m.phone) return; u2p[m.user_id] = m.phone;
    const b = byPhone[m.phone] || (byPhone[m.phone] = { v: 0, a: 0, posts: 0, likes: 0, comments: 0, stories: 0 });
    b.v += m.visit_count || 0; b.a += m.active_sec || 0; });
  if (S.mstats) Object.entries(u2p).forEach(([uid, ph]) => { const b = byPhone[ph]; if (b) { b.posts += mstat('posts', [uid]); b.likes += mstat('likeGot', [uid]); } });
  else (S.posts || []).forEach(p => { const ph = u2p[p.created_by]; if (ph && byPhone[ph]) { byPhone[ph].posts++; byPhone[ph].likes += (p.post_likes || []).length; } });
  Object.entries(S.cmtByUid || {}).forEach(([uid, n]) => { const cp = u2p[uid]; if (cp && byPhone[cp]) byPhone[cp].comments += n; });
  (S.stories || []).forEach(s => { const ph = u2p[s.created_by]; if (ph && byPhone[ph]) byPhone[ph].stories++; });
  const top = k => { let bp = null, bm = 0; for (const [ph, b] of Object.entries(byPhone)) if (b[k] > bm) { bm = b[k]; bp = ph; } return bp; };
  return { visitKing: top('v'), timeKing: top('a'), likeKing: top('likes'), storyKing: top('stories'), commentKing: top('comments'), postKing: top('posts') };
}
// 가족 전체의 관심온도 랭킹 (사람 기준 합산, 온도 높은 순)
function giaRanking() {
  const byPhone = {};
  Object.values(S.members).forEach(m => { if (!m.phone) return; const b = byPhone[m.phone] || (byPhone[m.phone] = { phone: m.phone, uids: [], nick: m.nickname || '가족', visits: 0, active: 0, seen: null });
    b.uids.push(m.user_id); b.visits += m.visit_count || 0; b.active += m.active_sec || 0; if (m.last_seen && (!b.seen || m.last_seen > b.seen)) b.seen = m.last_seen; if (m.nickname) b.nick = m.nickname; });
  const now = Date.now();
  return Object.values(byPhone).map(b => {
    const daysAway = b.seen ? Math.floor((now - new Date(b.seen)) / 864e5) : null;
    const pc = S.mstats ? mstat('posts', b.uids) : S.posts.filter(p => b.uids.includes(p.created_by)).length;
    const cc = b.uids.reduce((a, u) => a + ((S.cmtByUid || {})[u] || 0), 0);
    const lk = S.mstats ? mstat('likeGave', b.uids) : S.posts.reduce((a, p) => a + (p.post_likes || []).filter(l => b.uids.includes(l.user_id)).length, 0);
    const sc = (S.stories || []).filter(s => b.uids.includes(s.created_by)).length;
    return { phone: b.phone, uid: b.uids[0], nick: b.nick, temp: giaTemp(b.visits, b.active, daysAway, pc, cc, lk, sc) };
  }).sort((a, b) => b.temp - a.temp);
}
function giaTemp(visits, activeSec, daysAway, posts, comments, likes, stories) {
  const raw = (visits || 0) * 0.6 + (activeSec || 0) / 3600 * 1.2 + (posts || 0) * 1.2 + (comments || 0) * 0.6 + (likes || 0) * 0.5 + (stories || 0) * 1.0;   // 방문·체류·게시물·댓글·하트·스토리
  const up = (99 - GIA_BASE_TEMP) * (1 - Math.exp(-raw / 700));   // 활동할수록 36.5° 위로 상승(점근 99°) — 상승 난이도 5배
  const decay = daysAway != null && daysAway > 1 ? (daysAway - 1) * 2 : 0;   // 안 오면 천천히 식어요
  return Math.max(0, Math.min(99, Math.round((GIA_BASE_TEMP + up - decay) * 10) / 10));
}
function openAvatarChooser() {
  // 카메라/사진변경 → 선택 모달 (갤러리 / 기본이미지로)
  const hasPhoto = !!avUrl(S.me.user_id);
  return openReactSheet('avatarChooser', { key: 'ac', hasPhoto }, {
    back: () => openProfile(S.me.user_id),
    upload: async f => { toast('프로필 사진 올리는 중...');
      try { const blob = await cropSquare(f, 400); const path = `${S.me.user_id}/avatar/${crypto.randomUUID()}.jpg`;
        const { error } = await DB.storage.upload(path, blob); if (error) throw error;
        const { error: e2 } = await DB.rpc.setProfile({ p_avatar_path: path, p_bio: null }); if (e2) throw e2;
        await loadMembers(); refreshPeopleUI(); renderHeader(); openProfile(S.me.user_id); toast('프로필 사진을 바꿨어요');
      } catch (err) { toast('실패: ' + (err.message || err)); } },
    reset: async () => { if (!await ask('프로필 사진을 기본 이미지로 바꿀까요?', { ok: '바꾸기' })) return;
      const { error } = await DB.rpc.setProfile2(); if (error) return toast(error.message);
      await loadMembers(); refreshPeopleUI(); renderHeader(); openProfile(S.me.user_id); toast('기본 이미지로 바꿨어요'); } });
}
function openProfile(uid) {
  {
    const pm = profileModel(uid); if (!pm) return;
    const { _uids: uids, _m: m } = pm; delete pm._uids; delete pm._m;
    openReactSheet('profile', pm, {
      viewAvatar: () => { const u = avUrl(uid); if (u) openViewer(u, { name: 'profile' }); },
      visitHistory: () => openVisitHistory(uids, m),
      dm: () => openDM(uid),
      more: () => openUserActions(m.phone, m.nickname || '가족'),
      changePhoto: () => openAvatarChooser(),
      rename: () => openRename(),
      saveBio: async bio => { const { error } = await DB.rpc.setProfile({ p_avatar_path: null, p_bio: bio }); if (error) return toast(error.message);
        await loadMembers(); openProfile(S.me.user_id); toast('소개를 저장했어요'); },
      // 사진·영상 게시물: 앨범에서 크게 보기처럼 바로 펼침(프로필은 그대로 → 닫으면 다시 프로필). 글만 있는 게시물은 예전처럼 그 게시물로 이동
      goPost: pid => { const p = S.posts.find(x => x.id === pid);
        if (p && (p.post_photos || []).length) return openViewer(postGallery(p), { idx: 0 });
        closeModal(); goToPost(pid); },
    }, true);
    return;
  }
}
function refreshPeopleUI() { renderHeader(); renderAlbum(); renderChat(); renderDay(); }


function famOut() {
    return S.famOut || new Set();
}

// 그룹 대화방(가족·친가·외가)은 "가까운 가족"만 — 부모(chon0)·가족(chon1). 친척(2)·친구(99)는 제외.
/* 친구(99촌, 부모 아님): 대화·게시물·스토리만 — 하루/성장/일정/건강 기록은 서버에서 안 보임 */
function isFriendMe() { return !!S.me && !isGod() && !isParent() && myChonEff() >= 99; }

function myChonEff() {
    return isGod() ? 0 : (S.dev && S.dev.chon !== 'god' ? S.dev.chon : (S.me?.chon ?? 99));
}

function isCloseFam(m) {
    return (m.role === 'parent') || ((m.chon ?? 99) <= 1);
}

function inFamily() {
    return myChonEff() <= 1 && !famOut().has(S.me.phone);
}

function kindPrev(k) {
    return k === 'poll' ? '📊 투표' : k === 'post' ? '📷 게시물' : k === 'image' ? '📷 사진' : k === 'video' ? '🎬 영상' : k === 'sticker' ? '😊 스티커' : k === 'file' ? '📄 파일' : k === 'storyreply' ? '💬 스토리 답장' : '';
}

// 홈(메인) 스페이스 = 내가 부모인(=첫번째로 등록한) 가족. 채팅 인박스는 항상 이 가족 기준.
function homeFam() { const s = (S.spaces || []).find(x => x.is_parent) || (S.spaces || [])[0]; return (s && s.family_id) || ACTIVE_FAM; }

function openDM(uid) {
  const m = S.members[uid]; if (!m || m.phone === S.me.phone) return;
  closeModal(); setTab('chat'); openRoom(dmRoom(m.phone));
  if (matchMedia('(min-width:901px)').matches) focusChatIn();
}

/* 알림 종류별 on/off (이 기기 기준) */
function PREF_DEF() {
    return ({
      feed: isParent(),
      log: true,
      msg: true,
      cmt: true,
      post: true,
      cal: true,
      story: true,
      log_kin: false,   // 가족·친척으로 들어간 집의 기록 알림은 직접 켜야 옴
      news: true
    });
}

function prefs() {
    return ({
      ...PREF_DEF(),
      ...LS.get('jia_prefs', {})
    });
}

const pushPrefs = () => { const p = prefs(); return { ...p, logk: !!p.log_kin }; };   // 서버에 보낼 모양
async function setPref(k, v) {
  const p = prefs(); p[k] = v; LS.set('jia_prefs', p);
  if (window.giaDesktop) return true;   /* PC 앱: 이 컴퓨터에만 저장 */
  if (isNative()) {
    if (!(await pushActive())) { _nativePushInit = false; await initNativePush(); if (!(await pushActive())) return false; }
    try { await DB.pushSubscriptions.updateByUserIdEndpointLike({ ['notify_' + k]: v }, S.me.user_id); } catch (e) { console.warn('setPref native', e); }
    return true;
  }
  if (!(await pushActive())) { let r; try { r = await subscribePush(true); } catch (err) { toast('알림 켜기 실패: ' + (err.message || err), 5000); return false; } if (r !== 'granted') return false; }
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  await DB.pushSubscriptions.updateByEndpoint({ ['notify_' + k]: v }, sub.endpoint);
  return true;
}

function otaNum(s) {
    return parseInt(String(s).replace(/[^0-9]/g, ''), 10) || 0;
}

async function checkOTA(manual) {
  try {
    if (!isNative()) return { ok: false, reason: 'web' };
    const CU = (Cap && Cap.Plugins && Cap.Plugins.CapacitorUpdater) || window.CapacitorUpdater;
    if (!CU) return { ok: false, reason: 'no-plugin' };
    try { await CU.notifyAppReady(); } catch (_) {}
    const r = await fetch(OTA_MANIFEST + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return { ok: false, reason: 'fetch' };
    const m = await r.json();                                   // { version, url }
    if (!m || !m.version || !m.url) return { ok: false, reason: 'manifest' };
    // 실행 중 번들의 버전 = APP_VERSION (OTA가 index.html째 교체하므로 항상 최신 반영)
    const cur = otaNum(APP_VERSION);
    if (otaNum(m.version) <= cur) return { ok: true, updated: false, cur };   // 이미 최신
    // @capgo가 버전 문자열을 semver로 검증할 수 있어 숫자 기반 semver로 넘김
    const dlOpts = { url: m.url, version: '0.0.' + otaNum(m.version) };
    if (m.checksum) dlOpts.checksum = m.checksum;   // @capgo v6+는 zip SHA-256 체크섬 필수 (없으면 "Failed to download")
    const bundle = await CU.download(dlOpts);
    if (bundle && (bundle.id || bundle.version)) { await CU.set(bundle); return { ok: true, updated: true }; }  // set()이 적용+리로드
    return { ok: false, reason: 'download' };
  } catch (e) { try { console.warn('OTA', e); } catch (_) {} return { ok: false, reason: (e && e.message) || 'error' }; }
}

// 현재 활성 서비스워커의 버전을 물어봄 (설정 진단용)
function getSwVersion() {
  return new Promise(resolve => {
    const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!sw) return resolve(null);
    let done = false; const fin = v => { if (!done) { done = true; resolve(v); } };
    try { const ch = new MessageChannel(); ch.port1.onmessage = e => fin(e.data && e.data.swVersion); sw.postMessage('version', [ch.port2]); }
    catch (_) { return fin(null); }
    setTimeout(() => fin(null), 1200);
  });
}

async function openSettings() { settingsNav('menu'); }
/* ===== React 설정 시트 (web-react/src/Settings.jsx) — 화면 데이터 + 기존 동작을 actions로 ===== */
async function reactSettings(page, arg) {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isNativeApp = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
  const standalone = isNativeApp || matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const parent = isParent();
  const nav = (p, a) => settingsNav(p, a);
  // 엄마·아빠는 '엄마' / '아빠'로 따로 고름 (값 '0m' / '0d'). 내가 아빠면 엄마가 먼저 나옴
  const _pk = S.me && S.me.parent_kind === 'mom' ? [['0d', '👨 아빠 (배우자 · 관리자)'], ['0m', '👩 엄마 (배우자 · 관리자)']] : [['0m', '👩 엄마 (배우자 · 관리자)'], ['0d', '👨 아빠 (배우자 · 관리자)']];
  const chonOptsM = CHON_ASSIGN.flatMap(c => c === 0 ? _pk.map(([v, t]) => ({ v, t })) : [{ v: String(c), t: CHON[c].n }]);
  const chonParse = v => { const s = String(v); return { chon: s[0] === '0' && s.length <= 2 ? 0 : +s, kind: s === '0m' ? 'mom' : s === '0d' ? 'dad' : null }; };
  const sideOptsM = [{ v: 'P', t: '👨 아빠쪽' }, { v: 'M', t: '👩 엄마쪽' }];
  const sideLabel = s => s === 'M' ? '엄마쪽' : '아빠쪽';
  const A = { nav, back: () => nav('menu') };
  A.setBigText = on => { setBigText(on); return { bigText: bigTextLevel(), theme: themeNow() }; };
  A.setTheme = t => { setTheme(t); return { bigText: bigTextLevel(), theme: themeNow() }; };
  let m = { page: page || 'menu', key: (page || 'menu') + ':' + (arg || '') + ':' + Date.now(), bigText: bigTextLevel(), theme: themeNow() };
  if (m.page === 'babies') {
    Object.assign(m, { parent, canNewSpace: !(S.spaces || []).some(s => s.is_parent),
      babies: S.babies.map(b => ({ id: b.id, avatar: babyAvatarFor(b), first: b.baby_first, viewing: b.id === S.babyId,
        sub: (b.baby_gender === 'M' ? '남아' : b.baby_gender === 'F' ? '여아' : '성별 미설정') + (b.baby_birth ? ' · ' + b.baby_birth : b.due_date ? ' · 예정일 ' + b.due_date : ' · 생일을 넣어 주세요') })) });
    A.newSpace = () => { closeModal(); startNewSpace(); };
  } else if (m.page === 'baby') {
    const isNew = arg === 'new';
    const b = isNew ? { baby_first: '', baby_surname: '', baby_gender: null, baby_birth: '', baby_photo: '', feed_interval_min: 180 } : (S.babies.find(x => x.id === arg) || currentBaby() || {});
    Object.assign(m, { isNew, canDelete: S.babies.length > 1,
      baby: { id: isNew ? null : b.id, gender: b.baby_gender || null, surname: b.baby_surname || '', first: b.baby_first || '', birth: b.baby_birth || '', due: b.baby_birth ? '' : (b.due_date || ''), interval: b.feed_alarm === false ? 0 : (b.feed_interval_min || 180), photo: b.baby_photo || '', avatar: isNew ? babyAvatarURI(b.baby_gender) : babyAvatarFor(b) },
      defaultAvatar: { M: babyAvatarURI('M'), F: babyAvatarURI('F'), none: babyAvatarURI(null) },
      intervals: feedIntervals() });   // 0 = 수유 알림 끄기(간격은 서버에 그대로 남음)
    A.back = () => { applyBabyTheme(); nav('babies'); };
    A.previewTheme = g => setBoy(g === 'M');
    A.uploadBabyPhoto = async (id, f) => { toast('사진 올리는 중...');
      try { const blob = await cropSquare(f, 400); const path = `${S.me.user_id}/baby/${crypto.randomUUID()}.jpg`;
        const { error } = await DB.storage.upload(path, blob); if (error) throw error;
        const { error: e2 } = await DB.rpc.updateBaby({ p_id: id, p_photo: path }); if (e2) throw e2;
        await loadBabies(); renderHeader(); nav('baby', id); toast('사진을 바꿨어요');
      } catch (err) { toast('실패: ' + (err.message || err)); } };
    A.resetBabyPhoto = async id => { if (!await ask('기본 이미지로 바꿀까요?', { ok: '바꾸기' })) return; const { error } = await DB.rpc.updateBaby({ p_id: id, p_photo: '' }); if (error) return toast(error.message); await loadBabies(); renderHeader(); nav('baby', id); toast('기본 이미지로 바꿨어요'); };
    A.saveBaby = async o => {
      const a = { p_first: o.first, p_surname: o.surname, p_gender: o.gender, p_birth: o.birth || null, p_feed_interval_min: o.interval };
      if (o.isNew) { const { data, error } = await DB.rpc.addBaby(a); if (error) return toast(error.message);
        if (o.due && data) { const r = await DB.rpc.setBabyDue({ p_id: data, p_due: o.due }); if (r.error) toast('출산 예정일을 저장하지 못했어요. 아기 프로필에서 다시 넣어 주세요', 4000); }
        if (o.newFile && data) { try { const blob = await cropSquare(o.newFile, 400); const path = `${S.me.user_id}/baby/${crypto.randomUUID()}.jpg`;
          const { error: ue } = await DB.storage.upload(path, blob); if (!ue) await DB.rpc.updateBaby({ p_id: data, p_photo: path }); } catch (_) {} }
        await loadBabies(); loadAllBabies(); if (data) selectBaby(data); toast('아기를 추가했어요'); nav('babies'); }
      else { const { error } = await DB.rpc.updateBaby({ p_id: o.id, ...a }); if (error) return toast(error.message);
        if (o.due) { const r = await DB.rpc.setBabyDue({ p_id: o.id, p_due: o.due }); if (r.error) return toast('출산 예정일을 저장하지 못했어요. 다시 눌러 주세요'); }
        await loadBabies(); loadAllBabies(); applyBabyTheme(); renderHeader(); renderAlbum(); renderDay(); renderFeedStatus(); renderGuide(); scheduleNotify(); toast('저장했어요'); nav('babies'); }
    };
    A.deleteBaby = async (id, first) => {
      if (!await ask(`${first} 아기를 삭제할까요?\n되돌릴 수 없어요.`, { ok: '삭제', bad: true })) return;
      const { error } = await DB.rpc.deleteBaby({ p_id: id });
      if (error) return toast(error.message.includes('last_baby') ? '마지막 아기는 삭제할 수 없어요' : error.message);
      if (S.babyId === id) S.babyId = null; await loadBabies(); loadAllBabies(); applyBabyTheme(); renderHeader(); renderAlbum(); toast('삭제했어요'); nav('babies');
    };
    openReactSheet('settings', m, A); _modalThemeRestore = () => applyBabyTheme();   // 저장 안 하고 닫으면 실제 아기 테마로 원복
    return;
  } else if (m.page === 'invite') {
    Object.assign(m, { chonOpts: chonOptsM, sideOpts: sideOptsM, chonInfo: CHON_ASSIGN.map(c => ({ v: String(c), t: CHON[c].n, who: CHON[c].who, ex: CHON[c].ex })),
      canPick: isNative() || !!(navigator.contacts && navigator.contacts.select && window.ContactsManager) });
    A.pickContact = async () => {
      if (isNative()) { const r = await nativePickContact(); if (!r) return null;
        let dn = r.phone; if (dn.startsWith('82')) dn = '0' + dn.slice(2);
        if (!dn && !r.name) toast('이 연락처에서 번호·이름을 읽지 못했어요', 4000); else toast('불러왔어요' + (r.name ? ` · ${r.name}` : '') + (dn ? ` · ${fmtPhone(dn)}` : ''));
        return { phone: dn ? fmtPhone(dn) : '', name: r.name || '' }; }
      let sel; try { sel = await navigator.contacts.select(['name', 'tel'], { multiple: false }); }
      catch (err) { toast('연락처 불러오기 실패: ' + (err && err.message ? err.message : err), 5000); return null; }
      if (!Array.isArray(sel) || !sel.length) { toast('연락처를 가져오지 못했어요. 홈 화면에 설치한 앱에서 다시 시도해 주세요 (미리보기 창·일부 브라우저는 미지원)', 5000); return null; }
      const c = sel[0] || {}, tels = Array.isArray(c.tel) ? c.tel : (c.tel ? [c.tel] : []), names = Array.isArray(c.name) ? c.name : (c.name ? [c.name] : []);
      const rawTel = tels.find(t => digits(t).length >= 9) || tels[0] || '';
      let d = digits(rawTel); if (d.startsWith('82')) d = '0' + d.slice(2);
      const cname = names.find(x => x && String(x).trim());
      if (!d && !cname) toast('이 연락처에서 번호·이름을 읽지 못했어요 (' + (tels.length ? '번호 형식 문제' : '공유 항목 없음') + ')', 5000);
      else toast('불러왔어요' + (cname ? ` · ${String(cname).trim()}` : '') + (d ? ` · ${fmtPhone(d)}` : ''));
      return { phone: d ? fmtPhone(d) : '', name: cname ? String(cname).trim() : '' };
    };
    A.addInvite = async (phoneIn, label, chonV, side) => {
      const phone = digits(phoneIn); if (!/^01\d{8,9}$/.test(phone)) { toast('휴대폰 번호를 확인해주세요'); return false; }
      const { chon, kind } = chonParse(chonV); if (chon === 0) side = 'B';
      if (phone === S.me.phone) { toast('내 번호예요. 이미 들어와 있어요'); return false; }
      const had = personByPhone(phone);   // 이미 들어와 있는 사람을 다시 넣으면 관계가 바뀜 → 먼저 물어봄
      if (had && !await ask(`${had.nickname || '이 번호'}님은 이미 들어와 있어요.\n관계를 '${chon === 0 ? '부모' : CHON[chon].n}'(으)로 바꿀까요?`, { ok: '바꾸기' })) return false;
      const { error } = await DB.invites.upsert({ phone, label, chon, side, role: chon === 0 ? 'parent' : 'family', parent_kind: chon === 0 ? kind : null });
      if (error) { toast(error.message); return false; }
      setTimeout(() => shareInvite(phone), 0); return true;
    };
    A.loadInvites = async () => {
      const { data } = await DB.invites.select();
      const list = (data || []).slice().sort((a, b) => ((b.phone === S.me.phone) - (a.phone === S.me.phone)) || ((b.role === 'parent') - (a.role === 'parent')) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
      const joined = {}; Object.values(S.members).forEach(mm => { joined[mm.phone] = mm.nickname || '입장함'; });
      return list.map(i => ({ phone: i.phone, self: i.phone === S.me.phone, label: i.label || '', title: i.label || joined[i.phone] || '이름 없음', parent: i.role === 'parent',
        phoneText: fmtPhone(i.phone), joined: joined[i.phone] || '', chon: i.chon, side: i.side || 'B', kind: i.parent_kind || (personByPhone(i.phone) || {}).parent_kind || null, chonName: CHON[i.chon] ? CHON[i.chon].n : '' }));
    };
    A.inviteLabel = async (phone, label) => { const { error } = await DB.invites.updateByPhone({ label }, phone); if (error) toast(error.message); };
    A.inviteScope = async (phone, chonV, side) => { const { chon, kind } = chonParse(chonV); side = chon === 0 ? 'B' : (side || 'B');
      const { error } = await DB.rpc.setMemberScope({ p_phone: phone, p_chon: chon, p_side: side }); if (error) return toast(error.message);
      if (chon === 0 && kind) { const r = await DB.rpc.setMemberKind({ p_phone: phone, p_kind: kind }); if (r.error) return toast(r.error.message); }
      await loadMembers(); renderPeople(); renderChatAll?.(); toast(`${chon === 0 && kind ? (kind === 'mom' ? '엄마' : '아빠') : CHON[chon].n}${chon === 0 ? '' : ' · ' + sideShort(side)}(으)로 바꿨어요`); };
    A.shareInvite = phone => shareInvite(phone);
    A.deleteInvite = async phone => {
      const mem = Object.values(S.members).find(mm => mm.phone === phone), nm = (mem && mem.nickname) || '이 사람';
      if (!await ask(mem ? `${nm}님을 가족 앨범에서 내보낼까요?\n더 이상 이 가족의 사진·기록·대화에 접근할 수 없어요.\n(이미 올린 콘텐츠는 남아요)` : '이 초대를 삭제할까요?', { ok: mem ? '내보내기' : '삭제', bad: true })) return false;
      const { error } = await DB.invites.deleteByPhone(phone); if (error) { toast('실패: ' + error.message); return false; }
      await loadMembers(); renderPeople(); toast(mem ? `${nm}님을 내보냈어요` : '초대를 삭제했어요'); return true;
    };
  } else if (m.page === 'invitecode') {
    m.sideOpts = sideOptsM;
    const msg = c => `우리 아기 가족 앨범 "Gia"에 초대할게요! 👶\n\n① 앱 받기 (내 폰에 맞는 스토어로 열려요)\n${WEB_ORIGIN}/join?c=${c}\n\n② 번호 인증 후 '가족 초대코드' 칸에 아래 코드 입력\n${c}`;
    A.loadCodes = async () => { const { data } = await DB.rpc.listInviteCodes(); const list = Array.isArray(data) ? data : [];
      return list.map(c => ({ code: c.code, sub: `${CHON[c.chon] ? CHON[c.chon].n : '친구'}${c.chon === 0 ? '' : ' · ' + sideLabel(c.side)}${c.label ? ' · ' + c.label : ''}` })); };
    A.issueCode = async (chon, side, label) => {
      const { data, error } = await DB.rpc.issueInviteCode({ p_chon: chon, p_side: side, p_label: label });
      if (error) { toast('발급 실패: ' + error.message); return false; }
      try { if (data && data.code) await navigator.clipboard.writeText(data.code); } catch (_) {}
      toast(`코드 ${data && data.code ? data.code : ''} 발급·복사됨 (${CHON[chon].n} · ${sideLabel(side)})`, 3500); return true;
    };
    A.copyCode = async code => { try { await navigator.clipboard.writeText(code); toast('코드를 복사했어요'); } catch (_) { toast(code); } };
    A.shareCode = async code => { try { if (navigator.share || isNative()) await nativeShare({ text: msg(code) }); else { await navigator.clipboard.writeText(msg(code)); toast('초대 문구를 복사했어요'); } } catch (_) {} };
    A.revokeCode = async code => { if (!await ask('이 코드를 삭제할까요?\n이 코드로는 더 못 들어와요.', { ok: '삭제', bad: true })) return false; const { error } = await DB.rpc.revokeInviteCode({ p_code: code }); if (error) { toast('실패: ' + error.message); return false; } return true; };
  } else if (m.page === 'broadcast') {
    A.sendBroadcast = async (title, body, url) => {
      if (!await ask(`전체 사용자에게 공지를 보낼까요?\n\n[${title}]\n${body}`, { ok: '보내기' })) return null;
      try { const { error } = await DB.rpc.sendBroadcast({ p_title: title, p_body: body || null, p_url: url || './' }); if (error) throw error;
        toast('공지를 보냈어요 📢', 3000); nav('menu'); return {};
      } catch (err) { const msg = String(err.message || err); return { error: msg.includes('not_admin') ? '관리자만 보낼 수 있어요.' : '발송 실패: ' + msg }; }
    };
  } else if (m.page === 'blocks') {
    A.loadBlocks = async () => { await loadBlocks(); return [...(S.blocked || [])].map(ph => { const mm = personByPhone(ph); return { phone: ph, name: mm?.nickname || fmtPhone(ph), phoneText: fmtPhone(ph) }; }); };
    A.unblock = async ph => { try { const { error } = await DB.rpc.unblockUser({ p_phone: ph }); if (error) throw error; S.blocked.delete(ph); } catch (e) { toast('실패: ' + (e.message || e)); } try { renderAlbum(); renderChatAll(); } catch (_) {} };
  } else if (m.page === 'widget') {
    await wgPull(); const st = await wgStatus(), c = wgCfg(), here = !c.fam || c.fam === ACTIVE_FAM, sp = (S.spaces || []).find(s => s.family_id === c.fam), b0 = S.babies.find(b => b.id === ((here && c.baby) || S.babyId)) || {};
    Object.assign(m, { ios: !!(st && st.ios), siri: !!(st && st.siri), live: st && isParent() ? st.live : null, card: !!(st && st.card && isParent()), row: !!(st && st.ios && fileDirect()), now: !!(st && st.now), placed: st ? st.placed : 0, role: wgRole(), here, otherName: here ? '' : `${(sp && sp.baby_name) || '다른 가족'}네`, quick: here ? wgQuick(c) : false,
      name: b0.baby_first || b0.baby_name || '아기', auto: arg === 'add', baby: b0.id || '',
      babies: S.babies.length > 1 ? S.babies.map(b => ({ v: b.id, t: b.baby_first || b.baby_name || '아기' })) : null });
    const mine = async () => { let c = wgCfg(); if (c.fam !== ACTIVE_FAM || !c.tok) { if (!(await wgSync(true))) return null; c = wgCfg(); } return c; };   // 설정을 바꾸려면 먼저 이 가족용으로 준비
    A.add = () => wgAdd();
    A.setQuick = async on => { const c = await mine(); if (!c) return false; c.quick = !!on; wgSave(c); await wgSync(); return wgQuick(c); };
    A.setBaby = async id => { const c = await mine(); if (!c) return; c.baby = id; wgSave(c); await wgSync(false, true); };
    A.setLive = async on => { const P = wgPlugin(); if (!P || !(await mine())) return !on; try { const r = await P.live({ on }); return !!(r && r.on); } catch (_) { return !on; } };   // 수유할 때 잠금화면 큰 카드 (아이폰)
    A.useHere = async () => { await wgSync(true); nav('widget'); };
  } else if (m.page === 'install') {
    Object.assign(m, { ios: isIOS, canPrompt: !!deferredInstall });
    A.installNow = async () => { deferredInstall.prompt(); deferredInstall = null; closeModal(); };
  } else {
    m.page = 'menu';
    Object.assign(m, { nickname: S.me.nickname, phoneText: fmtPhone(S.me.phone), chonName: CHON[S.me.chon ?? 99].n,
      roleText: parent ? '부모 (모든 사진 보기·기록·사진 올리기)' : `${CHON[S.me.chon ?? 99].n}에게 공개된 사진을 볼 수 있어요`,
      parent, babySub: S.babies.length > 1 ? `아기 ${S.babies.length}명` : S.fam.baby_name, admin: isDev(), standalone, widget: !!wgPlugin() && wgRole() !== 'none' });
    Object.assign(A, {
      profile: () => openProfile(S.me.user_id), noti: () => openNotiSettings(),
      version: async () => isNative() ? { text: APP_VERSION, native: true, ...(await appBuild()) } : { text: (await getSwVersion()) || APP_VERSION || '알 수 없음' },
      checkUpdate: async () => {
        if (isNative()) { toast('업데이트 확인 중…'); const res = await checkOTA(true);
          if (res && res.updated) toast('새 버전을 받았어요! 곧 자동 새로고침돼요 ✨', 4000);
          else if (res && res.ok) toast('이미 최신 버전이에요 👍', 3000);
          else toast('업데이트 확인 실패' + (res && res.reason ? ` (${res.reason})` : '') + ' · 잠시 후 다시 시도해주세요', 5000); return; }
        try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.update(); } catch (_) {}
        toast('업데이트를 확인했어요. 새 버전이 있으면 잠시 후 자동 적용돼요. 안 되면 앱을 완전히 닫았다 다시 열어주세요.', 4000); },
      logout: async () => { if (!await ask('이 기기에서 나갈까요?\n다시 들어오려면 번호 인증이 필요해요.', { ok: '나가기', bad: true })) return; await wgClear(); await msgStoreClear(); clearActiveFam(); localStorage.setItem('jia_relog', '1'); setTimeout(() => location.reload(), 120); },
      deleteAccount: () => accountDelete(),
    });
  }
  openReactSheet('settings', m, A);
}
async function settingsNav(page, arg) {
  return reactSettings(page, arg);
}
async function shareInvite(phone) {
  const url = WEB_ORIGIN + '/join';   // 초대 링크: 기기에 맞는 스토어로 안내하는 페이지 (실제 도메인)
  // 공유 시트로 보내기 (카톡·문자 등에서 선택)
  const text = `[Gia · ${S.fam.baby_name} 가족 앨범] 👶\n${shortName()}의 사진과 하루를 함께 봐요!\n\n📲 앱 받기 (내 폰에 맞는 스토어로 열려요)\n${url}\n\n앱에서 이 전화번호(${fmtPhone(phone)})로 본인 인증하면 바로 들어와요.`;
  await nativeShare({ title: `${shortName()} 가족 앨범`, text, url });
}

/* 화면 계산 profile → src/models/profile.js (처음 쓸 때 한 번 만듦) */
var _PROFILE_M = null;   // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function PROFILE_M() { return _PROFILE_M || (_PROFILE_M = GiaReact.models.createProfile({
    get S() { return S; },
    get samePerson() { return samePerson; },
    get familyLeaders() { return familyLeaders; },
    get mstat() { return mstat; },
    get giaTemp() { return giaTemp; },
    get tempBand() { return tempBand; },
    get CHON() { return CHON; },
    get shortAgo() { return shortAgo; },
    get avUrl() { return avUrl; },
    get likeUids() { return likeUids; },
    get isVid() { return isVid; },
    get urlOf() { return urlOf; },
    get dispUrl() { return dispUrl; } })); }
function profileModel(...a) { return PROFILE_M().profileModel(...a); }

/* 화면 계산 family → src/models/family.js (처음 쓸 때 한 번 만듦) */
var _FAMILY_M = null;   // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function FAMILY_M() { return _FAMILY_M || (_FAMILY_M = GiaReact.models.createFamily({
    get ageDays() { return ageDays; },
    get dueLabel() { return dueLabel; },
    get dkey() { return dkey; },
    get ageLabel() { return ageLabel; },
    get currentBaby() { return currentBaby; },
    get S() { return S; },
    get isParent() { return isParent; },
    get ACTIVE_FAM() { return ACTIVE_FAM; }, set ACTIVE_FAM(v) { ACTIVE_FAM = v; },
    get babyAvatarFor() { return babyAvatarFor; },
    get isDev() { return isDev; } })); }
function babyNavModel(...a) { return FAMILY_M().babyNavModel(...a); }
