/* 앱 업데이트 확인·설정 화면 */

function otaNum(s) {
  return parseInt(String(s).replace(/[^0-9]/g, ''), 10) || 0;
}

async function checkOTA(manual) {
  try {
    if (!isNative()) return { ok: false, reason: 'web' };
    const CU = (Cap && Cap.Plugins && Cap.Plugins.CapacitorUpdater) || window.CapacitorUpdater;
    if (!CU) return { ok: false, reason: 'no-plugin' };
    try {
      await CU.notifyAppReady();
    } catch (_) {}
    const r = await fetch(OTA_MANIFEST + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return { ok: false, reason: 'fetch' };
    const m = await r.json(); // { version, url }
    if (!m || !m.version || !m.url) return { ok: false, reason: 'manifest' };
    // 실행 중 번들의 버전 = APP_VERSION (OTA가 index.html째 교체하므로 항상 최신 반영)
    const cur = otaNum(APP_VERSION);
    if (otaNum(m.version) <= cur) return { ok: true, updated: false, cur }; // 이미 최신
    // @capgo가 버전 문자열을 semver로 검증할 수 있어 숫자 기반 semver로 넘김
    const dlOpts = { url: m.url, version: '0.0.' + otaNum(m.version) };
    if (m.checksum) dlOpts.checksum = m.checksum; // @capgo v6+는 zip SHA-256 체크섬 필수 (없으면 "Failed to download")
    const bundle = await CU.download(dlOpts);
    if (bundle && (bundle.id || bundle.version)) {
      await CU.set(bundle);
      return { ok: true, updated: true };
    } // set()이 적용+리로드
    return { ok: false, reason: 'download' };
  } catch (e) {
    try {
      console.warn('OTA', e);
    } catch (_) {}
    return { ok: false, reason: (e && e.message) || 'error' };
  }
}

// 현재 활성 서비스워커의 버전을 물어봄 (설정 진단용)
function getSwVersion() {
  return new Promise(resolve => {
    const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!sw) return resolve(null);
    let done = false;
    const fin = v => {
      if (!done) {
        done = true;
        resolve(v);
      }
    };
    try {
      const ch = new MessageChannel();
      ch.port1.onmessage = e => fin(e.data && e.data.swVersion);
      sw.postMessage('version', [ch.port2]);
    } catch (_) {
      return fin(null);
    }
    setTimeout(() => fin(null), 1200);
  });
}

