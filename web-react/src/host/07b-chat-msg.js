/* 채팅 메시지: 메뉴·전달·답장·파일 보내기 */

function openMsgSheet(mid, focus) {
  const m = S.msgs.find(x => x.id === mid);
  if (!m) return;
  const mine = isMineMsg(m),
    text = !m.kind || m.kind === 'text';
  const { seen, unseen } = readersOf(m);
  const rx = S.rx[mid] || [];
  const myRx = rx.find(r => r.user_id === S.me.user_id)?.emoji;
  {
    const preview = text
      ? { kind: 'text', body: m.body }
      : m.kind === 'sticker'
        ? {
            kind: 'sticker',
            src: m.media_path
              ? urlOf(m.media_path)
              : `stickers/${String(m.body || '01')
                  .replace(/[^0-9]/g, '')
                  .padStart(2, '0')}.webp`,
          }
        : m.kind === 'file'
          ? { kind: 'file', name: m.file_name || '파일', size: m.file_size ? fmtMB(m.file_size) : '' }
          : { kind: 'media', src: m.kind === 'image' ? urlOf(m.media_path) : urlOf(m.media_poster) };
    const fwd = canForward(m),
      media = (m.grp ? S.msgs.filter(x => x.grp === m.grp) : [m]).filter(x => (x.kind === 'image' || x.kind === 'video') && x.media_path);
    return openReactSheet(
      'msgSheet',
      {
        key: mid,
        focus,
        mine,
        text,
        fwd,
        saveN: media.length,
        preview,
        meta: `${nameOf(m.created_by)} · ${fmtDate(dkey(m.created_at))} ${fmtTime(m.created_at)}${m.edited_at ? ' · 수정됨' : ''}`,
        emojis: RX,
        myRx,
        rx: rx.map(r => ({ ...personM(r.user_id), emoji: r.emoji })),
        seen: seen.map(personM),
        unseen: unseen.map(personM),
      },
      {
        profile: u => openProfile(u),
        react: e => {
          react(mid, e);
          closeModal();
        },
        reply: () => {
          startReply(mid);
          closeModal();
        },
        save: () => {
          closeModal();
          saveMany(media.map(x => ({ src: urlOf(x.media_path), video: x.kind === 'video', name: 'gia' })));
        },
        forward: () => {
          closeModal();
          openForward(mid);
        },
        copy: async () => {
          try {
            await navigator.clipboard.writeText(m.body);
            toast('복사했어요');
          } catch {
            toast('복사할 수 없어요');
          }
          closeModal();
        },
        edit: () =>
          openReactSheet(
            'msgEdit',
            { key: mid, body: m.body },
            {
              save: async body => {
                const edited_at = new Date().toISOString();
                const { error } = await DB.messages.updateById({ body, edited_at }, mid);
                if (error) return toast('수정 실패: ' + error.message);
                Object.assign(m, { body, edited_at });
                renderChat();
                closeModal();
                toast('수정했어요');
              },
            },
          ),
        del: async () => {
          if (!(await ask('이 메시지를 삭제할까요?\n모든 사람의 대화방에서 사라져요.', { ok: '삭제', bad: true }))) return;
          const { error } = await DB.messages.deleteById(mid);
          if (error) return toast('삭제 실패: ' + error.message);
          removeUnshared([m.media_path, m.media_poster]);
          S.allMsgs = S.allMsgs.filter(x => x.id !== mid);
          pickRoomMsgs();
          renderChat();
          closeModal();
          toast('삭제했어요');
        },
      },
    );
  }
}

