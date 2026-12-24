// (← 05-feed.js)
// ── 이모티콘 그림은 한 번 받으면 이 휴대폰에 저장(파일 이름이 겹치지 않고 내용이 바뀌지 않음) → 다음부터는 서버를 부르지 않고 바로 보임
const stkHas = p => String((S.urls[p] && S.urls[p].url) || '').startsWith('blob:');
let _stkDb = null;
function stkDb() {
  return (
    _stkDb ||
    (_stkDb = new Promise((ok, no) => {
      try {
        const r = indexedDB.open('gia_stk', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('s');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      } catch (e) {
        no(e);
      }
    }).catch(() => null))
  );
}
async function stkLocal(paths) {
  // 저장된 것이 있으면 그 주소로
  try {
    const db = await Promise.race([stkDb(), new Promise(ok => setTimeout(() => ok(null), 1500))]);
    if (!db) return;
    await new Promise(ok => {
      const st = db.transaction('s').objectStore('s');
      let n = paths.length;
      const end = () => {
        if (!--n) ok();
      };
      setTimeout(ok, 2500);
      paths.forEach(p => {
        const r = st.get(p);
        r.onsuccess = () => {
          const v = r.result;
          if (v && v.b && v.b.byteLength && !stkHas(p))
            S.urls[p] = { url: URL.createObjectURL(new Blob([v.b], { type: v.t })), exp: Date.now() + 3650 * 864e5 };
          end();
        };
        r.onerror = end;
      });
    });
  } catch (_) {}
}
const _stkSaving = new Set();
async function stkSave(paths) {
  // 없던 것은 뒤에서 받아 저장해 둠
  const db = await stkDb();
  if (!db) return;
  const q = paths.filter(p => !stkHas(p) && !_stkSaving.has(p) && /^https:/.test(urlOf(p)));
  q.forEach(p => _stkSaving.add(p));
  await Promise.all(
    [0, 1, 2].map(async () => {
      while (q.length) {
        const p = q.shift();
        try {
          const r = await fetch(urlOf(p));
          if (!r.ok) throw 0;
          const b = await r.arrayBuffer(),
            t = r.headers.get('content-type') || 'image/webp';
          if (!b.byteLength || b.byteLength > 2e6) continue;
          await new Promise((ok, no) => {
            const tx = db.transaction('s', 'readwrite');
            tx.objectStore('s').put({ b, t, at: Date.now() }, p);
            tx.oncomplete = ok;
            tx.onerror = tx.onabort = () => no(tx.error);
          });
        } catch (_) {
          _stkSaving.delete(p);
        }
      }
    }),
  );
}
async function signUrls(paths, fam) {
  const stk = paths.filter(p => p && /\/stickers\//.test(p) && !stkHas(p));
  if (stk.length) await stkLocal(stk); // 이모티콘은 이 휴대폰에 저장해 둔 것부터
  const now = Date.now();
  const need = [...new Set(paths.filter(p => !S.urls[p] || S.urls[p].exp < now))];
  const batches = [];
  for (let i = 0; i < need.length; i += 100) batches.push(need.slice(i, i + 100));
  await Promise.all(
    batches.map(async b => {
      // 순차 → 병렬로 서명 요청(로딩 속도 개선)
      const { data } = await DB.storage.createSignedUrls(b, URL_TTL, fam);
      (data || []).forEach(d => {
        if (d.signedUrl) S.urls[d.path] = { url: d.signedUrl, exp: now + URL_REUSE };
      });
    }),
  );
  if (stk.length) stkSave(stk);
}
// (← 05-feed.js)
function urlOf(p) {
  return S.urls[p]?.url || '';
}
// (← 05-feed.js)
async function signThumbs(paths, w, fam) {
  const now = Date.now(),
    key = p => `t${w}:${p}`;
  const need = [...new Set((paths || []).filter(p => p && (!S.urls[key(p)] || S.urls[key(p)].exp < now)))];
  for (let i = 0; i < need.length; i += 100) {
    const b = need.slice(i, i + 100);
    try {
      const { data } = await DB.storage.createSignedUrls(b.map(thumbPath), URL_TTL, fam);
      if (!data) continue; // 연결이 끊긴 것: 다음에 다시 (하루 동안 없는 것으로 두지 않음)
      const got = new Map((data || []).map(d => [d.path, d.signedUrl]));
      b.forEach(p => {
        const u = got.get(thumbPath(p));
        S.urls[key(p)] = u ? { url: u, exp: now + URL_REUSE } : { url: '', exp: now + 864e5 };
      });
    } catch (_) {}
  }
}
// (← 05-feed.js)
// 사진 한 장 올리기: 원본(긴 변 max) + 썸네일(800px). 썸네일 실패는 무시(원본으로 보임)
async function uploadImage(f, path, max = 1600, q = 0.85) {
  const { blob, w, h } = await compress(f, max, q);
  const { error } = await DB.storage.upload(path, blob);
  if (error) throw error;
  try {
    const t = await compress(f, 800, 0.82);
    await DB.storage.upload(thumbPath(path), t.blob);
  } catch (_) {}
  return { w, h };
}
// (← 05-feed.js)
function dispUrl(p, w) {
  return S.urls[`t${w}:${p}`]?.url || urlOf(p);
} // 썸네일 아직/실패면 원본
// 미리 받아두기: 다음에 볼 사진(썸네일·영상 표지)을 화면에 나오기 전에 받아 둠 → 스크롤하면 바로 보임
// 한 번에 6장씩, 같은 주소는 한 번만 (폰 데이터·배터리 아끼려고 화면용 썸네일만, 원본은 안 받음)
const _warmDone = new Set(),
  _warmQ = [];
let _warmRun = 0;
function warmImages(urls) {
  for (const u of urls || [])
    if (u && !_warmDone.has(u)) {
      _warmDone.add(u);
      _warmQ.push(u);
    }
  while (_warmRun < 6 && _warmQ.length) {
    const u = _warmQ.shift();
    _warmRun++;
    const im = new Image();
    im.decoding = 'async';
    const next = () => {
      im.onload = im.onerror = null;
      _warmRun--;
      warmImages();
    };
    im.onload = () => {
      (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(next);
    };
    im.onerror = next;
    im.src = u;
  }
}
function warmPosts(posts) {
  const out = [];
  for (const p of posts || [])
    for (const ph of p.post_photos || []) out.push(isVid(ph) ? (ph.poster ? urlOf(ph.poster) : '') : dispUrl(ph.path, 800));
  warmImages(out);
}
// (← 05-feed.js)
function isVid(ph) {
  return ph.kind === 'video';
}
// (← 05-feed.js)
/* 큰 파일: 이어 올리기(TUS). 끊겨도 같은 파일을 다시 고르면 이어서 올라감 */
async function uploadResumable(path, file, contentType, onProgress) {
  // 저장소가 R2로 바뀌었으면(서버 설정) R2에 조각으로 올림, 아니면 예전처럼 Supabase 이어 올리기
  const tok = await DB.storage.putToken(path);
  if (tok.mode === 'r2') return DB.storage.putR2(tok, file, contentType, onProgress);
  if (!window.tus) {
    const { error } = await DB.storage.upload2(path, file, { contentType, cacheControl: '31536000' });
    if (error) throw error;
    return;
  }
  const {
    data: { session },
  } = await DB.auth.getSession();
  await new Promise((resolve, reject) => {
    const up = new tus.Upload(file, {
      endpoint: SUPABASE_URL.replace('.supabase.co', '.storage.supabase.co') + '/storage/v1/upload/resumable',
      retryDelays: [0, 2000, 5000, 10000, 20000, 30000],
      headers: { authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: { bucketName: 'photos', objectName: path, contentType, cacheControl: '31536000' },
      chunkSize: 6 * 1024 * 1024,
      onError: err => {
        const st = err?.originalResponse?.getStatus?.();
        const body = err?.originalResponse?.getBody?.() || '';
        reject(new Error(st === 413 || /size|exceed|too large/i.test(body) ? 'TOO_LARGE' : body || err.message || String(err)));
      },
      onProgress: (sent, total) => onProgress && onProgress(sent, total),
      onSuccess: resolve,
    });
    up.findPreviousUploads().then(prev => {
      if (prev.length) up.resumeFromPreviousUpload(prev[0]);
      up.start();
    });
  });
}
// (← 05-feed.js)
// 영상 첫 장면을 썸네일로
function videoPoster(file) {
  return new Promise(resolve => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    // 다 쓰면 영상 해독기를 바로 돌려줌: iOS는 동시에 쓸 수 있는 해독기가 적어서, 안 돌려주면 두 번째 영상부터 장면을 못 뽑아 썸네일이 빠졌음
    const release = () => {
      try {
        v.pause();
        v.removeAttribute('src');
        v.load();
      } catch (_) {}
    };
    let done = false;
    const finish = r => {
      if (done) return;
      done = true;
      release();
      URL.revokeObjectURL(url);
      resolve(r);
    };
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    // 8초 안에 장면 이동이 안 끝나면: 이미 받아진 장면이 있으면 그걸로라도 썸네일을 만듦
    setTimeout(() => {
      if (!done && v.videoWidth && v.readyState >= 2) v.onseeked();
      else finish({ w: v.videoWidth || 720, h: v.videoHeight || 1280, duration: v.duration || null });
    }, 8000);
    v.onloadedmetadata = () => {
      v.currentTime = Math.min(0.5, (v.duration || 1) / 3);
    };
    v.onloadeddata = () =>
      setTimeout(() => {
        if (!done && v.videoWidth) v.onseeked();
      }, 2500); // 일부 안드로이드: 장면 이동(seeked)이 안 와서 썸네일이 빠지던 문제 → 지금 장면으로라도
    v.onseeked = () => {
      try {
        const r = Math.min(1, 1080 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * r);
        c.height = Math.round(v.videoHeight * r);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        const w = v.videoWidth,
          h = v.videoHeight,
          duration = v.duration; // 해독기를 돌려주기 전에 값을 잡아둠
        c.toBlob(b => finish({ blob: b || undefined, w, h, duration }), 'image/jpeg', 0.8);
      } catch {
        finish({ w: v.videoWidth, h: v.videoHeight, duration: v.duration });
      }
    };
    v.onerror = () => finish({ w: 720, h: 1280, duration: null });
  });
}
// (← 05-feed.js)
/* =========================================================
 *  프로필 (인스타 스타일)
 * ========================================================= */
function avUrl(uid) {
  const ph = S.members[uid]?.phone || (S.phoneOf && S.phoneOf[uid]);
  let m = S.members[uid] || (ph && S.memByPhone && S.memByPhone[ph]);
  let p = m?.avatar_path;
  if (!p && ph) p = Object.values(S.members).find(x => x.phone === ph && x.avatar_path)?.avatar_path;
  return p ? urlOf(p) : '';
}
// (← 05-feed.js)
// 통합 공유: ①Capacitor Share 플러그인(네이티브 공유시트, 재빌드 후) → ②웹 공유 API → ③클립보드 복사
async function nativeShare({ title, text, url }) {
  try {
    if (isNative()) {
      const SH = Cap.Plugins && Cap.Plugins.Share;
      if (SH && SH.share) {
        await SH.share({ title, text, url, dialogTitle: '공유' });
        return true;
      }
    }
  } catch (e) {
    if (e && /cancel|abort/i.test((e.message || '') + (e.name || ''))) return true;
  }
  try {
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return true;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return true;
  }
  try {
    if (url) {
      await navigator.clipboard.writeText(url);
      toast('링크를 복사했어요 📋 붙여넣어 공유하세요', 4000);
      return true;
    }
  } catch (_) {}
  toast('이 기기는 공유를 지원하지 않아요');
  return false;
}
// (← 05-feed.js)
function firstUrlOf(raw) {
  const m = (raw || '').match(URL_RE);
  return m ? toHref(m[0].replace(/[.,!?)\]}]+$/, '')) : null;
}
// (← 05-feed.js)
async function getLinkPreview(url) {
  if (url in S_ogCache) return S_ogCache[url];
  try {
    const { data, error } = await DB.edge.linkPreview({ body: { url } });
    S_ogCache[url] = error ? null : data;
  } catch {
    S_ogCache[url] = null;
  }
  return S_ogCache[url];
}
// (← 06-story.js)
// 파일 지우기: 다른 게시물·메시지·스토리가 같이 쓰는 파일은 남김
// (게시물 공유·스토리 답장 메시지는 원본 사진 파일을 그대로 가리켜서, 무조건 지우면 원본이 깨짐)
async function removeUnshared(paths) {
  paths = [...new Set((paths || []).filter(Boolean))];
  if (!paths.length) return;
  try {
    // 서버가 공개범위와 상관없이 전체에서 확인 (내가 못 보는 글이 쓰는 파일도 지키기)
    const { data: inUse, error } = await DB.rpc.pathsInUse({ p_paths: paths });
    if (error) throw error;
    const used = new Set(inUse || []);
    const gone = paths.filter(p => !used.has(p));
    // 지워지는 사진의 썸네일(<원본>-t.jpg)도 같이. 썸네일이 없는 예전 사진은 그냥 무시됨
    const thumbs = gone.filter(p => /\.jpe?g$/i.test(p) && !/-t\.jpg$/i.test(p)).map(thumbPath);
    if (gone.length) await DB.storage.remove([...gone, ...thumbs]);
  } catch (e) {
    console.warn('removeUnshared', e);
  } // 확인이 안 되면 지우지 않음(안전 쪽)
}
// (← 06-story.js)
function isIosApp() {
  try {
    const C = window.Capacitor;
    return !!(C && C.isNativePlatform && C.isNativePlatform() && C.getPlatform && C.getPlatform() === 'ios');
  } catch (_) {
    return false;
  }
}
// 앨범 올리기 파일 고르기: 아이폰 앱(iOS 17+)은 원본(HEIC)을 받도록 → iOS가 JPEG로 바꾸면서 '찍은 날짜'를 지우는 걸 막음.
// (iOS 17부터 앱 안에서 HEIC를 그대로 그릴 수 있음. 올릴 때는 지금처럼 JPEG로 줄여서 올림 → 화질·용량 같음)
function mediaAccept() {
  if (!isIosApp() || LS.get('gia_noheic', false)) return 'image/*,video/*'; // 이 폰에서 원본(HEIC)을 못 연 적이 있으면 예전 방식
  const v = /OS (\d+)_/.exec(navigator.userAgent || '');
  return v && +v[1] >= 17 ? 'image/*,image/heic,image/heif,video/*' : 'image/*,video/*';
}
// 편집·자르기로 새 파일이 되면 찍은 시각 정보가 사라지므로 원래 파일에서 읽어 붙여둠
async function keepTaken(orig, nf) {
  if (!nf || !orig) return nf;
  try {
    nf._takenAt = orig._takenAt ?? (await GiaReact.mediaTime.captureTime(orig));
    nf._loc = orig._loc !== undefined ? orig._loc : await GiaReact.mediaTime.captureLocation(orig);
  } catch (_) {}
  return nf;
}
// 찍은 위치 { lat, lng } (없으면 빈 객체 → 그대로 펼쳐 넣음). 동네 이름은 DB 예약작업(geo_tick)이 1~2분 안에 채움
async function locOf(f) {
  try {
    const g = f && f._loc !== undefined ? f._loc : await GiaReact.mediaTime.captureLocation(f);
    return g ? { lat: g.lat, lng: g.lng } : {};
  } catch (_) {
    return {};
  }
}
// 썸네일 없는 영상 고치기: 폰이 첫 장면을 떴으면 내 폴더에 올리고 서버에 '진짜 썸네일'로 저장 (한 영상에 한 번만, 한 번에 하나씩)
// 서버(set_video_poster)는 볼 수 있는 영상의 '비어 있는' 썸네일만 채움 → 다음부터 모든 폰에서 바로 보임
const _posterFixed = new Set();
function _noPosterPath(path) {
  for (const p of S.posts || []) for (const ph of p.post_photos || []) if (ph.path === path) return isVid(ph) && !ph.poster ? ph : null;
  for (const m of S.allMsgs || []) if (m.media_path === path) return m.kind === 'video' && !m.media_poster ? m : null;
  return null;
}
let _posterQ = Promise.resolve();
function fixMissingPoster(src, dataUrl) {
  const mm = /\/o\/([^?]+)\?e=/.exec(String(src || '')) || /\/sign\/photos\/([^?]+)/.exec(String(src || ''));
  if (!mm || !S.me || VFAM) return;
  const path = decodeURIComponent(mm[1]);
  if (_posterFixed.has(path) || !_noPosterPath(path)) return;
  _posterFixed.add(path);
  _posterQ = _posterQ.then(async () => {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const poster = `${S.me.user_id}/posters/${(path.split('/').pop() || 'v').replace(/\.[^.]+$/, '')}-poster-${Date.now().toString(36)}.jpg`; // 이름에 시각을 붙임: 같은 이름이면 CDN에 남은 예전 그림이 계속 보일 수 있어서
      const { error } = await DB.storage.upload(poster, blob);
      if (error) throw error;
      const r = await DB.rpc.setVideoPoster({ p_path: path, p_poster: poster });
      if (r.error) throw r.error;
      const ph = _noPosterPath(path);
      if (ph) {
        if ('poster' in ph || ph.post_id) ph.poster = poster;
        else ph.media_poster = poster;
      }
      await signUrls([poster]).catch(() => {});
    } catch (e) {
      window.giaLogError && giaLogError('media', '썸네일 고치기 실패: ' + path + ' ' + String((e && e.message) || e), '', 'poster');
    }
  });
}
// 채팅방에서는 진행 바를 입력창 바로 위에 붙임 → 키보드가 올라오고 내려갈 때 같이 움직임(키보드 뒤로 숨지 않게)
function placeUpProg() {
  try {
    const root = document.documentElement,
      f = document.getElementById('chatForm');
    const r = f && f.offsetParent ? f.getBoundingClientRect() : null;
    const on = !!(r && r.height && S.chatView === 'room' && r.top > 0);
    document.body.classList.toggle('prog-chat', on);
    if (on) root.style.setProperty('--upb', Math.max(8, Math.round(window.innerHeight - r.top + 8)) + 'px');
  } catch (_) {}
}
// 화면 아래 진행률 표시
function progressBar(label) {
  {
    // React 진행 바 (Album.jsx UpProg, 그릇은 main.jsx Layers)
    const st = { key: 'u', txt: label, pct: 0 };
    const draw = hidden => {
      LY.prog = { hidden: !!hidden, kind: 'upProg', m: { ...st }, act: {} };
      renderLayers();
      placeUpProg();
    };
    draw();
    return {
      set: (txt, pct) => {
        st.txt = txt;
        st.pct = pct || 0;
        draw();
      },
      done: () => setTimeout(() => draw(true), 600),
    };
  }
}
// (← 05-feed.js)
// 피드·앨범·채팅 썸네일: 올릴 때 폰에서 만든 작은 사진(<원본>-t.jpg)을 서명해서 씀.
// (예전엔 Supabase 이미지 변환을 써서 사용량 한도를 넘었음 → v362부터 변환 안 씀)
// 썸네일이 없는 예전 사진은 원본으로 보임(dispUrl). 없다는 결과도 하루 기억해서 다시 묻지 않음.
function thumbPath(p) {
  return String(p).replace(/\.jpe?g$/i, '') + '-t.jpg';
}
// (← 05-feed.js)
async function compress(file, max = 1600, q = 0.85, filter = '') {
  let src;
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    try {
      src = await new Promise((ok, no) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = no;
        i.src = URL.createObjectURL(file);
      });
    } catch (e) {
      if (/hei[cf]/i.test(file.type || file.name || '')) {
        LS.set('gia_noheic', true);
        throw new Error('이 사진(HEIC)을 열 수 없어요. 사진을 다시 골라주세요');
      }
      throw e;
    }
  }
  const sw = src.width,
    sh = src.height,
    r = Math.min(1, max / Math.max(sw, sh));
  const w = Math.round(sw * r),
    h = Math.round(sh * r);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (filter) {
    try {
      ctx.filter = filter;
    } catch (_) {}
  } // 선택한 필터를 사진에 구워넣기
  ctx.drawImage(src, 0, 0, w, h);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q));
  return { blob, w, h };
}

