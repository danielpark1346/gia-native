/* 피드·앨범 (게시물·사진/영상 링크·댓글·좋아요·업로드·공구) */
// (← 00-core.js)
const CAT = { baby: { tag: () => '#' + shortName(), name: () => shortName() }, daily: { tag: () => '#일상', name: () => '가족 일상' } };
// (← 00-core.js)
const STORY_BGS = [['#FF5FA2', '#B44CFF'], ['#FF9F40', '#FF5A2E'], ['#5AA9FF', '#7EDCE8'], ['#3DDC84', '#1FA2A8'], ['#FFD24A', '#FF8FA3'], ['#2b2b2b', '#555']];
// (← 00-core.js)
const STORY_RX = ['❤️', '😂', '😮', '😢', '👏', '🔥'];
// (← 00-core.js)
/* ===== 댓글 바텀시트 (인스타식: 올라와서 댓글 보고 맨 아래서 입력) ===== */
let _cmtSheetPid = null;
// (← 00-core.js)
/* 사진·영상 올리기 (가족 누구나) */
const MAX_VIDEO_MB = Infinity; // 앱 쪽 제한 없음 (실제 한도는 Supabase 저장소 설정)
function focusCard(pid, block, hl) {
  FEED_FOCUS = { pid, block, hl, n: (FEED_FOCUS ? FEED_FOCUS.n : 0) + 1 };renderAlbum();return;
}

// 짧은 표시 라벨
function visLabel(max_chon, vis_side) {
  const base = visShort(max_chon);
  return vis_side === 'P' ? (max_chon >= 99 ? '아빠쪽만' : `아빠쪽 ${base}`) : vis_side === 'M' ? (max_chon >= 99 ? '엄마쪽만' : `엄마쪽 ${base}`) : base;
}








function renderAlbumBar() {   // 앨범 위쪽 줄 (Shell.jsx AlbumBar)
  GiaReact.live($('#albumBar'), 'albumBar', { get: () => ({ key: 'ab', view: S.albumView === 'grid' ? 'grid' : 'feed' }) }, { view: v => { setAlbumView(v); reloadPosts(); mainTop(); }, cal: () => openAlbumCal() });
}

function postGallery(p) {
    return [...p.post_photos].sort((a, b) => a.sort - b.sort).map((ph, i) => ({ src: urlOf(ph.path), video: isVid(ph), poster: ph.poster ? urlOf(ph.poster) : '', name: 'gia_' + (p.taken_on || ''), date: p.taken_on, taken: ph.taken_at || null, place: ph.place || postPlaceOf(p), fwd: { path: ph.path, poster: ph.poster || null, w: ph.width || null, h: ph.height || null, video: isVid(ph) }, post: p.id, pidx: i }));
}



function loadMorePosts() {
    return loadPosts(true);
}



// 찍은 시각(ISO) 또는 null
async function takenAtOf(f) { try { const t = (f && f._takenAt) || await GiaReact.mediaTime.captureTime(f); return t ? new Date(t).toISOString() : null; } catch (_) { return null; } }



function thumbOf(ph) {
    return isVid(ph) ? (ph.poster ? urlOf(ph.poster) : '') : urlOf(ph.path);
}

// React TagEditor용 해시태그 도우미
function reactTagEnv() {
    return ({
      babyName: babyTagName(),
      popular: popularTags,
      norm: normTag,
      isBaby: isBabyTag,
      capTags: captionTags
    });
}

function pickOneMedia() {
    return new Promise(ok => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*';
      inp.onchange = () => ok((inp.files && inp.files[0]) || null); inp.click(); });
}