async function openSettings() {
  settingsNav('menu');
}
/* ===== React 설정 시트 (web-react/src/Settings.jsx) — 화면 데이터 + 기존 동작을 actions로 ===== */
async function reactSettings(page, arg) {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isNativeApp = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
  const standalone = isNativeApp || matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const parent = isParent();
  const nav = (p, a) => settingsNav(p, a);
  // 엄마·아빠는 '엄마' / '아빠'로 따로 고름 (값 '0m' / '0d'). 내가 아빠면 엄마가 먼저 나옴
  const _pk =
    S.me && S.me.parent_kind === 'mom'
      ? [
          ['0d', '👨 아빠 (배우자 · 관리자)'],
          ['0m', '👩 엄마 (배우자 · 관리자)'],
        ]
      : [
          ['0m', '👩 엄마 (배우자 · 관리자)'],
          ['0d', '👨 아빠 (배우자 · 관리자)'],
        ];
  const chonOptsM = CHON_ASSIGN.flatMap(c => (c === 0 ? _pk.map(([v, t]) => ({ v, t })) : [{ v: String(c), t: CHON[c].n }]));
  const chonParse = v => {
    const s = String(v);
    return { chon: s[0] === '0' && s.length <= 2 ? 0 : +s, kind: s === '0m' ? 'mom' : s === '0d' ? 'dad' : null };
  };
  const sideOptsM = [
    { v: 'P', t: '👨 아빠쪽' },
    { v: 'M', t: '👩 엄마쪽' },
  ];
  const sideLabel = s => (s === 'M' ? '엄마쪽' : '아빠쪽');
  const A = { nav, back: () => nav('menu') };
  A.setBigText = on => {
    setBigText(on);
    return { bigText: bigTextLevel(), theme: themeNow() };
  };
  A.setTheme = t => {
    setTheme(t);
    return { bigText: bigTextLevel(), theme: themeNow() };
  };
  let m = { page: page || 'menu', key: (page || 'menu') + ':' + (arg || '') + ':' + Date.now(), bigText: bigTextLevel(), theme: themeNow() };
  if (m.page === 'babies') {
    Object.assign(m, {
      parent,
      canNewSpace: !(S.spaces || []).some(s => s.is_parent),
      babies: S.babies.map(b => ({
        id: b.id,
        avatar: babyAvatarFor(b),
        first: b.baby_first,
        viewing: b.id === S.babyId,
        sub:
          (b.baby_gender === 'M' ? '남아' : b.baby_gender === 'F' ? '여아' : '성별 미설정') +
          (b.baby_birth ? ' · ' + b.baby_birth : b.due_date ? ' · 예정일 ' + b.due_date : ' · 생일을 넣어 주세요'),
      })),
    });
    A.newSpace = () => {
      closeModal();
      startNewSpace();
    };
  } else if (m.page === 'baby') {
    const isNew = arg === 'new';
    const b = isNew
      ? { baby_first: '', baby_surname: '', baby_gender: null, baby_birth: '', baby_photo: '', feed_interval_min: 180 }
      : S.babies.find(x => x.id === arg) || currentBaby() || {};
    Object.assign(m, {
      isNew,
      canDelete: S.babies.length > 1,
      baby: {
        id: isNew ? null : b.id,
        gender: b.baby_gender || null,
        surname: b.baby_surname || '',
        first: b.baby_first || '',
        birth: b.baby_birth || '',
        due: b.baby_birth ? '' : b.due_date || '',
        interval: b.feed_alarm === false ? 0 : b.feed_interval_min || 180,
        photo: b.baby_photo || '',
        avatar: isNew ? babyAvatarURI(b.baby_gender) : babyAvatarFor(b),
      },
      defaultAvatar: { M: babyAvatarURI('M'), F: babyAvatarURI('F'), none: babyAvatarURI(null) },
      intervals: feedIntervals(),
    }); // 0 = 수유 알림 끄기(간격은 서버에 그대로 남음)
    A.back = () => {
      applyBabyTheme();
      nav('babies');
    };
    A.previewTheme = g => setBoy(g === 'M');
    A.uploadBabyPhoto = async (id, f) => {
      toast('사진 올리는 중...');
      try {
        const blob = await cropSquare(f, 400);
        const path = `${S.me.user_id}/baby/${crypto.randomUUID()}.jpg`;
        const { error } = await DB.storage.upload(path, blob);
        if (error) throw error;
        const { error: e2 } = await DB.rpc.updateBaby({ p_id: id, p_photo: path });
        if (e2) throw e2;
        await loadBabies();
        renderHeader();
        nav('baby', id);
        toast('사진을 바꿨어요');
      } catch (err) {
        toast('실패: ' + (err.message || err));
      }
    };
    A.resetBabyPhoto = async id => {
      if (!(await ask('기본 이미지로 바꿀까요?', { ok: '바꾸기' }))) return;
      const { error } = await DB.rpc.updateBaby({ p_id: id, p_photo: '' });
      if (error) return toast(error.message);
      await loadBabies();
      renderHeader();
      nav('baby', id);
      toast('기본 이미지로 바꿨어요');
    };
    A.saveBaby = async o => {
      const a = { p_first: o.first, p_surname: o.surname, p_gender: o.gender, p_birth: o.birth || null, p_feed_interval_min: o.interval };
      if (o.isNew) {
        const { data, error } = await DB.rpc.addBaby(a);
        if (error) return toast(error.message);
        if (o.due && data) {
          const r = await DB.rpc.setBabyDue({ p_id: data, p_due: o.due });
          if (r.error) toast('출산 예정일을 저장하지 못했어요. 아기 프로필에서 다시 넣어 주세요', 4000);
        }
        if (o.newFile && data) {
          try {
            const blob = await cropSquare(o.newFile, 400);
            const path = `${S.me.user_id}/baby/${crypto.randomUUID()}.jpg`;
            const { error: ue } = await DB.storage.upload(path, blob);
            if (ue) throw ue;
            const { error: be } = await DB.rpc.updateBaby({ p_id: data, p_photo: path });
            if (be) throw be;
          } catch (_) {
            toast('아기는 추가됐는데 사진을 올리지 못했어요. 아기 정보에서 다시 올려 주세요', 4500);
          }
        }
        await loadBabies();
        loadAllBabies();
        if (data) selectBaby(data);
        toast('아기를 추가했어요');
        nav('babies');
      } else {
        const { error } = await DB.rpc.updateBaby({ p_id: o.id, ...a });
        if (error) return toast(error.message);
        if (o.due) {
          const r = await DB.rpc.setBabyDue({ p_id: o.id, p_due: o.due });
          if (r.error) return toast('출산 예정일을 저장하지 못했어요. 다시 눌러 주세요');
        }
        await loadBabies();
        loadAllBabies();
        applyBabyTheme();
        renderHeader();
        renderAlbum();
        renderDay();
        renderFeedStatus();
        renderGuide();
        scheduleNotify();
        toast('저장했어요');
        nav('babies');
      }
    };
    A.deleteBaby = async (id, first) => {
      if (!(await ask(`${first} 아기를 삭제할까요?\n되돌릴 수 없어요.`, { ok: '삭제', bad: true }))) return;
      const { error } = await DB.rpc.deleteBaby({ p_id: id });
      if (error) return toast(error.message.includes('last_baby') ? '마지막 아기는 삭제할 수 없어요' : error.message);
      if (S.babyId === id) S.babyId = null;
      await loadBabies();
      loadAllBabies();
      applyBabyTheme();
      renderHeader();
      renderAlbum();
      toast('삭제했어요');
      nav('babies');
    };
    openReactSheet('settings', m, A);
    _modalThemeRestore = () => applyBabyTheme(); // 저장 안 하고 닫으면 실제 아기 테마로 원복
    return;
  } else if (m.page === 'invite') {
    Object.assign(m, {
      chonOpts: chonOptsM,
      sideOpts: sideOptsM,
      chonInfo: CHON_ASSIGN.map(c => ({ v: String(c), t: CHON[c].n, who: CHON[c].who, ex: CHON[c].ex })),
      canPick: isNative() || !!(navigator.contacts && navigator.contacts.select && window.ContactsManager),
    });
    A.pickContact = async () => {
      if (isNative()) {
        const r = await nativePickContact();
        if (!r) return null;
        let dn = r.phone;
        if (dn.startsWith('82')) dn = '0' + dn.slice(2);
        if (!dn && !r.name) toast('이 연락처에서 번호·이름을 읽지 못했어요', 4000);
        else toast('불러왔어요' + (r.name ? ` · ${r.name}` : '') + (dn ? ` · ${fmtPhone(dn)}` : ''));
        return { phone: dn ? fmtPhone(dn) : '', name: r.name || '' };
      }
      let sel;
      try {
        sel = await navigator.contacts.select(['name', 'tel'], { multiple: false });
      } catch (err) {
        toast('연락처 불러오기 실패: ' + (err && err.message ? err.message : err), 5000);
        return null;
      }
      if (!Array.isArray(sel) || !sel.length) {
        toast('연락처를 가져오지 못했어요. 홈 화면에 설치한 앱에서 다시 시도해 주세요 (미리보기 창·일부 브라우저는 미지원)', 5000);
        return null;
      }
      const c = sel[0] || {},
        tels = Array.isArray(c.tel) ? c.tel : c.tel ? [c.tel] : [],
        names = Array.isArray(c.name) ? c.name : c.name ? [c.name] : [];
      const rawTel = tels.find(t => digits(t).length >= 9) || tels[0] || '';
      let d = digits(rawTel);
      if (d.startsWith('82')) d = '0' + d.slice(2);
      const cname = names.find(x => x && String(x).trim());
      if (!d && !cname) toast('이 연락처에서 번호·이름을 읽지 못했어요 (' + (tels.length ? '번호 형식 문제' : '공유 항목 없음') + ')', 5000);
      else toast('불러왔어요' + (cname ? ` · ${String(cname).trim()}` : '') + (d ? ` · ${fmtPhone(d)}` : ''));
      return { phone: d ? fmtPhone(d) : '', name: cname ? String(cname).trim() : '' };
    };
    A.addInvite = async (phoneIn, label, chonV, side) => {
      const phone = digits(phoneIn);
      if (!/^01\d{8,9}$/.test(phone)) {
        toast('휴대폰 번호를 확인해주세요');
        return false;
      }
      const { chon, kind } = chonParse(chonV);
      if (chon === 0) side = 'B';
      if (phone === S.me.phone) {
        toast('내 번호예요. 이미 들어와 있어요');
        return false;
      }
      const had = personByPhone(phone); // 이미 들어와 있는 사람을 다시 넣으면 관계가 바뀜 → 먼저 물어봄
      if (
        had &&
        !(await ask(`${had.nickname || '이 번호'}님은 이미 들어와 있어요.\n관계를 '${chon === 0 ? '부모' : CHON[chon].n}'(으)로 바꿀까요?`, {
          ok: '바꾸기',
        }))
      )
        return false;
      const { error } = await DB.invites.upsert({
        phone,
        label,
        chon,
        side,
        role: chon === 0 ? 'parent' : 'family',
        parent_kind: chon === 0 ? kind : null,
      });
      if (error) {
        toast(error.message);
        return false;
      }
      setTimeout(() => shareInvite(phone), 0);
      return true;
    };
    A.loadInvites = async () => {
      const { data } = await DB.invites.select();
      const list = (data || [])
        .slice()
        .sort(
          (a, b) =>
            (b.phone === S.me.phone) - (a.phone === S.me.phone) ||
            (b.role === 'parent') - (a.role === 'parent') ||
            String(a.created_at || '').localeCompare(String(b.created_at || '')),
        );
      const joined = {};
      Object.values(S.members).forEach(mm => {
        joined[mm.phone] = mm.nickname || '입장함';
      });
      return list.map(i => ({
        phone: i.phone,
        self: i.phone === S.me.phone,
        label: i.label || '',
        title: i.label || joined[i.phone] || '이름 없음',
        parent: i.role === 'parent',
        phoneText: fmtPhone(i.phone),
        joined: joined[i.phone] || '',
        chon: i.chon,
        side: i.side || 'B',
        kind: i.parent_kind || (personByPhone(i.phone) || {}).parent_kind || null,
        chonName: CHON[i.chon] ? CHON[i.chon].n : '',
      }));
    };
    A.inviteLabel = async (phone, label) => {
      const { error } = await DB.invites.updateByPhone({ label }, phone);
      if (error) toast(error.message);
    };
    A.inviteScope = async (phone, chonV, side) => {
      const { chon, kind } = chonParse(chonV);
      side = chon === 0 ? 'B' : side || 'B';
      const { error } = await DB.rpc.setMemberScope({ p_phone: phone, p_chon: chon, p_side: side });
      if (error) return toast(error.message);
      if (chon === 0 && kind) {
        const r = await DB.rpc.setMemberKind({ p_phone: phone, p_kind: kind });
        if (r.error) return toast(r.error.message);
      }
      await loadMembers();
      renderPeople();
      renderChatAll?.();
      toast(`${chon === 0 && kind ? (kind === 'mom' ? '엄마' : '아빠') : CHON[chon].n}${chon === 0 ? '' : ' · ' + sideShort(side)}(으)로 바꿨어요`);
    };
    A.shareInvite = phone => shareInvite(phone);
    A.deleteInvite = async phone => {
      const mem = Object.values(S.members).find(mm => mm.phone === phone),
        nm = (mem && mem.nickname) || '이 사람';
      if (
        !(await ask(
          mem
            ? `${nm}님을 가족 앨범에서 내보낼까요?\n더 이상 이 가족의 사진·기록·대화에 접근할 수 없어요.\n(이미 올린 콘텐츠는 남아요)`
            : '이 초대를 삭제할까요?',
          { ok: mem ? '내보내기' : '삭제', bad: true },
        ))
      )
        return false;
      const { error } = await DB.invites.deleteByPhone(phone);
      if (error) {
        toast('실패: ' + error.message);
        return false;
      }
      await loadMembers();
      renderPeople();
      toast(mem ? `${nm}님을 내보냈어요` : '초대를 삭제했어요');
      return true;
    };
  } else if (m.page === 'invitecode') {
    m.sideOpts = sideOptsM;
    const msg = c =>
      `우리 아기 가족 앨범 "Gia"에 초대할게요! 👶\n\n① 앱 받기 (내 폰에 맞는 스토어로 열려요)\n${WEB_ORIGIN}/join?c=${c}\n\n② 번호 인증 후 '가족 초대코드' 칸에 아래 코드 입력\n${c}`;
    A.loadCodes = async () => {
      const { data } = await DB.rpc.listInviteCodes();
      const list = Array.isArray(data) ? data : [];
      return list.map(c => ({
        code: c.code,
        sub: `${CHON[c.chon] ? CHON[c.chon].n : '친구'}${c.chon === 0 ? '' : ' · ' + sideLabel(c.side)}${c.label ? ' · ' + c.label : ''}`,
      }));
    };
    A.issueCode = async (chon, side, label) => {
      const { data, error } = await DB.rpc.issueInviteCode({ p_chon: chon, p_side: side, p_label: label });
      if (error) {
        toast('발급 실패: ' + error.message);
        return false;
      }
      try {
        if (data && data.code) await navigator.clipboard.writeText(data.code);
      } catch (_) {}
      toast(`코드 ${data && data.code ? data.code : ''} 발급·복사됨 (${CHON[chon].n} · ${sideLabel(side)})`, 3500);
      return true;
    };
    A.copyCode = async code => {
      try {
        await navigator.clipboard.writeText(code);
        toast('코드를 복사했어요');
      } catch (_) {
        toast(code);
      }
    };
    A.shareCode = async code => {
      try {
        if (navigator.share || isNative()) await nativeShare({ text: msg(code) });
        else {
          await navigator.clipboard.writeText(msg(code));
          toast('초대 문구를 복사했어요');
        }
      } catch (_) {}
    };
    A.revokeCode = async code => {
      if (!(await ask('이 코드를 삭제할까요?\n이 코드로는 더 못 들어와요.', { ok: '삭제', bad: true }))) return false;
      const { error } = await DB.rpc.revokeInviteCode({ p_code: code });
      if (error) {
        toast('실패: ' + error.message);
        return false;
      }
      return true;
    };
  } else if (m.page === 'broadcast') {
    A.sendBroadcast = async (title, body, url) => {
      if (!(await ask(`전체 사용자에게 공지를 보낼까요?\n\n[${title}]\n${body}`, { ok: '보내기' }))) return null;
      try {
        const { error } = await DB.rpc.sendBroadcast({ p_title: title, p_body: body || null, p_url: url || './' });
        if (error) throw error;
        toast('공지를 보냈어요 📢', 3000);
        nav('menu');
        return {};
      } catch (err) {
        const msg = String(err.message || err);
        return { error: msg.includes('not_admin') ? '관리자만 보낼 수 있어요.' : '발송 실패: ' + msg };
      }
    };
  } else if (m.page === 'blocks') {
    A.loadBlocks = async () => {
      await loadBlocks();
      return [...(S.blocked || [])].map(ph => {
        const mm = personByPhone(ph);
        return { phone: ph, name: mm?.nickname || fmtPhone(ph), phoneText: fmtPhone(ph) };
      });
    };
    A.unblock = async ph => {
      try {
        const { error } = await DB.rpc.unblockUser({ p_phone: ph });
        if (error) throw error;
        S.blocked.delete(ph);
      } catch (e) {
        toast('실패: ' + (e.message || e));
      }
      try {
        renderAlbum();
        renderChatAll();
      } catch (_) {}
    };
  } else if (m.page === 'widget') {
    await wgPull();
    const st = await wgStatus(),
      c = wgCfg(),
      here = !c.fam || c.fam === ACTIVE_FAM,
      sp = (S.spaces || []).find(s => s.family_id === c.fam),
      b0 = S.babies.find(b => b.id === ((here && c.baby) || S.babyId)) || {};
    Object.assign(m, {
      ios: !!(st && st.ios),
      siri: !!(st && st.siri),
      live: st && isParent() ? st.live : null,
      card: !!(st && st.card && isParent()),
      row: !!(st && st.ios && fileDirect()),
      now: !!(st && st.now),
      placed: st ? st.placed : 0,
      role: wgRole(),
      here,
      otherName: here ? '' : `${(sp && sp.baby_name) || '다른 가족'}네`,
      quick: here ? wgQuick(c) : false,
      name: b0.baby_first || b0.baby_name || '아기',
      auto: arg === 'add',
      baby: b0.id || '',
      babies: S.babies.length > 1 ? S.babies.map(b => ({ v: b.id, t: b.baby_first || b.baby_name || '아기' })) : null,
    });
    const mine = async () => {
      let c = wgCfg();
      if (c.fam !== ACTIVE_FAM || !c.tok) {
        if (!(await wgSync(true))) return null;
        c = wgCfg();
      }
      return c;
    }; // 설정을 바꾸려면 먼저 이 가족용으로 준비
    A.add = () => wgAdd();
    A.setQuick = async on => {
      const c = await mine();
      if (!c) return false;
      c.quick = !!on;
      wgSave(c);
      await wgSync();
      return wgQuick(c);
    };
    A.setBaby = async id => {
      const c = await mine();
      if (!c) return;
      c.baby = id;
      wgSave(c);
      await wgSync(false, true);
    };
    A.setLive = async on => {
      const P = wgPlugin();
      if (!P || !(await mine())) return !on;
      try {
        const r = await P.live({ on });
        return !!(r && r.on);
      } catch (_) {
        return !on;
      }
    }; // 수유할 때 잠금화면 큰 카드 (아이폰)
    A.useHere = async () => {
      await wgSync(true);
      nav('widget');
    };
  } else if (m.page === 'install') {
    Object.assign(m, { ios: isIOS, canPrompt: !!deferredInstall });
    A.installNow = async () => {
      deferredInstall.prompt();
      deferredInstall = null;
      closeModal();
    };
  } else {
    m.page = 'menu';
    Object.assign(m, {
      nickname: S.me.nickname,
      phoneText: fmtPhone(S.me.phone),
      chonName: parent && S.keeper ? '공간을 맡아 둔 가족' : CHON[S.me.chon ?? 99].n,
      roleText:
        parent && S.keeper
          ? '모든 사진 보기·기록·사진 올리기'
          : parent
            ? '부모 (모든 사진 보기·기록·사진 올리기)'
            : `${CHON[S.me.chon ?? 99].n}에게 공개된 사진을 볼 수 있어요`,
      parent,
      babySub: S.babies.length > 1 ? `아기 ${S.babies.length}명` : S.fam.baby_name,
      keeper: parent && !!S.keeper,
      admin: isDev(),
      standalone,
      widget: !!wgPlugin() && wgRole() !== 'none',
    });
    Object.assign(A, {
      profile: () => openProfile(S.me.user_id),
      noti: () => openNotiSettings(),
      version: async () =>
        isNative() ? { text: APP_VERSION, native: true, ...(await appBuild()) } : { text: (await getSwVersion()) || APP_VERSION || '알 수 없음' },
      checkUpdate: async () => {
        if (isNative()) {
          toast('업데이트 확인 중…');
          const res = await checkOTA(true);
          if (res && res.updated) toast('새 버전을 받았어요! 곧 자동 새로고침돼요 ✨', 4000);
          else if (res && res.ok) toast('이미 최신 버전이에요 👍', 3000);
          else toast('업데이트 확인 실패' + (res && res.reason ? ` (${res.reason})` : '') + ' · 잠시 후 다시 시도해주세요', 5000);
          return;
        }
        try {
          const reg = await navigator.serviceWorker?.getRegistration();
          if (reg) await reg.update();
        } catch (_) {}
        toast('업데이트를 확인했어요. 새 버전이 있으면 잠시 후 자동 적용돼요. 안 되면 앱을 완전히 닫았다 다시 열어주세요.', 4000);
      },
      logout: async () => {
        if (!(await ask('이 기기에서 나갈까요?\n다시 들어오려면 번호 인증이 필요해요.', { ok: '나가기', bad: true }))) return;
        await wgClear();
        await msgStoreClear();
        clearActiveFam();
        localStorage.setItem('jia_relog', '1');
        setTimeout(() => location.reload(), 120);
      },
      deleteAccount: () => accountDelete(),
    });
  }
  openReactSheet('settings', m, A);
}
async function settingsNav(page, arg) {
  return reactSettings(page, arg);
}
async function shareInvite(phone) {
  const url = WEB_ORIGIN + '/join'; // 초대 링크: 기기에 맞는 스토어로 안내하는 페이지 (실제 도메인)
  // 공유 시트로 보내기 (카톡·문자 등에서 선택)
  const text = `[Gia · ${S.fam.baby_name} 가족 앨범] 👶\n${shortName()}의 사진과 하루를 함께 봐요!\n\n📲 앱 받기 (내 폰에 맞는 스토어로 열려요)\n${url}\n\n앱에서 이 전화번호(${fmtPhone(phone)})로 본인 인증하면 바로 들어와요.`;
  await nativeShare({ title: `${shortName()} 가족 앨범`, text, url });
}

