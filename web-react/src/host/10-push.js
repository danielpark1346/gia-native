/* 알림 (푸시·알림함·배지) */
function visShort(c) {
  return c >= CMT_FO ? '친구끼리' : c === 0 ? '엄마·아빠만' : CHON[c] ? CHON[c].n : '모두';
}

// 공개범위 배지: 단계(가족/친척/친구)를 쪽 색으로 — 아빠쪽 파랑, 엄마쪽 핑크, 양쪽 흰색
function vbClass(s) {
  return s === 'P' ? 'vb-dad' : s === 'M' ? 'vb-mom' : 'vb-all';
}

function cmtBadge(max, side) {
  return max === -1 ? { cls: 'vb-all', text: '🔐 나만' } : { cls: vbClass(side), text: '🔒 ' + visShort(max) };
}

// 수유 알림 간격 목록 (아기 프로필·온보딩 공용). 0 = 알림 없음(간격은 서버에 그대로 남음)
function feedIntervals() {
  return [{ v: '0', t: '알림 없음' }, ...[120, 150, 180, 210, 240, 270, 300].map(v => ({ v: String(v), t: hm(v) }))];
}
function feedAlarmOn() {
  const b = currentBaby();
  return !(b && b.feed_alarm === false);
}
function intervalMin() {
  return S.fam.feed_interval_min || 180;
}

function nextFeedAt() {
  const l = lastFeed();
  return l ? new Date(new Date(l.started_at).getTime() + intervalMin() * 6e4) : null;
}

function notiOn() {
  if (window.giaDesktop) return 'Notification' in window; /* PC 앱: 켜져 있는 동안 직접 알림 */
  return LS.get('jia_noti', false) && 'Notification' in window && Notification.permission === 'granted';
}
async function renderNoti() {
  pushFeedOn = (await pushActive()) && prefs().feed;
}
function scheduleNotify() {
  clearTimeout(notiTimer);
  renderNoti();
  if (!feedAlarmOn()) return; // 아기 프로필에서 '알림 없음'
  if (window.giaDesktop && prefs().feed === false) return;
  const n = nextFeedAt();
  if (!n || !notiOn() || pushSupported()) return;
  const ms = n - Date.now();
  if (ms < 0 || ms > 864e5) return;
  notiTimer = setTimeout(async () => {
    const title = `🍼 ${shortName()} 수유 시간이에요`,
      body = `마지막 수유(${fmtTime(lastFeed().started_at)}) 후 ${hm(intervalMin())}이 지났어요.`;
    try {
      const reg = await navigator.serviceWorker?.ready;
      reg
        ? reg.showNotification(title, { body, tag: 'feed', icon: 'icons/gia-192.png', badge: 'icons/gia-192.png', vibrate: [200, 100, 200] })
        : new Notification(title, { body });
    } catch {
      new Notification(title, { body });
    }
    toast(title, 5000);
  }, ms);
}

function renderBadge() {
  return renderTabsR();
}
// 앱 아이콘 배지(안읽음 수): 백그라운드 전환 시점에만 설정 → 시작 직후 읽음정보 로드 전 오계산(289 등) 방지
// 아이콘 배지 = 안읽은 메시지 + 메시지 외 알림 누적(extra, 서버값 캐시). 동기적으로 캐시값 사용(백그라운드 전환 시에도 즉시 반영).
function setNativeBadge() {
  try {
    if (!isNative() || !started || !S.readsReady) return;
    const B = Cap.Plugins && Cap.Plugins.Badge;
    if (!B) return;
    const n = S.me ? totalUnread() + (S.extra || 0) : 0;
    n > 0 ? B.set({ count: n }) : B.clear();
  } catch (_) {}
}
// 알림함 표시용 항목으로 변환
function notiItems() {
  return (S.notis || []).map(n => ({
    title: n.title || '알림',
    body: n.body || '',
    timestamp: new Date(n.created_at).getTime(),
    data: { url: n.url || './', target: n.target || '', room: '', fam: n.family_id || '' },
    nid: n.id,
  }));
}
// 알림함 "모두 지우기" → 내 모든 알림 읽음
function clearAllSections() {
  return NOTI_DATA().readAll();
}
// 알림 1건 읽음 (알림함 개별 클릭/지우기)
function readOneNoti(id) {
  return NOTI_DATA().readOne(id);
}

