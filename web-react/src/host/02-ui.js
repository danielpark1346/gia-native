/* 화면 틀 (모달·바텀시트·토스트·탭·스크롤 등 React 화면 연결) */
function renderPanes() {
  let tab = 'album'; try { tab = S.tab || 'album'; } catch (_) {}
  GiaReact.openSheet(document.getElementById('main'), 'panes', { key: 'pn', tab, panes: PANE_HTML, scroll: PANE_SCROLL },
    { swipe: v => { if (S.albumView !== v) { S.albumView = v; LS.set('jia_albumview', v); renderAlbum(); reloadPosts(); mainTop(); } } });
}

function mainTop() {
    return mainScroll({ top: true });
}

function renderLayers() { GiaReact.openSheet(document.getElementById('layerSlot'), 'layers', { key: 'ly', dev: LY.dev, prog: LY.prog && { ...LY.prog }, sv: LY.sv.slice(), cmt: LY.cmt.slice(), ped: LY.ped.slice() }, {}); }
function renderModalFrame() { GiaReact.openSheet(document.getElementById('modalSlot'), 'modalFrame', { key: 'mf', ...RF.modal }, { backdrop: () => closeModal() }); }
function renderToasts() { GiaReact.openSheet(document.getElementById('toastSlot'), 'toasts', { key: 'ts', list: RF.toasts.slice() }, {}); }

/* ---------- 유틸 ---------- */
function $(s, el = document) {
    return el.querySelector(s);
}

function $$(s, el = document) {
    return [...el.querySelectorAll(s)];
}

function toast(msg, ms = 2400) {
  { const id = ++RF.tid; RF.toasts.push({ id, msg: String(msg) }); renderToasts(); setTimeout(() => { RF.toasts = RF.toasts.filter(t => t.id !== id); renderToasts(); }, ms); return; }
}

function setBoy(on) {
  RF.body.boy = !!on;renderAppEnv();
}   // 남자아기 파란 테마 (React는 AppEnv)
function obRenderList() {
  const sideL = s => s === 'P' ? '아빠쪽' : s === 'M' ? '엄마쪽' : '양쪽';
  $('#obList').innerHTML = _obInv.map((v, i) => `<div class="ob-row"><b>${esc(v.label || fmtPhone(v.phone))}</b><small>${esc(fmtPhone(v.phone))} · ${CHON[v.chon] ? CHON[v.chon].n : '친척'}${v.chon === 0 ? '' : ' · ' + sideL(v.side)}</small><button type="button" data-rm="${i}">✕</button></div>`).join('');
  $$('#obList [data-rm]').forEach(b => b.onclick = async () => { const v = _obInv[+b.dataset.rm]; try { await sb.from('invites').delete().eq('phone', v.phone).eq('family_id', S.me.family_id); } catch (e) {} _obInv.splice(+b.dataset.rm, 1); obRenderList(); });
}

function renderDevBar() {
  // 개발자 바는 main.jsx Layers, 화면 표시(dev-on)는 Frame.jsx AppEnv
  RF.body.dev = !!S.dev;
  LY.dev = S.dev ? { kind: 'devBar', m: { key: 'd', god: isGod(), label: `${CHON[S.dev.chon]?.n || '가족'}${S.dev.chon !== 0 && S.dev.side && S.dev.side !== 'B' ? ' · ' + (S.dev.side === 'P' ? '아빠쪽' : '엄마쪽') : ''}` }, act: { pick: () => openDevPicker() } } : null;
  renderLayers();renderAppEnv();return;
}
async function setDev(patch) {
  const wasGod = isGod();
  if (patch == null) S.dev = null;
  else if (patch === 'god') S.dev = { chon: 'god' };
  else { const base = (S.dev && S.dev.chon !== 'god') ? S.dev : { chon: 99, side: 'B' };
    S.dev = { chon: base.chon ?? 99, side: base.side || 'B', ...patch }; }
  LS.set('jia_dev', S.dev);
  if (wasGod !== isGod()) { const { error } = await sb.rpc('set_god', { p_on: isGod() }); if (error) toast('모든 권한 전환 실패: ' + error.message); }
  applyRoleUI(); renderDevBar(); renderHeader?.();
  await Promise.all([loadPosts(), loadDay(), loadFeeds(), loadEvents(), loadGrowth()]);
  setTab(S.tab);
}

function devModel() {
    return ({
      key: 'dev',
      god: isGod(),
      chon: S.dev?.chon,
      side: S.dev?.side || 'B',
      sideRow: !!(S.dev && !isGod() && S.dev.chon !== 0),
      dev: !!S.dev,
      opts: [0, 1, 2, 99].map(c => ({ c, n: CHON[c].n, who: CHON[c].who }))
    });
}

