/* 가족: 온도·프로필·알림 설정값 */

function sideSec(s) {
  return (BT[s] || 0) + (BT.side === s ? (Date.now() - BT.sideAt) / 1000 : 0);
}

// 가족 전체 각 부문 1등(사람 기준 합산) 전화번호: 방문·체류·좋아요받음·스토리·댓글·게시물
function mstat(k, uids) {
  return uids.reduce((a, u) => a + (((S.mstats || {})[k] || {})[u] || 0), 0);
}

function familyLeaders() {
  const byPhone = {},
    u2p = {};
  Object.values(S.members).forEach(m => {
    if (!m.phone) return;
    u2p[m.user_id] = m.phone;
    const b = byPhone[m.phone] || (byPhone[m.phone] = { v: 0, a: 0, posts: 0, likes: 0, comments: 0, stories: 0 });
    b.v += m.visit_count || 0;
    b.a += m.active_sec || 0;
  });
  if (S.mstats)
    Object.entries(u2p).forEach(([uid, ph]) => {
      const b = byPhone[ph];
      if (b) {
        b.posts += mstat('posts', [uid]);
        b.likes += mstat('likeGot', [uid]);
      }
    });
  else
    (S.posts || []).forEach(p => {
      const ph = u2p[p.created_by];
      if (ph && byPhone[ph]) {
        byPhone[ph].posts++;
        byPhone[ph].likes += (p.post_likes || []).length;
      }
    });
  Object.entries(S.cmtByUid || {}).forEach(([uid, n]) => {
    const cp = u2p[uid];
    if (cp && byPhone[cp]) byPhone[cp].comments += n;
  });
  (S.stories || []).forEach(s => {
    const ph = u2p[s.created_by];
    if (ph && byPhone[ph]) byPhone[ph].stories++;
  });
  const top = k => {
    let bp = null,
      bm = 0;
    for (const [ph, b] of Object.entries(byPhone))
      if (b[k] > bm) {
        bm = b[k];
        bp = ph;
      }
    return bp;
  };
  return {
    visitKing: top('v'),
    timeKing: top('a'),
    likeKing: top('likes'),
    storyKing: top('stories'),
    commentKing: top('comments'),
    postKing: top('posts'),
  };
}
// 가족 전체의 관심온도 랭킹 (사람 기준 합산, 온도 높은 순)
function giaRanking() {
  const byPhone = {};
  Object.values(S.members).forEach(m => {
    if (!m.phone) return;
    const b = byPhone[m.phone] || (byPhone[m.phone] = { phone: m.phone, uids: [], nick: m.nickname || '가족', visits: 0, active: 0, seen: null });
    b.uids.push(m.user_id);
    b.visits += m.visit_count || 0;
    b.active += m.active_sec || 0;
    if (m.last_seen && (!b.seen || m.last_seen > b.seen)) b.seen = m.last_seen;
    if (m.nickname) b.nick = m.nickname;
  });
  const now = Date.now();
  return Object.values(byPhone)
    .map(b => {
      const daysAway = b.seen ? Math.floor((now - new Date(b.seen)) / 864e5) : null;
      const pc = S.mstats ? mstat('posts', b.uids) : S.posts.filter(p => b.uids.includes(p.created_by)).length;
      const cc = b.uids.reduce((a, u) => a + ((S.cmtByUid || {})[u] || 0), 0);
      const lk = S.mstats
        ? mstat('likeGave', b.uids)
        : S.posts.reduce((a, p) => a + (p.post_likes || []).filter(l => b.uids.includes(l.user_id)).length, 0);
      const sc = (S.stories || []).filter(s => b.uids.includes(s.created_by)).length;
      return { phone: b.phone, uid: b.uids[0], nick: b.nick, temp: giaTemp(b.visits, b.active, daysAway, pc, cc, lk, sc) };
    })
    .sort((a, b) => b.temp - a.temp);
}
function giaTemp(visits, activeSec, daysAway, posts, comments, likes, stories) {
  const raw =
    (visits || 0) * 0.6 + ((activeSec || 0) / 3600) * 1.2 + (posts || 0) * 1.2 + (comments || 0) * 0.6 + (likes || 0) * 0.5 + (stories || 0) * 1.0; // 방문·체류·게시물·댓글·하트·스토리
  const up = (99 - GIA_BASE_TEMP) * (1 - Math.exp(-raw / 700)); // 활동할수록 36.5° 위로 상승(점근 99°) — 상승 난이도 5배
  const decay = daysAway != null && daysAway > 1 ? (daysAway - 1) * 2 : 0; // 안 오면 천천히 식어요
  return Math.max(0, Math.min(99, Math.round((GIA_BASE_TEMP + up - decay) * 10) / 10));
}
function openAvatarChooser() {
  // 카메라/사진변경 → 선택 모달 (갤러리 / 기본이미지로)
  const hasPhoto = !!avUrl(S.me.user_id);
  return openReactSheet(
    'avatarChooser',
    { key: 'ac', hasPhoto },
    {
      back: () => openProfile(S.me.user_id),
      upload: async f => {
        toast('프로필 사진 올리는 중...');
        try {
          const blob = await cropSquare(f, 400);
          const path = `${S.me.user_id}/avatar/${crypto.randomUUID()}.jpg`;
          const { error } = await DB.storage.upload(path, blob);
          if (error) throw error;
          const { error: e2 } = await DB.rpc.setProfile({ p_avatar_path: path, p_bio: null });
          if (e2) throw e2;
          await loadMembers();
          refreshPeopleUI();
          renderHeader();
          openProfile(S.me.user_id);
          toast('프로필 사진을 바꿨어요');
        } catch (err) {
          toast('실패: ' + (err.message || err));
        }
      },
      reset: async () => {
        if (!(await ask('프로필 사진을 기본 이미지로 바꿀까요?', { ok: '바꾸기' }))) return;
        const { error } = await DB.rpc.setProfile2();
        if (error) return toast(error.message);
        await loadMembers();
        refreshPeopleUI();
        renderHeader();
        openProfile(S.me.user_id);
        toast('기본 이미지로 바꿨어요');
      },
    },
  );
}
function openProfile(uid) {
  {
    const pm = profileModel(uid);
    if (!pm) return;
    const { _uids: uids, _m: m } = pm;
    delete pm._uids;
    delete pm._m;
    openReactSheet(
      'profile',
      pm,
      {
        viewAvatar: () => {
          const u = avUrl(uid);
          if (u) openViewer(u, { name: 'profile' });
        },
        visitHistory: () => openVisitHistory(uids, m),
        dm: () => openDM(uid),
        more: () => openUserActions(m.phone, m.nickname || '가족'),
        changePhoto: () => openAvatarChooser(),
        rename: () => openRename(),
        saveBio: async bio => {
          const { error } = await DB.rpc.setProfile({ p_avatar_path: null, p_bio: bio });
          if (error) return toast(error.message);
          await loadMembers();
          openProfile(S.me.user_id);
          toast('소개를 저장했어요');
        },
        // 사진·영상 게시물: 앨범에서 크게 보기처럼 바로 펼침(프로필은 그대로 → 닫으면 다시 프로필). 글만 있는 게시물은 예전처럼 그 게시물로 이동
        goPost: pid => {
          const p = S.posts.find(x => x.id === pid);
          if (p && (p.post_photos || []).length) return openViewer(postGallery(p), { idx: 0 });
          closeModal();
          goToPost(pid);
        },
      },
      true,
    );
    return;
  }
}
function refreshPeopleUI() {
  renderHeader();
  renderAlbum();
  renderChat();
  renderDay();
}

