/* 앱 상태·상수 (맨 처음) */
/* 앱 상태·상수와, 불러올 때 바로 실행되는 문장들 (원래 순서 그대로 — 순서를 바꾸지 마세요) */
// 서버 요청은 전부 여기(web-react/src/data/db/)의 이름 붙은 함수로: DB.<표 또는 rpc·storage·auth·realtime·edge>.<이름>(...)
// 옛 안드로이드 웹뷰에는 crypto.randomUUID가 없음 → 같은 모양으로 만들어 줌 (사진 올리기가 멈추던 문제)
if (window.crypto && !crypto.randomUUID)
  try {
    crypto.randomUUID = () =>
      '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
        (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16),
      );
  } catch (_) {}
const DB = GiaReact.db.createDB(() => sb);
/* Gia 앱 본체(화면 밖 로직: 데이터·서버·상태). 화면은 react/gia-react.js. index.html에서 불러옴 — ?v= 는 index.html·sw.js와 같아야 함 */
// React 탭 화면 틀 (web-react/src/Shell.jsx Panes): 다른 코드가 화면 안 요소를 찾기 전에 먼저 그림.
const PANE_IDS = ['album', 'today', 'cal', 'feed']; // 탭 화면 틀은 Shell.jsx Panes가 그림 (안쪽 칸은 각 화면이)
let PANE_SCROLL = null; // React 화면 스크롤 명령 { n, top | sel, block }
renderPanes();
// 게시물 카드로 이동 + 테두리 강조(hl ms). React는 Feed.jsx가
let FEED_FOCUS = null;
// 화면 위에 뜨는 층 (main.jsx Layers): 개발자 바 · 진행 바 · 스토리 · 댓글 시트 · 편집기
const LY = { dev: null, prog: null, sv: [], cmt: [], ped: [] };
let _lyN = 0;
// React 앱 틀 상태 (web-react/src/Frame.jsx): 바텀시트 틀, 사진 뷰어 틀, 채팅 아래 줄들, 토스트
const RF = {
  body: {},
  modal: { open: false, tall: false },
  viewer: { open: false },
  viewerAct: {},
  toasts: [],
  tid: 0,
  stkOpen: false,
  stkReady: false,
  typing: [],
};
renderModalFrame();
renderViewerFrame();
/* @capgo OTA 롤백 방지: 실행 '즉시'(10초 타임아웃 전) 준비됨 신호. 다른 로직·네트워크보다 최우선. */
try {
  var _C0 = window.Capacitor;
  if (_C0 && _C0.isNativePlatform && _C0.isNativePlatform()) {
    var _CU0 = (_C0.Plugins && _C0.Plugins.CapacitorUpdater) || window.CapacitorUpdater;
    if (_CU0 && _CU0.notifyAppReady) _CU0.notifyAppReady();
  }
} catch (e) {} // React 화면 파일이 있을 때만 '정상' → 없으면 이전 OTA로 자동 복귀
/* =========================================================
 *  ★ 설정 ★  anon(public) key 만 넣으세요. service_role 키 절대 금지!
 * ========================================================= */
const SUPABASE_URL = 'https://xrnlmqfcojiupshfuhdc.supabase.co'; // 서울 서버 (2026-12-21 시드니에서 이전)
const SUPABASE_ANON_KEY = 'sb_publishable_AXQOw9r_tUMBPuqk10EFcw_qNgg24zo';
// 예전(시드니) 서버 — 로그인 넘겨받기에만 씀. 예전 서버를 끄면 이 줄과 adoptOldSession 을 지움
const OLD_SB = {
  url: 'https://nisdhfbrswznycpozprl.supabase.co',
  key: 'sb_publishable_fLUUHW-IhtYqf3c7ZK-5Sg_9JaIXi7q',
  store: 'sb-nisdhfbrswznycpozprl-auth-token',
};

