/* 스토리 */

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
    GiaReact.live(box, 'stories', { get: () => ({ key: 'st', gg, people: people.map(p => ({ ...p, url: avUrl(p.uid) || '', ring: p.hasStory ? (p.unseen && !p.mine ? 'has unseen' : 'has') : '' })) }) }, { compose: () => pickStory(), view: ph => openStoryViewer(ph), profile: u => openProfile(u), gonggu: () => openGonggu(0) });
    return;
  }
}
// 스토리 데이터는 web-react/src/data/storyData.js 가 맡음
function STORY_DATA() { return STORY_DATA.v || (STORY_DATA.v = GiaReact.storyData.createStoryData({ db: DB, st: S, sign: signUrls, signThumbs })); }
function loadStories() { return STORY_DATA().load(); }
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
      let poster = null; if (meta.blob) { poster = `${dir}/${id}-p.jpg`; const { error: pe } = await DB.storage.upload(poster, meta.blob); if (pe) poster = null; }
      row = { media_path: path, media_poster: poster, kind: 'video', width: meta.w, height: meta.h, caption: caption || null, ...vis, ...keep };
    } else {
      const { blob, w, h } = await compress(file, 1440, 0.85);
      const path = `${dir}/${id}.jpg`;
      const { error } = await DB.storage.upload(path, blob); if (error) throw error;
      row = { media_path: path, kind: 'image', width: w, height: h, caption: caption || null, ...vis, ...keep };
    }
    const { error } = await DB.stories.insert(row); if (error) throw error;
    pb.set('올렸어요 ✓', 100); pb.done();
    LS.set('jia_story_vis', vis);
    await loadStories(); renderStories(); toast('스토리를 올렸어요 ✨');
  } catch (err) { pb.done(); toast('스토리 업로드 실패: ' + (err.message || err)); }
}
async function markStorySeen(s) {
  if (!s || S.storySeen.has(s.id)) return;
  S.storySeen.add(s.id);
  const u = S.members[s.created_by]; if (u && u.phone === S.me.phone) return;   // 내 스토리는 기록 안 함
  try { await DB.storyViews.insert({ story_id: s.id }); } catch (_) {}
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
        try { await DB.stories.deleteById(s.id); removeUnshared([s.media_path, s.media_poster]); } catch (_) {}
        S.stories = S.stories.filter(x => x.id !== s.id); toast('스토리를 삭제했어요'); return groupsOf(activeStoriesByPhone()); },
      loadComments: async id => { let rows = []; try { const { data } = await DB.storyComments.selectByStoryId(id); rows = data || []; } catch (_) {}
        S.storyCmtCnt[id] = rows.length;
        return rows.map(c => ({ id: c.id, av: avModel(c.created_by), name: nameOf(c.created_by), body: c.body, ago: shortAgo(c.created_at), canDel: c.created_by === S.me.user_id || isParent(),
          badge: (c.max_chon ?? 99) !== 99 || c.vis_side ? (c.max_chon === -1 ? { cls: 'vb-all', text: '🔐 나만' } : { cls: vbClass(c.vis_side), text: '🔒 ' + visShort(c.max_chon) }) : null })); },
      addComment: async (id, t, r) => { try { const { error } = await DB.storyComments.insert({ story_id: id, body: t, max_chon: r.max_chon, vis_side: r.vis_side }); if (error) throw error; saveCmtVisDefault(r.max_chon, r.vis_side); return true; }
        catch (err) { toast('댓글 실패: ' + (err.message || err)); return false; } },
      delComment: async cid => { if (!confirm('댓글을 삭제할까요?')) return false; await DB.storyComments.deleteById(cid); return true; } };
    LY.sv = [{ key: 's' + (++_lyN), kind: 'storyViewer', m: svModel, act: svAct }]; renderLayers();
    return;
  }
}
function svClear() { if (!svState) return; clearTimeout(svState.timer); cancelAnimationFrame(svState.raf); svState.timer = svState.raf = null; }

// React 스토리 보기에 넘길 스토리 한 장 (svRender와 같은 계산)

