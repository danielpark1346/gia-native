// (← 05-feed.js)
function renderViewerFrame() {
  GiaReact.live(document.getElementById('viewerSlot'), 'viewerFrame', { get: () => ({ key: 'vf', ...RF.viewer }) }, RF.viewerAct);
}
// (← 05-feed.js)
function openViewer(src, opt = {}) {
  const items = Array.isArray(src) ? src : [{ src, video: opt.video || false, name: opt.name || 'gia', poster: opt.poster || '' }];
  S.viewed = { items, idx: Math.max(0, Math.min(items.length - 1, opt.idx || 0)) };
  // React 뷰어 (web-react/src/Viewer.jsx)
  RF.viewer = {
    open: true,
    v: {
      key: 'v' + Date.now(),
      idx: S.viewed.idx,
      items: items.map(it => ({
        ...it,
        dateText: it.taken ? `${fmtDateY(dkey(new Date(it.taken)))} ${fmtTime(it.taken)}` : it.date ? fmtDateY(it.date) : '',
      })),
    },
  }; // 찍은 날짜(있으면 시각까지)
  RF.viewerAct = {
    shown: i => {
      S.viewed.idx = i;
      prefetchViewed();
    },
    save: () => {
      const it = S.viewed.items[S.viewed.idx];
      return it && it.book ? aiBookOut(it.book, 'save') : saveMedia();
    },
    saveAll: () => saveMany(S.viewed.items),
    share: () => shareMedia(),
    close: () => closeViewer(),
    forward: () => {
      const it = S.viewed.items[S.viewed.idx];
      if (it && it.book) {
        closeViewer();
        return aiBookOut(it.book, 'send');
      }
      if (!it || !it.fwd) return;
      closeViewer();
      openMediaForward(it.fwd);
    },
    del: () => {
      const it = S.viewed.items[S.viewed.idx];
      if (it && it.del) deleteAlbumPhoto(it.del);
    },
  }; // 전달: 방 고르기(채팅 전달과 같은 창)
  renderViewerFrame();
  return;
}
// 사진 꾸미기에서 쓰는 스티커 묶음: 우리 가족이 만든 묶음(이모티콘 만들기 포함) + 기본. 채팅 스티커 창과 같은 차례
// 내가 가족·친척인 스페이스의 묶음은 어디서나, 친구로 간 스페이스의 묶음은 그 스페이스에 있는 동안만 씀 (서버 my_sticker_packs·can_see_photo 와 같은 규칙)
const stkHere = () => VFAM || ACTIVE_FAM;
function stkMine() {
  return (S.stkPacks || []).filter(p => {
    const sp = p.family_id && (S.spaces || []).find(x => x.family_id === p.family_id);
    return p.can_edit || !sp || sp.is_parent || (sp.chon ?? 99) < 99 || p.family_id === stkHere();
  });
}
function pedPackList() {
  const mk = (id, name, ids) => ({ id, name, items: ids.map(x => ({ id: x, src: stkSrc(x), own: isOwnStk(x) })).filter(x => x.src) });
  return GiaReact.stickerAi.orderPacks(
    [
      ...stkMine()
        .map(p => mk(p.id, p.name, p.paths))
        .filter(p => p.items.length),
      mk('base', '기본', stkCommon()),
    ],
    stkOrder(),
  );
}
async function pedPacksLoad() {
  if (S.me && !isGod()) {
    try {
      const { data, error } = await DB.rpc.myStickerPacks();
      if (!error) {
        const list = (Array.isArray(data) ? data : []).filter(p => p && Array.isArray(p.paths) && p.paths.length);
        await signUrls(list.flatMap(p => p.paths).filter(isOwnStk));
        S.stkPacks = list;
      }
    } catch (e) {
      console.warn('ped packs', e);
    }
  }
  return pedPackList();
}
// 우리 가족 스티커는 다른 서버에 있어서, 사진에 붙이기 전에 이 휴대폰으로 받아 둠(그래야 저장할 때 같이 그려짐)
const _pedStk = new Map();
async function pedStkUrl(src) {
  if (!src || src.startsWith('blob:') || !/^https?:/.test(src)) return src || null;
  if (_pedStk.has(src)) return _pedStk.get(src);
  try {
    const r = await fetch(src);
    if (!r.ok) throw new Error('stk ' + r.status);
    const u = URL.createObjectURL(await r.blob());
    _pedStk.set(src, u);
    return u;
  } catch (e) {
    console.warn('ped stk', e);
    return null;
  }
}
// (← 05-feed.js)
function openPhotoEditor(src, onSave) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const objUrl = typeof src === 'string' ? null : URL.createObjectURL(src);
  img.onload = () => buildReact();
  img.onerror = () => {
    toast('사진을 불러오지 못했어요');
    if (objUrl) URL.revokeObjectURL(objUrl);
  };
  img.src = typeof src === 'string' ? src : objUrl;

  // React 편집기 (web-react/src/PhotoEditor.jsx)
  function buildReact() {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    if (objUrl) URL.revokeObjectURL(objUrl);
    const it = {
      key: 'p' + ++_lyN,
      kind: 'photoEditor',
      m: { key: 'pe', base: c, emoji: PED_EMOJI, colors: PED_COLORS, filters: PED_FILTERS, packs: pedPackList(), pack: LS.get('gia_stk_pack', '') },
      act: {
        toast,
        save: onSave,
        packs: () => pedPacksLoad(),
        stkUrl: u => pedStkUrl(u),
        close: () => {
          LY.ped = LY.ped.filter(x => x !== it);
          renderLayers();
        },
      },
    };
    LY.ped.push(it);
    renderLayers(); // 그릇(.ped)은 main.jsx Layers
  }
}
// (← 05-feed.js)
function editedFile(blob) {
  return new File([blob], 'edit_' + Date.now() + '.jpg', { type: 'image/jpeg' });
}
// (← 05-feed.js)
function pickPeople(exclude = []) {
  return otherPhones()
    .filter(p => !exclude.includes(p))
    .map(p => pickPerson(p))
    .filter(Boolean);
}
// (← 06-story.js)
async function openVisitHistory(uids, m) {
  const visits = uids.reduce((a, u) => a + (S.members[u]?.visit_count || 0), 0);
  const active = uids.reduce((a, u) => a + (S.members[u]?.active_sec || 0), 0);
  const seenTs = uids
    .map(u => S.members[u]?.last_seen)
    .filter(Boolean)
    .sort()
    .pop();
  const daysAway = seenTs ? Math.floor((Date.now() - seenTs) / 864e5) : null;
  const pc = S.mstats ? mstat('posts', uids) : S.posts.filter(p => uids.includes(p.created_by)).length;
  const cc = uids.reduce((a, u) => a + ((S.cmtByUid || {})[u] || 0), 0);
  const lk = S.mstats ? mstat('likeGave', uids) : S.posts.reduce((a, p) => a + (p.post_likes || []).filter(l => uids.includes(l.user_id)).length, 0);
  const sc = (S.stories || []).filter(s => uids.includes(s.created_by)).length;
  const temp = giaTemp(visits, active, daysAway, pc, cc, lk, sc),
    band = tempBand(temp);
  const lead = familyLeaders();
  {
    const badges = FAM_BADGES.filter(d => m.phone && lead[d[0]] === m.phone).map(d => ({ cls: d[3], i: d[1], t: d[2] }));
    const rank = giaRanking().map(r => ({
      uid: r.uid,
      url: avUrl(r.uid) || '',
      av: nameOf(r.uid),
      name: r.nick || '가족',
      mine: r.phone === m.phone,
      temp: r.temp,
      band: tempBand(r.temp),
    }));
    return openReactSheet(
      'visitHistory',
      { key: m.phone + ':' + Date.now(), nick: m.nickname || '가족', temp, band, badges, visits, dur: fmtDur(active), rank },
      {
        open: u => {
          const mm = S.members[u];
          if (mm) openVisitHistory(samePerson(u), mm);
        },
        load: async () => {
          let rows = [];
          try {
            const { data } = await DB.visitLog.selectByUserIdIn(uids);
            rows = data || [];
          } catch (_) {}
          const now = Date.now();
          const d7 = rows.filter(r => now - new Date(r.visited_at) < 7 * 864e5).length,
            d14 = rows.filter(r => {
              const g = now - new Date(r.visited_at);
              return g >= 7 * 864e5 && g < 14 * 864e5;
            }).length;
          const note =
            daysAway != null && daysAway >= 7
              ? {
                  t: `🥀 ${daysAway}일째 안 왔어요 · ${GiaReact.withIga ? GiaReact.withIga(shortName()) : shortName() + '가'} 보고 싶대요`,
                  c: '#E8893B',
                }
              : d7 >= 3 && d7 > d14
                ? { t: '🔥 요즘 자주 와요!', c: '#FF5FA2' }
                : d14 > 0 && d7 < d14
                  ? { t: '📉 요즘 좀 뜸해졌어요', c: '#E8893B' }
                  : { t: '🙂 꾸준히 오고 있어요', c: '#49C17A' };
          const byDay = {};
          rows.forEach(r => {
            const k = dkey(r.visited_at);
            byDay[k] = (byDay[k] || 0) + 1;
          });
          const days = Object.keys(byDay)
            .sort()
            .reverse()
            .slice(0, 30)
            .map(k => {
              const d = new Date(k + 'T00:00:00+09:00');
              return { label: `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`, n: byDay[k] };
            });
          return { note, days };
        },
      },
      true,
    );
  }
}
// (← 05-feed.js)
function closeViewer() {
  RF.viewer = { open: false };
  renderViewerFrame();
  S.mediaCache = {};
}
// (← 05-feed.js)
// 파일 하나를 휴대폰 갤러리에: 캐시에 조금씩 쓰고 → 갤러리로 옮김. 옮기기가 끝난 뒤에만 성공. 안드로이드는 저장할 앨범을 꼭 정해야 함(없으면 'Album identifier required')
async function toGallery(f, video, P, albumIdentifier) {
  const ext = video ? (/quicktime|mov/.test(f.type) ? 'mov' : 'mp4') : /png/.test(f.type) ? 'png' : 'jpg',
    name = 'gia_' + Date.now(),
    path = await fileWrite(f, `${name}.${ext}`, 'CACHE'),
    opt = { path, ...(albumIdentifier ? { albumIdentifier } : {}) };
  try {
    if (video) await P.Media.saveVideo(opt);
    else await P.Media.savePhoto({ ...opt, fileName: name });
  } finally {
    P.Filesystem.deleteFile({ path: `${name}.${ext}`, directory: 'CACHE' }).catch(() => {});
  }
}
// 여러 장 한꺼번에 저장: 묶어 보낸 사진, 사진 여러 장인 게시물. 순서대로 저장하고, 못 받은 것은 몇 장인지 알려 줌
async function saveMany(list) {
  const l = (list || []).filter(x => x && x.src);
  if (!l.length || saveMany.busy) return;
  const P = (Cap && Cap.Plugins) || {},
    native = isNative(),
    n = l.length;
  if (native && !(P.Media && P.Filesystem)) return toast('사진 저장은 최신 버전 앱에서 돼요. 앱을 업데이트해주세요.');
  saveMany.busy = true;
  const pb = progressBar(`저장하는 중 0/${n}`),
    got = [],
    get = i => (i < n ? (got[i] = got[i] || mediaFile(l[i]).catch(() => null)) : null);
  let ok = 0,
    err = '';
  try {
    const album = native ? await galleryAlbumId(P.Media) : null;
    for (let i = 0; i < n && !err; i++) {
      const f = await get(i);
      get(i + 1);
      get(i + 2);
      got[i] = null;
      if (f)
        try {
          if (native) await toGallery(f, l[i].video, P, album);
          else {
            fileDown(new File([f], `gia_${i + 1}.${f.name.split('.').pop()}`, { type: f.type }), true);
            await new Promise(r => setTimeout(r, 350));
          }
          ok++;
        } catch (e) {
          console.warn('save many', e);
          if (!ok) err = (e && e.message) || '다시 시도해주세요';
        }
      pb.set(`저장하는 중 ${i + 1}/${n}`, ((i + 1) / n) * 100);
    }
  } catch (e) {
    err = (e && e.message) || '다시 시도해주세요';
  } finally {
    pb.done();
    saveMany.busy = false;
  }
  toast(
    err
      ? '저장 실패: ' + err
      : ok === n
        ? `${n}장을 모두 ${native ? '갤러리에 저장했어요' : '내려받았어요'}`
        : `${n}장 가운데 ${ok}장을 저장했어요. ${n - ok}장은 받지 못했어요. 다시 눌러 주세요.`,
    3500,
  );
}
async function saveMedia() {
  const it = S.viewed.items[S.viewed.idx];
  toast('저장 중...');
  const CapP = window.Capacitor && window.Capacitor.Plugins;
  const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const hasMedia = !!(isNative && CapP && CapP.Media && CapP.Filesystem);
  try {
    const f = await viewedFile();
    if (hasMedia) {
      await toGallery(f, it.video, CapP, await galleryAlbumId(CapP.Media));
      toast(it.video ? '영상을 갤러리에 저장했어요' : '사진을 갤러리에 저장했어요');
      return;
    }
    if (isNative) {
      // Media 플러그인이 없는 구버전 빌드 → 안내
      toast('사진 저장은 최신 버전 앱에서 돼요. 앱을 업데이트해주세요.');
      return;
    }
    // 웹: 다운로드
    const u = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = u;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 8000);
    toast('저장했어요');
  } catch (e) {
    console.error('[saveMedia]', e);
    toast('저장 실패: ' + (e && e.message ? e.message : '다시 시도해주세요'));
  }
}
// 휴대폰에서 만든 파일(앨범 PDF·그림) 내보내기: 저장(fileSave)은 창 없이 휴대폰 저장소에 바로, 공유(fileShare)는 카톡 같은 다른 앱을 고르는 창
const fileDirect = () => {
  try {
    return isNative() && (!Cap.isPluginAvailable || Cap.isPluginAvailable('GiaFile'));
  } catch (_) {
    return false;
  }
}; // 다운로드 폴더에 바로 저장하는 부품이 들어 있는 앱인지
const fileName = (t, ext) =>
  String(t)
    .replace(/[^\p{L}\p{N} ._()-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim() +
  '.' +
  ext;
async function fileWrite(blob, path, directory) {
  // 조금씩 나눠 씀(큰 파일도 메모리를 안 넘게) → 파일 주소
  const F = Cap.Plugins.Filesystem,
    step = 3 * 512 * 1024;
  let uri = '';
  for (let i = 0; i < blob.size; i += step) {
    const data = String(await fileToB64(blob.slice(i, i + step))).split(',')[1];
    if (i) await F.appendFile({ path, data, directory });
    else uri = (await F.writeFile({ path, data, directory, recursive: true })).uri;
  }
  return uri;
}
function fileDown(f, quiet) {
  const u = URL.createObjectURL(f),
    a = document.createElement('a');
  a.href = u;
  a.download = f.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 20000);
  if (!quiet) toast('내려받았어요');
}
async function fileSave(blob, title, ext = 'pdf') {
  const name = fileName(title, ext);
  if (!isNative()) return fileDown(new File([blob], name, { type: blob.type }));
  const P = Cap.Plugins || {};
  if (!P.Filesystem) return toast('저장은 최신 버전 앱에서 돼요. 앱을 업데이트해 주세요.');
  if (P.GiaFile && fileDirect())
    try {
      const uri = await fileWrite(blob, name, 'CACHE'),
        r = await P.GiaFile.save({ uri, name, mime: blob.type || 'application/pdf', open: false });
      P.Filesystem.deleteFile({ path: name, directory: 'CACHE' }).catch(() => {});
      if (r && r.ok !== false) return toast(isIOS() ? '파일 앱의 Gia 폴더에 저장했어요' : '내 파일의 다운로드 › Gia 폴더에 저장했어요', 4000);
    } catch (e) {
      console.warn('file save', e);
    }
  if (!isIOS())
    try {
      // 부품이 없는 옛 안드로이드 앱: 문서 폴더에 바로(안드로이드 11부터 권한을 묻지 않음). 같은 이름이 있으면 뒤에 번호
      let to = '';
      for (let n = 1; !to && n < 30; n++) {
        const q = 'Gia/' + (n > 1 ? fileName(`${title} (${n})`, ext) : name);
        try {
          await P.Filesystem.stat({ path: q, directory: 'DOCUMENTS' });
        } catch (_) {
          to = q;
        }
      }
      await fileWrite(blob, to, 'DOCUMENTS');
      return toast('내 파일의 Documents › Gia 폴더에 저장했어요', 4000);
    } catch (e) {
      console.warn('file save doc', e);
    }
  toast('저장할 곳을 골라 주세요');
  return fileShare(blob, title, ext);
}
async function fileShare(blob, title, ext = 'pdf') {
  const name = fileName(title, ext),
    f = new File([blob], name, { type: blob.type });
  if (isNative()) {
    const P = Cap.Plugins || {};
    if (!P.Filesystem || !P.Share) return toast('공유는 최신 버전 앱에서 돼요. 앱을 업데이트해 주세요.');
    const uri = await fileWrite(blob, name, 'CACHE');
    try {
      await P.Share.share({ title: name, files: [uri], dialogTitle: '공유' });
    } catch (e) {
      if (!/cancel|abort/i.test((e && e.message) || '')) throw e;
    }
    return;
  }
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try {
      return await navigator.share({ files: [f], title: name });
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  fileDown(f);
}
// (← 05-feed.js)
async function shareMedia() {
  const it = S.viewed.items[S.viewed.idx];
  if (it.book) return aiBookOut(it.book, 'share'); // 나모가 만든 앨범
  if (it.post) return sharePostLink(it.post, it.pidx); // 게시물 사진이면 바깥 공유버튼과 동일하게 공개 링크(그 사진 선택)로
  if (/^blob:/.test(it.src)) {
    try {
      return await fileShare(await (await fetch(it.src)).blob(), it.name || 'gia', 'jpg');
    } catch (e) {
      return toast('공유하지 못했어요. 다시 눌러 주세요.');
    }
  } // 앱이 그린 그림: 주소가 없어 파일로
  const f = S.mediaCache[it.src]; // 미리 받아둔 파일 (null=진행중, false=실패, File=완료)
  try {
    if (f && navigator.canShare?.({ files: [f] })) {
      await navigator.share({ files: [f] });
      return;
    } // 웹: 파일 즉시 공유(제스처 유지)
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  await nativeShare({ url: it.src, title: 'Gia 가족 앨범', text: `${shortName()} ${it.video ? '영상' : '사진'}` }); // 네이티브/폴백
}
// (← 07-chat.js)
function reactPollVoters(key, poll, votes) {
  const opts = poll.options.map(o => ({
    text: o.text,
    people: [...new Map(votes.filter(v => v.option_id === o.id).map(v => [personOf(v.user_id), v.user_id])).values()]
      .filter(u => S.members[u])
      .map(personM),
  }));
  openReactSheet('pollVoters', { key, q: poll.q, opts }, { profile: u => openProfile(u) }, true);
}
// (← 05-feed.js)
async function viewedFile() {
  const { src, video, name } = S.viewed.items[S.viewed.idx];
  if (S.mediaCache[src]) return S.mediaCache[src];
  return (S.mediaCache[src] = await mediaFile({ src, video, name }));
}
async function mediaFile({ src, video, name }) {
  const r = await fetch(src);
  if (!r.ok) throw new Error('받지 못했어요');
  const blob = await r.blob();
  const ext = video ? (/webm/.test(blob.type) ? 'webm' : /quicktime|mov/.test(blob.type) ? 'mov' : 'mp4') : /png/.test(blob.type) ? 'png' : 'jpg';
  return new File([blob], `${(name || 'gia').replace(/[^\w.-]+/g, '_')}.${ext}`, { type: blob.type || (video ? 'video/mp4' : 'image/jpeg') });
}
// (← 05-feed.js)
async function galleryAlbumId(Media) {
  if (!(window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'android')) return null;
  if (_galleryAlbum) return _galleryAlbum;
  const { path } = await Media.getAlbumsPath();
  try {
    await Media.createAlbum({ name: 'Gia' });
  } catch (_) {} // 이미 있으면 실패해도 괜찮음
  _galleryAlbum = String(path).replace(/\/$/, '') + '/Gia';
  return _galleryAlbum;
}
// (← 05-feed.js)
async function sharePostLink(id, pidx) {
  const p = S.posts.find(x => x.id === id);
  const url = WEB_ORIGIN + '/share.html?id=' + id + (pidx != null ? '&p=' + pidx : ''); // 비가족도 이 게시물만 볼 수 있는 공개 링크(선택 사진 포함)
  const text = p?.caption ? p.caption : `${shortName()} 가족 앨범`;
  await nativeShare({ title: `${shortName()} 가족 앨범`, text, url });
}
// (← 05-feed.js)
// 갤러리 저장용 앨범: 안드로이드는 저장할 폴더를 꼭 정해야 함 → 앱 미디어 폴더 아래 'Gia' 폴더(없으면 만듦).
// (플러그인 기본 모드에선 앨범 = getAlbumsPath() 아래 폴더, 저장 후 갤러리에 등록됨). 아이폰은 필요 없음(null)
let _galleryAlbum = null;
/* ----- 스티커 묶음: 기본 + 가족이 올린 것 (서버 sticker_packs). 고른 스티커는 기본이면 번호, 가족 것이면 파일 경로 ----- */
const stkParentOf = f => !!f && (S.spaces || []).some(x => x.family_id === f && x.is_parent); // 그 집 엄마·아빠: 남이 만든 묶음을 우리 스페이스에서 숨길 수 있음
function stkPacks() {
  const mk = (id, name, ids) => ({ id, name, items: ids.map(x => ({ id: x, src: stkSrc(x) })) });
  const base = mk('base', '기본', stkCommon());
  return GiaReact.stickerAi.orderPacks(
    [...stkMine().map(p => ({ ...mk(p.id, p.name, p.paths), canEdit: p.can_edit, canHide: !p.can_edit && stkParentOf(p.family_id) })), base],
    stkOrder(),
  ); // 따로 정하지 않았으면 우리 가족 스티커가 앞, 공용이 맨 뒤
}
// 묶음 순서: 사람마다 따로. 서버에 두고, 이 휴대폰에도 적어 둬서 창이 바로 그 순서로 뜸
function stkOrder() {
  if (S.stkOrd && S.stkOrd.uid === S.me?.user_id) return S.stkOrd.ids;
  try {
    const o = JSON.parse(LS.get('gia_stk_ord', '') || 'null');
    if (o && S.me && o.uid === S.me.user_id && Array.isArray(o.ids)) {
      S.stkOrd = o;
      return o.ids;
    }
  } catch (_) {}
  return [];
}
function stkOrderKeep(ids) {
  S.stkOrd = { uid: S.me.user_id, ids };
  LS.set('gia_stk_ord', JSON.stringify(S.stkOrd));
}
let _stkOrdRun = 0;
async function stkOrderLoad() {
  const run = _stkOrdRun,
    uid = S.me.user_id;
  try {
    const { data, error } = await DB.rpc.stickerOrder();
    if (!error && Array.isArray(data) && run === _stkOrdRun && S.me && S.me.user_id === uid) stkOrderKeep(data);
  } catch (_) {}
}
async function stkOrderSave(ids) {
  // 보이는 묶음의 새 순서. 지금 안 보이는(다른 스페이스) 묶음은 원래 자리 뒤에 이어 둠
  const run = ++_stkOrdRun,
    old = stkOrder();
  stkOrderKeep([...ids, ...old.filter(x => !ids.includes(x))].slice(0, 200));
  stkChanged();
  try {
    const { error } = await DB.rpc.stickerOrder({ p_order: S.stkOrd.ids });
    if (error) throw error;
  } catch (_) {
    if (run === _stkOrdRun) toast('순서를 저장하지 못했어요. 이 휴대폰에서만 바뀌어요.');
  }
}
// 이모티콘 창은 채팅·게시물 댓글·스토리 댓글에서 같이 씀. 묶음이 바뀌면 열려 있는 곳을 모두 다시 그림
const _stkSubs = new Set();
let _stkTell = 0;
function stkChanged() {
  if (TAB.ready('chat')) renderChatBars();
  if (_stkSubs.size && !_stkTell)
    _stkTell = setTimeout(() => {
      _stkTell = 0;
      _stkSubs.forEach(f => f());
    }, 0);
}
const stkPanelModel = () => ({
  cur: S.stkPack || LS.get('gia_stk_pack', ''),
  canAdd: !isGod(),
  packs: RF.stkReady ? stkPacks() : null,
  hid: (S.stkHid || []).length,
});
const stkPanelAct = {
  stkTab: id => {
    S.stkPack = id;
    LS.set('gia_stk_pack', id);
    stkChanged();
  },
  stkOrder: ids => {
    const ps = stkPacks(),
      c = S.stkPack || LS.get('gia_stk_pack', '');
    if (ps.length && !ps.some(p => p.id === c)) S.stkPack = ps[0].id; // 보던 묶음은 그대로
    stkOrderSave(ids);
  },
  stkAdd: () => openStickerMaker(),
  stkEdit: id => openStickerPack(id),
  stkHide: id => hideStickerPack(id),
  stkDrop: id => dropStickerPack(id),
  stkHid: () => openStickerHidden(),
};
// 댓글창이 쓰는 묶음 (ChatBits.jsx useStickers)
const stkShare = {
  sub: f => {
    _stkSubs.add(f);
    return () => _stkSubs.delete(f);
  },
  model: () => ({ ...stkPanelModel(), icon: SHELL_ICONS.chat.stk, kb: GiaReact.KB_SVG }),
  src: id => stkSrc(id),
  warm: () => {
    RF.stkReady = true;
    loadStickerPacks();
  },
  show: () => {
    RF.stkReady = true;
    loadStickerPacks();
    stkKbDown();
    document.documentElement.style.setProperty('--stk-h', stkHeight() + 'px');
    stkChanged();
  },
  state: v => {
    RF.stkOther = !!v;
  },
  tab: id => stkPanelAct.stkTab(id),
  order: ids => stkPanelAct.stkOrder(ids),
  add: () => stkPanelAct.stkAdd(),
  edit: id => stkPanelAct.stkEdit(id),
  hide: id => stkPanelAct.stkHide(id),
  drop: id => stkPanelAct.stkDrop(id),
  hid: () => stkPanelAct.stkHid(),
};
// 이모티콘을 만들거나 고친 뒤: 댓글창에서 열었으면 거기 그대로, 아니면 채팅의 이모티콘 창을 엶
function stkReopen() {
  if (_stkSubs.size) stkChanged();
  else stkSet(true);
}
// 댓글에 붙은 우리 가족 이모티콘의 주소 받기 (받은 것은 다시 안 받음)
const _cmtStkTry = new Map();
async function cmtStkSign(list) {
  const now = Date.now(),
    need = [...new Set((list || []).filter(p => p && isOwnStk(p) && !(S.urls[p] && S.urls[p].exp > now) && !(_cmtStkTry.get(p) > now)))];
  if (!need.length) return false;
  need.forEach(p => _cmtStkTry.set(p, now + 30000));
  try {
    await signUrls(need);
  } catch (_) {
    return false;
  }
  return need.some(p => urlOf(p));
}
let _stkAt = 0,
  _stkFor = ''; // _stkFor: 어느 스페이스에서 받은 목록인지. 스페이스를 옮기면 바로 다시 받음
async function stkHidLoad() {
  try {
    const { data, error } = await DB.rpc.stickerSpaceHidden();
    return !error && Array.isArray(data) ? data : S.stkHid || [];
  } catch (_) {
    return S.stkHid || [];
  }
} // 숨긴 묶음: 내 것 + (엄마·아빠면) 우리 스페이스에서 숨긴 것
async function loadStickerPacks(force) {
  // 스티커 창을 열 때 받음 (1분에 한 번까지)
  const here = stkHere(),
    sgn = l => signUrls(l.flatMap(p => p.paths).filter(isOwnStk), VFAM || undefined);
  if (!S.me || isGod() || (!force && _stkFor === here && Date.now() - _stkAt < 60000)) return;
  _stkAt = Date.now();
  _stkFor = here;
  // 지난번에 받은 묶음 목록을 먼저 보여주고(창이 바로 뜸) 뒤에서 새로 받음
  if (!S.stkPacks)
    try {
      const o = JSON.parse(LS.get('gia_stk_list', '') || 'null');
      if (o && o.uid === S.me.user_id && Array.isArray(o.list)) {
        await sgn(o.list);
        if (!S.stkPacks) {
          S.stkPacks = o.list;
          stkChanged();
        }
      }
    } catch (_) {}
  try {
    const [{ data, error }, , hid] = await Promise.all([DB.rpc.myStickerPacks(), stkOrderLoad(), stkHidLoad()]);
    if (error) throw error;
    if (here !== stkHere()) return; // 받는 사이에 스페이스를 옮김
    const list = Array.isArray(data) ? data.filter(p => p && Array.isArray(p.paths) && p.paths.length) : [];
    await sgn(list);
    S.stkPacks = list;
    S.stkHid = hid;
    LS.set('gia_stk_list', JSON.stringify({ uid: S.me.user_id, list }));
    stkChanged();
  } catch (e) {
    _stkAt = 0;
    console.warn('stickers', e);
  }
}
