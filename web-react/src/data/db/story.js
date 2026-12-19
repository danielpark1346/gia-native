/* 서버 요청 모음: 스토리
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createStory(sb) {
  return {
    // 표 stories
    stories: {
      selectByExpiresAtGt: (a0) => sb().from('stories').select('*').gt('expires_at', a0).order('created_at'),
      insert: (a0) => sb().from('stories').insert(a0),
      deleteById: (a0) => sb().from('stories').delete().eq('id', a0),
    },
    // 표 story_comments
    storyComments: {
      selectByStoryIdIn: (a0) => sb().from('story_comments').select('story_id').in('story_id', a0),
      selectByStoryId: (a0) => sb().from('story_comments').select('*').eq('story_id', a0).order('created_at'),
      insert: (a0) => sb().from('story_comments').insert(a0),
      deleteById: (a0) => sb().from('story_comments').delete().eq('id', a0),
    },
    // 표 story_likes
    storyLikes: {
      selectByStoryIdIn: (a0) => sb().from('story_likes').select('story_id,user_id').in('story_id', a0),
      deleteByStoryIdUserId: (a0, a1) => sb().from('story_likes').delete().eq('story_id', a0).eq('user_id', a1),
      insert: (a0) => sb().from('story_likes').insert(a0),
    },
    // 표 story_views
    storyViews: {
      selectByUserIdStoryIdIn: (a0, a1) => sb().from('story_views').select('story_id').eq('user_id', a0).in('story_id', a1),
      insert: (a0) => sb().from('story_views').insert(a0),
    },
  };
}