function openDevPicker() {
  return openReactSheet('devPicker', devModel(), {
    pick: async dc => { await setDev(dc === 'god' ? 'god' : { chon: +dc }); return devModel(); },
    side: async v => { await setDev({ side: v }); return devModel(); },
    off: async () => { await setDev(null); closeModal(); } });
}
function renderTabsR() {   // 탭 바 (Shell.jsx Tabs)
  try { void SEC_TABS; } catch (_) { return; }   // 스크립트가 아직 다 안 읽혔으면 다음 기회에
  GiaReact.openSheet($('#tabs'), 'tabs', { key: 'tb', badge: S.me ? totalUnread() : 0, tabs: SHELL_ICONS.tabs.map(x => ({ ...x,
    label: x.t === 'today' ? `${S.fam ? shortName() : '지아'}의 하루` : x.label, on: S.tab === x.t,
    dot: SEC_TABS.includes(x.t) ? ((S.unseen?.[x.t] || 0) > 0 && S.tab !== x.t) : null })) }, { go: t => setTab(t) });
}
function renderTopRight() {   // 상단 오른쪽 (Shell.jsx TopRight)
  if (!S.me) return; try { void ADD_ICONS; } catch (_) { return; }
  const a = addAction();
  GiaReact.openSheet($('#meBox'), 'topRight', { key: 'tr', icons: SHELL_ICONS.top, bellDot: !!S._bellDot,
    me: { url: avUrl(S.me.user_id) || '', initial: (S.me.nickname || '나').slice(0, 1), name: S.me.nickname },
    add: { hidden: !a, title: a ? a.title : '사진·영상 올리기', svg: ADD_ICONS[a ? a.icon : 'plus'] } },
    { settings: () => openSettings(), bell: () => openNotiInbox(), me: () => openProfile(S.me.user_id), run: () => { const x = addAction(); if (x) x.run(); } });
}
function renderChatInput() {   // 채팅 입력창 (Shell.jsx ChatInput)
  let pend = 0; try { pend = pendImgs.length + pendStk.length; } catch (_) { return; }
  GiaReact.openSheet($('#chatFormSlot'), 'chatInput', { key: 'ci', icons: SHELL_ICONS.chat, placeholder: S._chatPh || '메시지 입력', pend, focusN: _chatFocusN, desktop: () => matchMedia('(min-width:901px)').matches },
    { send: body => chatSend(body), files: e => addPendFiles(e), plus: () => openChatAttach(), stk: () => { renderStk(); stkSet('toggle'); },
      typing: () => sendTyping(), focused: () => { setTimeout(scrollChat, 100); setTimeout(scrollChat, 350); } });
}
// 채팅 아래 줄들 (Frame.jsx ChatBars): 입력 중 · 답장 · 보낼 사진 · 스티커 패널
function renderChatBars() {
  let pend = null; try { if (pendImgs.length || pendStk.length) pend = { key: 'pb', stk: [...pendStk], files: pendImgs.map(f => { const img = f.type.startsWith('image/'); return { img, name: f.name, url: img ? (f._u || (f._u = URL.createObjectURL(f))) : '' }; }) }; } catch (_) { return; }
  const reply = replyTo ? { name: nameOf(replyTo.reply_uid), text: replyTo.reply_text } : null;
  const typing = RF.typing.length ? { names: RF.typing } : null;
  GiaReact.openSheet($('#chatBarsSlot'), 'chatBars', { key: 'cb', typing, reply, pend, stk: { open: RF.stkOpen, ids: RF.stkReady ? Array.from({ length: STK_N }, (_, i) => String(i + 1).padStart(2, '0')) : null } }, {
    cancel: () => clearReply(),
    remove: i => { const f = pendImgs[i]; if (f && f._u) URL.revokeObjectURL(f._u); pendImgs.splice(i, 1); renderPendBar(); },
    edit: i => { const f = pendImgs[i]; if (!f || !f.type.startsWith('image/')) return; openPhotoEditor(f, blob => { const nf = editedFile(blob); if (f._u) URL.revokeObjectURL(f._u); pendImgs[i] = nf; renderPendBar(); }); },
    removeStk: i => { pendStk.splice(i, 1); renderPendBar(); },
    pick: id => { pendStk.push(id); stkSet(false); renderPendBar(); } });
}

function renderFab(hidden) {
    return GiaReact.openSheet($('#fabSlot'), 'fab', { key: 'f', hidden }, { run: () => openNewPost() });
}   // 떠 있는 ＋ (Shell.jsx Fab)

