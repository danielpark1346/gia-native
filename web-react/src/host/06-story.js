/* 스토리 */
function visRangeOpts(sel) {
    return VIS_RANGE.map(o => `<option value="${o.v}" ${o.v === String(sel) ? 'selected' : ''}>${o.t}</option>`).join('');
}

// 두 선택 묶음 HTML. opt.people=true면 '특정 사람만' 옵션 추가, opt.peopleSel=true면 그걸 기본 선택
function visPicker(id, max_chon, vis_side, opt = {}) {
  const people = !!opt.peopleSel;
  const isSelf = opt.self && max_chon === -1;
  const range = people ? '' : isSelf ? '-1' : String(max_chon ?? 99);
  const selfOpt = opt.self ? `<option value="-1" ${isSelf ? 'selected' : ''}>🔐 나만 보기 (비공개)</option>` : '';
  const peopleOpt = opt.people ? `<option value="people" ${people ? 'selected' : ''}>✅ 특정 사람만 선택</option>` : '';
  const hideSide = people || isSelf || range === '0';
  return `<div class="vispick"><select id="${id}Vis">${selfOpt}${visRangeOpts(range)}${peopleOpt}</select>` +
    `<select id="${id}Side" ${hideSide ? 'style="display:none"' : ''}>${visSideOpts(vis_side)}</select></div>`;
}
// 두 선택 읽기 → {people} 또는 {max_chon, vis_side}
function readVis(id) {
  const r = $(`#${id}Vis`).value;
  if (r === 'people') return { people: true };
  if (r === '-1') return { max_chon: -1, vis_side: null };
  if (r === '0') return { max_chon: 0, vis_side: null };
  return { max_chon: +r, vis_side: ($(`#${id}Side`)?.value) || null };
}
function nameOf(uid) { const ph = S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]); return (S.members[uid] || (ph && S.memByPhone && S.memByPhone[ph]))?.nickname || '가족'; }
/* 스토리 줄 (인스타 상단) */
function renderStories() {
  const box = $('#stories');if (!box || !S.me) return;
  const byPhone = {};
  Object.values(S.members).forEach(m => { (byPhone[m.phone] ||= []).push(m.user_id); });
  const temps = {};giaRanking().forEach(r => temps[r.phone] = r.temp);   // 전화번호별 관심온도
  const stMap = activeStoriesByPhone();
  const people = Object.entries(byPhone).map(([phone, uids]) => {
    const uid = uids.find(u => S.members[u].avatar_path) || uids[0];
    const st = stMap[phone] || [];
    return { phone, uid, uids, hasStory: st.length > 0, unseen: st.some(s => !S.storySeen.has(s.id)), temp: temps[phone] ?? 0, on: uids.some(u => S.online.has(u)), mine: uids.includes(S.me.user_id), nick: S.members[uid].nickname || '가족' };
  }).sort((a, b) => (b.mine - a.mine) || (b.on - a.on) || (b.unseen - a.unseen) || (b.temp - a.temp) || a.nick.localeCompare(b.nick, 'ko'));   // 내 스토리 → 온라인 → 안 본 스토리 → 관심랭킹순
  {   // React 스토리 줄 (Album.jsx Stories)
    const gg = (S.gg || []).length ? { img: S.gg[0].image_url || '', unseen: (localStorage.getItem(ggSeenKey()) || '') < ggNewest() } : null;
    GiaReact.openSheet(box, 'stories', { key: 'st', gg, people: people.map(p => ({ ...p, url: avUrl(p.uid) || '', ring: p.hasStory ? (p.unseen && !p.mine ? 'has unseen' : 'has') : '' })) },
      { compose: () => pickStory(), view: ph => openStoryViewer(ph), profile: u => openProfile(u), gonggu: () => openGonggu(0) });
    return;
  }
}
async function loadStories() {
  if (!S.me) return;
  try {
    const { data } = await sb.from('stories').select('*').gt('expires_at', new Date().toISOString()).order('created_at');
    S.stories = data || [];
    const paths = [...new Set(S.stories.flatMap(s => [s.media_path, s.media_poster].filter(Boolean)))];
    const imgPaths = S.stories.filter(s => s.kind !== 'video').map(s => s.media_path);
    if (paths.length) await Promise.all([signUrls(paths), signThumbs(imgPaths, 1080)]);   // 썸네일로 빠르게
    const ids = S.stories.map(s => s.id);
    if (ids.length) { const { data: v } = await sb.from('story_views').select('story_id').eq('user_id', S.me.user_id).in('story_id', ids); S.storySeen = new Set((v || []).map(x => x.story_id)); }
    else S.storySeen = new Set();
    S.storyLikes = new Set(); S.storyLikeCnt = {}; S.storyCmtCnt = {};
    if (ids.length) { try { const [{ data: lk }, { data: cm }] = await Promise.all([
        sb.from('story_likes').select('story_id,user_id').in('story_id', ids),
        sb.from('story_comments').select('story_id').in('story_id', ids)]);
      (lk || []).forEach(x => { S.storyLikeCnt[x.story_id] = (S.storyLikeCnt[x.story_id] || 0) + 1; if (x.user_id === S.me.user_id) S.storyLikes.add(x.story_id); });
      (cm || []).forEach(x => { S.storyCmtCnt[x.story_id] = (S.storyCmtCnt[x.story_id] || 0) + 1; }); } catch (_) {} }
  } catch (_) { S.stories = S.stories || []; S.storySeen = S.storySeen || new Set(); S.storyLikes = S.storyLikes || new Set(); S.storyLikeCnt = S.storyLikeCnt || {}; S.storyCmtCnt = S.storyCmtCnt || {}; }
}
function pickStory() { storyCompose(); }
function renderTextStory(text, grad) {
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, grad[0]); g.addColorStop(1, grad[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const fs = text.length > 120 ? 50 : text.length > 60 ? 66 : text.length > 24 ? 86 : 108;
  x.font = `800 ${fs}px -apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif`;
  const maxW = W - 160, lines = []; let cur = '';
  for (const ch of text) { if (ch === '\n') { lines.push(cur); cur = ''; continue; } const t = cur + ch; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = ch; } else cur = t; }
  if (cur) lines.push(cur);
  const lh = fs * 1.32, total = lines.length * lh, startY = H / 2 - total / 2 + lh / 2;
  x.shadowColor = 'rgba(0,0,0,.22)'; x.shadowBlur = 14; x.shadowOffsetY = 3;
  lines.forEach((ln, i) => x.fillText(ln, W / 2, startY + i * lh));
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
}
function storyCompose(initFile) {
  openReactSheet('story', { key: 'st' + Date.now(), file: initFile || null, lastVis: LS.get('jia_story_vis', { max_chon: 99, vis_side: null }), bgs: STORY_BGS, visEnv: VIS_ENV, tagEnv: reactTagEnv() }, {
    toast, who: whoCanSee, pickMedia: pickOneMedia,
    editPhoto: f => new Promise(ok => openPhotoEditor(f, blob => ok(editedFile(blob)))),
    trimVideo: f => new Promise(ok => openVideoTrimmer(f, nf => ok(nf || null))),
    submit: async ({ file, cap, text, bg, vis, keep, category, tags }) => {
      const ko = { keep, category, tags };
      if (file) { closeModal(); uploadStory(file, vis, cap, ko); return; }
      const blob = await renderTextStory(text, STORY_BGS[bg]); closeModal(); uploadStory(new File([blob], 'text.jpg', { type: 'image/jpeg' }), vis, '', ko); },
  });
  return;
  function draw() {
    const has = !!st.file, vid = has && st.file.type.startsWith('video/'), url = has ? URL.createObjectURL(st.file) : '';
    const lastVis = LS.get('jia_story_vis', { max_chon: 99, vis_side: null });
    const pickMediaBtn = `<button class="ghost" id="stMedia">${has ? '🔄 다른 사진·영상' : '📷 사진·영상 추가'}</button>`;
    openModal(`<div class="sheet-h"><h3>✨ 스토리 올리기</h3><button data-close>✕</button></div>
      ${has
        ? `<div class="st-prev">${vid ? `<video src="${url}" muted autoplay loop playsinline></video>` : `<img src="${url}" alt="">`}</div>
           <div class="row" style="margin-top:10px">${vid ? `<button class="ghost" id="stTrim">✂️ 영상 다듬기</button>` : `<button class="ghost" id="stEdit">✏️ 편집</button>`}${pickMediaBtn}</div>
           <input id="stCap" placeholder="문구 추가 (선택)" maxlength="140" style="margin-top:10px">`
        : `<div class="txst-prev" id="txstPrev"><textarea id="txstTxt" placeholder="내용을 입력하거나, 아래에서 사진·영상을 넣어요…" maxlength="280"></textarea></div>
           <div class="row" style="margin-top:10px"><button class="ghost" id="txstBg">🎨 배경</button>${pickMediaBtn}</div>`}
      <label style="margin-top:10px">누가 볼 수 있나요? (공개 범위)</label>${visPicker('st', lastVis.max_chon ?? 99, lastVis.vis_side)}
      <p class="muted" id="stWho" style="font-size:12px;margin:6px 2px 0"></p>
      <label class="st-keeptog" style="display:flex;align-items:center;gap:9px;margin-top:12px;font-size:13.5px;cursor:pointer"><input type="checkbox" id="stKeepPost" ${st.keep ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--accent);flex:none"> <span>24시간 뒤 <b>게시물로 남기기</b> (그 날짜 앨범에 자동 저장)</span></label>
      <div id="stTagWrap" class="${st.keep ? '' : 'hidden'}" style="margin-top:8px"><label>해시태그</label>${tagEditorHTML('stTags', true, [])}</div>
      <div class="row" style="margin-top:12px"><button class="primary" id="stGo">스토리 올리기</button></div>
      <p class="muted" style="font-size:12px;text-align:center;margin-top:8px">24시간 뒤 사라져요 · <b>게시물로 남기기</b>를 켜면 그 날짜 앨범에 자동 저장돼요</p>`, () => {
      const who = () => { const r = readVis('st'); const el = $('#stWho'); if (el) el.textContent = `볼 수 있는 가족: ${whoCanSee(r.max_chon, r.vis_side).join(', ')}`; };
      who(); $('#stVis').onchange = who; $('#stSide') && ($('#stSide').onchange = who);
      const teStory = bindTagEditor('stTags');
      const kp = $('#stKeepPost'); kp.onchange = () => { st.keep = kp.checked; $('#stTagWrap').classList.toggle('hidden', !kp.checked); };
      $('#stMedia').onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*';
        inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) { if (url) URL.revokeObjectURL(url); st.file = f; draw(); } }; inp.click(); };
      if (!has) { const prev = $('#txstPrev'), apply = () => { prev.style.background = `linear-gradient(135deg,${STORY_BGS[st.bg][0]},${STORY_BGS[st.bg][1]})`; };
        apply(); $('#txstBg').onclick = () => { st.bg = (st.bg + 1) % STORY_BGS.length; apply(); }; }
      const ed = $('#stEdit'); if (ed) ed.onclick = () => openPhotoEditor(st.file, blob => { st.file = editedFile(blob); if (url) URL.revokeObjectURL(url); draw(); });
      const trim = $('#stTrim'); if (trim) trim.onclick = () => openVideoTrimmer(st.file, nf => { if (nf) st.file = nf; if (url) URL.revokeObjectURL(url); draw(); });
      $('#stGo').onclick = async () => { const r = readVis('st'), vis = { max_chon: r.max_chon, vis_side: r.vis_side }, keep = $('#stKeepPost').checked;
        if (st.file) { const cap = ($('#stCap') ? $('#stCap').value.trim() : ''); const td = keep ? teStory.get(cap) : null;
          if (url) URL.revokeObjectURL(url); closeModal(); uploadStory(st.file, vis, cap, { keep, category: td?.category, tags: td?.tags }); }
        else { const t = ($('#txstTxt') ? $('#txstTxt').value.trim() : ''); if (!t) return toast('내용을 입력하거나 사진·영상을 넣어주세요'); const td = keep ? teStory.get(t) : null;
          const blob = await renderTextStory(t, STORY_BGS[st.bg]); closeModal(); uploadStory(new File([blob], 'text.jpg', { type: 'image/jpeg' }), vis, '', { keep, category: td?.category, tags: td?.tags }); } };
    });
  }
}
async function uploadStory(file, vis, caption, keepOpts) {
  const id = crypto.randomUUID(), vid = file.type.startsWith('video/'), dir = `${S.me.user_id}/story`;
  const keep = keepOpts && keepOpts.keep ? { keep_as_post: true, post_category: keepOpts.category || 'baby', post_tags: keepOpts.tags || [] } : {};
  const pb = progressBar('스토리 올리는 중…');
  try {
    let row;
    if (vid) {
      const meta = await videoPoster(file);
      const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
      const path = `${dir}/${id}.${ext}`;
      await uploadResumable(path, file, file.type || 'video/mp4', (a, t) => pb.set(`스토리 올리는 중 · ${Math.floor(a / t * 100)}%`, a / t * 100));
      let poster = null; if (meta.blob) { poster = `${dir}/${id}-p.jpg`; const { error: pe } = await sb.storage.from('photos').upload(poster, meta.blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (pe) poster = null; }
      row = { media_path: path, media_poster: poster, kind: 'video', width: meta.w, height: meta.h, caption: caption || null, ...vis, ...keep };
    } else {
      const { blob, w, h } = await compress(file, 1440, 0.85);
      const path = `${dir}/${id}.jpg`;
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error;
      row = { media_path: path, kind: 'image', width: w, height: h, caption: caption || null, ...vis, ...keep };
    }
    const { error } = await sb.from('stories').insert(row); if (error) throw error;
    pb.set('올렸어요 ✓', 100); pb.done();
    LS.set('jia_story_vis', vis);
    await loadStories(); renderStories(); toast('스토리를 올렸어요 ✨');
  } catch (err) { pb.done(); toast('스토리 업로드 실패: ' + (err.message || err)); }
}
async function markStorySeen(s) {
  if (!s || S.storySeen.has(s.id)) return;
  S.storySeen.add(s.id);
  const u = S.members[s.created_by]; if (u && u.phone === S.me.phone) return;   // 내 스토리는 기록 안 함
  try { await sb.from('story_views').insert({ story_id: s.id }); } catch (_) {}
}
function openStoryViewer(startPhone) {
  const map = activeStoriesByPhone();
  const temps = {};giaRanking().forEach(r => temps[r.phone] = r.temp);
  const phones = Object.keys(map).sort((a, b) => {
    const ua = map[a].some(s => !S.storySeen.has(s.id)), ub = map[b].some(s => !S.storySeen.has(s.id));
    return (ub - ua) || ((temps[b] ?? 0) - (temps[a] ?? 0));
  });
  let pi = phones.indexOf(startPhone);if (pi < 0) pi = 0;
  if (!phones.length) return;
  {   // React 스토리 보기 (web-react/src/StoryViewer.jsx), 그릇은 main.jsx Layers
    const first = map[phones[pi]], u0 = first.findIndex(s => !S.storySeen.has(s.id));
    svState = { react: true };
    const groupsOf = mp => phones.filter(ph => mp[ph]).map(ph => ({ phone: ph, list: mp[ph].map(storyModel) }));
    const find = id => S.stories.find(x => x.id === id);
    const svModel = { key: 'sv' + Date.now(), groups: groupsOf(map), pi, si: u0 < 0 ? 0 : u0, rx: STORY_RX, sendSvg: SVG.send, defVis: defaultCmtVis(), visEnv: VIS_ENV };
    const svAct = {
      close: () => svClose(), seen: id => { const s = find(id); if (s) markStorySeen(s); }, profile: u => openProfile(u),
      info: id => ({ liked: S.storyLikes.has(id), likeN: S.storyLikeCnt[id] || 0, cmtN: S.storyCmtCnt[id] || 0 }),
      like: id => { const s = find(id); if (s) storyLike(s, null); }, react: (id, e) => { const s = find(id); if (s) storyReact(s, e, null); },
      reply: async (id, t) => { const s = find(id); if (!s) return; const author = S.members[s.created_by]; await storyReply(s, t); svClose(); if (author) { setTab('chat'); openRoom(dmRoom(author.phone)); } },
      del: async id => { const s = find(id); if (!s) return null;
        try { await sb.from('stories').delete().eq('id', s.id); removeUnshared([s.media_path, s.media_poster]); } catch (_) {}
        S.stories = S.stories.filter(x => x.id !== s.id); toast('스토리를 삭제했어요'); return groupsOf(activeStoriesByPhone()); },
      loadComments: async id => { let rows = []; try { const { data } = await sb.from('story_comments').select('*').eq('story_id', id).order('created_at'); rows = data || []; } catch (_) {}
        S.storyCmtCnt[id] = rows.length;
        return rows.map(c => ({ id: c.id, av: avModel(c.created_by), name: nameOf(c.created_by), body: c.body, ago: shortAgo(c.created_at), canDel: c.created_by === S.me.user_id || isParent(),
          badge: (c.max_chon ?? 99) !== 99 || c.vis_side ? (c.max_chon === -1 ? { cls: 'vb-all', text: '🔐 나만' } : { cls: vbClass(c.vis_side), text: '🔒 ' + visShort(c.max_chon) }) : null })); },
      addComment: async (id, t, r) => { try { const { error } = await sb.from('story_comments').insert({ story_id: id, body: t, max_chon: r.max_chon, vis_side: r.vis_side }); if (error) throw error; saveCmtVisDefault(r.max_chon, r.vis_side); return true; }
        catch (err) { toast('댓글 실패: ' + (err.message || err)); return false; } },
      delComment: async cid => { if (!confirm('댓글을 삭제할까요?')) return false; await sb.from('story_comments').delete().eq('id', cid); return true; } };
    LY.sv = [{ key: 's' + (++_lyN), kind: 'storyViewer', m: svModel, act: svAct }]; renderLayers();
    return;
  }
}
function svClear() { if (!svState) return; clearTimeout(svState.timer); cancelAnimationFrame(svState.raf); svState.timer = svState.raf = null; }

// React 스토리 보기에 넘길 스토리 한 장 (svRender와 같은 계산)
function storyModel(s) { const uid = s.created_by, vid = s.kind === 'video';
  return { id: s.id, uid, mine: S.members[uid]?.phone === S.me.phone, vid, src: urlOf(s.media_path), poster: s.media_poster ? urlOf(s.media_poster) : '', imgSrc: vid ? '' : dispUrl(s.media_path, 1080),
    caption: s.caption || '', ago: shortAgo(s.created_at), name: nameOf(uid), av: avModel(uid) }; }

function svClose() { svClear(); if (svState) { if (svState.react) { LY.sv = []; renderLayers(); } else svState.ov.remove(); svState = null; } if (S.tab !== 'album') setTab('album'); renderStories(); }
function svGo(dp, ds) {   // dp:사람이동, ds:스토리이동
  if (!svState) return; svClear();
  let { pi, si, phones, map } = svState;
  if (ds) { si += ds; const list = map[phones[pi]];
    if (si >= list.length) { pi++; si = 0; } else if (si < 0) { pi--; si = pi >= 0 ? map[phones[pi]].length - 1 : 0; } }
  if (dp) { pi += dp; si = 0; }
  if (pi < 0) { svState.pi = 0; svState.si = 0; return svRender(); }
  if (pi >= phones.length) return svClose();
  svState.pi = pi; svState.si = Math.max(0, si); svRender();
}
function svRender() {
  const { ov, phones, map, pi, si } = svState;
  const phone = phones[pi], list = map[phone], s = list[si];
  if (!s) return svClose();
  const uid = s.created_by, mine = S.members[uid]?.phone === S.me.phone, vid = s.kind === 'video';
  const src = urlOf(s.media_path), poster = s.media_poster ? urlOf(s.media_poster) : '';
  const imgSrc = vid ? '' : dispUrl(s.media_path, 1080);   // 썸네일 우선(빠름)
  const liked = S.storyLikes.has(s.id), likeN = S.storyLikeCnt[s.id] || 0, cmtN = S.storyCmtCnt[s.id] || 0;
  // 다음 스토리 미리 불러오기
  const nxt = list[si + 1] || (map[phones[pi + 1]] || [])[0];
  if (nxt && nxt.kind !== 'video') { const im = new Image(); im.src = dispUrl(nxt.media_path, 1080); }
  ov.innerHTML = `
    <div class="sv-bars">${list.map((_, i) => `<div class="sv-bar"><i style="width:${i < si ? 100 : 0}%"></i></div>`).join('')}</div>
    <div class="sv-hd">${avHTML(uid, 'av-s')}<b>${esc(nameOf(uid))}</b><small>${shortAgo(s.created_at)} 전</small><button class="sv-x">✕</button></div>
    <div class="sv-media">
      ${vid ? `<video src="${src}" ${poster ? `poster="${poster}"` : ''} autoplay playsinline webkit-playsinline></video>` : `<img src="${imgSrc}" onerror="this.onerror=null;this.src='${src}'" alt="">`}
      ${s.caption ? `<div class="sv-cap">${esc(s.caption)}</div>` : ''}
      <div class="sv-nav"><div data-nav="prev"></div><div data-nav="next"></div></div>
    </div>
    <div class="sv-foot">${mine
      ? `<div class="sv-mine"><button class="sv-cmtbtn">💬 댓글 ${cmtN}</button><span class="sv-cnt">❤️ ${likeN}</span><button class="sv-del">🗑️ 삭제</button></div>`
      : `<div class="sv-rxs">${STORY_RX.map(e => `<button class="sv-rx" data-e="${e}">${e}</button>`).join('')}</div>
         <div class="sv-inrow"><input class="sv-reply" placeholder="${esc(nameOf(uid))}에게 메시지 보내기…" maxlength="300" enterkeyhint="send">
         <button class="sv-send" title="보내기">${SVG.send}</button>
         <button class="sv-cmtbtn ic" title="댓글">💬${cmtN ? `<i>${cmtN}</i>` : ''}</button>
         <button class="sv-like ${liked ? 'on' : ''}" title="좋아요">${liked ? '❤️' : '🤍'}</button></div>`}</div>`;
  markStorySeen(s);
  const bar = ov.querySelectorAll('.sv-bar i')[si];
  ov.querySelector('.sv-x').onclick = svClose;
  ov.querySelector('.sv-hd').onclick = e => { if (e.target.closest('.sv-x')) return; svClose(); openProfile(uid); };   // 상단 프로필 누르면 프로필 페이지
  ov.querySelector('[data-nav="prev"]').onclick = () => svGo(0, -1);
  ov.querySelector('[data-nav="next"]').onclick = () => svGo(0, 1);
  const del = ov.querySelector('.sv-del'); if (del) del.onclick = async () => {
    if (!confirm('이 스토리를 삭제할까요?')) return; svClear();
    try { await sb.from('stories').delete().eq('id', s.id); removeUnshared([s.media_path, s.media_poster]); } catch (_) {}
    S.stories = S.stories.filter(x => x.id !== s.id); toast('스토리를 삭제했어요');
    const nm = activeStoriesByPhone(); if (!nm[phone]) return svClose();
    svState.map = nm; if (svState.si >= (nm[phone] || []).length) svState.si = 0; svRender();
  };
  const likeBtn = ov.querySelector('.sv-like'); if (likeBtn) likeBtn.onclick = () => storyLike(s, likeBtn);
  ov.querySelectorAll('.sv-rx').forEach(rb => rb.onclick = () => storyReact(s, rb.dataset.e, ov));   // 빠른 이모지 반응
  const cmtBtn = ov.querySelector('.sv-cmtbtn'); if (cmtBtn) cmtBtn.onclick = () => openStoryComments(s, ov);
  const reply = ov.querySelector('.sv-reply'), sendB = ov.querySelector('.sv-send');
  if (reply) {
    reply.onfocus = () => svClear();   // 타이핑 중엔 멈춤
    const doSend = async () => { const t = reply.value.trim(); if (!t) return; reply.value = ''; reply.blur();
      const author = S.members[uid]; await storyReply(s, t); svClose(); if (author) { setTab('chat'); openRoom(dmRoom(author.phone)); } };   // 보내고 그 방으로 이동
    sendB.onmousedown = e => e.preventDefault();
    sendB.onclick = doSend;
    reply.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); doSend(); } };
  }
  if (vid) {
    const v = ov.querySelector('video');
    v.ontimeupdate = () => { if (v.duration) bar.style.width = (v.currentTime / v.duration * 100) + '%'; };
    v.onended = () => svGo(0, 1); v.play().catch(() => {});
  } else {
    const img = ov.querySelector('.sv-media img'), DUR = 5000;
    const start = () => { if (!svState) return; const t0 = performance.now();
      const tick = now => { if (!svState) return; const p = Math.min(1, (now - t0) / DUR); bar.style.width = (p * 100) + '%'; if (p < 1) svState.raf = requestAnimationFrame(tick); else svGo(0, 1); };
      svState.raf = requestAnimationFrame(tick); };
    if (img && img.complete && img.naturalWidth) start();   // 캐시됨
    else if (img) {
      const fs = setTimeout(start, 8000);   // 끝까지 로딩 실패해도 멈춰있지 않게
      img.addEventListener('load', () => { clearTimeout(fs); start(); }, { once: true });
      // error 시엔 바로 진행하지 않음: onerror 가 원본으로 폴백 → 그 load 를 기다림
    }
    else start();
  }
}
async function storyLike(s, btn) {
  const liked = S.storyLikes.has(s.id);
  if (liked) { S.storyLikes.delete(s.id); S.storyLikeCnt[s.id] = Math.max(0, (S.storyLikeCnt[s.id] || 1) - 1); }
  else { S.storyLikes.add(s.id); S.storyLikeCnt[s.id] = (S.storyLikeCnt[s.id] || 0) + 1;
    if (btn) { const fx = document.createElement('span'); fx.className = 'sv-heartfx'; fx.textContent = '❤️'; btn.appendChild(fx); setTimeout(() => fx.remove(), 800); } }
  if (btn) { btn.classList.toggle('on', S.storyLikes.has(s.id)); btn.firstChild && (btn.childNodes[0].textContent = S.storyLikes.has(s.id) ? '❤️' : '🤍'); }
  try { if (liked) await sb.from('story_likes').delete().eq('story_id', s.id).eq('user_id', S.me.user_id);
    else await sb.from('story_likes').insert({ story_id: s.id }); } catch (_) {}
}
async function storyReply(s, text) {
  const author = S.members[s.created_by]; if (!author) return;
  const thumb = (s.kind === 'video' ? s.media_poster : s.media_path) || s.media_path;   // 스토리 썸네일 첨부
  try { const { error } = await sb.from('messages').insert({ kind: 'storyreply', body: text, room: dmRoom(author.phone), media_path: thumb }); if (error) throw error; }
  catch (err) { toast('전송 실패: ' + (err.message || err)); }
}
// 스토리 자체 댓글 (게시물 댓글처럼 · 공개 범위 설정 가능)
function openStoryComments(s, ov) {
  svClear(); ov.querySelector('.sv-cmts')?.remove();
  const dv = defaultCmtVis();
  const panel = document.createElement('div'); panel.className = 'sv-cmts';
  panel.innerHTML = `<div class="sc-h"><b>💬 댓글</b><button class="sc-x">✕</button></div>
    <div class="sc-list" id="scList"><p class="muted" style="padding:14px 2px">불러오는 중…</p></div>
    <div class="sc-foot">
      <div class="sc-visrow"><span class="muted" style="font-size:12px">공개 범위</span>${visPicker('sc', dv.max_chon, dv.vis_side)}</div>
      <div class="sc-inrow"><input id="scIn" placeholder="댓글 달기…" maxlength="300" enterkeyhint="send"><button id="scSend">게시</button></div>
    </div>`;
  ov.appendChild(panel);
  panel.querySelector('.sc-x').onclick = () => { panel.remove(); svRender(); };
  const load = async () => {
    let rows = []; try { const { data } = await sb.from('story_comments').select('*').eq('story_id', s.id).order('created_at'); rows = data || []; } catch (_) {}
    S.storyCmtCnt[s.id] = rows.length;
    const list = panel.querySelector('#scList'); if (!list) return;
    list.innerHTML = rows.length ? rows.map(c => `<div class="sc-item">${avHTML(c.created_by, 'av-m')}
      <div class="sc-bd"><b>${esc(nameOf(c.created_by))}</b> <span class="sc-tx">${esc(c.body)}</span><div><small>${shortAgo(c.created_at)} 전${(c.max_chon ?? 99) !== 99 || c.vis_side ? ' · ' + visBadge(c.max_chon, c.vis_side) : ''}</small></div></div>
      ${(c.created_by === S.me.user_id || isParent()) ? `<button class="sc-del" data-cd="${c.id}">🗑</button>` : ''}</div>`).join('')
      : '<p class="muted" style="padding:14px 2px">아직 댓글이 없어요. 첫 댓글을 남겨보세요!</p>';
    list.querySelectorAll('[data-cd]').forEach(b => b.onclick = async () => { if (!confirm('댓글을 삭제할까요?')) return; await sb.from('story_comments').delete().eq('id', b.dataset.cd); load(); });
    list.scrollTop = list.scrollHeight;
  };
  load();
  const send = async () => { const inp = panel.querySelector('#scIn'), t = inp.value.trim(); if (!t) return; const r = readVis('sc');
    inp.value = ''; try { const { error } = await sb.from('story_comments').insert({ story_id: s.id, body: t, max_chon: r.max_chon, vis_side: r.vis_side }); if (error) throw error; saveCmtVisDefault(r.max_chon, r.vis_side); } catch (err) { toast('댓글 실패: ' + (err.message || err)); inp.value = t; return; } load(); };
  panel.querySelector('#scSend').onclick = send;
  panel.querySelector('#scIn').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } };
}
async function storyReact(s, emoji, ov) {
  if (ov) { const fx = document.createElement('div'); fx.className = 'sv-rxfx'; fx.textContent = emoji; (ov.querySelector('.sv-media') || ov).appendChild(fx); setTimeout(() => fx.remove(), 1100); }
  const author = S.members[s.created_by]; if (!author) return;
  const thumb = (s.kind === 'video' ? s.media_poster : s.media_path) || s.media_path;
  try { await sb.from('messages').insert({ kind: 'storyreply', body: emoji, room: dmRoom(author.phone), media_path: thumb }); toast(emoji + ' 보냈어요'); } catch (_) {}
}
function openGonggu(start = 0) {
  const L = S.gg || [];if (!L.length) return;
  try { localStorage.setItem(ggSeenKey(), ggNewest()); } catch (_) {}
  try { sb.rpc('gonggu_track', { p_item: null, p_kind: 'open', p_place: 'story', p_family: ggFam() }); } catch (_) {}
  {
    const items = L.map(g => { const off = g.orig_price && g.price != null && g.orig_price > g.price ? Math.round((1 - g.price / g.orig_price) * 100) : 0;
      return { img: g.image_url || '', dday: ggDday(g), brand: g.brand || '', title: g.title, descr: g.descr || '', price: g.price == null ? null : { off, now: ggWon(g.price), orig: ggWon(g.orig_price) } }; });
    return openReactSheet('gonggu', { key: 'gg' + Date.now(), items, start }, { view: i => ggTrackLater(L[i].id, 'view', 'story'), buy: i => ggOpenLink(L[i], 'story'), opened: () => renderStories() });
  }
}