// 전달하기 (카톡처럼): 원본 파일을 그대로 다시 씀 → 다시 올리지 않고 화질도 그대로.
// 원본 메시지를 지워도 다른 메시지가 쓰는 파일은 지우지 않음(removeUnshared/서버 paths_in_use) → 전달된 사진은 안 깨짐
const FWD_KINDS = ['text', 'image', 'video', 'file', 'sticker', 'post'];
function canForward(m) {
  return !VFAM && !!m && FWD_KINDS.includes(m.kind || 'text') && !(m.kind === 'text' && !m.body) && !m.poll;
}
function forwardRow(m, room) {
  const k = m.kind || 'text',
    row = { room, body: m.body || '' };
  if (k !== 'text') row.kind = k; // 글은 보낼 때처럼 kind 없이
  if (k === 'sticker' && m.media_path) row.media_path = m.media_path;
  if (k === 'image' || k === 'video' || k === 'file' || k === 'post')
    Object.assign(row, { media_path: m.media_path || null, media_poster: m.media_poster || null, width: m.width || null, height: m.height || null });
  if (k === 'file') Object.assign(row, { file_name: m.file_name || null, file_size: m.file_size || null });
  if (k === 'post') row.post_id = m.post_id || null;
  if (row.media_poster == null) delete row.media_poster;
  return row;
}
function openForward(mid) {
  const m = S.allMsgs.find(x => x.id === mid) || S.msgs.find(x => x.id === mid);
  if (!canForward(m)) return;
  return openReactSheet(
    'postShare',
    { key: 'fw' + mid, title: '어디로 전달할까요?', rows: sendTargetRows(m.room), sendSvg: SVG.send },
    { send: room => forwardTo(m, room) },
  );
}
async function forwardTo(m, room) {
  if (roGuard() || !(await reqGate(room))) return;
  closeModal();
  const { data, error } = await DB.messages.insertSingle(forwardRow(m, room));
  if (error) return toast('전달 실패: ' + (/media_not_allowed/.test(error.message) ? '이 파일은 전달할 수 없어요' : error.message));
  if (!S.allMsgs.some(x => x.id === data.id)) {
    S.allMsgs.push(data);
    await signMsgMedia([data]);
    pickRoomMsgs();
    renderChat();
  }
  toast(`${roomTitleOf(room)}(으)로 전달했어요`);
}
// 크게 보기에서 전달: 지금 보는 사진·영상 하나를 고른 방으로 (원본 파일 그대로 → 다시 안 올림, 화질 같음)
function msgFwd(m) {
  return m && m.media_path && (m.kind === 'image' || m.kind === 'video')
    ? { path: m.media_path, poster: m.media_poster || null, w: m.width || null, h: m.height || null, video: m.kind === 'video' }
    : null;
}
function openMediaForward(f) {
  if (!f || !f.path || VFAM) return;
  return openReactSheet(
    'postShare',
    { key: 'fwm' + Date.now(), title: '어디로 전달할까요?', rows: sendTargetRows(), sendSvg: SVG.send },
    { send: room => forwardMediaTo(f, room) },
  );
}
// 휴대폰에서 만든 파일(앨범 PDF)을 고른 톡방에 첨부파일로
function openFileForward(f) {
  if (!f || VFAM) return;
  return openReactSheet(
    'postShare',
    { key: 'fwf' + Date.now(), title: '어느 톡방에 보낼까요?', rows: sendTargetRows(), sendSvg: SVG.send },
    { send: room => fileSendTo(f, room) },
  );
}
async function fileSendTo(f, room) {
  if (roGuard() || !(await reqGate(room))) return;
  closeModal();
  const pb = progressBar('PDF 보내는 중...');
  try {
    const safe = room.startsWith('dm:') ? 'dm' : room.replace(/[^a-zA-Z0-9-]/g, '_'),
      path = `${S.me.user_id}/chat/${safe}/${crypto.randomUUID()}.pdf`;
    await uploadResumable(path, f, f.type || 'application/pdf', (a, t) => pb.set(`PDF 보내는 중 · ${Math.floor((a / t) * 100)}%`, (a / t) * 100));
    const { data, error } = await DB.messages.insertSingle({ room, kind: 'file', body: '', media_path: path, file_name: f.name, file_size: f.size });
    if (error) throw error;
    pb.done();
    if (!S.allMsgs.some(x => x.id === data.id)) {
      S.allMsgs.push(data);
      await signMsgMedia([data]);
      pickRoomMsgs();
      renderChat();
    }
    toast(`${roomTitleOf(room)}에 PDF를 보냈어요`);
  } catch (e) {
    pb.done();
    console.warn('file send', e);
    toast(/TOO_LARGE/.test(e.message || '') ? tooLargeMsg : 'PDF를 보내지 못했어요. 다시 눌러 주세요.', 4000);
  }
}
async function forwardMediaTo(f, room) {
  if (roGuard() || !(await reqGate(room))) return;
  closeModal();
  const row = { room, kind: f.video ? 'video' : 'image', body: '', media_path: f.path, width: f.w, height: f.h };
  if (f.video && f.poster) row.media_poster = f.poster;
  const { data, error } = await DB.messages.insertSingle(row);
  if (error) return toast('전달 실패: ' + (/media_not_allowed/.test(error.message) ? '이 파일은 전달할 수 없어요' : error.message));
  if (!S.allMsgs.some(x => x.id === data.id)) {
    S.allMsgs.push(data);
    await signMsgMedia([data]);
    pickRoomMsgs();
    renderChat();
  }
  toast(`${roomTitleOf(room)}(으)로 전달했어요`);
}
function roomTitleOf(room) {
  if (room.startsWith('dm:')) {
    const p = roomPeer(room);
    return p ? p.nickname || '가족' : /(^|-)out/.test(room.slice(3)) ? '탈퇴한 회원' : '대화방';
  }
  return roomName(room);
}

