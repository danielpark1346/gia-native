/* 앱 시작·로그인·가입·시작 실패 화면 */
// 화면 스크롤: React는 Shell.jsx Panes가, 기존은 직접
function mainScroll(o) {
  PANE_SCROLL = { ...o, n: (PANE_SCROLL ? PANE_SCROLL.n : 0) + 1 };renderPanes();
}
function fmtPhone(p) { p = digits(p); return p.length === 11 ? `${p.slice(0,3)}-${p.slice(3,7)}-${p.slice(7)}` : p; }
function fmtPhoneLive(v) { const d = digits(v).slice(0, 11); if (d.length < 4) return d; if (d.length < 8) return d.slice(0,3) + '-' + d.slice(3); return d.slice(0,3) + '-' + d.slice(3,7) + '-' + d.slice(7); }
function hydrateCache() {
  try {
    const snap = JSON.parse(localStorage.getItem(CKEY) || 'null');
    if (!snap || !snap.ts || Date.now() - snap.ts > 7 * 864e5) return false;
    if (snap.uid && S.me?.user_id && snap.uid !== S.me.user_id) return false;   // 계정 바뀌면 캐시 무시
    if (S.godView) return false;   // 👑 god 보기 중엔 캐시 사용 안 함
    if (snap.famId && ACTIVE_FAM && snap.famId !== ACTIVE_FAM) return false;   // 다른 가족의 캐시면 무시(크로스 테넌트 잔상 방지)
    if (snap.fam) S.fam = { ...S.fam, ...snap.fam };
    if (snap.members && Object.keys(snap.members).length) S.members = snap.members;
    if (Array.isArray(snap.posts)) S.posts = snap.posts;
    if (Array.isArray(snap.allMsgs)) S.allMsgs = snap.allMsgs;
    if (snap.reads && typeof snap.reads === 'object') { S.reads = snap.reads; S.readsReady = true; }   // 읽음 상태도 같이 복원 → 첫 화면부터 정확한 안읽음 수
    if (snap.cleared && typeof snap.cleared === 'object') S.cleared = snap.cleared;
    if (snap.rooms && typeof snap.rooms === 'object') S.rooms = snap.rooms;   // 단체방 목록도 바로
    if (Array.isArray(snap.overview)) S.overview = snap.overview;             // 다른 가족 스페이스 대화방
    if (Array.isArray(snap.famOut)) { S.famOut = new Set(snap.famOut); S.famLeftSelf = !!snap.famLeftSelf; }
    if (Array.isArray(snap.feeds)) S.feeds = snap.feeds;
    if (snap.urls) S.urls = { ...snap.urls, ...S.urls };
    return true;
  } catch { return false; }
}

function show(id) {
  SCR.cur = id;renderScreens();return;
}
function renderScreens() { GiaReact.openSheet(document.getElementById('screensSlot'), 'screens', { key: 'scr', ...SCR }, SCREEN_ACT); }
function bootFail(why, soft) {
  if (!soft) BOOT_HARD_FAIL = true;
  try { window.giaLogError && window.giaLogError('boot', why && (why.message || why), why && why.stack, 'boot'); } catch (_) {}
  if (document.getElementById('bootFail')) return;
  const d = document.createElement('div'); d.id = 'bootFail';
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#000;color:#fff;font:15px/1.6 -apple-system,system-ui,sans-serif;text-align:center;padding:24px';
  const t = document.createElement('div'); t.textContent = '서버에 연결하지 못했어요.'; const t2 = document.createElement('div'); t2.style.cssText = 'color:#aaa;font-size:13px'; t2.textContent = '인터넷 연결을 확인하고 다시 시도해주세요.';
  const b = document.createElement('button'); b.type = 'button'; b.textContent = '다시 시도'; b.style.cssText = 'margin-top:6px;padding:10px 22px;border-radius:999px;border:1px solid #444;background:transparent;color:#fff;font-size:15px';
  b.onclick = () => location.reload(); d.append(t, t2, b); document.body.appendChild(d);
}

function isNetErr(e) {
    return !!e && (e.name === 'AbortError' || e.name === 'TimeoutError' || /fetch|network|load failed|timed? ?out|offline|abort/i.test(String(e.message || e)));
}

