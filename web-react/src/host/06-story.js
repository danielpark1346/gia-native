/* 스토리 */

// 두 선택 읽기 → {people} 또는 {max_chon, vis_side}
function readVis(id) {
  const r = $(`#${id}Vis`).value;
  if (r === 'people') return { people: true };
  if (r === '-1') return { max_chon: -1, vis_side: null };
  if (r === '0') return { max_chon: 0, vis_side: null };
  return { max_chon: +r, vis_side: $(`#${id}Side`)?.value || null };
}
/* 스토리 줄 (인스타 상단) */
function renderStories() {
  const box = $('#stories');
  if (!box || !S.me) return;
  const byPhone = {};
  Object.values(S.members).forEach(m => {
    (byPhone[m.phone] ||= []).push(m.user_id);
  });
  const temps = {};
  giaRanking().forEach(r => (temps[r.phone] = r.temp)); // 전화번호별 관심온도
  const stMap = activeStoriesByPhone();
  // 가족·친척에게는 친구가 동그라미로 안 보임(엄마·아빠와 친구 본인들에게만 보임)
  const hideFriends = !isParent() && !isGod() && !isFriendMe();
  const isFr = u => S.members[u].role !== 'parent' && (S.members[u].chon ?? 0) >= 99;
  const people = Object.entries(byPhone)
    .filter(([, uids]) => !hideFriends || uids.includes(S.me.user_id) || !uids.every(isFr))
    .map(([phone, uids]) => {
      const uid = uids.find(u => S.members[u].avatar_path) || uids[0];
      const st = stMap[phone] || [];
      return {
        phone,
        uid,
        uids,
        hasStory: st.length > 0,
        unseen: st.some(s => !S.storySeen.has(s.id)),
        temp: temps[phone] ?? 0,
        on: uids.some(u => S.online.has(u)),
        mine: uids.includes(S.me.user_id),
        nick: S.members[uid].nickname || '가족',
      };
    })
    .concat(
      // 같은 쪽 친구(이름·사진만 앎): 동그라미로만 보임
      Object.values(S.peers || {}).map(m => ({
        phone: m.phone,
        uid: m.user_id,
        uids: [m.user_id],
        hasStory: false,
        unseen: false,
        temp: 0,
        on: false,
        mine: false,
        nick: m.nickname || '친구',
      })),
    )
    .sort((a, b) => b.mine - a.mine || b.on - a.on || b.unseen - a.unseen || b.temp - a.temp || a.nick.localeCompare(b.nick, 'ko')); // 내 스토리 → 온라인 → 안 본 스토리 → 관심랭킹순
  {
    // React 스토리 줄 (Album.jsx Stories)
    const gg = (S.gg || []).length ? { img: S.gg[0].image_url || '', unseen: (localStorage.getItem(ggSeenKey()) || '') < ggNewest() } : null;
    GiaReact.live(
      box,
      'stories',
      {
        get: () => ({
          key: 'st',
          gg,
          people: people.map(p => ({ ...p, url: avUrl(p.uid) || '', ring: p.hasStory ? (p.unseen && !p.mine ? 'has unseen' : 'has') : '' })),
        }),
      },
      { compose: () => pickStory(), view: ph => openStoryViewer(ph), profile: u => openProfile(u), gonggu: () => openGonggu(0) },
    );
    return;
  }
}
function pickStory() {
  storyCompose();
}
function renderTextStory(text, grad) {
  const W = 1080,
    H = 1920,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, grad[0]);
  g.addColorStop(1, grad[1]);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const fs = text.length > 120 ? 50 : text.length > 60 ? 66 : text.length > 24 ? 86 : 108;
  x.font = `800 ${fs}px -apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif`;
  const maxW = W - 160,
    lines = [];
  let cur = '';
  for (const ch of text) {
    if (ch === '\n') {
      lines.push(cur);
      cur = '';
      continue;
    }
    const t = cur + ch;
    if (x.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = ch;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  const lh = fs * 1.32,
    total = lines.length * lh,
    startY = H / 2 - total / 2 + lh / 2;
  x.shadowColor = 'rgba(0,0,0,.22)';
  x.shadowBlur = 14;
  x.shadowOffsetY = 3;
  lines.forEach((ln, i) => x.fillText(ln, W / 2, startY + i * lh));
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
}
function storyCompose(initFile) {
  openReactSheet(
    'story',
    { key: 'st' + Date.now(), file: initFile || null, lastVis: storyVisDefault(), bgs: STORY_BGS, visEnv: visEnvMe(), tagEnv: reactTagEnv() },
    {
      toast,
      who: whoCanSee,
      pickMedia: pickOneMedia,
      editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => ok(editedFile(blob)))),
      trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => ok(nf || null))),
      submit: async ({ file, cap, text, bg, vis, keep, category, tags }) => {
        const ko = { keep, category, tags };
        if (file) {
          closeModal();
          uploadStory(file, vis, cap, ko);
          return;
        }
        const blob = await renderTextStory(text, STORY_BGS[bg]);
        closeModal();
        uploadStory(new File([blob], 'text.jpg', { type: 'image/jpeg' }), vis, '', ko);
      },
    },
  );
  return;
}
async function uploadStory(file, vis, caption, keepOpts) {
  const fr = isFriendMe();
  if (fr) vis = { ...FRIEND_VIS };
  const id = crypto.randomUUID(),
    vid = file.type.startsWith('video/'),
    dir = `${S.me.user_id}/story`;
  const keep = keepOpts && keepOpts.keep ? { keep_as_post: true, post_category: keepOpts.category || 'baby', post_tags: keepOpts.tags || [] } : {};
  const pb = progressBar('스토리 올리는 중…');
  try {
    let row;
    if (vid) {
      const meta = await videoPoster(file);
      const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
      const path = `${dir}/${id}.${ext}`;
      await uploadResumable(path, file, file.type || 'video/mp4', (a, t) =>
        pb.set(`스토리 올리는 중 · ${Math.floor((a / t) * 100)}%`, (a / t) * 100),
      );
      let poster = null;
      if (meta.blob) {
        poster = `${dir}/${id}-p.jpg`;
        const { error: pe } = await DB.storage.upload(poster, meta.blob);
        if (pe) poster = null;
      }
      row = { media_path: path, media_poster: poster, kind: 'video', width: meta.w, height: meta.h, caption: caption || null, ...vis, ...keep };
    } else {
      const { blob, w, h } = await compress(file, 1440, 0.85);
      const path = `${dir}/${id}.jpg`;
      const { error } = await DB.storage.upload(path, blob);
      if (error) throw error;
      row = { media_path: path, kind: 'image', width: w, height: h, caption: caption || null, ...vis, ...keep };
    }
    const { error } = await DB.stories.insert(row);
    if (error) throw error;
    pb.set('올렸어요 ✓', 100);
    pb.done();
    if (!fr) LS.set('jia_story_vis', vis);
    await loadStories();
    renderStories();
    toast('스토리를 올렸어요 ✨');
  } catch (err) {
    pb.done();
    toast('스토리 업로드 실패: ' + (err.message || err));
  }
}
async function markStorySeen(s) {
  if (!s || S.storySeen.has(s.id)) return;
  S.storySeen.add(s.id);
  const u = S.members[s.created_by];
  if (u && u.phone === S.me.phone) return; // 내 스토리는 기록 안 함
  try {
    await DB.storyViews.insert({ story_id: s.id });
  } catch (_) {}
}
function openStoryViewer(startPhone) {
  const map = activeStoriesByPhone();
  const temps = {};
  giaRanking().forEach(r => (temps[r.phone] = r.temp));
  const phones = Object.keys(map).sort((a, b) => {
    const ua = map[a].some(s => !S.storySeen.has(s.id)),
      ub = map[b].some(s => !S.storySeen.has(s.id));
    return ub - ua || (temps[b] ?? 0) - (temps[a] ?? 0);
  });
  let pi = phones.indexOf(startPhone);
  if (pi < 0) pi = 0;
  if (!phones.length) return;
  {
    // React 스토리 보기 (web-react/src/StoryViewer.jsx), 그릇은 main.jsx Layers
    const first = map[phones[pi]],
      u0 = first.findIndex(s => !S.storySeen.has(s.id));
    svState = { react: true };
    const groupsOf = mp => phones.filter(ph => mp[ph]).map(ph => ({ phone: ph, list: mp[ph].map(storyModel) }));
    const find = id => S.stories.find(x => x.id === id);
    const svModel = {
      key: 'sv' + Date.now(),
      groups: groupsOf(map),
      pi,
      si: u0 < 0 ? 0 : u0,
      rx: STORY_RX,
      sendSvg: SVG.send,
      defVis: (d => (d.max_chon >= CMT_FO ? { ...d, max_chon: 99 } : d))(defaultCmtVis()), // 스토리 댓글에는 '친구끼리만'이 없음
      visEnv: VIS_ENV,
    };
    const svAct = {
      close: () => svClose(),
      seen: id => {
        const s = find(id);
        if (s) markStorySeen(s);
      },
      profile: u => openProfile(u),
      info: id => ({ liked: S.storyLikes.has(id), likeN: S.storyLikeCnt[id] || 0, cmtN: S.storyCmtCnt[id] || 0 }),
      like: id => {
        const s = find(id);
        if (s) storyLike(s, null);
      },
      react: (id, e) => {
        const s = find(id);
        if (s) storyReact(s, e, null);
      },
      reply: async (id, t) => {
        const s = find(id);
        if (!s) return;
        const author = S.members[s.created_by];
        if (!(await storyReply(s, t))) return;
        svClose();
        if (author) {
          setTab('chat');
          openRoom(dmRoom(author.phone));
        }
      },
      del: async id => {
        const s = find(id);
        if (!s) return null;
        try {
          const { error } = await DB.stories.deleteById(s.id);
          if (error) throw error;
          removeUnshared([s.media_path, s.media_poster]);
        } catch (e) {
          toast('삭제 실패: ' + (e.message || e));
          return null;
        }
        S.stories = S.stories.filter(x => x.id !== s.id);
        toast('스토리를 삭제했어요');
        return groupsOf(activeStoriesByPhone());
      },
      loadComments: async id => {
        let rows = [];
        try {
          const { data } = await DB.storyComments.selectByStoryId(id);
          rows = data || [];
        } catch (_) {}
        S.storyCmtCnt[id] = rows.length;
        await cmtStkSign(rows.map(c => c.sticker));
        return rows.map(c => ({
          id: c.id,
          av: avModel(c.created_by),
          name: nameOf(c.created_by),
          body: c.body,
          ...(c.sticker ? { stk: stkSrc(c.sticker) } : {}),
          ago: shortAgo(c.created_at),
          canDel: c.created_by === S.me.user_id || isParent(),
          badge:
            (c.max_chon ?? 99) !== 99 || c.vis_side
              ? c.max_chon === -1
                ? { cls: 'vb-all', text: '🔐 나만' }
                : { cls: vbClass(c.vis_side), text: '🔒 ' + visShort(c.max_chon) }
              : null,
        }));
      },
      stk: stkShare,
      addComment: async (id, t, r, sticker) => {
        try {
          const { error } = await DB.storyComments.insert({
            story_id: id,
            body: t,
            ...(sticker ? { sticker } : {}),
            max_chon: r.max_chon,
            vis_side: r.vis_side,
          });
          if (error) throw error;
          saveCmtVisDefault(r.max_chon, r.vis_side);
          return true;
        } catch (err) {
          toast('댓글 실패: ' + (err.message || err));
          return false;
        }
      },
      delComment: async cid => {
        if (!(await ask('댓글을 삭제할까요?', { ok: '삭제', bad: true }))) return false;
        const { error } = await DB.storyComments.deleteById(cid);
        if (error) {
          toast('삭제 실패: ' + error.message);
          return false;
        }
        return true;
      },
    };
    LY.sv = [{ key: 's' + ++_lyN, kind: 'storyViewer', m: svModel, act: svAct }];
    renderLayers();
    return;
  }
}
function svClear() {
  if (!svState) return;
  clearTimeout(svState.timer);
  cancelAnimationFrame(svState.raf);
  svState.timer = svState.raf = null;
}

