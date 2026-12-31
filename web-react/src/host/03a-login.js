/* 켜기 1: 저장된 화면·연결 실패·로그인·가입 */
/* 앱 시작·로그인·가입·시작 실패 화면 */
// 화면 스크롤: React는 Shell.jsx Panes가, 기존은 직접
function mainScroll(o) {
  PANE_SCROLL = { ...o, n: (PANE_SCROLL ? PANE_SCROLL.n : 0) + 1 };
  renderPanes();
}
function fmtPhone(p) {
  p = digits(p);
  return p.length === 11 ? `${p.slice(0, 3)}-${p.slice(3, 7)}-${p.slice(7)}` : p;
}
// 아이폰 키보드가 내 번호를 '+82 10-1234-5678' 모양으로 넣어줌 → 예전엔 앞 11자리만 잘라 마지막 숫자가 빠진 번호로 문자가 갔음
function fmtPhoneLive(v) {
  let d0 = digits(v);
  if (d0.length >= 3 && d0.startsWith('82')) d0 = '0' + d0.slice(2).replace(/^0+/, '');
  const d = d0.slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return d.slice(0, 3) + '-' + d.slice(3);
  return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
}
function hydrateCache() {
  try {
    const snap = JSON.parse(localStorage.getItem(CKEY) || 'null');
    if (!snap || !snap.ts || Date.now() - snap.ts > 7 * 864e5) return false;
    if (snap.uid && S.me?.user_id && snap.uid !== S.me.user_id) return false; // 계정 바뀌면 캐시 무시
    if (S.godView) return false; // 👑 god 보기 중엔 캐시 사용 안 함
    if (snap.famId && ACTIVE_FAM && snap.famId !== ACTIVE_FAM) return false; // 다른 가족의 캐시면 무시(크로스 테넌트 잔상 방지)
    if (snap.fam) S.fam = { ...S.fam, ...snap.fam };
    if (snap.members && Object.keys(snap.members).length) S.members = snap.members;
    if (Array.isArray(snap.posts)) S.posts = snap.posts;
    if (Array.isArray(snap.allMsgs)) S.allMsgs = snap.allMsgs;
    if (snap.reads && typeof snap.reads === 'object') {
      S.reads = snap.reads;
      S.readsReady = true;
    } // 읽음 상태도 같이 복원 → 첫 화면부터 정확한 안읽음 수
    if (snap.cleared && typeof snap.cleared === 'object') S.cleared = snap.cleared;
    if (snap.rooms && typeof snap.rooms === 'object') S.rooms = snap.rooms; // 단체방 목록도 바로
    if (Array.isArray(snap.overview)) S.overview = snap.overview; // 다른 가족 스페이스 대화방
    if (Array.isArray(snap.famOut)) {
      S.famOut = new Set(snap.famOut);
      S.famLeftSelf = !!snap.famLeftSelf;
    }
    if (Array.isArray(snap.sideOut)) S.sideOut = new Set(snap.sideOut);
    if (Array.isArray(snap.feeds)) S.feeds = snap.feeds;
    // 저장해 둔 주소 복원 — 단, 옛 Supabase 저장소 주소는 버림(사진·영상은 이제 R2에서 받음. 옛 주소는 용량 초과로 막힐 수 있음)
    if (snap.urls) {
      const keep = {};
      for (const [k, v] of Object.entries(snap.urls)) if (v && !/\/storage\/v1\/|^blob:/.test(String(v.url || ''))) keep[k] = v;
      S.urls = { ...keep, ...S.urls };
    }
    return true;
  } catch {
    return false;
  }
}

