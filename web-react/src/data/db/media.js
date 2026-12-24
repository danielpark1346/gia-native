/* 서버 요청 모음: 사진·영상 저장소(보기 주소·올리기·지우기)
   v371부터 Supabase 함수 'media'를 거침 → 그 함수가 권한을 확인하고, 서버 설정에 따라
   Supabase 저장소 주소 또는 Cloudflare R2 주소를 줌. 앱 업데이트 없이 서버 설정만으로 저장소를 바꿀 수 있음.
   함수 이름·돌려주는 모양({ data, error })은 예전과 같아서 본체 코드는 그대로 씀.
   'media' 함수를 못 부르면(네트워크 등) 예전처럼 Supabase 저장소를 직접 씀. */
const PART = 16 * 1024 * 1024; // 큰 파일 조각 크기 (R2는 마지막 조각 빼고 크기가 같아야 함)
const SMALL = 90 * 1024 * 1024; // 이보다 작으면 한 번에 올림

export function createMedia(sb) {
  const store = () => sb().storage.from('photos');
  const call = async (body, fam) => {
    const { data, error } = await sb().functions.invoke('media', fam ? { body, headers: { 'x-family-id': fam } } : { body });
    if (error || !data || data.error) throw error || new Error((data && data.error) || 'media');
    return data;
  };
  // 보기 주소 여러 개: [{ path, signedUrl, error }] (Supabase와 같은 모양)
  async function createSignedUrls(paths, ttl, fam) {
    // fam: 다른 스페이스 기준으로 볼 때만
    const list = (paths || []).filter(Boolean);
    if (!list.length) return { data: [], error: null };
    try {
      const out = await call({ op: 'sign', paths: list }, fam);
      const urls = out.urls || {};
      return { data: list.map(p => ({ path: p, signedUrl: urls[p] || null, error: urls[p] ? null : 'not_allowed' })), error: null, mode: out.mode };
    } catch (e) {
      const r = await store()
        .createSignedUrls(list, ttl)
        .catch(x => ({ data: null, error: x })); // 예비: 예전 방식
      if (!r.data || !r.data.some(x => x && x.signedUrl))
        return { data: null, error: Object.assign(new Error('sign: ' + ((e && e.message) || e)), { net: !(e && e.context && e.context.status) }) }; // net: 서버에 닿지도 못함
      return r;
    }
  }
  async function createSignedUrl(path, ttl) {
    const { data, error } = await createSignedUrls([path], ttl);
    const u = data && data[0] && data[0].signedUrl;
    return u ? { data: { signedUrl: u }, error: null } : { data: null, error: error || new Error('not_found') };
  }
  // 올리기 허락 받기: { mode:'supabase' } 또는 { mode:'r2', base, path, e, s }
  async function putToken(path) {
    // 못 받으면 세 번까지 다시. 그래도 안 되면 '실패'로 알림
    // (예전엔 예비로 옛 저장소에 올렸는데, 지금은 R2에서만 찾으므로 올라갔는데 안 보이는 사진이 될 수 있음)
    for (let i = 0; ; i++) {
      try {
        return await call({ op: 'put', path });
      } catch (e) {
        const st = (e && e.context && e.context.status) || 0;
        if (i >= 2 || (st >= 400 && st < 500)) throw Object.assign(new Error('업로드 준비 실패: ' + ((e && e.message) || e)), { status: st });
        await new Promise(r => setTimeout(r, 800 * 2 ** i));
      }
    }
  }
  const q = t => `e=${t.e}&s=${encodeURIComponent(t.s)}`;
  // XHR: 올리는 진행률이 필요해서 fetch 대신
  function xhr(method, url, body, contentType, onProg) {
    return new Promise((res, rej) => {
      const x = new XMLHttpRequest();
      x.open(method, url);
      if (contentType) x.setRequestHeader('Content-Type', contentType);
      if (onProg && x.upload) x.upload.onprogress = e => onProg(e.loaded);
      x.onload = () =>
        x.status >= 200 && x.status < 300
          ? res(x.responseText ? JSON.parse(x.responseText) : {})
          : rej(Object.assign(new Error(x.status === 413 ? 'TOO_LARGE' : x.responseText || 'upload ' + x.status), { status: x.status }));
      x.onerror = () => rej(new Error('network'));
      x.ontimeout = () => rej(new Error('timeout'));
      x.send(body);
    });
  }
  const retry = async (fn, n = 4) => {
    for (let i = 0; ; i++) {
      try {
        return await fn();
      } catch (e) {
        if (i >= n - 1 || e.status === 403 || e.message === 'TOO_LARGE') throw e;
        await new Promise(r => setTimeout(r, 1000 * 2 ** i));
      }
    }
  };
  // 올리기 실패는 화면이 어떻게 처리하든 꼭 기록 (파일 이름은 안 남기고 크기·종류·이유만)
  const upBad = (e, file, ct) => {
    try {
      const m = String((e && e.message) || e);
      if (!(m === 'network' && typeof navigator !== 'undefined' && navigator.onLine === false))
        globalThis.giaLogError &&
          globalThis.giaLogError(
            'upload',
            `${(e && e.status) || ''} ${m.slice(0, 120)}`.trim(),
            '',
            `${ct || ''} ${Math.ceil(((file && file.size) || 0) / 1048576)}MB`,
          );
    } catch (_) {}
  };
  // R2에 올리기: 작으면 한 번에, 크면 16MB 조각으로 3개씩 동시에 (조각마다 다시 시도)
  async function putR2(t, file, contentType, onProgress) {
    try {
      return await sendR2(t, file, contentType, onProgress);
    } catch (e) {
      upBad(e, file, contentType);
      throw e;
    }
  }
  async function sendR2(t, file, contentType, onProgress) {
    const total = file.size || 0,
      ct = contentType || file.type || 'application/octet-stream';
    if (total < SMALL) {
      await retry(() => xhr('PUT', `${t.base}/u/${t.path}?${q(t)}`, file, ct, l => onProgress && onProgress(l, total)));
      onProgress && onProgress(total, total);
      return;
    }
    const { uploadId } = await retry(() => xhr('POST', `${t.base}/mp/create/${t.path}?${q(t)}`, null, ct));
    const n = Math.ceil(total / PART),
      sent = new Array(n).fill(0),
      done = [];
    const report = () =>
      onProgress &&
      onProgress(
        sent.reduce((a, b) => a + b, 0),
        total,
      );
    let next = 0;
    const worker = async () => {
      while (next < n) {
        const i = next++,
          part = file.slice(i * PART, Math.min(total, (i + 1) * PART));
        const r = await retry(() =>
          xhr('PUT', `${t.base}/mp/part/${t.path}?${q(t)}&id=${encodeURIComponent(uploadId)}&n=${i + 1}`, part, null, l => {
            sent[i] = l;
            report();
          }),
        );
        sent[i] = part.size;
        report();
        done[i] = { n: i + 1, etag: r.etag };
      }
    };
    try {
      await Promise.all([worker(), worker(), worker()]);
    } catch (e) {
      xhr('POST', `${t.base}/mp/abort/${t.path}?${q(t)}&id=${encodeURIComponent(uploadId)}`).catch(() => {});
      throw e;
    }
    await retry(() =>
      xhr('POST', `${t.base}/mp/done/${t.path}?${q(t)}&id=${encodeURIComponent(uploadId)}`, JSON.stringify(done), 'application/json'),
    );
  }
  async function upload2(path, file, opts = {}) {
    let t;
    try {
      t = await putToken(path);
    } catch (e) {
      upBad(e, file, opts.contentType);
      return { data: null, error: e };
    }
    if (t.mode === 'r2') {
      try {
        await putR2(t, file, opts.contentType);
        return { data: { path }, error: null };
      } catch (e) {
        return { data: null, error: e };
      }
    }
    return store().upload(path, file, opts);
  }
  return {
    // 파일 저장소 (예전 이름 그대로)
    storage: {
      createSignedUrl,
      createSignedUrl2: (a0, a1, a2) => store().createSignedUrl(a0, a1, a2),
      createSignedUrls,
      upload: (a0, a1) => upload2(a0, a1, { contentType: 'image/jpeg', cacheControl: '31536000' }),
      upload2,
      download: async path => {
        const { data } = await createSignedUrl(path, 600);
        if (!data) return store().download(path);
        try {
          const r = await fetch(data.signedUrl);
          if (!r.ok) throw new Error('download ' + r.status);
          return { data: await r.blob(), error: null };
        } catch (e) {
          return { data: null, error: e };
        }
      },
      remove: async paths => {
        try {
          const out = await call({ op: 'delete', paths });
          return { data: out, error: null };
        } catch (_) {
          return store().remove(paths);
        }
      },
      // 큰 파일 올리기용: 허락 받기 → R2면 putR2, 아니면 예전 이어 올리기(TUS)
      putToken,
      putR2,
    },
  };
}