function renderHeader() {
  applyRoleUI();
  const n = ageDays(dkey(new Date()));
  GiaReact.openSheet($('#babyWrap'), 'wordmark', { key: 'w', text: 'Gia', title: S.fam.baby_name, dev: S.me?.phone === DEV_PHONE },
    { devToggle: () => { if (S.dev) setDev(null); else openDevPicker(); } });
  applyBabyTheme();
  renderTopRight();renderTabsR();renderFeedR();
  document.title = 'Gia';
  renderBabyNav();
  renderPeople();
}

function setTab(t) {
  stkSet(false);   // 탭 이동 시 스티커 패널 닫기
  if (t === 'chat' && matchMedia('(min-width:901px)').matches) t = 'album';
  if (t !== 'feed' && typeof Lullaby !== 'undefined' && Lullaby.current) Lullaby.stop(false);   // 다른 탭 가면 자장가 끄기
  S.tab = t;
  renderTabsR();renderPanes();
  updateAddBtn();
  if (t === 'cal' && S.me) renderCalTab();
  if (t === 'today') renderTodayR();
  if (t === 'feed') renderFeedR();
  renderAppEnv();renderFab(true);
  if (t === 'chat') { renderChatAll(true); markRead?.(); }
  if (S.me) { clearSeenNotis(); const sec = sectionOfTab(t); if (sec) clearSection(sec); renderSectionDots(); }
  mainTop();
}
function openModal(html, onMount) {
  _modalThemeRestore = null;   // 새 모달마다 테마 미리보기 복원 훅 초기화
  RF.modal = { open: true, tall: false };renderModalFrame();GiaReact.unmountSheet($('#sheet'));_strSheet = true;
  $('#sheet').innerHTML = html;
  $$('[data-close]', $('#sheet')).forEach(b => b.onclick = closeModal);
  onMount && onMount();
}
function closeModal() {
  if (_modalThemeRestore) { try { _modalThemeRestore(); } catch (_) {} _modalThemeRestore = null; }
  RF.modal = { open: false, tall: false };renderModalFrame();GiaReact.unmountSheet($('#sheet'));if (_strSheet) { _strSheet = false; $('#sheet').innerHTML = ''; }return;
}
// React 바텀시트 열기 (web-react/src/*.jsx). 닫기·바깥 누르기는 기존 모달과 동일
function openReactSheet(kind, model, actions, tall) {
  _modalThemeRestore = null;
  RF.modal = { open: true, tall: !!tall }; renderModalFrame();   // 키 큰 시트 표시는 ModalFrame이
  GiaReact.openSheet($('#sheet'), kind, model, { ...actions, close: closeModal });
}

function matchFilter(p) {
    return !isBlockedUid(p.created_by) && (S.albumFilter === 'all' || (S.albumFilter === 'baby' ? (p.category || 'baby') === 'baby' : (p.tags || []).includes(S.albumFilter.slice(2))));
}

function renderFilter() {
  const save = S.albumFilter;
  const items = [['all', '#전체'], ['baby', '#' + esc(babyTagName())], ...popularTags().map(t => ['t:' + t, '#' + esc(t)])];
  if (save.startsWith('t:') && !items.some(i => i[0] === save)) S.albumFilter = 'all';
  {   // React 필터 줄 (Album.jsx Filter). esc는 React가 알아서 하므로 원래 글자로
    const raw = [['all', '#전체'], ['baby', '#' + babyTagName()], ...popularTags().map(t => ['t:' + t, '#' + t])];
    const its = raw.map(([k, t]) => { S.albumFilter = k; const n = S.posts.filter(matchFilter).length; S.albumFilter = save; return { k, t, n, on: save === k }; });
    S.albumFilter = items.some(i => i[0] === save) ? save : 'all';
    GiaReact.openSheet($('#albumFilter'), 'filter', { key: 'f', items: its }, { pick: k => { S.albumFilter = k; renderAlbum(); mainTop(); } });
    return;
  }
}
function addAction() {
  const t = S.tab;
  if (t === 'chat') {
    if (S.chatView !== 'room') return { icon: 'msg', title: '새 메시지 · 단체방 만들기', run: openNewChat };
    return S.room === 'family' && !isParent() ? null : { icon: 'inv', title: '대화상대 초대', run: () => inviteToRoom(S.room) };
  }
  if (t === 'cal') {
    if (S.calView === 'health') return { icon: 'plus', title: '건강기록 추가', run: () => openHealthAdd() };
    return { icon: 'cal', title: '일정 추가', run: () => openEventForm({ date: S.calSel }) };
  }
  if (t === 'today') return isParent() ? { icon: 'log', title: '기록 추가', run: openLogPicker } : null;
  if (t === 'feed') return canFeed() ? { icon: 'log', title: '수유 기록', run: openFeedPicker } : null;
  return { icon: 'plus', title: '사진·영상 올리기', run: () => openNewPost() };
}
function updateAddBtn() {
  return renderTopRight();
}
// 기록 추가: 종류 고르기
function openLogPicker() {
  return openReactSheet('logPicker', { key: 'lp', kinds: kindsM() }, { pick: k => { closeModal(); setTimeout(() => logModal({ kind: k }), 60); } });
}
// 수유 기록: 모유는 타이머로, 나머지는 바로 입력
function openFeedPicker() {
  return openReactSheet('feedPicker', { key: 'fp' }, { pick: f => { closeModal();
    if (f === 'timer') { setTab('feed'); mainScroll({ sel: '#sideL', block: 'center' }); toast('왼쪽/오른쪽을 눌러 시작하세요'); return; }
    S.logDate = dkey(new Date()); setTimeout(() => logModal({ kind: f }), 60); } });
}