function famOut() {
  return S.famOut || new Set();
}

// 그룹 대화방(가족·친가·외가)은 "가까운 가족"만 — 부모(chon0)·가족(chon1). 친척(2)·친구(99)는 제외.
/* 친구(99촌, 부모 아님): 대화·게시물·스토리만 — 하루/성장/일정/건강 기록은 서버에서 안 보임 */
function isFriendMe() {
  return !!S.me && !isGod() && !isParent() && myChonEff() >= 99;
}

function myChonEff() {
  return isGod() ? 0 : S.dev && S.dev.chon !== 'god' ? S.dev.chon : (S.me?.chon ?? 99);
}

function isCloseFam(m) {
  return m.role === 'parent' || (m.chon ?? 99) <= 1;
}

function inFamily() {
  return myChonEff() <= 1 && !famOut().has(S.me.phone);
}

function kindPrev(k) {
  return k === 'poll'
    ? '📊 투표'
    : k === 'post'
      ? '📷 게시물'
      : k === 'image'
        ? '📷 사진'
        : k === 'video'
          ? '🎬 영상'
          : k === 'sticker'
            ? '😊 스티커'
            : k === 'file'
              ? '📄 파일'
              : k === 'storyreply'
                ? '💬 스토리 답장'
                : '';
}

// 홈(메인) 스페이스 = 내가 부모인(=첫번째로 등록한) 가족. 채팅 인박스는 항상 이 가족 기준.
function homeFam() {
  const s = (S.spaces || []).find(x => x.is_parent) || (S.spaces || [])[0];
  return (s && s.family_id) || ACTIVE_FAM;
}

function openDM(uid) {
  const m = S.members[uid];
  if (!m || m.phone === S.me.phone) return;
  closeModal();
  setTab('chat');
  openRoom(dmRoom(m.phone));
  if (matchMedia('(min-width:901px)').matches) focusChatIn();
}

/* 알림 종류별 on/off (이 기기 기준) */
function PREF_DEF() {
  return {
    feed: isParent(),
    log: true,
    msg: true,
    cmt: true,
    post: true,
    cal: true,
    story: true,
    log_kin: false, // 가족·친척으로 들어간 집의 기록 알림은 직접 켜야 옴
    news: true,
  };
}

function prefs() {
  return { ...PREF_DEF(), ...LS.get('jia_prefs', {}) };
}

const pushPrefs = () => {
  const p = prefs();
  return { ...p, logk: !!p.log_kin };
}; // 서버에 보낼 모양
async function setPref(k, v) {
  const p = prefs();
  p[k] = v;
  LS.set('jia_prefs', p);
  if (window.giaDesktop) return true; /* PC 앱: 이 컴퓨터에만 저장 */
  if (isNative()) {
    if (!(await pushActive())) {
      _nativePushInit = false;
      await initNativePush();
      if (!(await pushActive())) return false;
    }
    try {
      await DB.pushSubscriptions.updateByUserIdEndpointLike({ ['notify_' + k]: v }, S.me.user_id);
    } catch (e) {
      console.warn('setPref native', e);
    }
    return true;
  }
  if (!(await pushActive())) {
    let r;
    try {
      r = await subscribePush(true);
    } catch (err) {
      toast('알림 켜기 실패: ' + (err.message || err), 5000);
      return false;
    }
    if (r !== 'granted') return false;
  }
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  await DB.pushSubscriptions.updateByEndpoint({ ['notify_' + k]: v }, sub.endpoint);
  return true;
}