function show(id) {
  SCR.cur = id;
  renderScreens();
  return;
}
function renderScreens() {
  GiaReact.live(document.getElementById('screensSlot'), 'screens', { get: () => ({ key: 'scr', ...SCR }) }, SCREEN_ACT);
}
function bootFail(why, soft) {
  if (!soft) BOOT_HARD_FAIL = true;
  try {
    window.giaLogError && window.giaLogError('boot', why && (why.message || why), why && why.stack, 'boot');
  } catch (_) {}
  if (document.getElementById('bootFail')) return;
  const d = document.createElement('div');
  d.id = 'bootFail';
  d.style.cssText =
    'position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#000;color:#fff;font:15px/1.6 -apple-system,system-ui,sans-serif;text-align:center;padding:24px';
  const t = document.createElement('div');
  t.textContent = '서버에 연결하지 못했어요.';
  const t2 = document.createElement('div');
  t2.style.cssText = 'color:#aaa;font-size:calc(13px*var(--fz,1))';
  t2.textContent = '인터넷 연결을 확인하고 다시 시도해주세요.';
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = '다시 시도';
  b.style.cssText =
    'margin-top:6px;padding:10px 22px;border-radius:999px;border:1px solid #444;background:transparent;color:#fff;font-size:calc(15px*var(--fz,1))';
  b.onclick = () => location.reload();
  d.append(t, t2, b);
  document.body.appendChild(d);
  // 인터넷이 돌아오면 누르지 않아도 다시 들어감
  if (!soft) window.addEventListener('online', () => d.isConnected && location.reload(), { once: true });
}
// 이 폰에 로그인이 저장돼 있는지. 끝난 로그인은 라이브러리가 스스로 지우므로, 남아 있는데 못 읽었으면 연결 문제임
function hasSavedLogin() {
  try {
    return Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k) && k !== OLD_SB.store);
  } catch (_) {
    return false;
  }
}
// 서버 쪽 잠깐 장애(로그인이 틀린 게 아님)
const isSrvErr = (e, st) => !!e && (st >= 500 || e.status >= 500 || /^(57|53|08|PGRST00)/.test(String(e.code || '')));

function isNetErr(e) {
  return (
    !!e &&
    (e.name === 'AbortError' || e.name === 'TimeoutError' || /fetch|network|load failed|timed? ?out|offline|abort/i.test(String(e.message || e)))
  );
}

/* 서버 요청 20초 제한 (데이터·로그인 요청만. 사진·영상 업로드와 엣지함수는 제외) — 네트워크가 멈춰도 앱이 무한정 기다리지 않게 */
function withTimeout(url, opts) {
  const u = typeof url === 'string' ? url : (url && url.url) || '';
  if (opts.signal || !(u.includes('/rest/v1') || u.includes('/auth/v1'))) return opts;
  try {
    if (AbortSignal.timeout) return { ...opts, signal: AbortSignal.timeout(20000) };
  } catch (_) {}
  try {
    const c = new AbortController();
    setTimeout(() => c.abort(), 20000);
    return { ...opts, signal: c.signal };
  } catch (_) {
    return opts;
  }
}
// 서버 이전: 이 폰에 예전 서버 로그인이 남아 있으면 새 서버 로그인으로 넘겨받음(문자 인증 다시 안 하게)
// 예전 토큰이 진짜인지는 새 서버 함수(adopt-session)가 예전 서버에 물어서 확인함. 잠깐 안 되면 그대로 두고 다음에 다시 시도
async function adoptOldSession() {
  const drop = () => {
    try {
      localStorage.removeItem(OLD_SB.store);
    } catch (_) {}
  };
  const to = ms => {
    try {
      return AbortSignal.timeout(ms);
    } catch (_) {
      return undefined;
    }
  };
  try {
    const raw = localStorage.getItem(OLD_SB.store);
    if (!raw) return;
    const {
      data: { session },
    } = await DB.auth.getSession();
    if (session) return drop();
    let t = JSON.parse(raw);
    if (!t || !t.refresh_token) return drop();
    if (!(t.access_token && t.expires_at * 1000 > Date.now() + 60000)) {
      // 예전 토큰이 만료됐으면 예전 서버에서 한 번 갱신
      const r = await fetch(OLD_SB.url + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        signal: to(10000),
        headers: { apikey: OLD_SB.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: t.refresh_token }),
      });
      if (r.status >= 400 && r.status < 500) return drop(); // 예전 로그인이 끝났음 → 문자 인증으로
      if (!r.ok) return;
      t = await r.json();
      if (!t.expires_at) t.expires_at = Math.floor(Date.now() / 1000) + (t.expires_in || 3600);
      localStorage.setItem(OLD_SB.store, JSON.stringify(t)); // 갱신된 토큰을 저장(중간에 끊겨도 다음에 이어서)
    }
    const r2 = await fetch(SUPABASE_URL + '/functions/v1/adopt-session', {
      method: 'POST',
      signal: to(12000),
      headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_token: t.access_token }),
    });
    if (r2.status === 401 || r2.status === 404) return drop();
    if (!r2.ok) return;
    const j = await r2.json();
    if (!j.refresh_token) return;
    const { error } = await sb.auth.refreshSession({ refresh_token: j.refresh_token });
    if (!error) drop();
  } catch (_) {}
}
async function boot() {
  if (!SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.includes('여기에')) return show('setup');
  if (!window.supabase || !supabase.createClient) return bootFail(new Error('supabase 라이브러리 없음'));
  sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true },
    global: {
      fetch: (url, opts = {}) => {
        const u = typeof url === 'string' ? url : (url && url.url) || '',
          fid = VFAM && CHAT_REQ.test(u) ? VFAM : ACTIVE_FAM;
        if (fid) {
          if (u.includes('/rest/v1') || u.includes('/storage/v1') || /\/functions\/v1\/(?:media|gia-ai|gia-album|gia-hosp|voice-ai)/.test(u)) {
            /* 사진·영상 주소 받기(media 함수)에도 '지금 보는 스페이스'를 알려줌 → 다른 스페이스 사진이 안 뜨던 문제 */ const h = new Headers(
              opts.headers || {},
            );
            if (!h.get('x-family-id')) h.set('x-family-id', fid);
            /* 요청이 스페이스를 직접 정했으면 그대로 둠 */ opts = { ...opts, headers: h };
          }
        }
        const o2 = withTimeout(url, opts);
        return netWatch(u, o2, () => fetch(url, o2));
      },
    },
  });
  BOOT_STEP = '로그인 정보 확인';
  await adoptOldSession();
  const {
    data: { session },
    error: seErr,
  } = await DB.auth.getSession();
  if (localStorage.getItem('jia_relog')) {
    localStorage.removeItem('jia_relog');
    return show('gate');
  } // 로그아웃 후엔 세션 유지하되 번호 재인증 유도
  // 인터넷이 약해 로그인 갱신을 못 한 것 → 문자 인증이 아니라 "다시 시도"
  if (!session) return hasSavedLogin() ? bootFail(seErr || new Error('로그인 갱신 실패')) : show('gate');
  await afterAuth();
}