function reactEnv() {
  return _reactEnv ||= { urlRe: URL_RE, toHref, isBabyTag, icons: { heart: SVG.heart, cmt: SVG.cmt, send: SVG.send, share2: SVG.share2, heartFill: SVG.heartFill } };
}
function renderDay() {
  TD.day = true;TD.growth = true;return renderTodayR();
}

/* =========================================================
 *  수유
 * ========================================================= */
async function loadFeeds() {
  const { data } = await byBaby(sb.from('baby_logs').select('*').in('kind', FEED).order('started_at', { ascending: false }).limit(40));
  S.feeds = devFilter(data);
  renderFeedStatus(); renderFeedList(); renderGuide(); scheduleNotify();
}
function renderFwBody() {
  if (!$('#fwBody')) return;
  $('#fwBody').innerHTML = feedWeekHTML(fwDays || [], fwFeeds || []);
  $$('#fwBody .fw-leg[data-k]').forEach(b => b.onclick = () => { fwShow[b.dataset.k] = !fwShow[b.dataset.k]; renderFwBody(); });
}

function renderFeedStatus() {
  FT.status = FT.pet = true;return renderFeedR();
}

// 수유 탭 메인 = 일주일 정리표 (인라인). 수유 기록이 바뀌면 현재 보는 주를 다시 불러옴
function renderFeedList() {
  if (!fwEnd) fwEnd = dkey(new Date());
  loadFwWeek();
}

function renderGuide() {
  FT.guide = true;return renderFeedR();
}

function renderTimers() {
  if (!S.me) return;
  { const first = !FT.timers; FT.timers = true; if (S.tab === 'feed') FT.pet = true; if (first || S.tab === 'feed') renderFeedR(); return; }
}
function renderLullaby() {
  try { renderFeedR(); } catch (_) {}return;
}
function renderFeedR() { const sl = document.getElementById('feedSlot'); if (sl) GiaReact.openSheet(sl, 'feedTab', feedTabModel(), FEED_ACT); }

