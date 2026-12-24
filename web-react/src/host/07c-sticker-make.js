/* 이모티콘 만들기: 그리기·고르기·이어 하기 */

// 스티커 여러 장 올리기: 5장씩 동시에. 올린 그림은 이 휴대폰에 있는 것을 바로 보여줌(다시 받지 않음)
async function stkUpload(jobs, step) {
  // jobs: [{ blob, ext, path, done(path) }]
  let n = 0,
    next = 0,
    bad = null;
  const total = jobs.length;
  if (total) step(0, total);
  await Promise.all(
    Array.from({ length: Math.min(5, total) }, async () => {
      while (next < total && !bad) {
        const j = jobs[next++];
        try {
          const path = `${S.me.user_id}/stickers/${crypto.randomUUID()}.${j.ext}`,
            { error } = await DB.storage.upload2(path, j.blob, { contentType: j.blob.type, cacheControl: '31536000' });
          if (error) throw error;
          j.done(path);
          S.urls[path] = { url: URL.createObjectURL(j.blob), exp: Date.now() + URL_REUSE };
          step(++n, total);
        } catch (e) {
          bad = bad || e;
        }
      }
    }),
  );
  if (bad) throw bad;
}
// 방에 들어오면 지금 쓰는 묶음의 그림을 뒤에서 미리 받아 둠 → 스티커 창이 바로 뜸
let _stkPre = '';
function stkPreload() {
  setTimeout(async () => {
    try {
      if (!S.me || S.chatView !== 'room') return;
      await loadStickerPacks();
      const ps = stkPacks(),
        p = ps.find(x => x.id === S.stkPack) || ps[0],
        k = ACTIVE_FAM + ':' + (p && p.id);
      if (!p || _stkPre === k) return;
      _stkPre = k;
      p.items.slice(0, 32).forEach(x => {
        if (x.src && !x.src.startsWith('blob:')) {
          const im = new Image();
          im.decoding = 'async';
          im.src = x.src;
        }
      });
    } catch (_) {}
  }, 1500);
}
/* ===== 우리 가족 이모티콘 만들기 (AI) =====
   사진 3~5장 → 기준 캐릭터 → 28개를 3개씩 동시에 그림. 그리기는 여기(MK)서 돌아서 창을 닫아도 이어지고, 앱을 껐다 켜면 ＋를 눌렀을 때 이어서 함.
   사진은 그림 서버로 보내고 버림(저장 안 함). 글자는 앱이 얹으므로 문구 고치기는 무료 */
const MK = {
  job: null,
  items: [],
  base: null,
  cands: [],
  nCand: 0,
  photos: null,
  like: null,
  wait: '',
  who: '',
  regen: 0,
  nRegen: 0,
  dropped: [],
  err: '',
  busy: false,
  run: 0,
  fam: null,
  subs: new Set(),
  slow: false,
  nextAt: 0,
  lock: null,
  plan: 'space',
  to: null,
  cr: { me: 0, space: 0, up: 0 },
  pay: null,
  canPay: false,
};
const mkEmit = () =>
  MK.subs.forEach(f => {
    try {
      f();
    } catch (_) {}
  });
function mkReset() {
  MK.items.forEach(x => x.view && URL.revokeObjectURL(x.view));
  Object.assign(MK, {
    job: null,
    items: [],
    base: null,
    cands: [],
    nCand: 0,
    photos: null,
    like: null,
    wait: '',
    who: '',
    nRegen: 0,
    dropped: [],
    err: '',
    busy: false,
    plan: 'space',
    to: null,
    run: MK.run + 1,
    slow: false,
    nextAt: 0,
  });
  mkAwake(false);
}
// 그리는 동안 화면이 꺼지지 않게 (되는 기기만). 화면이 꺼지면 그리기가 멈췄다가 돌아오면 이어짐
function mkAwake(on) {
  try {
    if (on && !MK.lock && navigator.wakeLock)
      navigator.wakeLock.request('screen').then(
        l => {
          MK.lock = l;
          l.addEventListener('release', () => {
            if (MK.lock === l) MK.lock = null;
          });
        },
        () => {},
      );
    else if (!on && MK.lock) {
      MK.lock.release().catch(() => {});
      MK.lock = null;
    }
  } catch (_) {}
}
const mkImg = src =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error('BAD'));
    i.src = src;
  });