// 가입은 했지만 아직 스페이스가 없는 사람의 이름·사진: 이 휴대폰에만 두었다가 스페이스에 들어가면 올리고 지움
const onbGet = () => {
  const o = LS.get('gia_onb', null);
  return o && o.uid === MY_UID && o.nick ? o : null;
};
const onbClear = () => {
  try {
    localStorage.removeItem('gia_onb');
  } catch (_) {}
};
const blobUrl = b =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = no;
    r.readAsDataURL(b);
  });
const onbPhoto = async () => {
  const o = onbGet();
  if (!o || !o.av) return null;
  try {
    const [h, d] = o.av.split(','),
      b = atob(d),
      u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new Blob([u], { type: (h.match(/:(.*?);/) || [])[1] || 'image/jpeg' });
  } catch (_) {
    return null;
  }
};
async function afterAuth() {
  const {
    data: { session },
    error: seErr,
  } = await DB.auth.getSession();
  const uid = session?.user?.id;
  if (!uid) return hasSavedLogin() ? bootFail(seErr || new Error('로그인 갱신 실패')) : show('gate');
  MY_UID = uid;
  // 계정이 바뀌었으면(다른 user_id) 저장된 활성가족·아기 선택 초기화 → 꼬임 방지
  const uidChanged = localStorage.getItem('jia_fam_uid') !== uid;
  if (uidChanged) {
    localStorage.removeItem('jia_familyId');
    localStorage.removeItem('jia_babyId');
  }
  BOOT_STEP = '가족 연결 확인';
  try {
    await DB.rpc.claimMyMemberships();
  } catch (_) {} // 옛 세션에 묶인 내 가족들을 현재 계정으로 이관(스트랜드 방지)
  // 옛 uid로 쓴 글·댓글·좋아요·통계를 현재 계정으로 흡수(로그인/탈퇴 반복 유실 방지) — 화면 시작을 기다리게 하지 않고 뒤에서
  Promise.resolve(DB.rpc.reclaimIdentity()).catch(() => {});
  // B-lite: 계정(uid)이 바뀐 로그인이면 폰번호 기준으로 24개 테이블 전부 현재 계정에 통합(churn 완전 치유)
  if (uidChanged) {
    try {
      const { data: ph } = await DB.rpc.myPhone();
      if (ph) await DB.rpc.reclaimPhone({ p_phone: ph });
    } catch (_) {}
  }
  // 내가 속한 모든 가족(스페이스) 조회 → 활성 가족 결정
  BOOT_STEP = '내 가족 목록';
  const { data: spaces, error: spErr, status: spSt } = await DB.rpc.mySpaces();
  if (spErr && (isNetErr(spErr) || isSrvErr(spErr, spSt))) return bootFail(spErr); // 연결 문제면 로그인 화면이 아니라 "다시 시도"
  S.spaces = Array.isArray(spaces) ? spaces : [];
  let noInv = false;
  if (!S.spaces.length) {
    // 문자 인증까지만 하고 가족 연결이 안 끝난 사람: 번호로 초대돼 있으면 여기서 바로 연결
    try {
      const ph = localPhone(session.user && session.user.phone);
      if (ph) {
        const { error: je } = await DB.rpc.joinInvited({ p_phone: ph });
        if (!je) {
          const r2 = await DB.rpc.mySpaces();
          S.spaces = Array.isArray(r2.data) ? r2.data : [];
        } else noInv = String(je.message || je).includes('not_invited');
      }
    } catch (_) {}
    if (!S.spaces.length) {
      if (spErr || !noInv) return show('gate');
      const raw = localPhone(session.user.phone);
      SCR.lost = { raw, phone: fmtPhone(raw) };
      SCR.fresh = false;
      let c = null;
      try {
        c = (await DB.rpc.myConsents()).data;
      } catch (_) {}
      if (!c || !c.terms_at) return show('gate'); // 문자 인증만 하고 약관 동의 전
      if (!onbGet() && uidChanged) {
        SCR.nick = { solo: true, label: '', chonText: '', n: (SCR.nick ? SCR.nick.n : 0) + 1 };
        return show('nick');
      } // 방금 가입: 내 정보 먼저
      // 아이 엄마·아빠에게 보낸 초대 요청이 아직 열려 있으면 기다리는 화면으로
      try {
        const { data: a } = await DB.rpc.askMine();
        if (a && a.status === 'open') {
          SCR.ask = a;
          return show('wait');
        }
      } catch (_) {}
      return show('lost');
    }
  }
  let fid = localStorage.getItem('jia_familyId');
  if (!fid || !S.spaces.find(s => s.family_id === fid)) fid = (S.spaces.find(s => s.is_parent) || S.spaces[0]).family_id;
  localStorage.setItem('jia_fam_uid', uid);
  setActiveFam(fid, true);
  BOOT_STEP = '내 정보';
  const { data: me, error: meErr } = await DB.members.selectByUserIdFamilyIdOne(uid, fid);
  if (meErr && isNetErr(meErr)) return bootFail(meErr);
  if (!me) return show('gate');
  BOOT_STEP = '화면 준비';
  S.me = me;
  refreshDev();
  // 👑 개발자 god 뷰: 내가 멤버가 아닌 가족을 읽기 전용으로 둘러보기 (S.me는 홈 정체성 유지, 활성가족만 전환)
  try {
    const godFam = localStorage.getItem('jia_godfam');
    if (godFam && isDev() && !S.spaces.find(s => s.family_id === godFam)) {
      S.godView = godFam;
      S.dev = { chon: 'god' };
      LS.set('jia_dev', S.dev);
      try {
        await DB.rpc.setGod2();
      } catch (_) {}
      setActiveFam(godFam, true);
      S.me = { ...me, family_id: godFam };
    }
  } catch (_) {}
  const onb = onbGet(); // 가입할 때 적어 둔 이름·사진
  if (onb && !S.godView) {
    try {
      const { error } = await DB.rpc.setNickname({ p_nickname: onb.nick, p_real_name: onb.real });
      if (!error) {
        me.nickname = onb.nick;
        me.real_name = onb.real;
        const ph = me.avatar_path ? null : await onbPhoto();
        if (ph) await uploadOnbAvatar(ph);
        onbClear();
      }
    } catch (_) {}
  }
  const isNew = SCR.fresh;
  SCR.fresh = false;
  if (!me.nickname || (isNew && !me.real_name)) {
    let invLabel = '';
    try {
      const { data: inv } = await DB.invites.selectByPhoneFamilyIdOne(me.phone, me.family_id);
      invLabel = (inv?.label || '').trim();
    } catch (e) {}
    const chonText = `${CHON[me.chon ?? 99].n} (${CHON[me.chon ?? 99].who})로 초대되었어요`;
    SCR.nick = { label: me.nickname || invLabel, chonText, n: (SCR.nick ? SCR.nick.n : 0) + 1 };
    return show('nick');
  }
  startApp();
}

