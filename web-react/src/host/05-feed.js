/* 피드·앨범 (게시물·사진/영상 링크·댓글·좋아요·업로드·공구) */
function focusCard(pid, block, hl) {
  FEED_FOCUS = { pid, block, hl, n: (FEED_FOCUS ? FEED_FOCUS.n : 0) + 1 };renderAlbum();return;
}
function renderViewerFrame() { GiaReact.openSheet(document.getElementById('viewerSlot'), 'viewerFrame', { key: 'vf', ...RF.viewer }, RF.viewerAct); }

// 짧은 표시 라벨
function visLabel(max_chon, vis_side) {
  const base = visShort(max_chon);
  return vis_side === 'P' ? (max_chon >= 99 ? '아빠쪽만' : `아빠쪽 ${base}`) : vis_side === 'M' ? (max_chon >= 99 ? '엄마쪽만' : `엄마쪽 ${base}`) : base;
}

function whoCanSee(maxChon, visSide) {
  const byPhone = {};
  Object.values(S.members).forEach(m => {
    const ok = m.role === 'parent' || (m.chon <= maxChon && (!visSide || m.side === 'B' || m.side === visSide));
    if (ok) byPhone[m.phone] = m.nickname || '새 가족';
  });
  return Object.values(byPhone);
}
// 👑 개발자 모드 = 읽기 전용: 어떤 쓰기도 막음(실수 전송 방지). 서버 정책도 타 가족 쓰기를 차단함.
function roGuard() { if (isGod()) { try { toast('👑 보기 전용 모드예요 · 개발자 모드에선 작성·수정·삭제가 불가해요'); } catch (_) {} return true; } return false; }

function canFeed() {
    return isParent() || isGod() || ((S.dev && S.dev.chon !== 'god' ? S.dev.chon : (S.me?.chon ?? 99)) <= 2);
}

function isParent() {
    return realParent() && !(S.dev && S.dev.chon !== 0 && !isGod());
}

function devVis(mc, vs) {
    return !S.dev || isGod() || ((mc ?? 99) >= S.dev.chon && devSideOK(vs));
}

function devCommentVis(c) {
    return !isBlockedUid(c.created_by) && (!S.dev || isGod() || devVis(c.max_chon, c.vis_side));
}

function shortName() {
    return (S.fam.baby_first || (S.fam.baby_name || '아기').replace(/^박/, ''));
}

// 태어난 날 = 생후 0일
function ageDays(k) {
    return S.fam.baby_birth ? Math.round((Date.parse(String(k).slice(0,10)+'T00:00:00Z') - Date.parse(String(S.fam.baby_birth).slice(0,10)+'T00:00:00Z')) / 864e5) : null;
}

function renderAlbumBar() {   // 앨범 위쪽 줄 (Shell.jsx AlbumBar)
  GiaReact.openSheet($('#albumBar'), 'albumBar', { key: 'ab', view: S.albumView === 'grid' ? 'grid' : 'feed', icons: SHELL_ICONS.bar },
    { view: v => { S.albumView = v; LS.set('jia_albumview', v); renderAlbum(); reloadPosts(); mainTop(); }, cal: () => openAlbumCal() });
}
function focusChatIn() {
  _chatFocusN++;renderChatInput();
}   // 채팅 입력칸에 커서 (React는 ChatInput이 스스로)

function postGallery(p) {
    return [...p.post_photos].sort((a, b) => a.sort - b.sort).map((ph, i) => ({ src: urlOf(ph.path), video: isVid(ph), poster: ph.poster ? urlOf(ph.poster) : '', name: 'gia_' + (p.taken_on || ''), date: p.taken_on, post: p.id, pidx: i }));
}

function openViewer(src, opt = {}) {
  const items = Array.isArray(src) ? src : [{ src, video: opt.video || false, name: opt.name || 'gia', poster: opt.poster || '' }];
  S.viewed = { items, idx: Math.max(0, Math.min(items.length - 1, opt.idx || 0)) };
  // React 뷰어 (web-react/src/Viewer.jsx)
  RF.viewer = { open: true, v: { key: 'v' + Date.now(), idx: S.viewed.idx, items: items.map(it => ({ ...it, dateText: it.date ? fmtDate(it.date) : '' })) } };
  RF.viewerAct = { shown: i => { S.viewed.idx = i; prefetchViewed(); }, save: () => saveMedia(), share: () => shareMedia(), close: () => closeViewer() };
  renderViewerFrame();
  return;
}
function closeViewer() {
  RF.viewer = { open: false };renderViewerFrame();S.mediaCache = {};
}
async function viewedFile() {
  const { src, video, name } = S.viewed.items[S.viewed.idx];
  if (S.mediaCache[src]) return S.mediaCache[src];
  const blob = await (await fetch(src)).blob();
  const ext = video ? (/webm/.test(blob.type) ? 'webm' : /quicktime|mov/.test(blob.type) ? 'mov' : 'mp4') : (/png/.test(blob.type) ? 'png' : 'jpg');
  return (S.mediaCache[src] = new File([blob], `${(name || 'gia').replace(/[^\w.-]+/g, '_')}.${ext}`, { type: blob.type || (video ? 'video/mp4' : 'image/jpeg') }));
}
async function saveMedia() {
  const it = S.viewed.items[S.viewed.idx];
  toast('저장 중...');
  const CapP = window.Capacitor && window.Capacitor.Plugins;
  const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const hasMedia = !!(isNative && CapP && CapP.Media && CapP.Filesystem);
  try {
    const f = await viewedFile();
    if (hasMedia) {
      // 네이티브: 캐시에 파일로 쓰고 → 갤러리에 저장. savePhoto가 끝난 뒤에만 성공 처리.
      const b64 = await fileToB64(f);
      const ext = it.video ? 'mp4' : 'jpg';
      const w = await CapP.Filesystem.writeFile({ path: 'gia_' + Date.now() + '.' + ext, data: String(b64).split(',')[1], directory: 'CACHE' });
      if (it.video) await CapP.Media.saveVideo({ path: w.uri });
      else await CapP.Media.savePhoto({ path: w.uri, fileName: 'gia_' + Date.now() });
      toast(it.video ? '영상을 갤러리에 저장했어요' : '사진을 갤러리에 저장했어요');
      return;
    }
    if (isNative) {
      // Media 플러그인이 없는 구버전 빌드 → 안내
      toast('사진 저장은 최신 버전 앱에서 돼요. 앱을 업데이트해주세요.');
      return;
    }
    // 웹: 다운로드
    const u = URL.createObjectURL(f);
    const a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 8000); toast('저장했어요');
  } catch (e) {
    console.error('[saveMedia]', e);
    toast('저장 실패: ' + (e && e.message ? e.message : '다시 시도해주세요'));
  }
}
async function shareMedia() {
  const it = S.viewed.items[S.viewed.idx];
  if (it.post) return sharePostLink(it.post, it.pidx);   // 게시물 사진이면 바깥 공유버튼과 동일하게 공개 링크(그 사진 선택)로
  const f = S.mediaCache[it.src];       // 미리 받아둔 파일 (null=진행중, false=실패, File=완료)
  try {
    if (f && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return; } // 웹: 파일 즉시 공유(제스처 유지)
  } catch (e) { if (e.name === 'AbortError') return; }
  await nativeShare({ url: it.src, title: 'Gia 가족 앨범', text: it.video ? '지아 영상' : '지아 사진' });   // 네이티브/폴백
}

