// (← 05-feed.js)
function whoCanSee(maxChon, visSide) {
  const byPhone = {};
  Object.values(S.members).forEach(m => {
    const fo = maxChon >= CMT_FO; // 친구끼리만
    const ok = m.role === 'parent' || ((fo ? m.chon >= 99 : m.chon <= maxChon) && (!visSide || m.side === 'B' || m.side === visSide));
    if (ok) byPhone[m.phone] = m.nickname || '새 가족';
  });
  return Object.values(byPhone);
}
// (← 05-feed.js)
// 👑 개발자 모드 = 읽기 전용: 어떤 쓰기도 막음(실수 전송 방지). 서버 정책도 타 가족 쓰기를 차단함.
function roGuard() {
  if (isGod()) {
    try {
      toast('👑 보기 전용 모드예요 · 개발자 모드에선 작성·수정·삭제가 불가해요');
    } catch (_) {}
    return true;
  }
  return false;
}
// (← 05-feed.js)
// 타이머: 엄마·아빠·가족 = 여기에 기록 / 친척 = 내가 엄마·아빠인 스페이스가 있으면 그 아기에게, 없으면 기록 안 함 / 친구 = 없음
function canTimer() {
  return canFeed() || (!!S.me && myChonEff() < 99);
}
function homeBabies() {
  const f = new Set((S.spaces || []).filter(x => x.is_parent && x.family_id !== ACTIVE_FAM).map(x => x.family_id));
  return (S.allBabies || []).filter(b => f.has(b.family_id));
}
function homeBaby() {
  const l = homeBabies(),
    id = LS.get('gia_home_baby', '');
  return l.find(b => b.id === id) || l[0] || null;
}
const babyNm = b => b.baby_first || b.baby_name || '우리 아기';
function timerTo(sleep) {
  return (sleep ? isParent() : canFeed()) || isGod() ? 'here' : homeBaby() ? 'home' : 'none';
}
function canFeed() {
  return isParent() || isGod() || (S.dev && S.dev.chon !== 'god' ? S.dev.chon : (S.me?.chon ?? 99)) <= 1; // 엄마·아빠와 '가족'만(서버 규칙과 같음). 친척·친구에게는 수유 타이머가 안 보임
}
// (← 05-feed.js)
function isParent() {
  return realParent() && !(S.dev && S.dev.chon !== 0 && !isGod());
}
// (← 05-feed.js)
function devVis(mc, vs) {
  return !S.dev || isGod() || ((mc ?? 99) >= S.dev.chon && devSideOK(vs));
}
// (← 05-feed.js)
function shortName() {
  return S.fam.baby_first || S.fam.baby_name || '아기'; // 저장된 이름 그대로 (성 떼기 같은 추측 안 함)
}
// (← 05-feed.js)
// 태어난 날 = 생후 0일
function ageDays(k) {
  return S.fam.baby_birth
    ? Math.round((Date.parse(String(k).slice(0, 10) + 'T00:00:00Z') - Date.parse(String(S.fam.baby_birth).slice(0, 10) + 'T00:00:00Z')) / 864e5)
    : null;
}
// (← 05-feed.js)
function babyTagName() {
  return shortName();
}
// (← 05-feed.js)
function isBabyTag(t) {
  return t === babyTagName();
}
// (← 05-feed.js)
function isMyUid(uid) {
  return personOf(uid) === S.me.phone;
}
// (← 05-feed.js)
function personOf(uid) {
  return S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]) || uid;
}
// (← 05-feed.js)
// 좋아요를 '사람(전화번호)' 기준으로 중복 제거 — 한 사람이 기기 여러 대여도 1개로 집계
function likeUids(pl) {
  return FEED_DATA().likeUids(pl);
}
// (← 06-story.js)
function nameOf(uid) {
  const ph = S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]);
  return (S.members[uid] || (ph && S.memByPhone && S.memByPhone[ph]))?.nickname || '가족';
}
// (← 06-story.js)
function samePerson(uid) {
  const ph = S.members[uid]?.phone;
  return Object.values(S.members)
    .filter(m => m.phone === ph)
    .map(m => m.user_id);
}
// (← 07-chat.js)
function realParent() {
  return S.me?.role === 'parent';
}
// (← 07-chat.js)
/* ===== 게시물 수정·삭제 (인스타식: ⋯ → 수정 / 삭제) ===== */
function personM(uid) {
  return { uid, url: avUrl(uid) || '', name: nameOf(uid) };
} // React 시트의 사람 한 줄
// (← 07-chat.js)
/* ----- 새 대화 / 단체방 만들기 ----- */
// React 가족 고르기 목록 데이터 (peoplePicker와 같은 계산)
function pickPerson(p, online = true) {
  const m = personByPhone(p);
  return m
    ? {
        phone: p,
        uid: m.user_id,
        url: avUrl(m.user_id) || '',
        av: nameOf(m.user_id),
        name: m.nickname || '가족',
        sub: CHON[m.chon ?? 99]?.n || '',
        online: online && isOnline(p),
      }
    : null;
}
// (← 09-calendar.js)
function canEdit(p) {
  return isParent() || p.created_by === S.me.user_id || (S.members[p.created_by]?.phone && S.members[p.created_by].phone === S.me.phone);
}