/* 서버 요청 20초 제한 (데이터·로그인 요청만. 사진·영상 업로드와 엣지함수는 제외) — 네트워크가 멈춰도 앱이 무한정 기다리지 않게 */
function withTimeout(url, opts) {
  const u = typeof url === 'string' ? url : (url && url.url) || '';
  if (opts.signal || !(u.includes('/rest/v1') || u.includes('/auth/v1'))) return opts;
  try { if (AbortSignal.timeout) return { ...opts, signal: AbortSignal.timeout(20000) }; } catch (_) {}
  try { const c = new AbortController(); setTimeout(() => c.abort(), 20000); return { ...opts, signal: c.signal }; } catch (_) { return opts; }
}
async function boot() {
  if (!SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.includes('여기에')) return show('setup');
  if (!window.supabase || !supabase.createClient) return bootFail(new Error('supabase 라이브러리 없음'));
  sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true },
    global: { fetch: (url, opts = {}) => { const fid = VFAM || ACTIVE_FAM; if (fid) { const u = typeof url === 'string' ? url : (url && url.url) || ''; if (u.includes('/rest/v1') || u.includes('/storage/v1')) { const h = new Headers(opts.headers || {}); h.set('x-family-id', fid); opts = { ...opts, headers: h }; } } return fetch(url, withTimeout(url, opts)); } } });
  BOOT_STEP = '로그인 정보 확인';
  const { data: { session } } = await sb.auth.getSession();
  if (localStorage.getItem('jia_relog')) { localStorage.removeItem('jia_relog'); return show('gate'); }  // 로그아웃 후엔 세션 유지하되 번호 재인증 유도
  if (!session) return show('gate');
  await afterAuth();
}

async function afterAuth() {
  const { data: { session } } = await sb.auth.getSession();
  const uid = session?.user?.id;
  if (!uid) return show('gate');
  MY_UID = uid;
  // 계정이 바뀌었으면(다른 user_id) 저장된 활성가족·아기 선택 초기화 → 꼬임 방지
  const uidChanged = localStorage.getItem('jia_fam_uid') !== uid;
  if (uidChanged) { localStorage.removeItem('jia_familyId'); localStorage.removeItem('jia_babyId'); }
  BOOT_STEP = '가족 연결 확인';
  try { await sb.rpc('claim_my_memberships'); } catch (_) {}   // 옛 세션에 묶인 내 가족들을 현재 계정으로 이관(스트랜드 방지)
  // 옛 uid로 쓴 글·댓글·좋아요·통계를 현재 계정으로 흡수(로그인/탈퇴 반복 유실 방지) — 화면 시작을 기다리게 하지 않고 뒤에서
  Promise.resolve(sb.rpc('reclaim_identity')).catch(() => {});
  // B-lite: 계정(uid)이 바뀐 로그인이면 폰번호 기준으로 24개 테이블 전부 현재 계정에 통합(churn 완전 치유)
  if (uidChanged) { try { const { data: ph } = await sb.rpc('my_phone'); if (ph) await sb.rpc('reclaim_phone', { p_phone: ph }); } catch (_) {} }
  // 내가 속한 모든 가족(스페이스) 조회 → 활성 가족 결정
  BOOT_STEP = '내 가족 목록';
  const { data: spaces, error: spErr } = await sb.rpc('my_spaces');
  if (spErr && isNetErr(spErr)) return bootFail(spErr);   // 연결 문제면 로그인 화면이 아니라 "다시 시도"
  S.spaces = Array.isArray(spaces) ? spaces : [];
  if (!S.spaces.length) return show('gate');
  let fid = localStorage.getItem('jia_familyId');
  if (!fid || !S.spaces.find(s => s.family_id === fid)) fid = (S.spaces.find(s => s.is_parent) || S.spaces[0]).family_id;
  localStorage.setItem('jia_fam_uid', uid);
  setActiveFam(fid);
  BOOT_STEP = '내 정보';
  const { data: me, error: meErr } = await sb.from('members').select('*').eq('user_id', uid).eq('family_id', fid).maybeSingle();
  if (meErr && isNetErr(meErr)) return bootFail(meErr);
  if (!me) return show('gate');
  BOOT_STEP = '화면 준비';
  S.me = me;
  // 👑 개발자 god 뷰: 내가 멤버가 아닌 가족을 읽기 전용으로 둘러보기 (S.me는 홈 정체성 유지, 활성가족만 전환)
  try {
    const godFam = localStorage.getItem('jia_godfam');
    if (godFam && me.phone === DEV_PHONE && !S.spaces.find(s => s.family_id === godFam)) {
      S.godView = godFam;
      S.dev = { chon: 'god' }; LS.set('jia_dev', S.dev);
      try { await sb.rpc('set_god', { p_on: true }); } catch (_) {}
      setActiveFam(godFam);
      S.me = { ...me, family_id: godFam };
    }
  } catch (_) {}
  if (!me.nickname) {
    let invLabel = '';
    try { const { data: inv } = await sb.from('invites').select('label').eq('phone', me.phone).eq('family_id', me.family_id).maybeSingle(); invLabel = (inv?.label || '').trim(); } catch (e) {}
    const chonText = `${CHON[me.chon ?? 99].n} (${CHON[me.chon ?? 99].who})로 초대되었어요`;
    SCR.nick = { label: invLabel, chonText, n: (SCR.nick ? SCR.nick.n : 0) + 1 };return show('nick');
  }
  startApp();
}