const WD = '일월화수목금토';
// 모든 날짜·시간은 한국시간(KST, +09:00) 기준으로 고정 — 기기 시간대와 무관하게 동일하게 표시
const KSTMS = 9 * 3600e3;
const LS = {
  get: (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

const KINDS = {
  breast: { icon: '🤱', name: '모유수유', color: '#FFD0D8' },
  formula: { icon: '🍼', name: '분유', color: '#FFE0BD' },
  pumped: { icon: '🥛', name: '유축 모유', color: '#FFF0B8' },
  pump: { icon: '💧', name: '유축하기', color: '#D3EBFB' },
  solid: { icon: '🥣', name: '이유식', color: '#FFE6C7' },
  diaper: { icon: '🧷', name: '기저귀', color: '#DDF2C8' },
  sleep: { icon: '😴', name: '수면', color: '#DCDAFB' },
  bath: { icon: '🛁', name: '목욕', color: '#C9F0EC' },
  temp: { icon: '🌡️', name: '체온', color: '#FBD6D6' },
  med: { icon: '💊', name: '투약', color: '#E8D8FB' },
  note: { icon: '📝', name: '메모·일기', color: '#F1EBE3' },
};
const FEED = ['breast', 'formula', 'pumped'];
/* 촌수 (엄마·아빠 기준) */
// 가까운 순서: 엄마·아빠 → 가족 → 친척 → 친구(가장 넓음). 숫자가 작을수록 가까움(더 많이 봄)
const CHON = {
  0: { n: '엄마·아빠', who: '부부 · 관리자', ex: '모든 사진·기록을 보고 올릴 수 있어요' },
  1: { n: '가족', who: '가장 가까운 가족', ex: '엄마·아빠 바로 다음, 늘 함께하는 가까운 가족' },
  2: { n: '친척', who: '가까운 친척', ex: '할머니·할아버지, 이모·고모·삼촌·외삼촌 등' },
  99: { n: '친구', who: '친구·지인 (가장 넓게)', ex: '친구·지인 등 — 모두에게 공개' },
};
const CHON_KEYS = [0, 1, 2, 99];
const CHON_ASSIGN = CHON_KEYS;
// ===== 아빠쪽(P)/엄마쪽(M)/양쪽(B) =====
const SIDE = { P: '아빠쪽', M: '엄마쪽', B: '양쪽(아빠·엄마쪽)' };
// 공개 범위 = 촌수 범위 × 아빠쪽/엄마쪽 (두 개의 선택)
const VIS_RANGE = [
  { v: '0', t: '🔒 엄마·아빠만' },
  { v: '1', t: '👨‍👩‍👧 가족까지' },
  { v: '2', t: '👪 친척까지' },
  { v: '99', t: '🌏 친구까지' },
];
const VIS_SIDE = [
  ['', '👪 양쪽 모두'],
  ['P', '👨 아빠쪽만'],
  ['M', '👩 엄마쪽만'],
];
const VIS_ENV = { range: VIS_RANGE, side: VIS_SIDE }; // React VisPicker용
/* 댓글 '친구끼리만': 화면에서는 범위 값 199로 다루고, 서버에는 max_chon 99 + min_chon 99로 적음(엄마·아빠·쓴 사람은 늘 봄) */
const CMT_FO = 199;
const VIS_FO = { v: String(CMT_FO), t: '🧑‍🤝‍🧑 친구끼리만' };
const cmtVisOf = c => ((c.min_chon ?? 0) >= 99 ? CMT_FO : (c.max_chon ?? 99)); // 서버 댓글 → 화면 값
const cmtVisRow = max => (max >= CMT_FO ? { max_chon: 99, min_chon: 99 } : { max_chon: max, min_chon: 0 }); // 화면 값 → 서버 칸
/* 친구(99촌)가 올릴 때는 공개 범위가 항상 '친구까지' (자기보다 좁은 범위로는 올릴 수 없음) */
const FRIEND_VIS = { max_chon: 99, vis_side: null };
function visEnvMe() {
  return isFriendMe() ? { range: [VIS_RANGE[3]], side: [VIS_SIDE[0]] } : VIS_ENV;
}
/* 스토리 기본 공개 범위 = 친척까지. 예전 기본값(모두 공개)이 저장돼 있던 기기는 한 번만 친척까지로 맞춤 */
function storyVisDefault() {
  if (isFriendMe()) return { ...FRIEND_VIS };
  if (!LS.get('jia_story_vis_v2', 0)) {
    LS.set('jia_story_vis_v2', 1);
    LS.set('jia_story_vis', { max_chon: 2, vis_side: null });
  }
  return LS.get('jia_story_vis', { max_chon: 2, vis_side: null });
}

/* ---------- 상태 ---------- */
let sb,
  deferredInstall = null;
const FAM_CH = {};
const INST = { open: false }; // 웹 '앱 설치' 안내 열림 여부 (시작할 때 바로 쓰이므로 여기서 선언)   // 가족별 비공개 실시간 채널 (접속중·입력중)
const S = {
  me: null,
  members: {},
  babies: [],
  babyId: null,
  fam: { baby_name: '', baby_first: '', baby_surname: '', baby_gender: null, emoji_set: {}, baby_birth: null, feed_interval_min: 180 },
  posts: [],
  urls: {},
  stories: [],
  storySeen: new Set(),
  storyLikes: new Set(),
  storyLikeCnt: {},
  storyCmtCnt: {},
  logDate: dkey(new Date()),
  logs: [],
  feeds: [],
  msgs: [],
  online: new Set(),
  tab: 'album',
  unread: 0,
  calMonth: null,
  extra: 0,
  unseen: {},
  notis: [],
  godView: null,
  health: null,
  bottle: { kind: 'formula', ml: 60, mode: 'timer', start: null },
};
/* ----- 로컬 데이터 캐시: 앱 열면 마지막 데이터를 즉시 보여주고 백그라운드로 갱신 (인스타식) ----- */
const CKEY = 'gia_cache_v2'; // v2: 가족ID(famId) 포함 + god/크로스테넌트 잔상 방지 (기존 v1 캐시는 자동 폐기)
const cacheSave = debounce(saveCache, 1500);
/* ----- 개발자 모드 (아빠 전용): 다른 촌수로 보기 ----- */
// 개발자 여부는 서버(admin_ok: 로그인한 전화번호)가 판단. 앱에는 번호를 두지 않음.
// 시작 땐 지난번 결과로 바로 쓰고, 뒤에서 서버에 다시 물어 바뀌면 화면 갱신
function isDev() {
  return !!S.isDev;
}
function refreshDev() {
  if (!S.me) return;
  const k = 'jia_isdev_' + S.me.user_id;
  S.isDev = !!LS.get(k, false);
  DB.rpc
    .amDev()
    .then(({ data }) => {
      const v = data === true;
      LS.set(k, v);
      if (v !== !!S.isDev) {
        S.isDev = v;
        try {
          renderHeader();
          renderBabyNav();
        } catch (_) {}
      }
    })
    .catch(() => {});
}
// React 로그인·가입·첫 설정 화면: 지금 화면 · 초대받은 사람 닉네임 기본값 · 새 가족 처음부터(reset) · 초대 명단 비우기(inviteN)
const SCR = { cur: null, nick: null, reset: 0, inviteN: 0 };
const SCREEN_ACT = {
  show: id => show(id),
  otpSend: async phone => {
    try {
      await otpSend(phone);
      return {};
    } catch (e) {
      return { error: String(e.message || e) };
    }
  },
  otpVerify: async (phone, code, kind) => {
    try {
      const r = await otpVerify(phone, code);
      if (!r.verified) throw new Error('wrong_code');
      let note = null;
      if (kind === 'create') {
        try {
          const { data: reg } = await DB.rpc.phoneRegistered({ p_phone: phone });
          note = reg && reg.has_space ? 'space' : reg && reg.registered ? 'reg' : null;
        } catch (_) {}
      }
      return { note };
    } catch (err) {
      return { error: String(err.message || err) };
    }
  },
  known: async () => {
    try {
      const { data } = await DB.rpc.myConsents();
      return { agreed: !!(data && data.terms_at && data.privacy_at) };
    } catch (_) {
      return null;
    }
  }, // 이미 약관에 동의한(가입한) 사람인지
  join: async ({ phone, code, agree }) => {
    try {
      phone = localPhone(phone);
      const {
        data: { session },
      } = await DB.auth.getSession();
      if (!session) return { noSession: true, error: '' }; // verifyOtp로 폰 고정 세션이 생겼어야 함
      if (agree) {
        // 가입 화면에서 받은 동의 (시각은 서버가 기록)
        const { data: c, error: ce } = await DB.rpc.setConsents({ p_terms: true, p_privacy: true, p_marketing: !!agree.agAd });
        if (ce) throw ce;
        S.consents = c;
        if (agree.agAd) {
          const p = prefs();
          p.news = true;
          LS.set('jia_prefs', p);
        }
      }
      let joined = false;
      if (code) {
        const { error: ce } = await DB.rpc.joinByCode({ p_phone: phone, p_code: code });
        if (!ce) joined = true;
        else if (!String(ce.message || ce).includes('bad_code')) throw ce;
      }
      if (!joined && !code) {
        try {
          const { data: sp } = await DB.rpc.mySpaces();
          if (Array.isArray(sp) && sp.length) {
            await afterAuth();
            return null;
          }
        } catch (_) {}
      }
      if (!joined && !code) {
        // 번호로 초대받은 사람: 코드 없이 바로 (어느 가족이든). 초대가 없으면 화면이 코드 칸을 보여줌
        const { error: je } = await DB.rpc.joinInvited({ p_phone: phone });
        if (!je) joined = true;
        else if (String(je.message || je).includes('not_invited')) {
          await afterAuth();
          return null;
        } // 가입만 됨 → 내 정보 → '스페이스가 없습니다'
      }
      if (!joined) {
        const { error } = await DB.rpc.joinFamily({ p_phone: phone, p_code: code });
        if (error) throw error;
      }
      SCR.fresh = true;
      await afterAuth();
      return null;
    } catch (err) {
      return { error: String(err.message || err) };
    }
  },
  legal: w => openLegal(w),
  recheck: async () => {
    try {
      await afterAuth();
    } catch (_) {}
    if (SCR.cur === 'lost') toast('아직 받은 초대가 없어요');
  },
  otherPhone: async () => {
    try {
      await DB.auth.signOut();
    } catch (_) {}
    clearActiveFam();
    SCR.gateN = (SCR.gateN || 0) + 1;
    show('gate');
  },
  enterCode: async code => {
    try {
      await DB.rpc.markPhoneVerified();
    } catch (_) {}
    return SCREEN_ACT.join({ phone: SCR.lost.raw, code });
  }, // 이미 인증한 번호라 문자를 또 받지 않음
  newSpace: () => {
    const o = onbGet() || {};
    SCR.acct = { phone: SCR.lost.raw, real: o.real || '', nick: o.nick || '' };
    SCR.reset++;
    show('create');
  },
  // ----- 할머니·할아버지·가족이 먼저 가입한 경우 -----
  gpStart: () => {
    const o = onbGet() || {};
    SCR.acct = { phone: SCR.lost.raw, real: o.real || '', nick: o.nick || '' };
    SCR.gpN = (SCR.gpN || 0) + 1;
    show('gp');
  },
  // ② 내가 먼저 만들어 두기: 이름이 있으면 바로 프로필·아기 단계로
  gpCreate: w => {
    SCR.acct = { ...SCR.acct, rel: w.rel, side: w.side, label: w.label };
    SCR.reset++;
    show(SCR.acct.real ? (SCR.acct.nick ? 'baby' : 'welcome') : 'create');
  },
  // ① 아이 엄마·아빠에게 초대 요청 보내기
  askSend: async w => {
    try {
      const { data, error } = await DB.rpc.askSend({ p_to: w.to, p_rel: w.rel, p_side: w.side, p_label: w.label || null, p_name: w.name || null });
      if (error) throw error;
      if (!data || !data.ok) return { error: (data && data.why) || 'fail' };
      const o = onbGet();
      if (o && !o.real && w.name) LS.set('gia_onb', { ...o, real: w.name }); // 방금 적은 이름을 가입 정보에도
      if (data.invited) {
        await afterAuth(); // 이미 초대돼 있던 사람: 바로 들어감
        return null;
      }
      SCR.ask = (await DB.rpc.askMine()).data || null;
      SCR.askName = w.name || '';
      show('wait');
      return null;
    } catch (e) {
      return { error: String(e.message || e) };
    }
  },
  askPoll: async say => {
    try {
      const { data } = await DB.rpc.askMine();
      if (data && data.status === 'accepted') return afterAuth(); // 수락됨 → 초대로 바로 입장
      if (data && data.status !== (SCR.ask || {}).status) {
        SCR.ask = data;
        renderScreens();
      }
      if (say && SCR.cur === 'wait') toast('아직 수락 전이에요. 수락하면 저절로 넘어가요');
    } catch (_) {
      if (say) toast('확인하지 못했어요. 잠시 후 다시 해 주세요');
    }
  },
  askCancel: async () => {
    if (!SCR.ask || !(await ask('보낸 요청을 취소할까요?', { ok: '요청 취소', bad: true }))) return;
    try {
      await DB.rpc.askCancel({ p_id: SCR.ask.id });
    } catch (_) {}
    SCR.ask = null;
    show('lost');
  },
  askLeave: () => {
    SCR.ask = null;
    show('lost');
  },
  askShare: () => {
    const a = SCR.ask || {},
      who = (SCR.askName || (onbGet() || {}).real || '').trim();
    return nativeShare({
      title: 'Gia 초대 요청',
      text: `[Gia] ${who ? who + '(' + (a.label || '가족') + ')' : a.label || '가족'}님이 아이 사진과 하루를 같이 보고 싶어 해요 💌\n\n📲 앱 받기 (내 폰에 맞는 스토어로 열려요)\n${WEB_ORIGIN}/join\n\nGia에서 이 문자를 받은 번호로 가입하면 초대 요청이 바로 보여요. 수락만 누르면 돼요.`,
      url: WEB_ORIGIN + '/join',
    });
  },
  deleteAccount: () => accountDelete(),
  addBaby: cb => openOnbBabyModal(cb),
  createFamily: async f => {
    try {
      if (f.keep) {
        await DB.rpc.markPhoneVerified();
        if (!f.av) f.av = await onbPhoto();
      }
      await createFamilyFlow(f);
      onbClear();
      SCR.acct = null;
      SCR.keeper = !!f.keeper;
      S.keeper = !!f.keeper;
      SCR.inviteN++;
      show('invite');
      return null;
    } catch (err) {
      return { error: String(err.message || err) };
    }
  },
  addInvite: async v => {
    const { error } = await DB.invites.upsert({
      phone: v.phone,
      label: v.label,
      chon: v.chon,
      side: v.side,
      role: v.chon === 0 ? 'parent' : 'family',
      parent_kind: v.chon === 0 ? v.kind || null : null,
    });
    return error ? error.message : null;
  },
  rmInvite: async phone => {
    try {
      await DB.invites.deleteByPhoneFamilyId(phone, S.me.family_id);
    } catch (e) {}
  },
  pickContact: () => pickContactData(),
  fmtPhone: p => fmtPhone(p),
  chonName: c => (CHON[c] ? CHON[c].n : '친척'),
  finish: () => {
    S.tab = 'album';
    startApp();
    setTab('album');
  },
  saveNick: async ({ nick, real, av }, uploading) => {
    if (SCR.nick && SCR.nick.solo) {
      let a = '';
      if (av)
        try {
          uploading();
          a = await blobUrl(await cropSquare(av, 400));
        } catch (_) {}
      LS.set('gia_onb', { uid: MY_UID, nick, real, av: a });
      show('lost');
      return null;
    }
    const { error } = await DB.rpc.setNickname({ p_nickname: nick, p_real_name: real });
    if (error) return error.message;
    S.me.nickname = nick;
    if (av) {
      uploading();
      await uploadOnbAvatar(av);
    }
    startApp();
    return null;
  },
};

/* =========================================================
 *  부팅 / 입장
 * ========================================================= */
// ===== 활성 가족(멀티 가족 소속) =====
let ACTIVE_FAM = localStorage.getItem('jia_familyId') || '';
/* 다른 스페이스의 방을 열어 둔 동안(VFAM) 그 스페이스로 보내야 하는 요청 = 대화 관련만. 나머지(게시물·기록·일정 등)는 항상 지금 스페이스로
   (예전엔 전부 VFAM으로 나가서, PC에서 옆에 다른 집 방을 띄운 채 올린 글이 그 집으로 갈 수 있었음) */
const CHAT_REQ =
  /\/rest\/v1\/(?:(?:messages|message_reactions|msg_votes|chat_reads|chat_rooms|chat_room_members|chat_state|family_room_out|side_room_out|members)(?:\?|$)|rpc\/(?:msgs_\w+|chat_answer|my_chat_consents|my_room_spaces|uid_phone_map|create_room|add_room_members|clear_chat|family_room_\w+|side_room_set|leave_room|remove_room_member|rename_room|room_\w+|my_sticker_packs|sticker_space_hidden)(?:\?|$))/;
let VFAM = null,
  XSAVE = null; // 다른 스페이스 방을 내 스페이스 유지한 채 열 때 임시 뷰 가족
let MY_UID = '';
/* 앱 시작 실패 화면: 라이브러리를 못 불러왔거나 서버에 연결이 안 될 때 로그인 화면 대신 "다시 시도"를 보여줌 */
let BOOT_HARD_FAIL = false,
  BOOT_STEP = '시작';
/* 재전송 카운트다운 (연속발송 방지) */
const _resendT = {};

/* 초대 입장: 폰 인증 */
const GV = { verified: false };

/* ----- 약관 · 개인정보처리방침 ----- */
const LEGAL_DATE = '2026년 12월 15일';
const CF = { gender: null, role: null, verified: false, babies: [] };

/* 새 가족 3단계: 가족 초대 (비밀번호 + 명단) */
let _obInv = [];

/* 온보딩(닉네임 단계) 프로필 사진 피커 */
const OBAV = { wc: null, nick: null };
let started = false;
const babyNavActions = {
  noMenu: () => {
    if (isParent()) settingsNav('babies');
  },
  select: id => selectBaby(id),
  addBaby: () => settingsNav('babies'),
  joinCode: () => openJoinByCode(),
  newSpace: () => startNewSpace(),
  godFams: () => openGodFamilies(),
  godBack: () => {
    try {
      localStorage.removeItem('jia_godfam');
      localStorage.removeItem(CKEY);
    } catch (_) {}
    location.reload();
  },
};

// React 고정 틀용: 처음 HTML에 있던 아이콘(SVG)을 한 번 모아둠 (Shell.jsx Tabs·TopRight·AlbumBar가 씀)
const SHELL_ICONS = (() => {
  const q = sel => {
    const e = document.querySelector(sel);
    return e ? e.outerHTML : '';
  };
  return {
    tabs: [...document.querySelectorAll('#tabs > button')].map(b => {
      const lab = b.querySelector(':scope > span:not(.home-ic):not(#chatBadgeSlot)');
      return {
        t: b.dataset.tab,
        cls: [...b.classList].filter(c => c !== 'on').join(' '),
        icon: b.firstElementChild.outerHTML,
        label: lab ? lab.textContent : null,
        labelCls: lab ? lab.className : '',
      };
    }),
    top: { settings: q('#btnSettings svg'), bell: q('#btnBell svg'), grad: q('#meBox > svg') },
    chat: { plus: q('#chatPlus svg'), stk: q('#stkBtn svg'), send: q('#sendBtn svg') },
  };
})();

/* =========================================================
 *  모달
 * ========================================================= */
let _modalThemeRestore = null;
// 뷰어(사진 상세보기) 전용 줌 — 앱 전체 줌은 막혀있어 커스텀 핀치/더블탭/팬 구현
const vz = { scale: 1, tx: 0, ty: 0 };
S.mediaCache = S.mediaCache || {};

/* =========================================================
 *  앨범 (인스타 피드)
 * ========================================================= */
const POST_PAGE = GiaReact.feedData.PAGE; // 24, 실제 값은 web-react/src/data/feedData.js —   // 초기 로딩 사진 수↓ → 첫 앨범 화면 빠르게(나머지는 스크롤 시 자동 로드)
const reloadPosts = debounce(() => loadPosts(false), 700);
const secSyncRT = debounce(() => {
  if (S.me) refreshSections();
}, 3500); // 실시간 수신 후 서버 섹션 미확인 재조회(알림 bump 반영 대기)