/* B-full: Supabase 폰 OTP (폰당 uid 고정) */
// 어떤 모양으로 넣어도(+82 10-…, 8210…, 010-…) 서버가 쓰는 010… 숫자로
function localPhone(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('82')) d = '0' + d.slice(2).replace(/^0+/, '');
  return d;
}
function toE164(phone) {
  let d = (phone || '').replace(/\D/g, '');
  if (d.startsWith('82')) d = '0' + d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  return '+82' + d;
}
async function otpSend(phone) {
  const { error } = await DB.auth.signInWithOtp({ phone: toE164(phone) });
  try {
    fire(DB.rpc.logSmsSend({ p_phone: phone, p_ok: !error }), 'sms_log');
  } catch (_) {} // 운영 대시보드 문자 비용 집계용
  if (error) throw error;
  return {};
}
async function otpVerify(phone, code) {
  const { data, error } = await DB.auth.verifyOtp({ phone: toE164(phone), token: (code || '').replace(/\D/g, ''), type: 'sms' });
  if (error) throw error;
  try {
    await DB.rpc.markPhoneVerified();
  } catch (_) {}
  /* OTP 인증 번호를 서버 join 체크용으로 기록 */ return { verified: !!(data && data.session) };
}
// 가족 만들기 (서버): 첫 아기로 가족 생성 → 닉네임·실명 → 본인 프로필 사진 → 아기 사진 → 추가 아기들. 실패하면 throw
async function createFamilyFlow({ keep, phone, role, real, nick, av, babies: list, marketing, ai, keeper }) {
  const uploadBabyPhoto = async (file, apply) => {
    try {
      const blob = await cropSquare(file, 400);
      const path = `${(await DB.auth.getSession()).data.session.user.id}/baby/${crypto.randomUUID()}.jpg`;
      const { error: ue } = await DB.storage.upload(path, blob);
      if (!ue) await apply(path);
    } catch (_) {}
  };
  {
    const first = list[0];
    const base = {
      p_baby_surname: first.sur,
      p_baby_first: first.first,
      p_gender: first.gender,
      p_birth: first.birth,
      p_phone: phone,
      p_real_name: real || null,
    };
    // 할머니·할아버지·가족이 먼저 만들어 두는 공간: 엄마·아빠가 들어오면 관리 권한이 넘어감(서버가 처리)
    const { data: cf, error } = keeper
      ? await DB.rpc.createFamilyKeeper({ ...base, p_rel: keeper.rel, p_side: keeper.side, p_label: keeper.label || null })
      : await DB.rpc.createFamily({ ...base, p_role: role });
    if (error) throw error;
    const {
      data: { session },
    } = await DB.auth.getSession();
    if (cf && cf.family_id) setActiveFam(cf.family_id);
    const { data: me } = await DB.members.selectByUserIdFamilyIdOne(session.user.id, cf && cf.family_id);
    S.me = me;
    await loadFamily();
    await loadBabies();
    // 가입 화면에서 받은 동의 저장 (필수 2개 + 선택 광고 수신). 동의 시각은 서버가 기록
    if (!keep)
      try {
        const { data: c } = await DB.rpc.setConsents({ p_terms: true, p_privacy: true, p_marketing: !!marketing });
        S.consents = c;
        if (marketing) setPref('news', true).catch(() => {});
      } catch (_) {}
    // 2단계에서 정한 닉네임·실명 저장
    try {
      const nk = nick || first.first + ' ' + (keeper ? keeper.label : role === 'dad' ? '아빠' : '엄마');
      await DB.rpc.setNickname({ p_nickname: nk, p_real_name: real || null });
      if (S.me) S.me.nickname = nk;
    } catch (_) {}
    try {
      const pk = role === 'dad' ? 'dad' : role === 'mom' ? 'mom' : null;
      if (pk) {
        await DB.rpc.setParentKind({ p_kind: pk });
        if (S.me) S.me.parent_kind = pk;
      }
    } catch (_) {}
    // 2단계에서 고른 본인 프로필 사진
    if (av) {
      try {
        await uploadOnbAvatar(av);
      } catch (_) {}
    }
    // 첫 아기 사진
    if (first.photo) {
      await uploadBabyPhoto(first.photo, async path => {
        await DB.rpc.updateFamily({
          p_baby_name: S.fam.baby_name,
          p_baby_birth: S.fam.baby_birth || null,
          p_feed_interval_min: intervalMin(),
          p_baby_gender: S.fam.baby_gender,
          p_baby_photo: path,
        });
        if (S.babies[0]) await DB.rpc.updateBaby({ p_id: S.babies[0].id, p_photo: path });
        await loadFamily();
        await loadBabies();
      });
    }
    // 첫 아기 수유 알림 간격(가족 만들 때는 늘 3시간으로 만들어져서 여기서 반영. 0 = 알림 없음)
    if (first.feed != null && first.feed !== 180) {
      try {
        if (!S.babies[0]) await loadBabies();
        if (S.babies[0]) {
          await DB.rpc.updateBaby({ p_id: S.babies[0].id, p_feed_interval_min: first.feed });
          await loadBabies();
        }
      } catch (_) {}
    }
    // 태어나기 전 아기: 출산 예정일
    if (first.due) {
      try {
        if (!S.babies[0]) await loadBabies();
        if (S.babies[0]) {
          await DB.rpc.setBabyDue({ p_id: S.babies[0].id, p_due: first.due });
          await loadBabies();
        }
      } catch (_) {}
    }
    // 추가 아기들
    for (const ex of list.slice(1)) {
      try {
        const { data: nid } = await DB.rpc.addBaby({
          p_first: ex.first,
          p_surname: ex.sur || null,
          p_gender: ex.gender,
          p_birth: ex.birth,
          p_feed_interval_min: ex.feed ?? 180,
        });
        if (ex.due && nid) await DB.rpc.setBabyDue({ p_id: nid, p_due: ex.due });
        if (ex.photo && nid) await uploadBabyPhoto(ex.photo, path => DB.rpc.updateBaby({ p_id: nid, p_photo: path }));
      } catch (_) {}
    }
    if (list.length > 1) await loadBabies();
    try {
      loadAllBabies();
    } catch (_) {}
  }
}