function msgSnip(m) {
  return m.kind === 'poll' || m.poll
    ? '📊 ' + (m.poll?.q || '투표')
    : m.kind === 'image'
      ? '📷 사진'
      : m.kind === 'video'
        ? '🎬 영상'
        : m.kind === 'post'
          ? '📷 게시물'
          : m.kind === 'sticker'
            ? '😊 스티커'
            : m.kind === 'file'
              ? '📄 ' + (m.file_name || '파일')
              : m.kind === 'storyreply'
                ? '💬 ' + (m.body || '스토리 답장')
                : (m.body || '').slice(0, 100);
}

function startReply(id) {
  const m = S.msgs.find(x => x.id === id) || S.allMsgs.find(x => x.id === id);
  if (!m) return;
  replyTo = { reply_to: m.id, reply_text: msgSnip(m), reply_uid: m.created_by };
  renderReplyBar();
  focusChatIn();
}
function clearReply() {
  replyTo = null;
  renderReplyBar();
}
function openChatPollCompose() {
  return openReactSheet(
    'pollCompose',
    { key: 'cp' + Date.now() },
    {
      toast,
      send: async poll => {
        if (!(await reqGate(S.room))) return false;
        const rf = replyTo ? { ...replyTo } : {};
        clearReply();
        const { data, error } = await DB.messages.insertSingle({ kind: 'poll', body: '', room: S.room, poll, ...rf });
        if (error) {
          toast('전송 실패: ' + error.message);
          return false;
        }
        data.msg_votes = [];
        if (!S.allMsgs.some(m => m.id === data.id)) {
          S.allMsgs.push(data);
          pickRoomMsgs();
          renderChat(true);
        }
        closeModal();
        return true;
      },
    },
  );
}
async function sendChatFiles(files, rfOverride) {
  if (roGuard()) return;
  files = (files || []).slice(0, 10);
  if (!files.length) return;
  if (!(S.chatView === 'room')) return;
  const room = S.room,
    safe = room.startsWith('dm:') ? 'dm' : room.replace(/[^a-zA-Z0-9-]/g, '_'),
    dir = `${S.me.user_id}/chat/${safe}`;
  let rf;
  if (rfOverride !== undefined) {
    rf = rfOverride || {};
  } else {
    rf = replyTo ? { ...replyTo } : {};
    clearReply();
  }
  const imgCount = files.filter(f => f.type.startsWith('image/')).length;
  const grpId = imgCount >= 2 ? 'g_' + crypto.randomUUID().slice(0, 12) : null; // 사진 여러 장이면 카톡처럼 묶기
  for (let i = 0; i < files.length; i++) {
    const f = files[i],
      vid = f.type.startsWith('video/');
    const pb = progressBar(
      `${vid ? '영상' : f.type.startsWith('image/') ? '사진' : '파일'} 보내는 중${files.length > 1 ? ` ${i + 1}/${files.length}` : ''}...`,
    );
    try {
      const id = crypto.randomUUID();
      let row;
      if (vid) {
        const meta = await videoPoster(f);
        const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
        const path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'video/mp4', (a, t) =>
          pb.set(
            `영상 보내는 중${files.length > 1 ? ` ${i + 1}/${files.length}` : ''} · ${Math.floor((a / t) * 100)}% (${fmtMB(a)} / ${fmtMB(t)})`,
            (a / t) * 100,
          ),
        );
        let poster = null;
        if (meta.blob) {
          poster = `${dir}/${id}-p.jpg`;
          const { error: pe } = await DB.storage.upload(poster, meta.blob);
          if (pe) poster = null;
        }
        row = { room, kind: 'video', body: '', media_path: path, media_poster: poster, width: meta.w, height: meta.h, ...(i === 0 ? rf : {}) };
      } else if (f.type.startsWith('image/')) {
        const path = `${dir}/${id}.jpg`;
        const { w, h } = await uploadImage(f, path, 1600, 0.85);
        row = { room, kind: 'image', body: '', media_path: path, width: w, height: h, grp: grpId, ...(i === 0 ? rf : {}) };
      } else {
        const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
        const path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'application/octet-stream', (a, t) =>
          pb.set(
            `파일 보내는 중${files.length > 1 ? ` ${i + 1}/${files.length}` : ''} · ${Math.floor((a / t) * 100)}% (${fmtMB(a)} / ${fmtMB(t)})`,
            (a / t) * 100,
          ),
        );
        row = { room, kind: 'file', body: '', media_path: path, file_name: f.name, file_size: f.size, ...(i === 0 ? rf : {}) };
      }
      const { data, error } = await DB.messages.insertSingle(row);
      if (error) throw error;
      await signMsgMedia([data]);
      if (!S.allMsgs.some(m => m.id === data.id)) {
        S.allMsgs.push(data);
        pickRoomMsgs();
        renderChat(true);
      }
      pb.set('보냈어요 ✓', 100);
      pb.done();
    } catch (err) {
      pb.done();
      toast('보내기 실패: ' + (/TOO_LARGE/.test(err.message) ? tooLargeMsg : err.message || err), 5000);
    }
  }
}
