/* 앱 시작·로그인·가입·시작 실패 화면 */
// 화면 스크롤: React는 Shell.jsx Panes가, 기존은 직접
function mainScroll(o) {
  PANE_SCROLL = { ...o, n: (PANE_SCROLL ? PANE_SCROLL.n : 0) + 1 };renderPanes();
}
function fmtPhone(p) { p = digits(p); return p.length === 11 ? `${p.slice(0,3)}-${p.slice(3,7)}-${p.slice(7)}` : p; }
// 아이폰 키보드가 내 번호를 '+82 10-1234-5678' 모양으로 넣어줌 → 예전엔 앞 11자리만 잘라 마지막 숫자가 빠진 번호로 문자가 갔음
function fmtPhoneLive(v) { let d0 = digits(v); if (d0.length >= 3 && d0.startsWith('82')) d0 = '0' + d0.slice(2).replace(/^0+/, ''); const d = d0.slice(0, 11); if (d.length < 4) return d; if (d.length < 8) return d.slice(0,3) + '-' + d.slice(3); return d.slice(0,3) + '-' + d.slice(3,7) + '-' + d.slice(7); }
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
    if (Array.isArray(snap.sideOut)) S.sideOut = new Set(snap.sideOut);
    if (Array.isArray(snap.feeds)) S.feeds = snap.feeds;
    // 저장해 둔 주소 복원 — 단, 옛 Supabase 저장소 주소는 버림(사진·영상은 이제 R2에서 받음. 옛 주소는 용량 초과로 막힐 수 있음)
    if (snap.urls) { const keep = {}; for (const [k, v] of Object.entries(snap.urls)) if (v && !/\/storage\/v1\/|^blob:/.test(String(v.url || ''))) keep[k] = v; S.urls = { ...keep, ...S.urls }; }
    return true;
  } catch { return false; }
}

function show(id) {
  SCR.cur = id;renderScreens();return;
}
function renderScreens() { GiaReact.live(document.getElementById('screensSlot'), 'screens', { get: () => ({ key: 'scr', ...SCR }) }, SCREEN_ACT); }
function bootFail(why, soft) {
  if (!soft) BOOT_HARD_FAIL = true;
  try { window.giaLogError && window.giaLogError('boot', why && (why.message || why), why && why.stack, 'boot'); } catch (_) {}
  if (document.getElementById('bootFail')) return;
  const d = document.createElement('div'); d.id = 'bootFail';
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#000;color:#fff;font:15px/1.6 -apple-system,system-ui,sans-serif;text-align:center;padding:24px';
  const t = document.createElement('div'); t.textContent = '서버에 연결하지 못했어요.'; const t2 = document.createElement('div'); t2.style.cssText = 'color:#aaa;font-size:calc(13px*var(--fz,1))'; t2.textContent = '인터넷 연결을 확인하고 다시 시도해주세요.';
  const b = document.createElement('button'); b.type = 'button'; b.textContent = '다시 시도'; b.style.cssText = 'margin-top:6px;padding:10px 22px;border-radius:999px;border:1px solid #444;background:transparent;color:#fff;font-size:calc(15px*var(--fz,1))';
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
// 서버 이전: 이 폰에 예전 서버 로그인이 남아 있으면 새 서버 로그인으로 넘겨받음(문자 인증 다시 안 하게)
// 예전 토큰이 진짜인지는 새 서버 함수(adopt-session)가 예전 서버에 물어서 확인함. 잠깐 안 되면 그대로 두고 다음에 다시 시도
async function adoptOldSession() {
  const drop = () => { try { localStorage.removeItem(OLD_SB.store); } catch (_) {} };
  const to = ms => { try { return AbortSignal.timeout(ms); } catch (_) { return undefined; } };
  try {
    const raw = localStorage.getItem(OLD_SB.store); if (!raw) return;
    const { data: { session } } = await DB.auth.getSession(); if (session) return drop();
    let t = JSON.parse(raw); if (!t || !t.refresh_token) return drop();
    if (!(t.access_token && t.expires_at * 1000 > Date.now() + 60000)) {   // 예전 토큰이 만료됐으면 예전 서버에서 한 번 갱신
      const r = await fetch(OLD_SB.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', signal: to(10000),
        headers: { apikey: OLD_SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: t.refresh_token }) });
      if (r.status >= 400 && r.status < 500) return drop();   // 예전 로그인이 끝났음 → 문자 인증으로
      if (!r.ok) return;
      t = await r.json(); if (!t.expires_at) t.expires_at = Math.floor(Date.now() / 1000) + (t.expires_in || 3600);
      localStorage.setItem(OLD_SB.store, JSON.stringify(t));   // 갱신된 토큰을 저장(중간에 끊겨도 다음에 이어서)
    }
    const r2 = await fetch(SUPABASE_URL + '/functions/v1/adopt-session', { method: 'POST', signal: to(12000),
      headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ access_token: t.access_token }) });
    if (r2.status === 401 || r2.status === 404) return drop();
    if (!r2.ok) return;
    const j = await r2.json(); if (!j.refresh_token) return;
    const { error } = await sb.auth.refreshSession({ refresh_token: j.refresh_token });
    if (!error) drop();
  } catch (_) {}
}
async function boot() {
  if (!SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.includes('여기에')) return show('setup');
  if (!window.supabase || !supabase.createClient) return bootFail(new Error('supabase 라이브러리 없음'));
  sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true },
    global: { fetch: (url, opts = {}) => { const u = typeof url === 'string' ? url : (url && url.url) || '', fid = (VFAM && CHAT_REQ.test(u)) ? VFAM : ACTIVE_FAM; if (fid) { if (u.includes('/rest/v1') || u.includes('/storage/v1') || /\/functions\/v1\/(?:media|gia-ai|gia-album|gia-hosp|voice-ai)/.test(u)) { /* 사진·영상 주소 받기(media 함수)에도 '지금 보는 스페이스'를 알려줌 → 다른 스페이스 사진이 안 뜨던 문제 */ const h = new Headers(opts.headers || {}); if (!h.get('x-family-id')) h.set('x-family-id', fid);   /* 요청이 스페이스를 직접 정했으면 그대로 둠 */ opts = { ...opts, headers: h }; } } return fetch(url, withTimeout(url, opts)); } } });
  BOOT_STEP = '로그인 정보 확인';
  await adoptOldSession();
  const { data: { session } } = await DB.auth.getSession();
  if (localStorage.getItem('jia_relog')) { localStorage.removeItem('jia_relog'); return show('gate'); }  // 로그아웃 후엔 세션 유지하되 번호 재인증 유도
  if (!session) return show('gate');
  await afterAuth();
}

