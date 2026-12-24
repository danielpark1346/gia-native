/* 피드 데이터 계층: 게시물 페이지 받기, 좋아요·투표(먼저 화면에 반영 → 서버), 댓글 지연 받기, 사람별 통계
   바깥 의존은 createFeedData(deps)로 받음 → 따로 시험 가능 (test/feedData.test.mjs)
   deps: { db: DB(서버 요청 모듈), st: 상태(postsRaw·postsHasMore·loadingMore·mstats·cmtByUid),
           me(): {user_id, phone}, personOf(uid): 같은 사람 키(전화번호), onChange(pid): 그 게시물 다시 그리기, toast(msg) } */
export const PAGE = 24;

export function splitShop(all, seenPins, rand = Math.random) {
  const gg = all.filter(g => g.kind !== 'coupang');
  let cp = all
    .filter(g => g.kind === 'coupang' && g.image_url)
    .map(g => [rand(), g])
    .sort((a, b) => a[0] - b[0])
    .map(x => x[1]);
  const pin = cp.find(g => g.sort < 0 && !(seenPins || []).includes(g.id));
  if (pin) cp = [pin, ...cp.filter(g => g !== pin)];
  return { gg, cp, cpPin: pin ? pin.id : null };
}

export function createFeedData(deps) {
  const { db, st } = deps,
    me = () => deps.me() || {},
    same = uid => deps.personOf(uid) === me().phone;

  const iLiked = pl => (pl || []).some(l => same(l.user_id));
  const likeUids = pl => {
    const seen = new Set(),
      out = [];
    (pl || []).forEach(l => {
      const k = deps.personOf(l.user_id);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(l.user_id);
      }
    });
    return out;
  };

  // 게시물 한 페이지: 피드=게시순, 앨범=찍은 날짜순. more면 이어 붙임, 아니면 지금까지 본 만큼(최소 PAGE) 다시 받음
  async function fetchPage({ more = false, view = 'feed' } = {}) {
    if (more && (st.loadingMore || !st.postsHasMore)) return null;
    const from = more ? st.postsRaw?.length || 0 : 0;
    const to = more ? from + PAGE - 1 : Math.max(st.postsRaw?.length || 0, PAGE) - 1;
    if (more) st.loadingMore = true;
    const base = st.postsRaw; // 받는 사이에 목록이 다른 보기 것으로 바뀌면(피드↔앨범) 받은 건 버림
    let q = db.posts.select();
    q =
      view === 'grid'
        ? q.order('taken_on', { ascending: false }).order('created_at', { ascending: false })
        : q.eq('album_only', false).order('created_at', { ascending: false }); // 앨범에만 넣은 사진은 피드에 안 보임
    const { data, error } = await q.range(from, to);
    if (more) st.loadingMore = false;
    if (error) {
      console.error(error);
      return null;
    }
    if (st.postsRaw !== base) return null;
    const rows = data || [];
    // 댓글은 누를 때 받음(처음 부담↓): 개수만 남기고 본문은 비움
    rows.forEach(p => {
      p._cmtN = Array.isArray(p.post_comments) && p.post_comments[0] && typeof p.post_comments[0].count === 'number' ? p.post_comments[0].count : 0;
      p._cmtLoaded = false;
      p.post_comments = [];
    });
    // 투표 집계는 따로 (묶어 받기의 스키마 캐시 의존을 피함)
    try {
      const pollIds = rows.filter(p => p.poll).map(p => p.id);
      if (pollIds.length) {
        const { data: vd } = await db.postVotes.selectByPostIdIn(pollIds);
        const byPost = {};
        (vd || []).forEach(v => (byPost[v.post_id] ||= []).push({ option_id: v.option_id, user_id: v.user_id }));
        rows.forEach(p => {
          p.post_votes = byPost[p.id] || [];
        });
      } else
        rows.forEach(p => {
          p.post_votes = [];
        });
    } catch (_) {
      rows.forEach(p => {
        p.post_votes = p.post_votes || [];
      });
    }
    if (more) {
      const have = new Set((st.postsRaw || []).map(p => p.id));
      st.postsRaw.push(...rows.filter(p => !have.has(p.id)));
      st.postsHasMore = rows.length === PAGE;
    } else {
      st.postsRaw = rows;
      st.postsHasMore = rows.length === to + 1;
    }
    return rows;
  }

  // 사람별 댓글·게시물·좋아요·사진 수: 서버가 세서 숫자만 줌 (불러온 글만이 아니라 전체 기준)
  async function loadStats() {
    try {
      const { data, error } = await db.rpc.memberStats();
      if (error) throw error;
      st.mstats = data || null;
      st.cmtByUid = (data && data.cmt) || {};
    } catch (_) {
      st.cmtByUid = st.cmtByUid || {};
    }
  }

  // 좋아요: 화면에 먼저 반영하고 서버로. 내 다른 기기에서 눌렀어도 '누름'으로 봄(중복 방지)
  async function toggleLike(p, forceOn = false) {
    if (!p) return;
    const liked = iLiked(p.post_likes);
    if (liked && forceOn) return;
    if (liked) {
      p.post_likes = p.post_likes.filter(l => !same(l.user_id));
      deps.onChange(p.id);
      await db.postLikes.deleteByPostIdUserId(p.id, me().user_id);
    } else {
      p.post_likes.push({ user_id: me().user_id });
      deps.onChange(p.id);
      await db.postLikes.insert({ post_id: p.id });
    }
  }

  // 투표: 같은 칸 다시 누르면 취소, 하나만 고르는 투표면 이전 표를 지우고 새로
  async function toggleVote(p, optId) {
    if (!p || !p.poll) return;
    p.post_votes = p.post_votes || [];
    const mine = p.post_votes.filter(v => same(v.user_id)),
      has = mine.some(v => v.option_id === optId);
    if (has) {
      p.post_votes = p.post_votes.filter(v => !(v.option_id === optId && same(v.user_id)));
      deps.onChange(p.id);
      await db.postVotes.deleteByPostIdOptionIdUserId(p.id, optId, me().user_id);
      return;
    }
    if (!p.poll.multi && mine.length) {
      p.post_votes = p.post_votes.filter(v => !same(v.user_id));
      await db.postVotes.deleteByPostIdUserId(p.id, me().user_id);
    }
    p.post_votes.push({ option_id: optId, user_id: me().user_id });
    deps.onChange(p.id);
    const { error } = await db.postVotes.insert({ post_id: p.id, option_id: optId });
    if (error) deps.toast('투표 실패: ' + error.message);
  }

  // 댓글: 누를 때 그 게시물 것만 (한 번만, 동시에 두 번 안 받음)
  async function loadComments(p) {
    if (!p || p._cmtLoaded || p._cmtLoading) return;
    p._cmtLoading = true;
    try {
      const { data } = await db.postComments.selectByPostId(p.id);
      p.post_comments = data || [];
      p._cmtLoaded = true;
      p._cmtN = p.post_comments.length;
    } catch (_) {
    } finally {
      p._cmtLoading = false;
    }
    deps.onChange(p.id);
  }

  // 공구(gg)·쿠팡(cp): 쿠팡은 접속마다 순서를 섞고, 순서값이 음수인 상품은 아직 안 본 사람에게만 맨 앞 한 번(seenPins)
  async function loadShop(seenPins, rand = Math.random) {
    try {
      const { data } = await db.gonggu.select();
      Object.assign(st, splitShop(data || [], seenPins, rand));
    } catch (_) {
      st.gg = [];
      st.cp = [];
    }
  }

  return { iLiked, likeUids, fetchPage, loadStats, toggleLike, toggleVote, loadComments, loadShop };
}
