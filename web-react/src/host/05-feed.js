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
function renderViewer() {
  const { items, idx } = S.viewed, it = items[idx];
  vz.scale = 1; vz.tx = 0; vz.ty = 0;   // 사진 바뀔 때 줌 초기화
  $('#viewerBox').innerHTML = (it.video
    ? `<video src="${it.src}" ${it.poster ? `poster="${it.poster}"` : ''} controls autoplay playsinline></video>`
    : `<img src="${it.src}" alt="">`)
    + (it.date ? `<div class="viewer-date">${esc(fmtDate(it.date))}</div>` : '');
  const multi = items.length > 1;
  $('#viewerNav').innerHTML = multi
    ? `<button class="vnav prev" id="vPrev" ${idx === 0 ? 'disabled' : ''}>‹</button><button class="vnav next" id="vNext" ${idx === items.length - 1 ? 'disabled' : ''}>›</button><span class="vcount">${idx + 1} / ${items.length}</span>`
    : '';
  if (multi) { $('#vPrev').onclick = e => { e.stopPropagation(); viewerGo(-1); }; $('#vNext').onclick = e => { e.stopPropagation(); viewerGo(1); }; }
  prefetchViewed();
}
function viewerGo(d) { const v = S.viewed; const n = v.idx + d; if (n < 0 || n >= v.items.length) return; v.idx = n; renderViewer(); }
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
async function loadPosts(more = false) {
  if (more && (S.loadingMore || !S.postsHasMore)) return;
  const from = more ? (S.postsRaw?.length || 0) : 0;
  const to = more ? from + POST_PAGE - 1 : Math.max(S.postsRaw?.length || 0, POST_PAGE) - 1;
  if (more) S.loadingMore = true;
  const _view = S.albumView || LS.get('jia_albumview', 'feed');
  let _q = sb.from('posts').select('*, post_photos(*), post_likes(user_id), post_comments(count)');
  _q = (_view === 'grid')
    ? _q.order('taken_on', { ascending: false }).order('created_at', { ascending: false })   // 앨범=날짜(촬영일)순
    : _q.order('created_at', { ascending: false });                                           // 피드=게시(업로드)순
  const { data, error } = await _q.range(from, to);
  if (more) S.loadingMore = false;
  if (error) { console.error(error); return; }
  const rows = data || [];
  // 댓글은 인스타처럼 클릭 시 로드(초기 부하↓): 개수만 받고 본문은 비워둠
  rows.forEach(p => { p._cmtN = (Array.isArray(p.post_comments) && p.post_comments[0] && typeof p.post_comments[0].count === 'number') ? p.post_comments[0].count : 0; p._cmtLoaded = false; p.post_comments = []; });
  // 투표 집계는 별도 쿼리로 (임베드 스키마 캐시 의존 회피)
  try {
    const pollIds = rows.filter(p => p.poll).map(p => p.id);
    if (pollIds.length) { const { data: vd } = await sb.from('post_votes').select('post_id,option_id,user_id').in('post_id', pollIds);
      const byPost = {}; (vd || []).forEach(v => (byPost[v.post_id] ||= []).push({ option_id: v.option_id, user_id: v.user_id }));
      rows.forEach(p => { p.post_votes = byPost[p.id] || []; });
    } else rows.forEach(p => { p.post_votes = []; });
  } catch (_) { rows.forEach(p => { p.post_votes = p.post_votes || []; }); }
  if (more) {
    const have = new Set((S.postsRaw || []).map(p => p.id));
    S.postsRaw.push(...rows.filter(p => !have.has(p.id)));
    S.postsHasMore = rows.length === POST_PAGE;
  } else {
    S.postsRaw = rows;
    S.postsHasMore = rows.length === (to + 1);
  }
  if (!more) {   // 댓글 본문은 지연 로드하되, 사람별 댓글 수 통계는 가벼운 인덱스(작성자만)로 유지
    // 사람별 댓글·게시물·좋아요·사진 수는 서버에서 집계해 숫자만 받음 (댓글 전체를 받지 않음, 불러온 글만이 아니라 전체 기준)
    try { const { data: st, error: se } = await sb.rpc('member_stats'); if (se) throw se; S.mstats = st || null; S.cmtByUid = (st && st.cmt) || {}; } catch (_) { S.cmtByUid = S.cmtByUid || {}; }
  }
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
    const { data } = await sb.storage.from('photos').createSignedUrls(b, URL_TTL);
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
    try { const { data } = await sb.storage.from('photos').createSignedUrl(p, URL_TTL, { transform: { width: w, quality: q, resize: 'contain' } });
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
function tagEditorHTML(id, baby, tags) {
  return `<div class="tagwrap" id="${id}">
    <button type="button" class="babytog ${baby ? 'on' : ''}" data-baby aria-pressed="${baby}"><span class="ck">${baby ? '✓' : '＋'}</span><b>#${esc(babyTagName())}</b><small>${baby ? '선택됨 · 다시 누르면 빼기' : '누르면 추가돼요'}</small></button>
    <div class="tagbox"><span class="tlist">${tags.map(t => `<span class="tchip on" data-t="${esc(t)}">#${esc(t)}<i data-x>✕</i></span>`).join('')}</span>
      <input class="tin" placeholder="다른 태그는 직접 입력 후 엔터 (예: 외가, 산책)" maxlength="21" enterkeyhint="done" autocapitalize="off"></div></div>
  <div class="tsug" id="${id}-sug"></div>`;
}
function bindTagEditor(id) {
  const box = $('#' + id), inp = box.querySelector('.tin'), list = box.querySelector('.tlist'), sug = $('#' + id + '-sug'), tog = box.querySelector('[data-baby]');
  const setBaby = on => { tog.classList.toggle('on', on); tog.setAttribute('aria-pressed', on);
    tog.querySelector('.ck').textContent = on ? '✓' : '＋'; tog.querySelector('small').textContent = on ? '선택됨 · 다시 누르면 빼기' : '누르면 추가돼요'; };
  const cur = () => [...list.querySelectorAll('[data-t]')].map(e => e.dataset.t);
  const renderSug = () => { const have = cur(); const s = popularTags().filter(t => !have.includes(t)).slice(0, 10);
    sug.innerHTML = s.length ? `<small class="muted">자주 쓴 태그 (누르면 추가)</small><div class="tsug-row">${s.map(t => `<button type="button" class="tchip" data-s="${esc(t)}">＋ #${esc(t)}</button>`).join('')}</div>` : ''; };
  const add = raw => { String(raw).split(/[\s,#]+/).forEach(x => { const t = normTag(x); if (!t) return;
      if (isBabyTag(t)) { setBaby(true); return; }
      if (cur().includes(t) || cur().length >= 10) return;
      list.insertAdjacentHTML('beforeend', `<span class="tchip on" data-t="${esc(t)}">#${esc(t)}<i data-x>✕</i></span>`); });
    renderSug(); };
  inp.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ',') && !e.isComposing) { e.preventDefault(); add(inp.value); inp.value = ''; }
    if (e.key === 'Backspace' && !inp.value) { list.lastElementChild?.remove(); renderSug(); } });
  inp.addEventListener('input', () => { if (/[\s,]$/.test(inp.value)) { add(inp.value); inp.value = ''; } });
  inp.addEventListener('blur', () => { if (inp.value.trim()) { add(inp.value); inp.value = ''; } });
  tog.addEventListener('click', () => setBaby(!tog.classList.contains('on')));
  box.querySelector('.tagbox').addEventListener('click', e => {
    if (e.target.closest('[data-x]')) { e.target.closest('[data-t]').remove(); renderSug(); } else inp.focus(); });
  sug.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) add(b.dataset.s); });
  renderSug();
  return { get: (caption = '') => { if (inp.value.trim()) { add(inp.value); inp.value = ''; }
    let baby = tog.classList.contains('on');
    const tags = [...new Set([...cur(), ...captionTags(caption).map(normTag)])].filter(t => { if (isBabyTag(t)) { baby = true; return false; } return !!t; }).slice(0, 10);
    return { category: baby ? 'baby' : 'daily', tags }; } };
}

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
  setTimeout(() => { try { sb.rpc('gonggu_track', { p_item: id, p_kind: kind, p_place: place, p_family: ggFam() }); } catch (_) {} }, 400); }