// more=true면 다음 페이지를 서버에서 더 가져와 이어붙이고, 아니면 지금 불러온 만큼 다시 로드
// 피드 데이터(페이지·좋아요·투표·댓글·통계)는 web-react/src/data/feedData.js 가 맡음. 여기는 화면 연결만
function FEED_DATA() {
  return FEED_DATA.v || (FEED_DATA.v = GiaReact.feedData.createFeedData({
    db: DB, st: S, me: () => S.me, personOf, onChange: id => rerenderCard(id), toast,
  }));
}
async function loadPosts(more = false) {
  const rows = await FEED_DATA().fetchPage({ more, view: S.albumView || LS.get('jia_albumview', 'feed') });
  if (!rows) return;
  if (!more) await FEED_DATA().loadStats();
  const allPaths = S.postsRaw.flatMap(p => p.post_photos.flatMap(ph => [ph.path, ph.poster].filter(Boolean)));
  const imgPaths = S.postsRaw.flatMap(p => p.post_photos.filter(ph => !isVid(ph)).map(ph => ph.path));
  await Promise.all([signUrls(allPaths), signThumbs(imgPaths, 800)]);   // 원본(전체화면용)+피드 썸네일 동시 서명
  S.posts = devFilter(S.postsRaw);
  renderAlbum();
  cacheSave();
}

function loadMorePosts() {
    return loadPosts(true);
}

async function signUrls(paths) {
  const now = Date.now();
  const need = [...new Set(paths.filter(p => !S.urls[p] || S.urls[p].exp < now))];
  const batches = [];
  for (let i = 0; i < need.length; i += 100) batches.push(need.slice(i, i + 100));
  await Promise.all(batches.map(async b => {   // 순차 → 병렬로 서명 요청(로딩 속도 개선)
    const { data } = await DB.storage.createSignedUrls(b, URL_TTL);
    (data || []).forEach(d => { if (d.signedUrl) S.urls[d.path] = { url: d.signedUrl, exp: now + URL_REUSE }; });
  }));
}

function urlOf(p) {
    return S.urls[p]?.url || '';
}

// 피드/그리드용 리사이즈 썸네일 서명 (Supabase 이미지 변환, 토큰에 크기 포함). 원본보다 훨씬 작아 첫 로딩이 빠름
async function signThumbs(paths, w) {
  const now = Date.now(), key = p => `t${w}:${p}`;
  const q = 72;   // 화질 우선(체감 속도 이득보다 화질 저하가 더 크게 느껴짐)
  const need = (paths || []).filter(p => p && (!S.urls[key(p)] || S.urls[key(p)].exp < now));
  await Promise.all(need.map(async p => {
    try { const { data } = await DB.storage.createSignedUrl2(p, URL_TTL, { transform: { width: w, quality: q, resize: 'contain' } });
      if (data && data.signedUrl) S.urls[key(p)] = { url: data.signedUrl, exp: now + URL_REUSE }; } catch (_) {}
  }));
}

function dispUrl(p, w) {
    return S.urls[`t${w}:${p}`]?.url || urlOf(p);
}   // 썸네일 아직/실패면 원본

function isVid(ph) {
    return ph.kind === 'video';
}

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

function babyTagName() {
    return shortName();
}

function isBabyTag(t) {
    return t === babyTagName() || t === '지아';
}

function captionTags(s) {
    return [...String(s || '').matchAll(/#([\p{L}\p{N}_]{1,20})/gu)].map(m => m[1]);
}

function popularTags() { const c = {}; S.posts.forEach(p => (p.tags || []).forEach(t => c[t] = (c[t] || 0) + 1)); return Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).map(x => x[0]); }

function ggWon(n) {
    return n == null ? '' : Number(n).toLocaleString('ko-KR') + '원';
}

function ggDday(g) {
  if (!g.ends_at) return ''; const ms = new Date(g.ends_at) - Date.now(); if (ms <= 0) return '';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5);
  return d >= 1 ? `D-${d}` : h >= 1 ? `${h}시간 남음` : '곧 마감';
}

function ggFam() {
    return (typeof ACTIVE_FAM !== 'undefined' && ACTIVE_FAM) || S.me?.family_id || null;
}

function ggTrackLater(id, kind, place) { const k = id + kind + place; if (_ggT.has(k)) return; _ggT.add(k);
  setTimeout(() => { try { DB.rpc.gongguTrack({ p_item: id, p_kind: kind, p_place: place, p_family: ggFam() }); } catch (_) {} }, 400); }
async function ggOpenLink(g, place) {
  if (!g || !g.link) return;
  try { DB.rpc.gongguTrack({ p_item: g.id, p_kind: 'click', p_place: place, p_family: ggFam() }); } catch (_) {}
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
  const box = $('#feed');
  S.albumFilter ||= 'all';S.albumView ||= (LS.get('jia_albumview', 'feed'));
  renderFilter();renderStories();
  renderAlbumBar();
  const feedView = S.albumView !== 'grid';
  let list = S.posts.filter(matchFilter);
  list = feedView
    ? [...list].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))                                   // 피드=게시순
    : [...list].sort((a, b) => (b.taken_on || '').localeCompare(a.taken_on || '') || (b.created_at || '').localeCompare(a.created_at || ''));  // 앨범=날짜순
  if (!list.length && !S.postsHasMore) {
    const emptyHtml = `<div class="big">📷</div>
      ${S.albumFilter === 'daily' ? '아직 #일상 게시물이 없어요.' : S.albumFilter === 'baby' ? `아직 ${esc(CAT.baby.tag())} 게시물이 없어요.` : '아직 게시물이 없어요.'}<br>오른쪽 아래 ＋ 버튼으로 사진이나 영상을 올려보세요!`;
    GiaReact.renderFeed(box, { view: S.albumView === 'grid' ? 'grid' : 'feed', empty: S.albumFilter === 'daily' ? '아직 #일상 게시물이 없어요.' : S.albumFilter === 'baby' ? `아직 ${CAT.baby.tag()} 게시물이 없어요.` : '아직 게시물이 없어요.', groups: [] }, feedActions);return;
  }
  const pdate = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const gkey = p => feedView ? pdate(p.created_at) : p.taken_on;   // 피드=게시일 헤더, 앨범=촬영일 헤더
  const groups = [];
  for (const p of list) {
    const k = gkey(p);
    const g = groups[groups.length - 1];
    if (g && g.k === k) g.items.push(p); else groups.push({ k, items: [p] });
  }
  GiaReact.renderFeed(box, feedModel(groups, S.albumView === 'grid' ? 'grid' : 'feed'), feedActions);   // 더 불러오기·영상 재생·링크 미리보기는 Feed.jsx가
  return;
}

