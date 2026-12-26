/* 앨범: 목록·댓글·좋아요 */
/* 피드·앨범 (게시물·사진/영상 링크·댓글·좋아요·업로드·공구) */
// (← 00-core.js)
const CAT = { baby: { tag: () => '#' + shortName(), name: () => shortName() }, daily: { tag: () => '#일상', name: () => '가족 일상' } };
// (← 00-core.js)
const STORY_BGS = [
  ['#FF5FA2', '#B44CFF'],
  ['#FF9F40', '#FF5A2E'],
  ['#5AA9FF', '#7EDCE8'],
  ['#3DDC84', '#1FA2A8'],
  ['#FFD24A', '#FF8FA3'],
  ['#2b2b2b', '#555'],
];
// (← 00-core.js)
const STORY_RX = ['❤️', '😂', '😮', '😢', '👏', '🔥'];
// (← 00-core.js)
/* ===== 댓글 바텀시트 (인스타식: 올라와서 댓글 보고 맨 아래서 입력) ===== */
let _cmtSheetPid = null;
// (← 00-core.js)
/* 사진·영상 올리기 (가족 누구나) */
const MAX_VIDEO_MB = Infinity; // 앱 쪽 제한 없음 (실제 한도는 Supabase 저장소 설정)
function focusCard(pid, block, hl) {
  FEED_FOCUS = { pid, block, hl, n: (FEED_FOCUS ? FEED_FOCUS.n : 0) + 1 };
  renderAlbum();
  return;
}

// 짧은 표시 라벨
function visLabel(max_chon, vis_side) {
  const base = visShort(max_chon);
  const all = max_chon >= 99 && max_chon < CMT_FO; // 친구끼리(199)는 쪽 이름 뒤에 그대로 붙임
  return vis_side === 'P' ? (all ? '아빠쪽만' : `아빠쪽 ${base}`) : vis_side === 'M' ? (all ? '엄마쪽만' : `엄마쪽 ${base}`) : base;
}

function renderAlbumBar() {
  // 앨범 위쪽 줄 (Shell.jsx AlbumBar)
  GiaReact.live(
    $('#albumBar'),
    'albumBar',
    { get: () => ({ key: 'ab', view: S.albumView === 'grid' ? 'grid' : 'feed' }) },
    {
      view: v => {
        setAlbumView(v);
        reloadPosts();
        mainTop();
      },
      cal: () => openAlbumCal(),
    },
  );
}

function postGallery(p) {
  return [...p.post_photos]
    .sort((a, b) => a.sort - b.sort)
    .map((ph, i) => ({
      src: urlOf(ph.path),
      video: isVid(ph),
      poster: ph.poster ? urlOf(ph.poster) : '',
      name: 'gia_' + (p.taken_on || ''),
      date: p.taken_on,
      taken: ph.taken_at || null,
      place: ph.place || postPlaceOf(p),
      fwd: { path: ph.path, poster: ph.poster || null, w: ph.width || null, h: ph.height || null, video: isVid(ph) },
      post: p.id,
      pidx: i,
    }));
}

function loadMorePosts() {
  return loadPosts(true);
}

// 찍은 시각(ISO) 또는 null
async function takenAtOf(f) {
  try {
    const t = (f && f._takenAt) || (await GiaReact.mediaTime.captureTime(f));
    return t ? new Date(t).toISOString() : null;
  } catch (_) {
    return null;
  }
}

function thumbOf(ph) {
  return isVid(ph) ? (ph.poster ? urlOf(ph.poster) : '') : urlOf(ph.path);
}

// React TagEditor용 해시태그 도우미
function reactTagEnv() {
  return { babyName: babyTagName(), popular: popularTags, norm: normTag, isBaby: isBabyTag, capTags: captionTags };
}

