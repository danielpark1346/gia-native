// 화면 계산: profile — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.
 
export function createProfile(deps) {
  const D = deps; // 바깥 이름: D.이름 (getter라 늘 지금 값)
  function profileModel(uid) {
    // openProfile과 같은 계산을 데이터로
    const m = D.S.members[uid];
    if (!m) return null;
    const uids = D.samePerson(uid),
      mine = uids.includes(D.S.me.user_id);
    const visits = uids.reduce((a, u) => a + (D.S.members[u]?.visit_count || 0), 0);
    const active = uids.reduce((a, u) => a + (D.S.members[u]?.active_sec || 0), 0);
    const leaders = D.familyLeaders();
    const posts = D.S.posts.filter(p => !p.album_only && uids.includes(p.created_by));
    const online = uids.some(u => D.S.online.has(u));
    const seenTs = uids
      .map(u => D.S.members[u]?.last_seen)
      .filter(Boolean)
      .sort()
      .pop();
    const seenD = seenTs ? new Date(seenTs) : null;
    const daysAway = seenTs ? Math.floor((Date.now() - seenTs) / 864e5) : null;
    const wilt = daysAway != null && daysAway >= 7;
    const cmtCount = uids.reduce((a, u) => a + ((D.S.cmtByUid || {})[u] || 0), 0);
    const likeGiven = D.S.mstats
      ? D.mstat('likeGave', uids)
      : D.S.posts.reduce((a, p) => a + (p.post_likes || []).filter(l => uids.includes(l.user_id)).length, 0);
    const storyCnt = (D.S.stories || []).filter(s => uids.includes(s.created_by)).length;
    const temp = D.giaTemp(visits, active, daysAway, D.S.mstats ? D.mstat('posts', uids) : posts.length, cmtCount, likeGiven, storyCnt),
      band = D.tempBand(temp);
    const kingDefs = [
      ['visitKing', '👑', '방문왕', 'vk'],
      ['timeKing', '⏱️', '체류왕', 'tk'],
      ['likeKing', '❤️', '좋아요왕', 'lk'],
      ['storyKing', '✨', '스토리왕', 'sk'],
      ['commentKing', '💬', '댓글왕', 'ck'],
      ['postKing', '📷', '게시물왕', 'pk'],
    ];
    return {
      key: uid + ':' + Date.now(),
      uid,
      mine,
      name: m.nickname || '가족',
      parent: m.role === 'parent',
      chonName: D.CHON[m.chon ?? 99].n,
      online,
      wilt,
      bio: m.bio || '',
      lastSeen: seenD
        ? `마지막 접속 ${seenD.getMonth() + 1}월 ${seenD.getDate()}일 ${seenD.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })} · ${D.shortAgo(seenTs)} 전`
        : mine
          ? ''
          : '아직 접속 기록이 없어요',
      avUrl: D.avUrl(uid) || '',
      stats: D.S.mstats
        ? { posts: D.mstat('posts', uids), media: D.mstat('media', uids), hearts: D.mstat('likeGot', uids) }
        : {
            posts: posts.length,
            media: posts.reduce((a, p) => a + p.post_photos.length, 0),
            hearts: posts.reduce((a, p) => a + D.likeUids(p.post_likes).length, 0),
          },
      kings: m.phone ? kingDefs.filter(d => leaders[d[0]] === m.phone).map(d => ({ cls: d[3], icon: d[1], label: d[2] })) : [],
      temp: { deg: temp, color: band.c, icon: band.i, text: band.t },
      posts: posts.map(p => {
        const f = [...p.post_photos].sort((a, b) => a.sort - b.sort)[0];
        return {
          id: p.id,
          bg: f ? (D.isVid(f) ? (f.poster ? D.urlOf(f.poster) : '') : D.dispUrl(f.path, 800)) : '',
          vsrc: f && D.isVid(f) ? D.urlOf(f.path) || '' : '',
          text: f ? null : (p.caption || '').slice(0, 70),
          video: p.post_photos.some(D.isVid),
          multi: p.post_photos.length > 1,
          locked: p.max_chon === 0,
        };
      }),
      _uids: uids,
      _m: m,
    };
  }
  return { profileModel };
}