function isMyUid(uid) {
    return personOf(uid) === S.me.phone;
}

function cvisText(max, side) {
    return (max === 99 && !side) ? '👪 전체' : max === 0 ? '🔒 엄마·아빠' : '🔒 ' + visLabel(max, side);
}

// 댓글 기본 공개범위: 최근 쓴 설정 → 없으면 내가 속한 쪽(아빠쪽/엄마쪽), 부부·양쪽은 전체
function defaultCmtVis() {
  // 처음엔 양가 전체. 한 번 바꾸면 그 뒤로는 본인이 고른 설정(범위·쪽)을 그대로 기억
  const m = LS.get('jia_cmt_vis', null);
  if (m !== null) return { max_chon: m, vis_side: LS.get('jia_cmt_vis_side', null) };
  return { max_chon: 99, vis_side: null };
}
function saveCmtVisDefault(max, side) { LS.set('jia_cmt_vis', max); LS.set('jia_cmt_vis_side', side || null); }
// React 댓글 공개범위 시트: 상한(원댓글·게시물)보다 넓은 선택지는 빼고 보여줌. 확인하면 ok(r)
function openCommentVisR({ max, side, isReply, ceil }, ok) {
  let range = VIS_RANGE, sideL = VIS_SIDE, mx = max, sd = side;
  if (ceil) { range = VIS_RANGE.filter(o => !(+o.v > ceil.max)); if (mx > ceil.max) mx = ceil.max; if (ceil.side) { sideL = VIS_SIDE.filter(([v]) => v === ceil.side); sd = ceil.side; } }
  return openReactSheet('commentVis', { key: 'cv' + Date.now(), isReply, max: mx, side: sd, visEnv: { range, side: sideL } }, { who: whoCanSee, ok: r => { ok(r); closeModal(); } });
}
async function toggleChatVote(mid, optId) {
  const m = S.allMsgs.find(x => x.id === mid); if (!m || !m.poll) return;
  m.msg_votes = m.msg_votes || [];
  const myP = S.me.phone, mineRows = m.msg_votes.filter(v => personOf(v.user_id) === myP);
  const has = mineRows.some(v => v.option_id === optId);
  if (has) {
    m.msg_votes = m.msg_votes.filter(v => !(v.option_id === optId && personOf(v.user_id) === myP)); renderChat();
    await DB.msgVotes.deleteByMessageIdOptionIdUserId(mid, optId, S.me.user_id); return;
  }
  if (!m.poll.multi && mineRows.length) {
    m.msg_votes = m.msg_votes.filter(v => personOf(v.user_id) !== myP);
    await DB.msgVotes.deleteByMessageIdUserId(mid, S.me.user_id);
  }
  m.msg_votes.push({ option_id: optId, user_id: S.me.user_id }); renderChat();
  const { error } = await DB.msgVotes.insert({ message_id: mid, option_id: optId });
  if (error) toast('투표 실패: ' + error.message);
}
/* ===== React 피드용 화면 모델: cardHTML과 같은 내용을 '데이터'로 만들어 React(web-react/src/Feed.jsx)에 넘김 ===== */
function cardModel(p) {
  const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort);
  const cmts = [...p.post_comments].filter(devCommentVis).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const name = nameOf(p.created_by);
  const f = photos[0]; const ar = f?.width && f?.height ? Math.min(1.91, Math.max(0.8, f.width / f.height)) : 0.8;
  const likeU = likeUids(p.post_likes); const likers = likeU.map(u => nameOf(u));
  const cat = p.category || 'baby';
  const capTags = captionTags(p.caption);
  const v = {
    id: p.id, createdBy: p.created_by, name, avUrl: avUrl(p.created_by) || '', time: fmtTime(p.created_at),
    badge: canEdit(p) && ((p.max_chon ?? 99) !== 99 || p.vis_side) ? (p.max_chon === -1 ? { cls: 'vb-all', text: '🔒 지정한 사람만' } : { cls: vbClass(p.vis_side), text: '🔒 ' + visShort(p.max_chon) }) : null,
    tags: [...(cat === 'baby' ? [{ c: 'baby', label: babyTagName() }] : []), ...(p.tags || []).slice(0, cat === 'baby' ? 1 : 2).map(t => ({ c: 't:' + t, label: t }))],
    slides: photos.map(ph => isVid(ph)
      ? { key: ph.path, video: true, src: urlOf(ph.path), poster: ph.poster ? urlOf(ph.poster) : '', dur: ph.duration ? clock(ph.duration) : '' }
      : { key: ph.path, src: dispUrl(ph.path, 800), fallback: urlOf(ph.path) }),
    ar, caption: p.caption || '', linkUrl: firstUrlOf(p.caption) || '', babyTag: babyTagName(),
    poll: pollModel(p),
    liked: iLiked(p.post_likes), likeN: likeU.length, cmtN: (p._cmtLoaded ? cmts.length : p._cmtN) || 0,
    likersText: likers.length ? `${likers[0]}님${likers.length > 1 ? ` 외 ${likers.length - 1}명` : ''}이 좋아합니다` : '',
    extraTags: (p.tags || []).filter(t => !capTags.includes(t)),
  };
  v.sig = JSON.stringify(v);   // 내용이 같으면 React가 이 카드를 다시 그리지 않음
  return v;
}
function feedSlotModel(i) {   // feedSlotHTML과 같은 규칙(공구 우선 → 쿠팡), 노출 집계·첫 자리 1회 고정도 동일
  const L = S.gg || [];
  if (L.length) { const idx = (i - 1) % L.length, g = L[idx]; ggTrackLater(g.id, 'view', 'feed');
    const off = g.price != null && g.orig_price && g.orig_price > g.price ? Math.round((1 - g.price / g.orig_price) * 100) : 0;
    return { kind: 'gg', idx, dday: ggDday(g), image: g.image_url || '', brand: g.brand || '', title: g.title, descr: g.descr || '',
      price: g.price == null ? null : { off, won: ggWon(g.price), orig: off ? ggWon(g.orig_price) : '' } }; }
  const C = S.cp || []; if (!C.length) return null;
  const idx = (i - 1) % C.length, g = C[idx]; ggTrackLater(g.id, 'view', 'feed');
  if (g.id === S.cpPin) { S.cpPin = null; const sn = (LS.get('jia_cp_pin') || '').split(',').filter(Boolean); sn.push(g.id); LS.set('jia_cp_pin', sn.slice(-50).join(',')); }
  return { kind: 'cp', idx, title: g.title, descr: g.descr || '', won: g.price != null ? ggWon(g.price) : '', orig: g.price != null && g.orig_price && g.orig_price > g.price ? ggWon(g.orig_price) : '',
    image: g.image_url || '', notice: CP_NOTICE };
}
function feedModel(groups, view) {
  const out = { view, hasMore: !!S.postsHasMore, groups: [], env: reactEnv(), focus: FEED_FOCUS };
  let cc = 0;
  for (const g of groups) {
    const n = ageDays(g.k), G = { k: g.k, label: fmtDate(g.k), age: n != null && n >= 0 ? ageLabel(n) : '' };
    if (view === 'grid') {
      let pi = 0; G.cells = [];
      g.items.forEach(p => { const phs = [...p.post_photos].sort((a, b) => a.sort - b.sort);
        if (phs.length) phs.forEach(ph => {
          if (isVid(ph)) G.cells.push({ key: ph.path, kind: 'video', date: g.k, i: pi++, poster: ph.poster ? urlOf(ph.poster) : '', src: urlOf(ph.path) || '' });
          else G.cells.push({ key: ph.path, kind: 'image', date: g.k, i: pi++, src: dispUrl(ph.path, 800), fallback: urlOf(ph.path) }); });
        else G.cells.push({ key: 't-' + p.id, kind: 'text', pid: p.id, text: (p.caption || '').slice(0, 80) }); });
    } else {
      G.items = [];
      g.items.forEach(p => {
        G.items.push({ v: cardModel(p) }); cc++;
        if (FEED_SLOT_EVERY > 0 && cc % FEED_SLOT_EVERY === 0) { const ad = feedSlotModel(cc / FEED_SLOT_EVERY); if (ad) G.items.push({ slot: cc / FEED_SLOT_EVERY, ad }); }
      });
    }
    out.groups.push(G);
  }
  return out;
}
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

