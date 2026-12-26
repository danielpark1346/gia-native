/* 앨범: 달력·올리기·공유·화면 모델 */

/* 캘린더로 보기 */
function openAlbumCal() {
  // 📅 날짜로 보기: 처음엔 불러온 게시물로 바로 그리고, 서버에서 그 달 전체(날짜별 사진 수·대표 사진)를 받아 채움
  // (불러오지 않은 예전 달도 정확히 보이게). 날짜 기준 = 사진마다 찍은 날 → 앨범 보기와 같음
  const shots = albumByShot(S.posts);
  const latest = shots[0]?.taken_on || dkey(new Date());
  S.calMonth = latest.slice(0, 7);
  S.calDays ||= {};
  return openReactSheet(
    'albumCal',
    { key: 'cal' + Date.now(), start: S.calMonth },
    {
      month: ym => {
        S.calMonth = ym;
        const [y, m] = ym.split('-').map(Number),
          first = new Date(y, m - 1, 1),
          days = new Date(y, m, 0).getDate();
        const srv = S.calDays[ym]; // 서버 결과 { 'YYYY-MM-DD': { n, thumb } }
        const byDay = {};
        if (!srv)
          shots.forEach(p => {
            (byDay[p.taken_on] ||= []).push(p);
          });
        const today = dkey(new Date());
        return {
          title: `${y}년 ${m}월`,
          prev: dkey(new Date(y, m - 2, 1)).slice(0, 7),
          next: dkey(new Date(y, m, 1)).slice(0, 7),
          wd: WD.split(''),
          blank: first.getDay(),
          days: Array.from({ length: days }, (_, i) => {
            const d = i + 1,
              k = `${y}-${pad(m)}-${pad(d)}`;
            if (srv) {
              const r = srv[k];
              return { k, d, has: !!r, today: k === today, n: r ? r.n : 0, thumb: r ? r.thumb : '' };
            }
            const ps = byDay[k];
            const ph = ps?.flatMap(p => p.post_photos).find(x => thumbOf(x));
            const n = ps ? ps.reduce((a, p) => a + p.post_photos.length, 0) : 0;
            return { k, d, has: !!ps, today: k === today, n, thumb: ph ? thumbOf(ph) : '' };
          }),
        };
      },
      fetch: ym => loadCalMonth(ym),
      go: k => {
        closeModal();
        goToAlbumDay(k);
      },
    },
  ); // 날짜 칸은 앨범 보기 기준이라 앨범 보기로
}
// 서버에서 한 달치 날짜별 사진 수·대표 사진 받아 S.calDays[ym]에 (대표 사진 주소 서명까지). 실패하면 불러온 게시물로 그린 그대로
async function loadCalMonth(ym) {
  const [y, m] = ym.split('-').map(Number),
    from = `${ym}-01`,
    to = dkey(new Date(y, m, 0));
  try {
    const { data, error } = await DB.rpc.albumMonth({ p_from: from, p_to: to });
    if (error || !data) return false;
    const imgs = data.filter(r => r.kind === 'image' && r.path).map(r => r.path),
      vids = data.filter(r => r.poster).map(r => r.poster);
    await Promise.all([signThumbs(imgs, 800), signUrls([...imgs, ...vids])]);
    const out = {};
    data.forEach(r => {
      out[r.d] = { n: r.n, thumb: r.kind === 'image' ? dispUrl(r.path, 800) : r.poster ? urlOf(r.poster) : '' };
    });
    S.calDays[ym] = out;
    return true;
  } catch (_) {
    return false;
  }
}
// 앨범(날짜 칸)에서 그 날로 이동: 아직 안 불러온 예전 날이면 더 불러오며 찾음
function goToDay(k) {
  let n = 0;
  const tryScroll = () => {
    const el = document.getElementById('d-' + k);
    if (el) return mainScroll({ sel: '#d-' + k, block: 'start' });
    const oldest = albumByShot(S.posts).at(-1)?.taken_on || '';
    if (n++ < 40 && S.postsHasMore && (!oldest || oldest > k)) {
      loadMorePosts();
      setTimeout(tryScroll, 450);
    }
  };
  setTimeout(tryScroll, 50);
}
async function goToAlbumDay(k) {
  setTab('album');
  S.albumFilter = 'all';
  const ch = setAlbumView('grid');
  if (ch || !S.posts.some(p => p.taken_on === k)) await loadPosts(); // 피드와 앨범은 받는 순서가 달라서 다시 받음
  goToDay(k);
}
/* ----- 앨범에 사진 한꺼번에 추가: 올리기·이어 올리기는 04c-media.js BULK ----- */
function openBulkAdd(initFiles) {
  if (roGuard()) return;
  const b = BULK().state();
  if (b && b.running) return toast('앞에 고른 사진을 아직 올리고 있어요. 끝나면 이어서 추가해 주세요', 3500);
  return openReactSheet(
    'bulkAdd',
    {
      key: 'bk' + Date.now(),
      today: dkey(new Date()),
      max: GiaReact.bulk.BULK_MAX,
      initFiles: initFiles || null,
      accept: mediaAccept(),
      visEnv: visEnvMe(),
      vis: { max: LS.get('jia_vis', 99), side: LS.get('jia_vis_side', null) },
      people: pickPeople(),
      allow: [],
    },
    {
      who: whoCanSee,
      dkey: t => dkey(new Date(t)),
      scan: (fs, onStep) => GiaReact.bulk.scanFiles(fs, { ...GiaReact.mediaTime, existing: BULK().existing, onStep }),
      go: async (list, v, allow, day) => {
        const vis = { max_chon: v.people ? -1 : v.max_chon, vis_side: v.people ? null : v.vis_side, allow_phones: v.people ? allow : [] };
        if (!(await BULK().start(list, vis, day))) return '앞에 고른 사진을 아직 올리고 있어요';
        if (!v.people) {
          LS.set('jia_vis', v.max_chon);
          LS.set('jia_vis_side', v.vis_side);
        }
        closeModal();
        return null;
      },
    },
  );
}
async function deleteAlbumPhoto(d) {
  // 앨범에만 넣은 사진 한 장 지우기 (그 날 마지막 사진이면 빈 묶음도 같이)
  if (!(await ask('이 사진을 앨범에서 삭제할까요?\n되돌릴 수 없어요.', { ok: '삭제', bad: true }))) return;
  const p = S.posts.find(x => x.id === d.post),
    left = p ? p.post_photos.filter(x => x.id !== d.id).length : 1;
  const { error } = left ? await DB.postPhotos.deleteByIdIn([d.id]) : await DB.posts.deleteById(d.post);
  if (error) return toast('삭제 실패: ' + error.message);
  removeUnshared([d.path, d.poster]);
  closeViewer();
  for (const arr of [S.posts, S.postsRaw || []]) for (const x of arr) if (x.id === d.post) x.post_photos = x.post_photos.filter(y => y.id !== d.id);
  if (!left) {
    S.posts = S.posts.filter(x => x.id !== d.post);
    S.postsRaw = (S.postsRaw || []).filter(x => x.id !== d.post);
  }
  renderAlbum();
  toast('삭제했어요');
}
function openNewPost() {
  // 새 게시물 시트
  if (roGuard()) return;
  return openReactSheet(
    'newPost',
    {
      key: 'np' + Date.now(),
      today: dkey(new Date()),
      maxVideoMB: MAX_VIDEO_MB,
      accept: mediaAccept(),
      capPh: `${shortName()}의 오늘, 우리 집 이야기를 남겨주세요 (#태그 가능)`,
      tagEnv: reactTagEnv(),
      visEnv: visEnvMe(),
      vis: isFriendMe() ? { max: 99, side: null } : { max: LS.get('jia_vis', 99), side: LS.get('jia_vis_side', null) },
      people: isFriendMe() ? [] : pickPeople(),
      allow: [],
    },
    {
      toast,
      who: whoCanSee,
      visShort,
      dkey,
      editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => keepTaken(f, editedFile(blob)).then(ok))),
      trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => (nf ? keepTaken(f, nf) : Promise.resolve(null)).then(ok))),
      submit: reactNewPost,
    },
  );
}
// React 새 게시물 올리기 (기존 #upGo와 같은 순서·같은 문구). 실패하면 오류 문구를 돌려줌
async function reactNewPost(d, setBtn) {
  try {
    if (d.poll === 'ERR') throw new Error('투표 질문과 항목 2개 이상을 입력해주세요');
    const files = d.files,
      poll = d.poll;
    if (!files.length && !d.caption.trim() && !poll) throw new Error('사진·영상·글·투표 중 하나는 넣어주세요');
    if (d.vis.people && !d.allow.length) throw new Error('볼 사람을 한 명 이상 선택해주세요');
    const date = d.date || dkey(new Date()),
      dir = `${S.me.user_id}/${date}`,
      uploaded = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (f.type.startsWith('video/')) {
        setBtn(`영상 준비 중... ${i + 1}/${files.length}`);
        const meta = await videoPoster(f),
          taken_at = d.manualDate ? null : await takenAtOf(f);
        const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
        const id = crypto.randomUUID(),
          path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'video/mp4', (a, t) =>
          setBtn(`영상 올리는 중 ${i + 1}/${files.length} · ${Math.floor((a / t) * 100)}% (${fmtMB(a)} / ${fmtMB(t)})`),
        );
        let poster = null;
        if (meta.blob) {
          poster = `${dir}/${id}-poster.jpg`;
          const { error: pe } = await DB.storage.upload(poster, meta.blob);
          if (pe) poster = null;
        }
        uploaded.push({
          path,
          poster,
          kind: 'video',
          width: meta.w,
          height: meta.h,
          duration: meta.duration,
          sort: i,
          taken_at,
          src_key: await GiaReact.bulk.fileKey(f),
          ...(await locOf(f)),
        });
      } else {
        setBtn(`사진 올리는 중... ${i + 1}/${files.length}`);
        const path = `${dir}/${crypto.randomUUID()}.jpg`,
          taken_at = d.manualDate ? null : await takenAtOf(f);
        const { w, h } = await uploadImage(f, path);
        uploaded.push({ path, kind: 'image', width: w, height: h, sort: i, taken_at, src_key: await GiaReact.bulk.fileKey(f), ...(await locOf(f)) });
      }
    }
    const fr = isFriendMe(),
      rv = fr ? { ...FRIEND_VIS, people: false } : d.vis,
      maxc = rv.people ? -1 : rv.max_chon,
      vside = rv.people ? null : rv.vis_side,
      allow = rv.people ? d.allow : [];
    const { data: post, error: e1 } = await DB.posts.insertSingle({
      taken_on: date,
      category: d.category,
      tags: d.tags,
      caption: d.caption.trim() || null,
      max_chon: maxc,
      vis_side: vside,
      allow_phones: allow,
      poll,
    });
    if (e1) throw e1;
    if (uploaded.length) {
      const { error: e2 } = await DB.postPhotos.insert(uploaded.map(u => ({ ...u, post_id: post.id })));
      if (e2) throw e2;
    }
    if (!fr) {
      LS.set('jia_vis', rv.people ? 99 : maxc);
      LS.set('jia_vis_side', rv.people ? null : vside);
    }
    closeModal();
    toast(uploaded.length ? '올렸어요 📷' : '올렸어요 ✍️');
    S.albumFilter = 'all';
    await loadPosts();
    mainScroll({ sel: '#d-' + date });
    return null;
  } catch (err) {
    const m = String(err.message || err);
    return (
      '업로드 실패: ' +
      (/TOO_LARGE|size|large|413/i.test(m) ? tooLargeMsg : /mime|type/i.test(m) ? '지원하지 않는 형식이에요 (mp4·mov·webm, jpg·png)' : m)
    );
  }
}