function renderVaxBox(now) {
  const box = $('#cmVax'); if (!box) return;
  if (!S.fam.baby_birth) { box.innerHTML = '<h3>💉 예방접종 · 건강검진</h3><p class="muted">설정에서 아기 생일을 넣으면 개월수에 맞춰 알려드려요.</p>'; return; }
  const b = S.fam.baby_birth, days = Math.round((parseKey(now) - parseKey(b)) / 864e5);
  let mo = 0; while (addMonths(b, mo + 1) <= now) mo++;
  const dIn = Math.round((parseKey(now) - parseKey(addMonths(b, mo))) / 864e5);
  const age = days < 31 ? `생후 ${days}일` : `생후 ${mo}개월${dIn ? ` ${dIn}일` : ''} <small>(${days}일)</small>`;
  const soon = addDays(now, 90);
  const rows = VAX.map(v => { const e = vaxEvent(v), st = vaxDate(v), en = vaxEnd(v);
    const done = e && (e.done || evDay(e) < now), plan = e && !done;
    const grp = done ? 'done' : plan ? 'plan' : (st <= now && now <= en) ? 'now' : en < now ? 'miss' : st <= soon ? 'soon' : 'later';
    return { v, e, st, en, grp }; });
  const left = k => { const n = Math.round((parseKey(k) - parseKey(now)) / 864e5); return n <= 0 ? '오늘까지' : `${n}일 남음`; };
  const row = r => { const v = r.v, ic = v.kind === 'checkup' ? '🩺' : '💉';
    const when = r.e ? fmtDate(evDay(r.e)) : r.grp === 'now' ? `~ ${fmtDate(r.en)} · ${left(r.en)}` : r.grp === 'soon' ? `${fmtDate(r.st)}부터` : `${fmtDate(r.st)} ~ ${fmtDate(r.en)}`;
    const badge = r.grp === 'done' ? '<span class="st done">완료</span>' : r.grp === 'plan' ? '<span class="st plan">예정</span>' : r.grp === 'now' ? '<span class="st now">지금</span>' : r.grp === 'miss' ? '<span class="st past">지남</span>' : '';
    return `<div class="vxr ${r.grp}" ${r.e ? `data-ev="${r.e.id}"` : `data-vx="${v.key}"`}><span class="vx-ic">${ic}</span><div><b>${esc(v.t)}</b><small>${esc(v.note || '')} · ${when}</small>${v.info && (r.grp === 'now' || r.grp === 'soon' || r.grp === 'plan') ? `<em class="vx-info">${esc(v.info)}</em>` : ''}</div>${badge}
      ${r.e ? '' : `<button class="ghost sm" data-vxadd="${v.key}">일정 추가</button>`}</div>`; };
  const g = k => rows.filter(r => r.grp === k);
  const now_ = [...g('now'), ...g('plan').filter(r => r.st <= soon)], soon_ = g('soon'), miss = g('miss'), done = g('done');
  const sec = (title, list, cls = '') => list.length ? `<div class="vx-sec ${cls}"><div class="vx-sh">${title} <small>${list.length}</small></div>${list.map(row).join('')}</div>` : '';
  box.innerHTML = `<h3>💉 예방접종 · 건강검진</h3>
    <div class="vx-age">👶 ${esc(shortName())} ${age}</div>
    ${now_.length ? sec('지금 챙길 것', now_, 'hot') : '<p class="muted" style="margin:6px 0 10px">지금 시기에 맞을 접종·검진은 없어요. 👍</p>'}
    ${sec('곧 다가와요 <span class="muted">· 3개월 안</span>', soon_)}
    ${miss.length ? `${sec('놓친 것 같아요', miss, 'miss')}<p class="muted vx-tip">이미 맞았다면 일정에 기록해 두세요. 늦었어도 처음부터 다시 맞지 않고 남은 차수만 이어서 맞으면 돼요. 소아청소년과와 상담하세요.</p>` : ''}
    <button type="button" class="ghost sm vx-all" id="vxAllBtn">${S.vxAll ? '전체 일정 접기 ▴' : `전체 일정 보기 ▾ <small class="muted">완료 ${done.length} · 전체 ${rows.length}</small>`}</button>
    ${S.vxAll ? `<div class="vx-sec">${rows.map(row).join('')}</div>` : ''}
    <p class="muted" style="margin:10px 0 0;line-height:1.5;font-size:11.5px">질병관리청 2026 표준예방접종일정·국민건강보험공단 영유아 건강검진 기준 참고용이에요. 국가예방접종과 영유아검진은 무료예요. 정확한 날짜는 소아청소년과와 <a href="https://nip.kdca.go.kr" target="_blank" rel="noopener" style="color:var(--accent2)">예방접종도우미</a>에서 확인하세요.</p>`;
  const ab = $('#vxAllBtn'); if (ab) ab.onclick = () => { S.vxAll = !S.vxAll; renderVaxBox(now); };
}