// 실시간 좋아요/댓글: 전체 리로드 대신 해당 게시물만 증분 업데이트 (동시접속 많아도 가벼움)
function findPost(pid) {
    return (S.postsRaw || []).find(x => x.id === pid) || S.posts.find(x => x.id === pid);
}

// 댓글 지연 로드: 클릭 시 그 게시물 댓글만 불러오기
function loadPostComments(pid) { return FEED_DATA().loadComments(findPost(pid)); }
function applyLikeRT(payload) {
  const rec = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old; const pid = rec?.post_id;
  const post = pid && findPost(pid); if (!post) return;
  post.post_likes = post.post_likes || [];
  if (payload.eventType === 'DELETE') post.post_likes = post.post_likes.filter(l => l.user_id !== rec.user_id);
  else if (!post.post_likes.some(l => l.user_id === rec.user_id)) post.post_likes.push({ user_id: rec.user_id });
  rerenderCard(pid);
}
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
    if (post.post_comments.some(c => c._pending && c.body === rec.body && (c.parent_id || null) === (rec.parent_id || null) && c.created_by === rec.created_by)) return;
    const ex = post.post_comments.find(c => c.id === rec.id); if (ex) Object.assign(ex, rec); else post.post_comments.push(rec);
  }
  rerenderCard(pid);
}
function applyVoteRT(payload) {
  const rec = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old; const pid = rec?.post_id;
  const post = pid && findPost(pid); if (!post) return;
  post.post_votes = post.post_votes || [];
  const same = v => v.option_id === rec.option_id && v.user_id === rec.user_id;
  if (payload.eventType === 'DELETE') post.post_votes = post.post_votes.filter(v => !same(v));
  else if (!post.post_votes.some(same)) post.post_votes.push({ option_id: rec.option_id, user_id: rec.user_id });
  rerenderCard(pid);
}
function toggleVote(pid, optId) { return FEED_DATA().toggleVote(S.posts.find(x => x.id === pid), optId); }

async function toggleLike(id, forceOn = false) {
  if (roGuard()) return;
  return FEED_DATA().toggleLike(S.posts.find(x => x.id === id), forceOn);
}