/* ----- 앨범에 한꺼번에 올리기: 어느 탭에 있든 뒤에서 계속 올림 (web-react/src/data/bulkUpload.js) ----- */
let _bulkLock = null;
function BULK() {
  return (
    BULK.v ||
    (BULK.v = GiaReact.bulk.createBulk({
      db: DB,
      uid: () => S.me.user_id,
      fam: () => ACTIVE_FAM,
      dkey: t => dkey(new Date(t)),
      store: typeof indexedDB !== 'undefined' ? GiaReact.bulk.idbStore() : null,
      ready: () => navigator.onLine !== false && !(isNative() && document.hidden),
      upload: async (it, f, dir) => {
        const id = crypto.randomUUID();
        if (!(f.type || '').startsWith('video/')) {
          const path = `${dir}/${id}.jpg`,
            { w, h } = await uploadImage(f, path);
          return { path, kind: 'image', width: w, height: h };
        }
        const meta = await videoPoster(f),
          ext = ((f.name || '').split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4',
          path = `${dir}/${id}.${ext}`;
        await uploadResumable(path, f, f.type || 'video/mp4', () => {});
        let poster = null;
        if (meta.blob) {
          poster = `${dir}/${id}-poster.jpg`;
          const { error } = await DB.storage.upload(poster, meta.blob);
          if (error) poster = null;
        }
        return { path, poster, kind: 'video', width: meta.w, height: meta.h, duration: meta.duration };
      },
      onChange: () => {
        renderBulkBar();
        bulkAwake();
      },
      onDone: ({ n, fail, miss }) => {
        if (n) {
          loadPosts();
          if (!fail && !miss) toast(`앨범에 ${n}장을 추가했어요 🖼`, 3500);
        }
      },
    }))
  );
}
// 올리는 동안 화면이 저절로 꺼지지 않게 (되는 폰만)
async function bulkAwake() {
  const on = !!(BULK().state() || {}).running;
  try {
    if (on && !_bulkLock && !document.hidden && navigator.wakeLock) {
      _bulkLock = await navigator.wakeLock.request('screen');
      _bulkLock.addEventListener('release', () => {
        _bulkLock = null;
      });
    } else if (!on && _bulkLock) {
      const l = _bulkLock;
      _bulkLock = null;
      await l.release();
    }
  } catch (_) {}
}
function renderBulkBar() {
  let el = document.getElementById('bulkBar');
  if (!el) {
    el = document.createElement('div');
    el.id = 'bulkBar';
    document.body.appendChild(el);
  }
  GiaReact.live(
    el,
    'bulkBar',
    { get: () => ({ key: 'bb', b: BULK().state() }) },
    {
      retry: () => BULK().retry(),
      again: async () => {
        await BULK().dismiss();
        openBulkAdd();
      },
      close: async () => {
        const b = BULK().state();
        if (
          b &&
          b.running &&
          !(await ask('사진 올리기를 그만할까요?\n이미 올라간 사진은 앨범에 남아요.', { ok: '그만하기', no: '계속 올리기', bad: true }))
        )
          return;
        BULK()
          .dismiss()
          .then(() => loadPosts());
      },
    },
  );
}
// 앱이 꺼졌다 켜졌을 때 남은 사진 이어 올리기 (창을 두 개 열어도 한쪽에서만)
async function bulkResume() {
  const go = async () => {
    if (await BULK().resume()) toast('올리다 만 앨범 사진을 이어서 올려요', 3000);
  };
  try {
    if (navigator.locks) {
      navigator.locks.request('gia-bulk', { ifAvailable: true }, async l => {
        if (!l) return;
        await go();
        await new Promise(() => {});
      });
      return;
    }
  } catch (_) {}
  go();
}