/* ===== 해시태그: #지아는 고정, 나머지는 자유 ===== */
function normTag(t) {
    return String(t || '').replace(/^#+/, '').replace(/\s+/g, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 20);
}








async function ggOpenLink(g, place) {
  if (!g || !g.link) return;
  try { fire(DB.rpc.gongguTrack({ p_item: g.id, p_kind: 'click', p_place: place, p_family: ggFam() }), 'gonggu'); } catch (_) {}
  try { if (isNative() && Cap.Plugins && Cap.Plugins.Browser) return await Cap.Plugins.Browser.open({ url: g.link }); } catch (_) {}
  window.open(g.link, '_blank');
}

function ggSeenKey() {
    return 'jia_gg_seen';
}

function ggNewest() {
    return (S.gg || []).reduce((a, g) => { const t = g.updated_at || g.created_at || ''; return a > t ? a : t; }, '');
}

function renderAlbum() {
  S.albumFilter ||= 'all';S.albumView ||= (LS.get('jia_albumview', 'feed'));
  renderFilter();renderStories();
  renderAlbumBar();
  // 앨범 피드: 살아 있는 화면. 목록 정렬·날짜 묶기는 화면이 보일 때 albumModel()이 계산
  GiaReact.live($('#feed'), 'feed', { get: albumModel, isOn: () => S.tab === 'album' }, feedActions);   // 더 불러오기·영상 재생·링크 미리보기는 Feed.jsx가
}
// 앨범 화면 값: 피드=올린 순서(게시일 헤더), 앨범=사진마다 찍은 날짜 칸
function albumModel() {
  const feedView = S.albumView !== 'grid';
  let list = S.posts.filter(p => matchFilter(p) && !(feedView && p.album_only));   // 앨범에만 넣은 사진은 피드에 안 보임
  list = feedView
    ? [...list].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
    : albumByShot(list);
  if (!list.length && !S.postsHasMore) return { view: S.albumView === 'grid' ? 'grid' : 'feed', empty: S.albumFilter === 'daily' ? '아직 #일상 게시물이 없어요.' : S.albumFilter === 'baby' ? `아직 ${CAT.baby.tag()} 게시물이 없어요.` : '아직 게시물이 없어요.', groups: [] };
  const pdate = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const gkey = p => feedView ? pdate(p.created_at) : p.taken_on;
  const groups = [];
  for (const p of list) {
    const k = gkey(p);
    const g = groups[groups.length - 1];
    if (g && g.k === k) g.items.push(p); else groups.push({ k, items: [p] });
  }
  return feedModel(groups, feedView ? 'feed' : 'grid');
}



function cvisText(max, side) {
    return (max === 99 && !side) ? '👪 전체' : max === 0 ? '🔒 엄마·아빠' : '🔒 ' + visLabel(max, side);
}

function saveCmtVisDefault(max, side) { LS.set('jia_cmt_vis', max); LS.set('jia_cmt_vis_side', side || null); }
// React 댓글 공개범위 시트: 상한(원댓글·게시물)보다 넓은 선택지는 빼고 보여줌. 확인하면 ok(r)
function openCommentVisR({ max, side, isReply, ceil }, ok) {
  let range = VIS_RANGE, sideL = VIS_SIDE, mx = max, sd = side;
  if (ceil) { range = VIS_RANGE.filter(o => !(+o.v > ceil.max)); if (mx > ceil.max) mx = ceil.max; if (ceil.side) { sideL = VIS_SIDE.filter(([v]) => v === ceil.side); sd = ceil.side; } }
  return openReactSheet('commentVis', { key: 'cv' + Date.now(), isReply, max: mx, side: sd, visEnv: { range, side: sideL } }, { who: whoCanSee, ok: r => { ok(r); closeModal(); } });
}
/* ===== React 피드용 화면 모델: cardHTML과 같은 내용을 '데이터'로 만들어 React(web-react/src/Feed.jsx)에 넘김 ===== */
function rerenderCard(id) {
  const p = S.posts.find(x => x.id === id);const el = $(`.card[data-id="${id}"]`);
  if (!p || !el) return;
  {
    const car = el.querySelector('.car'), sc = car ? car.scrollLeft : 0;
    renderAlbum();
    const car2 = $(`.card[data-id="${id}"] .car`); if (car2 && car2.scrollLeft !== sc) car2.scrollLeft = sc;
    if (_cmtSheetPid === id) renderCmtSheet();
    return;
  }
}


// 댓글 지연 로드: 클릭 시 그 게시물 댓글만 불러오기
function loadPostComments(pid) { return FEED_DATA().loadComments(findPost(pid)); }
function applyCommentRT(payload) {
  const rec = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old; const pid = rec?.post_id;
  const post = pid && findPost(pid); if (!post) return;
  if (!post._cmtLoaded) {   // 아직 안 펼친 글: 개수만 갱신
    if (payload.eventType === 'DELETE') post._cmtN = Math.max(0, (post._cmtN || 0) - 1);
    else if (payload.eventType === 'INSERT') post._cmtN = (post._cmtN || 0) + 1;
    rerenderCard(pid); return;
  }
  post.post_comments = post.post_comments || [];
  if (payload.eventType === 'DELETE') post.post_comments = post.post_comments.filter(c => c.id !== rec.id);
  else {
    // 내가 방금 올린 낙관적 임시댓글의 에코면 무시(중복 방지) — 서버 응답이 임시댓글을 교체함
    if (post.post_comments.some(c => c._pending && c.body === rec.body && (c.sticker || null) === (rec.sticker || null) && (c.parent_id || null) === (rec.parent_id || null) && c.created_by === rec.created_by)) return;
    const ex = post.post_comments.find(c => c.id === rec.id); if (ex) Object.assign(ex, rec); else post.post_comments.push(rec);
  }
  rerenderCard(pid);
}
function toggleVote(pid, optId) { return FEED_DATA().toggleVote(S.posts.find(x => x.id === pid), optId); }

async function toggleLike(id, forceOn = false) {
  if (roGuard()) return;
  return FEED_DATA().toggleLike(S.posts.find(x => x.id === id), forceOn);
}

function cmtActions(pid) {
  const P = () => S.posts.find(x => x.id === pid);
  return {
    close: () => closeCmtSheet(), stk: stkShare,
    visText: (max, side) => cvisText(max, side || null),
    pickVis: o => new Promise(res => {   // 공개범위 시트: 확인하면 새 값, 그냥 닫으면 원래 값
      const cur = { max: o.max, side: o.side || null };
      openCommentVisR({ max: +(o.max ?? 99), side: o.side || null, isReply: !!o.reply, ceil: o.reply ? { max: +(o.reply.max ?? 99), side: o.reply.side || '' } : null },
        r => { cur.max = r.max_chon; cur.side = r.vis_side || null; });
      _modalThemeRestore = () => res({ max: +cur.max, side: cur.side || null }); }),
    replyInfo: cid => { const p = P(); const c = p && p.post_comments.find(x => x.id === cid); if (!c) return null;
      const top = c.parent_id && p.post_comments.some(x => x.id === c.parent_id) ? c.parent_id : c.id, nm = nameOf(c.created_by);
      const topC = p.post_comments.find(x => x.id === top) || c; S.openReplies.add(top);
      return { parent: top, name: nm, max: Math.min(c.max_chon ?? 99, topC.max_chon ?? 99), side: c.vis_side || topC.vis_side || null, prefill: isMyUid(c.created_by) ? '' : `@${nm} ` }; },
    toggleReplies: t => { S.openReplies.has(t) ? S.openReplies.delete(t) : S.openReplies.add(t); rerenderCard(pid); },
    submit: async ({ body, sticker, parent, max, side }) => {
      if (roGuard()) return false;
      let max_chon = max, vis_side = side || null;
      const p = P(); if (p && (p.max_chon ?? 99) >= 0) { max_chon = Math.min(max_chon, p.max_chon ?? 99); if (p.vis_side) vis_side = p.vis_side; }
      if (p && !p._cmtLoaded) await loadPostComments(pid);
      const tempId = 'tmp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      if (p) { p.post_comments = p.post_comments || []; p.post_comments.push({ id: tempId, post_id: pid, body, ...(sticker ? { sticker } : {}), parent_id: parent, max_chon, vis_side, created_by: S.me.user_id, created_at: new Date().toISOString(), _pending: true }); }
      if (parent) S.openReplies.add(parent);
      rerenderCard(pid);
      const { data, error } = await DB.postComments.insertSingle({ post_id: pid, body, ...(sticker ? { sticker } : {}), parent_id: parent, max_chon, vis_side });
      if (error) { if (p) p.post_comments = (p.post_comments || []).filter(c => c.id !== tempId); rerenderCard(pid); toast('댓글 실패: ' + error.message); return false; }
      if (!parent) saveCmtVisDefault(max_chon, vis_side);
      if (p) { p.post_comments = (p.post_comments || []).filter(c => c.id !== tempId); if (!p.post_comments.some(c => c.id === data.id)) p.post_comments.push(data); }
      rerenderCard(pid); return true; },
    saveEdit: async (cid, body, max, side) => { const p = P(), c = p && p.post_comments.find(x => x.id === cid); if (!c) return false;
      let max_chon = max, vis_side = side || null; const edited_at = new Date().toISOString();
      if (c.parent_id) { const pc = p.post_comments.find(x => x.id === c.parent_id); if (pc) { max_chon = Math.min(max_chon, pc.max_chon ?? 99); if (pc.vis_side) vis_side = pc.vis_side; } }
      else if ((p.max_chon ?? 99) >= 0) { max_chon = Math.min(max_chon, p.max_chon ?? 99); if (p.vis_side) vis_side = p.vis_side; }
      const { error } = await DB.postComments.updateById({ body, max_chon, vis_side, edited_at }, c.id);
      if (error) { toast('수정 실패: ' + error.message); return false; }
      saveCmtVisDefault(max_chon, vis_side); Object.assign(c, { body, max_chon, vis_side, edited_at }); rerenderCard(pid); toast('댓글을 수정했어요'); return true; },
    del: async cid => { const p = P(), c = p && p.post_comments.find(x => x.id === cid); if (!c) return;
      const n = p.post_comments.filter(x => x.parent_id === c.id).length;
      if (!await ask(n ? `이 댓글과 답글 ${n}개를 삭제할까요?` : '이 댓글을 삭제할까요?', { ok: '삭제', bad: true })) return;
      const { error } = await DB.postComments.deleteById(c.id); if (error) return toast('삭제 실패: ' + error.message);
      p.post_comments = p.post_comments.filter(x => x.id !== c.id && x.parent_id !== c.id); rerenderCard(pid); toast('삭제했어요'); },
  };
}
function openPostComments(pid) {
  const p = S.posts.find(x => x.id === pid);if (!p) return;
  closeCmtSheet();
  _cmtSheetPid = pid;
  // 그릇·올라오는 효과는 main.jsx Layers가, 키보드 맞추기는 Comments.jsx가
  LY.cmt.push({ key: 'c' + (++_lyN), pid, kind: 'comments', m: cmtModel(pid), act: cmtActions(pid) });renderLayers();
  loadPostComments(pid).then(() => renderCmtSheet());
  return;
}
function renderCmtSheet() {
  { const p = _cmtSheetPid && findPost(_cmtSheetPid); if (p) cmtStkSign((p.post_comments || []).map(c => c.sticker)).then(ok => { if (ok && _cmtSheetPid === p.id) renderCmtSheet(); }); }
  { const it = LY.cmt.find(x => !x.closing); if (!it || !_cmtSheetPid) return; const mdl = cmtModel(_cmtSheetPid); if (mdl) { it.m = mdl; renderLayers(); } return; }
}
function closeCmtSheet() {
  { _cmtSheetPid = null; const it = LY.cmt.find(x => !x.closing); if (!it) return;   // 내려가는 효과 뒤 없앰
    it.closing = true; renderLayers(); setTimeout(() => { LY.cmt = LY.cmt.filter(x => x !== it); renderLayers(); }, 220); return; }
}


function openPostMenu(id) {
  const p0 = S.posts.find(x => x.id === id);if (!p0) return;
  // 메뉴는 "내 글이냐"로만 판단: 내 글=수정/삭제, 남의 글=신고/차단(+부모는 관리 삭제)
  const mine = p0.created_by === S.me.user_id || (S.members[p0.created_by]?.phone && S.members[p0.created_by].phone === S.me.phone);
  const mod = !mine && isParent();
  { const ap = S.members[p0.created_by]; const ph = ap?.phone, nk = ap?.nickname || '작성자';
    return openReactSheet('postMenu', { mine, mod }, { edit: () => openPostEdit(id), del: () => deletePost(id), report: () => reportContent('post', id, ph, '이 게시물'), block: () => toggleBlock(ph, nk) }); }
}
async function deletePost(id) {
  const p0 = S.posts.find(x => x.id === id); if (!p0) return;
  if (!await ask(`이 게시물을 삭제할까요?\n사진·영상 ${p0.post_photos.length}개와 댓글·하트도 함께 삭제되고 되돌릴 수 없어요.`, { ok: '삭제', bad: true })) return;
  const { error } = await DB.posts.deleteById(id);
  if (error) return toast('삭제 실패: ' + error.message);
  removeUnshared(p0.post_photos.flatMap(ph => [ph.path, ph.poster]));
  S.posts = S.posts.filter(x => x.id !== id); renderAlbum(); closeModal(); toast('게시물을 삭제했어요');
}
function openPostEdit(id) {
  const p0 = S.posts.find(x => x.id === id);if (!p0) return;
  const photos = [...p0.post_photos].sort((a, b) => a.sort - b.sort);
  const removed = new Set();
  return openReactSheet('postEdit', { key: 'pe' + id, photos: photos.map(ph => ({ id: ph.id, thumb: thumbOf(ph), vid: isVid(ph) })), date: p0.taken_on, today: dkey(new Date()), accept: mediaAccept(),
    caption: p0.caption || '', baby: (p0.category || 'baby') === 'baby', tags: p0.tags || [], tagEnv: reactTagEnv(), visEnv: visEnvMe(), maxVideoMB: MAX_VIDEO_MB,
    vis: { max: p0.max_chon ?? 99, side: p0.vis_side, peopleSel: (p0.allow_phones || []).length > 0 }, allow: p0.allow_phones || [], people: isFriendMe() ? [] : pickPeople(), poll: p0.poll, hadVotes: (p0.post_votes || []).length > 0 }, {
    toast, who: whoCanSee, editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => keepTaken(f, editedFile(blob)).then(ok))), trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => (nf ? keepTaken(f, nf) : Promise.resolve(null)).then(ok))),
    editExisting: pid => new Promise(async ok => { const ph = photos.find(p => p.id === pid); if (!ph) return ok(null);
      if (isVid(ph)) openVideoTrimmer(async () => { const { data, error } = await DB.storage.download(ph.path);
        if (error || !data) throw error || new Error('no data'); return new File([data], 'v.mp4', { type: data.type || 'video/mp4' }); }, nf => ok(nf || null));
      else { toast('사진 불러오는 중…'); const { data, error } = await DB.storage.download(ph.path);
        if (error || !data) { toast('사진을 불러오지 못했어요'); return ok(null); } openPhotoEditor(data, blob => ok(editedFile(blob))); } }),
    save: async (d, setBtn) => {
      const { caption, taken_on, poll, category, tags } = d, removed = new Set(d.removed), addFiles = d.addFiles, hadVotes = (p0.post_votes || []).length > 0;
      const fr = isFriendMe(), max_chon = fr ? 99 : d.vis.people ? -1 : d.vis.max_chon, vis_side = fr ? null : d.vis.people ? null : d.vis.vis_side, allow_phones = fr ? [] : d.vis.people ? d.allow : [];
      try {
        const { error } = await DB.posts.updateById(
          { caption, taken_on, max_chon, vis_side, allow_phones, category, tags, poll },
          id
        );
        if (error) throw error;
        if (!poll && hadVotes) await DB.postVotes.deleteByPostId(id);
        // 날짜를 직접 바꿨으면 그 날짜가 우선: 사진별 찍은 시각을 비워서 앨범에서도 고른 날짜에 보이게
        if (d.manualDate && photos.some(ph => ph.taken_at)) {
          const { error: et } = await DB.rpc.clearPostTaken({ p_post: id });
          if (et) toast('사진 날짜 바꾸기 실패: ' + et.message); else p0.post_photos.forEach(ph => { ph.taken_at = null; });
        }
        if (removed.size) {
          const gone = photos.filter(ph => removed.has(ph.id));
          const { error: e2 } = await DB.postPhotos.deleteByIdIn([...removed]);
          if (e2) toast('사진 빼기 실패: ' + e2.message);
          else { removeUnshared(gone.flatMap(ph => [ph.path, ph.poster])); p0.post_photos = p0.post_photos.filter(ph => !removed.has(ph.id)); }
        }
        if (addFiles.length) {
          const dir = `${S.me.user_id}/${taken_on}`;
          let sort = photos.reduce((m, ph) => Math.max(m, ph.sort), -1) + 1;
          const newRows = [];
          for (let i = 0; i < addFiles.length; i++) {
            const f = addFiles[i];
            if (f.type.startsWith('video/')) {
              setBtn(`영상 올리는 중... ${i + 1}/${addFiles.length}`);
              const meta = await videoPoster(f), taken_at = d.manualDate ? null : await takenAtOf(f);
              const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
              const vid = crypto.randomUUID(), path = `${dir}/${vid}.${ext}`;
              await uploadResumable(path, f, f.type || 'video/mp4', (a, t) => setBtn(`영상 ${i + 1}/${addFiles.length} · ${Math.floor(a / t * 100)}%`));
              let poster = null;
              if (meta.blob) { poster = `${dir}/${vid}-poster.jpg`; const { error: pe } = await DB.storage.upload(poster, meta.blob); if (pe) poster = null; }
              newRows.push({ post_id: id, path, poster, kind: 'video', width: meta.w, height: meta.h, duration: meta.duration, sort: sort++, taken_at, src_key: await GiaReact.bulk.fileKey(f), ...(await locOf(f)) });
            } else {
              setBtn(`사진 올리는 중... ${i + 1}/${addFiles.length}`);
              const path = `${dir}/${crypto.randomUUID()}.jpg`, taken_at = d.manualDate ? null : await takenAtOf(f);
              const { w, h } = await uploadImage(f, path);
              newRows.push({ post_id: id, path, kind: 'image', width: w, height: h, sort: sort++, taken_at, src_key: await GiaReact.bulk.fileKey(f), ...(await locOf(f)) });
            }
          }
          const { error: ie } = await DB.postPhotos.insert(newRows); if (ie) throw ie;
        }
      } catch (err) { return '수정 실패: ' + String(err.message || err); }
      Object.assign(p0, { caption, taken_on, max_chon, vis_side, allow_phones, category, tags, poll });
      if (!poll) p0.post_votes = [];
      closeModal(); toast('게시물을 수정했어요');
      if (addFiles.length) await loadPosts();
      else { S.posts.sort((a, b) => b.taken_on.localeCompare(a.taken_on) || b.created_at.localeCompare(a.created_at)); renderAlbum(); }
      setTimeout(() => focusCard(id, 'center', 0), 100);
      return null; } });
}