// 연락처에서 한 명 고르기 → { phone, name } (없으면 null)
async function pickContactData() {
  if (isNative()) {
    const r = await nativePickContact();
    if (!r) return null;
    let dn = r.phone;
    if (dn.startsWith('82')) dn = '0' + dn.slice(2);
    return { phone: dn, name: r.name || '' };
  }
  if (navigator.contacts && navigator.contacts.select) {
    try {
      const sel = await navigator.contacts.select(['name', 'tel'], { multiple: false });
      const c = (sel && sel[0]) || {};
      const tels = [].concat(c.tel || []);
      const nm = [].concat(c.name || []);
      let dn = digits(tels.find(t => digits(t).length >= 9) || tels[0] || '');
      if (dn.startsWith('82')) dn = '0' + dn.slice(2);
      const cn = nm.find(x => x && String(x).trim());
      return { phone: dn, name: cn ? String(cn).trim() : '' };
    } catch (e) {
      return null;
    }
  }
  toast('연락처 불러오기는 앱에서만 돼요');
  return null;
}
async function uploadOnbAvatar(f) {
  try {
    const blob = await cropSquare(f, 400);
    const path = `${S.me.user_id}/avatar/${crypto.randomUUID()}.jpg`;
    const { error } = await DB.storage.upload(path, blob);
    if (error) throw error;
    await DB.rpc.setProfile({ p_avatar_path: path, p_bio: null });
  } catch (err) {
    console.warn('onb avatar', err);
  }
}