// React 스토리 보기에 넘길 스토리 한 장 (svRender와 같은 계산)

function svClose() {
  svClear();
  if (svState) {
    if (svState.react) {
      LY.sv = [];
      renderLayers();
    } else svState.ov.remove();
    svState = null;
  }
  if (S.tab !== 'album') setTab('album');
  renderStories();
}
async function storyLike(s, btn) {
  const liked = S.storyLikes.has(s.id);
  if (liked) {
    S.storyLikes.delete(s.id);
    S.storyLikeCnt[s.id] = Math.max(0, (S.storyLikeCnt[s.id] || 1) - 1);
  } else {
    S.storyLikes.add(s.id);
    S.storyLikeCnt[s.id] = (S.storyLikeCnt[s.id] || 0) + 1;
    if (btn) {
      const fx = document.createElement('span');
      fx.className = 'sv-heartfx';
      fx.textContent = '❤️';
      btn.appendChild(fx);
      setTimeout(() => fx.remove(), 800);
    }
  }
  if (btn) {
    btn.classList.toggle('on', S.storyLikes.has(s.id));
    btn.firstChild && (btn.childNodes[0].textContent = S.storyLikes.has(s.id) ? '❤️' : '🤍');
  }
  try {
    if (liked) await DB.storyLikes.deleteByStoryIdUserId(s.id, S.me.user_id);
    else await DB.storyLikes.insert({ story_id: s.id });
  } catch (_) {}
}
async function storyReply(s, text) {
  const author = S.members[s.created_by];
  if (!author) return false;
  const thumb = (s.kind === 'video' ? s.media_poster : s.media_path) || s.media_path; // 스토리 썸네일 첨부
  const room = dmRoom(author.phone);
  if (!(await reqGate(room))) return false; // 메시지 요청이 걸린 상대면 먼저 확인
  try {
    const { error } = await DB.messages.insert({ kind: 'storyreply', body: text, room, media_path: thumb });
    if (error) throw error;
    return true;
  } catch (err) {
    toast('전송 실패: ' + (err.message || err));
    return false;
  }
}
async function storyReact(s, emoji, ov) {
  if (ov) {
    const fx = document.createElement('div');
    fx.className = 'sv-rxfx';
    fx.textContent = emoji;
    (ov.querySelector('.sv-media') || ov).appendChild(fx);
    setTimeout(() => fx.remove(), 1100);
  }
  const author = S.members[s.created_by];
  if (!author) return;
  const thumb = (s.kind === 'video' ? s.media_poster : s.media_path) || s.media_path;
  const room = dmRoom(author.phone);
  if (!(await reqGate(room))) return;
  try {
    const { error } = await DB.messages.insert({ kind: 'storyreply', body: emoji, room, media_path: thumb });
    if (error) throw error;
    toast(emoji + ' 보냈어요');
  } catch (e) {
    toast('전송 실패: ' + (e.message || e));
  }
}
function openGonggu(start = 0) {
  const L = S.gg || [];
  if (!L.length) return;
  try {
    localStorage.setItem(ggSeenKey(), ggNewest());
  } catch (_) {}
  try {
    fire(DB.rpc.gongguTrack({ p_item: null, p_kind: 'open', p_place: 'story', p_family: ggFam() }), 'gonggu');
  } catch (_) {}
  {
    const items = L.map(g => {
      const off = g.orig_price && g.price != null && g.orig_price > g.price ? Math.round((1 - g.price / g.orig_price) * 100) : 0;
      return {
        img: g.image_url || '',
        dday: ggDday(g),
        brand: g.brand || '',
        title: g.title,
        descr: g.descr || '',
        price: g.price == null ? null : { off, now: ggWon(g.price), orig: ggWon(g.orig_price) },
      };
    });
    return openReactSheet(
      'gonggu',
      { key: 'gg' + Date.now(), items, start },
      { view: i => ggTrackLater(L[i].id, 'view', 'story'), buy: i => ggOpenLink(L[i], 'story'), opened: () => renderStories() },
    );
  }
}

/* 화면 계산 story → src/models/story.js (처음 쓸 때 한 번 만듦) */
var _STORY_M = null; // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function STORY_M() {
  return (
    _STORY_M ||
    (_STORY_M = GiaReact.models.createStory({
      get S() {
        return S;
      },
      get urlOf() {
        return urlOf;
      },
      get dispUrl() {
        return dispUrl;
      },
      get shortAgo() {
        return shortAgo;
      },
      get nameOf() {
        return nameOf;
      },
      get avModel() {
        return avModel;
      },
    }))
  );
}
function storyModel(...a) {
  return STORY_M().storyModel(...a);
}