// 접속 중 가족 목록 (renderPeople과 같은 계산)
function pplList() {
  const byPhone = {};
  Object.values(S.members).forEach(m => { (byPhone[m.phone] ||= { nick: m.nickname, uids: [] }).uids.push(m.user_id); if (m.nickname) byPhone[m.phone].nick = m.nickname; });
  return Object.values(byPhone).map(p => ({ nick: p.nick || '새 가족', uid: p.uids[0], on: p.uids.some(u => S.online.has(u)), chon: S.members[p.uids[0]]?.chon }))
    .sort((a, b) => (b.on - a.on) || a.nick.localeCompare(b.nick, 'ko'));
}
// React 채팅 헤더 (web-react/src/ChatBits.jsx ChatHead)
function reactChatHead() {
  const h = $('#chatHead'); if (!h) return;
  if (S.chatView === 'inbox') {
    const HF = homeFam(), hasX = (S.overview || []).some(o => o.family_id !== HF);
    if (S.inboxFilter === 'xspace' && !hasX) S.inboxFilter = 'all';
    const ppl = pplList().map(p => ({ uid: p.uid, nick: p.nick, on: p.on, chon: CHON[p.chon ?? 99]?.n || '', url: avUrl(p.uid) || '' }));
    return GiaReact.openSheet(h, 'chatHead', { key: 'ch', view: 'inbox', filter: S.inboxFilter || 'all', unread: totalUnread(), hasX, ppl, newSvg: NEWMSG_SVG }, {
      filter: f => { S.inboxFilter = f; const ib = $('#inbox'); if (ib) ib._sig = null; reactChatHead(); renderInbox(); }, newChat: () => openNewChat() });
  }
  const dm = S.room.startsWith('dm:'), p = dm ? roomPeer(S.room) : null, ppl = pplList();
  GiaReact.openSheet(h, 'chatHead', { key: 'ch', view: 'room', invSvg: ADD_ICONS.inv, infoSvg: INFO_SVG, room: { peerUid: dm && p ? p.user_id : null, av: roomAvModel(S.room, false), name: roomName(S.room),
      family: S.room === 'family', onTitle: `가족 ${ppl.length}명 · 접속 중 ${ppl.filter(x => x.on).length}명`, dm, online: !!(p && isOnline(p.phone)),
      count: roomPhones(S.room).length, onCount: roomPhones(S.room).filter(isOnline).length, canInvite: S.room !== 'family' || isParent() } }, {
    back: async () => { S.chatView = 'inbox'; stkSet(false); if (VFAM) { restoreVFAM(); renderChatAll(); try { await loadOverview(); } catch (_) {} } renderChatAll(); },
    info: () => openRoomInfo(S.room), invite: () => inviteToRoom(S.room) });
}
function renderChatHead() {
  reactChatHead();if (S.chatView === 'inbox') renderPeople();return;
}
function renderChatAll(forceBottom) {
  const inbox = S.chatView === 'inbox';
  if (inbox) stkSet(false);   // 방 밖(목록)에선 스티커 패널 항상 닫기
  RF.inbox = inbox;renderAppEnv();
  renderChatHead();updateAddBtn();
  if (inbox) renderInbox(); else renderChat(forceBottom);
  renderTyping();
  renderBadge();
}

function openNewChat(pre = []) {
  if (!Array.isArray(pre)) pre = [];
  return openReactSheet('newChat', { key: 'nc' + Date.now(), pre, people: pickPeople() }, {
    go: async (ps, name) => {
      if (ps.length === 1) { closeModal(); openRoom(dmRoom(ps[0])); return true; }
      const { data, error } = await sb.rpc('create_room', { p_name: name, p_phones: ps });
      if (error) { toast('만들기 실패: ' + error.message); return false; }
      await loadRooms(); closeModal(); openRoom(data); toast('단체방을 만들었어요'); return true; } });
}

function renderChat(forceBottom) {
  if (S.chatView !== 'room') { renderInbox(); renderBadge(); return; }
  const box = $('#chat');
  {   // 스크롤(바닥 유지·위치 보존·이전 메시지)은 Chat.jsx ChatRoom이
    const model = chatRoomModel();
    const sig = model.empty ? 'empty:' + JSON.stringify(model.empty) : (model.hasOlder ? 'o' : '') + model.items.map(x => x.sig || x.key + x.sep).join('|');
    const changed = _chatSig !== sig; if (changed) { _chatSig = sig; _chatRev++; }
    if (forceBottom) _chatForce++;
    if (changed || forceBottom || _chatKeep !== _chatKeepDone) { _chatKeepDone = _chatKeep; GiaReact.renderChat(box, { ...model, rev: _chatRev, force: _chatForce, keep: _chatKeep }, chatActions); }
    if (model.empty) { renderBadge(); return; }
    markRead(); renderBadge();
    return;
  }
}
function sectionOfTab(t) { return SEC_TABS.includes(t) ? t : null; }
function renderSectionDots() {
  try { renderTabsR(); } catch (_) {}return;
}
// 탭 방문 → 그 가족+섹션 알림 읽음(빨간점 + 알림함 항목 + 뱃지 해당분 함께 사라짐)
async function clearSection(section) {
  try {
    if (!S.me || !section) return;
    const famId = VFAM || ACTIVE_FAM || S.me.family_id;
    const before = (S.notis || []).length;
    S.notis = (S.notis || []).filter(n => !(n.family_id === famId && n.section === section));
    recomputeUnseen();
    if (S.notis.length !== before) { try { await sb.rpc('read_notis_section', { p_family: famId, p_section: section }); } catch (_) {} }
  } catch (_) {}
}
function renderPendBar() {
  const bar = $('#pendBar');if (!bar) return;
  renderChatBars();updateSend();return;
}
function renderReplyBar() {
  const bar = $('#replyBar');if (!bar) return;
  renderChatBars();return;
}