function cmtModel(pid) {
  const p = S.posts.find(x => x.id === pid); if (!p) return null;
  const all = [...(p.post_comments || [])].filter(devCommentVis).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const ids = new Set(all.map(c => c.id));
  const one = c => { const mine = isMyUid(c.created_by) || isGod(), restricted = (c.max_chon ?? 99) !== 99 || c.vis_side;
    return { id: c.id, author: personM(c.created_by), body: c.body, ago: shortAgo(c.created_at), edited: !!c.edited_at,
      badge: restricted && (mine || isParent() || isGod()) ? cmtBadge(c.max_chon, c.vis_side) : null, mine, canDel: mine || isParent(), max: c.max_chon ?? 99, side: c.vis_side || null }; };
  const comments = all.filter(c => !c.parent_id || !ids.has(c.parent_id)).map(c => { const rs = all.filter(x => x.parent_id === c.id);
    return { ...one(c), replies: rs.map(one), open: rs.length <= 2 || S.openReplies.has(c.id) }; });
  const dcv = defaultCmtVis();
  return { key: pid, pid, rev: ++_cmtRev, loaded: !!p._cmtLoaded, comments, env: reactEnv(), me: personM(S.me.user_id), defVis: { max: dcv.max_chon, side: dcv.vis_side || null } };
}
function cmtActions(pid) {
  const P = () => S.posts.find(x => x.id === pid);
  return {
    close: () => closeCmtSheet(),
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
    submit: async ({ body, parent, max, side }) => {
      if (roGuard()) return false;
      let max_chon = max, vis_side = side || null;
      const p = P(); if (p && (p.max_chon ?? 99) >= 0) { max_chon = Math.min(max_chon, p.max_chon ?? 99); if (p.vis_side) vis_side = p.vis_side; }
      if (p && !p._cmtLoaded) await loadPostComments(pid);
      const tempId = 'tmp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      if (p) { p.post_comments = p.post_comments || []; p.post_comments.push({ id: tempId, post_id: pid, body, parent_id: parent, max_chon, vis_side, created_by: S.me.user_id, created_at: new Date().toISOString(), _pending: true }); }
      if (parent) S.openReplies.add(parent);
      rerenderCard(pid);
      const { data, error } = await DB.postComments.insertSingle({ post_id: pid, body, parent_id: parent, max_chon, vis_side });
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
      if (!confirm(n ? `이 댓글과 답글 ${n}개를 삭제할까요?` : '이 댓글을 삭제할까요?')) return;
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
  if (!confirm(`이 게시물을 삭제할까요?\n사진·영상 ${p0.post_photos.length}개와 댓글·하트도 함께 삭제되고 되돌릴 수 없어요.`)) return;
  const { error } = await DB.posts.deleteById(id);
  if (error) return toast('삭제 실패: ' + error.message);
  removeUnshared(p0.post_photos.flatMap(ph => [ph.path, ph.poster]));
  S.posts = S.posts.filter(x => x.id !== id); renderAlbum(); closeModal(); toast('게시물을 삭제했어요');
}
function openPostEdit(id) {
  const p0 = S.posts.find(x => x.id === id);if (!p0) return;
  const photos = [...p0.post_photos].sort((a, b) => a.sort - b.sort);
  const removed = new Set();
  return openReactSheet('postEdit', { key: 'pe' + id, photos: photos.map(ph => ({ id: ph.id, thumb: thumbOf(ph), vid: isVid(ph) })), date: p0.taken_on, today: dkey(new Date()),
    caption: p0.caption || '', baby: (p0.category || 'baby') === 'baby', tags: p0.tags || [], tagEnv: reactTagEnv(), visEnv: VIS_ENV, maxVideoMB: MAX_VIDEO_MB,
    vis: { max: p0.max_chon ?? 99, side: p0.vis_side, peopleSel: (p0.allow_phones || []).length > 0 }, allow: p0.allow_phones || [], people: pickPeople(), poll: p0.poll, hadVotes: (p0.post_votes || []).length > 0 }, {
    toast, who: whoCanSee, editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => ok(editedFile(blob)))), trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => ok(nf || null))),
    editExisting: pid => new Promise(async ok => { const ph = photos.find(p => p.id === pid); if (!ph) return ok(null);
      if (isVid(ph)) openVideoTrimmer(async () => { const { data, error } = await DB.storage.download(ph.path);
        if (error || !data) throw error || new Error('no data'); return new File([data], 'v.mp4', { type: data.type || 'video/mp4' }); }, nf => ok(nf || null));
      else { toast('사진 불러오는 중…'); const { data, error } = await DB.storage.download(ph.path);
        if (error || !data) { toast('사진을 불러오지 못했어요'); return ok(null); } openPhotoEditor(data, blob => ok(editedFile(blob))); } }),
    save: async (d, setBtn) => {
      const { caption, taken_on, poll, category, tags } = d, removed = new Set(d.removed), addFiles = d.addFiles, hadVotes = (p0.post_votes || []).length > 0;
      const max_chon = d.vis.people ? -1 : d.vis.max_chon, vis_side = d.vis.people ? null : d.vis.vis_side, allow_phones = d.vis.people ? d.allow : [];
      try {
        const { error } = await DB.posts.updateById(
          { caption, taken_on, max_chon, vis_side, allow_phones, category, tags, poll },
          id
        );
        if (error) throw error;
        if (!poll && hadVotes) await DB.postVotes.deleteByPostId(id);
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
              const meta = await videoPoster(f);
              const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
              const vid = crypto.randomUUID(), path = `${dir}/${vid}.${ext}`;
              await uploadResumable(path, f, f.type || 'video/mp4', (a, t) => setBtn(`영상 ${i + 1}/${addFiles.length} · ${Math.floor(a / t * 100)}%`));
              let poster = null;
              if (meta.blob) { poster = `${dir}/${vid}-poster.jpg`; const { error: pe } = await DB.storage.upload(poster, meta.blob); if (pe) poster = null; }
              newRows.push({ post_id: id, path, poster, kind: 'video', width: meta.w, height: meta.h, duration: meta.duration, sort: sort++ });
            } else {
              setBtn(`사진 올리는 중... ${i + 1}/${addFiles.length}`);
              const { blob, w, h } = await compress(f);
              const path = `${dir}/${crypto.randomUUID()}.jpg`;
              const { error: ue } = await DB.storage.upload(path, blob); if (ue) throw ue;
              newRows.push({ post_id: id, path, kind: 'image', width: w, height: h, sort: sort++ });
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
function openPhotoEditor(src, onSave) {
  const img = new Image(); img.crossOrigin = 'anonymous';
  const objUrl = typeof src === 'string' ? null : URL.createObjectURL(src);
  img.onload = () => (buildReact());
  img.onerror = () => { toast('사진을 불러오지 못했어요'); if (objUrl) URL.revokeObjectURL(objUrl); };
  img.src = typeof src === 'string' ? src : objUrl;

  // React 편집기 (web-react/src/PhotoEditor.jsx)
  function buildReact() {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
    if (objUrl) URL.revokeObjectURL(objUrl);
    const stickers = Array.from({ length: STK_N }, (_, i) => 'stickers/' + String(i + 1).padStart(2, '0') + '.webp');
    const it = { key: 'p' + (++_lyN), kind: 'photoEditor', m: { key: 'pe', base: c, emoji: PED_EMOJI, colors: PED_COLORS, filters: PED_FILTERS, stickers },
      act: { toast, save: onSave, close: () => { LY.ped = LY.ped.filter(x => x !== it); renderLayers(); } } };
    LY.ped.push(it); renderLayers();   // 그릇(.ped)은 main.jsx Layers
  }
}

function editedFile(blob) {
    return new File([blob], 'edit_' + Date.now() + '.jpg', { type: 'image/jpeg' });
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
  // 📅 날짜로 보기
  const latest = S.posts[0]?.taken_on || dkey(new Date());
  S.calMonth = latest.slice(0, 7);
  return openReactSheet('albumCal', { key: 'cal' + Date.now(), start: S.calMonth }, {
    month: ym => { S.calMonth = ym; const [y, m] = ym.split('-').map(Number), first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
      const byDay = {}; S.posts.forEach(p => { (byDay[p.taken_on] ||= []).push(p); }); const today = dkey(new Date());
      return { title: `${y}년 ${m}월`, prev: dkey(new Date(y, m - 2, 1)).slice(0, 7), next: dkey(new Date(y, m, 1)).slice(0, 7), wd: WD.split(''), blank: first.getDay(),
        days: Array.from({ length: days }, (_, i) => { const d = i + 1, k = `${y}-${pad(m)}-${pad(d)}`, ps = byDay[k];
          const ph = ps?.flatMap(p => p.post_photos).find(x => thumbOf(x)); const n = ps ? ps.reduce((a, p) => a + p.post_photos.length, 0) : 0;
          return { k, d, has: !!ps, today: k === today, n, thumb: ph ? thumbOf(ph) : '' }; }) }; },
    go: k => { closeModal(); setTab('album'); S.albumFilter = 'all'; renderAlbum(); mainScroll({ sel: '#d-' + k, block: 'start' }); } });
}
/* 큰 파일: 이어 올리기(TUS). 끊겨도 같은 파일을 다시 고르면 이어서 올라감 */
async function uploadResumable(path, file, contentType, onProgress) {
  if (!window.tus) { const { error } = await DB.storage.upload2(path, file, { contentType, cacheControl: '31536000' }); if (error) throw error; return; }
  const { data: { session } } = await DB.auth.getSession();
  await new Promise((resolve, reject) => {
    const up = new tus.Upload(file, {
      endpoint: SUPABASE_URL.replace('.supabase.co', '.storage.supabase.co') + '/storage/v1/upload/resumable',
      retryDelays: [0, 2000, 5000, 10000, 20000, 30000],
      headers: { authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
      uploadDataDuringCreation: true, removeFingerprintOnSuccess: true,
      metadata: { bucketName: 'photos', objectName: path, contentType, cacheControl: '31536000' },
      chunkSize: 6 * 1024 * 1024,
      onError: err => { const st = err?.originalResponse?.getStatus?.(); const body = err?.originalResponse?.getBody?.() || '';
        reject(new Error(st === 413 || /size|exceed|too large/i.test(body) ? 'TOO_LARGE' : (body || err.message || String(err)))); },
      onProgress: (sent, total) => onProgress && onProgress(sent, total),
      onSuccess: resolve,
    });
    up.findPreviousUploads().then(prev => { if (prev.length) up.resumeFromPreviousUpload(prev[0]); up.start(); });
  });
}
function openNewPost() {
  // 새 게시물 시트
  if (roGuard()) return;
  return openReactSheet('newPost', { key: 'np' + Date.now(), today: dkey(new Date()), maxVideoMB: MAX_VIDEO_MB, capPh: `${shortName()}의 오늘, 우리 집 이야기를 남겨주세요 (#태그 가능)`,
    tagEnv: reactTagEnv(), visEnv: VIS_ENV, vis: { max: LS.get('jia_vis', 99), side: LS.get('jia_vis_side', null) }, people: pickPeople(), allow: [] },
    { toast, who: whoCanSee, visShort, dkey, editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => ok(editedFile(blob)))), trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => ok(nf || null))), submit: reactNewPost });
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
        const meta = await videoPoster(f);
        const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
        const id = crypto.randomUUID(), path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'video/mp4', (a, t) => setBtn(`영상 올리는 중 ${i + 1}/${files.length} · ${Math.floor(a / t * 100)}% (${fmtMB(a)} / ${fmtMB(t)})`));
        let poster = null;
        if (meta.blob) { poster = `${dir}/${id}-poster.jpg`; const { error: pe } = await DB.storage.upload(poster, meta.blob); if (pe) poster = null; }
        uploaded.push({ path, poster, kind: 'video', width: meta.w, height: meta.h, duration: meta.duration, sort: i });
      } else {
        setBtn(`사진 올리는 중... ${i + 1}/${files.length}`);
        const { blob, w, h } = await compress(f);
        const path = `${dir}/${crypto.randomUUID()}.jpg`;
        const { error } = await DB.storage.upload(path, blob); if (error) throw error;
        uploaded.push({ path, kind: 'image', width: w, height: h, sort: i });
      }
    }
    const rv = d.vis, maxc = rv.people ? -1 : rv.max_chon, vside = rv.people ? null : rv.vis_side, allow = rv.people ? d.allow : [];
    const { data: post, error: e1 } = await DB.posts.insertSingle(
      { taken_on: date, category: d.category, tags: d.tags, caption: d.caption.trim() || null, max_chon: maxc, vis_side: vside, allow_phones: allow, poll }
    );
    if (e1) throw e1;
    if (uploaded.length) { const { error: e2 } = await DB.postPhotos.insert(uploaded.map(u => ({ ...u, post_id: post.id }))); if (e2) throw e2; }
    LS.set('jia_vis', rv.people ? 99 : maxc); LS.set('jia_vis_side', rv.people ? null : vside);
    closeModal(); toast(uploaded.length ? '올렸어요 📷' : '올렸어요 ✍️'); S.albumFilter = 'all'; await loadPosts();
    mainScroll({ sel: '#d-' + date });
    return null;
  } catch (err) {
    const m = String(err.message || err);
    return '업로드 실패: ' + (/TOO_LARGE|size|large|413/i.test(m) ? tooLargeMsg : /mime|type/i.test(m) ? '지원하지 않는 형식이에요 (mp4·mov·webm, jpg·png)' : m);
  }
}
// 영상 첫 장면을 썸네일로
function videoPoster(file) {
  return new Promise(resolve => {
    const v = document.createElement('video'); const url = URL.createObjectURL(file);
    let done = false; const finish = r => { if (done) return; done = true; URL.revokeObjectURL(url); resolve(r); };
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    setTimeout(() => finish({ w: v.videoWidth || 720, h: v.videoHeight || 1280, duration: v.duration || null }), 8000);
    v.onloadedmetadata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 3); };
    v.onloadeddata = () => setTimeout(() => { if (!done && v.videoWidth) v.onseeked(); }, 2500);   // 일부 안드로이드: 장면 이동(seeked)이 안 와서 썸네일이 빠지던 문제 → 지금 장면으로라도
    v.onseeked = () => {
      try {
        const r = Math.min(1, 1080 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * r); c.height = Math.round(v.videoHeight * r);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        c.toBlob(b => finish({ blob: b, w: v.videoWidth, h: v.videoHeight, duration: v.duration }), 'image/jpeg', 0.8);
      } catch { finish({ w: v.videoWidth, h: v.videoHeight, duration: v.duration }); }
    };
    v.onerror = () => finish({ w: 720, h: 1280, duration: null });
  });
}
async function compress(file, max = 1600, q = 0.85, filter = '') {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); }
  const sw = src.width, sh = src.height, r = Math.min(1, max / Math.max(sw, sh));
  const w = Math.round(sw * r), h = Math.round(sh * r);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (filter) { try { ctx.filter = filter; } catch (_) {} }   // 선택한 필터를 사진에 구워넣기
  ctx.drawImage(src, 0, 0, w, h);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q));
  return { blob, w, h };
}

