// 화면 계산: story — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.
 
export function createStory(deps) {
  const D = deps; // 바깥 이름: D.이름 (getter라 늘 지금 값)
  function storyModel(s) {
    const uid = s.created_by,
      vid = s.kind === 'video';
    return {
      id: s.id,
      uid,
      mine: D.S.members[uid]?.phone === D.S.me.phone,
      vid,
      src: D.urlOf(s.media_path),
      poster: s.media_poster ? D.urlOf(s.media_poster) : '',
      imgSrc: vid ? '' : D.dispUrl(s.media_path, 1080),
      caption: s.caption || '',
      ago: D.shortAgo(s.created_at),
      name: D.nameOf(uid),
      av: D.avModel(uid),
    };
  }
  return { storyModel };
}