async function ggOpenLink(g, place) {
  if (!g || !g.link) return;
  try { sb.rpc('gonggu_track', { p_item: g.id, p_kind: 'click', p_place: place, p_family: ggFam() }); } catch (_) {}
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
    await sb.from('msg_votes').delete().eq('message_id', mid).eq('option_id', optId).eq('user_id', S.me.user_id); return;
  }
  if (!m.poll.multi && mineRows.length) {
    m.msg_votes = m.msg_votes.filter(v => personOf(v.user_id) !== myP);
    await sb.from('msg_votes').delete().eq('message_id', mid).eq('user_id', S.me.user_id);
  }
  m.msg_votes.push({ option_id: optId, user_id: S.me.user_id }); renderChat();
  const { error } = await sb.from('msg_votes').insert({ message_id: mid, option_id: optId });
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
async function loadPostComments(pid) {
  const p = findPost(pid); if (!p) return;
  if (p._cmtLoaded) return;
  if (p._cmtLoading) return; p._cmtLoading = true;
  try {
    const { data } = await sb.from('post_comments').select('*').eq('post_id', pid).order('created_at');
    p.post_comments = data || []; p._cmtLoaded = true; p._cmtN = p.post_comments.length;
  } catch (_) {} finally { p._cmtLoading = false; }
  rerenderCard(pid);
}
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
async function toggleVote(pid, optId) {
  const p = S.posts.find(x => x.id === pid); if (!p || !p.poll) return;
  p.post_votes = p.post_votes || [];
  const myP = S.me.phone, mineRows = p.post_votes.filter(v => personOf(v.user_id) === myP);
  const has = mineRows.some(v => v.option_id === optId);
  if (has) {   // 투표 취소
    p.post_votes = p.post_votes.filter(v => !(v.option_id === optId && personOf(v.user_id) === myP)); rerenderCard(pid);
    await sb.from('post_votes').delete().eq('post_id', pid).eq('option_id', optId).eq('user_id', S.me.user_id); return;
  }
  if (!p.poll.multi && mineRows.length) {   // 단일 선택: 기존 표 제거
    p.post_votes = p.post_votes.filter(v => personOf(v.user_id) !== myP);
    await sb.from('post_votes').delete().eq('post_id', pid).eq('user_id', S.me.user_id);
  }
  p.post_votes.push({ option_id: optId, user_id: S.me.user_id }); rerenderCard(pid);
  const { error } = await sb.from('post_votes').insert({ post_id: pid, option_id: optId });
  if (error) toast('투표 실패: ' + error.message);
}