/* =========================================================
 *  영상 자르기 (앞뒤 트리밍) — 선택 구간을 재생하며 녹화해 저장
 *  onSave(file|null): null이면 원본 그대로 사용
 * ========================================================= */
function openVideoTrimmer(source, onSave) {
  {   // React 편집기 (web-react/src/VideoTrimmer.jsx)
    const it = { key: 'p' + (++_lyN), kind: 'videoTrimmer', m: { key: 'vt', source }, act: { toast, save: onSave, close: () => { LY.ped = LY.ped.filter(x => x !== it); renderLayers(); } } };
    LY.ped.push(it); renderLayers();   // 그릇(.ped)은 main.jsx Layers
    return;
  }
}

/* 캘린더로 보기 */
function openAlbumCal() {
  // 📅 날짜로 보기: 처음엔 불러온 게시물로 바로 그리고, 서버에서 그 달 전체(날짜별 사진 수·대표 사진)를 받아 채움
  // (불러오지 않은 예전 달도 정확히 보이게). 날짜 기준 = 사진마다 찍은 날 → 앨범 보기와 같음
  const shots = albumByShot(S.posts);
  const latest = shots[0]?.taken_on || dkey(new Date());
  S.calMonth = latest.slice(0, 7);
  S.calDays ||= {};
  return openReactSheet('albumCal', { key: 'cal' + Date.now(), start: S.calMonth }, {
    month: ym => { S.calMonth = ym; const [y, m] = ym.split('-').map(Number), first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
      const srv = S.calDays[ym];   // 서버 결과 { 'YYYY-MM-DD': { n, thumb } }
      const byDay = {}; if (!srv) shots.forEach(p => { (byDay[p.taken_on] ||= []).push(p); }); const today = dkey(new Date());
      return { title: `${y}년 ${m}월`, prev: dkey(new Date(y, m - 2, 1)).slice(0, 7), next: dkey(new Date(y, m, 1)).slice(0, 7), wd: WD.split(''), blank: first.getDay(),
        days: Array.from({ length: days }, (_, i) => { const d = i + 1, k = `${y}-${pad(m)}-${pad(d)}`;
          if (srv) { const r = srv[k]; return { k, d, has: !!r, today: k === today, n: r ? r.n : 0, thumb: r ? r.thumb : '' }; }
          const ps = byDay[k];
          const ph = ps?.flatMap(p => p.post_photos).find(x => thumbOf(x)); const n = ps ? ps.reduce((a, p) => a + p.post_photos.length, 0) : 0;
          return { k, d, has: !!ps, today: k === today, n, thumb: ph ? thumbOf(ph) : '' }; }) }; },
    fetch: ym => loadCalMonth(ym),
    go: k => { closeModal(); goToAlbumDay(k); } });   // 날짜 칸은 앨범 보기 기준이라 앨범 보기로
}
// 서버에서 한 달치 날짜별 사진 수·대표 사진 받아 S.calDays[ym]에 (대표 사진 주소 서명까지). 실패하면 불러온 게시물로 그린 그대로
async function loadCalMonth(ym) {
  const [y, m] = ym.split('-').map(Number), from = `${ym}-01`, to = dkey(new Date(y, m, 0));
  try {
    const { data, error } = await DB.rpc.albumMonth({ p_from: from, p_to: to }); if (error || !data) return false;
    const imgs = data.filter(r => r.kind === 'image' && r.path).map(r => r.path), vids = data.filter(r => r.poster).map(r => r.poster);
    await Promise.all([signThumbs(imgs, 800), signUrls([...imgs, ...vids])]);
    const out = {}; data.forEach(r => { out[r.d] = { n: r.n, thumb: r.kind === 'image' ? dispUrl(r.path, 800) : r.poster ? urlOf(r.poster) : '' }; });
    S.calDays[ym] = out; return true;
  } catch (_) { return false; }
}
// 앨범(날짜 칸)에서 그 날로 이동: 아직 안 불러온 예전 날이면 더 불러오며 찾음
function goToDay(k) {
  let n = 0; const tryScroll = () => {
    const el = document.getElementById('d-' + k);
    if (el) return mainScroll({ sel: '#d-' + k, block: 'start' });
    const oldest = albumByShot(S.posts).at(-1)?.taken_on || '';
    if (n++ < 40 && S.postsHasMore && (!oldest || oldest > k)) { loadMorePosts(); setTimeout(tryScroll, 450); }
  };
  setTimeout(tryScroll, 50);
}
async function goToAlbumDay(k) {
  setTab('album'); S.albumFilter = 'all'; const ch = setAlbumView('grid');
  if (ch || !S.posts.some(p => p.taken_on === k)) await loadPosts();   // 피드와 앨범은 받는 순서가 달라서 다시 받음
  goToDay(k);
}
/* ----- 앨범에 사진 한꺼번에 추가: 올리기·이어 올리기는 04c-media.js BULK ----- */
function openBulkAdd() {
  if (roGuard()) return;
  const b = BULK().state(); if (b && b.running) return toast('앞에 고른 사진을 아직 올리고 있어요. 끝나면 이어서 추가해 주세요', 3500);
  return openReactSheet('bulkAdd', { key: 'bk' + Date.now(), today: dkey(new Date()), max: GiaReact.bulk.BULK_MAX, accept: mediaAccept(), visEnv: visEnvMe(), vis: { max: LS.get('jia_vis', 99), side: LS.get('jia_vis_side', null) }, people: pickPeople(), allow: [] }, {
    who: whoCanSee, dkey: t => dkey(new Date(t)),
    scan: (fs, onStep) => GiaReact.bulk.scanFiles(fs, { ...GiaReact.mediaTime, existing: BULK().existing, onStep }),
    go: async (list, v, allow, day) => { const vis = { max_chon: v.people ? -1 : v.max_chon, vis_side: v.people ? null : v.vis_side, allow_phones: v.people ? allow : [] };
      if (!(await BULK().start(list, vis, day))) return '앞에 고른 사진을 아직 올리고 있어요';
      if (!v.people) { LS.set('jia_vis', v.max_chon); LS.set('jia_vis_side', v.vis_side); }
      closeModal(); return null; } });
}
async function deleteAlbumPhoto(d) {   // 앨범에만 넣은 사진 한 장 지우기 (그 날 마지막 사진이면 빈 묶음도 같이)
  if (!await ask('이 사진을 앨범에서 삭제할까요?\n되돌릴 수 없어요.', { ok: '삭제', bad: true })) return;
  const p = S.posts.find(x => x.id === d.post), left = p ? p.post_photos.filter(x => x.id !== d.id).length : 1;
  const { error } = left ? await DB.postPhotos.deleteByIdIn([d.id]) : await DB.posts.deleteById(d.post);
  if (error) return toast('삭제 실패: ' + error.message);
  removeUnshared([d.path, d.poster]); closeViewer();
  for (const arr of [S.posts, S.postsRaw || []]) for (const x of arr) if (x.id === d.post) x.post_photos = x.post_photos.filter(y => y.id !== d.id);
  if (!left) { S.posts = S.posts.filter(x => x.id !== d.post); S.postsRaw = (S.postsRaw || []).filter(x => x.id !== d.post); }
  renderAlbum(); toast('삭제했어요');
}
function openNewPost() {
  // 새 게시물 시트
  if (roGuard()) return;
  return openReactSheet('newPost', { key: 'np' + Date.now(), today: dkey(new Date()), maxVideoMB: MAX_VIDEO_MB, accept: mediaAccept(), capPh: `${shortName()}의 오늘, 우리 집 이야기를 남겨주세요 (#태그 가능)`,
    tagEnv: reactTagEnv(), visEnv: visEnvMe(), vis: isFriendMe() ? { max: 99, side: null } : { max: LS.get('jia_vis', 99), side: LS.get('jia_vis_side', null) }, people: isFriendMe() ? [] : pickPeople(), allow: [] },
    { toast, who: whoCanSee, visShort, dkey, editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => keepTaken(f, editedFile(blob)).then(ok))), trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => (nf ? keepTaken(f, nf) : Promise.resolve(null)).then(ok))), submit: reactNewPost });
}
// React 새 게시물 올리기 (기존 #upGo와 같은 순서·같은 문구). 실패하면 오류 문구를 돌려줌
async function reactNewPost(d, setBtn) {
  try {
    if (d.poll === 'ERR') throw new Error('투표 질문과 항목 2개 이상을 입력해주세요');
    const files = d.files, poll = d.poll;
    if (!files.length && !d.caption.trim() && !poll) throw new Error('사진·영상·글·투표 중 하나는 넣어주세요');
    if (d.vis.people && !d.allow.length) throw new Error('볼 사람을 한 명 이상 선택해주세요');
    const date = d.date || dkey(new Date()), dir = `${S.me.user_id}/${date}`, uploaded = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (f.type.startsWith('video/')) {
        setBtn(`영상 준비 중... ${i + 1}/${files.length}`);
        const meta = await videoPoster(f), taken_at = d.manualDate ? null : await takenAtOf(f);
        const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
        const id = crypto.randomUUID(), path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'video/mp4', (a, t) => setBtn(`영상 올리는 중 ${i + 1}/${files.length} · ${Math.floor(a / t * 100)}% (${fmtMB(a)} / ${fmtMB(t)})`));
        let poster = null;
        if (meta.blob) { poster = `${dir}/${id}-poster.jpg`; const { error: pe } = await DB.storage.upload(poster, meta.blob); if (pe) poster = null; }
        uploaded.push({ path, poster, kind: 'video', width: meta.w, height: meta.h, duration: meta.duration, sort: i, taken_at, src_key: await GiaReact.bulk.fileKey(f), ...(await locOf(f)) });
      } else {
        setBtn(`사진 올리는 중... ${i + 1}/${files.length}`);
        const path = `${dir}/${crypto.randomUUID()}.jpg`, taken_at = d.manualDate ? null : await takenAtOf(f);
        const { w, h } = await uploadImage(f, path);
        uploaded.push({ path, kind: 'image', width: w, height: h, sort: i, taken_at, src_key: await GiaReact.bulk.fileKey(f), ...(await locOf(f)) });
      }
    }
    const fr = isFriendMe(), rv = fr ? { ...FRIEND_VIS, people: false } : d.vis, maxc = rv.people ? -1 : rv.max_chon, vside = rv.people ? null : rv.vis_side, allow = rv.people ? d.allow : [];
    const { data: post, error: e1 } = await DB.posts.insertSingle(
      { taken_on: date, category: d.category, tags: d.tags, caption: d.caption.trim() || null, max_chon: maxc, vis_side: vside, allow_phones: allow, poll }
    );
    if (e1) throw e1;
    if (uploaded.length) { const { error: e2 } = await DB.postPhotos.insert(uploaded.map(u => ({ ...u, post_id: post.id }))); if (e2) throw e2; }
    if (!fr) { LS.set('jia_vis', rv.people ? 99 : maxc); LS.set('jia_vis_side', rv.people ? null : vside); }
    closeModal(); toast(uploaded.length ? '올렸어요 📷' : '올렸어요 ✍️'); S.albumFilter = 'all'; await loadPosts();
    mainScroll({ sel: '#d-' + date });
    return null;
  } catch (err) {
    const m = String(err.message || err);
    return '업로드 실패: ' + (/TOO_LARGE|size|large|413/i.test(m) ? tooLargeMsg : /mime|type/i.test(m) ? '지원하지 않는 형식이에요 (mp4·mov·webm, jpg·png)' : m);
  }
}



