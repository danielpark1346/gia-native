/* 서버 요청 모음: 피드·앨범·공구
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createFeed(sb) {
  return {
    // 서버 엣지 함수
    edge: {
      linkPreview: (a0) => sb().functions.invoke('link-preview', a0),
    },
    // 표 gonggu
    gonggu: {
      select: () => sb().from('gonggu').select('*').order('sort').order('created_at', { ascending: false }),
    },
    // 표 post_comments
    postComments: {
      selectByPostId: (a0) => sb().from('post_comments').select('*').eq('post_id', a0).order('created_at'),
      insertSingle: (a0) => sb().from('post_comments').insert(a0).select().single(),
      updateById: (a0, a1) => sb().from('post_comments').update(a0).eq('id', a1),
      deleteById: (a0) => sb().from('post_comments').delete().eq('id', a0),
    },
    // 표 post_likes
    postLikes: {
      deleteByPostIdUserId: (a0, a1) => sb().from('post_likes').delete().eq('post_id', a0).eq('user_id', a1),
      insert: (a0) => sb().from('post_likes').insert(a0),
    },
    // 표 post_photos
    postPhotos: {
      deleteByIdIn: (a0) => sb().from('post_photos').delete().in('id', a0),
      insert: (a0) => sb().from('post_photos').insert(a0),
      selectSrcKeys: (a0) => sb().from('post_photos').select('src_key').in('src_key', a0),
    },
    // 표 post_votes
    postVotes: {
      selectByPostIdIn: (a0) => sb().from('post_votes').select('post_id,option_id,user_id').in('post_id', a0),
      deleteByPostIdOptionIdUserId: (a0, a1, a2) => sb().from('post_votes').delete().eq('post_id', a0).eq('option_id', a1).eq('user_id', a2),
      deleteByPostIdUserId: (a0, a1) => sb().from('post_votes').delete().eq('post_id', a0).eq('user_id', a1),
      insert: (a0) => sb().from('post_votes').insert(a0),
      deleteByPostId: (a0) => sb().from('post_votes').delete().eq('post_id', a0),
    },
    // 표 posts
    posts: {
      select: () => sb().from('posts').select('*, post_photos(*), post_likes(user_id), post_comments(count)'),
      deleteById: (a0) => sb().from('posts').delete().eq('id', a0),
      updateById: (a0, a1) => sb().from('posts').update(a0).eq('id', a1),
      insertSingle: (a0) => sb().from('posts').insert(a0).select().single(),
    },
    // 서버 함수(rpc)
    rpc: {
      reportContent: (a0) => sb().rpc('report_content', a0),
      gongguTrack: (a0) => sb().rpc('gonggu_track', a0),
      pathsInUse: (a0) => sb().rpc('paths_in_use', a0),
      clearPostTaken: (a0) => sb().rpc('clear_post_taken', a0),
      setVideoPoster: (a0) => sb().rpc('set_video_poster', a0),
      albumMonth: (a0) => sb().rpc('album_month', a0),
      albumBatchDone: (a0) => sb().rpc('album_batch_done', a0),
      amDev: () => sb().rpc('admin_ok'),
      setConsents: (a0) => sb().rpc('set_consents', a0),   // 약관·광고 수신 동의 저장(동의 시각 기록)
      myConsents: () => sb().rpc('my_consents'),   // 개발자인지: 서버가 로그인한 전화번호로 판단   // 앨범 달력: 그 달 날짜별 사진 수·대표 사진
    },
  };
}