async function toggleLike(id, forceOn = false) {
  if (roGuard()) return;
  const p = S.posts.find(x => x.id === id); if (!p) return;
  const liked = iLiked(p.post_likes);   // 내 다른 기기에서 눌렀어도 '누름'으로 인식 → 중복 방지
  if (liked && forceOn) return;
  if (liked) { p.post_likes = p.post_likes.filter(l => personOf(l.user_id) !== S.me.phone); rerenderCard(id);
    await sb.from('post_likes').delete().eq('post_id', id).eq('user_id', S.me.user_id); }
  else { p.post_likes.push({ user_id: S.me.user_id }); rerenderCard(id);
    await sb.from('post_likes').insert({ post_id: id }); }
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
      const { data, error } = await sb.from('post_comments').insert({ post_id: pid, body, parent_id: parent, max_chon, vis_side }).select().single();
      if (error) { if (p) p.post_comments = (p.post_comments || []).filter(c => c.id !== tempId); rerenderCard(pid); toast('댓글 실패: ' + error.message); return false; }
      if (!parent) saveCmtVisDefault(max_chon, vis_side);
      if (p) { p.post_comments = (p.post_comments || []).filter(c => c.id !== tempId); if (!p.post_comments.some(c => c.id === data.id)) p.post_comments.push(data); }
      rerenderCard(pid); return true; },
    saveEdit: async (cid, body, max, side) => { const p = P(), c = p && p.post_comments.find(x => x.id === cid); if (!c) return false;
      let max_chon = max, vis_side = side || null; const edited_at = new Date().toISOString();
      if (c.parent_id) { const pc = p.post_comments.find(x => x.id === c.parent_id); if (pc) { max_chon = Math.min(max_chon, pc.max_chon ?? 99); if (pc.vis_side) vis_side = pc.vis_side; } }
      else if ((p.max_chon ?? 99) >= 0) { max_chon = Math.min(max_chon, p.max_chon ?? 99); if (p.vis_side) vis_side = p.vis_side; }
      const { error } = await sb.from('post_comments').update({ body, max_chon, vis_side, edited_at }).eq('id', c.id);
      if (error) { toast('수정 실패: ' + error.message); return false; }
      saveCmtVisDefault(max_chon, vis_side); Object.assign(c, { body, max_chon, vis_side, edited_at }); rerenderCard(pid); toast('댓글을 수정했어요'); return true; },
    del: async cid => { const p = P(), c = p && p.post_comments.find(x => x.id === cid); if (!c) return;
      const n = p.post_comments.filter(x => x.parent_id === c.id).length;
      if (!confirm(n ? `이 댓글과 답글 ${n}개를 삭제할까요?` : '이 댓글을 삭제할까요?')) return;
      const { error } = await sb.from('post_comments').delete().eq('id', c.id); if (error) return toast('삭제 실패: ' + error.message);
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
  const { error } = await sb.from('posts').delete().eq('id', id);
  if (error) return toast('삭제 실패: ' + error.message);
  removeUnshared(p0.post_photos.flatMap(ph => [ph.path, ph.poster]));
  S.posts = S.posts.filter(x => x.id !== id); renderAlbum(); closeModal(); toast('게시물을 삭제했어요');
}
function openPostEdit(id) {
  const p0 = S.posts.find(x => x.id === id);if (!p0) return;
  const photos = [...p0.post_photos].sort((a, b) => a.sort - b.sort);
  const removed = new Set();
  let addFiles = [];
  return openReactSheet('postEdit', { key: 'pe' + id, photos: photos.map(ph => ({ id: ph.id, thumb: thumbOf(ph), vid: isVid(ph) })), date: p0.taken_on, today: dkey(new Date()),
    caption: p0.caption || '', baby: (p0.category || 'baby') === 'baby', tags: p0.tags || [], tagEnv: reactTagEnv(), visEnv: VIS_ENV, maxVideoMB: MAX_VIDEO_MB,
    vis: { max: p0.max_chon ?? 99, side: p0.vis_side, peopleSel: (p0.allow_phones || []).length > 0 }, allow: p0.allow_phones || [], people: pickPeople(), poll: p0.poll, hadVotes: (p0.post_votes || []).length > 0 }, {
    toast, who: whoCanSee, editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => ok(editedFile(blob)))), trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => ok(nf || null))),
    editExisting: pid => new Promise(async ok => { const ph = photos.find(p => p.id === pid); if (!ph) return ok(null);
      if (isVid(ph)) openVideoTrimmer(async () => { const { data, error } = await sb.storage.from('photos').download(ph.path);
        if (error || !data) throw error || new Error('no data'); return new File([data], 'v.mp4', { type: data.type || 'video/mp4' }); }, nf => ok(nf || null));
      else { toast('사진 불러오는 중…'); const { data, error } = await sb.storage.from('photos').download(ph.path);
        if (error || !data) { toast('사진을 불러오지 못했어요'); return ok(null); } openPhotoEditor(data, blob => ok(editedFile(blob))); } }),
    save: async (d, setBtn) => {
      const { caption, taken_on, poll, category, tags } = d, removed = new Set(d.removed), addFiles = d.addFiles, hadVotes = (p0.post_votes || []).length > 0;
      const max_chon = d.vis.people ? -1 : d.vis.max_chon, vis_side = d.vis.people ? null : d.vis.vis_side, allow_phones = d.vis.people ? d.allow : [];
      try {
        const { error } = await sb.from('posts').update({ caption, taken_on, max_chon, vis_side, allow_phones, category, tags, poll }).eq('id', id);
        if (error) throw error;
        if (!poll && hadVotes) await sb.from('post_votes').delete().eq('post_id', id);
        if (removed.size) {
          const gone = photos.filter(ph => removed.has(ph.id));
          const { error: e2 } = await sb.from('post_photos').delete().in('id', [...removed]);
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
              if (meta.blob) { poster = `${dir}/${vid}-poster.jpg`; const { error: pe } = await sb.storage.from('photos').upload(poster, meta.blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (pe) poster = null; }
              newRows.push({ post_id: id, path, poster, kind: 'video', width: meta.w, height: meta.h, duration: meta.duration, sort: sort++ });
            } else {
              setBtn(`사진 올리는 중... ${i + 1}/${addFiles.length}`);
              const { blob, w, h } = await compress(f);
              const path = `${dir}/${crypto.randomUUID()}.jpg`;
              const { error: ue } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (ue) throw ue;
              newRows.push({ post_id: id, path, kind: 'image', width: w, height: h, sort: sort++ });
            }
          }
          const { error: ie } = await sb.from('post_photos').insert(newRows); if (ie) throw ie;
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
  function build() {
    let baseC = document.createElement('canvas');
    baseC.width = img.naturalWidth; baseC.height = img.naturalHeight;
    baseC.getContext('2d').drawImage(img, 0, 0);
    if (objUrl) URL.revokeObjectURL(objUrl);
    const overlays = [];       // {el,type,content,color,fx,fy,fs,rot}
    let penPaths = [];         // {color,w,pts:[[fx,fy]...]}
    let curColor = PED_COLORS[0], mode = null, sel = null, curFilter = 'none';
    // 되돌리기(undo): 변경 직전 상태 스냅샷을 쌓고, 버튼으로 복원
    let undoStack = [], restoring = false;
    function snapshot() {
      return { base: baseC, filter: curFilter,
        overlays: overlays.map(o => ({ type: o.type, content: o.content, color: o.color, fx: o.fx, fy: o.fy, fs: o.fs, rot: o.rot, fw: o.fw, fh: o.fh })),
        pen: penPaths.map(p => ({ color: p.color, w: p.w, pts: p.pts.map(pt => pt.slice()) })) };
    }
    function updateUndo() { const u = root && root.querySelector('.undo'); if (u) u.disabled = !undoStack.length; }
    function pushUndo() { if (restoring) return; undoStack.push(snapshot()); if (undoStack.length > 30) undoStack.shift(); updateUndo(); }
    function restoreSnap(s) {
      restoring = true;
      overlays.slice().forEach(o => o.el.remove()); overlays.length = 0; sel = null;
      baseC = s.base; curFilter = s.filter;
      penPaths = s.pen.map(p => ({ color: p.color, w: p.w, pts: p.pts.map(pt => pt.slice()) }));
      s.overlays.forEach(od => { const o = addOverlay(od.type, od.content, od.color);
        o.fx = od.fx; o.fy = od.fy; o.fs = od.fs; o.rot = od.rot; if (od.fw != null) { o.fw = od.fw; o.fh = od.fh; } });
      overlays.forEach(x => x.el.classList.remove('sel')); sel = null;
      restoring = false; fitStage();
    }

    const root = document.createElement('div'); root.className = 'ped';
    root.innerHTML =
      '<div class="ped-top"><button class="x">취소</button><b>사진 꾸미기</b><div class="ped-top-r"><button class="undo" disabled>↶ 되돌리기</button><button class="save">저장</button></div></div>' +
      '<div class="ped-wrap"><div class="pe-stage"><img class="pe-base" alt=""><canvas class="pe-pen"></canvas></div></div>' +
      '<div class="ped-pal hidden" id="pedPal"></div>' +
      '<div class="ped-sw hidden" id="pedSw"></div>' +
      '<div class="ped-crop-bar hidden" id="pedCrop"><button class="cc">취소</button><button class="ap">적용</button></div>' +
      '<div class="ped-tools">' +
        '<button data-t="filter"><span>🎨</span>필터</button>' +
        '<button data-t="crop"><span>✂️</span>자르기</button>' +
        '<button data-t="rotate"><span>🔄</span>회전</button>' +
        '<button data-t="emoji"><span>😊</span>이모지</button>' +
        '<button data-t="sticker"><span>🧷</span>스티커</button>' +
        '<button data-t="shape"><span>⬜</span>도형</button>' +
        '<button data-t="pen"><span>✏️</span>펜</button>' +
        '<button data-t="text"><span>🔤</span>글자</button></div>' +
      '<div class="ped-input hidden"><div class="ped-input-box"><textarea class="ped-ta" rows="2" placeholder="넣을 글자를 입력하세요" autocomplete="off"></textarea><div class="pi-btns"><button type="button" class="pi-cancel">취소</button><button type="button" class="pi-ok">확인</button></div></div></div>';
    document.body.appendChild(root);
    const q = s => root.querySelector(s);
    const stage = q('.pe-stage'), baseImg = q('.pe-base'), pen = q('.pe-pen'), pctx = pen.getContext('2d');
    const palBox = q('#pedPal'), swBox = q('#pedSw');

    function fitStage() {
      const wrap = q('.ped-wrap'), maxW = wrap.clientWidth - 20, maxH = wrap.clientHeight - 20;
      const ar = baseC.width / baseC.height;
      let w = maxW, h = w / ar; if (h > maxH) { h = maxH; w = h * ar; }
      stage.style.width = Math.round(w) + 'px'; stage.style.height = Math.round(h) + 'px';
      baseImg.src = baseC.toDataURL('image/jpeg', 0.95); baseImg.style.filter = curFilter;
      pen.width = Math.round(w); pen.height = Math.round(h);
      drawPen(); overlays.forEach(positionOv);
    }
    function drawPen() {
      pctx.clearRect(0, 0, pen.width, pen.height);
      penPaths.forEach(p => { pctx.strokeStyle = p.color; pctx.lineWidth = Math.max(1, p.w * pen.width); pctx.lineCap = 'round'; pctx.lineJoin = 'round';
        pctx.beginPath(); p.pts.forEach((pt, i) => { const x = pt[0] * pen.width, y = pt[1] * pen.height; i ? pctx.lineTo(x, y) : pctx.moveTo(x, y); }); pctx.stroke(); });
    }
    function positionOv(o) {
      const w = stage.clientWidth, h = stage.clientHeight, size = o.fs * w;
      o.el.style.left = (o.fx * w) + 'px'; o.el.style.top = (o.fy * h) + 'px';
      if (o.content === 'frect') { o.el.style.width = Math.max(2, o.fw * w) + 'px'; o.el.style.height = Math.max(2, o.fh * h) + 'px'; }
      else if (o.type === 'sticker' || o.type === 'shape') { o.el.style.width = size + 'px'; o.el.style.height = size + 'px'; }
      else o.el.style.fontSize = size + 'px';
      o.el.style.transform = `translate(-50%,-50%) rotate(${o.rot}deg)`;
    }
    function select(o) { sel = o; overlays.forEach(x => x.el.classList.toggle('sel', x === o)); }
    // 글자 입력: Capacitor에서 prompt()가 불안정해 앱 내부 입력창 사용
    function pedText(initial, cb) {
      const box = q('.ped-input'), ta = q('.ped-ta'), ok = q('.pi-ok'), cancel = q('.pi-cancel');
      ta.value = initial || ''; box.classList.remove('hidden');
      setTimeout(() => { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (_) {} }, 60);
      const done = v => { box.classList.add('hidden'); ok.onclick = null; cancel.onclick = null; ta.onkeydown = null; cb(v); };
      ok.onclick = () => done(ta.value.trim() || null);
      cancel.onclick = () => done(null);
      ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ok.onclick(); } };
    }
    function addOverlay(type, content, color) {
      const el = document.createElement('div'); el.className = 'pe-ov ' + type;
      if (type === 'sticker') { const im = document.createElement('img'); im.src = content; el.appendChild(im); }
      else if (type === 'shape') { el.classList.add('sh-' + content); el.style.color = color || curColor; }
      else { const sp = document.createElement('span'); sp.textContent = content; el.appendChild(sp); if (type === 'text') el.style.color = color || curColor; }
      const del = document.createElement('button'); del.className = 'pe-h del'; del.textContent = '✕';
      const rs = document.createElement('button'); rs.className = 'pe-h rs'; rs.textContent = '⤢';
      el.append(del, rs); stage.appendChild(el);
      const o = { el, type, content, color: color || curColor, fx: .5, fy: .42, fs: type === 'text' || type === 'emoji' ? .18 : .32, rot: 0 };
      if (content === 'frect') { o.fw = .3; o.fh = .2; }
      overlays.push(o); positionOv(o); select(o); bindOv(o, del, rs); return o;
    }
    function bindOv(o, del, rs) {
      del.onclick = e => { e.stopPropagation(); pushUndo(); o.el.remove(); overlays.splice(overlays.indexOf(o), 1); if (sel === o) sel = null; };
      const pt = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const fr = () => o.content === 'frect';
      const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      // 본체: 한 손가락=이동, 두 손가락=확대·회전 (카톡식)
      const ptrs = new Map(); let base = null, moved = false;
      const snap = () => {
        const a = [...ptrs.values()];
        base = { fx: o.fx, fy: o.fy, fs: o.fs, fw: o.fw, fh: o.fh, rot: o.rot };
        if (a.length >= 2) {
          base.cx = (a[0].x + a[1].x) / 2; base.cy = (a[0].y + a[1].y) / 2;
          base.dist = Math.max(8, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
          base.ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x);
        } else if (a.length === 1) { base.px = a[0].x; base.py = a[0].y; }
      };
      o.el.addEventListener('pointerdown', e => {
        if (mode === 'pen' || e.target === del || e.target === rs) return;
        e.preventDefault(); e.stopPropagation(); select(o);
        try { o.el.setPointerCapture(e.pointerId); } catch (_) {}
        ptrs.set(e.pointerId, pt(e)); moved = false; snap();
      });
      o.el.addEventListener('pointermove', e => {
        if (!ptrs.has(e.pointerId) || !base) return;
        ptrs.set(e.pointerId, pt(e));
        const W = stage.clientWidth, H = stage.clientHeight, a = [...ptrs.values()];
        if (!moved) { pushUndo(); moved = true; }
        if (a.length >= 2) {
          const cx = (a[0].x + a[1].x) / 2, cy = (a[0].y + a[1].y) / 2;
          const dist = Math.max(8, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
          const ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x);
          const f = dist / base.dist;
          o.fx = base.fx + (cx - base.cx) / W; o.fy = base.fy + (cy - base.cy) / H;
          if (fr()) { o.fw = cl(base.fw * f, .02, 2); o.fh = cl(base.fh * f, .02, 2); }
          else o.fs = cl(base.fs * f, .04, 2);
          o.rot = base.rot + (ang - base.ang) * 180 / Math.PI;
        } else {
          o.fx = base.fx + (a[0].x - base.px) / W; o.fy = base.fy + (a[0].y - base.py) / H;
        }
        positionOv(o);
      });
      const end = e => { ptrs.delete(e.pointerId); if (ptrs.size) snap(); else base = null; };
      o.el.addEventListener('pointerup', end);
      o.el.addEventListener('pointercancel', end);
      // 코너 핸들: 한 손가락 확대+회전 (상대값이라 예측 가능)
      rs.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation(); select(o);
        try { rs.setPointerCapture(e.pointerId); } catch (_) {}
        const cx = o.fx * stage.clientWidth, cy = o.fy * stage.clientHeight, p0 = pt(e);
        const d0 = Math.max(8, Math.hypot(p0.x - cx, p0.y - cy)), a0 = Math.atan2(p0.y - cy, p0.x - cx);
        const fs0 = o.fs, fw0 = o.fw, fh0 = o.fh, rot0 = o.rot; let mv0 = false;
        const mv = ev => { const c = pt(ev); if (!mv0) { pushUndo(); mv0 = true; }
          const f = Math.hypot(c.x - cx, c.y - cy) / d0, a = Math.atan2(c.y - cy, c.x - cx);
          if (fr()) { o.fw = cl(fw0 * f, .02, 2); o.fh = cl(fh0 * f, .02, 2); }
          else o.fs = cl(fs0 * f, .04, 2);
          o.rot = rot0 + (a - a0) * 180 / Math.PI; positionOv(o); };
        const up = () => { rs.removeEventListener('pointermove', mv); rs.removeEventListener('pointerup', up); };
        rs.addEventListener('pointermove', mv); rs.addEventListener('pointerup', up);
      });
    }
    // 팔레트/스와치 패널
    function hidePanels() { palBox.classList.add('hidden'); swBox.classList.add('hidden'); }
    function showSwatches(onPick) {
      swBox.innerHTML = PED_COLORS.map(c => `<button class="c ${c === curColor ? 'on' : ''}" style="background:${c}" data-c="${c}"></button>`).join('');
      swBox.classList.remove('hidden');
      swBox.querySelectorAll('.c').forEach(b => b.onclick = () => { curColor = b.dataset.c;
        swBox.querySelectorAll('.c').forEach(x => x.classList.toggle('on', x === b)); onPick && onPick(curColor); });
    }
    function setMode(m) { mode = m; stage.classList.toggle('penning', m === 'pen'); stage.classList.toggle('frecting', m === 'frect');
      root.querySelectorAll('.ped-tools button').forEach(b => b.classList.toggle('on', b.dataset.t === m || (m === 'frect' && b.dataset.t === 'shape'))); }

    // 펜 그리기
    let curPath = null;
    pen.addEventListener('pointerdown', e => { if (mode !== 'pen') return; e.preventDefault(); pen.setPointerCapture(e.pointerId); pushUndo();
      const r = pen.getBoundingClientRect(); curPath = { color: curColor, w: .012, pts: [[(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]] }; penPaths.push(curPath); });
    pen.addEventListener('pointermove', e => { if (mode !== 'pen' || !curPath) return; const r = pen.getBoundingClientRect();
      curPath.pts.push([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]); drawPen(); });
    pen.addEventListener('pointerup', () => { curPath = null; });

    // 자유 사각형: 이미지 위에 드래그해서 원하는 크기의 직사각형 그리기 (윈도우 캡처식)
    let frStart = null, frOv = null;
    pen.addEventListener('pointerdown', e => { if (mode !== 'frect') return; e.preventDefault(); e.stopPropagation(); pen.setPointerCapture(e.pointerId); pushUndo();
      const r = stage.getBoundingClientRect(); frStart = { x: e.clientX - r.left, y: e.clientY - r.top };
      frOv = addOverlay('shape', 'frect', curColor); frOv.fw = 0; frOv.fh = 0;
      frOv.fx = frStart.x / stage.clientWidth; frOv.fy = frStart.y / stage.clientHeight; positionOv(frOv); });
    pen.addEventListener('pointermove', e => { if (mode !== 'frect' || !frOv) return;
      const r = stage.getBoundingClientRect(), w = stage.clientWidth, h = stage.clientHeight;
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const x0 = Math.min(frStart.x, x), y0 = Math.min(frStart.y, y), ww = Math.abs(x - frStart.x), hh = Math.abs(y - frStart.y);
      frOv.fx = (x0 + ww / 2) / w; frOv.fy = (y0 + hh / 2) / h; frOv.fw = ww / w; frOv.fh = hh / h; positionOv(frOv); });
    pen.addEventListener('pointerup', () => { if (mode !== 'frect') return;
      if (frOv && (frOv.fw < .02 || frOv.fh < .02)) { frOv.el.remove(); overlays.splice(overlays.indexOf(frOv), 1); if (sel === frOv) sel = null; undoStack.pop(); updateUndo(); }
      else if (frOv) select(frOv);
      frOv = null; frStart = null; setMode(null); });

    // 툴바
    root.querySelectorAll('.ped-tools button').forEach(b => b.onclick = () => {
      const t = b.dataset.t; hidePanels(); if (t !== 'pen') setMode(null);
      if (t === 'rotate') { rotate90(); return; }
      if (t === 'crop') { startCrop(); return; }
      if (t === 'filter') { palBox.innerHTML = PED_FILTERS.map(([nm, fv]) => `<button data-f="${fv}" style="font-size:12px;width:auto;padding:0 14px;${fv === curFilter ? 'outline:2px solid var(--accent2)' : ''}">${nm}</button>`).join('');
        palBox.classList.remove('hidden'); palBox.querySelectorAll('button').forEach(x => x.onclick = () => { if (curFilter !== x.dataset.f) pushUndo(); curFilter = x.dataset.f; baseImg.style.filter = curFilter;
          palBox.querySelectorAll('button').forEach(y => y.style.outline = y === x ? '2px solid var(--accent2)' : ''); }); return; }
      if (t === 'emoji') { palBox.innerHTML = PED_EMOJI.map(e => `<button data-e="${e}">${e}</button>`).join(''); palBox.classList.remove('hidden');
        palBox.querySelectorAll('button').forEach(x => x.onclick = () => { pushUndo(); addOverlay('emoji', x.dataset.e); hidePanels(); }); return; }
      if (t === 'sticker') { let h = ''; for (let i = 1; i <= STK_N; i++) { const u = 'stickers/' + String(i).padStart(2, '0') + '.webp'; h += `<button data-s="${u}"><img src="${u}"></button>`; }
        palBox.innerHTML = h; palBox.classList.remove('hidden');
        palBox.querySelectorAll('button').forEach(x => x.onclick = () => { pushUndo(); addOverlay('sticker', x.dataset.s); hidePanels(); }); return; }
      if (t === 'shape') { palBox.innerHTML = [['draw','⬚ 그리기'],['rect','⬜'],['rectf','⬛'],['circle','⭕'],['circlef','⚫']].map(([k, e]) => `<button data-sh="${k}" ${k === 'draw' ? 'style="width:auto;padding:0 12px;font-size:13px"' : ''}>${e}</button>`).join('');
        palBox.classList.remove('hidden'); showSwatches(c => { if (sel && sel.type === 'shape') { sel.color = c; sel.el.style.color = c; } });
        palBox.querySelectorAll('button').forEach(x => x.onclick = () => { if (x.dataset.sh === 'draw') { setMode('frect'); hidePanels(); showSwatches(c => { if (sel && sel.content === 'frect') { sel.color = c; sel.el.style.color = c; } }); toast('이미지 위에 드래그해서 사각형을 그리세요'); } else { pushUndo(); addOverlay('shape', x.dataset.sh, curColor); } }); return; }
      if (t === 'text') { pedText('', txt => { if (txt) { pushUndo(); addOverlay('text', txt, curColor); showSwatches(c => { if (sel && sel.type === 'text') { sel.color = c; sel.el.style.color = c; } }); } }); return; }
      if (t === 'pen') { setMode(mode === 'pen' ? null : 'pen'); if (mode === 'pen') showSwatches(); return; }
    });

    function rotate90() { pushUndo(); const c = document.createElement('canvas'); c.width = baseC.height; c.height = baseC.width;
      const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(Math.PI / 2); x.drawImage(baseC, -baseC.width / 2, -baseC.height / 2);
      baseC = c;
      overlays.forEach(o => { const nx = 1 - o.fy, ny = o.fx; o.fx = nx; o.fy = ny; if (o.content === 'frect') { const t = o.fw; o.fw = o.fh; o.fh = t; } else o.rot += 90; });
      penPaths.forEach(p => p.pts = p.pts.map(pt => [1 - pt[1], pt[0]]));
      fitStage(); }

    // 자르기
    function startCrop() {
      setMode('crop'); const sw = stage.clientWidth, sh = stage.clientHeight;
      let box = { x: sw * .1, y: sh * .1, w: sw * .8, h: sh * .8 };
      const cr = document.createElement('div'); cr.className = 'pe-crop';
      ['tl','tr','bl','br'].forEach(k => { const hd = document.createElement('div'); hd.className = 'pe-ch ' + k; hd.dataset.k = k; cr.appendChild(hd); });
      stage.appendChild(cr);
      const paint = () => { cr.style.left = box.x + 'px'; cr.style.top = box.y + 'px'; cr.style.width = box.w + 'px'; cr.style.height = box.h + 'px'; };
      paint();
      const pt = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cr.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const k = e.target.dataset.k; cr.setPointerCapture(e.pointerId);
        const s = pt(e), b0 = { ...box };
        const mv = ev => { const c = pt(ev), dx = c.x - s.x, dy = c.y - s.y;
          if (!k) { box.x = Math.max(0, Math.min(sw - box.w, b0.x + dx)); box.y = Math.max(0, Math.min(sh - box.h, b0.y + dy)); }
          else { if (k[0] === 't') { box.y = Math.max(0, b0.y + dy); box.h = b0.h + (b0.y - box.y); } if (k[0] === 'b') box.h = Math.min(sh - b0.y, b0.h + dy);
            if (k[1] === 'l') { box.x = Math.max(0, b0.x + dx); box.w = b0.w + (b0.x - box.x); } if (k[1] === 'r') box.w = Math.min(sw - b0.x, b0.w + dx);
            box.w = Math.max(40, box.w); box.h = Math.max(40, box.h); }
          paint(); };
        const up = () => { cr.removeEventListener('pointermove', mv); cr.removeEventListener('pointerup', up); };
        cr.addEventListener('pointermove', mv); cr.addEventListener('pointerup', up); });
      q('#pedCrop').classList.remove('hidden');
      q('#pedCrop .cc').onclick = () => { cr.remove(); q('#pedCrop').classList.add('hidden'); setMode(null); };
      q('#pedCrop .ap').onclick = () => {
        pushUndo();
        const sx = box.x / sw, sy = box.y / sh, sWf = box.w / sw, sHf = box.h / sh;
        const nx = Math.round(sx * baseC.width), ny = Math.round(sy * baseC.height), nw = Math.round(sWf * baseC.width), nh = Math.round(sHf * baseC.height);
        const c = document.createElement('canvas'); c.width = nw; c.height = nh; c.getContext('2d').drawImage(baseC, nx, ny, nw, nh, 0, 0, nw, nh);
        // 오버레이·펜 좌표를 잘린 영역 기준으로 다시 매핑
        overlays.forEach(o => { o.fx = (o.fx - sx) / sWf; o.fy = (o.fy - sy) / sHf; o.fs = o.fs / sWf; if (o.content === 'frect') { o.fw = o.fw / sWf; o.fh = o.fh / sHf; } });
        penPaths.forEach(p => p.pts = p.pts.map(pt => [(pt[0] - sx) / sWf, (pt[1] - sy) / sHf]));
        baseC = c; cr.remove(); q('#pedCrop').classList.add('hidden'); setMode(null); fitStage();
      };
    }

    function exportBlob() {
      const W = baseC.width, H = baseC.height;
      const out = document.createElement('canvas'); out.width = W; out.height = H; const c = out.getContext('2d');
      if (curFilter && curFilter !== 'none') c.filter = curFilter;
      c.drawImage(baseC, 0, 0); c.filter = 'none';
      penPaths.forEach(p => { c.strokeStyle = p.color; c.lineWidth = Math.max(1, p.w * W); c.lineCap = 'round'; c.lineJoin = 'round';
        c.beginPath(); p.pts.forEach((pt, i) => { const x = pt[0] * W, y = pt[1] * H; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); });
      overlays.forEach(o => { const cx = o.fx * W, cy = o.fy * H, size = o.fs * W;
        c.save(); c.translate(cx, cy); c.rotate(o.rot * Math.PI / 180);
        if (o.type === 'sticker') { const im = o.el.querySelector('img'); try { c.drawImage(im, -size / 2, -size / 2, size, size); } catch (_) {} }
        else if (o.type === 'shape') { c.strokeStyle = o.color; c.fillStyle = o.color; c.lineWidth = Math.max(3, W * .011); const s = size;
          if (o.content === 'frect') { const fw = o.fw * W, fh = o.fh * H; c.strokeRect(-fw / 2, -fh / 2, fw, fh); }
          else if (o.content === 'rect') c.strokeRect(-s / 2, -s / 2, s, s); else if (o.content === 'rectf') c.fillRect(-s / 2, -s / 2, s, s);
          else if (o.content === 'circle') { c.beginPath(); c.arc(0, 0, s / 2, 0, 7); c.stroke(); } else { c.beginPath(); c.arc(0, 0, s / 2, 0, 7); c.fill(); } }
        else { c.font = (o.type === 'text' ? '700 ' : '') + size + 'px -apple-system,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = o.type === 'text' ? o.color : '#000'; c.fillText(o.content, 0, 0); }
        c.restore(); });
      return new Promise(res => out.toBlob(b => res(b), 'image/jpeg', 0.92));
    }

    stage.addEventListener('pointerdown', e => { if (e.target === stage || e.target === baseImg || e.target === pen) { sel = null; overlays.forEach(x => x.el.classList.remove('sel')); } });
    q('.x').onclick = () => root.remove();
    q('.undo').onclick = () => { if (!undoStack.length) return; restoreSnap(undoStack.pop()); updateUndo(); };
    q('.save').onclick = async () => { const b = q('.save'); b.disabled = true; b.textContent = '저장 중…';
      try { const blob = await exportBlob(); root.remove(); onSave(blob); }
      catch (err) { b.disabled = false; b.textContent = '저장'; toast('저장 실패: ' + (err.message || err)); } };
    requestAnimationFrame(fitStage);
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
  function layout() { const W = bar.clientWidth;
    rangeEl.style.left = (sF * 100) + '%'; rangeEl.style.width = ((eF - sF) * 100) + '%';
    hs.style.left = (sF * W) + 'px'; he.style.left = (eF * W) + 'px';
    q('.vt-s').textContent = fmt(sF * dur); q('.vt-e').textContent = fmt(eF * dur); }
  function setPlayhead(t) { playEl.style.left = (Math.min(1, Math.max(0, t / dur)) * 100) + '%'; }
  function dragHandle(h, isStart) { h.addEventListener('pointerdown', e => { e.preventDefault(); h.setPointerCapture(e.pointerId);
    const mv = ev => { const r = bar.getBoundingClientRect(); let f = (ev.clientX - r.left) / r.width; f = Math.min(1, Math.max(0, f));
      if (isStart) sF = Math.min(f, eF - 0.02); else eF = Math.max(f, sF + 0.02); layout(); vid.currentTime = (isStart ? sF : eF) * dur; setPlayhead(vid.currentTime); };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); }); }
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
  if (!window.tus) { const { error } = await sb.storage.from('photos').upload(path, file, { contentType, cacheControl: '31536000' }); if (error) throw error; return; }
  const { data: { session } } = await sb.auth.getSession();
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
        if (meta.blob) { poster = `${dir}/${id}-poster.jpg`; const { error: pe } = await sb.storage.from('photos').upload(poster, meta.blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (pe) poster = null; }
        uploaded.push({ path, poster, kind: 'video', width: meta.w, height: meta.h, duration: meta.duration, sort: i });
      } else {
        setBtn(`사진 올리는 중... ${i + 1}/${files.length}`);
        const { blob, w, h } = await compress(f);
        const path = `${dir}/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
        uploaded.push({ path, kind: 'image', width: w, height: h, sort: i });
      }
    }
    const rv = d.vis, maxc = rv.people ? -1 : rv.max_chon, vside = rv.people ? null : rv.vis_side, allow = rv.people ? d.allow : [];
    const { data: post, error: e1 } = await sb.from('posts').insert({ taken_on: date, category: d.category, tags: d.tags, caption: d.caption.trim() || null, max_chon: maxc, vis_side: vside, allow_phones: allow, poll }).select().single();
    if (e1) throw e1;
    if (uploaded.length) { const { error: e2 } = await sb.from('post_photos').insert(uploaded.map(u => ({ ...u, post_id: post.id }))); if (e2) throw e2; }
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

function feedWeekHTML(days, feeds) {
  const parent = isParent() || isGod();
  const data = days.map(dk => { const fs = (feeds || []).filter(f => dkey(f.started_at) === dk);
    const br = fs.filter(f => f.kind === 'breast');
    const fMl = fs.filter(f => f.kind === 'formula').reduce((a, f) => a + (f.amount_ml || 0), 0);
    const pMl = fs.filter(f => f.kind === 'pumped').reduce((a, f) => a + (f.amount_ml || 0), 0);
    const lMin = Math.round(br.reduce((a, f) => a + (f.left_sec || 0) / 60, 0));
    const rMin = Math.round(br.reduce((a, f) => a + (f.right_sec || 0) / 60, 0));
    const brMin = lMin + rMin;
    const cnt = fs.filter(f => f.kind !== 'pump').length;
    return { dk, cnt, fMl, pMl, tot: fMl + pMl, brN: br.length, brMin, lMin, rMin }; });
  // 지표별 독립 막대 (더하지 않고 각각 얇은 바). ml끼리 같은 눈금, 모유시간은 자체 눈금
  const W = 340, H = 200, PL = 8, PR = 8, PT = 28, PB = 34, pw = W - PL - PR, ph = H - PT - PB;
  const bw = pw / 7, yBase = PT + ph;
  const maxMl = Math.max(1, ...data.map(d => Math.max(d.fMl, d.pMl)));
  const maxBr = Math.max(1, ...data.map(d => d.brMin));
  const maxCnt = Math.max(1, ...data.map(d => d.cnt));
  const METRICS = [
    { key: 'formula', color: '#FFB86B', name: '분유', val: d => d.fMl, max: maxMl, u: '㎖' },
    { key: 'pumped', color: '#F5C84C', name: '유축', val: d => d.pMl, max: maxMl, u: '㎖' },
    { key: 'breast', color: '#FF8FA3', name: '모유 시간', val: d => d.brMin, max: maxBr, u: '분' },
  ];
  const barM = METRICS.filter(m => fwShow[m.key]);
  const n = Math.max(1, barM.length), tw = Math.min(9, (bw - 8) / n), gap = 2, grpW = tw * n + gap * (n - 1);
  const parts = data.map((d, i) => { const cx = PL + bw * i + bw / 2;
    const dd = new Date(d.dk + 'T00:00:00+09:00'); const lbl = (dd.getMonth() + 1) + '/' + dd.getDate();
    let s = '';
    // 값이 있는 지표를 막대 위에 색깔별로 세로로 적음
    const active = barM.map(m => ({ m, v: m.val(d) })).filter(x => x.v);
    const tallest = Math.max(0, ...active.map(x => (x.v / x.m.max) * ph));
    active.forEach((x, k) => { s += `<text x="${cx}" y="${(yBase - tallest - 4 - (active.length - 1 - k) * 10).toFixed(1)}" font-size="8" fill="${x.m.color}" text-anchor="middle" font-weight="700">${x.v}${x.m.u}</text>`; });
    barM.forEach((m, j) => { const v = m.val(d); if (!v) return; const bh = (v / m.max) * ph;
      const x = cx - grpW / 2 + j * (tw + gap);
      s += `<rect x="${x.toFixed(1)}" y="${(yBase - bh).toFixed(1)}" width="${tw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${m.color}" rx="1.5"/>`; });
    s += `<text x="${cx}" y="${H - 19}" font-size="9.5" fill="var(--sub)" text-anchor="middle">${lbl}</text>`;
    s += `<text x="${cx}" y="${H - 6}" font-size="9.5" fill="#7C6CF0" text-anchor="middle" font-weight="700">${d.cnt}회</text>`;
    return s; }).join('');
  // 수유 횟수 꺾은선 (토글)
  const cxOf = i => PL + bw * i + bw / 2;
  const yCnt = c => yBase - (c / maxCnt) * (ph * 0.85);
  const lineSvg = fwShow.count ? `<path d="M${data.map((d, i) => cxOf(i).toFixed(1) + ' ' + yCnt(d.cnt).toFixed(1)).join(' L')}" fill="none" stroke="#7C6CF0" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${data.map((d, i) => `<circle cx="${cxOf(i).toFixed(1)}" cy="${yCnt(d.cnt).toFixed(1)}" r="2.6" fill="#7C6CF0"/>`).join('')}` : '';
  const leg = (k, color, name, line) => `<button class="fw-leg ${fwShow[k] ? '' : 'off'}" data-k="${k}"><b style="color:${color}">${line ? '─●' : '■'}</b> ${name}</button>`;
  const chart = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    <line x1="${PL}" y1="${PT + ph}" x2="${W - PR}" y2="${PT + ph}" stroke="var(--line)"/>${parts}${lineSvg}</svg>
    <div class="fw-legs">${leg('formula', '#FFB86B', '분유')}${leg('pumped', '#F5C84C', '유축')}${leg('breast', '#FF8FA3', '모유 시간')}${leg('count', '#7C6CF0', '수유 횟수', true)}</div>
    <p class="muted" style="text-align:center;font-size:10.5px;margin:2px 0 8px">지표를 눌러 켜고 끄며 비교하세요 · 분유·유축은 ㎖, 모유 시간은 분 기준</p>`;
  // 표 (쪽별 좌우시간은 부모만)
  const row = (label, vals, cls) => `<tr><th>${label}</th>${vals.map(v => `<td class="${cls || ''}">${v}</td>`).join('')}</tr>`;
  const tbl = `<div class="fwtable-wrap"><table class="fwtable">
    <thead><tr><th></th>${data.map(d => { const dd = new Date(d.dk + 'T00:00:00+09:00'); return `<th>${dd.getDate()}<small>${WD[dd.getDay()]}</small></th>`; }).join('')}</tr></thead>
    <tbody>
      ${row('수유', data.map(d => d.cnt ? d.cnt + '회' : '—'))}
      ${row('🍼 분유', data.map(d => d.fMl ? d.fMl + '㎖' : '—'))}
      ${row('🥛 유축', data.map(d => d.pMl ? d.pMl + '㎖' : '—'))}
      ${row('🤱 모유', data.map(d => d.brN ? d.brN + '회' : '—'))}
      ${row('모유 합계', data.map(d => d.brMin ? d.brMin + '분' : '—'))}
      ${parent ? row('└ 좌', data.map(d => d.lMin ? d.lMin + '분' : '—'), 'muted') : ''}
      ${parent ? row('└ 우', data.map(d => d.rMin ? d.rMin + '분' : '—'), 'muted') : ''}
    </tbody></table></div>
    ${parent ? `<p class="muted" style="text-align:center;font-size:10.5px;margin:8px 0 2px">🔒 모유 좌·우 시간은 엄마·아빠에게만 보여요</p>` : ''}`;
  return (feeds && feeds.length) ? chart + tbl : '<p class="muted" style="text-align:center;padding:24px">이 주엔 수유 기록이 없어요.</p>';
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
  const { error } = await sb.from('baby_logs').insert(rows);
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
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (error) throw error;
      out.push({ path, name: p.name, type: 'image' });
    }
  }
  return out;
}
async function signPhoto(path, ttl = 6 * 3600) { try { const { data } = await sb.storage.from('photos').createSignedUrl(path, ttl); return data?.signedUrl || ''; } catch (_) { return ''; } }

