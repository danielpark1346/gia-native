// 화면 계산: chat — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.
 
export function createChat(deps) {
  const D = deps; // 바깥 이름: D.이름 (getter라 늘 지금 값)
  function pollModel(p) {
    // pollHTML과 같은 계산을 데이터로
    if (!p.poll || !Array.isArray(p.poll.options)) return null;
    const votes = p.post_votes || [];
    const mine = new Set(votes.filter(v => D.personOf(v.user_id) === D.S.me.phone).map(v => v.option_id));
    const perOpt = {};
    p.poll.options.forEach(o => (perOpt[o.id] = new Set()));
    votes.forEach(v => perOpt[v.option_id] && perOpt[v.option_id].add(D.personOf(v.user_id)));
    const total = new Set(votes.map(v => D.personOf(v.user_id))).size;
    return {
      q: p.poll.q,
      multi: !!p.poll.multi,
      total,
      seeRes: mine.size > 0,
      options: p.poll.options.map(o => {
        const c = perOpt[o.id].size;
        return { id: o.id, text: o.text, c, pct: total ? Math.round((c / total) * 100) : 0, voted: mine.has(o.id) };
      }),
    };
  }
  function ovRowsModel(unreadOnly, external) {
    // ovInbox와 같은 규칙
    const HF = D.homeFam();
    let xs = (D.S.overview || []).filter(o => (external ? o.family_id !== HF : o.family_id === HF));
    if (unreadOnly) xs = xs.filter(o => o.unread);
    xs = xs.sort((a, b) => (b.last_id || 0) - (a.last_id || 0));
    return xs.map(o => {
      const sp = String(o.space_name || '가족'),
        mine = o.last_by && o.last_by === D.S.me.user_id;
      const gb = (D.S.allBabies || []).find(x => x.family_id === o.family_id);
      const gc = gb && gb.baby_gender === 'M' ? 'boy' : gb && gb.baby_gender === 'F' ? 'girl' : '';
      const isDm = String(o.room).startsWith('dm:'),
        nm = o.room_name || D.roomLabelGeneric(o.room);
      return {
        room: o.room,
        unread: o.unread || 0,
        xspace: !!external,
        ...(o.family_id !== D.ACTIVE_FAM ? { fam: o.family_id, space: sp } : {}),
        badge: isDm
          ? o.peer_avatar && D.urlOf(o.peer_avatar)
            ? { img: D.urlOf(o.peer_avatar) }
            : { text: String(nm).slice(0, 1) }
          : { grp: true, text: '👨‍👩‍👧' },
        name: nm,
        tag: external ? { gc, text: sp + '네' } : null,
        preview: o.last_body ? (mine ? '나: ' : '') + o.last_body : D.kindPrev(o.last_kind) || '대화를 시작해보세요',
        ago: o.last_at ? D.shortAgo(o.last_at) : '',
        ts: o.last_at ? Date.parse(o.last_at) : 0,
      };
    });
  }
  function spTag(room) {
    // 다른 스페이스 사람을 초대한 단체방 → 그 스페이스 꼬리표
    const x = (D.S.roomSpace || {})[room];
    if (!x || !x.name) return null;
    const gb = (D.S.allBabies || []).find(b => b.family_id === x.fam);
    return { gc: gb && gb.baby_gender === 'M' ? 'boy' : gb && gb.baby_gender === 'F' ? 'girl' : '', text: x.name + '네' };
  }
  function inboxModel() {
    const filter = D.S.inboxFilter || 'all',
      HF = D.homeFam(),
      atHome = D.ACTIVE_FAM === HF;
    let rows = [],
      reqs = [];
    if (atHome) {
      const every = D.inboxRooms(),
        all = every.filter(r => !r.req),
        mine = filter === 'xspace' ? [] : filter === 'unread' ? all.filter(r => r.unread) : all;
      reqs =
        filter === 'xspace'
          ? []
          : every
              .filter(r => r.req)
              .map(r => {
                const lm = D.S.allMsgs.find(x => (x.room || 'family') === r.room) || r.last,
                  grp = !r.room.startsWith('dm:');
                return {
                  room: r.room,
                  unread: 0,
                  req: true,
                  avatar: roomAvModel(r.room),
                  name: D.roomName(r.room),
                  cnt: grp ? D.roomPhones(r.room).length : 0,
                  preview: lm
                    ? (grp ? D.nameOf(lm.created_by) + ': ' : '') + D.msgPreview(lm)
                    : grp
                      ? '단체방에 초대받았어요'
                      : '메시지 요청이 왔어요',
                  ago: lm ? D.shortAgo(lm.created_at) : '',
                };
              });
      rows = mine
        .map(r => {
          const lm = r.last,
            grp = !r.room.startsWith('dm:');
          return {
            room: r.room,
            unread: r.unread || 0,
            avatar: roomAvModel(r.room),
            name: D.roomName(r.room),
            cnt: grp && r.room !== 'family' ? D.roomPhones(r.room).length : 0,
            preview: lm
              ? `${D.isMineMsg(lm) ? '나: ' : grp ? D.nameOf(lm.created_by) + ': ' : ''}${D.msgPreview(lm)}`
              : r.room === 'family'
                ? '가족 모두와 대화해요'
                : r.room === 'paternal'
                  ? '친가(아빠쪽) 가족과 대화해요'
                  : r.room === 'maternal'
                    ? '외가(엄마쪽) 가족과 대화해요'
                    : grp
                      ? `${D.roomPhones(r.room).length}명 · 대화를 시작해보세요`
                      : '메시지를 보내보세요',
            ago: lm ? D.shortAgo(lm.created_at) : '',
            ts: lm ? Date.parse(lm.created_at) : 0,
            tag: spTag(r.room),
          };
        })
        .filter(x => x.ts || x.room === 'family' || x.room === 'paternal' || x.room === 'maternal'); // 목록 = 기본 방(가족·친가·외가, 가족 권한만) + 메시지가 오간 방
    } else if (filter !== 'xspace') rows = ovRowsModel(filter === 'unread', false);
    let xrows = filter === 'all' || filter === 'xspace' ? ovRowsModel(false, true) : filter === 'unread' ? ovRowsModel(true, true) : [];
    // 스페이스를 나누지 않고 한 목록으로: 모든 스페이스의 대화방을 최근 대화 순서대로 (어느 스페이스인지는 이름 옆 꼬리표로)
    if (filter !== 'xspace' && xrows.length) {
      rows = rows
        .concat(xrows)
        .map((r, i) => ({ r, i }))
        .sort((a, b) => (b.r.ts || 0) - (a.r.ts || 0) || a.i - b.i)
        .map(x => x.r);
      xrows = [];
    }
    return {
      rows,
      reqs,
      xrows,
      xHeader: false,
      empty: !rows.length && !reqs.length && !xrows.length ? (filter === 'unread' ? '안 읽은 대화가 없어요' : '대화가 없어요') : '',
      hint: filter === 'all',
    };
  }
  function avModel(uid, cls) {
    return { uid, url: D.avUrl(uid) || '', name: D.nameOf(uid), ...(cls ? { cls } : {}) };
  }
  function roomAvModel(room, big = true, dmCls) {
    if (room.startsWith('dm:')) {
      const p = D.roomPeer(room);
      return { dm: { ...(p ? avModel(p.user_id, dmCls || 'av-m') : {}), online: !!(p && D.isOnline(p.phone)) } };
    }
    const all = D.roomPhones(room)
      .filter(p => p !== D.S.me.phone)
      .map(D.personByPhone)
      .filter(Boolean);
    const ps = all.slice(0, 2);
    return { big, people: ps.map(p => avModel(p.user_id)), extra: all.length - ps.length };
  }
  function bubbleModel(m) {
    if (m.kind === 'image')
      return {
        kind: 'image',
        mid: m.id,
        src: D.dispUrl(m.media_path, 480),
        fallback: D.urlOf(m.media_path),
        ar: m.width && m.height ? `${m.width}/${m.height}` : '3/4',
      };
    if (m.kind === 'video')
      return {
        kind: 'video',
        mid: m.id,
        src: D.urlOf(m.media_path),
        poster: m.media_poster ? D.urlOf(m.media_poster) : '',
        ar: m.width && m.height ? `${m.width}/${m.height}` : '9/16',
      };
    if (m.kind === 'post') {
      const post = D.S.posts.find(x => x.id === m.post_id),
        au = post ? post.created_by : null;
      return {
        kind: 'post',
        mid: m.id,
        postId: m.post_id || '',
        author: au ? avModel(au) : null,
        thumb: m.media_path ? D.urlOf(m.media_path) : '',
        body: m.body || '',
        deleted: !m.body && !m.post_id,
      };
    }
    if (m.kind === 'storyreply') return { kind: 'storyreply', mid: m.id, thumb: m.media_path ? D.urlOf(m.media_path) : '', body: m.body || '' };
    if (m.kind === 'poll' || m.poll) {
      const pm = m.poll && Array.isArray(m.poll.options) ? pollModel({ poll: m.poll, post_votes: m.msg_votes || [] }) : null;
      return { kind: 'poll', mid: m.id, poll: pm };
    }
    if (m.kind === 'sticker' && m.media_path) return { kind: 'sticker', mid: m.id, src: D.urlOf(m.media_path) }; // 가족이 올린 스티커
    if (m.kind === 'sticker') {
      const sid = String(m.body || '01').replace(/[^0-9]/g, '') || '01';
      return { kind: 'sticker', mid: m.id, src: `stickers/${sid.padStart(2, '0')}.webp` };
    }
    if (m.kind === 'file')
      return { kind: 'file', mid: m.id, url: D.urlOf(m.media_path), name: m.file_name || '', size: m.file_size ? D.fmtMB(m.file_size) : '' };
    const eo = D.emojiOnly(m.body);
    if (eo) return { kind: 'emoji', mid: m.id, level: Math.min(eo, 3), body: m.body };
    return { kind: 'text', mid: m.id, body: m.body || '', linkUrl: D.firstUrlOf(m.body) || '' };
  }
  function groupModel(items, mid) {
    const n = items.length,
      show = items.slice(0, 4),
      extra = n - show.length;
    return {
      kind: 'group',
      mid,
      grp: items[0].grp,
      cls: n === 2 ? 'g2' : n === 3 ? 'g3' : 'g4',
      cells: show.map((it, idx) => ({
        key: it.id,
        src: D.dispUrl(it.media_path, 480),
        fallback: D.urlOf(it.media_path),
        more: idx === 3 && extra > 0 ? extra : 0,
      })),
    };
  }
  function chatRoomModel() {
    const env = D.reactEnv();
    if (!D.S.msgs.length) {
      const dm = D.S.room.startsWith('dm:');
      return {
        env,
        empty: {
          avatar: roomAvModel(D.S.room, true, 'av-xl'),
          name: D.roomName(D.S.room),
          tail:
            D.S.room === 'family'
              ? [null, '가족 모두가 함께하는 대화방이에요.']
              : dm
                ? ['님과의 1:1 대화예요.', null, '둘만 볼 수 있어요.']
                : [null, `${D.roomPhones(D.S.room).length}명이 함께하는 단체방이에요.`],
        },
      };
    }
    const LIMIT = D.S.chatLimit || 60,
      full = D.S.msgs,
      ms = full.length > LIMIT ? full.slice(-LIMIT) : full;
    const same = (a, b) =>
      a &&
      b &&
      D.personOf(a.created_by) === D.personOf(b.created_by) &&
      D.dkey(a.created_at) === D.dkey(b.created_at) &&
      Math.abs(new Date(b.created_at) - new Date(a.created_at)) < 5 * 6e4;
    const lastMineIdx = ms.length - 1 - [...ms].reverse().findIndex(D.isMineMsg);
    const dm = D.S.room.startsWith('dm:'),
      items = [];
    ms.forEach((m, i) => {
      const prev = ms[i - 1];
      if (m.grp && prev && prev.grp === m.grp) return;
      const isGroup = !!m.grp,
        groupItems = isGroup ? ms.filter(x => x.grp === m.grp) : [m];
      const lastItem = groupItems[groupItems.length - 1],
        lastIdx = i + groupItems.length - 1,
        next = ms[lastIdx + 1];
      const newDay = !prev || D.dkey(prev.created_at) !== D.dkey(m.created_at);
      const gap = prev && new Date(m.created_at) - new Date(prev.created_at) > 15 * 6e4;
      if (newDay || gap) items.push({ key: 's' + m.id, sep: `${newDay ? D.fmtDate(D.dkey(m.created_at)) + ' ' : ''}${D.fmtTime(m.created_at)}` });
      const mine = D.isMineMsg(m);
      const first = newDay || gap || !same(prev, m),
        last = !same(lastItem, next) || (next && new Date(next.created_at) - new Date(lastItem.created_at) > 15 * 6e4);
      const rx = D.S.rx[m.id] || [],
        counts = {};
      rx.forEach(r => (counts[r.emoji] = (counts[r.emoji] || 0) + 1));
      const myRx = rx.find(r => D.personOf(r.user_id) === D.S.me.phone)?.emoji;
      let seen = null;
      if (mine && lastIdx === lastMineIdx && lastIdx === ms.length - 1) {
        const { seen: sn } = D.readersOf(lastItem);
        seen = { id: lastItem.id, text: sn.length ? (dm ? '읽음' : `읽음 ${sn.length}`) : '보냄' };
      }
      const r = {
        key: 'm' + m.id,
        id: m.id,
        mine,
        cls: `mrow ${mine ? 'mine' : ''} ${first ? 'first' : ''} ${last ? 'last' : ''} ${rx.length ? 'hasrx' : ''} ${isGroup || m.kind === 'image' || m.kind === 'video' ? 'ismedia' : ''} ${m.kind === 'poll' || m.poll ? 'ispoll' : ''}`,
        avatar: !mine && last ? avModel(m.created_by) : null,
        name: !mine && first && !dm ? { uid: m.created_by, text: D.nameOf(m.created_by) } : null,
        reply: m.reply_to ? { id: m.reply_to, name: D.nameOf(m.reply_uid), text: m.reply_text || '메시지' } : null,
        bubble: isGroup ? groupModel(groupItems, m.id) : bubbleModel(m),
        rx: rx.length ? { me: !!myRx, emojis: Object.keys(counts).slice(0, 3).join(''), n: rx.length } : null,
        info: last || m.edited_at ? { edited: !!m.edited_at, time: last ? D.msgTimeLbl(lastItem.created_at) : '' } : null,
        seen,
      };
      r.sig = JSON.stringify(r).replace(/[?&]token=[^"&]*/g, '');
      items.push(r);
    });
    D.probeOlder(D.S.room);
    return { env, hasOlder: full.length > ms.length || D.roomMayHaveOlder(D.S.room), items };
  }
  return { pollModel, ovRowsModel, inboxModel, avModel, roomAvModel, bubbleModel, groupModel, chatRoomModel };
}
