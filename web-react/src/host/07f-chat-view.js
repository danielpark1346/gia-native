/* 채팅 화면: 보내기·그리기·입력창 */

// React 채팅 보내기 (기존 제출 처리와 같은 순서). 실패하면 false → 입력창에 글을 되돌림
async function chatSend(body) {
  if (roGuard()) return false;
  if ((body || pendImgs.length || pendStk.length) && !(await reqGate(S.room))) return false;
  const imgs = pendImgs.slice(),
    stks = pendStk.slice();
  if (!body && !imgs.length && !stks.length) return true;
  const rf = replyTo ? { ...replyTo } : {};
  clearReply();
  pendImgs = [];
  pendStk = [];
  renderPendBar();
  updateSend();
  let usedRf = false;
  if (imgs.length) {
    await sendChatFiles(imgs, rf);
    usedRf = true;
  }
  for (const id of stks) {
    const srf = usedRf ? {} : rf;
    usedRf = true;
    const { data, error } = await DB.messages.insertSingle({
      kind: 'sticker',
      ...(isOwnStk(id) ? { body: '', media_path: id } : { body: id }),
      room: S.room,
      ...srf,
    });
    if (error) {
      toast('스티커 전송 실패: ' + error.message);
    } else if (!S.allMsgs.some(m => m.id === data.id)) {
      S.allMsgs.push(data);
    }
  }
  if (stks.length) {
    pickRoomMsgs();
    renderChat(true);
  }
  if (!body) return true;
  const trf = usedRf ? {} : rf;
  const { data, error } = await DB.messages.insertSingle({ body, room: S.room, ...trf });
  if (error) {
    toast('전송 실패: ' + error.message);
    return false;
  }
  if (!S.allMsgs.some(m => m.id === data.id)) {
    S.allMsgs.push(data);
    pickRoomMsgs();
    renderChat(true);
  }
  return true;
}
function updateSend() {
  try {
    renderChatInput();
  } catch (_) {}
  return;
}

