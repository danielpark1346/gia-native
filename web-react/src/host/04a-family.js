/* 가족: 역할·아기 고르기·초대·신고·차단 */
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

function applyBabyTheme() {
  setBoy(S.fam.baby_gender === 'M');
}

function ageLabel(n) {
  return n === 0 ? '태어난 날 🎉' : `생후 ${n}일`;
}

// 태어나기 전: 'D-46' (예정일 당일은 '예정일이에요', 지나면 '예정일 +3일')
function dueLabel() {
  const d = S.fam.baby_birth ? null : S.fam.due_date;
  if (!d) return '';
  const n = Math.round((Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') - Date.parse(dkey(new Date()) + 'T00:00:00Z')) / 864e5);
  return n > 0 ? `D-${n}` : n === 0 ? '오늘 예정일 🎉' : `예정일 +${-n}일`;
}
// 엄마·아빠에게 물어보기: 예정일이 됐으면 태어났는지(7일에 한 번), 생일이 아예 비어 있으면 넣어 달라고(한 번만)
async function babyInfoAsk() {
  if (
    !isParent() ||
    !S.me ||
    document.hidden ||
    document.querySelector('.ask') ||
    !document.getElementById('modal')?.classList.contains('hidden') ||
    S.chatView === 'room'
  )
    return;
  const today = dkey(new Date()),
    b = S.babies.find(x => !x.baby_birth && (!x.due_date || x.due_date <= today));
  if (!b) return;
  const nm = b.baby_first || b.baby_name || '아기',
    k = 'gia_born_ask_' + b.id,
    at = LS.get(k, 0);
  if (at && (!b.due_date || Date.now() - at < 7 * 864e5)) return;
  LS.set(k, Date.now());
  if (
    await ask(
      b.due_date
        ? `${nm}, 태어났나요?\n생년월일을 넣으면 개월 수에 맞춰 예방접종과 성장을 알려드려요.`
        : `${nm} 생일을 넣어 주세요\n개월 수에 맞춰 예방접종과 성장을 알려드려요.`,
      { ok: b.due_date ? '네, 생일 넣기' : '생일 넣기', no: b.due_date ? '아직이에요' : '나중에' },
    )
  )
    settingsNav('baby', b.id);
}
// keepGod: 앱을 켤 때만 true. 그 밖의 전환(스페이스 이동·초대 수락)은 '다른 가족 둘러보기'를 끝냄
function setActiveFam(fid, keepGod) {
  if (!keepGod) {
    try {
      localStorage.removeItem('jia_godfam');
    } catch (_) {}
  }
  ACTIVE_FAM = fid || '';
  if (fid) {
    localStorage.setItem('jia_familyId', fid);
    if (MY_UID) localStorage.setItem('jia_fam_uid', MY_UID);
  }
}
async function accountDelete() {
  // 설정과 '들어갈 스페이스가 없어요' 화면에서 같이 씀
  if (
    !(await ask(
      '정말 회원탈퇴 하시겠어요?\n\n내가 만든 가족 공간의 사진·기록·스토리·대화가 모두 영구 삭제되고 되돌릴 수 없어요.\n다른 스페이스에 남긴 글과 대화는 그 가족의 기록이라 남아요. 지우고 싶으면 탈퇴하기 전에 지워 주세요.\n\n전화번호는 지워지고, 다시 가입하면 새 회원이 돼요.',
      { ok: '계속', bad: true },
    ))
  )
    return;
  if (!(await ask('확인을 위해 "탈퇴"라고 써 주세요', { ok: '회원탈퇴', bad: true, type: '탈퇴' }))) return;
  try {
    toast('계정을 삭제하는 중…');
    await wgClear();
    const { error } = await DB.rpc.deleteAccount();
    if (error) throw error;
    try {
      ['jia_familyId', 'jia_fam_uid', 'jia_babyId', 'jia_openRoom', 'gia_onb'].forEach(k => localStorage.removeItem(k));
    } catch (_) {}
    await msgStoreClear();
    try {
      await DB.auth.signOut();
    } catch (_) {}
    try {
      Object.keys(localStorage)
        .filter(k => /^sb-.*-auth-token/.test(k))
        .forEach(k => localStorage.removeItem(k));
    } catch (_) {}
    toast('회원탈퇴가 완료됐어요', 3000);
    setTimeout(() => location.reload(), 800);
  } catch (err) {
    toast('탈퇴 실패: ' + (err.message || err), 5000);
  }
}
function clearActiveFam() {
  ACTIVE_FAM = '';
  ['jia_familyId', 'jia_fam_uid', 'jia_babyId'].forEach(k => localStorage.removeItem(k));
}

/* =========================================================
 *  메인
 * ========================================================= */
function applyRoleUI() {
  RF.body.parent = isParent();
  RF.body.god = isGod();
  RF.body.friend = isFriendMe();
  renderAppEnv();
  renderTodayR();
  renderFeedR();
  return;
}

// 내 번호로 온 '초대 요청'(할머니·할아버지·가족이 먼저 가입해서 보낸 것) → 초대할지 묻는 카드. + 내가 이 공간을 맡아 둔 사람인지
async function checkJoinAsks() {
  try {
    const { data } = await DB.rpc.familyAsks();
    S.keeper = !!(data && data.keeper);
    const list = isParent() && data && Array.isArray(data.asks) ? data.asks : [];
    if (!list.length) return;
    if (RF.modal && RF.modal.open) return setTimeout(checkJoinAsks, 20000); // 다른 창이 열려 있으면 조금 뒤에
    const a = list[0],
      who = (a.name || '').trim() || '가족',
      jong = (a.label.charCodeAt(a.label.length - 1) - 0xac00) % 28,
      asWho = a.label + (jong > 0 && jong !== 8 ? '으로' : '로'), // 할머니로 · 삼촌으로
      answer = async ok => {
        const { data: r, error } = await DB.rpc.askAnswer({ p_id: a.id, p_ok: ok });
        closeModal();
        if (error || !r || !r.ok) return toast(error ? '처리하지 못했어요. 잠시 후 다시 해 주세요' : '이미 끝난 요청이에요');
        toast(ok ? `${who}님을 ${asWho} 초대했어요. 곧 들어와요 ✨` : '요청을 받지 않았어요');
        if (ok)
          try {
            await loadMembers();
          } catch (_) {}
        setTimeout(checkJoinAsks, 800);
      };
    return openReactSheet(
      'joinAsk',
      {
        key: a.id,
        who,
        as: (a.side === 'P' ? '아빠 쪽 ' : a.side === 'M' ? '엄마 쪽 ' : '') + asWho,
        p4: a.p4,
        fname: shortName(),
        count: list.length,
      },
      {
        accept: () => answer(true),
        decline: async () => {
          if (await ask(`${who}님의 요청을 받지 않을까요?`, { ok: '받지 않기', bad: true })) answer(false);
        },
      },
    );
  } catch (_) {}
}

async function checkPendingInvites() {
  // 내 번호로 온, 아직 수락 안 한 가족 초대 → 수락/거절 카드
  try {
    const { data } = await DB.rpc.myPendingInvites();
    const list = Array.isArray(data) ? data : [];
    if (!list.length) return;
    const inv = list[0];
    const fname = String(inv.baby_first || inv.baby_name || '가족');
    const roleTxt = (inv.label || '').trim() || (inv.role === 'parent' ? '부모' : (CHON[inv.chon ?? 99] && CHON[inv.chon ?? 99].n) || '가족');
    return openReactSheet(
      'pendingInvite',
      { key: inv.family_id, fname, role: roleTxt, count: list.length },
      {
        accept: async () => {
          const { error } = await DB.rpc.acceptInvite({ p_family_id: inv.family_id });
          if (error) return toast(error.message.includes('not_invited') ? '초대가 만료됐어요' : error.message);
          closeModal();
          try {
            localStorage.removeItem('jia_babyId');
          } catch (_) {}
          setActiveFam(inv.family_id);
          toast(`${fname}네 가족에 들어왔어요 ✨`);
          setTimeout(() => location.reload(), 600);
        },
        decline: async () => {
          if (!(await ask(`${fname}네 가족 초대를 거절할까요?`, { ok: '거절', bad: true }))) return;
          await DB.rpc.declineInvite({ p_family_id: inv.family_id });
          closeModal();
          toast('초대를 거절했어요');
          setTimeout(checkPendingInvites, 500);
        },
      },
    );
  } catch (_) {}
}
function loadFamily() {
  return FAMILY_DATA().loadFamily();
}
// 아기 기본 프로필 아바타 (남/여) — 사진 없을 때 그럴싸한 아기 얼굴 SVG
function babyAvatarURI(gender) {
  const boy = gender === 'M';
  const bg = boy ? '#BFDBFF' : '#FFC9DD',
    bg2 = boy ? '#9AC4FF' : '#FFB0CC';
  const skin = '#FADCC4',
    hair = boy ? '#6B4A34' : '#7A5240',
    cheek = '#FF9FBC';
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>` +
    `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${bg}'/><stop offset='1' stop-color='${bg2}'/></linearGradient></defs>` +
    `<rect width='100' height='100' rx='50' fill='url(#g)'/>` +
    `<ellipse cx='50' cy='58' rx='27' ry='26' fill='${skin}'/>` +
    `<path d='M27 52 Q30 26 50 25 Q70 26 73 52 Q73 36 50 35 Q27 36 27 52Z' fill='${hair}'/>` +
    `<path d='M46 27 q4 -7 9 -2' stroke='${hair}' stroke-width='4' stroke-linecap='round' fill='none'/>` +
    `<circle cx='40' cy='57' r='3' fill='#4A3728'/><circle cx='60' cy='57' r='3' fill='#4A3728'/>` +
    `<circle cx='39.2' cy='56' r='.9' fill='#fff'/><circle cx='59.2' cy='56' r='.9' fill='#fff'/>` +
    `<circle cx='36' cy='65' r='4.2' fill='${cheek}' opacity='.55'/><circle cx='64' cy='65' r='4.2' fill='${cheek}' opacity='.55'/>` +
    `<path d='M44 66 q6 5 12 0' stroke='#D98466' stroke-width='2.4' stroke-linecap='round' fill='none'/>` +
    `</svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
function currentBaby() {
  return S.babies.find(b => b.id === S.babyId) || S.babies[0] || null;
}

function byBaby(q) {
  return S.babyId ? q.eq('baby_id', S.babyId) : q;
} // 쿼리에 현재 아기 필터

function mirrorBaby() {
  // 선택 아기를 S.fam에 반영 → 기존 코드(shortName/theme/guide/태그/수유간격)가 그대로 따라감
  const b = currentBaby();
  if (!b) return;
  S.fam.baby_name = b.baby_name;
  S.fam.baby_first = b.baby_first;
  S.fam.baby_surname = b.baby_surname;
  S.fam.baby_gender = b.baby_gender;
  S.fam.baby_birth = b.baby_birth;
  S.fam.due_date = b.baby_birth ? null : b.due_date || null;
  S.fam.baby_photo = b.baby_photo;
  S.fam.feed_interval_min = b.feed_interval_min || S.fam.feed_interval_min;
}

function babyAvatarFor(b) {
  return (b && b.baby_photo && urlOf(b.baby_photo)) || babyAvatarURI(b && b.baby_gender);
}

function selectBaby(id) {
  if (!id || id === S.babyId) return;
  const ab = (S.allBabies || []).find(x => x.id === id);
  if (ab && ab.family_id && ab.family_id !== ACTIVE_FAM) {
    // 다른 가족의 아기 → 공간 전환(안전하게 리로드)
    LS.set('jia_babyId', id);
    setActiveFam(ab.family_id);
    location.reload();
    return;
  }
  S.babyId = id;
  LS.set('jia_babyId', id);
  mirrorBaby();
  applyBabyTheme();
  renderHeader();
  try {
    renderAlbum();
    loadDay();
    loadFeeds();
    loadGrowth();
  } catch (_) {} // 선택 아기의 수유·하루·성장 리로드
  toast(`${shortName()} 보는 중`, 1400);
}
function startNewSpace() {
  SCR.acct = null;
  SCR.reset++;
  return show('create');
}
// React 아기 칩·전환 메뉴 (web-react/src/Album.jsx BabyNav) — renderBabyNav·buildBabyMenu와 같은 계산
function renderBabyNav() {
  GiaReact.live($('#babyNav'), 'babyNav', { get: () => babyNavModel() }, babyNavActions);
  return;
}
// 👑 모든 가족(테넌트) 목록에서 선택해 읽기 전용으로 진입
async function openGodFamilies() {
  if (!S.me || !isDev()) return;
  // god 모드 켜기(서버 RLS 읽기 허용) — 아직 꺼져있으면
  if (!isGod()) {
    S.dev = { chon: 'god' };
    LS.set('jia_dev', S.dev);
    try {
      await DB.rpc.setGod2();
    } catch (_) {}
    applyRoleUI();
    renderDevBar();
  }
  return openReactSheet(
    'godFamilies',
    { key: 'gf' },
    {
      load: async () => {
        const { data } = await DB.rpc.allSpaces();
        const fams = Array.isArray(data) ? data : [];
        return fams.map(f => ({
          id: f.family_id,
          name: f.baby_name || '가족',
          sub: `멤버 ${f.member_cnt || 0}명 · ${f.family_id === (VFAM || ACTIVE_FAM) ? '보는 중' : '코드 ' + (f.invite_code || '')}`,
        }));
      },
      pick: fid => {
        try {
          localStorage.setItem('jia_godfam', fid);
          localStorage.removeItem('jia_babyId');
          localStorage.removeItem(CKEY);
        } catch (_) {}
        toast('가족으로 이동 중…', 1200);
        setTimeout(() => location.reload(), 500);
      },
    },
  );
}
// 가족 데이터(회원·가족·아기·차단)는 web-react/src/data/familyData.js 가 맡음
function FAMILY_DATA() {
  return FAMILY_DATA.v || (FAMILY_DATA.v = GiaReact.familyData.createFamilyData({ db: DB, st: S, sign: ps => signUrls(ps, VFAM || undefined) }));
}
async function loadMembers() {
  const r = await FAMILY_DATA().loadMembers();
  await loadPeers();
  return r;
}
// 친구끼리 보이기: 같은 쪽 친구의 이름·사진만 받아 둠(전화번호는 서버가 주지 않음).
// 번호 대신 'peer:계정' 을 열쇠로 써서 이름·사진 찾기(nameOf·avUrl)가 그대로 되게 함. 대화·프로필 대상은 아님
async function loadPeers() {
  S.peers = {};
  if (!isFriendMe()) return;
  try {
    const { data } = await DB.rpc.friendPeers();
    (data || []).forEach(m => {
      if (!m.user_id || S.members[m.user_id] || isBlockedUid(m.user_id)) return;
      const key = 'peer:' + m.user_id;
      S.peers[m.user_id] = { ...m, phone: key, role: 'family', chon: 99, _peer: true };
      if (!S.phoneOf[m.user_id]) S.phoneOf[m.user_id] = key;
      S.memByPhone[S.phoneOf[m.user_id]] ||= S.peers[m.user_id];
    });
    await signUrls(
      Object.values(S.peers)
        .map(m => m.avatar_path)
        .filter(Boolean),
    );
  } catch (_) {}
}
// ===== 신고 · 차단 (UGC 안전장치) =====
function loadBlocks() {
  return FAMILY_DATA().loadBlocks();
}
function isBlockedUid(uid) {
  const m = S.members[uid];
  return !!(m && isBlockedPhone(m.phone));
}
function reportUser(phone, nick) {
  reportContent('user', phone, phone, nick);
}
function openUserActions(phone, nick) {
  if (!phone) return;
  return openReactSheet(
    'userActions',
    { key: phone, blocked: isBlockedPhone(phone) },
    { report: () => reportUser(phone, nick), block: () => toggleBlock(phone, nick) },
  );
}
function reportContent(type, id, targetPhone, label) {
  return openReactSheet(
    'report',
    { key: type + ':' + id, label },
    {
      pick: async r => {
        try {
          const { error } = await DB.rpc.reportContent({
            p_type: type,
            p_id: String(id),
            p_target_phone: targetPhone || null,
            p_reason: r,
            p_family_id: ACTIVE_FAM || null,
          });
          if (error) throw error;
        } catch (e) {
          return toast('신고를 보내지 못했어요. 잠시 후 다시 시도해 주세요');
        }
        closeModal();
        toast('신고가 접수됐어요. 24시간 내 검토할게요.', 3500);
      },
    },
  );
}
async function toggleBlock(phone, nick) {
  if (!phone) return;
  const blocked = isBlockedPhone(phone);
  if (blocked) {
    if (!(await ask(`${nick} 차단을 해제할까요?`, { ok: '해제' }))) return;
    try {
      const { error } = await DB.rpc.unblockUser({ p_phone: phone });
      if (error) throw error;
    } catch (e) {
      return toast('실패: ' + (e.message || e));
    }
    S.blocked.delete(phone);
    toast('차단을 해제했어요');
  } else {
    if (!(await ask(`${nick}님을 차단할까요?\n서로의 게시물·댓글·메시지가 보이지 않게 돼요.`, { ok: '차단', bad: true }))) return;
    try {
      const { error } = await DB.rpc.blockUser({ p_phone: phone });
      if (error) throw error;
    } catch (e) {
      return toast('실패: ' + (e.message || e));
    }
    (S.blocked ||= new Set()).add(phone);
    toast(`${nick}님을 차단했어요`);
  }
  closeModal();
  try {
    renderAlbum();
    renderChatAll();
  } catch (_) {}
}

function openRename() {
  return openReactSheet(
    'rename',
    { key: 'ren', nick: S.me.nickname, parent: S.me.role === 'parent', kind: S.me.parent_kind || '' },
    {
      save: async (v, kind) => {
        const { error } = await DB.rpc.setNickname({ p_nickname: v });
        if (error) return error.message;
        if (kind && kind !== (S.me.parent_kind || '')) {
          const r = await DB.rpc.setParentKind({ p_kind: kind });
          if (r.error) return r.error.message;
          S.me.parent_kind = kind;
        }
        S.me.nickname = v;
        await loadMembers();
        renderHeader();
        renderAlbum();
        renderChat();
        renderDay();
        famTrack({ nickname: v, at: Date.now() });
        closeModal();
        toast('이름을 바꿨어요');
        return null;
      },
    },
  );
}

async function prefetchViewed() {
  const it = S.viewed.items[S.viewed.idx];
  if (!it || it.book || S.mediaCache[it.src] !== undefined) return;
  if (it.video) {
    S.mediaCache[it.src] = false;
    return;
  } // 영상은 링크 공유(대용량)
  S.mediaCache[it.src] = null; // 진행중 표시
  try {
    const blob = await (await fetch(it.src)).blob();
    const ext = it.video
      ? /webm/.test(blob.type)
        ? 'webm'
        : /quicktime|mov/.test(blob.type)
          ? 'mov'
          : 'mp4'
      : /png/.test(blob.type)
        ? 'png'
        : 'jpg';
    S.mediaCache[it.src] = new File([blob], `${(it.name || 'gia').replace(/[^\w.-]+/g, '_')}.${ext}`, {
      type: blob.type || (it.video ? 'video/mp4' : 'image/jpeg'),
    });
  } catch (e) {
    S.mediaCache[it.src] = false;
  } // 실패(보통 CORS) → 링크 공유로
}