// 파일 지우기: 다른 게시물·메시지·스토리가 같이 쓰는 파일은 남김
// (게시물 공유·스토리 답장 메시지는 원본 사진 파일을 그대로 가리켜서, 무조건 지우면 원본이 깨짐)
async function removeUnshared(paths) {
  paths = [...new Set((paths || []).filter(Boolean))]; if (!paths.length) return;
  try {
    // 서버가 공개범위와 상관없이 전체에서 확인 (내가 못 보는 글이 쓰는 파일도 지키기)
    const { data: inUse, error } = await sb.rpc('paths_in_use', { p_paths: paths }); if (error) throw error;
    const used = new Set(inUse || []);
    const gone = paths.filter(p => !used.has(p));
    if (gone.length) await sb.storage.from('photos').remove(gone);
  } catch (e) { console.warn('removeUnshared', e); }   // 확인이 안 되면 지우지 않음(안전 쪽)
}
// 화면 아래 진행률 표시
function progressBar(label) {
  {   // React 진행 바 (Album.jsx UpProg, 그릇은 main.jsx Layers)
    const st = { key: 'u', txt: label, pct: 0 }; const draw = hidden => { LY.prog = { hidden: !!hidden, kind: 'upProg', m: { ...st }, act: {} }; renderLayers(); }; draw();
    return { set: (txt, pct) => { st.txt = txt; st.pct = pct || 0; draw(); }, done: () => setTimeout(() => draw(true), 600) };
  }
}
function openGrowthHistory() {
  const list = S.growth || [], canRec = isParent() || isGod();
  const birth = S.fam.baby_birth;
  return openReactSheet('growthHistory', { key: 'gh' + Date.now(), canRec, chart: growthChartModel(list, birth), rows: list.map(g => { const d = String(g.measured_on).slice(0, 10);
      const age = birth ? Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(String(birth).slice(0, 10) + 'T00:00:00Z')) / 864e5) : null;
      return { id: g.id, date: fmtDate(d), age: age != null && age >= 0 ? age : null,
        v: `${g.height_cm != null ? `📏 ${g.height_cm}cm` : ''}${g.weight_kg != null && g.height_cm != null ? ' · ' : ''}${g.weight_kg != null ? `⚖️ ${g.weight_kg}kg` : ''}` }; }) },
    { add: () => { closeModal(); openGrowthModal(); }, edit: id => { const g = (S.growth || []).find(x => x.id === id); closeModal(); openGrowthModal(g); } }, true);
}
function avHTML(uid, cls = 'av') {
  const u = avUrl(uid), n = nameOf(uid);
  return u ? `<img class="${cls}" src="${u}" alt="" data-act="prof" data-u="${uid}">`
           : `<span class="${cls}" data-act="prof" data-u="${uid}">${esc(n.slice(0, 1))}</span>`;
}
function samePerson(uid) { const ph = S.members[uid]?.phone; return Object.values(S.members).filter(m => m.phone === ph).map(m => m.user_id); }
async function openVisitHistory(uids, m) {
  const visits = uids.reduce((a, u) => a + (S.members[u]?.visit_count || 0), 0);
  const active = uids.reduce((a, u) => a + (S.members[u]?.active_sec || 0), 0);
  const seenTs = uids.map(u => S.members[u]?.last_seen).filter(Boolean).sort().pop();
  const daysAway = seenTs ? Math.floor((Date.now() - seenTs) / 864e5) : null;
  const pc = S.mstats ? mstat('posts', uids) : S.posts.filter(p => uids.includes(p.created_by)).length;
  const cc = uids.reduce((a, u) => a + ((S.cmtByUid || {})[u] || 0), 0);
  const lk = S.mstats ? mstat('likeGave', uids) : S.posts.reduce((a, p) => a + (p.post_likes || []).filter(l => uids.includes(l.user_id)).length, 0);
  const sc = (S.stories || []).filter(s => uids.includes(s.created_by)).length;
  const temp = giaTemp(visits, active, daysAway, pc, cc, lk, sc), band = tempBand(temp);
  const lead = familyLeaders(), vk = lead.visitKing === m.phone, tk = lead.timeKing === m.phone;
  {
    const badges = FAM_BADGES.filter(d => m.phone && lead[d[0]] === m.phone).map(d => ({ cls: d[3], i: d[1], t: d[2] }));
    const rank = giaRanking().map(r => ({ uid: r.uid, url: avUrl(r.uid) || '', av: nameOf(r.uid), name: r.nick || '가족', mine: r.phone === m.phone, temp: r.temp, band: tempBand(r.temp) }));
    return openReactSheet('visitHistory', { key: m.phone + ':' + Date.now(), nick: m.nickname || '가족', temp, band, badges, visits, dur: fmtDur(active), rank }, {
      open: u => { const mm = S.members[u]; if (mm) openVisitHistory(samePerson(u), mm); },
      load: async () => {
        let rows = []; try { const { data } = await sb.from('visit_log').select('visited_at').in('user_id', uids).order('visited_at', { ascending: false }).limit(120); rows = data || []; } catch (_) {}
        const now = Date.now();
        const d7 = rows.filter(r => now - new Date(r.visited_at) < 7 * 864e5).length, d14 = rows.filter(r => { const g = now - new Date(r.visited_at); return g >= 7 * 864e5 && g < 14 * 864e5; }).length;
        const note = daysAway != null && daysAway >= 7 ? { t: `🥀 ${daysAway}일째 안 왔어요 · 지아가 보고 싶대요`, c: '#E8893B' } : d7 >= 3 && d7 > d14 ? { t: '🔥 요즘 자주 와요!', c: '#FF5FA2' }
          : d14 > 0 && d7 < d14 ? { t: '📉 요즘 좀 뜸해졌어요', c: '#E8893B' } : { t: '🙂 꾸준히 오고 있어요', c: '#49C17A' };
        const byDay = {}; rows.forEach(r => { const k = dkey(r.visited_at); byDay[k] = (byDay[k] || 0) + 1; });
        const days = Object.keys(byDay).sort().reverse().slice(0, 30).map(k => { const d = new Date(k + 'T00:00:00+09:00'); return { label: `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`, n: byDay[k] }; });
        return { note, days }; } }, true);
  }
}

async function react(mid, emoji) {
  const list = (S.rx[mid] ||= []); const mine = list.find(r => r.user_id === S.me.user_id);
  if (mine && mine.emoji === emoji) { S.rx[mid] = list.filter(r => r !== mine); renderChat();
    await sb.from('message_reactions').delete().eq('message_id', mid).eq('user_id', S.me.user_id); return; }
  if (mine) mine.emoji = emoji; else list.push({ message_id: mid, user_id: S.me.user_id, emoji });
  renderChat();
  await sb.from('message_reactions').upsert({ message_id: mid, user_id: S.me.user_id, emoji });
}
