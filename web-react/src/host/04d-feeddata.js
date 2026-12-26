// (← 05-feed.js)
// more=true면 다음 페이지를 서버에서 더 가져와 이어붙이고, 아니면 지금 불러온 만큼 다시 로드
// 피드 데이터(페이지·좋아요·투표·댓글·통계)는 web-react/src/data/feedData.js 가 맡음. 여기는 화면 연결만
function FEED_DATA() {
  return (
    FEED_DATA.v ||
    (FEED_DATA.v = GiaReact.feedData.createFeedData({ db: DB, st: S, me: () => S.me, personOf, onChange: id => rerenderCard(id), toast }))
  );
}
/* 피드와 앨범은 받는 목록이 다름(피드=게시순·앨범 전용 제외, 앨범=찍은 날짜순).
   보기마다 받아둔 목록을 따로 들고 있다가, 바꾸는 순간 바로 보여주고 뒤에서 새로 받음 (늦게 '뽕' 뜨지 않게) */
const VIEW_KEEP = {};
const curView = () => ((S.albumView || LS.get('jia_albumview', 'feed')) === 'grid' ? 'grid' : 'feed');
function setAlbumView(v) {
  v = v === 'grid' ? 'grid' : 'feed';
  const old = curView(),
    ch = old !== v;
  if (ch) {
    VIEW_KEEP[old] = { postsRaw: S.postsRaw || [], postsHasMore: !!S.postsHasMore, at: Date.now() }; // 방금까지 보던 목록이라 새것
    const c = VIEW_KEEP[v];
    if (c) {
      S.postsRaw = c.postsRaw;
      S.postsHasMore = c.postsHasMore;
      S.posts = devFilter(S.postsRaw);
    }
  }
  S.albumView = v;
  LS.set('jia_albumview', v);
  renderAlbum();
  updateAddBtn();
  return ch;
}
// 지금 안 보는 쪽 목록을 미리 받아둠 (처음 한 번 + 그 뒤로는 20초에 한 번까지만)
async function keepOtherView() {
  const cur = curView(),
    other = cur === 'grid' ? 'feed' : 'grid',
    fam = ACTIVE_FAM,
    had = VIEW_KEEP[other];
  if (!S.me || keepOtherView.busy || (had && Date.now() - had.at < 20000)) return;
  keepOtherView.busy = true;
  try {
    const st = { postsRaw: [], postsHasMore: false };
    const fd = GiaReact.feedData.createFeedData({ db: DB, st, me: () => S.me, personOf, onChange: () => {}, toast: () => {} });
    const rows = await fd.fetchPage({ view: other });
    if (!rows) return;
    await Promise.all([
      signUrls(rows.flatMap(p => p.post_photos.flatMap(ph => [ph.path, ph.poster].filter(Boolean)))),
      signThumbs(
        rows.flatMap(p => p.post_photos.filter(ph => !isVid(ph)).map(ph => ph.path)),
        800,
      ),
    ]);
    if (fam !== ACTIVE_FAM || curView() !== cur) return;
    VIEW_KEEP[other] = { postsRaw: st.postsRaw, postsHasMore: st.postsHasMore, at: Date.now() };
    warmImages(rows.flatMap(p => p.post_photos.map(ph => (isVid(ph) ? (ph.poster ? urlOf(ph.poster) : '') : dispUrl(ph.path, 800)))).slice(0, 18)); // 첫 화면에 보일 사진
  } catch (_) {
  } finally {
    keepOtherView.busy = false;
  }
}
// (← 05-feed.js)
async function loadPosts(more = false) {
  const before = more ? (S.postsRaw || []).length : 0,
    view = curView();
  const rows = await FEED_DATA().fetchPage({ more, view });
  if (!rows) return;
  if (view !== curView()) {
    VIEW_KEEP[view] = { postsRaw: S.postsRaw, postsHasMore: S.postsHasMore, at: Date.now() };
    return;
  } // 받는 사이 보기를 바꿨고 그쪽 목록이 아직 없던 경우 (곧 다시 받음)
  if (!more) await FEED_DATA().loadStats();
  const allPaths = S.postsRaw.flatMap(p => p.post_photos.flatMap(ph => [ph.path, ph.poster].filter(Boolean)));
  const imgPaths = S.postsRaw.flatMap(p => p.post_photos.filter(ph => !isVid(ph)).map(ph => ph.path));
  await Promise.all([signUrls(allPaths), signThumbs(imgPaths, 800)]); // 원본(전체화면용)+피드 썸네일 동시 서명
  S.posts = devFilter(S.postsRaw);
  warmPosts(S.postsRaw.slice(before)); // 새로 받은 게시물 사진을 미리 받아 둠(스크롤 전에)
  renderAlbum();
  cacheSave();
  if (!more) keepOtherView();
}
// (← 05-feed.js)
// 실시간 좋아요/댓글: 전체 리로드 대신 해당 게시물만 증분 업데이트 (동시접속 많아도 가벼움)
function findPost(pid) {
  return (S.postsRaw || []).find(x => x.id === pid) || S.posts.find(x => x.id === pid);
}
// (← 05-feed.js)
function applyLikeRT(payload) {
  const rec = payload.new && Object.keys(payload.new).length ? payload.new : payload.old;
  const pid = rec?.post_id;
  const post = pid && findPost(pid);
  if (!post) return;
  post.post_likes = post.post_likes || [];
  if (payload.eventType === 'DELETE') post.post_likes = post.post_likes.filter(l => l.user_id !== rec.user_id);
  else if (!post.post_likes.some(l => l.user_id === rec.user_id)) post.post_likes.push({ user_id: rec.user_id });
  rerenderCard(pid);
}
// (← 05-feed.js)
function applyVoteRT(payload) {
  const rec = payload.new && Object.keys(payload.new).length ? payload.new : payload.old;
  const pid = rec?.post_id;
  const post = pid && findPost(pid);
  if (!post) return;
  post.post_votes = post.post_votes || [];
  const same = v => v.option_id === rec.option_id && v.user_id === rec.user_id;
  if (payload.eventType === 'DELETE') post.post_votes = post.post_votes.filter(v => !same(v));
  else if (!post.post_votes.some(same)) post.post_votes.push({ option_id: rec.option_id, user_id: rec.user_id });
  rerenderCard(pid);
}
// (← 06-story.js)
function loadStories() {
  return STORY_DATA().load();
}
// (← 06-story.js)
// 스토리 데이터는 web-react/src/data/storyData.js 가 맡음
function STORY_DATA() {
  return STORY_DATA.v || (STORY_DATA.v = GiaReact.storyData.createStoryData({ db: DB, st: S, sign: signUrls, signThumbs }));
}
// (← 05-feed.js)
/* 화면 계산 feed → src/models/feed.js (처음 쓸 때 한 번 만듦) */
var _FEED_M = null; // var: 시작 직후 다른 파일에서 먼저 불려도 되게
// (← 05-feed.js)
function FEED_M() {
  return (
    _FEED_M ||
    (_FEED_M = GiaReact.models.createFeed({
      get S() {
        return S;
      },
      get stkSrc() {
        return stkSrc;
      },
      get reactEnv() {
        return reactEnv;
      },
      get FEED_FOCUS() {
        return FEED_FOCUS;
      },
      set FEED_FOCUS(v) {
        FEED_FOCUS = v;
      },
      get ageDays() {
        return ageDays;
      },
      get fmtDate() {
        return fmtDate;
      },
      get ageLabel() {
        return ageLabel;
      },
      get isVid() {
        return isVid;
      },
      get urlOf() {
        return urlOf;
      },
      get dispUrl() {
        return dispUrl;
      },
      get FEED_SLOT_EVERY() {
        return FEED_SLOT_EVERY;
      },
      get devCommentVis() {
        return devCommentVis;
      },
      get nameOf() {
        return nameOf;
      },
      get likeUids() {
        return likeUids;
      },
      get captionTags() {
        return captionTags;
      },
      get avUrl() {
        return avUrl;
      },
      get fmtTime() {
        return fmtTime;
      },
      get noteUnknownPeople() {
        return noteUnknownPeople;
      },
      get isMember() {
        return isMemberUid;
      },
      get canEdit() {
        return canEdit;
      },
      get vbClass() {
        return vbClass;
      },
      get visShort() {
        return visShort;
      },
      get babyTagName() {
        return babyTagName;
      },
      get clock() {
        return clock;
      },
      get firstUrlOf() {
        return firstUrlOf;
      },
      get pollModel() {
        return pollModel;
      },
      get iLiked() {
        return iLiked;
      },
      get isMyUid() {
        return isMyUid;
      },
      get isGod() {
        return isGod;
      },
      get personM() {
        return personM;
      },
      get shortAgo() {
        return shortAgo;
      },
      get isParent() {
        return isParent;
      },
      get cmtBadge() {
        return cmtBadge;
      },
      get cmtVisOf() {
        return cmtVisOf;
      },
      get defaultCmtVis() {
        return defaultCmtVis;
      },
      get _cmtRev() {
        return _cmtRev;
      },
      set _cmtRev(v) {
        _cmtRev = v;
      },
      get canFeed() {
        return canFeed;
      },
      get shortName() {
        return shortName;
      },
      get WD() {
        return WD;
      },
      get Lullaby() {
        return Lullaby;
      },
      get FT() {
        return FT;
      },
      get petState() {
        return petState;
      },
      get PET() {
        return PET;
      },
      get fullness() {
        return fullness;
      },
      get lastFeed() {
        return lastFeed;
      },
      get _petKey() {
        return _petKey;
      },
      set _petKey(v) {
        _petKey = v;
      },
      get _petSay() {
        return _petSay;
      },
      set _petSay(v) {
        _petSay = v;
      },
      get nextFeedAt() {
        return nextFeedAt;
      },
      get ago() {
        return ago;
      },
      get hm() {
        return hm;
      },
      get BT() {
        return BT;
      },
      set BT(v) {
        BT = v;
      },
      get sideSec() {
        return sideSec;
      },
      get SL() {
        return SL;
      },
      set SL(v) {
        SL = v;
      },
      get KINDS() {
        return KINDS;
      },
      get FW() {
        return FW;
      },
      set FW(v) {
        FW = v;
      },
      get fwEnd() {
        return fwEnd;
      },
      set fwEnd(v) {
        fwEnd = v;
      },
      get dkey() {
        return dkey;
      },
      get intervalMin() {
        return intervalMin;
      },
      get ggTrackLater() {
        return ggTrackLater;
      },
      get ggDday() {
        return ggDday;
      },
      get ggWon() {
        return ggWon;
      },
      get LS() {
        return LS;
      },
      get CP_NOTICE() {
        return CP_NOTICE;
      },
    }))
  );
}
// (← 05-feed.js)
function devCommentVis(c) {
  return (
    !isBlockedUid(c.created_by) &&
    (!S.dev || isGod() || (devVis(c.max_chon, c.vis_side) && ((c.min_chon ?? 0) < 99 || S.dev.chon === 0 || S.dev.chon >= 99)))
  );
}
// (← 05-feed.js)
function captionTags(s) {
  return [...String(s || '').matchAll(/#([\p{L}\p{N}_]{1,20})/gu)].map(m => m[1]);
}
// (← 05-feed.js)
function ggWon(n) {
  return n == null ? '' : Number(n).toLocaleString('ko-KR') + '원';
}
// (← 05-feed.js)
function ggDday(g) {
  if (!g.ends_at) return '';
  const ms = new Date(g.ends_at) - Date.now();
  if (ms <= 0) return '';
  const d = Math.floor(ms / 864e5),
    h = Math.floor(ms / 36e5);
  return d >= 1 ? `D-${d}` : h >= 1 ? `${h}시간 남음` : '곧 마감';
}
// (← 05-feed.js)
function ggTrackLater(id, kind, place) {
  const k = id + kind + place;
  if (_ggT.has(k)) return;
  _ggT.add(k);
  setTimeout(() => {
    try {
      fire(DB.rpc.gongguTrack({ p_item: id, p_kind: kind, p_place: place, p_family: ggFam() }), 'gonggu');
    } catch (_) {}
  }, 400);
}
// (← 05-feed.js)
// 댓글 기본 공개범위: 최근 쓴 설정 → 없으면 내가 속한 쪽(아빠쪽/엄마쪽), 부부·양쪽은 전체
function defaultCmtVis() {
  // 한 번 바꾸면 그 뒤로는 본인이 고른 설정(범위·쪽)을 그대로 기억.
  // 고른 적이 없으면: 자기 쪽에만(아래 mine). 양쪽 다 속한 가족과 엄마·아빠 구분이 없는 부모는 전체
  const me = S.me || {};
  // 내 쪽: 친가·외가 가족·친척·친구는 소속된 쪽, 엄마는 엄마쪽, 아빠는 아빠쪽 (배우자는 어느 쪽 댓글이든 늘 봄)
  const mine =
    me.role === 'parent'
      ? me.parent_kind === 'mom'
        ? 'M'
        : me.parent_kind === 'dad'
          ? 'P'
          : null
      : me.side === 'P' || me.side === 'M'
        ? me.side
        : null;
  // 2026-12-27: 이미 쓰던 친가·외가 가족도 한 번은 '자기 쪽만'으로 맞춤(예전에 고른 값은 이때 한 번만 비움)
  if (mine && !LS.get('jia_cmt_vis_v2', null)) {
    try {
      localStorage.removeItem('jia_cmt_vis');
      localStorage.removeItem('jia_cmt_vis_side');
    } catch (_) {}
    LS.set('jia_cmt_vis_v2', 1);
  }
  // 친구는 '친구끼리만'으로 시작(2026-12-27, 친구끼리만이 생긴 날 한 번 맞춤)
  const friend = me.role !== 'parent' && (me.chon ?? 0) >= 99;
  if (friend && (LS.get('jia_cmt_vis_v2', 0) || 0) < 2) {
    try {
      localStorage.removeItem('jia_cmt_vis');
      localStorage.removeItem('jia_cmt_vis_side');
    } catch (_) {}
    LS.set('jia_cmt_vis_v2', 2);
  }
  const m = LS.get('jia_cmt_vis', null);
  if (m !== null) return { max_chon: m, vis_side: LS.get('jia_cmt_vis_side', null) };
  return { max_chon: friend ? CMT_FO : 99, vis_side: mine };
}
// (← 05-feed.js)
// 지금 남아 있는 기록 가운데 마지막 수유. 시각을 잘못 적어 앞날로 남은 것은 세지 않음
function lastFeed() {
  const lim = Date.now() + 5 * 6e4;
  return (S.feeds || []).find(l => +new Date(l.started_at) <= lim) || null;
}
function fullness() {
  const last = lastFeed();
  if (!last) return 0;
  const r = (Date.now() - new Date(last.started_at)) / 6e4 / intervalMin();
  return Math.max(0, Math.min(100, Math.round((1 - r / 1.2) * 100)));
}
// (← 05-feed.js)
function iLiked(pl) {
  return FEED_DATA().iLiked(pl);
}
// (← 05-feed.js)
function ggFam() {
  return (typeof ACTIVE_FAM !== 'undefined' && ACTIVE_FAM) || S.me?.family_id || null;
}