// 게시물의 위치: 위치가 없는 사진(옛 아이폰 사진 등)은 같은 게시물의 다른 사진·영상 위치를 보여줌 (같은 날 같은 곳에서 찍은 경우가 대부분). 화면 표시만, 서버엔 안 씀
function postPlaceOf(p) { const ph = (p.post_photos || []).find(x => x.place); return ph ? ph.place : ''; }
async function openLikers(pid) {
  const p = S.posts.find(x => x.id === pid);if (!p) return;
  const all = likeUids(p.post_likes);
  if (all.some(u => !S.members[u])) { try { await loadMembers(); renderHeader(); } catch (_) {} }   // 새로 들어온 가족이 명단에 없으면 먼저 받아옴
  const uids = all.filter(u => S.members[u]);
  return openReactSheet('likers', { people: uids.map(personM) }, { profile: u => openProfile(u) });
}




function openPostShare(id) {
  const p = S.posts.find(x => x.id === id);if (!p) return;
  return openReactSheet('postShare', { key: 'ps' + id, rows: sendTargetRows(), sendSvg: SVG.send }, { send: room => sharePostTo(p, room) });
}
async function sharePostTo(p, room) {
  if (!(await reqGate(room))) return;
  const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort), f = photos[0];
  const row = { room, kind: 'post', post_id: p.id, body: p.caption || '', media_path: f ? (isVid(f) ? (f.poster || f.path) : f.path) : null };
  const { data, error } = await DB.messages.insertSingle(row);
  if (error) return toast('보내기 실패: ' + error.message);
  if (!S.allMsgs.some(m => m.id === data.id)) { S.allMsgs.push(data); await signMsgMedia([data]); }
  closeModal(); setTab('chat'); openRoom(room); toast('게시물을 보냈어요');
}
function openMediaSheet(p, ph) {
  const mine = isMyUid(p.created_by), img = !isVid(ph), src = urlOf(ph.path);
  const nm = 'gia_' + (p.taken_on || '');
  { const set = () => { S.viewed = { src, video: isVid(ph), name: nm }; };
    return openReactSheet('mediaSheet', { key: ph.id || ph.path, avatar: mine && img, share: !!(navigator.share || isNative()) }, {
      view: () => { const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort); closeModal(); openViewer(postGallery(p), { idx: Math.max(0, photos.indexOf(ph)) }); },
      save: () => { set(); closeModal(); saveMedia(); }, share: () => { set(); closeModal(); shareMedia(); }, avatar: () => setAvatarFromUrl(src) }); }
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
    await loadMembers(); (typeof refreshPeopleUI === 'function') && refreshPeopleUI(); renderHeader();
    closeModal(); toast('프로필 사진으로 설정했어요');
  } catch (e) { toast('실패: ' + (e.message || e)); }
}