// 가입은 했지만 아직 스페이스가 없는 사람의 이름·사진: 이 휴대폰에만 두었다가 스페이스에 들어가면 올리고 지움
const onbGet = () => { const o = LS.get('gia_onb', null); return o && o.uid === MY_UID && o.nick ? o : null; };
const onbClear = () => { try { localStorage.removeItem('gia_onb'); } catch (_) {} };
const blobUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
const onbPhoto = async () => { const o = onbGet(); if (!o || !o.av) return null; try { const [h, d] = o.av.split(','), b = atob(d), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: (h.match(/:(.*?);/) || [])[1] || 'image/jpeg' }); } catch (_) { return null; } };
async function afterAuth() {
  const { data: { session } } = await DB.auth.getSession();
  const uid = session?.user?.id;
  if (!uid) return show('gate');
  MY_UID = uid;
  // 계정이 바뀌었으면(다른 user_id) 저장된 활성가족·아기 선택 초기화 → 꼬임 방지
  const uidChanged = localStorage.getItem('jia_fam_uid') !== uid;
  if (uidChanged) { localStorage.removeItem('jia_familyId'); localStorage.removeItem('jia_babyId'); }
  BOOT_STEP = '가족 연결 확인';
  try { await DB.rpc.claimMyMemberships(); } catch (_) {}   // 옛 세션에 묶인 내 가족들을 현재 계정으로 이관(스트랜드 방지)
  // 옛 uid로 쓴 글·댓글·좋아요·통계를 현재 계정으로 흡수(로그인/탈퇴 반복 유실 방지) — 화면 시작을 기다리게 하지 않고 뒤에서
  Promise.resolve(DB.rpc.reclaimIdentity()).catch(() => {});
  // B-lite: 계정(uid)이 바뀐 로그인이면 폰번호 기준으로 24개 테이블 전부 현재 계정에 통합(churn 완전 치유)
  if (uidChanged) { try { const { data: ph } = await DB.rpc.myPhone(); if (ph) await DB.rpc.reclaimPhone({ p_phone: ph }); } catch (_) {} }
  // 내가 속한 모든 가족(스페이스) 조회 → 활성 가족 결정
  BOOT_STEP = '내 가족 목록';
  const { data: spaces, error: spErr } = await DB.rpc.mySpaces();
  if (spErr && isNetErr(spErr)) return bootFail(spErr);   // 연결 문제면 로그인 화면이 아니라 "다시 시도"
  S.spaces = Array.isArray(spaces) ? spaces : [];
  let noInv = false;
  if (!S.spaces.length) {   // 문자 인증까지만 하고 가족 연결이 안 끝난 사람: 번호로 초대돼 있으면 여기서 바로 연결
    try { const ph = localPhone(session.user && session.user.phone); if (ph) { const { error: je } = await DB.rpc.joinInvited({ p_phone: ph });
      if (!je) { const r2 = await DB.rpc.mySpaces(); S.spaces = Array.isArray(r2.data) ? r2.data : []; } else noInv = String(je.message || je).includes('not_invited'); } } catch (_) {}
    if (!S.spaces.length) { if (spErr || !noInv) return show('gate');
      const raw = localPhone(session.user.phone); SCR.lost = { raw, phone: fmtPhone(raw) }; SCR.fresh = false;
      let c = null; try { c = (await DB.rpc.myConsents()).data; } catch (_) {} if (!c || !c.terms_at) return show('gate');   // 문자 인증만 하고 약관 동의 전
      if (!onbGet() && uidChanged) { SCR.nick = { solo: true, label: '', chonText: '', n: (SCR.nick ? SCR.nick.n : 0) + 1 }; return show('nick'); }   // 방금 가입: 내 정보 먼저
      return show('lost'); }
  }
  let fid = localStorage.getItem('jia_familyId');
  if (!fid || !S.spaces.find(s => s.family_id === fid)) fid = (S.spaces.find(s => s.is_parent) || S.spaces[0]).family_id;
  localStorage.setItem('jia_fam_uid', uid);
  setActiveFam(fid);
  BOOT_STEP = '내 정보';
  const { data: me, error: meErr } = await DB.members.selectByUserIdFamilyIdOne(uid, fid);
  if (meErr && isNetErr(meErr)) return bootFail(meErr);
  if (!me) return show('gate');
  BOOT_STEP = '화면 준비';
  S.me = me; refreshDev();
  // 👑 개발자 god 뷰: 내가 멤버가 아닌 가족을 읽기 전용으로 둘러보기 (S.me는 홈 정체성 유지, 활성가족만 전환)
  try {
    const godFam = localStorage.getItem('jia_godfam');
    if (godFam && isDev() && !S.spaces.find(s => s.family_id === godFam)) {
      S.godView = godFam;
      S.dev = { chon: 'god' }; LS.set('jia_dev', S.dev);
      try { await DB.rpc.setGod2(); } catch (_) {}
      setActiveFam(godFam);
      S.me = { ...me, family_id: godFam };
    }
  } catch (_) {}
  const onb = onbGet();   // 가입할 때 적어 둔 이름·사진
  if (onb && !S.godView) { try { const { error } = await DB.rpc.setNickname({ p_nickname: onb.nick, p_real_name: onb.real }); if (!error) { me.nickname = onb.nick; me.real_name = onb.real; const ph = me.avatar_path ? null : await onbPhoto(); if (ph) await uploadOnbAvatar(ph); onbClear(); } } catch (_) {} }
  const isNew = SCR.fresh; SCR.fresh = false;
  if (!me.nickname || (isNew && !me.real_name)) {
    let invLabel = '';
    try { const { data: inv } = await DB.invites.selectByPhoneFamilyIdOne(me.phone, me.family_id); invLabel = (inv?.label || '').trim(); } catch (e) {}
    const chonText = `${CHON[me.chon ?? 99].n} (${CHON[me.chon ?? 99].who})로 초대되었어요`;
    SCR.nick = { label: me.nickname || invLabel, chonText, n: (SCR.nick ? SCR.nick.n : 0) + 1 };return show('nick');
  }
  startApp();
}

