/* ===== 홈 화면 위젯 =====
   위젯은 새 앱(안드로이드·아이폰)에만 들어 있는 부품(GiaWidget)이 그림. 여기서는 그 부품에 '누구의 어떤 아기를 보여줄지'만 알려줌.
   - 부품이 없는 앱(옛 버전·PC·웹)에서는 아무 일도 하지 않음
   - 위젯은 로그인 정보가 아니라 이 기기용 열쇠(서버 widget_token_issue)로 기록을 읽고 남김 → 나가기·탈퇴 때 버림
   - 설정은 기기마다: gia_wg = { uid, fam, baby, tok, quick } */
function wgPlugin() {
  if (wgPlugin.off) return null; // 부품은 있지만 이 휴대폰에서는 못 씀(아이폰 iOS 16 이하)
  try {
    const C = window.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null;
    if (C.isPluginAvailable && !C.isPluginAvailable('GiaWidget')) return null;
    return (C.Plugins && C.Plugins.GiaWidget) || null;
  } catch (_) {
    return null;
  }
}
const wgCfg = () => LS.get('gia_wg', null) || {};
const wgSave = c => LS.set('gia_wg', c);
function wgRole() {
  const me = S.me || {};
  return isParent() ? 'parent' : (me.chon ?? 99) <= 1 ? 'family' : (me.chon ?? 99) < 99 ? 'view' : 'none';
} // 부모: 전부 / 가족(1촌): 수유만 / 친척: 보기만 / 친구: 없음
async function wgStatus() {
  const P = wgPlugin();
  if (!P) return null;
  try {
    const s = await P.status();
    if (s.supported === false) {
      wgPlugin.off = true;
      return null;
    }
    return {
      placed: +s.placed || 0,
      canPin: !!s.canPin,
      ios: s.platform === 'ios',
      baby: s.baby || '',
      siri: !!s.siri,
      live: s.live == null ? null : +s.live,
      card: !!s.card,
      now: !!s.now,
    };
  } catch (_) {
    return null;
  }
}
// 위젯에 지금 설정을 알려줌. setup=true: 위젯을 아직 안 붙였어도 미리 준비(추가 버튼을 눌렀을 때)
// 위젯에서 이름을 눌러 아기를 바꿨으면 앱의 설정도 그 아기로 (앱을 켰을 때 위젯이 예전 아기로 돌아가지 않게)
async function wgPull() {
  const c = wgCfg();
  if (!c.tok || c.fam !== ACTIVE_FAM) return;
  const st = await wgStatus();
  if (st && st.baby && st.baby !== c.baby && S.babies.some(b => b.id === st.baby)) wgSave({ ...wgCfg(), baby: st.baby });
}
async function wgSync(setup, mine) {
  // mine: 앱 설정에서 방금 고른 아기가 우선
  const P = wgPlugin();
  if (!P || !S.me || wgSync.busy) return false;
  wgSync.busy = true;
  try {
    if (!mine) await wgPull();
    let c = wgCfg();
    if (c.uid && c.uid !== S.me.user_id) {
      try {
        await P.clear();
      } catch (_) {}
      c = {};
      wgSave(c);
    } // 다른 사람이 들어옴 → 앞사람 것은 비움
    if (c.fam && c.fam !== ACTIVE_FAM && !setup) return false; // 위젯은 다른 가족 것을 보여주는 중 → 건드리지 않음
    const role = wgRole();
    if (role === 'none') {
      if (c.fam === ACTIVE_FAM) await wgClear();
      return false;
    }
    if (!c.tok || c.fam !== ACTIVE_FAM) {
      const st = await wgStatus();
      if (!setup && !(st && (st.placed > 0 || ((st.siri || st.card) && role === 'parent')))) return false; // 위젯도 시리 기록도 수유 중 잠금화면 카드(안드로이드)도 안 쓰면 열쇠도 안 만듦
      if (!setup && !isParent() && (S.spaces || []).some(s => s.is_parent)) return false; // 내 가족이 따로 있으면 그쪽에서 열었을 때 잡음
      if (c.tok) fire(DB.rpc.widgetTokenRevoke({ p_token: c.tok }), 'wg_revoke');
      const { data, error } = await DB.rpc.widgetTokenIssue({ p_platform: st && st.ios ? 'ios' : 'android' });
      if (error || !data) {
        if (setup) toast('위젯을 준비하지 못했어요. 잠시 뒤 다시 해 주세요');
        return false;
      }
      c = { uid: S.me.user_id, fam: ACTIVE_FAM, tok: data, baby: S.babyId || null, quick: c.fam === ACTIVE_FAM ? c.quick : null };
    }
    if (!c.baby || !S.babies.some(b => b.id === c.baby)) c.baby = S.babyId || (S.babies[0] && S.babies[0].id) || null;
    wgSave(c);
    const b = S.babies.find(x => x.id === c.baby) || {};
    await P.configure({
      url: SUPABASE_URL,
      key: SUPABASE_ANON_KEY,
      token: c.tok,
      baby: c.baby || '',
      quick: wgQuick(c),
      name: b.baby_first || b.baby_name || '',
      boy: b.baby_gender === 'M',
    });
    return true;
  } catch (e) {
    console.warn('widget sync', e);
    return false;
  } finally {
    wgSync.busy = false;
  }
}
// 바로 기록하기: 엄마·아빠는 처음부터 켜짐, 다른 가족은 꺼짐(직접 켜야 함). 친척은 기록 권한이 없어 늘 꺼짐
function wgQuick(c) {
  const role = wgRole();
  if (role !== 'parent' && role !== 'family') return false;
  return c.quick == null ? role === 'parent' : !!c.quick;
}
async function wgClear() {
  const P = wgPlugin(),
    c = wgCfg();
  if (c.tok) {
    try {
      await DB.rpc.widgetTokenRevoke({ p_token: c.tok });
    } catch (_) {}
  }
  try {
    localStorage.removeItem('gia_wg');
  } catch (_) {}
  if (P) {
    try {
      await P.clear();
    } catch (_) {}
  }
}
// 홈 화면에 붙이기: 안드로이드는 휴대폰이 "추가할까요?"를 물음. 아이폰(과 일부 안드로이드 홈 화면)은 직접 붙여야 해서 방법을 보여줌
async function wgAdd() {
  const P = wgPlugin();
  if (!P) return 'none';
  if (!(await wgSync(true))) return 'fail';
  const st = await wgStatus();
  if (st && st.canPin) {
    try {
      const r = await P.pin();
      if (r && r.ok) return 'asked';
    } catch (_) {}
  }
  return 'guide';
}
function wgRefresh() {
  const P = wgPlugin();
  if (P && wgCfg().tok) {
    try {
      P.refresh();
    } catch (_) {}
  }
} // 위젯이 서버에서 새로 받아 그림: 기록이 바뀔 때마다, 그리고 앱을 나갈 때
// 앱을 켰을 때: 설정 맞추기 + 위젯에서 방금 누른 기록을 바로 확정(앱에서 안 보이는 일이 없게) + 엄마·아빠에게 한 번만 안내
// 위젯의 마이크를 눌러 앱이 열림 → '말로 기록' 창을 바로 띄우고 듣기 시작. 위젯이 보여주는 가족·아기 기준으로 기록
let _wgGoAt = 0;
async function wgGo(go) {
  if (go !== 'voice' || Date.now() - _wgGoAt < 2500) return;
  _wgGoAt = Date.now(); // 같은 누름이 두 길로 와도 한 번만
  await wgPull();
  const c = wgCfg();
  if (c.fam && c.fam !== ACTIVE_FAM && (S.spaces || []).some(s => s.family_id === c.fam)) return navTarget({ fam: c.fam, target: 'voice' }); // 다른 스페이스를 보던 중 → 옮긴 뒤 이어서
  wgVoice();
}
function wgVoice() {
  if (VFAM) restoreVFAM();
  const c = wgCfg();
  if (c.fam === ACTIVE_FAM && c.baby && c.baby !== S.babyId && S.babies.some(b => b.id === c.baby)) selectBaby(c.baby);
  if (!isParent()) return toast('말로 기록은 엄마·아빠만 할 수 있어요');
  setTab('today');
  openVoiceLog({ mic: true });
}
async function wgLaunch() {
  const P = wgPlugin();
  if (!P || wgLaunch.on) return;
  wgLaunch.on = true;
  try {
    if (P.addListener) P.addListener('go', d => wgGo(d && d.go));
  } catch (_) {}
  try {
    if (P.launch) {
      const r = await P.launch();
      if (r && r.go) wgGo(r.go);
    }
  } catch (_) {} // 예전 앱 빌드에는 없음
}
async function wgBoot() {
  wgLaunch();
  if (!wgPlugin() || !(await wgStatus())) return;
  await wgSync();
  wgFlush();
  if (wgBoot.on) return;
  wgBoot.on = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) wgRefresh();
    else {
      wgSync();
      wgFlush();
    }
  });
  setTimeout(wgOffer, 6000);
}
async function wgFlush() {
  const c = wgCfg();
  if (!c.tok || c.fam !== ACTIVE_FAM) return;
  try {
    const { data } = await DB.rpc.widgetFlush();
    if (data > 0) logsChanged();
  } catch (_) {}
}
async function wgOffer() {
  if (!isParent() || !S.babies.length || LS.get('gia_wg_asked', false)) return;
  const st = await wgStatus();
  if (!st) return;
  if (st.placed > 0) return LS.set('gia_wg_asked', true);
  if (
    document.hidden ||
    document.querySelector('.ask') ||
    !(document.getElementById('modal') || { classList: { contains: () => true } }).classList.contains('hidden') ||
    S.chatView === 'room'
  )
    return; // 다른 창이 떠 있으면 다음에
  LS.set('gia_wg_asked', true);
  if (
    await ask('홈 화면에서 바로 기록해 보세요\n앱을 안 열어도 수유·수면·기저귀를 남길 수 있어요.', {
      ok: st.ios ? '넣는 방법 보기' : '위젯 추가',
      no: '나중에',
    })
  )
    settingsNav('widget', 'add');
}