// 알림을 눌러 들어왔을 때 해당 탭으로
// 특정 게시물로 이동 + 강조 (피드에 없으면 더 불러오며 찾기)
function goToPost(pid, openCmt) {
  if (!pid) return; setTab('album'); S.albumFilter = 'all';
  if (setAlbumView('feed')) loadPosts();   // 앨범과 피드는 받는 순서가 달라서 다시 받음
  let n = 0; const tryScroll = () => {
  // React: 게시물이 불러와져 있으면 Feed.jsx가 이동·강조 (입력칸은 React 카드에 없음)
  if (S.posts.some(p => p.id === pid)) return focusCard(pid, 'start', 1800);
  if (n++ < 12) { if (S.postsHasMore) loadMorePosts(); setTimeout(tryScroll, 400); }return;
};
  setTimeout(tryScroll, 300);
}

function cardModel(...a) { return FEED_M().cardModel(...a); }
function feedSlotModel(...a) { return FEED_M().feedSlotModel(...a); }
function feedModel(...a) { return FEED_M().feedModel(...a); }
function cmtModel(...a) { return FEED_M().cmtModel(...a); }
// (← 00-core.js)
// React 피드 버튼 → 기존 동작 함수 (좋아요는 바로 화면 반영 후 서버 저장)
const feedActions = {
  ggBuy: i => ggOpenLink((S.gg || [])[+i], 'feed'), cpOpen: i => ggOpenLink((S.cp || [])[+i], 'feed'), gonggu: i => openGonggu(+i || 0),
  longPress: (id, idx) => { const p = S.posts.find(x => x.id === id); if (!p) return; const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort); if (!photos.length) return;
    openMediaSheet(p, photos[Math.max(0, Math.min(photos.length - 1, idx))]); },
  like: (id, force) => toggleLike(id, !!force),
  comments: id => openPostComments(id),
  menu: id => openPostMenu(id),
  share: id => openPostShare(id),
  xshare: id => sharePostLink(id),
  likers: id => openLikers(id),
  vote: (id, opt) => toggleVote(id, opt),
  pollVoters: id => openPollVoters(id),
  tag: c => { S.albumFilter = c; renderAlbum(); mainTop(); toast(c === 'baby' ? `#${babyTagName()} 게시물만 보는 중` : `#${c.slice(2)} 게시물만 보는 중`); },
  openViewer: (id, idx) => { const p = S.posts.find(x => x.id === id); if (p) openViewer(postGallery(p), { idx: Math.max(0, idx || 0) }); },
  gridOpen: (date, i) => openDateGallery(date, +i),
  gridText: pid => goToPost(pid),
  loadMore: () => loadMorePosts(),
};
// (← 02-ui.js)
function renderFilter() {
  const save = S.albumFilter;
  const items = [['all', '#전체'], ['baby', '#' + esc(babyTagName())], ...popularTags().map(t => ['t:' + t, '#' + esc(t)])];
  if (save.startsWith('t:') && !items.some(i => i[0] === save)) S.albumFilter = 'all';
  {   // React 필터 줄 (Album.jsx Filter). esc는 React가 알아서 하므로 원래 글자로
    const raw = [['all', '#전체'], ['baby', '#' + babyTagName()], ...popularTags().map(t => ['t:' + t, '#' + t])];
    const its = raw.map(([k, t]) => { S.albumFilter = k; const n = S.posts.filter(matchFilter).length; S.albumFilter = save; return { k, t, n, on: save === k }; });
    S.albumFilter = items.some(i => i[0] === save) ? save : 'all';
    GiaReact.live($('#albumFilter'), 'filter', { get: () => ({ key: 'f', items: its }) }, { pick: k => { S.albumFilter = k; renderAlbum(); mainTop(); } });
    return;
  }
}
// (← 01-util.js)
function openDateGallery(date, idx) {
  // 날짜 구분 없이 앨범 전체를 이어서 → 그 날짜 다 봐도 다음 날짜로 계속 넘어감
  const list = albumByShot(S.posts.filter(matchFilter));   // 앨범 칸과 같은 묶음·순서
  const items = []; let offset = 0, acc = 0, hit = false;
  for (const p of list) { if (p.taken_on === date) { hit = true; } if (!hit) acc += p.post_photos.length;
    [...p.post_photos].sort((a, b) => a.sort - b.sort).forEach((ph, i) => items.push({ src: urlOf(ph.path), video: isVid(ph), poster: ph.poster ? urlOf(ph.poster) : '', name: 'gia_' + (p.taken_on || ''), date: p.taken_on, taken: ph.taken_at || null, place: ph.place || postPlaceOf(p), fwd: { path: ph.path, poster: ph.poster || null, w: ph.width || null, h: ph.height || null, video: isVid(ph) }, post: p.album_only ? null : p.id, pidx: ph.osort ?? i, del: p.album_only && canEdit(p) ? { id: ph.id, post: p.id, path: ph.path, poster: ph.poster || null } : null })); }
  offset = acc;
  if (items.length) openViewer(items, { idx: Math.max(0, Math.min(items.length - 1, offset + (idx || 0))) });
}
// (← 03-boot.js)
/* ===== 스토리 (24시간 후 사라짐) ===== */
function activeStoriesByPhone() {   // 전화번호별 활성 스토리(오래된→최신)
  const map = {};
  (S.stories || []).forEach(s => { const m = S.members[s.created_by]; if (!m) return; (map[m.phone] ||= []).push(s); });
  Object.values(map).forEach(a => a.sort((x, y) => x.created_at.localeCompare(y.created_at)));
  return map;
}
// (← 04b-people.js)
// (← 05-feed.js)
function popularTags() { const c = {}; S.posts.forEach(p => (p.tags || []).forEach(t => c[t] = (c[t] || 0) + 1)); return Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).map(x => x[0]); }
// (← 04b-people.js)
// (← 04g-sheets.js)
// (← 07-chat.js)
function openPollVoters(pid) {
  const p = S.posts.find(x => x.id === pid);if (!p || !p.poll) return;
  return reactPollVoters('p' + pid, p.poll, p.post_votes || []);
}
// (← 02-ui.js)
function matchFilter(p) {
    return !isBlockedUid(p.created_by) && (S.albumFilter === 'all' || (S.albumFilter === 'baby' ? (p.category || 'baby') === 'baby' : (p.tags || []).includes(S.albumFilter.slice(2))));
}
// (← 04c-media.js)
// (← 05-feed.js)
// 앨범 보기: 사진마다 찍은 날(taken_at, 없으면 게시물 날짜)로 나눠 날짜 칸에 넣음.
// 같은 날 안에서는 찍은 시각 순(최근 먼저), 찍은 시각을 모르면 게시물 순서. 피드 보기는 그대로 게시물 단위.
function albumByShot(list) {
  const dayOf = (p, ph) => ph.taken_at ? dkey(new Date(ph.taken_at)) : p.taken_on;
  const parts = [];
  for (const p of list) {
    const photos = [...(p.post_photos || [])].sort((a, b) => a.sort - b.sort);
    if (!photos.length) { parts.push({ p, day: p.taken_on, t: '', photos }); continue; }
    const byDay = new Map();
    photos.forEach(ph => { const d = dayOf(p, ph); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(ph); });
    for (const [day, phs] of byDay) {
      phs.sort((a, b) => (a.taken_at && b.taken_at) ? b.taken_at.localeCompare(a.taken_at) : 0);   // 최근에 찍은 것 먼저 (앨범 전체와 같은 방향)
      parts.push({ p, day, t: phs.reduce((m, x) => (x.taken_at && x.taken_at > m ? x.taken_at : m), ''), photos: phs });
    }
  }
  parts.sort((a, b) => (b.day || '').localeCompare(a.day || '') || b.t.localeCompare(a.t) || (b.p.created_at || '').localeCompare(a.p.created_at || ''));
  // 한 게시물 전체가 한 날이면 원래 게시물 그대로, 나뉜 경우만 그 날 사진만 담은 복사본
  return parts.map(x => x.photos.length === (x.p.post_photos || []).length && x.day === x.p.taken_on && !x.photos.some(ph => ph.taken_at)
    ? x.p : { ...x.p, taken_on: x.day, post_photos: x.photos.map((ph, i) => ({ ...ph, sort: i, osort: ph.sort })) });
}