/* B-full: Supabase 폰 OTP (폰당 uid 고정) */
// 어떤 모양으로 넣어도(+82 10-…, 8210…, 010-…) 서버가 쓰는 010… 숫자로
function localPhone(phone) { let d = String(phone || '').replace(/\D/g, ''); if (d.startsWith('82')) d = '0' + d.slice(2).replace(/^0+/, ''); return d; }
function toE164(phone) { let d = (phone || '').replace(/\D/g, ''); if (d.startsWith('82')) d = '0' + d.slice(2); if (d.startsWith('0')) d = d.slice(1); return '+82' + d; }
async function otpSend(phone) { const { error } = await DB.auth.signInWithOtp({ phone: toE164(phone) });
  try { fire(DB.rpc.logSmsSend({ p_phone: phone, p_ok: !error }), 'sms_log'); } catch (_) {}   // 운영 대시보드 문자 비용 집계용
  if (error) throw error; return {}; }
async function otpVerify(phone, code) { const { data, error } = await DB.auth.verifyOtp(
  { phone: toE164(phone), token: (code || '').replace(/\D/g, ''), type: 'sms' }
); if (error) throw error; try { await DB.rpc.markPhoneVerified(); } catch (_) {}  /* OTP 인증 번호를 서버 join 체크용으로 기록 */ return { verified: !!(data && data.session) }; }
// 가족 만들기 (서버): 첫 아기로 가족 생성 → 닉네임·실명 → 본인 프로필 사진 → 아기 사진 → 추가 아기들. 실패하면 throw
async function createFamilyFlow({ keep, phone, role, real, nick, av, babies: list, marketing, ai }) {
  const uploadBabyPhoto = async (file, apply) => { try {
    const blob = await cropSquare(file, 400);
    const path = `${(await DB.auth.getSession()).data.session.user.id}/baby/${crypto.randomUUID()}.jpg`;
    const { error: ue } = await DB.storage.upload(path, blob);
    if (!ue) await apply(path);
  } catch (_) {} };
  {
    const first = list[0];
    const { data: cf, error } = await DB.rpc.createFamily({
      p_baby_surname: first.sur, p_baby_first: first.first,
      p_gender: first.gender, p_birth: first.birth,
      p_role: role, p_phone: phone, p_real_name: real || null });
    if (error) throw error;
    const { data: { session } } = await DB.auth.getSession();
    if (cf && cf.family_id) setActiveFam(cf.family_id);
    const { data: me } = await DB.members.selectByUserIdFamilyIdOne(session.user.id, cf && cf.family_id);
    S.me = me; await loadFamily(); await loadBabies();
    // 가입 화면에서 받은 동의 저장 (필수 2개 + 선택 광고 수신). 동의 시각은 서버가 기록
    if (!keep) try { const { data: c } = await DB.rpc.setConsents({ p_terms: true, p_privacy: true, p_marketing: !!marketing }); S.consents = c; if (marketing) setPref('news', true).catch(() => {}); } catch (_) {}
    // 2단계에서 정한 닉네임·실명 저장
    try { const nk = nick || (first.first + ' ' + (role === 'dad' ? '아빠' : '엄마'));
      await DB.rpc.setNickname({ p_nickname: nk, p_real_name: real || null }); if (S.me) S.me.nickname = nk; } catch (_) {}
    try { const pk = role === 'dad' ? 'dad' : role === 'mom' ? 'mom' : null; if (pk) { await DB.rpc.setParentKind({ p_kind: pk }); if (S.me) S.me.parent_kind = pk; } } catch (_) {}
    // 2단계에서 고른 본인 프로필 사진
    if (av) { try { await uploadOnbAvatar(av); } catch (_) {} }
    // 첫 아기 사진
    if (first.photo) { await uploadBabyPhoto(first.photo, async path => {
      await DB.rpc.updateFamily(
        { p_baby_name: S.fam.baby_name, p_baby_birth: S.fam.baby_birth || null, p_feed_interval_min: intervalMin(), p_baby_gender: S.fam.baby_gender, p_baby_photo: path }
      );
      if (S.babies[0]) await DB.rpc.updateBaby({ p_id: S.babies[0].id, p_photo: path }); await loadFamily(); await loadBabies(); }); }
    // 첫 아기 수유 알림 간격(가족 만들 때는 늘 3시간으로 만들어져서 여기서 반영. 0 = 알림 없음)
    if (first.feed != null && first.feed !== 180) { try { if (!S.babies[0]) await loadBabies();
      if (S.babies[0]) { await DB.rpc.updateBaby({ p_id: S.babies[0].id, p_feed_interval_min: first.feed }); await loadBabies(); } } catch (_) {} }
    // 태어나기 전 아기: 출산 예정일
    if (first.due) { try { if (!S.babies[0]) await loadBabies(); if (S.babies[0]) { await DB.rpc.setBabyDue({ p_id: S.babies[0].id, p_due: first.due }); await loadBabies(); } } catch (_) {} }
    // 추가 아기들
    for (const ex of list.slice(1)) { try {
      const { data: nid } = await DB.rpc.addBaby(
        { p_first: ex.first, p_surname: ex.sur || null, p_gender: ex.gender, p_birth: ex.birth, p_feed_interval_min: ex.feed ?? 180 }
      );
      if (ex.due && nid) await DB.rpc.setBabyDue({ p_id: nid, p_due: ex.due });
      if (ex.photo && nid) await uploadBabyPhoto(ex.photo, path => DB.rpc.updateBaby({ p_id: nid, p_photo: path }));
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
    const { error } = await DB.storage.upload(path, blob); if (error) throw error;
    await DB.rpc.setProfile({ p_avatar_path: path, p_bio: null });
  } catch (err) { console.warn('onb avatar', err); }
}

async function startApp() {
  try { GiaReact.setFrameHook && GiaReact.setFrameHook(fixMissingPoster); } catch (_) {}   // 썸네일 없는 영상 고치기 연결
  show('app');
  TAB.preload(S.tab === 'feed' ? 'today' : S.tab);   // 탭별 본체 파일: 지금 탭부터, 나머지도 바로 이어서 (화면은 공통 파일만으로 먼저 뜸)
  applyRoleUI();
  // 캐시된 마지막 데이터를 즉시 표시(네트워크 기다리지 않음) → 아래 로드들이 끝나면 조용히 갱신
  if (hydrateCache()) { try { applyBabyTheme(); renderHeader(); renderAlbum(); } catch (e) { console.warn('cache render', e); }
    try { pickRoomMsgs(); renderChatAll(); } catch (e) { console.warn('cache chat render', e); } }   // 대화방 목록도 캐시로 즉시
  await Promise.all([loadFamily(), loadMembers(), loadBlocks()]);
  await loadBabies();
  loadAllBabies();
  if (isDev()) { const d = LS.get('jia_dev', null); if (d && d.chon != null) { S.dev = d; applyRoleUI(); renderDevBar(); if (isGod()) fire(DB.rpc.setGod2(), 'set_god'); } }
  renderHeader(); checkConsents();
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
  setTimeout(() => { if (!isGod()) bulkResume(); }, 4000);
  touchSeen(); setInterval(() => { if (!document.hidden) touchSeen(); }, 120000);   // 마지막 접속 시간 갱신 (2분마다, 화면 볼 때만)
  DB.rpc.bumpVisit().then(() => { const m = S.members[S.me.user_id]; if (m) m.visit_count = (m.visit_count || 0) + 1; }).catch(() => {});   // 방문 횟수 +1
  _activeStart = Date.now(); setInterval(() => { if (document.visibilityState === 'visible') flushActive(); }, 60000);   // 체류 시간 집계
  setTimeout(maybeAskPush, 1200); renderBell(); clearSeenNotis(); refreshSections();   // 앱 실행 시 섹션 미확인/뱃지 갱신(리셋은 탭 방문/알림함 확인 때만)
  setTimeout(wgBoot, 2500); setTimeout(() => GiaReact.radio.boot(), 1200); setTimeout(aiPeek, 3500);   // 홈 화면 위젯(새 앱에만 있음)에 지금 설정 알려주기
  setTimeout(babyInfoAsk, 9000);   // 생일이 비었거나 출산 예정일이 지났으면 엄마·아빠에게 물어봄
  setTimeout(stickerGift, 3000);   // 새 가족 가입 축하(이모티콘 이용권 1회)
  setTimeout(checkPendingInvites, 1500);   // 내 번호로 와있는 가족 초대(수락/거절)
  renderBottleUI(); renderTimers();
  setInterval(() => { if (!document.hidden) renderTimers(); }, 1000);   // 백그라운드에선 멈춤(배터리) — 수유 시간은 시작 시각 기준이라 돌아오면 바로 맞게 표시
  setInterval(() => { if (!document.hidden) renderFeedStatus(); }, 30000);
  setInterval(btWatch, 10000); ['pageshow', 'focus', 'online'].forEach(k => window.addEventListener(k, () => { try { btPull(); } catch (_) {} }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { try { renderTimers(); btPull(); aiPeek(true); if (aiInRoom()) aiLoad(); } catch (_) {} } });
}

// ===== 멀티 아기 =====
async function loadBabies() { await FAMILY_DATA().loadBabies(LS.get('jia_babyId', null)); mirrorBaby(); }
function loadAllBabies() { return FAMILY_DATA().loadAllBabies().then(() => { try { renderHeader(); } catch (_) {} }); }   /* 다 받은 뒤 위쪽 메뉴 다시 그림 → 다른 가족 참여 후 '내 가족'이 목록에서 빠져 보이던 문제 */   // 내가 속한 모든 가족의 아기 (전환 메뉴용)
// 온보딩 전용: 아기 입력 모달(메모리에만 저장 → 가족 생성 시 일괄 반영)
function openOnbBabyModal(onAdd) {
  openReactSheet('onbBaby', { key: 'obb' + Date.now(), isNew: true, baby: {}, defaultAvatar: { M: babyAvatarURI('M'), F: babyAvatarURI('F'), none: babyAvatarURI(null) },
    intervals: feedIntervals() }, {
    previewTheme: g => setBoy(g === 'M'),
    save: v => {
      const b = { first: v.first, sur: v.surname, gender: v.gender, birth: v.birth, due: v.due, photo: v.newFile, feed: v.interval ?? 180, img: v.newFile ? URL.createObjectURL(v.newFile) : babyAvatarURI(v.gender) };
      closeModal(); if (onAdd) onAdd(b); } });
  _modalThemeRestore = () => setBoy(false);   // 닫으면 테마 원복
  return;
}

function isBlockedPhone(ph) {
    return !!(S.blocked && ph && S.blocked.has(ph));
}

async function loadGonggu() {   // 공구·쿠팡 자리 (규칙은 feedData.splitShop)
  await FEED_DATA().loadShop((LS.get('jia_cp_pin') || '').split(','));
  renderStories(); if (S.tab === 'album' && S.albumView !== 'grid') renderAlbum();
}

function flushActive() {
  if (!S.me) return;
  const now = Date.now(), secs = Math.round((now - _activeStart) / 1000); _activeStart = now;
  if (secs > 0 && secs < 7200) DB.rpc.addActive({ p_sec: secs }).then(() => { const m = S.members[S.me.user_id]; if (m) m.active_sec = (m.active_sec || 0) + secs; }).catch(() => {});
}
async function cropSquare(file, size) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); }
  const s = Math.min(src.width, src.height), c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d').drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, size, size);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
}


