/* 스토리 데이터 계층: 아직 안 끝난 스토리 + 내가 본 것·좋아요·댓글 수
   deps: { db, st, sign(paths), signThumbs(paths, w), now(): 지금 시각(ISO) } */
export function tallyStories(myUid, likes, comments) {
  const liked = new Set(),
    likeCnt = {},
    cmtCnt = {};
  (likes || []).forEach(x => {
    likeCnt[x.story_id] = (likeCnt[x.story_id] || 0) + 1;
    if (x.user_id === myUid) liked.add(x.story_id);
  });
  (comments || []).forEach(x => {
    cmtCnt[x.story_id] = (cmtCnt[x.story_id] || 0) + 1;
  });
  return { liked, likeCnt, cmtCnt };
}
export function createStoryData({ db, st, sign, signThumbs, now = () => new Date().toISOString() }) {
  async function load() {
    if (!st.me) return;
    try {
      const { data } = await db.stories.selectByExpiresAtGt(now());
      st.stories = data || [];
      const paths = [...new Set(st.stories.flatMap(s => [s.media_path, s.media_poster].filter(Boolean)))];
      const imgPaths = st.stories.filter(s => s.kind !== 'video').map(s => s.media_path);
      if (paths.length) await Promise.all([sign(paths), signThumbs(imgPaths, 1080)]); // 썸네일로 빠르게
      const ids = st.stories.map(s => s.id);
      if (ids.length) {
        const { data: v } = await db.storyViews.selectByUserIdStoryIdIn(st.me.user_id, ids);
        st.storySeen = new Set((v || []).map(x => x.story_id));
      } else st.storySeen = new Set();
      st.storyLikes = new Set();
      st.storyLikeCnt = {};
      st.storyCmtCnt = {};
      if (ids.length) {
        try {
          const [{ data: lk }, { data: cm }] = await Promise.all([db.storyLikes.selectByStoryIdIn(ids), db.storyComments.selectByStoryIdIn(ids)]);
          const t = tallyStories(st.me.user_id, lk, cm);
          st.storyLikes = t.liked;
          st.storyLikeCnt = t.likeCnt;
          st.storyCmtCnt = t.cmtCnt;
        } catch (_) {}
      }
    } catch (_) {
      st.stories = st.stories || [];
      st.storySeen = st.storySeen || new Set();
      st.storyLikes = st.storyLikes || new Set();
      st.storyLikeCnt = st.storyLikeCnt || {};
      st.storyCmtCnt = st.storyCmtCnt || {};
    }
  }
  return { load };
}