/* 화면 계산 profile → src/models/profile.js (처음 쓸 때 한 번 만듦) */
var _PROFILE_M = null; // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function PROFILE_M() {
  return (
    _PROFILE_M ||
    (_PROFILE_M = GiaReact.models.createProfile({
      get S() {
        return S;
      },
      get samePerson() {
        return samePerson;
      },
      get familyLeaders() {
        return familyLeaders;
      },
      get mstat() {
        return mstat;
      },
      get giaTemp() {
        return giaTemp;
      },
      get tempBand() {
        return tempBand;
      },
      get CHON() {
        return CHON;
      },
      get shortAgo() {
        return shortAgo;
      },
      get avUrl() {
        return avUrl;
      },
      get likeUids() {
        return likeUids;
      },
      get isVid() {
        return isVid;
      },
      get urlOf() {
        return urlOf;
      },
      get dispUrl() {
        return dispUrl;
      },
    }))
  );
}
function profileModel(...a) {
  return PROFILE_M().profileModel(...a);
}

/* 화면 계산 family → src/models/family.js (처음 쓸 때 한 번 만듦) */
var _FAMILY_M = null; // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function FAMILY_M() {
  return (
    _FAMILY_M ||
    (_FAMILY_M = GiaReact.models.createFamily({
      get ageDays() {
        return ageDays;
      },
      get dueLabel() {
        return dueLabel;
      },
      get dkey() {
        return dkey;
      },
      get ageLabel() {
        return ageLabel;
      },
      get currentBaby() {
        return currentBaby;
      },
      get S() {
        return S;
      },
      get isParent() {
        return isParent;
      },
      get ACTIVE_FAM() {
        return ACTIVE_FAM;
      },
      set ACTIVE_FAM(v) {
        ACTIVE_FAM = v;
      },
      get babyAvatarFor() {
        return babyAvatarFor;
      },
      get isDev() {
        return isDev;
      },
    }))
  );
}
function babyNavModel(...a) {
  return FAMILY_M().babyNavModel(...a);
}