function feedStartFn() { if (!BT.start) { BT.start = Date.now(); BT.lastAt = Date.now(); LS.set('jia_bf', BT); renderTimers(); renderBottleUI(); } }
function feedResetFn() { if (BT.start && !confirm('진행 중인 수유를 취소할까요?')) return; BT = T0(); LS.set('jia_bf', BT); renderTimers(); renderBottleUI(); }
async function feedSaveFn() {
  commitSide();
  const hasBreast = BT.L + BT.R >= 5, hasBottle = BT.botOn || BT.B >= 5;
  if (!hasBreast && !hasBottle) { BT = T0(); LS.set('jia_bf', BT); renderTimers(); renderBottleUI(); openFeedPicker(); return; }
  const started_at = new Date(BT.start).toISOString(), ended_at = new Date().toISOString(), vis = 99; // 수유는 가족 모두 공개(상세만 비공개)
  const rows = [];
  if (hasBreast) rows.push({ max_chon: vis, kind: 'breast', started_at, ended_at, left_sec: Math.round(BT.L), right_sec: Math.round(BT.R), detail: BT.last });
  if (hasBottle) { const botEnd = BT.B > 0 ? new Date(BT.start + Math.round(BT.B) * 1000).toISOString() : ended_at;
    rows.push({ max_chon: vis, kind: BT.botKind || 'formula', amount_ml: BT.botMl || null, started_at, ended_at: botEnd }); }
  if (S.babyId) rows.forEach(r => r.baby_id = S.babyId);
  const { error } = await DB.babyLogs.insert(rows);
  if (error) return toast('저장 실패: ' + error.message);
  const parts = []; if (hasBreast) parts.push(`모유 ${hm((BT.L + BT.R) / 60)}`); if (hasBottle) parts.push(`${KINDS[BT.botKind || 'formula'].name}${BT.botMl ? ' ' + BT.botMl + 'ml' : ''}`);
  toast(`수유 완료 · ${parts.join(' + ')} 🍼`); BT = T0(); LS.set('jia_bf', BT); renderTimers(); renderBottleUI(); loadFeeds(); loadDay();
}
function feedTabModel() {
  let parent = null, cf = null, name = '지아'; try { if (S.me) { parent = isParent(); cf = canFeed(); } name = shortName(); } catch (_) {}
  const m = { key: 'feedtab', parent, canFeed: cf, babyName: name, wd: WD.split(''), lullaby: Lullaby.current, radio: Radio.current ? { name: Radio.current.name, loading: RADIO_LOADING } : null,
    pet: null, hint: null, sides: null, timer: null, sleep: null, bot: null, week: null, guide: null };
  if (!S.me) return m;
  if (FT.pet) { const st = petState(), P = PET[st], full = fullness();
    if (st !== _petKey) { _petKey = st; _petSay = P.say[Math.floor(Math.random() * P.say.length)].replace('지아', shortName()); }
    const nx = nextFeedAt(), rem = nx ? (nx - Date.now()) / 6e4 : null;
    m.pet = { st, face: P.face, fx: P.fx, mood: P.mood, say: _petSay, full, name: shortName(), meName: nameOf(S.me.user_id),
      last: S.feeds[0] ? `마지막 맘마 ${ago(S.feeds[0].started_at)}` : '아직 맘마 기록이 없어요', next: nx ? `다음 예정 ${fmtTime(nx)} · ${rem >= 0 ? hm(rem) + ' 후' : hm(-rem) + ' 지남'}` : '' }; }
  if (FT.status) { const lastB = S.feeds.find(f => f.kind === 'breast');
    if ((isParent() || isGod()) && lastB?.detail) m.hint = `지난번 ${lastB.detail === 'L' ? '왼쪽' : '오른쪽'}으로 끝 → 이번엔 ${lastB.detail === 'L' ? '오른쪽' : '왼쪽'}부터 시작해요`; }
  if (FT.timers) {
    m.sides = {}; for (const s of ['L', 'R', 'B']) m.sides[s] = { run: BT.side === s, t: clock(sideSec(s)), sub: BT.side === s ? (s === 'B' ? '먹는 중 · 탭하면 정지' : '수유 중 · 탭하면 일시정지') : (BT.start ? '탭해서 계속' : '탭해서 시작') };
    const tot = sideSec('L') + sideSec('R');
    m.timer = { start: !!BT.start };
    if (BT.start) { const el = clock((Date.now() - BT.start) / 1000), remain = 60 - (Date.now() - BT.start) / 6e4;
      Object.assign(m.timer, { startAt: fmtTime(BT.start), el, bf: tot > 0 ? clock(tot) : null, f1: { over: remain <= 0, el, remain: hm(remain) } }); }
    m.sleep = SL.start ? { t: clock((Date.now() - SL.start) / 1000), sub: `${fmtTime(SL.start)}에 잠들었어요`, btn: '깼어요 · 저장' } : { t: '—', sub: '아기가 잠들면 눌러주세요', btn: '잠들었어요' }; }
  if (FT.bot && BT.botOn) m.bot = `${KINDS[BT.botKind || 'formula'].name}${BT.botMl ? ' ' + BT.botMl + 'ml' : ''}`;
  if (FW) { const { days, feeds } = FW, d0 = new Date(days[0] + 'T00:00:00+09:00'), d6 = new Date(days[6] + 'T00:00:00+09:00');
    m.week = { range: `${d0.getMonth() + 1}/${d0.getDate()} ~ ${d6.getMonth() + 1}/${d6.getDate()}`, atToday: fwEnd >= dkey(new Date()), feedsN: (feeds || []).length, parent: isParent() || isGod(),
      data: days.map(dk => { const fs = (feeds || []).filter(f => dkey(f.started_at) === dk), br = fs.filter(f => f.kind === 'breast');
        const fMl = fs.filter(f => f.kind === 'formula').reduce((a, f) => a + (f.amount_ml || 0), 0), pMl = fs.filter(f => f.kind === 'pumped').reduce((a, f) => a + (f.amount_ml || 0), 0);
        const lMin = Math.round(br.reduce((a, f) => a + (f.left_sec || 0) / 60, 0)), rMin = Math.round(br.reduce((a, f) => a + (f.right_sec || 0) / 60, 0));
        const dd = new Date(dk + 'T00:00:00+09:00');
        return { dk, cnt: fs.filter(f => f.kind !== 'pump').length, fMl, pMl, brN: br.length, brMin: lMin + rMin, lMin, rMin, lbl: (dd.getMonth() + 1) + '/' + dd.getDate(), date: dd.getDate(), dow: dd.getDay() }; }) }; }
  if (FT.guide) { const n = Math.max(0, ageDays(dkey(new Date())) ?? 0);
    m.guide = { name: shortName(), n, g: n <= 28 ? ['신생아 (0~4주)', '8~12회', '2~3시간'] : n <= 60 ? ['1~2개월', '8~10회', '2~3시간'] : n <= 90 ? ['2~3개월', '7~9회', '2.5~3.5시간'] : ['3개월 이후', '6~8회', '3~4시간'],
      today: S.feeds.filter(f => dkey(f.started_at) === dkey(new Date())).length, interval: hm(intervalMin()) }; }
  return m;
}