/* B-full: Supabase 폰 OTP (폰당 uid 고정) */
function toE164(phone) { let d = (phone || '').replace(/\D/g, ''); if (d.startsWith('82')) d = '0' + d.slice(2); if (d.startsWith('0')) d = d.slice(1); return '+82' + d; }
async function otpSend(phone) { const { error } = await sb.auth.signInWithOtp({ phone: toE164(phone) });
  try { sb.rpc('log_sms_send', { p_phone: phone, p_ok: !error }); } catch (_) {}   // 운영 대시보드 문자 비용 집계용
  if (error) throw error; return {}; }
async function otpVerify(phone, code) { const { data, error } = await sb.auth.verifyOtp({ phone: toE164(phone), token: (code || '').replace(/\D/g, ''), type: 'sms' }); if (error) throw error; try { await sb.rpc('mark_phone_verified'); } catch (_) {}  /* OTP 인증 번호를 서버 join 체크용으로 기록 */ return { verified: !!(data && data.session) }; }
function cUpdateBtn() {
  $('#cGo').disabled = !(CF.role && CF.verified && (CF.babies && CF.babies.length));
}
// 가족 만들기 (서버): 첫 아기로 가족 생성 → 닉네임·실명 → 본인 프로필 사진 → 아기 사진 → 추가 아기들. 실패하면 throw
async function createFamilyFlow({ phone, role, real, nick, av, babies: list }) {
  const uploadBabyPhoto = async (file, apply) => { try {
    const blob = await cropSquare(file, 400);
    const path = `${(await sb.auth.getSession()).data.session.user.id}/baby/${crypto.randomUUID()}.jpg`;
    const { error: ue } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (!ue) await apply(path);
  } catch (_) {} };
  {
    const first = list[0];
    const { data: cf, error } = await sb.rpc('create_family', {
      p_baby_surname: first.sur, p_baby_first: first.first,
      p_gender: first.gender, p_birth: first.birth,
      p_role: role, p_phone: phone, p_real_name: real || null });
    if (error) throw error;
    const { data: { session } } = await sb.auth.getSession();
    if (cf && cf.family_id) setActiveFam(cf.family_id);
    const { data: me } = await sb.from('members').select('*').eq('user_id', session.user.id).eq('family_id', cf && cf.family_id).maybeSingle();
    S.me = me; await loadFamily(); await loadBabies();
    // 2단계에서 정한 닉네임·실명 저장
    try { const nk = nick || (first.first + ' ' + (role === 'dad' ? '아빠' : '엄마'));
      await sb.rpc('set_nickname', { p_nickname: nk, p_real_name: real || null }); if (S.me) S.me.nickname = nk; } catch (_) {}
    // 2단계에서 고른 본인 프로필 사진
    if (av) { try { await uploadOnbAvatar(av); } catch (_) {} }
    // 첫 아기 사진
    if (first.photo) { await uploadBabyPhoto(first.photo, async path => {
      await sb.rpc('update_family', { p_baby_name: S.fam.baby_name, p_baby_birth: S.fam.baby_birth || null, p_feed_interval_min: intervalMin(), p_baby_gender: S.fam.baby_gender, p_baby_photo: path });
      if (S.babies[0]) await sb.rpc('update_baby', { p_id: S.babies[0].id, p_photo: path }); await loadFamily(); await loadBabies(); }); }
    // 추가 아기들
    for (const ex of list.slice(1)) { try {
      const { data: nid } = await sb.rpc('add_baby', { p_first: ex.first, p_surname: ex.sur || null, p_gender: ex.gender, p_birth: ex.birth, p_feed_interval_min: ex.feed || 180 });
      if (ex.photo && nid) await uploadBabyPhoto(ex.photo, path => sb.rpc('update_baby', { p_id: nid, p_photo: path }));
    } catch (_) {} }
    if (list.length > 1) await loadBabies();
    try { loadAllBabies(); } catch (_) {}
  }
}