/* ----- 사진·영상 보내기 ----- */
function addPendFiles(e) { const files = [...e.target.files].slice(0, 10); e.target.value = ''; if (!files.length) return; files.forEach(f => pendImgs.push(f)); renderPendBar(); focusChatIn(); }
function openChatAttach() {
  return openReactSheet('chatAttach', { key: 'ca' }, { pick: a => { closeModal();
    if (a === 'gallery') $('#chatFile').click(); else if (a === 'camera') $('#chatCam').click(); else if (a === 'poll') openChatPollCompose(); else $('#chatDoc').click(); } });
}
function renderStk() {
  if (!RF.stkReady) { RF.stkReady = true; renderChatBars(); }return;
}
async function renderBell() {
  let count = 0;try { count = appNotis().length + ((S.notis || []).length); } catch (_) {}
  const needEnable = !(await pushActive()) && pushSupported() && Notification.permission !== 'denied';
  S._bellDot = count > 0 || needEnable;renderTopRight();return;
}
function navTarget(d) {   // 알림 데이터로 해당 화면 이동
  if (d.room) { setTab('chat'); openRoom(d.room); return; }
  const t = d.target || '';
  if (t.startsWith('post-')) return goToPost(t.slice(5));
  if (t.startsWith('cmt-')) return goToPost(t.slice(4), true);
  if (t.startsWith('log-')) return goToLog(t.slice(4));
  if (t.startsWith('cal-')) return goToCalEvent(t.slice(4));
  if (['album', 'today', 'feed', 'chat', 'cal'].includes(t)) return setTab(t);
  if (d.tab) setTab(d.tab);
}
// 알림 클릭으로 저장된 이동 목표를 읽어 이동 (iOS 등 해시 유실 대비 — 부팅/복귀 시 호출)
async function consumePendingNav() {
  try {
    if (!('caches' in window)) return;
    const c = await caches.open('gia-nav');
    const r = await c.match('pending-nav'); if (!r) return;
    await c.delete('pending-nav');
    const d = await r.json();
    if (d && Date.now() - (d.ts || 0) < 180000 && (d.target || d.room || d.tab)) navTarget(d);
  } catch (_) {}
}
// 주소 해석은 React(Frame.jsx parseHash)가, 이동만 앱이
function routeTo(r) { if (!r) return;
  if (r.kind === 'room') { setTab('chat'); openRoom(r.val); } else if (r.kind === 'post') goToPost(r.val); else if (r.kind === 'log') goToLog(r.val);
  else if (r.kind === 'calev') goToCalEvent(r.val); else if (r.kind === 'tab') setTab(r.val); }
function sendTyping() { if (!channel || S.chatView !== 'room') return; const now = Date.now(); if (now - _typingAt < 1500) return; _typingAt = now;
  try { channel.send({ type: 'broadcast', event: 'typing', payload: { room: S.room, uid: S.me.user_id, nick: S.me.nickname } }); } catch (e) {} }
function renderTyping() {
  const bar = $('#typingBar');if (!bar) return;const now = Date.now();const t = S.typing[S.room] || {};
  Object.keys(t).forEach(u => { if (t[u].until <= now) delete t[u]; });
  const names = Object.values(t).map(x => x.nick);
  RF.typing = names.length && S.chatView === 'room' ? names : [];renderChatBars();return;
}

function renderPeople() {
  const byPhone = {};
  Object.values(S.members).forEach(m => { (byPhone[m.phone] ||= { nick: m.nickname, uids: [] }).uids.push(m.user_id); if (m.nickname) byPhone[m.phone].nick = m.nickname; });
  const ppl = Object.values(byPhone).map(p => ({ nick: p.nick || '새 가족', uid: p.uids[0], on: p.uids.some(u => S.online.has(u)), chon: S.members[p.uids[0]]?.chon }))
    .sort((a, b) => (b.on - a.on) || a.nick.localeCompare(b.nick, 'ko'));
  const n = ppl.filter(p => p.on).length;
  if ($('#chatHead') && S.me) reactChatHead();renderStories();if (S.chatView === 'inbox' && $('#inbox')) renderInbox();return;
}