// 게시물의 위치: 위치가 없는 사진(옛 아이폰 사진 등)은 같은 게시물의 다른 사진·영상 위치를 보여줌 (같은 날 같은 곳에서 찍은 경우가 대부분). 화면 표시만, 서버엔 안 씀
function postPlaceOf(p) {
  const ph = (p.post_photos || []).find(x => x.place);
  return ph ? ph.place : '';
}
async function openLikers(pid) {
  const p = S.posts.find(x => x.id === pid);
  if (!p) return;
  const all = likeUids(p.post_likes);
  if (all.some(u => !S.members[u])) {
    try {
      await loadMembers();
      renderHeader();
    } catch (_) {}
  } // 새로 들어온 가족이 명단에 없으면 먼저 받아옴
  const uids = all.filter(u => S.members[u]);
  return openReactSheet('likers', { people: uids.map(personM) }, { profile: u => openProfile(u) });
}

function openPostShare(id) {
  const p = S.posts.find(x => x.id === id);
  if (!p) return;
  return openReactSheet('postShare', { key: 'ps' + id, rows: sendTargetRows(), sendSvg: SVG.send }, { send: room => sharePostTo(p, room) });
}
async function sharePostTo(p, room) {
  if (!(await reqGate(room))) return;
  const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort),
    f = photos[0];
  const row = { room, kind: 'post', post_id: p.id, body: p.caption || '', media_path: f ? (isVid(f) ? f.poster || f.path : f.path) : null };
  const { data, error } = await DB.messages.insertSingle(row);
  if (error) return toast('보내기 실패: ' + error.message);
  if (!S.allMsgs.some(m => m.id === data.id)) {
    S.allMsgs.push(data);
    await signMsgMedia([data]);
  }
  closeModal();
  setTab('chat');
  openRoom(room);
  toast('게시물을 보냈어요');
}
function openMediaSheet(p, ph) {
  const mine = isMyUid(p.created_by),
    img = !isVid(ph),
    src = urlOf(ph.path);
  const nm = 'gia_' + (p.taken_on || '');
  {
    const set = () => {
      S.viewed = { src, video: isVid(ph), name: nm };
    };
    return openReactSheet(
      'mediaSheet',
      { key: ph.id || ph.path, avatar: mine && img, share: !!(navigator.share || isNative()) },
      {
        view: () => {
          const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort);
          closeModal();
          openViewer(postGallery(p), { idx: Math.max(0, photos.indexOf(ph)) });
        },
        save: () => {
          set();
          closeModal();
          saveMedia();
        },
        share: () => {
          set();
          closeModal();
          shareMedia();
        },
        avatar: () => setAvatarFromUrl(src),
      },
    );
  }
}
async function setAvatarFromUrl(src) {
  toast('프로필 사진 적용 중...');
  try {
    const blob = await (await fetch(src)).blob();
    const sq = await cropSquare(blob, 400);
    const path = `${S.me.user_id}/avatar/${crypto.randomUUID()}.jpg`;
    const { error } = await DB.storage.upload(path, sq);
    if (error) throw error;
    const { error: e2 } = await DB.rpc.setProfile({ p_avatar_path: path, p_bio: null });
    if (e2) throw e2;
    await loadMembers();
    typeof refreshPeopleUI === 'function' && refreshPeopleUI();
    renderHeader();
    closeModal();
    toast('프로필 사진으로 설정했어요');
  } catch (e) {
    toast('실패: ' + (e.message || e));
  }
}