// 연락처에서 한 명 고르기 → { phone, name } (없으면 null)
async function pickContactData() {
  if (isNative()) { const r = await nativePickContact(); if (!r) return null; let dn = r.phone; if (dn.startsWith('82')) dn = '0' + dn.slice(2); return { phone: dn, name: r.name || '' }; }
  if (navigator.contacts && navigator.contacts.select) {
    try { const sel = await navigator.contacts.select(['name', 'tel'], { multiple: false });
      const c = (sel && sel[0]) || {}; const tels = [].concat(c.tel || []); const nm = [].concat(c.name || []);
      let dn = digits(tels.find(t => digits(t).length >= 9) || tels[0] || ''); if (dn.startsWith('82')) dn = '0' + dn.slice(2);
      const cn = nm.find(x => x && String(x).trim()); return { phone: dn, name: cn ? String(cn).trim() : '' };
    } catch (e) { return null; }
  }
  toast('연락처 불러오기는 앱에서만 돼요'); return null;
}
async function uploadOnbAvatar(f) {
  try {
    const blob = await cropSquare(f, 400);
    const path = `${S.me.user_id}/avatar/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
    await sb.rpc('set_profile', { p_avatar_path: path, p_bio: null });
  } catch (err) { console.warn('onb avatar', err); }
}

async function startApp() {
  show('app');
  applyRoleUI();
  // 캐시된 마지막 데이터를 즉시 표시(네트워크 기다리지 않음) → 아래 로드들이 끝나면 조용히 갱신
  if (hydrateCache()) { try { applyBabyTheme(); renderHeader(); renderAlbum(); } catch (e) { console.warn('cache render', e); }
    try { pickRoomMsgs(); renderChatAll(); } catch (e) { console.warn('cache chat render', e); } }   // 대화방 목록도 캐시로 즉시
  await Promise.all([loadFamily(), loadMembers(), loadBlocks()]);
  await loadBabies();
  loadAllBabies();
  if (S.me.phone === DEV_PHONE) { const d = LS.get('jia_dev', null); if (d && d.chon != null) { S.dev = d; applyRoleUI(); renderDevBar(); if (isGod()) sb.rpc('set_god', { p_on: true }); } }
  renderHeader();
  setTab(S.tab);
  if (started) return; started = true;
  renderChatAll();
  loadPosts(); loadMessages().then(() => {   // 핵심(앨범·채팅) 먼저 로드
    const pr = localStorage.getItem('jia_openRoom');   // 다른 스페이스 전환 직후 그 방 자동 열기
    if (pr) { localStorage.removeItem('jia_openRoom'); setTab('chat'); setTimeout(() => openRoom(pr), 200); }
  });
  loadStories().then(renderStories);
  loadGonggu();
  setTimeout(() => { loadDay(); loadFeeds(); loadEvents(); loadGrowth(); }, 500);   // 보조 탭 데이터는 잠시 뒤 → 핵심 로딩 대역폭 확보
  subscribe(); routeHash(); consumePendingNav();
  touchSeen(); setInterval(() => { if (!document.hidden) touchSeen(); }, 120000);   // 마지막 접속 시간 갱신 (2분마다, 화면 볼 때만)
  sb.rpc('bump_visit').then(() => { const m = S.members[S.me.user_id]; if (m) m.visit_count = (m.visit_count || 0) + 1; }).catch(() => {});   // 방문 횟수 +1
  _activeStart = Date.now(); setInterval(() => { if (document.visibilityState === 'visible') flushActive(); }, 60000);   // 체류 시간 집계
  setTimeout(maybeAskPush, 1200); renderBell(); clearSeenNotis(); refreshSections();   // 앱 실행 시 섹션 미확인/뱃지 갱신(리셋은 탭 방문/알림함 확인 때만)
  setTimeout(checkPendingInvites, 1500);   // 내 번호로 와있는 가족 초대(수락/거절)
  renderBottleUI(); renderTimers();
  setInterval(() => { if (!document.hidden) renderTimers(); }, 1000);   // 백그라운드에선 멈춤(배터리) — 수유 시간은 시작 시각 기준이라 돌아오면 바로 맞게 표시
  setInterval(() => { if (!document.hidden) renderFeedStatus(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { try { renderTimers(); } catch (_) {} } });
}

// ===== 멀티 아기 =====
async function loadBabies() {
  const { data } = await sb.rpc('get_babies');
  S.babies = Array.isArray(data) ? data : [];
  try { const ps = S.babies.map(b => b.baby_photo).filter(Boolean); if (ps.length) await signUrls(ps); } catch (_) {}
  const saved = LS.get('jia_babyId', null);
  S.babyId = (S.babies.find(b => b.id === saved) ? saved : (S.babies[0] && S.babies[0].id)) || null;
  mirrorBaby();
}
async function loadAllBabies() {   // 내가 속한 모든 가족의 아기 (전환 메뉴용)
  try { const { data } = await sb.rpc('my_babies'); S.allBabies = Array.isArray(data) ? data : [];
    const ps = S.allBabies.map(b => b.baby_photo).filter(Boolean); if (ps.length) await signUrls(ps);
  } catch (_) { S.allBabies = []; }
}
// 온보딩 전용: 아기 입력 모달(메모리에만 저장 → 가족 생성 시 일괄 반영)
function openOnbBabyModal(onAdd) {
  openReactSheet('onbBaby', { key: 'obb' + Date.now(), isNew: true, baby: {}, defaultAvatar: { M: babyAvatarURI('M'), F: babyAvatarURI('F'), none: babyAvatarURI(null) },
    intervals: [120, 150, 180, 210, 240, 270, 300].map(v => ({ v: String(v), t: hm(v) })) }, {
    previewTheme: g => setBoy(g === 'M'),
    save: v => { if (!v.first) return toast('아기 이름을 입력해주세요');
      const b = { first: v.first, sur: v.surname, gender: v.gender, birth: v.birth, photo: v.newFile, feed: v.interval || 180, img: v.newFile ? URL.createObjectURL(v.newFile) : babyAvatarURI(v.gender) };
      closeModal(); if (onAdd) onAdd(b); else { CF.babies.push(b); renderObBabyList(); cUpdateBtn(); } } });
  _modalThemeRestore = () => setBoy(false);   // 닫으면 테마 원복
  return;
}

function isBlockedPhone(ph) {
    return !!(S.blocked && ph && S.blocked.has(ph));
}

/* ===== 스토리 (24시간 후 사라짐) ===== */
function activeStoriesByPhone() {   // 전화번호별 활성 스토리(오래된→최신)
  const map = {};
  (S.stories || []).forEach(s => { const m = S.members[s.created_by]; if (!m) return; (map[m.phone] ||= []).push(s); });
  Object.values(map).forEach(a => a.sort((x, y) => x.created_at.localeCompare(y.created_at)));
  return map;
}
async function loadGonggu() {
  try { const { data } = await sb.from('gonggu').select('*').order('sort').order('created_at', { ascending: false });
    const all = data || []; S.gg = all.filter(g => g.kind !== 'coupang');
    S.cp = all.filter(g => g.kind === 'coupang' && g.image_url).map(g => [Math.random(), g]).sort((a, b) => a[0] - b[0]).map(x => x[1]);   // 접속마다 랜덤 순서
    // 순서값이 음수(-1)인 상품 = '첫 광고 자리 1회 고정': 아직 안 본 사람에게만 맨 앞에 한 번
    const seen = (LS.get('jia_cp_pin') || '').split(','), pin = S.cp.find(g => g.sort < 0 && !seen.includes(g.id));
    if (pin) { S.cp = [pin, ...S.cp.filter(g => g !== pin)]; S.cpPin = pin.id; } else S.cpPin = null; }
  catch (_) { S.gg = []; S.cp = []; }
  renderStories(); if (S.tab === 'album' && S.albumView !== 'grid') renderAlbum();
}
function describe(l) {   // 상세 내용 (수유 상세는 부모만)
  const parts = [];
  const feedDetail = isParent() || isGod();
  if (l.kind === 'breast' && feedDetail) { const L = Math.round((l.left_sec || 0) / 60), R = Math.round((l.right_sec || 0) / 60);
    parts.push(`왼쪽 ${L}분, 오른쪽 ${R}분`); parts.push(`총 ${L + R}분`); }
  if (['formula', 'pumped', 'pump'].includes(l.kind)) {
    const e = logEnd(l); if (feedDetail && e && l.kind !== 'pump') parts.push(`총 ${hm((e - new Date(l.started_at)) / 6e4)}`);
    if (l.amount_ml) parts.push(`총 ${l.amount_ml}ml`); // ml은 가족 모두 공개
  }
  if (['sleep', 'bath'].includes(l.kind)) parts.push(l.ended_at ? `${fmtTime(l.started_at)} ~ ${fmtTime(l.ended_at)} (${hm((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)})` : (l.kind === 'sleep' ? '자는 중 💤' : ''));
  if (l.kind === 'pump' && feedDetail) parts.push(l.ended_at ? `${fmtTime(l.started_at)} ~ ${fmtTime(l.ended_at)}` : '');
  if (l.kind === 'diaper') parts.push(DIAPER[l.detail] || '');
  if (l.kind === 'temp' && l.value) parts.push(`${l.value}℃`);
  if (l.kind === 'med' && l.detail) parts.push(l.detail);
  return parts.filter(Boolean).join(' · ');
}

function flushActive() {
  if (!S.me) return;
  const now = Date.now(), secs = Math.round((now - _activeStart) / 1000); _activeStart = now;
  if (secs > 0 && secs < 7200) sb.rpc('add_active', { p_sec: secs }).then(() => { const m = S.members[S.me.user_id]; if (m) m.active_sec = (m.active_sec || 0) + secs; }).catch(() => {});
}
async function cropSquare(file, size) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); }
  const s = Math.min(src.width, src.height), c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d').drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, size, size);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
}

// 알림 받을 사람: 모두 / 나만 / 엄마·아빠 / n촌까지 / 사람 선택
function otherPhonesAll() {
    return [S.me.phone, ...otherPhones()];
}

function personByPhone(ph) {
    return Object.values(S.members).find(m => m.phone === ph && m.avatar_path) || Object.values(S.members).find(m => m.phone === ph);
}

function otherPhones() {
    return [...new Set(Object.values(S.members).map(m => m.phone))].filter(p => p !== S.me.phone);
}

function sideRoomPhones(s) {
    return [...new Set(Object.values(S.members).filter(m => isCloseFam(m) && (m.role === 'parent' || m.side === 'B' || m.side === s)).map(m => m.phone))];
}

function roomPhones(room) {
    return room === 'family' ? [...new Set(Object.values(S.members).filter(isCloseFam).map(m => m.phone))].filter(p => !famOut().has(p))
      : room === 'paternal' ? sideRoomPhones('P') : room === 'maternal' ? sideRoomPhones('M')
      : room.startsWith('dm:') ? room.slice(3).split('-') : (S.rooms[room]?.phones || []);
}

async function loadMessages() {
  const store = msgStoreOK(), key = msgStoreKey();
  if (store && S._msgStoreReady !== key) {   // ⓪ 폰에 저장된 대화부터 즉시(네트워크 안 기다림)
    const rec = await msgStoreGet(key), loc = rec.msgs || [];
    if (msgStoreKey() !== key || VFAM) return;
    if (S._msgStoreReady) { S.allMsgs = []; S.msgCursor = null; S.roomMore = {}; }   // 다른 계정·가족으로 바뀐 경우: 이전 대화와 섞이지 않게
    if (loc.length) { S.msgCursor = rec.cursor || null; S.roomMore = rec.more || {}; }
    if (loc.length) { S.allMsgs = mergeMsgs(loc, S.allMsgs); try { pickRoomMsgs(); renderChatAll(); } catch (_) {} }
    S._msgStoreReady = key;
  }
  // ① 서버와 맞추기(바뀐 것만) + 읽음·방 정보 → 바로 그림
  const sync = store ? syncMsgs().catch(e => console.warn('msg sync', e)) : (vf => msgsBootstrap().then(b => { if (VFAM === vf) S.allMsgs = b.msgs; }))(VFAM);
  await Promise.all([sync, loadReads(), loadRooms()]);
  if (!isVirtualRoom(S.room) && !S.room.startsWith('dm:') && !S.rooms[S.room]) { S.room = 'family'; S.chatView = 'inbox'; }
  pickRoomMsgs(); renderChatAll();   // 새로고침은 강제 바닥 스크롤 안 함 → 열어둔 방의 스크롤 위치 유지(말려올라감 방지)
  // ② 최근 300개 메시지의 사진·반응·투표·다른 스페이스 요약
  const RECENT = 300, recent = S.allMsgs.slice(-RECENT);
  await Promise.all([loadReactions(), loadMsgVotes(), signMsgMedia(recent), loadOverview()]);
  pickRoomMsgs(); renderChatAll(); cacheSave();
  // ③ 오래된 메시지 사진 링크는 한가할 때
  const older = S.allMsgs.slice(0, -RECENT).flatMap(m => [m.media_path, m.media_poster].filter(Boolean));
  if (older.length) setTimeout(() => signUrls(older).then(() => { pickRoomMsgs(); renderChatAll(); cacheSave(); }).catch(() => {}), 1500);
}
async function loadOverview() {   // 내가 속한 모든 스페이스의 대화방 요약(통합 받은함용)
  try { const { data } = await sb.rpc('my_chat_overview'); S.overview = Array.isArray(data) ? data : [];
    try { const av = S.overview.map(o => o.peer_avatar).filter(Boolean); if (av.length) await signUrls(av); } catch (_) {}
  } catch (_) { S.overview = []; }
}
async function loadReads() {
  const { data } = await sb.from('chat_reads').select('user_id,room,last_read_id');
  if (!data) return;   // 실패 시 캐시된 읽음 상태 유지
  S.reads = {}; data.forEach(r => { (S.reads[r.room] ||= {})[r.user_id] = r.last_read_id; }); S.readsReady = true;
}
async function loadReactions() {
  const ids = S.allMsgs.map(m => m.id); if (!ids.length) { S.rx = {}; return; }
  const { data } = await sb.from('message_reactions').select('message_id,user_id,emoji').gte('message_id', Math.min(...ids));
  S.rx = {}; (data || []).forEach(r => (S.rx[r.message_id] ||= []).push(r));
}
function scrollChat() {
  return GiaReact.chatBottom();
}
// 서버에 저장된 내 안읽은 알림 목록 → 알림함 목록 + 탭 빨간점 + 아이콘 뱃지(메시지 외)의 공통 소스
async function refreshSections() {
  try { if (!S.me) return; const { data } = await sb.rpc('my_notis'); S.notis = Array.isArray(data) ? data : []; recomputeUnseen(); } catch (_) {}
}
function recomputeUnseen() {
  const famId = VFAM || ACTIVE_FAM || (S.me && S.me.family_id) || '';
  const u = {};
  (S.notis || []).forEach(n => { if (n.family_id === famId) u[n.section] = (u[n.section] || 0) + 1; });
  S.unseen = u; S.extra = (S.notis || []).length;   // 아이콘 뱃지 메시지 외 부분 = 안읽은 알림 개수(=알림함에 쌓인 메시지 외 항목 수)
  renderSectionDots(); setNativeBadge(); try { renderBell(); } catch (_) {}
}
async function nativePickContact() {
  if (!isNative()) return null;
  const C = Cap.Plugins && Cap.Plugins.Contacts; if (!C) { toast('연락처 플러그인이 없어요 (앱 재빌드 필요)', 5000); return null; }
  try {
    try { await C.requestPermissions(); } catch (_) {}   // 피커는 보통 권한 불필요 → 거부돼도 무시하고 진행
    const res = await C.pickContact({ projection: { name: true, phones: true } });
    const c = res && res.contact; if (!c) { toast('연락처를 선택하지 않았어요'); return null; }
    const ph = c.phones && c.phones[0];
    const phone = (ph && (ph.number || ph.value || ph.phoneNumber)) || '';
    const name = (c.name && (c.name.display || [c.name.given, c.name.middle, c.name.family].filter(Boolean).join(' '))) || c.displayName || '';
    if (!phone) toast('이 연락처에 번호가 없어요', 4000);
    return { phone: digits(phone), name: String(name).trim() };
  } catch (e) { console.warn('pickContact', e); toast('연락처 불러오기 실패: ' + (e && e.message ? e.message : JSON.stringify(e)), 6000); return null; }
}

function routeHash() {
  return routeTo(GiaReact.parseHash(location.hash));
}

function subscribe() {
  channel = sb.channel('family-room', { config: { presence: { key: S.me.user_id } } });
  channel
    .on('presence', { event: 'sync' }, debounce(() => { S.online = new Set(Object.keys(channel.presenceState())); renderPeople(); }, 300))
    .on('broadcast', { event: 'typing' }, ({ payload: t }) => { if (!t || t.uid === S.me?.user_id) return;
      (S.typing[t.room] ||= {})[t.uid] = { nick: t.nick, until: Date.now() + 3500 };
      if (t.room === S.room && S.chatView === 'room') renderTyping(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, ({ new: m }) => {
      if (VFAM) return;
      if (S.allMsgs.some(x => x.id === m.id)) return;
      if (S.typing[m.room || 'family']) { delete S.typing[m.room || 'family'][m.created_by]; renderTyping(); }
      if (m.poll) m.msg_votes = m.msg_votes || [];
      S.allMsgs.push(m); signMsgMedia([m]).then(() => { pickRoomMsgs(); renderChat(); });
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, ({ old: o }) => { if (VFAM) return; if (o?.id) { S.allMsgs = S.allMsgs.filter(x => x.id !== o.id); pickRoomMsgs(); renderChat(); } else loadMessages(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, ({ new: m }) => { if (VFAM) return; const x = S.allMsgs.find(y => y.id === m.id); if (x) { Object.assign(x, m); msgStoreSave(); renderChat(); } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_rooms' }, debounce(async () => { if (VFAM) return; await loadRooms(); renderChatAll(); }, 300))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_room_members' }, debounce(async () => { if (VFAM) return; await loadRooms(); await loadMessages(); }, 400))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reads' }, ({ new: r }) => { if (VFAM) return; if (r?.user_id) { (S.reads[r.room || 'family'] ||= {})[r.user_id] = r.last_read_id; if (personOf(r.user_id) !== S.me?.phone) renderChat(); } })  // 내 읽음은 내 화면을 안 바꾸니 재렌더 생략(입장 직후 깜빡임 방지)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, debounce(async () => { if (VFAM) return; await loadReactions(); renderChat(); }, 300))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'msg_votes' }, applyMsgVoteRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, reloadPosts)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_photos' }, reloadPosts)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, debounce(async () => { await loadStories(); if (!svState) renderStories(); }, 400))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'story_likes' }, debounce(async () => { await loadStories(); }, 600))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'story_comments' }, debounce(async () => { await loadStories(); }, 600))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, applyLikeRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_votes' }, applyVoteRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments' }, applyCommentRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'baby_logs' }, reloadLogs)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'baby_events' }, () => reloadEvents())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_comments' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stories' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'story_comments' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'baby_logs' }, secSyncRT)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'baby_events' }, secSyncRT)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, async () => { await loadMembers(); renderHeader(); })
    .subscribe(async st => { if (st === 'SUBSCRIBED') await channel.track({ nickname: S.me.nickname, at: Date.now() }); });
}
async function touchSeen() { try { await sb.rpc('touch_seen'); } catch (_) {} }
function bootDone() { clearTimeout(BOOT_TIMER); const f = document.getElementById('bootFail'); if (f && !BOOT_HARD_FAIL) f.remove(); }