function pickOneMedia() {
  return new Promise(ok => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*,video/*';
    inp.onchange = () => ok((inp.files && inp.files[0]) || null);
    inp.click();
  });
}

/* ===== 해시태그: #지아는 고정, 나머지는 자유 ===== */
function normTag(t) {
  return String(t || '')
    .replace(/^#+/, '')
    .replace(/\s+/g, '')
    .replace(/[^\p{L}\p{N}_]/gu, '')
    .slice(0, 20);
}

async function ggOpenLink(g, place) {
  if (!g || !g.link) return;
  try {
    fire(DB.rpc.gongguTrack({ p_item: g.id, p_kind: 'click', p_place: place, p_family: ggFam() }), 'gonggu');
  } catch (_) {}
  try {
    if (isNative() && Cap.Plugins && Cap.Plugins.Browser) return await Cap.Plugins.Browser.open({ url: g.link });
  } catch (_) {}
  window.open(g.link, '_blank');
}

function ggSeenKey() {
  return 'jia_gg_seen';
}

function ggNewest() {
  return (S.gg || []).reduce((a, g) => {
    const t = g.updated_at || g.created_at || '';
    return a > t ? a : t;
  }, '');
}

function renderAlbum() {
  S.albumFilter ||= 'all';
  S.albumView ||= LS.get('jia_albumview', 'feed');
  renderFilter();
  renderStories();
  renderAlbumBar();
  // 앨범 피드: 살아 있는 화면. 목록 정렬·날짜 묶기는 화면이 보일 때 albumModel()이 계산
  GiaReact.live($('#feed'), 'feed', { get: albumModel, isOn: () => S.tab === 'album' }, feedActions); // 더 불러오기·영상 재생·링크 미리보기는 Feed.jsx가
}
// 앨범 화면 값: 피드=올린 순서(게시일 헤더), 앨범=사진마다 찍은 날짜 칸
function albumModel() {
  const feedView = S.albumView !== 'grid';
  let list = S.posts.filter(p => matchFilter(p) && !(feedView && p.album_only)); // 앨범에만 넣은 사진은 피드에 안 보임
  list = feedView ? [...list].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')) : albumByShot(list);
  if (!list.length && !S.postsHasMore)
    return {
      view: S.albumView === 'grid' ? 'grid' : 'feed',
      empty:
        S.albumFilter === 'daily'
          ? '아직 #일상 게시물이 없어요.'
          : S.albumFilter === 'baby'
            ? `아직 ${CAT.baby.tag()} 게시물이 없어요.`
            : '아직 게시물이 없어요.',
      groups: [],
    };
  const pdate = t => {
    const d = new Date(t);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const gkey = p => (feedView ? pdate(p.created_at) : p.taken_on);
  const groups = [];
  for (const p of list) {
    const k = gkey(p);
    const g = groups[groups.length - 1];
    if (g && g.k === k) g.items.push(p);
    else groups.push({ k, items: [p] });
  }
  return feedModel(groups, feedView ? 'feed' : 'grid');
}

function cvisText(max, side) {
  return max === 99 && !side ? '👪 전체' : max === 0 ? '🔒 엄마·아빠' : '🔒 ' + visLabel(max, side);
}

function saveCmtVisDefault(max, side) {
  LS.set('jia_cmt_vis', max);
  LS.set('jia_cmt_vis_side', side || null);
}
// React 댓글 공개범위 시트: 상한(원댓글·게시물)보다 넓은 선택지는 빼고 보여줌. 확인하면 ok(r)
function openCommentVisR({ max, side, isReply, ceil }, ok) {
  let range = VIS_RANGE,
    sideL = VIS_SIDE,
    mx = max,
    sd = side;
  // 친구끼리만: 친구와 엄마·아빠만 고를 수 있음. 친구끼리만인 댓글의 답글은 친구끼리만으로 고정
  const foOk = isFriendMe() || isParent();
  if (foOk && !(ceil && ceil.max < 99)) range = [...VIS_RANGE, VIS_FO];
  if (mx >= CMT_FO && !range.includes(VIS_FO)) mx = 99;
  if (ceil && ceil.max >= CMT_FO) {
    range = [VIS_FO];
    mx = CMT_FO;
    if (ceil.side) {
      sideL = VIS_SIDE.filter(([v]) => v === ceil.side);
      sd = ceil.side;
    }
  } else if (ceil) {
    range = range.filter(o => o === VIS_FO || !(+o.v > ceil.max));
    if (mx > ceil.max && mx < CMT_FO) mx = ceil.max;
    if (ceil.side) {
      sideL = VIS_SIDE.filter(([v]) => v === ceil.side);
      sd = ceil.side;
    }
  }
  return openReactSheet(
    'commentVis',
    { key: 'cv' + Date.now(), isReply, max: mx, side: sd, visEnv: { range, side: sideL } },
    {
      who: whoCanSee,
      ok: r => {
        ok(r);
        closeModal();
      },
    },
  );
}
/* ===== React 피드용 화면 모델: cardHTML과 같은 내용을 '데이터'로 만들어 React(web-react/src/Feed.jsx)에 넘김 ===== */
function rerenderCard(id) {
  const p = S.posts.find(x => x.id === id);
  const el = $(`.card[data-id="${id}"]`);
  if (!p || !el) return;
  {
    const car = el.querySelector('.car'),
      sc = car ? car.scrollLeft : 0;
    renderAlbum();
    const car2 = $(`.card[data-id="${id}"] .car`);
    if (car2 && car2.scrollLeft !== sc) car2.scrollLeft = sc;
    if (_cmtSheetPid === id) renderCmtSheet();
    return;
  }
}

// 댓글 지연 로드: 클릭 시 그 게시물 댓글만 불러오기
function loadPostComments(pid) {
  return FEED_DATA().loadComments(findPost(pid));
}
function applyCommentRT(payload) {
  const rec = payload.new && Object.keys(payload.new).length ? payload.new : payload.old;
  const pid = rec?.post_id;
  const post = pid && findPost(pid);
  if (!post) return;
  if (!post._cmtLoaded) {
    // 아직 안 펼친 글: 개수만 갱신
    if (payload.eventType === 'DELETE') post._cmtN = Math.max(0, (post._cmtN || 0) - 1);
    else if (payload.eventType === 'INSERT') post._cmtN = (post._cmtN || 0) + 1;
    rerenderCard(pid);
    return;
  }
  post.post_comments = post.post_comments || [];
  if (payload.eventType === 'DELETE') post.post_comments = post.post_comments.filter(c => c.id !== rec.id);
  else {
    // 내가 방금 올린 낙관적 임시댓글의 에코면 무시(중복 방지) — 서버 응답이 임시댓글을 교체함
    if (
      post.post_comments.some(
        c =>
          c._pending &&
          c.body === rec.body &&
          (c.sticker || null) === (rec.sticker || null) &&
          (c.parent_id || null) === (rec.parent_id || null) &&
          c.created_by === rec.created_by,
      )
    )
      return;
    const ex = post.post_comments.find(c => c.id === rec.id);
    if (ex) Object.assign(ex, rec);
    else post.post_comments.push(rec);
  }
  rerenderCard(pid);
}
function toggleVote(pid, optId) {
  return FEED_DATA().toggleVote(
    S.posts.find(x => x.id === pid),
    optId,
  );
}

async function toggleLike(id, forceOn = false) {
  if (roGuard()) return;
  return FEED_DATA().toggleLike(
    S.posts.find(x => x.id === id),
    forceOn,
  );
}

function cmtActions(pid) {
  const P = () => S.posts.find(x => x.id === pid);
  return {
    close: () => closeCmtSheet(),
    stk: stkShare,
    visText: (max, side) => cvisText(max, side || null),
    pickVis: o =>
      new Promise(res => {
        // 공개범위 시트: 확인하면 새 값, 그냥 닫으면 원래 값
        const cur = { max: o.max, side: o.side || null };
        openCommentVisR(
          {
            max: +(o.max ?? 99),
            side: o.side || null,
            isReply: !!o.reply,
            ceil: o.reply ? { max: +(o.reply.max ?? 99), side: o.reply.side || '' } : null,
          },
          r => {
            cur.max = r.max_chon;
            cur.side = r.vis_side || null;
          },
        );
        _modalThemeRestore = () => res({ max: +cur.max, side: cur.side || null });
      }),
    replyInfo: cid => {
      const p = P();
      const c = p && p.post_comments.find(x => x.id === cid);
      if (!c) return null;
      const top = c.parent_id && p.post_comments.some(x => x.id === c.parent_id) ? c.parent_id : c.id,
        nm = nameOf(c.created_by);
      const topC = p.post_comments.find(x => x.id === top) || c;
      S.openReplies.add(top);
      return {
        parent: top,
        name: nm,
        max: Math.max(cmtVisOf(c), cmtVisOf(topC)) >= CMT_FO ? CMT_FO : Math.min(c.max_chon ?? 99, topC.max_chon ?? 99),
        side: c.vis_side || topC.vis_side || null,
        prefill: isMyUid(c.created_by) ? '' : `@${nm} `,
      };
    },
    toggleReplies: t => {
      S.openReplies.has(t) ? S.openReplies.delete(t) : S.openReplies.add(t);
      rerenderCard(pid);
    },
    submit: async ({ body, sticker, parent, max, side }) => {
      if (roGuard()) return false;
      let max_chon = max,
        vis_side = side || null;
      const p = P();
      // 친구끼리만은 친구까지 보이는 게시물에서만 뜻이 있음(아니면 보통 범위로)
      const fo = max >= CMT_FO && (!p || (p.max_chon ?? 99) >= 99 || (p.max_chon ?? 99) < 0);
      if (max >= CMT_FO) max_chon = 99;
      if (p && (p.max_chon ?? 99) >= 0) {
        max_chon = Math.min(max_chon, p.max_chon ?? 99);
        if (p.vis_side) vis_side = p.vis_side;
      }
      const min_chon = fo ? 99 : 0;
      if (p && !p._cmtLoaded) await loadPostComments(pid);
      const tempId = 'tmp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      if (p) {
        p.post_comments = p.post_comments || [];
        p.post_comments.push({
          id: tempId,
          post_id: pid,
          body,
          ...(sticker ? { sticker } : {}),
          parent_id: parent,
          max_chon,
          min_chon,
          vis_side,
          created_by: S.me.user_id,
          created_at: new Date().toISOString(),
          _pending: true,
        });
      }
      if (parent) S.openReplies.add(parent);
      rerenderCard(pid);
      const { data, error } = await DB.postComments.insertSingle({
        post_id: pid,
        body,
        ...(sticker ? { sticker } : {}),
        parent_id: parent,
        max_chon,
        min_chon,
        vis_side,
      });
      if (error) {
        if (p) p.post_comments = (p.post_comments || []).filter(c => c.id !== tempId);
        rerenderCard(pid);
        toast('댓글 실패: ' + error.message);
        return false;
      }
      if (!parent) saveCmtVisDefault(fo ? CMT_FO : max_chon, vis_side);
      if (p) {
        p.post_comments = (p.post_comments || []).filter(c => c.id !== tempId);
        if (!p.post_comments.some(c => c.id === data.id)) p.post_comments.push(data);
      }
      rerenderCard(pid);
      return true;
    },
    saveEdit: async (cid, body, max, side) => {
      const p = P(),
        c = p && p.post_comments.find(x => x.id === cid);
      if (!c) return false;
      let max_chon = max >= CMT_FO ? 99 : max,
        vis_side = side || null,
        fo = max >= CMT_FO && ((p.max_chon ?? 99) >= 99 || (p.max_chon ?? 99) < 0);
      const edited_at = new Date().toISOString();
      if (c.parent_id) {
        const pc = p.post_comments.find(x => x.id === c.parent_id);
        if (pc) {
          max_chon = Math.min(max_chon, pc.max_chon ?? 99);
          if (pc.vis_side) vis_side = pc.vis_side;
          if (cmtVisOf(pc) >= CMT_FO) fo = true; // 친구끼리만인 댓글의 답글
        }
      } else if ((p.max_chon ?? 99) >= 0) {
        max_chon = Math.min(max_chon, p.max_chon ?? 99);
        if (p.vis_side) vis_side = p.vis_side;
      }
      if (max_chon < 99) fo = false;
      const min_chon = fo ? 99 : 0;
      const { error } = await DB.postComments.updateById({ body, max_chon, min_chon, vis_side, edited_at }, c.id);
      if (error) {
        toast('수정 실패: ' + error.message);
        return false;
      }
      saveCmtVisDefault(fo ? CMT_FO : max_chon, vis_side);
      Object.assign(c, { body, max_chon, min_chon, vis_side, edited_at });
      rerenderCard(pid);
      toast('댓글을 수정했어요');
      return true;
    },
    del: async cid => {
      const p = P(),
        c = p && p.post_comments.find(x => x.id === cid);
      if (!c) return;
      const n = p.post_comments.filter(x => x.parent_id === c.id).length;
      if (!(await ask(n ? `이 댓글과 답글 ${n}개를 삭제할까요?` : '이 댓글을 삭제할까요?', { ok: '삭제', bad: true }))) return;
      const { error } = await DB.postComments.deleteById(c.id);
      if (error) return toast('삭제 실패: ' + error.message);
      p.post_comments = p.post_comments.filter(x => x.id !== c.id && x.parent_id !== c.id);
      rerenderCard(pid);
      toast('삭제했어요');
    },
  };
}
function openPostComments(pid) {
  const p = S.posts.find(x => x.id === pid);
  if (!p) return;
  closeCmtSheet();
  _cmtSheetPid = pid;
  // 그릇·올라오는 효과는 main.jsx Layers가, 키보드 맞추기는 Comments.jsx가
  LY.cmt.push({ key: 'c' + ++_lyN, pid, kind: 'comments', m: cmtModel(pid), act: cmtActions(pid) });
  renderLayers();
  loadPostComments(pid).then(() => renderCmtSheet());
  return;
}
function renderCmtSheet() {
  {
    const p = _cmtSheetPid && findPost(_cmtSheetPid);
    if (p)
      cmtStkSign((p.post_comments || []).map(c => c.sticker)).then(ok => {
        if (ok && _cmtSheetPid === p.id) renderCmtSheet();
      });
  }
  {
    const it = LY.cmt.find(x => !x.closing);
    if (!it || !_cmtSheetPid) return;
    const mdl = cmtModel(_cmtSheetPid);
    if (mdl) {
      it.m = mdl;
      renderLayers();
    }
    return;
  }
}
function closeCmtSheet() {
  {
    _cmtSheetPid = null;
    const it = LY.cmt.find(x => !x.closing);
    if (!it) return; // 내려가는 효과 뒤 없앰
    it.closing = true;
    renderLayers();
    setTimeout(() => {
      LY.cmt = LY.cmt.filter(x => x !== it);
      renderLayers();
    }, 220);
    return;
  }
}

/* ===== 처음 가입한 사람 안내: 앨범 화면에서 한 번만, 세 가지를 하나씩 짚어 줌 =====
   ① 오른쪽 위 ＋ (사진·영상 올리기, 여러 장 한 번에) ② 앨범 보기(글 없이 여러 장) ③ 내 스토리(24시간 뒤 사라짐)
   다른 창이 떠 있으면 기다렸다가, 1분 안에 못 띄우면 다음 실행 때 다시 */
const GUIDE_KEY = 'jia_guide1';
function firstGuideSteps() {
  const s = [{ sel: ['#btnAdd'], view: 'feed', t: '피드에 사진·영상 올리기', d: '오른쪽 위 ＋ 버튼을 누르면 글과 함께 올릴 수 있어요.' }];
  if (!isFriendMe())
    s.push({
      sel: ['#albumView [data-v="grid"]', '#btnAdd'],
      view: 'grid',
      t: '앨범 모드에서는 한 번에 여러 장',
      d: `앨범으로 바꾸고 ＋ 버튼을 누르면 글 없이 사진·영상을 한 번에 여러 장(최대 ${GiaReact.bulk.BULK_MAX}장) 넣을 수 있어요.`,
    });
  s.push({
    sel: ['#stories .story[data-mine="1"]'],
    view: 'feed',
    t: '스토리엔 우리 가족 일상을',
    d: '아기 사진이 아니어도 돼요. 가족의 평범한 하루를 가볍게 나눠 보세요. 24시간 뒤 사라지고, ‘게시물로도 남기기’를 체크하면 남아요.',
  });
  return s;
}
function firstGuideWanted() {
  if (!S.me || isGod() || (S.dev && S.dev.chon !== 0) || LS.get(GUIDE_KEY, null)) return false;
  const m = S.members && S.members[S.me.user_id];
  return !!m && (m.visit_count || 0) <= 3; // 처음 몇 번 들어온 사람만 (오래 쓴 가족에게는 안 띄움)
}
function firstGuideStart(tries = 0) {
  if (!firstGuideWanted() || document.getElementById('fgWrap')) return;
  const busy =
    S.tab !== 'album' ||
    document.hidden ||
    [...document.querySelectorAll('#modalSlot .modal, .ask, .sheet.open, #cmtSheet.open')].some(e => e.getBoundingClientRect().height > 0);
  if (busy) {
    if (tries < 20) setTimeout(() => firstGuideStart(tries + 1), 3000);
    return;
  }
  if (S.albumView !== 'feed') setAlbumView('feed');
  mainTop();
  setTimeout(
    () =>
      firstGuideShow(
        firstGuideSteps().filter(x => document.querySelector(x.sel)),
        0,
      ),
    350,
  );
}
function firstGuideShow(steps, i) {
  document.getElementById('fgWrap')?.remove();
  const st = steps[i];
  const done = () => {
    LS.set(GUIDE_KEY, Date.now());
    document.getElementById('fgWrap')?.remove();
    if (S.albumView !== 'feed') setAlbumView('feed'); // 안내 중에 앨범 모드로 바꿨으면 원래대로
  };
  if (!st) return done();
  if (st.view && S.albumView !== st.view) {
    setAlbumView(st.view);
    return setTimeout(() => firstGuidePaint(steps, i, done), 300); // 화면이 바뀐 뒤 위치를 잼
  }
  firstGuidePaint(steps, i, done);
}
function firstGuidePaint(steps, i, done) {
  const st = steps[i],
    els = st.sel.map(q => document.querySelector(q)).filter(Boolean);
  if (!els.length) return i + 1 < steps.length ? firstGuideShow(steps, i + 1) : done();
  const pad = 6,
    last = i === steps.length - 1,
    rs = els.map(e => e.getBoundingClientRect());
  const w = document.createElement('div');
  w.id = 'fgWrap';
  w.className = 'fg-wrap';
  w.setAttribute('role', 'dialog');
  w.setAttribute('aria-label', '처음 안내');
  const shade = document.createElement('div');
  shade.className = 'fg-shade';
  w.appendChild(shade);
  rs.forEach((r, k) => {
    const hole = document.createElement('div');
    hole.className = 'fg-hole' + (k ? ' fg-hole2' : '');
    Object.assign(hole.style, {
      left: r.left - pad + 'px',
      top: r.top - pad + 'px',
      width: r.width + pad * 2 + 'px',
      height: r.height + pad * 2 + 'px',
    });
    w.appendChild(hole);
  });
  // 어둡게: 구멍 자리만 뚫은 SVG 가림막(구멍이 여러 개여도 됨)
  const W = innerWidth,
    H = innerHeight,
    holes = rs.map(r => `M${r.left - pad},${r.top - pad}h${r.width + pad * 2}v${r.height + pad * 2}h${-(r.width + pad * 2)}z`).join('');
  shade.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path fill-rule="evenodd" fill="rgba(20,14,10,.58)" d="M0,0H${W}V${H}H0Z${holes}"/></svg>`;
  const top = Math.min(...rs.map(r => r.top)),
    bot = Math.max(...rs.map(r => r.bottom));
  const card = document.createElement('div');
  card.className = 'fg-card';
  const below = (top + bot) / 2 < H / 2;
  card.style[below ? 'top' : 'bottom'] = (below ? bot + 16 : H - top + 16) + 'px';
  card.innerHTML = `<small class="fg-n">${i + 1} / ${steps.length}</small><b></b><p></p><div class="fg-btns"><button type="button" class="fg-skip">건너뛰기</button><button type="button" class="primary fg-next">${last ? '알겠어요' : '다음'}</button></div>`;
  card.querySelector('b').textContent = st.t;
  card.querySelector('p').textContent = st.d;
  card.querySelector('.fg-next').onclick = () => (last ? done() : firstGuideShow(steps, i + 1));
  card.querySelector('.fg-skip').onclick = done;
  if (last) card.querySelector('.fg-skip').style.visibility = 'hidden';
  w.appendChild(card);
  document.body.appendChild(w);
  card.querySelector('.fg-next').focus({ preventScroll: true });
}