function ovRowsModel(...a) {
  return CHAT_M().ovRowsModel(...a);
}
function inboxModel(...a) {
  return CHAT_M().inboxModel(...a);
}
function bubbleModel(...a) {
  return CHAT_M().bubbleModel(...a);
}
function groupModel(...a) {
  return CHAT_M().groupModel(...a);
}
function chatRoomModel(...a) {
  return CHAT_M().chatRoomModel(...a);
}
// (← 00-core.js)
// 이 방에 서버 쪽 이전 메시지가 있는지 모를 때(옛 버전 저장분·새로 생긴 방): id 하나만 한 번 물어봄
const chatActions = {
  loadOlder: () => loadOlderChat(),
  jumpLoad: id => jumpLoadMsg(id),
  // 대화방 안 손동작 (React Chat.jsx → 기존 동작 함수)
  msgMenu: (mid, sec) => openMsgSheet(mid, sec),
  msgReact: (mid, emoji) => react(mid, emoji),
  reply: id => startReply(id),
  openPost: pid => goToPost(pid),
  openGroup: (grp, idx) => {
    const items = S.msgs.filter(x => x.grp === grp);
    openViewer(
      items.map(it => ({
        src: urlOf(it.media_path),
        name: 'gia',
        video: it.kind === 'video',
        poster: it.media_poster ? urlOf(it.media_poster) : '',
        taken: it.created_at,
        fwd: msgFwd(it),
      })),
      { idx: idx || 0 },
    );
  },
  // 대화방 영상 크게 보기: 게시물처럼 보낸 날짜·시간이 위에 뜨고 저장·전달·공유가 됨
  openVideo: (url, mid) => {
    const m = S.msgs.find(x => x.id === mid) || S.allMsgs.find(x => x.id === mid);
    if (!m) return openViewer(url, { video: true, name: 'gia_video' });
    openViewer([
      {
        src: m.media_path ? urlOf(m.media_path) : url,
        video: true,
        poster: m.media_poster ? urlOf(m.media_poster) : '',
        name: 'gia_video',
        taken: m.created_at,
        fwd: msgFwd(m),
      },
    ]);
  },
  openImage: (mid, src) => {
    const m = S.msgs.find(x => x.id === mid) || S.allMsgs.find(x => x.id === mid);
    openViewer([
      { src: m && m.media_path ? urlOf(m.media_path) : src, name: 'gia', video: false, poster: '', taken: m ? m.created_at : null, fwd: msgFwd(m) },
    ]);
  }, // 확대는 원본 고화질
  vote: (mid, opt) => toggleChatVote(mid, opt),
  voters: mid => openChatPollVoters(mid),
  toast: t => toast(t), // 답장 원본으로 이동·반짝은 Chat.jsx가
  // 대화방 목록
  openRoom: room => openRoom(room),
  openAi: () => aiOpen(),
  openXRoom: (fam, room, space) => openXRoom(fam, room, space),
  roomInfo: room => openRoomInfo(room),
  xRoomMenu: r => xRoomMenu(r),
};
// (← 02-ui.js)
function renderChatInput() {
  // 채팅 입력창 (Shell.jsx ChatInput)
  let pend = 0;
  try {
    pend = pendImgs.length + pendStk.length;
  } catch (_) {
    return;
  }
  if (S.chatView === 'room' && S.room === 'ai')
    return GiaReact.live(
      $('#chatFormSlot'),
      'chatInput',
      {
        get: () => ({
          key: 'ci-ai',
          ai: true,
          icons: SHELL_ICONS.chat,
          micSvg: AI_MIC_SVG,
          placeholder: '물어보거나 기록해 보세요',
          pend: 0,
          focusN: 0,
          desktop: () => matchMedia('(min-width:901px)').matches,
        }),
      },
      {
        send: body => aiSend(body),
        mic: () => aiMic(),
        focused: () => {
          setTimeout(scrollChat, 100);
          setTimeout(scrollChat, 350);
        },
      },
    );
  GiaReact.live(
    $('#chatFormSlot'),
    'chatInput',
    {
      get: () => ({
        key: 'ci',
        ios: isIOS(),
        locked: S.chatView === 'room' && myConsent(S.room) === 'pending',
        icons: SHELL_ICONS.chat,
        placeholder: needsRequest(S.room) ? '첫 메시지로 대화를 요청해요' : S._chatPh || '메시지 입력',
        pend,
        stkOpen: RF.stkOpen && stkPhone(),
        focusN: _chatFocusN,
        desktop: () => matchMedia('(min-width:901px)').matches,
      }),
    },
    {
      send: body => chatSend(body),
      files: e => addPendFiles(e),
      plus: () => openChatAttach(),
      poll: () => openChatPollCompose(),
      stk: () => stkToggle(),
      typing: () => {
        if (stkPhone()) stkSet(false);
        sendTyping();
      },
      focused: () => {
        stkFocus();
        setTimeout(scrollChat, 100);
        setTimeout(scrollChat, 350);
      },
    },
  );
}
// (← 02-ui.js)
// 채팅 아래 줄들 (Frame.jsx ChatBars): 입력 중 · 답장 · 보낼 사진 · 스티커 패널
function renderChatBars() {
  let pend = null;
  try {
    if (S.chatView === 'room' && (pendImgs.length || pendStk.length))
      pend = {
        key: 'pb',
        stk: pendStk.map(stkSrc),
        files: pendImgs.map(f => {
          const img = f.type.startsWith('image/');
          return { img, name: f.name, url: img ? f._u || (f._u = URL.createObjectURL(f)) : '' };
        }),
      };
  } catch (_) {
    return;
  }
  const reply = replyTo ? { name: nameOf(replyTo.reply_uid), text: replyTo.reply_text } : null;
  const typing = RF.typing.length ? { names: RF.typing } : null;
  let req = null;
  try {
    if (S.chatView === 'room' && S.me && !isVirtualRoom(S.room)) {
      const grp = S.room.startsWith('r:'),
        mine = myConsent(S.room),
        c = (S.consents[S.room] || {})[S.me.phone],
        by = c && c.by ? personByPhone(c.by) : null,
        wait = reqWaiting(S.room);
      if (mine === 'pending')
        req = {
          mode: 'in',
          title: grp ? `${by?.nickname || '가족'}님이 단체방에 초대했어요` : `${roomPeer(S.room)?.nickname || '가족'}님의 메시지 요청`,
          text: '허용하면 대화하고 사진·영상을 볼 수 있어요. 거절해도 상대에게 알리지 않아요.',
        };
      else if (wait.length)
        req = {
          mode: 'sent',
          text: grp
            ? `${wait
                .map(ph => personByPhone(ph)?.nickname || '가족')
                .slice(0, 3)
                .join(', ')}${wait.length > 3 ? ` 외 ${wait.length - 3}명` : ''}님이 허용하면 들어와요`
            : '상대가 허용하면 대화가 시작돼요',
        };
    }
  } catch (_) {}
  GiaReact.live(
    $('#chatBarsSlot'),
    'chatBars',
    { get: () => ({ key: 'cb', req, typing, reply, pend, stk: { open: RF.stkOpen, ...stkPanelModel() } }) },
    {
      ...stkPanelAct,
      cancel: () => clearReply(),
      reqAnswer: ok => answerRequest(S.room, ok),
      remove: i => {
        const f = pendImgs[i];
        if (f && f._u) URL.revokeObjectURL(f._u);
        pendImgs.splice(i, 1);
        renderPendBar();
      },
      edit: i => {
        const f = pendImgs[i];
        if (!f || !f.type.startsWith('image/')) return;
        openPhotoEditor(f, blob => {
          const nf = editedFile(blob);
          if (f._u) URL.revokeObjectURL(f._u);
          pendImgs[i] = nf;
          renderPendBar();
        });
      },
      removeStk: i => {
        pendStk.splice(i, 1);
        renderPendBar();
        updateSend();
      },
      pick: id => {
        pendStk = [id];
        renderPendBar();
        updateSend();
      },
    },
  ); // 카톡 방식: 창은 그대로, 다른 걸 누르면 미리보기가 바뀜 → 보내기로 전송
}
// (← 02-ui.js)
// React 채팅 헤더 (web-react/src/ChatBits.jsx ChatHead)
function reactChatHead() {
  const h = $('#chatHead');
  if (!h) return;
  h.classList.toggle('ai-h', S.chatView !== 'inbox' && S.room === 'ai');
  if (S.chatView === 'inbox') {
    const HF = homeFam(),
      hasX = (S.overview || []).some(o => o.family_id !== HF);
    if (S.inboxFilter === 'xspace') S.inboxFilter = 'all'; // '외부채팅' 탭은 없앰 (모든 스페이스 대화를 한 목록으로)
    const away = awayFromHome();
    const { ppl, unread } = withHome(() => ({
      unread: totalUnread(),
      ppl: (away && !HOMEB ? [] : pplList()).map(p => ({
        uid: p.uid,
        nick: p.nick,
        on: p.on,
        chon: CHON[p.chon ?? 99]?.n || '',
        url: avUrl(p.uid) || '',
      })),
    }));
    return GiaReact.live(
      h,
      'chatHead',
      { get: () => ({ key: 'ch', view: 'inbox', filter: S.inboxFilter || 'all', unread, hasX, ppl, newSvg: NEWMSG_SVG }) },
      {
        filter: f => {
          S.inboxFilter = f;
          const ib = $('#inbox');
          if (ib) ib._sig = null;
          reactChatHead();
          renderInbox();
        },
        newChat: () => openNewChat(),
      },
    );
  }
  if (S.room === 'ai')
    return GiaReact.live(
      h,
      'chatHead',
      { get: () => ({ key: 'ch', view: 'ai', infoSvg: INFO_SVG, ai: aiHeadModel() }) },
      {
        back: () => {
          S.chatView = 'inbox';
          renderChatAll();
          aiPeek(true);
        },
        info: () => aiSettings(),
      },
    );
  const dm = S.room.startsWith('dm:'),
    p = dm ? roomPeer(S.room) : null,
    ppl = pplList();
  GiaReact.live(
    h,
    'chatHead',
    {
      get: () => ({
        key: 'ch',
        view: 'room',
        invSvg: ADD_ICONS.inv,
        infoSvg: INFO_SVG,
        room: {
          peerUid: dm && p ? p.user_id : null,
          av: roomAvModel(S.room, false),
          name: roomName(S.room),
          family: S.room === 'family',
          onTitle: `가족 ${ppl.length}명 · 접속 중 ${ppl.filter(x => x.on).length}명`,
          dm,
          online: !!(p && isOnline(p.phone)),
          count: roomPhones(S.room).length,
          onCount: roomPhones(S.room).filter(isOnline).length,
          canInvite: S.room !== 'family' || isParent(),
        },
      }),
    },
    {
      back: async () => {
        S.chatView = 'inbox';
        stkSet(false);
        if (VFAM) {
          restoreVFAM();
          renderChatAll();
          try {
            await loadOverview();
          } catch (_) {}
          loadHomeBundle();
        }
        renderChatAll();
      },
      info: () => openRoomInfo(S.room),
      invite: () => inviteToRoom(S.room),
    },
  );
}
// (← 02-ui.js)
function renderChatAll(forceBottom) {
  const inbox = S.chatView === 'inbox';
  if (inbox && (pendStk.length || pendImgs.length || replyTo)) {
    pendStk = [];
    pendImgs = [];
    replyTo = null;
    renderPendBar?.();
    updateSend?.();
    renderChatBars();
  } // 골라 둔 스티커·사진·답장은 방을 나가면 치움
  if (inbox) stkSet(false); // 방 밖(목록)에선 스티커 패널 항상 닫기
  RF.inbox = inbox;
  renderAppEnv();
  renderChatHead();
  updateAddBtn();
  if (inbox) renderInbox();
  else renderChat(forceBottom);
  renderTyping();
  try {
    renderChatInput();
  } catch (_) {} // 메시지 요청 상태에 따라 입력창 잠금/문구
  renderBadge();
}
// (← 02-ui.js)
function renderChat(forceBottom) {
  if (S.chatView !== 'room') {
    renderInbox();
    renderBadge();
    return;
  }
  if (S.room === 'ai') {
    // 나모 방 (12a~12f)
    if (!aiCan()) {
      S.room = 'family';
      S.chatView = 'inbox';
      return renderChatAll();
    }
    _chatSig = null;
    aiDraw(!!forceBottom);
    renderBadge();
    return;
  }
  const box = $('#chat');
  {
    // 스크롤(바닥 유지·위치 보존·이전 메시지)은 Chat.jsx ChatRoom이
    const model = chatRoomModel();
    const sig = model.empty
      ? 'empty:' + JSON.stringify(model.empty)
      : (model.hasOlder ? 'o' : '') + model.items.map(x => x.sig || x.key + x.sep).join('|');
    const changed = _chatSig !== sig;
    if (changed) {
      _chatSig = sig;
      _chatRev++;
    }
    if (forceBottom) _chatForce++;
    if (changed || forceBottom || _chatKeep !== _chatKeepDone) {
      _chatKeepDone = _chatKeep;
      GiaReact.live(box, 'chatRoom', { get: () => ({ ...model, rev: _chatRev, force: _chatForce, keep: _chatKeep }) }, chatActions);
    }
    if (model.empty) {
      renderBadge();
      return;
    }
    markRead();
    renderBadge();
    return;
  }
}
// (← 02-ui.js)
function renderPendBar() {
  const bar = $('#pendBar');
  if (!bar) return;
  renderChatBars();
  updateSend();
  return;
}
// (← 02-ui.js)
/* ----- 사진·영상 보내기 ----- */
function addPendFiles(e) {
  const files = [...e.target.files].slice(0, 10);
  e.target.value = '';
  if (!files.length) return;
  files.forEach(f => pendImgs.push(f));
  renderPendBar();
  focusChatIn();
}
// 아이폰 앱: 카메라 권한이 꺼져 있으면 촬영 화면이 까맣게만 나옴(앱이 다시 물어볼 수도 없음).
// → 열기 전에 권한을 확인해서, 꺼져 있으면 설정으로 안내. 처음이면 이때 아이폰 권한 창이 뜸.
// 확인이 끝난 뒤엔(이번 실행 동안) 바로 엶. 확인을 기다리는 사이 아이폰이 촬영 화면을 막으면 한 번 더 누르면 열림
let _camOk = false;
async function openChatCam() {
  const open = () => $('#chatCam').click();
  if (_camOk || !isIosApp() || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return open();
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    st.getTracks().forEach(t => t.stop());
    _camOk = true;
    open();
  } catch (e) {
    const n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') {
      if (await ask('카메라 권한이 꺼져 있어요.\n설정 > 앱 > Gia > 카메라를 켜주세요.', { ok: '설정 열기' })) {
        try {
          location.href = 'app-settings:';
        } catch (_) {}
      }
      return;
    }
    if (n === 'NotReadableError' || n === 'AbortError') {
      toast('다른 앱(통화 등)이 카메라를 쓰고 있어서 열 수 없어요', 4000);
      return;
    }
    _camOk = true;
    open(); // 그 밖의 경우(확인 기능이 없는 기기 등)는 그냥 엶
  }
}
// (← 02-ui.js)
function openChatAttach() {
  return openReactSheet(
    'chatAttach',
    { key: 'ca' },
    {
      pick: a => {
        closeModal();
        if (a === 'gallery') $('#chatFile').click();
        else if (a === 'camera') openChatCam();
        else if (a === 'poll') openChatPollCompose();
        else $('#chatDoc').click();
      },
    },
  );
}
// (← 05-feed.js)
function focusChatIn() {
  _chatFocusN++;
  renderChatInput();
} // 채팅 입력칸에 커서 (React는 ChatInput이 스스로)
// (← 05-feed.js)
async function toggleChatVote(mid, optId) {
  const m = S.allMsgs.find(x => x.id === mid);
  if (!m || !m.poll) return;
  m.msg_votes = m.msg_votes || [];
  const myP = S.me.phone,
    mineRows = m.msg_votes.filter(v => personOf(v.user_id) === myP);
  const has = mineRows.some(v => v.option_id === optId);
  if (has) {
    m.msg_votes = m.msg_votes.filter(v => !(v.option_id === optId && personOf(v.user_id) === myP));
    renderChat();
    await DB.msgVotes.deleteByMessageIdOptionIdUserId(mid, optId, S.me.user_id);
    return;
  }
  if (!m.poll.multi && mineRows.length) {
    m.msg_votes = m.msg_votes.filter(v => personOf(v.user_id) !== myP);
    await DB.msgVotes.deleteByMessageIdUserId(mid, S.me.user_id);
  }
  m.msg_votes.push({ option_id: optId, user_id: S.me.user_id });
  renderChat();
  const { error } = await DB.msgVotes.insert({ message_id: mid, option_id: optId });
  if (error) toast('투표 실패: ' + error.message);
}
// (← 02-ui.js)
// 접속 중 가족 목록 (renderPeople과 같은 계산)
function pplList() {
  const byPhone = {};
  Object.values(S.members).forEach(m => {
    (byPhone[m.phone] ||= { nick: m.nickname, uids: [] }).uids.push(m.user_id);
    if (m.nickname) byPhone[m.phone].nick = m.nickname;
  });
  return Object.values(byPhone)
    .map(p => ({ nick: p.nick || '새 가족', uid: p.uids[0], on: p.uids.some(u => S.online.has(u)), chon: S.members[p.uids[0]]?.chon }))
    .sort((a, b) => b.on - a.on || a.nick.localeCompare(b.nick, 'ko'));
}
// (← 02-ui.js)
function renderChatHead() {
  reactChatHead();
  if (S.chatView === 'inbox') renderPeople();
  return;
}
// (← 02-ui.js)
function renderReplyBar() {
  const bar = $('#replyBar');
  if (!bar) return;
  renderChatBars();
  return;
}
// (← 02-ui.js)
function renderStk() {
  if (!RF.stkReady) {
    RF.stkReady = true;
    renderChatBars();
  }
  loadStickerPacks();
  return;
}
// (← 02-ui.js)
function sendTyping() {
  if (S.chatView !== 'room' || isGod()) return; // 개발자 모드에서는 '입력 중'도 보내지 않음
  const now = Date.now();
  if (now - _typingAt < 1500) return;
  _typingAt = now;
  famTyping({ room: S.room, uid: S.me.user_id, nick: S.me.nickname });
}
// (← 04d-feeddata.js)
// (← 06-story.js)
async function react(mid, emoji) {
  const list = (S.rx[mid] ||= []);
  const mine = list.find(r => r.user_id === S.me.user_id);
  if (mine && mine.emoji === emoji) {
    S.rx[mid] = list.filter(r => r !== mine);
    renderChat();
    await DB.messageReactions.deleteByMessageIdUserId(mid, S.me.user_id);
    return;
  }
  if (mine) mine.emoji = emoji;
  else list.push({ message_id: mid, user_id: S.me.user_id, emoji });
  renderChat();
  await DB.messageReactions.upsert({ message_id: mid, user_id: S.me.user_id, emoji });
}
// (← 03-boot.js)
function famTyping(payload) {
  const ch = FAM_CH[VFAM || ACTIVE_FAM];
  if (!ch) return;
  try {
    ch.send({ type: 'broadcast', event: 'typing', payload });
  } catch (_) {}
}