/* =========================================================
 *  프로필 (인스타 스타일)
 * ========================================================= */
function avUrl(uid) { const ph = S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]); let m = S.members[uid] || (ph && S.memByPhone && S.memByPhone[ph]); let p = m?.avatar_path;
  if (!p && ph) p = Object.values(S.members).find(x => x.phone === ph && x.avatar_path)?.avatar_path;
  return p ? urlOf(p) : ''; }

function openLikers(pid) {
  const p = S.posts.find(x => x.id === pid);if (!p) return;
  const uids = likeUids(p.post_likes).filter(u => S.members[u]);
  return openReactSheet('likers', { people: uids.map(personM) }, { profile: u => openProfile(u) });
}
function fullness() { const last = S.feeds[0]; if (!last) return 0;
  const r = (Date.now() - new Date(last.started_at)) / 6e4 / intervalMin(); return Math.max(0, Math.min(100, Math.round((1 - r / 1.2) * 100))); }
async function uploadHealthFiles(pend, onStep) {
  const out = [];
  for (let i = 0; i < pend.length; i++) {
    const p = pend[i]; onStep && onStep(i + 1, pend.length);
    if (p.type === 'pdf') {
      const path = `${S.me.user_id}/health/${crypto.randomUUID()}.pdf`;
      await uploadResumable(path, p.file, 'application/pdf');
      out.push({ path, name: p.name, type: 'pdf' });
    } else {
      const { blob } = await compress(p.file, 2048, 0.9);
      const path = `${S.me.user_id}/health/${crypto.randomUUID()}.jpg`;
      const { error } = await DB.storage.upload(path, blob);
      if (error) throw error;
      out.push({ path, name: p.name, type: 'image' });
    }
  }
  return out;
}
async function signPhoto(path, ttl = 6 * 3600) { try { const { data } = await DB.storage.createSignedUrl(path, ttl); return data?.signedUrl || ''; } catch (_) { return ''; } }