function personByPhone(ph) {
    return Object.values(S.members).find(m => m.phone === ph && m.avatar_path) || Object.values(S.members).find(m => m.phone === ph);
}

function otherPhones() {
    return [...new Set(Object.values(S.members).map(m => m.phone))].filter(p => p !== S.me.phone);
}

function sideRoomPhones(s) {
    return [...new Set(Object.values(S.members).filter(m => isCloseFam(m) && (m.role === 'parent' || m.side === 'B' || m.side === s)).map(m => m.phone))].filter(p => !sideLeft(s, p));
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
  if (store && !VFAM && chatGap()) {   /* 방에 새로 들어갔거나 다시 참여한 경우: 예전 메시지는 '바뀐 것만 받기'에 안 잡힘 → 처음부터 다시 받음 */
    try { await syncMsgs(); if (chatGap()) { S.allMsgs = []; S.msgCursor = null; S.roomMore = {}; await syncMsgs(); await signMsgMedia(S.allMsgs.slice(-RECENT)); } } catch (_) {}
  }
  pickRoomMsgs(); renderChatAll(); cacheSave();
  if (!VFAM) loadHomeBundle();   /* 다른 스페이스에 가 있으면: 대화 목록용 내 가족 자료 */
  deskNotifyCheck();
  // ③ 오래된 메시지 사진 링크는 한가할 때
  const older = S.allMsgs.slice(0, -RECENT).flatMap(m => [m.media_path, m.media_poster].filter(Boolean));
  const vf0 = VFAM; if (older.length) setTimeout(() => (VFAM === vf0 ? signUrls(older, vf0 || undefined) : Promise.reject(new Error('moved'))).then(() => { pickRoomMsgs(); renderChatAll(); cacheSave(); }).catch(() => {}), 1500);
}
function chatGap() {   // 서버 요약엔 있는데 폰에 없는 최근 메시지가 있는 방?
  const mx = {}; S.allMsgs.forEach(m => { const r = m.room || 'family'; if (!(mx[r] >= m.id)) mx[r] = m.id; });
  return (S.overview || []).some(o => o.family_id === ACTIVE_FAM && o.last_id && !(mx[o.room] >= o.last_id));
}
async function loadOverview() {   // 내가 속한 모든 스페이스의 대화방 요약(통합 받은함용)
  try { const { data } = await DB.rpc.myChatOverview(); S.overview = Array.isArray(data) ? data : [];
    try { const by = {}; S.overview.forEach(o => { if (o.peer_avatar) (by[o.family_id] ||= []).push(o.peer_avatar); }); await Promise.all(Object.entries(by).map(([f, ps]) => signUrls(ps, f))); } catch (_) {}
  } catch (_) { S.overview = []; }
  try { const { data } = await DB.rpc.myRoomInvites(); S.roomInv = Array.isArray(data) ? data : []; try { renderBell(); } catch (_) {} } catch (_) { S.roomInv = S.roomInv || []; }   /* 다른 스페이스에서 온 단체방 초대 */
}
// 다른 스페이스 단체방 초대에 답하기: 허용하면 그 스페이스에 들어가고 바로 방을 엶
async function answerRoomInvite(inv) {
  const sp = String(inv.space_name || '가족'), by = inv.by_name || '가족';
  const ok = await ask(`${by}님이 '${inv.room_name || '단체 대화방'}'에 초대했어요.\n\n허용하면 ${sp}네 스페이스에 들어가고(나에게 공개된 게시물이 보여요) 이 대화방에서 이야기할 수 있어요.`, { ok: '허용', no: '거절' });
  if (ok === null) return;   // 그냥 닫으면 초대는 그대로
  if (!ok && !await ask('이 초대를 거절할까요?\n거절해도 상대에게 알리지 않아요.', { ok: '거절', bad: true })) return;
  const { error } = await DB.rpc.roomInviteAnswer({ p_family: inv.family_id, p_room: inv.room, p_ok: ok });
  if (error) return toast('처리하지 못했어요: ' + error.message);
  S.roomInv = (S.roomInv || []).filter(x => !(x.family_id === inv.family_id && x.room === inv.room));
  const ib = $('#inbox'); if (ib) ib._sig = null;
  if (!ok) { renderInbox(); return toast('초대를 거절했어요'); }
  try { const { data } = await DB.rpc.mySpaces(); if (Array.isArray(data)) S.spaces = data; } catch (_) {}
  loadAllBabies(); await loadOverview(); renderInbox(); toast(`${sp}네 스페이스에 들어왔어요 ✨`);
  openXRoom(inv.family_id, inv.room, sp);
}
async function loadReads() {
  const { data } = await DB.chatReads.select();
  if (!data) return;   // 실패 시 캐시된 읽음 상태 유지
  S.reads = GiaReact.chatData.readsIndex(data); S.readsReady = true;
}
async function loadReactions() {
  const ids = S.allMsgs.map(m => m.id); if (!ids.length) { S.rx = {}; return; }
  const { data } = await DB.messageReactions.selectByMessageIdGte(Math.min(...ids));
  S.rx = GiaReact.chatData.reactionsIndex(data);
}
function scrollChat() {
  return GiaReact.chatBottom();
}
// 서버에 저장된 내 안읽은 알림 목록 → 알림함 목록 + 탭 빨간점 + 아이콘 뱃지(메시지 외)의 공통 소스
function refreshSections() { return NOTI_DATA().refresh(); }
// 알림함 데이터는 web-react/src/data/notiData.js 가 맡음
function NOTI_DATA() {
  return NOTI_DATA.v || (NOTI_DATA.v = GiaReact.notiData.createNotiData({ db: DB, st: S,
    famId: () => ACTIVE_FAM || (S.me && S.me.family_id) || '',
    onChange: () => { renderSectionDots(); setNativeBadge(); try { renderBell(); } catch (_) {} try { deskNotifyCheck(); } catch (_) {} } }));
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

/* 접속중 표시·입력중은 가족별 비공개 채널(fam:<가족id>)로 — 내가 속한 가족마다 하나씩.
   (예전엔 전체 사용자가 채널 하나('family-room')를 같이 써서 다른 가족의 접속자 이름·입력중이 섞여 보였고,
    사람이 늘수록 접속 변화가 모든 사람에게 퍼졌음) */
function joinFamChannels() {
  const fams = [...new Set([...(S.spaces || []).map(s => s.family_id), ACTIVE_FAM].filter(Boolean))];
  const sync = debounce(() => {
    const on = new Set();
    Object.values(FAM_CH).forEach(ch => { try { Object.keys(ch.presenceState()).forEach(u => on.add(u)); } catch (_) {} });
    S.online = on; renderPeople();
  }, 300);
  fams.forEach(fid => {
    if (FAM_CH[fid]) return;
    const ch = DB.realtime.famChannel(fid, { config: { presence: { key: S.me.user_id } } });
    FAM_CH[fid] = ch;
    ch.on('presence', { event: 'sync' }, sync)
      .on('broadcast', { event: 'typing' }, ({ payload: t }) => { if (!t || t.uid === S.me?.user_id) return;
        if ((VFAM || ACTIVE_FAM) !== fid) return;   // 지금 보고 있는 가족의 방 입력중만
        (S.typing[t.room] ||= {})[t.uid] = { nick: t.nick, until: Date.now() + 3500 };
        if (t.room === S.room && S.chatView === 'room') renderTyping(); })
      .on('broadcast', { event: 'chg' }, ({ payload: p }) => { if (p && p.t) onFamPing(fid, p); })
      .subscribe(async st => { if (st !== 'SUBSCRIBED') return;
        try { await ch.track({ nickname: S.me.nickname, at: Date.now() }); } catch (_) {}
        if (ch._joinedOnce) onFamRejoin(fid); ch._joinedOnce = true; });   // 끊겼다 다시 붙으면 놓친 것 채우기
  });
}
/* 실시간(v367): DB가 표가 바뀔 때 가족 채널로 '바뀜' 신호(chg)만 보냄 → 앱은 권한 검사되는 조회로 다시 받음.
   신호엔 글·댓글 내용이 없고 id·종류만 있음. 예전 방식(postgres_changes)은 바뀐 줄마다 서버가 접속자 전원의 권한을 검사해서 무거웠음. */
const _msgSyncNow = debounce(async () => {
  if (VFAM) return;
  if (!S.allMsgs.length) { try { await loadMessages(); } catch (_) {} renderChat(); return; }
  const before = new Set(S.allMsgs.map(m => m.id));
  try { await syncMsgs(); } catch (_) { return; }
  const fresh = S.allMsgs.filter(m => !before.has(m.id));
  fresh.forEach(m => { const t = S.typing[m.room || 'family']; if (t) delete t[m.created_by]; if (m.poll) m.msg_votes = m.msg_votes || []; });
  if (fresh.length) { renderTyping(); await signMsgMedia(fresh).catch(() => {}); }
  pickRoomMsgs(); renderChat(); msgStoreSave(); deskMsgNotify(fresh); deskNotifyCheck();
}, 120);
const _vfamNow = debounce(async () => { const f = VFAM; if (!f) return; try { await loadMessages(); } catch (_) { return; } if (VFAM === f && S.chatView === 'room' && chatVisible()) markRead(); }, 250);
const _overviewNow = debounce(async () => { await loadOverview(); renderInbox(); if (!VFAM) loadHomeBundle(); deskNotifyCheck(); }, 400);
const _consentsNow = debounce(async () => { if (VFAM) return; const was = JSON.stringify(S.consents); await loadConsents(); if (JSON.stringify(S.consents) === was) return; await loadMessages(); renderChatAll(); renderBadge(); }, 400);
const _roomsNow = debounce(async () => { if (VFAM) return; await loadRooms(); renderChatAll(); }, 300);
const _roomMembersNow = debounce(async () => { if (VFAM) return; await loadRooms(); await loadMessages(); }, 400);
const _readsNow = debounce(async () => { if (VFAM) return; await loadReads(); renderChat(); }, 500);
const _rxNow = debounce(async () => { if (VFAM) return; await loadReactions(); renderChat(); }, 300);
const _storiesNow = debounce(async () => { await loadStories(); if (!svState) renderStories(); }, 400);
const _storyMetaNow = debounce(async () => { await loadStories(); }, 600);
// 가족이 새로 들어오거나 바뀌면: 명단 다시 받고 머리줄·피드(이름·좋아요 표시)도 다시 그림
const _membersNow = debounce(async () => { await loadMembers(); renderHeader(); if (S.tab === 'album') renderAlbum(); }, 400);
// 화면에 모르는 사람(명단에 없는 id)이 보이면 명단을 다시 받음 (백그라운드 중에 가족이 들어온 경우 등). 30초에 한 번까지
function isMemberUid(u) { return !!(S.members && S.members[u]); }
let _unknownAt = 0;
function noteUnknownPeople(uids) {
  if (!S.members || !uids || !uids.some(u => u && !S.members[u])) return false;
  if (Date.now() - _unknownAt < 30000) return true;
  _unknownAt = Date.now(); _membersNow(); return true;
}
const _cmtTimers = {};
function onCmtPing(pid, tries = 0) {   // 그 게시물 댓글만 다시 받기(권한 검사됨) — 개수·펼친 목록 둘 다 맞춰짐
  const post = findPost(pid); if (!post) return;
  clearTimeout(_cmtTimers[pid]);
  _cmtTimers[pid] = setTimeout(async () => {
    if ((post.post_comments || []).some(c => c._pending)) { if (tries < 5) onCmtPing(pid, tries + 1); return; }   // 내가 올리는 중이면 끝난 뒤에
    let data = null; try { ({ data } = await DB.postComments.selectByPostId(pid)); } catch (_) {}
    if (!data) return;
    if (post._cmtLoaded) post.post_comments = data;
    post._cmtN = data.length; rerenderCard(pid);
  }, tries ? 800 : 250);
}
const RT_EV = { i: 'INSERT', u: 'UPDATE', d: 'DELETE' };
const rtPayload = (p, rec) => ({ eventType: RT_EV[p.op] || 'UPDATE', new: p.op === 'd' ? {} : rec, old: rec });
const SEC_TABLES = new Set(['posts', 'post_comments', 'stories', 'story_comments', 'baby_logs', 'baby_events']);
function onFamPing(fid, p) {
  if (p.op === 'i' && SEC_TABLES.has(p.t)) secSyncRT();   // 알림함 빨간점(모든 가족)
  if (VFAM && fid === VFAM && ['messages', 'message_reactions', 'msg_votes', 'chat_reads'].includes(p.t)) { _vfamNow(); return; }   // 지금 열어 둔 다른 스페이스 방
  if (fid !== ACTIVE_FAM) { if (p.t === 'messages' || p.t === 'chat_reads') _overviewNow(); return; }   // 다른 가족: 받은함 요약만
  switch (p.t) {
    case 'messages': return _msgSyncNow();
    case 'chat_rooms': return _roomsNow();
    case 'chat_consents': return _consentsNow();
    case 'chat_room_members': return _roomMembersNow();
    case 'chat_reads':
      if (VFAM) return;
      if (p.room && p.uid) { (S.reads[p.room] ||= {})[p.uid] = p.rid; if (personOf(p.uid) !== S.me?.phone) renderChat(); return; }   // 내 읽음은 화면을 안 바꾸니 재렌더 생략
      return _readsNow();   // 1:1 방은 방 이름(전화번호)을 신호에 안 실어서 다시 받음
    case 'message_reactions': return _rxNow();
    case 'msg_votes': if (VFAM) return; return applyMsgVoteRT(rtPayload(p, { message_id: p.mid, user_id: p.uid, option_id: p.oid }));
    case 'posts': case 'post_photos': return reloadPosts();
    case 'post_likes': return applyLikeRT(rtPayload(p, { post_id: p.pid, user_id: p.uid }));
    case 'post_votes': return applyVoteRT(rtPayload(p, { post_id: p.pid, user_id: p.uid, option_id: p.oid }));
    case 'post_comments': return onCmtPing(p.pid);
    case 'stories': return _storiesNow();
    case 'story_likes': case 'story_comments': return _storyMetaNow();
    case 'baby_logs': return reloadLogs();
    case 'feed_timers': return btPull();
    case 'baby_events': return reloadEvents();
    case 'members': return _membersNow();
  }
}
function onFamRejoin(fid) {   // 연결이 끊긴 동안 놓쳤을 수 있는 것 다시 받기
  if (fid !== ACTIVE_FAM) { _overviewNow(); return; }
  _msgSyncNow(); _readsNow(); _rxNow(); reloadPosts(); reloadLogs(); reloadEvents(); _storiesNow(); secSyncRT(); _membersNow();   // 끊긴 동안 들어온 가족도
}
function famTrack(meta) { Object.values(FAM_CH).forEach(ch => { try { ch.track(meta); } catch (_) {} }); }

function subscribe() {
  joinFamChannels();   // 실시간은 가족 채널 신호로 (v367) — 예전 postgres_changes 구독은 없앰
}
async function touchSeen() { try { await DB.rpc.touchSeen(); } catch (_) {} }
function bootDone() { clearTimeout(BOOT_TIMER); const f = document.getElementById('bootFail'); if (f && !BOOT_HARD_FAIL) f.remove(); }