function svClose() { svClear(); if (svState) { if (svState.react) { LY.sv = []; renderLayers(); } else svState.ov.remove(); svState = null; } if (S.tab !== 'album') setTab('album'); renderStories(); }
async function storyLike(s, btn) {
  const liked = S.storyLikes.has(s.id);
  if (liked) { S.storyLikes.delete(s.id); S.storyLikeCnt[s.id] = Math.max(0, (S.storyLikeCnt[s.id] || 1) - 1); }
  else { S.storyLikes.add(s.id); S.storyLikeCnt[s.id] = (S.storyLikeCnt[s.id] || 0) + 1;
    if (btn) { const fx = document.createElement('span'); fx.className = 'sv-heartfx'; fx.textContent = '❤️'; btn.appendChild(fx); setTimeout(() => fx.remove(), 800); } }
  if (btn) { btn.classList.toggle('on', S.storyLikes.has(s.id)); btn.firstChild && (btn.childNodes[0].textContent = S.storyLikes.has(s.id) ? '❤️' : '🤍'); }
  try { if (liked) await DB.storyLikes.deleteByStoryIdUserId(s.id, S.me.user_id);
    else await DB.storyLikes.insert({ story_id: s.id }); } catch (_) {}
}
async function storyReply(s, text) {
  const author = S.members[s.created_by]; if (!author) return;
  const thumb = (s.kind === 'video' ? s.media_poster : s.media_path) || s.media_path;   // 스토리 썸네일 첨부
  try { const { error } = await DB.messages.insert(
    { kind: 'storyreply', body: text, room: dmRoom(author.phone), media_path: thumb }
  ); if (error) throw error; }
  catch (err) { toast('전송 실패: ' + (err.message || err)); }
}
async function storyReact(s, emoji, ov) {
  if (ov) { const fx = document.createElement('div'); fx.className = 'sv-rxfx'; fx.textContent = emoji; (ov.querySelector('.sv-media') || ov).appendChild(fx); setTimeout(() => fx.remove(), 1100); }
  const author = S.members[s.created_by]; if (!author) return;
  const thumb = (s.kind === 'video' ? s.media_poster : s.media_path) || s.media_path;
  try { await DB.messages.insert(
    { kind: 'storyreply', body: emoji, room: dmRoom(author.phone), media_path: thumb }
  ); toast(emoji + ' 보냈어요'); } catch (_) {}
}
function openGonggu(start = 0) {
  const L = S.gg || [];if (!L.length) return;
  try { localStorage.setItem(ggSeenKey(), ggNewest()); } catch (_) {}
  try { DB.rpc.gongguTrack({ p_item: null, p_kind: 'open', p_place: 'story', p_family: ggFam() }); } catch (_) {}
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
    const { data: inUse, error } = await DB.rpc.pathsInUse({ p_paths: paths }); if (error) throw error;
    const used = new Set(inUse || []);
    const gone = paths.filter(p => !used.has(p));
    // 지워지는 사진의 썸네일(<원본>-t.jpg)도 같이. 썸네일이 없는 예전 사진은 그냥 무시됨
    const thumbs = gone.filter(p => /\.jpe?g$/i.test(p) && !/-t\.jpg$/i.test(p)).map(thumbPath);
    if (gone.length) await DB.storage.remove([...gone, ...thumbs]);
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
        let rows = []; try { const { data } = await DB.visitLog.selectByUserIdIn(uids); rows = data || []; } catch (_) {}
        const now = Date.now();
        const d7 = rows.filter(r => now - new Date(r.visited_at) < 7 * 864e5).length, d14 = rows.filter(r => { const g = now - new Date(r.visited_at); return g >= 7 * 864e5 && g < 14 * 864e5; }).length;
        const note = daysAway != null && daysAway >= 7 ? { t: `🥀 ${daysAway}일째 안 왔어요 · ${GiaReact.withIga ? GiaReact.withIga(shortName()) : shortName() + '가'} 보고 싶대요`, c: '#E8893B' } : d7 >= 3 && d7 > d14 ? { t: '🔥 요즘 자주 와요!', c: '#FF5FA2' }
          : d14 > 0 && d7 < d14 ? { t: '📉 요즘 좀 뜸해졌어요', c: '#E8893B' } : { t: '🙂 꾸준히 오고 있어요', c: '#49C17A' };
        const byDay = {}; rows.forEach(r => { const k = dkey(r.visited_at); byDay[k] = (byDay[k] || 0) + 1; });
        const days = Object.keys(byDay).sort().reverse().slice(0, 30).map(k => { const d = new Date(k + 'T00:00:00+09:00'); return { label: `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`, n: byDay[k] }; });
        return { note, days }; } }, true);
  }
}

async function react(mid, emoji) {
  const list = (S.rx[mid] ||= []); const mine = list.find(r => r.user_id === S.me.user_id);
  if (mine && mine.emoji === emoji) { S.rx[mid] = list.filter(r => r !== mine); renderChat();
    await DB.messageReactions.deleteByMessageIdUserId(mid, S.me.user_id); return; }
  if (mine) mine.emoji = emoji; else list.push({ message_id: mid, user_id: S.me.user_id, emoji });
  renderChat();
  await DB.messageReactions.upsert({ message_id: mid, user_id: S.me.user_id, emoji });
}

/* 화면 계산 story → src/models/story.js (처음 쓸 때 한 번 만듦) */
var _STORY_M = null;   // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function STORY_M() { return _STORY_M || (_STORY_M = GiaReact.models.createStory({
    get S() { return S; },
    get urlOf() { return urlOf; },
    get dispUrl() { return dispUrl; },
    get shortAgo() { return shortAgo; },
    get nameOf() { return nameOf; },
    get avModel() { return avModel; } })); }
function storyModel(...a) { return STORY_M().storyModel(...a); }