function renderInstall() {
  const box = $('#instSteps'); if (!box) return;
  const st = (n, t) => `<div><i>${n}</i><span>${t}</span></div>`;
  const url = location.href;
  let steps = '', btn = false, arrow = false;
  if (ENV.inapp) {
    steps = st(1, '카카오톡·네이버 등 <b>앱 안의 브라우저</b>에서는 설치가 안 돼요.') +
      (ENV.ios ? st(2, '오른쪽 아래 <b>⋯</b> 또는 공유 버튼 → <b>Safari로 열기</b>') : st(2, '오른쪽 위 <b>⋮</b> → <b>다른 브라우저로 열기</b> → Chrome')) +
      st(3, '열린 화면에서 이 안내를 따라 설치해주세요.');
    $('#instBtn').textContent = ENV.ios ? '🧭 Safari로 열기' : '🌐 Chrome으로 열기'; btn = true;
    $('#instBtn').onclick = () => {
      if (ENV.kakao) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
      else if (ENV.android) location.href = `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;end`;
      else { navigator.clipboard?.writeText(url); toast('주소를 복사했어요. Safari에 붙여넣어 주세요'); }
    };
  } else if (ENV.ios) {
    steps = ENV.iosNotSafari
      ? st(1, '아이폰은 <b>Safari</b>에서 설치하는 게 가장 확실해요. 주소를 복사해서 Safari로 열어주세요.') + st(2, 'Safari 아래 <b>공유 버튼 (□↑)</b> → <b>홈 화면에 추가</b>')
      : st(1, '화면 아래 <b>공유 버튼 (□↑)</b>을 눌러주세요') + st(2, '메뉴를 내려서 <b>홈 화면에 추가</b>를 누르세요') + st(3, '오른쪽 위 <b>추가</b> → 홈 화면의 <b>지아 앨범</b> 아이콘으로 열기');
    arrow = !ENV.iosNotSafari;
    if (ENV.iosNotSafari) { btn = true; $('#instBtn').textContent = '📋 주소 복사하기';
      $('#instBtn').onclick = () => { navigator.clipboard?.writeText(url); toast('복사했어요! Safari 주소창에 붙여넣어 주세요'); }; }
    else { btn = true; $('#instBtn').textContent = '📲 홈 화면에 추가하기'; $('#instBtn').onclick = openIosGuide; }
  } else if (deferredInstall) {
    steps = st(1, '아래 <b>앱 설치하기</b> 버튼을 누르세요') + st(2, '<b>설치</b>를 누르면 홈 화면에 아이콘이 생겨요');
    btn = true; $('#instBtn').textContent = '📲 앱 설치하기';
    $('#instBtn').onclick = async () => { deferredInstall.prompt(); const r = await deferredInstall.userChoice; deferredInstall = null;
      if (r.outcome === 'accepted') $('#install').classList.add('hidden'); else renderInstall(); };
  } else if (ENV.android) {
    steps = ENV.samsung
      ? st(1, '아래 메뉴 <b>≡</b> 를 누르세요') + st(2, '<b>현재 페이지 추가 → 홈 화면</b>을 누르세요')
      : st(1, '오른쪽 위 <b>⋮</b> 메뉴를 누르세요') + st(2, '<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누르세요') + st(3, '홈 화면의 <b>지아 앨범</b> 아이콘으로 열기');
  } else {
    steps = st(1, '휴대폰에서 이 주소를 열면 앱으로 설치할 수 있어요.') + st(2, 'PC Chrome·Edge는 주소창 오른쪽 <b>설치 아이콘(⊕)</b>으로 설치할 수 있어요.');
  }
  box.innerHTML = steps;
  $('#instBtn').classList.toggle('hidden', !btn);
  $('#instArrow').classList.toggle('hidden', !arrow);
}
function openIosGuide() {
  return openReactSheet('iosGuide', { key: 'ig' }, {});
}
// React 앱 장치 (Frame.jsx AppEnv): 채팅 모드 표시 + 키보드·뒤로가기·붙여넣기·영상 하나만·전화번호 하이픈
function renderAppEnv() {
  try { void IS_NATIVE; } catch (_) { return; }   // 스크립트 다 읽기 전 호출이면 끝에서 한 번에 그림
  GiaReact.openSheet(document.getElementById('appEnvSlot'), 'appEnv', { key: 'env', native: IS_NATIVE, tab: S.tab, inRoom: S.chatView === 'room', body: { ...RF.body }, chatMode: S.tab === 'chat',
    roomMode: S.tab === 'chat' && S.chatView === 'room' && RF.inbox !== true, inboxMode: RF.inbox == null ? null : RF.inbox }, {
    fmtPhone: fmtPhoneLive, inRoom: () => !!(S.me && S.chatView === 'room'),
    addFiles: fs => { fs.forEach(f => pendImgs.push(f)); renderPendBar(); focusChatIn(); },
    scrollChatInRoom: anyTab => { if (S.chatView === 'room' && (anyTab || S.tab === 'chat')) scrollChat(); },
    setTab: t => setTab(t), route: r => routeTo(r), appActive: on => { if (on) refreshSections(); else setNativeBadge(); },
    leaveRoom: () => { S.chatView = 'inbox'; stkSet(false); if (typeof VFAM !== 'undefined' && VFAM) { restoreVFAM(); renderChatAll(); loadOverview().catch(() => {}); } renderChatAll(); } });
}