function personOf(uid) {
    return S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]) || uid;
}

// 좋아요를 '사람(전화번호)' 기준으로 중복 제거 — 한 사람이 기기 여러 대여도 1개로 집계
function likeUids(pl) { return FEED_DATA().likeUids(pl); }

function iLiked(pl) { return FEED_DATA().iLiked(pl); }

function openPostShare(id) {
  const p = S.posts.find(x => x.id === id);if (!p) return;
  const ordered = inboxRooms();   // 채팅방 목록과 동일한 정렬(최근순·가족/사이드 우선)
  const subtitleOf = room => room === 'family' ? '가족 모두' : room === 'paternal' ? '친가(아빠쪽)' : room === 'maternal' ? '외가(엄마쪽)' : `단체방 · ${roomPhones(room).length}명`;
  {   // React 공유 시트 (Album.jsx PostShare) — 위와 같은 순서
    const rows = [], seen = new Set();
    const dmRow = ph => { const m = personByPhone(ph); if (!m) return; seen.add(ph); const name = m.nickname || '가족'; rows.push({ phone: ph, target: dmRoom(ph), av: avModel(m.user_id), name, sub: '1:1 메시지', text: name + '1:1 메시지' }); };
    ordered.forEach(x => { if (x.room.startsWith('dm:')) { const peer = roomPeer(x.room); if (peer) dmRow(peer.phone); }
      else { const name = roomName(x.room), sub = subtitleOf(x.room); rows.push({ room: x.room, target: x.room, roomAv: roomAvModel(x.room), name, sub, text: name + sub }); } });
    otherPhones().filter(ph => !seen.has(ph)).forEach(dmRow);
    return openReactSheet('postShare', { key: 'ps' + id, rows, sendSvg: SVG.send }, { send: room => sharePostTo(p, room) });
  }
}
// 통합 공유: ①Capacitor Share 플러그인(네이티브 공유시트, 재빌드 후) → ②웹 공유 API → ③클립보드 복사
async function nativeShare({ title, text, url }) {
  try { if (isNative()) { const SH = Cap.Plugins && Cap.Plugins.Share; if (SH && SH.share) { await SH.share({ title, text, url, dialogTitle: '공유' }); return true; } } }
  catch (e) { if (e && /cancel|abort/i.test((e.message || '') + (e.name || ''))) return true; }
  try { if (navigator.share) { await navigator.share({ title, text, url }); return true; } }
  catch (e) { if (e && e.name === 'AbortError') return true; }
  try { if (url) { await navigator.clipboard.writeText(url); toast('링크를 복사했어요 📋 붙여넣어 공유하세요', 4000); return true; } } catch (_) {}
  toast('이 기기는 공유를 지원하지 않아요'); return false;
}
async function sharePostLink(id, pidx) {
  const p = S.posts.find(x => x.id === id);
  const url = WEB_ORIGIN + '/share.html?id=' + id + (pidx != null ? '&p=' + pidx : '');   // 비가족도 이 게시물만 볼 수 있는 공개 링크(선택 사진 포함)
  const text = p?.caption ? p.caption : `${shortName()} 가족 앨범`;
  await nativeShare({ title: `${shortName()} 가족 앨범`, text, url });
}
async function sharePostTo(p, room) {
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

function pickPeople(exclude = []) {
    return otherPhones().filter(p => !exclude.includes(p)).map(p => pickPerson(p)).filter(Boolean);
}

function firstUrlOf(raw) { const m = (raw || '').match(URL_RE); return m ? toHref(m[0].replace(/[.,!?)\]}]+$/, '')) : null; }
async function getLinkPreview(url) {
  if (url in S_ogCache) return S_ogCache[url];
  try { const { data, error } = await DB.edge.linkPreview({ body: { url } }); S_ogCache[url] = error ? null : data; }
  catch { S_ogCache[url] = null; }
  return S_ogCache[url];
}
// 알림을 눌러 들어왔을 때 해당 탭으로
// 특정 게시물로 이동 + 강조 (피드에 없으면 더 불러오며 찾기)
function goToPost(pid, openCmt) {
  if (!pid) return; setTab('album'); S.albumFilter = 'all'; S.albumView = 'feed'; LS.set('jia_albumview', 'feed'); renderAlbum();
  let n = 0; const tryScroll = () => {
  // React: 게시물이 불러와져 있으면 Feed.jsx가 이동·강조 (입력칸은 React 카드에 없음)
  if (S.posts.some(p => p.id === pid)) return focusCard(pid, 'start', 1800);
  if (n++ < 12) { if (S.postsHasMore) loadMorePosts(); setTimeout(tryScroll, 400); }return;
};
  setTimeout(tryScroll, 300);
}