/* ── PC 앱(Electron) 알림: 서버 푸시를 못 받으므로, 앱이 켜져 있는(트레이 포함) 동안 새 대화·초대를 직접 알림 ── */
let _deskSeen = null;
const _deskData = {};
function deskOpen(d) {
  try {
    if (d.xfam) {
      setTab('chat');
      openXRoom(d.xfam, d.room, d.space);
    } else navTarget(d);
  } catch (_) {}
}
function deskShow(n) {
  // 새 앱(1.2.0~): 작업 표시줄 위 네모 알림 / 예전 앱: Windows 알림
  const g = window.giaDesktop;
  if (!g) return;
  try {
    if (g.notify) {
      _deskData[n.k] = n.data;
      if (!deskShow.on && g.onNotifyClick) {
        deskShow.on = true;
        g.onNotifyClick(id => {
          const d = _deskData[id];
          if (d) deskOpen(d);
        });
      }
      g.notify({ id: n.k, title: n.title, body: n.body });
      return;
    }
    const x = new Notification(n.title, { body: n.body, tag: n.k, icon: 'icons/gia-192.png' });
    x.onclick = () => {
      try {
        g.show && g.show();
        window.focus();
      } catch (_) {}
      deskOpen(n.data);
    };
  } catch (_) {}
}
function deskMsgNotify(fresh) {
  // 방금 들어온 메시지: 읽음 처리와 상관없이 바로 알림 (창을 보고 있을 때만 생략)
  if (!window.giaDesktop || !S.me || VFAM || !fresh || !fresh.length || document.hasFocus() || prefs().msg === false) return;
  const by = {};
  fresh.forEach(m => {
    if (isMineMsg(m) || !visibleMsg(m) || isBlockedUid(m.created_by)) return;
    const r = m.room || 'family';
    if (myConsent(r) !== 'accepted') return;
    (by[r] ||= []).push(m);
  });
  Object.entries(by).forEach(([room, ms]) => {
    const last = ms[ms.length - 1],
      dm = room.startsWith('dm:');
    deskShow({
      k: 'm|' + room + '|' + last.id,
      title: dm ? `💌 ${nameOf(last.created_by)}` : `💬 ${roomName(room)}`,
      body: (dm ? '' : nameOf(last.created_by) + ': ') + msgPreview(last) + (ms.length > 1 ? ` 외 ${ms.length - 1}건` : ''),
      data: { url: './#chat', room },
    });
  });
}
function deskNotifyCheck() {
  if (!window.giaDesktop || !S.me || !('Notification' in window) || VFAM) return;
  const P = prefs(),
    kindOf = t =>
      /^log-/.test(t)
        ? 'log'
        : /^(post|album)-/.test(t)
          ? 'post'
          : /^cmt-/.test(t)
            ? 'cmt'
            : /^cal-/.test(t)
              ? 'cal'
              : t === 'today'
                ? 'feed'
                : t === 'album'
                  ? 'story'
                  : t === 'news'
                    ? 'news'
                    : '';
  const list = appNotis()
    .filter(n => n.data.inv)
    .map(n => ({ ...n, pk: 'msg', k: (n.data.inv || '') + '|' + n.data.room + '|' + n.timestamp })); /* 대화 메시지는 deskMsgNotify 가 따로 알림 */
  (S.overview || [])
    .filter(o => o.family_id !== ACTIVE_FAM && o.unread > 0 && o.last_by !== S.me.user_id)
    .forEach(o =>
      list.push({
        k: o.family_id + '|' + o.room + '|' + o.last_id,
        pk: 'msg',
        title: `💬 ${o.room_name || '대화방'} · ${o.space_name || '가족'}네`,
        body: o.last_body || kindPrev(o.last_kind) || '새 메시지',
        data: { xfam: o.family_id, room: o.room, space: o.space_name },
      }),
    );
  notiItems().forEach(n => list.push({ ...n, pk: kindOf(n.data.target || ''), k: 'n' + n.nid })); /* 새 게시물·댓글·기록·일정 (서버 알림함) */
  if (_deskSeen === null) {
    _deskSeen = new Set(list.map(n => n.k));
    return;
  } // 처음 켰을 때 쌓여 있던 건 알리지 않음
  list.forEach(n => {
    if (_deskSeen.has(n.k)) return;
    _deskSeen.add(n.k);
    if (document.hasFocus()) return; // 보고 있는 중이면 생략
    if (n.pk === 'log' && n.data.fam && !(S.spaces || []).some(s => s.family_id === n.data.fam && s.is_parent)) n.pk = 'log_kin';
    if (n.pk && P[n.pk] === false) return; // 알림 설정에서 끈 종류
    deskShow(n);
  });
}
function pushSupported() {
  return !window.giaDesktop && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function subscribePush(ask) {
  if (!pushSupported()) return 'unsupported';
  let perm = Notification.permission;
  if (perm === 'default' && ask) perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(VAPID_PUBLIC) });
  const j = sub.toJSON();
  const pf = pushPrefs();
  // 이 기기를 다른 계정·가족에서 쓰던 기록이 있어도 지금 로그인한 사람 것으로 넘겨받음 (예전엔 403으로 실패)
  const { error } = await DB.rpc.savePushSub({ p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_prefs: pf });
  if (error) throw new Error('서버 저장 실패 (' + error.message + ')');
  LS.set('jia_push', true);
  LS.set('jia_noti', true);
  return 'granted';
}
async function unsubscribePush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await DB.pushSubscriptions.deleteByEndpoint(sub.endpoint);
      await sub.unsubscribe();
    }
  } catch {}
  LS.set('jia_push', false);
}
async function pushActive() {
  try {
    if (isNative()) {
      const PN = Cap.Plugins && Cap.Plugins.PushNotifications;
      if (!PN) return false;
      const perm = await PN.checkPermissions();
      return perm.receive === 'granted';
    }
    return pushSupported() && Notification.permission === 'granted' && !!(await (await navigator.serviceWorker.ready).pushManager.getSubscription());
  } catch {
    return false;
  }
}
// [선택] 나모(AI) 이용 동의: 자유롭게 대화하기 + 일정·기록을 읽고 답하기. 가입할 때(또는 나모를 처음 열 때) 한 번만 묻고, 대화 중에는 묻지 않음
async function aiAgree(on) {
  try {
    let r = await DB.rpc.aiConsent({ p_on: !!on });
    if (on && !r.error) r = await DB.rpc.aiConsentData({ p_on: true });
    if (r.error || !r.data) return null;
    if (typeof AI !== 'undefined') AI.consent = r.data;
    return r.data;
  } catch (_) {
    return null;
  }
}
/* 약관·광고 동의: 기록이 없으면(초대로 들어온 사람·예전 가입자) 한 번 받는 창. 필수 동의 전엔 닫을 수 없음 */
async function checkConsents() {
  if (!S.me || isGod()) return;
  try {
    const { data } = await DB.rpc.myConsents();
    S.consents = data || {};
  } catch (_) {
    return;
  }
  if (S.consents.terms_at) return;
  openConsentSheet();
}
function openConsentSheet() {
  S._modalLock = true; // 필수 동의 전엔 바깥 누르기·뒤로가기로 안 닫힘
  openReactSheet(
    'consent',
    { key: 'cs' },
    {
      legal: doc => {
        S._modalLock = false;
        S._afterModal = openConsentSheet;
        openLegal(doc);
      }, // 약관 보고 닫으면 동의 창으로 돌아옴
      save: async v => {
        try {
          const { data, error } = await DB.rpc.setConsents({ p_terms: true, p_privacy: true, p_marketing: !!v.agAd });
          if (error) throw error;
          S.consents = data;
          S._modalLock = false;
          if (v.agAd) setPref('news', true).catch(() => {});
          closeModal();
          toast('동의했어요');
          return null;
        } catch (e) {
          return '저장하지 못했어요. 다시 시도해주세요.';
        }
      },
    },
  );
}
// 광고성 정보 받기(선택) 켜기/끄기 — 계정 단위(모든 휴대폰). 켜면 이 휴대폰의 '소식·이벤트 알림'도 켬
async function setMarketing(on) {
  const { data, error } = await DB.rpc.setConsents({ p_marketing: !!on });
  if (error) {
    toast('바꾸지 못했어요');
    return null;
  }
  S.consents = data;
  if (on) await setPref('news', true).catch(() => {});
  toast(on ? `광고성 정보 받기에 동의했어요 (${fmtDate(dkey(new Date()))})` : '광고성 정보 받기를 껐어요');
  return data;
}
async function openNotiSettings() {
  const native = isNative();
  const desk = !!window.giaDesktop; /* PC 앱: 켜져 있는 동안 Windows 알림 — 종류별로 켜고 끌 수 있음 */
  const active = desk || (await pushActive()),
    p = prefs();
  const supported = desk || native || pushSupported();
  let blocked = false;
  if (native) {
    try {
      const PN = Cap.Plugins && Cap.Plugins.PushNotifications;
      const perm = PN ? await PN.checkPermissions() : null;
      blocked = !!(perm && perm.receive === 'denied');
    } catch {}
  } else {
    blocked = pushSupported() && Notification.permission === 'denied';
  }
  const iosWeb = isIOS() && !isStandalone() && !native;
  {
    const sp = S.spaces || [],
      own = isParent() || sp.some(s => s.is_parent),
      kin = (!isParent() && (S.me.chon ?? 99) < 99) || sp.some(s => !s.is_parent && (s.chon ?? 99) < 99); // 내 아기 / 가족·친척으로 들어간 집
    const rows = PREF_UI.filter(x => (x[0] === 'log' ? own : x[0] === 'log_kin' ? kin : x[0] !== 'feed' || isParent())).map(([k, ic, t, d]) => ({
      k,
      ic,
      t,
      d: d(),
      checked: !!(active && p[k]),
    }));
    return openReactSheet(
      'notiSettings',
      {
        key: 'ns' + Date.now(),
        msg: desk ? 'desk' : !supported ? (iosWeb ? 'iosWeb' : 'unsupported') : blocked ? 'blocked' : active ? 'active' : 'off',
        rows,
        disabled: !supported || blocked,
        active,
        ad: {
          on: !!(S.consents && S.consents.marketing),
          at: S.consents && S.consents.marketing_at ? fmtDate(dkey(new Date(S.consents.marketing_at))) : '',
        },
      },
      {
        ad: v => setMarketing(v),
        toggle: async (k, v) => {
          const ok = await setPref(k, v);
          if (!ok) toast('알림이 허용되지 않았어요');
          else {
            toast(`${PREF_UI.find(x => x[0] === k)[2]} ${v ? '켬' : '끔'}`);
            if (!active) openNotiSettings();
          }
          renderBell();
          renderNoti();
          return ok;
        },
        allOff: async () => {
          await unsubscribePush();
          closeModal();
          toast('이 휴대폰 알림을 껐어요');
          renderBell();
          renderNoti();
        },
      },
    );
  }
}
// 앱 안의 안읽은 메시지를 알림함에 표시 (읽음 상태에 연동 → 읽으면 자동으로 사라짐)
function appNotis() {
  const out = [];
  if (!S.me || !Array.isArray(S.allMsgs)) return out;
  const rooms = {};
  S.allMsgs.forEach(m => {
    if (isMineMsg(m) || !visibleMsg(m) || isBlockedUid(m.created_by)) return;
    const room = m.room || 'family';
    if (m.id <= myLastRead(room)) return;
    (rooms[room] ||= []).push(m);
  });
  Object.entries(rooms).forEach(([room, msgs]) => {
    msgs.sort((a, b) => a.id - b.id);
    const last = msgs[msgs.length - 1];
    out.push({
      title: `💬 ${roomName(room)}`,
      body: `${nameOf(last.created_by)}: ${msgPreview(last)}` + (msgs.length > 1 ? ` 외 ${msgs.length - 1}건` : ''),
      timestamp: new Date(last.created_at).getTime(),
      data: { url: './#chat', room },
      _app: true,
      close() {},
    });
  });
  (S.roomInv || []).forEach(v =>
    out.push({
      title: `💌 ${v.by_name || '가족'}님의 대화방 초대`,
      body: `'${v.room_name || '단체 대화방'}' · ${v.space_name || '가족'}네 스페이스`,
      timestamp: v.created_at ? new Date(v.created_at).getTime() : Date.now(),
      data: { url: './#chat', inv: v.family_id, room: v.room },
      _app: true,
      close() {},
    }),
  ); /* 다른 스페이스에서 온 초대 */
  return out;
}
// 벨 아이콘 → 알림함 (안읽은 메시지 + 상태표시줄 알림, 읽으면 사라짐)
async function openNotiInbox() {
  let notis = [...appNotis(), ...notiItems()].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  const timeTxt = ts => {
    if (!ts) return '';
    const m = (Date.now() - ts) / 6e4;
    return m < 1 ? '방금' : m < 60 ? `${Math.floor(m)}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`;
  };
  const clearOne = n => {
    if (n._app && n.data && n.data.room) markRoomRead(n.data.room);
    else if (n.nid != null) readOneNoti(n.nid);
  };
  return openReactSheet(
    'notiInbox',
    {
      key: 'ni' + Date.now(),
      items: notis.map(n => ({ title: n.title || '알림', body: n.body || '', time: n.timestamp ? timeTxt(n.timestamp) : '' })),
    },
    {
      settings: () => {
        closeModal();
        openNotiSettings();
      },
      clearAll: () => {
        notis.forEach(n => {
          if (n._app && n.data && n.data.room) markRoomRead(n.data.room);
        });
        clearAllSections();
        renderBell();
        closeModal();
      },
      clearOne: i => {
        const n = notis[i];
        if (n) clearOne(n);
        renderBell();
      },
      open: i => {
        const n = notis[i];
        if (!n) return;
        const dt = n.data || {};
        clearOne(n);
        closeModal();
        renderBell();
        navTarget({ tab: String(dt.url || '').split('#')[1] || '', room: dt.room || '', target: dt.target || '', inv: dt.inv, fam: dt.fam || '' });
      },
    },
  );
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

function isNative() {
  return !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
}

// 설치한 앱(구운 것)의 번호. 라디오 부품이 없으면 옛 앱 → 설정에서 업데이트하라고 알려 줌
async function appBuild() {
  try {
    const i = await Cap.Plugins.App.getInfo();
    return { build: `${i.version} (${i.build})`, ios: isIOS(), old: !!(Cap.isPluginAvailable && !Cap.isPluginAvailable('GiaRadio')) };
  } catch (_) {
    return {};
  }
}

function nativePlatform() {
  return isNative() && Cap.getPlatform ? Cap.getPlatform() : null;
}

async function initNativePush() {
  if (!isNative() || _nativePushInit || !S.me) return;
  const PN = Cap.Plugins && Cap.Plugins.PushNotifications;
  if (!PN) return;
  _nativePushInit = true;
  try {
    let perm = await PN.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await PN.requestPermissions();
    if (perm.receive !== 'granted') {
      _nativePushInit = false;
      return;
    }
    PN.addListener('registration', async tok => {
      _pushRegistered = true;
      if (_clearAfterReg) {
        _clearAfterReg = false;
        clearNativeBadge();
      }
      try {
        const pf = pushPrefs();
        const { error: se } = await DB.rpc.savePushSub({
          p_endpoint: 'native:' + tok.value,
          p_native_token: tok.value,
          p_platform: nativePlatform(),
          p_prefs: pf,
        });
        if (se) throw se;
        LS.set('jia_push', true);
        renderBell && renderBell();
      } catch (e) {
        console.warn('native token save', e);
        window.giaLogError && giaLogError('push', '푸시 토큰 저장 실패: ' + ((e && e.message) || e), e && e.stack, nativePlatform());
      }
    });
    PN.addListener('registrationError', e => {
      console.warn('push reg error', e);
      window.giaLogError && giaLogError('push', '푸시 등록 실패: ' + ((e && (e.error || e.message)) || JSON.stringify(e)), '', nativePlatform());
      _nativePushInit = false;
    });
    PN.addListener('pushNotificationActionPerformed', a => {
      const d = (a && a.notification && a.notification.data) || {};
      try {
        navTarget({ tab: String(d.url || '').split('#')[1] || '', room: d.room || '', target: d.target || '', fam: d.fam || '' });
      } catch (e) {}
    });
    await PN.register();
  } catch (e) {
    console.warn('initNativePush', e);
    window.giaLogError && giaLogError('push', '푸시 준비 실패: ' + ((e && e.message) || e), e && e.stack, nativePlatform());
    _nativePushInit = false;
  }
}

// 로그인 직후: 알림 켜기 안내
function maybeAskPush() {
  if (!S.me) return;
  if (isNative()) {
    initNativePush();
    return;
  } // 네이티브 앱은 OS 푸시 사용
  if (pushSupported() && Notification.permission === 'granted') {
    if (LS.get('jia_push', true) !== false)
      subscribePush(false)
        .then(renderBell)
        .catch(e => console.warn(e));
    return;
  }
  if (pushSupported() && Notification.permission === 'denied') return;
  if (window.giaDesktop) return; /* PC 앱: Windows 알림으로 바로 감 (따로 켤 것 없음) */
  // 예전에 알림을 켰던 기기(재설치 등)는 '나중에'를 눌렀어도 다시 물어봄
  const later = LS.get('jia_push_later', 0);
  if (Date.now() - later < 3 * 864e5 && !LS.get('jia_push', false)) return;
  const iosWeb = isIOS() && !isStandalone();
  return openReactSheet(
    'pushAsk',
    { key: 'pa', iosWeb, supported: pushSupported() },
    {
      later: () => {
        LS.set('jia_push_later', Date.now());
        closeModal();
      },
      on: async () => {
        let r;
        try {
          r = await subscribePush(true);
        } catch (err) {
          r = 'error';
          toast('알림 켜기 실패: ' + (err.message || err), 5000);
        }
        closeModal();
        toast(
          r === 'granted' ? '🔔 알림을 켰어요 · 종류별 설정은 위쪽 종 아이콘에서' : '알림이 허용되지 않았어요. 위쪽 종 아이콘에서 다시 켤 수 있어요',
        );
        renderBell();
        renderNoti();
        if (r !== 'granted') LS.set('jia_push_later', Date.now());
      },
    },
  );
}
async function clearNotis(match) {
  try {
    if (!('serviceWorker' in navigator)) return;
    const reg = await navigator.serviceWorker.ready;
    (await reg.getNotifications()).forEach(n => {
      if (!match || match(n.tag || '')) n.close();
    });
    const left = (await reg.getNotifications()).length;
    if (navigator.setAppBadge) left ? navigator.setAppBadge(left) : navigator.clearAppBadge();
  } catch {}
}
function clearSeenNotis() {
  if (document.visibilityState !== 'visible' || !S.me) return;
  const desk = matchMedia('(min-width:901px)').matches;
  clearNotis(t => TAB_TAGS[S.tab]?.(t) || (desk && TAB_TAGS.chat(t)));
  clearNativeBadge();
}
// 홈 아이콘 뱃지(네이티브 푸시 누적) 비우기 — 앱을 보고 있으면 전달된 알림/뱃지 제거해 인앱 상태와 일치시킴
function clearNativeBadge() {
  try {
    if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
  } catch (_) {}
  try {
    if (!isNative()) return;
    const PN = Cap.Plugins && Cap.Plugins.PushNotifications;
    if (!PN || !PN.removeAllDeliveredNotifications) return;
    if (!_pushRegistered) {
      _clearAfterReg = true;
      return;
    } // iOS는 푸시 등록이 끝나야 지울 수 있음 → 등록 직후에 지움
    Promise.resolve(PN.removeAllDeliveredNotifications()).catch(() => {});
  } catch (_) {}
}
// 지금 이 푸시(채팅방)를 보고 있어서 알림을 안 띄워도 되는지
function suppressPush(pd) {
  if (document.visibilityState !== 'visible' || !started) return false;
  const room = pd && pd.room;
  if (!room) return false; // 채팅 알림만 억제
  if (pd.fam && pd.fam !== (VFAM || ACTIVE_FAM)) return false; // 이름만 같은 다른 스페이스의 방
  return S.tab === 'chat' && S.chatView === 'room' && (S.room || 'family') === room;
}