// 알림을 눌러 들어왔을 때 해당 탭으로
// 특정 게시물로 이동 + 강조 (피드에 없으면 더 불러오며 찾기)
function goToPost(pid, openCmt) {
  if (!pid) return;
  setTab('album');
  S.albumFilter = 'all';
  if (setAlbumView('feed')) loadPosts(); // 앨범과 피드는 받는 순서가 달라서 다시 받음
  let n = 0;
  const tryScroll = () => {
    // React: 게시물이 불러와져 있으면 Feed.jsx가 이동·강조 (입력칸은 React 카드에 없음)
    if (S.posts.some(p => p.id === pid)) return focusCard(pid, 'start', 1800);
    if (n++ < 12) {
      if (S.postsHasMore) loadMorePosts();
      setTimeout(tryScroll, 400);
    }
    return;
  };
  setTimeout(tryScroll, 300);
}

function cardModel(...a) {
  return FEED_M().cardModel(...a);
}
function feedSlotModel(...a) {
  return FEED_M().feedSlotModel(...a);
}
function feedModel(...a) {
  return FEED_M().feedModel(...a);
}
function cmtModel(...a) {
  return FEED_M().cmtModel(...a);
}
// (← 00-core.js)
// React 피드 버튼 → 기존 동작 함수 (좋아요는 바로 화면 반영 후 서버 저장)
const feedActions = {
  ggBuy: i => ggOpenLink((S.gg || [])[+i], 'feed'),
  cpOpen: i => ggOpenLink((S.cp || [])[+i], 'feed'),
  gonggu: i => openGonggu(+i || 0),
  longPress: (id, idx) => {
    const p = S.posts.find(x => x.id === id);
    if (!p) return;
    const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort);
    if (!photos.length) return;
    openMediaSheet(p, photos[Math.max(0, Math.min(photos.length - 1, idx))]);
  },
  like: (id, force) => toggleLike(id, !!force),
  comments: id => openPostComments(id),
  menu: id => openPostMenu(id),
  share: id => openPostShare(id),
  xshare: id => sharePostLink(id),
  likers: id => openLikers(id),
  vote: (id, opt) => toggleVote(id, opt),
  pollVoters: id => openPollVoters(id),
  tag: c => {
    S.albumFilter = c;
    renderAlbum();
    mainTop();
    toast(c === 'baby' ? `#${babyTagName()} 게시물만 보는 중` : `#${c.slice(2)} 게시물만 보는 중`);
  },
  openViewer: (id, idx) => {
    const p = S.posts.find(x => x.id === id);
    if (p) openViewer(postGallery(p), { idx: Math.max(0, idx || 0) });
  },
  gridOpen: (date, i) => openDateGallery(date, +i),
  gridText: pid => goToPost(pid),
  loadMore: () => loadMorePosts(),
};
// (← 02-ui.js)
function renderFilter() {
  const save = S.albumFilter;
  const items = [['all', '#전체'], ['baby', '#' + esc(babyTagName())], ...popularTags().map(t => ['t:' + t, '#' + esc(t)])];
  if (save.startsWith('t:') && !items.some(i => i[0] === save)) S.albumFilter = 'all';
  {
    // React 필터 줄 (Album.jsx Filter). esc는 React가 알아서 하므로 원래 글자로
    const raw = [['all', '#전체'], ['baby', '#' + babyTagName()], ...popularTags().map(t => ['t:' + t, '#' + t])];
    const its = raw.map(([k, t]) => {
      S.albumFilter = k;
      const n = S.posts.filter(matchFilter).length;
      S.albumFilter = save;
      return { k, t, n, on: save === k };
    });
    S.albumFilter = items.some(i => i[0] === save) ? save : 'all';
    GiaReact.live(
      $('#albumFilter'),
      'filter',
      { get: () => ({ key: 'f', items: its }) },
      {
        pick: k => {
          S.albumFilter = k;
          renderAlbum();
          mainTop();
        },
      },
    );
    return;
  }
}
// (← 01-util.js)
function openDateGallery(date, idx) {
  // 날짜 구분 없이 앨범 전체를 이어서 → 그 날짜 다 봐도 다음 날짜로 계속 넘어감
  const list = albumByShot(S.posts.filter(matchFilter)); // 앨범 칸과 같은 묶음·순서
  const items = [];
  let offset = 0,
    acc = 0,
    hit = false;
  for (const p of list) {
    if (p.taken_on === date) {
      hit = true;
    }
    if (!hit) acc += p.post_photos.length;
    [...p.post_photos]
      .sort((a, b) => a.sort - b.sort)
      .forEach((ph, i) =>
        items.push({
          src: urlOf(ph.path),
          video: isVid(ph),
          poster: ph.poster ? urlOf(ph.poster) : '',
          name: 'gia_' + (p.taken_on || ''),
          date: p.taken_on,
          taken: ph.taken_at || null,
          place: ph.place || postPlaceOf(p),
          fwd: { path: ph.path, poster: ph.poster || null, w: ph.width || null, h: ph.height || null, video: isVid(ph) },
          post: p.album_only ? null : p.id,
          pidx: ph.osort ?? i,
          del: p.album_only && canEdit(p) ? { id: ph.id, post: p.id, path: ph.path, poster: ph.poster || null } : null,
        }),
      );
  }
  offset = acc;
  if (items.length) openViewer(items, { idx: Math.max(0, Math.min(items.length - 1, offset + (idx || 0))) });
}
// (← 03-boot.js)
/* ===== 스토리 (24시간 후 사라짐) ===== */
function activeStoriesByPhone() {
  // 전화번호별 활성 스토리(오래된→최신)
  const map = {};
  (S.stories || []).forEach(s => {
    const m = S.members[s.created_by];
    if (!m) return;
    (map[m.phone] ||= []).push(s);
  });
  Object.values(map).forEach(a => a.sort((x, y) => x.created_at.localeCompare(y.created_at)));
  return map;
}
// (← 04b-people.js)
// (← 05-feed.js)
function popularTags() {
  const c = {};
  S.posts.forEach(p => (p.tags || []).forEach(t => (c[t] = (c[t] || 0) + 1)));
  return Object.entries(c)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
    .map(x => x[0]);
}
// (← 04b-people.js)
// (← 04g-sheets.js)
// (← 07-chat.js)
function openPollVoters(pid) {
  const p = S.posts.find(x => x.id === pid);
  if (!p || !p.poll) return;
  return reactPollVoters('p' + pid, p.poll, p.post_votes || []);
}
// (← 02-ui.js)
function matchFilter(p) {
  return (
    !isBlockedUid(p.created_by) &&
    (S.albumFilter === 'all' || (S.albumFilter === 'baby' ? (p.category || 'baby') === 'baby' : (p.tags || []).includes(S.albumFilter.slice(2))))
  );
}
// (← 04c-media.js)
// (← 05-feed.js)
// 앨범 보기: 사진마다 찍은 날(taken_at, 없으면 게시물 날짜)로 나눠 날짜 칸에 넣음.
// 같은 날 안에서는 찍은 시각 순(최근 먼저), 찍은 시각을 모르면 게시물 순서. 피드 보기는 그대로 게시물 단위.
function albumByShot(list) {
  const dayOf = (p, ph) => (ph.taken_at ? dkey(new Date(ph.taken_at)) : p.taken_on);
  const parts = [];
  for (const p of list) {
    const photos = [...(p.post_photos || [])].sort((a, b) => a.sort - b.sort);
    if (!photos.length) {
      parts.push({ p, day: p.taken_on, t: '', photos });
      continue;
    }
    const byDay = new Map();
    photos.forEach(ph => {
      const d = dayOf(p, ph);
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(ph);
    });
    for (const [day, phs] of byDay) {
      phs.sort((a, b) => (a.taken_at && b.taken_at ? b.taken_at.localeCompare(a.taken_at) : 0)); // 최근에 찍은 것 먼저 (앨범 전체와 같은 방향)
      parts.push({ p, day, t: phs.reduce((m, x) => (x.taken_at && x.taken_at > m ? x.taken_at : m), ''), photos: phs });
    }
  }
  parts.sort(
    (a, b) => (b.day || '').localeCompare(a.day || '') || b.t.localeCompare(a.t) || (b.p.created_at || '').localeCompare(a.p.created_at || ''),
  );
  // 한 게시물 전체가 한 날이면 원래 게시물 그대로, 나뉜 경우만 그 날 사진만 담은 복사본
  return parts.map(x =>
    x.photos.length === (x.p.post_photos || []).length && x.day === x.p.taken_on && !x.photos.some(ph => ph.taken_at)
      ? x.p
      : { ...x.p, taken_on: x.day, post_photos: x.photos.map((ph, i) => ({ ...ph, sort: i, osort: ph.sort })) },
  );
}