function personOf(uid) {
    return S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]) || uid;
}

// 좋아요를 '사람(전화번호)' 기준으로 중복 제거 — 한 사람이 기기 여러 대여도 1개로 집계
function likeUids(pl) { const seen = new Set(), out = []; (pl || []).forEach(l => { const k = personOf(l.user_id); if (!seen.has(k)) { seen.add(k); out.push(l.user_id); } }); return out; }

function iLiked(pl) {
    return (pl || []).some(l => personOf(l.user_id) === S.me.phone);
}

function openPostShare(id) {
  const p = S.posts.find(x => x.id === id);if (!p) return;
  const ordered = inboxRooms();   // 채팅방 목록과 동일한 정렬(최근순·가족/사이드 우선)
  const subtitleOf = room => room === 'family' ? '가족 모두' : room === 'paternal' ? '친가(아빠쪽)' : room === 'maternal' ? '외가(엄마쪽)' : `단체방 · ${roomPhones(room).length}명`;
  const rowRoom = room => `<label class="pick ps-t" data-room="${room}">${roomAvatar(room)}<span><b>${esc(roomName(room))}</b><small>${subtitleOf(room)}</small></span><i class="go">${SVG.send}</i></label>`;
  const rowDm = ph => { const m = personByPhone(ph); if (!m) return ''; return `<label class="pick ps-t" data-phone="${ph}">${avHTML(m.user_id, 'av-m')}<span><b>${esc(m.nickname || '가족')}</b><small>1:1 메시지</small></span><i class="go">${SVG.send}</i></label>`; };
  const dmCovered = new Set();
  let html = '';
  ordered.forEach(x => {
    if (x.room.startsWith('dm:')) { const peer = roomPeer(x.room); if (peer) { dmCovered.add(peer.phone); html += rowDm(peer.phone); } }
    else html += rowRoom(x.room);
  });
  otherPhones().filter(ph => !dmCovered.has(ph)).forEach(ph => { html += rowDm(ph); });   // 아직 대화 없는 가족도 1:1 대상으로(뒤에)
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
  const { data, error } = await sb.from('messages').insert(row).select().single();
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
    const { error } = await sb.storage.from('photos').upload(path, sq, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    const { error: e2 } = await sb.rpc('set_profile', { p_avatar_path: path, p_bio: null });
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
  try { const { data, error } = await sb.functions.invoke('link-preview', { body: { url } }); S_ogCache[url] = error ? null : data; }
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