const mkData = async blob => {
  const h = new Uint8Array(await blob.slice(0, 4).arrayBuffer()),
    type = h[0] === 0x89 && h[1] === 0x50 ? 'image/png' : 'image/webp'; // 저장소가 파일 종류를 다르게 알려 줘도 내용대로 (아이폰에서 자른 그림은 png)
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.readAsDataURL(new Blob([blob], { type }));
  });
};
const mkBlob = url => {
  const [h, b] = url.split(','),
    bin = atob(b),
    a = new Uint8Array(bin.length);
  for (let i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: /image\/\w+/.exec(h)[0] });
};
let _mkFont = null;
function mkFont() {
  // 이모티콘 글씨체(Jua, 무료 글꼴). 못 받으면 앱 글씨체로
  return (
    _mkFont ||
    (_mkFont = Promise.race([
      Promise.all(
        [
          ['ko', 'U+3131-318E,U+AC00-D7A3'],
          ['la', 'U+20-7E'],
        ].map(async ([n, r]) => {
          const f = new FontFace('GiaStk', `url(https://jia-family-album-me6i.netlify.app/fonts/jua-${n}.woff2)`, { unicodeRange: r });
          document.fonts.add(await f.load());
        }),
      ),
      new Promise((_, no) => setTimeout(() => no(new Error('font')), 12000)),
    ]).catch(() => {
      _mkFont = null;
    }))
  );
}
// 그림 + 문구 → 512 정사각형 한 장
async function mkCompose(art, text) {
  await mkFont();
  const im = await mkImg(art),
    N = 512,
    t = String(text || '').trim(),
    c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  const top = t ? 92 : 0,
    s = N - top;
  x.drawImage(im, (N - s) / 2, top, s, s);
  if (t) {
    let px = 96;
    const font = () => {
      x.font = `800 ${px}px GiaStk, Pretendard, sans-serif`;
    };
    font();
    while (px > 34 && x.measureText(t).width > N - 56) {
      px -= 3;
      font();
    }
    x.save();
    x.translate(N / 2, 66);
    x.rotate(-0.035);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.strokeStyle = '#fff';
    x.lineWidth = Math.max(14, px * 0.26);
    x.strokeText(t, 0, 0);
    x.strokeStyle = x.fillStyle = '#3a1d0e';
    x.lineWidth = 3;
    x.strokeText(t, 0, 0);
    x.fillText(t, 0, 0);
    x.restore();
  }
  const b = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.92));
  if (!b) throw new Error('BAD');
  return b;
}
async function mkView(it) {
  const n = (it.vn = (it.vn || 0) + 1);
  try {
    const b = await mkCompose(it.art, it.text);
    if (it.vn !== n) return;
    if (it.view) URL.revokeObjectURL(it.view);
    it.blob = b;
    it.view = URL.createObjectURL(b);
    mkEmit();
  } catch (e) {
    console.warn('stk view', e);
  }
}
// 그림 서버 부르기. 요청이 몰려 막히면(분당 장수 한도 등) 그때부터는 12초에 한 장씩 천천히, 실패한 건 쉬었다가 다시
const mkWait = ms => new Promise(ok => setTimeout(ok, ms));
async function mkCall(body) {
  const item = body.action === 'item' || body.action === 'sheet',
    run = MK.run;
  for (let k = 0; ; k++) {
    if (item) {
      while (run === MK.run && Date.now() < MK.nextAt) await mkWait(Math.min(1000, MK.nextAt - Date.now() + 30));
      if (run !== MK.run) return { err: 'stop' };
      if (MK.slow) MK.nextAt = Date.now() + 12500;
    }
    const t0 = Date.now();
    let d = null;
    try {
      const r = await DB.rpc.stickerAiDraw(body, MK.fam);
      d = r && !r.error ? r.data : null;
    } catch (_) {}
    if (!d && item) {
      d = await mkLost(body.action === 'sheet' ? body.is[0] : body.i, body.action, run, 4, t0);
      if (run !== MK.run) return { err: 'stop' };
    } // 앱이 뒤로 갔다 와서 답을 못 받음 → 서버가 보관한 것부터 찾음
    d = d || { err: 'error', retry: true };
    if (!d.err || !d.retry || !item || k >= 4) return d;
    MK.slow = true;
    MK.nextAt = Math.max(MK.nextAt, Date.now() + 15000 * (k + 1));
  }
}
// 다 그렸는데 못 받은 그림 받기. 아직 그리는 중일 수 있어서 몇 번 다시 물어봄
async function mkLost(i, kind, run, n = 1, since = 0) {
  // since: 이때 부탁한 뒤에 그린 것만(다시 그리기에서 예전 그림을 받지 않게)
  for (let k = 0; k < n; k++) {
    if (k) await mkWait(4500);
    if (run !== MK.run) return null;
    try {
      const r = await DB.rpc.stickerAiDraw({ action: 'lost', job: MK.job, i }, MK.fam);
      const d = r && !r.error ? r.data : null;
      if (d && d.image && (!kind || d.kind === kind) && (!since || d.age <= Date.now() - since + 3000)) return d;
      if (d && d.err) return null;
    } catch (_) {}
  }
  return null;
}
async function mkKeep(i, dataUrl) {
  // 그린 원본을 내 저장 공간에 (껐다 켜도 이어서 하려고). 실패해도 진행
  try {
    const b = mkBlob(dataUrl),
      path = `${S.me.user_id}/stickers/ai/${crypto.randomUUID()}.webp`;
    const { error } = await DB.storage.upload2(path, b, { contentType: b.type, cacheControl: '31536000' });
    if (!error) await DB.rpc.stickerAiPut({ p_job: MK.job, p_i: i, p_path: path });
  } catch (e) {
    console.warn('stk keep', e);
  }
}
async function mkOne(it) {
  const run = MK.run,
    again = it.st === 'ok';
  it.busy = true;
  it.err = '';
  mkEmit();
  const d = await mkCall({ action: 'item', job: MK.job, i: it.i, base: MK.base, photo: MK.like || undefined });
  if (run !== MK.run) return null;
  it.busy = false;
  if (d.image) {
    if (again) MK.nRegen++;
    it.st = 'ok';
    it.art = d.image;
    await mkView(it);
    mkKeep(it.i, d.image);
    mkEmit();
    return null;
  }
  const msg = GiaReact.stickerAi.stickerErr(d.err);
  if (!again) {
    it.st = 'fail';
    it.err = msg;
  }
  mkEmit();
  return msg;
}
// 4개짜리 한 장 자르기 → 512 그림 4장 (나눌 수 없는 칸은 null)
async function mkCut(url) {
  const im = await mkImg(url),
    n = im.naturalWidth,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0, n, n);
  const src = x.getImageData(0, 0, n, n),
    a = new Uint8Array(n * n);
  for (let i = 0; i < a.length; i++) a[i] = src.data[i * 4 + 3];
  const { own, cells } = GiaReact.stickerAi.splitSheet(a, n);
  return cells.map((cell, k) => {
    if (!cell) return null;
    const [x0, y0, x1, y1] = cell.box,
      w = x1 - x0 + 1,
      h = y1 - y0 + 1,
      p = document.createElement('canvas');
    p.width = w;
    p.height = h;
    const px = p.getContext('2d'),
      d = px.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let z = 0; z < w; z++) {
        const s = (y + y0) * n + z + x0;
        if (own[s] === k || (own[s] === -1 && a[s] && a[s] < 24)) {
          const i = s * 4,
            o = (y * w + z) * 4;
          d.data[o] = src.data[i];
          d.data[o + 1] = src.data[i + 1];
          d.data[o + 2] = src.data[i + 2];
          d.data[o + 3] = src.data[i + 3];
        }
      }
    px.putImageData(d, 0, 0);
    const N = 512,
      r = Math.min(1.25, (N - 12) / Math.max(w, h)),
      f = document.createElement('canvas');
    f.width = f.height = N;
    const fx = f.getContext('2d');
    fx.imageSmoothingQuality = 'high';
    fx.drawImage(p, (N - w * r) / 2, (N - h * r) / 2, w * r, h * r);
    return f.toDataURL('image/webp', 0.95);
  });
}
async function mkSheet(its) {
  // 4개를 한 장으로. 안 되면 하나씩
  const run = MK.run;
  its.forEach(x => {
    x.busy = true;
    x.err = '';
  });
  mkEmit();
  const d = await mkCall({ action: 'sheet', job: MK.job, is: its.map(x => x.i), base: MK.base, photo: MK.like || undefined });
  if (run !== MK.run) return;
  its.forEach(x => {
    x.busy = false;
  });
  if (!d.image) {
    if (d.err === 'busy' || d.err === 'off' || d.err === 'job') {
      its.forEach(x => {
        x.st = 'fail';
        x.err = GiaReact.stickerAi.stickerErr(d.err);
      });
      mkEmit();
      return;
    }
    for (const x of its) await mkOne(x);
    return;
  }
  let cut = [null, null, null, null];
  try {
    cut = await mkCut(d.image);
  } catch (e) {
    console.warn('stk cut', e);
  }
  if (run !== MK.run) return;
  const bad = [];
  for (let k = 0; k < 4; k++) {
    const it = its[k];
    if (cut[k]) {
      it.st = 'ok';
      it.art = cut[k];
      await mkView(it);
      mkKeep(it.i, cut[k]);
    } else bad.push(it);
  }
  mkEmit();
  for (const it of bad) {
    try {
      await DB.rpc.stickerAiBad({ p_job: MK.job, p_i: it.i });
    } catch (_) {}
    if (run !== MK.run) return;
    await mkOne(it);
  }
}
async function mkRun() {
  if (MK.going === MK.run) return;
  const run = (MK.going = MK.run),
    q = MK.items.filter(x => x.st === 'todo');
  const work = async () => {
    while (run === MK.run && q.length) {
      if (q.length >= 4) await mkSheet(q.splice(0, 4));
      else await mkOne(q.shift());
    }
  };
  mkAwake(true);
  try {
    await Promise.all([work(), work(), work()]);
  } finally {
    if (MK.going === run) {
      MK.going = null;
      mkAwake(false);
    }
  }
  if (run !== MK.run) return;
  mkEmit();
  if (!MK.subs.size && MK.items.some(x => x.st === 'ok')) toast('이모티콘을 다 그렸어요! 채팅 이모티콘 창의 ＋를 눌러 확인해 보세요', 6000);
}
// ── 캐릭터 고르기: 한 장에 그려 온 후보 4개를 잘라 보여주고, 고른 것을 기준으로 28개를 그림
async function mkCands(url) {
  let c = [];
  try {
    c = (await mkCut(url)).filter(Boolean);
  } catch (e) {
    console.warn('stk cand', e);
  }
  MK.cands = [...MK.cands, ...c];
  return c.length;
}
async function mkLike(url) {
  try {
    const im = await mkImg(url),
      r = Math.min(1, 640 / Math.max(im.naturalWidth, im.naturalHeight)),
      c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * r);
    c.height = Math.round(im.naturalHeight * r);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  } catch (_) {
    return null;
  }
}
async function mkAgain() {
  // 후보 4개 한 번 더 → 오류 글 또는 null
  if (MK.wait || !MK.photos) return null;
  const run = MK.run;
  MK.wait = 'again';
  mkEmit();
  mkAwake(true);
  const d = await mkCall({ action: 'again', job: MK.job, photos: MK.photos });
  if (run !== MK.run) return null;
  let e = null;
  if (d.cands) {
    MK.nCand = 2;
    mkKeep(-2, d.cands);
    await mkCands(d.cands);
    if (run !== MK.run) return null;
  } else {
    if (d.err === 'more') MK.nCand = 2;
    e = GiaReact.stickerAi.stickerErr(d.err);
  }
  MK.wait = '';
  mkAwake(false);
  mkEmit();
  if (!MK.subs.size) toast(e || '캐릭터를 더 그렸어요! 이모티콘 창의 ＋를 눌러 골라 주세요', 6000);
  return e;
}
async function mkPick(url) {
  // 이 캐릭터로 28개 그리기 시작
  if (MK.wait) return null;
  const run = MK.run;
  MK.wait = 'pick';
  mkEmit();
  await mkKeep(-1, url);
  let d = null;
  for (let k = 0; k < 3; k++) {
    d = await mkCall({ action: 'pick', job: MK.job, base: url });
    if (run !== MK.run) return null;
    if (d.ok || !d.retry) break;
    await mkWait(1500);
  }
  MK.wait = '';
  if (!d.ok) {
    mkEmit();
    return GiaReact.stickerAi.stickerErr(d.err);
  }
  MK.base = url;
  MK.photos = null;
  mkEmit();
  mkRun();
  return null;
}
async function mkResume(j) {
  // 만들던 묶음 이어서
  if (!j.base_path) {
    // 캐릭터를 고르던 중이었음 (사진은 저장하지 않으므로 '다시 보기'는 못 함)
    await signUrls(j.cand_paths);
    const urls = await Promise.all(
      j.cand_paths.map(async p => {
        const r = await fetch(urlOf(p));
        if (!r.ok) throw new Error('cand ' + r.status);
        return mkData(await r.blob());
      }),
    );
    if (urls.length < (j.n_cand || 1))
      try {
        const r = await DB.rpc.stickerAiDraw({ action: 'lost', job: j.id, kind: 'cand' }, ACTIVE_FAM);
        const l = r && !r.error && r.data && r.data.images;
        if (l && l.length > urls.length) urls.splice(0, urls.length, ...l);
      } catch (_) {} // 후보를 다 그렸는데 못 받은 것
    if (!urls.length) throw new Error('cand none');
    mkReset();
    const run = MK.run;
    MK.job = j.id;
    MK.who = j.who || '';
    MK.nCand = j.n_cand || 1;
    MK.items = j.items.map(x => ({ i: x.i, text: x.text, src: x.src, st: 'todo' }));
    for (const u of urls) {
      await mkCands(u);
      if (run !== MK.run) return;
    }
    mkEmit();
    return;
  }
  await signUrls([j.base_path, ...j.items.map(x => x.path)].filter(Boolean));
  const get = async p => {
    const r = await fetch(urlOf(p));
    if (!r.ok) throw new Error('art ' + r.status);
    return mkData(await r.blob());
  };
  mkReset();
  MK.job = j.id;
  MK.who = j.who || '';
  MK.nRegen = j.n_regen || 0;
  MK.base = await get(j.base_path);
  MK.items = j.items.map(x => ({
    i: x.i,
    text: x.text,
    src: x.src,
    st: x.st === 'ok' && x.path ? 'ok' : 'todo',
    path: x.path,
    lost: x.st === 'ok' && !x.path,
  }));
  mkEmit();
  Promise.all(
    MK.items
      .filter(x => x.st === 'ok')
      .map(async it => {
        try {
          it.art = await get(it.path);
          await mkView(it);
        } catch (_) {
          it.st = 'todo';
        }
      }),
  )
    .then(() => mkFind(MK.run))
    .then(mkRun);
}
async function mkFind(run) {
  // 서버에는 다 그려져 있는데 앱이 못 받은 것 → 다시 그리지 않고 받음
  for (const it of MK.items) {
    if (!it.lost || it.st === 'ok') continue;
    const d = await mkLost(it.i, '', run);
    if (run !== MK.run) return;
    if (!d) continue;
    const cut = d.kind === 'sheet' ? await mkCut(d.image).catch(() => []) : [d.image];
    if (run !== MK.run) return;
    for (let k = 0; k < d.is.length; k++) {
      const x = MK.items.find(y => y.i === d.is[k]);
      if (x && x.lost && x.st !== 'ok' && cut[k]) {
        x.st = 'ok';
        x.lost = false;
        x.art = cut[k];
        await mkView(x);
        mkKeep(x.i, cut[k]);
      }
    }
    mkEmit();
  }
}
